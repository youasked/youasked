package dev.youasked

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

// "Is it working now?" for somebody who reported a problem that has been fixed: which card shows first, what an answer
// clears away, and the question itself. The same rules as packages/react-native/src/ask.ts.

// ---------------------------------------------------------------- what shows, and when

/** An "it's live" notice for something already in the what's-new list waits for that list. A question never waits. */
internal fun coveredBy(news: WhatsNew?, n: Notice): Boolean =
    n.kind == "shipped" && !n.ask && news?.items?.any { it.id == n.requestId } == true

/** A question goes first, then "it's live", then replies. */
internal fun firstNotice(unseen: List<Notice>, news: WhatsNew?): Notice? {
    val standing = unseen.filterNot { coveredBy(news, it) }
    return standing.firstOrNull { it.ask } ?: standing.firstOrNull { it.kind == "shipped" } ?: standing.firstOrNull { it.kind == "reply" }
}

/** What's new, without the things this person is being asked about: one fix is never told twice. */
internal fun withoutAsked(news: WhatsNew?, unseen: List<Notice>): WhatsNew? {
    if (news == null) return null
    val asked = unseen.filter { it.ask }.map { it.requestId }.toSet()
    val items = news.items.filterNot { it.id in asked }
    return if (items.isEmpty()) null else WhatsNew(items, news.total - (news.items.size - items.size))
}

/** Everything still waiting about the same request. Once they've answered, none of it is news. */
internal fun aboutSame(unseen: List<Notice>, n: Notice): List<String> =
    unseen.filter { it.id == n.id || it.requestId == n.requestId }.map { it.id }

/** The ids that count as seen once they've been on screen. A question stays until it's answered. */
internal fun told(notices: List<Notice>): List<String> = notices.filterNot { it.ask }.map { it.id }

/**
 * The notices on the home screen, questions first. [notices] is what was waiting when it opened and [unseen] what still
 * is. Shipped notices for things already listed in the "what's new" bubble would just say it twice.
 */
internal fun onHome(notices: List<Notice>, unseen: List<Notice>, news: WhatsNew?): List<Notice> =
    notices.filterNot { n -> coveredBy(news, n) || (n.ask && unseen.none { it.id == n.id }) }.sortedByDescending { it.ask }

internal class News(
    val config: Config,
    val whatsNew: WhatsNew?,
    /** A card on first load, unless a notice that isn't already part of the list is waiting. */
    val toast: Boolean,
)

/**
 * What to tell this person, from a fresh config. Only what shipped after [seenAt], the last time they were shown the
 * list, counts as new. Questions in [quiet] aren't asked again, but their fix isn't announced as news either.
 */
internal fun sortNews(loaded: Config, seenAt: Long, quiet: Set<String>): News {
    val config = loaded.copy(unseen = loaded.unseen.filterNot { it.id in quiet })
    val items = loaded.whatsNew?.items?.filter { it.shippedAt > seenAt }.orEmpty()
    val news = withoutAsked(if (items.isEmpty()) null else loaded.whatsNew?.copy(items = items), loaded.unseen)
    return News(config, news, news != null && config.unseen.none { !coveredBy(news, it) })
}

// ---------------------------------------------------------------- the question

internal enum class AskStep(val finished: Boolean = false) { Ask, Stuck, Thanks(true), Again(true), Later(true) }

/** Where somebody is with the question. An answer that didn't get through leaves it open, with what went wrong. */
internal class AskState(step: AskStep = AskStep.Ask, note: String = "") {
    var step by mutableStateOf(step)
        private set
    var note by mutableStateOf(note)
    var error: String? by mutableStateOf(null)
        private set
    private var busy = false

    fun go(to: AskStep) {
        if (busy) return
        error = null
        step = to
    }

    /** True once the answer is in. */
    suspend fun answer(working: Boolean, send: suspend (Boolean, String?) -> Unit): Boolean {
        if (busy || step.finished) return false
        busy = true
        error = null
        try {
            send(working, if (working) null else note.trim().ifEmpty { null })
            step = if (working) AskStep.Thanks else AskStep.Again
            return true
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val ye = e as? YouAskedException
            error = errorText(ye?.code, ye?.detail)
            return false
        } finally {
            busy = false
        }
    }

    companion object {
        /** So turning the phone doesn't lose what they wrote. */
        val Saver: Saver<AskState, Any> = listSaver({ listOf(it.step.name, it.note) }, { AskState(AskStep.valueOf(it[0]), it[1]) })
    }
}

/**
 * On a phone the fix may be in an update they don't have yet, so they can say so: nothing is sent, and they're asked
 * again the next time the app starts.
 */
@Composable
internal fun DidItWork(notice: Notice) {
    val ui = ui()
    val t = ui.theme
    val ctl = ui.ctl
    val client = ui.client
    val haptic = LocalHapticFeedback.current
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = remember { FocusRequester() }
    val state = rememberSaveable(notice.id, saver = AskState.Saver) { AskState() }
    val onScreen = remember(state) { booleanArrayOf(true) }
    val step = state.step

    fun done() = if (state.step == AskStep.Later) ctl.askLater(notice) else ctl.answered(notice)

    // Outside this screen's own scope, so closing the sheet straight after tapping doesn't ask somebody twice.
    fun answer(working: Boolean) {
        ctl.scope.launch {
            val sent = state.answer(working) { w, note -> client.outcome(notice.requestId, w, note) }
            if (sent && onScreen[0]) haptic.performHapticFeedback(HapticFeedbackType.Confirm) else if (sent) done()
        }
    }

    LaunchedEffect(step.finished) {
        if (step.finished) { delay(2600); done() }
    }
    DisposableEffect(state) {
        onDispose {
            onScreen[0] = false
            if (state.step.finished) done()
        }
    }
    LaunchedEffect(step) {
        if (step != AskStep.Stuck) return@LaunchedEffect
        runCatching { focus.requestFocus() }
        keyboard?.show()
    }

    if (step.finished) {
        Row(
            Modifier.fillMaxWidth().semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            IconCheck(t.green, 18.dp)
            T(
                when (step) {
                    AskStep.Thanks -> "Great, thanks for telling us."
                    AskStep.Again -> "Thanks. We'll look again and reply here."
                    else -> "No problem. We'll ask again next time."
                },
                weight = SemiBold, lineHeight = 21f, modifier = Modifier.weight(1f),
            )
        }
        return
    }

    val stuck = step == AskStep.Stuck
    Column(Modifier.fillMaxWidth()) {
        Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (stuck) T("Sorry. What do you see now?", size = 17f, weight = FontWeightExtraBold, letterSpacing = -0.2f, lineHeight = 22f, modifier = Modifier.weight(1f))
            else T("We think this is fixed", size = 12.5f, weight = SemiBold, color = t.muted, modifier = Modifier.weight(1f))
            Box(Modifier.padding(4.dp).tap({ ctl.answered(notice) }, label = "Dismiss")) { IconClose(t.muted, 18.dp) }
        }
        if (!stuck) T("Is it working now?", size = 17f, weight = FontWeightExtraBold, letterSpacing = -0.2f, lineHeight = 22f, modifier = Modifier.padding(top = 3.dp))
        T("You told us: “${notice.title}”", size = 13.5f, color = t.muted, lineHeight = 19f, modifier = Modifier.padding(top = 6.dp))
        if (!stuck && notice.shipNote != null) T(notice.shipNote, size = 13.5f, lineHeight = 19f, modifier = Modifier.padding(top = 6.dp))
        if (stuck) {
            val shape = RoundedCornerShape(maxOf(t.radius.value - 3f, 8f).dp)
            BasicTextField(
                value = state.note,
                onValueChange = { state.note = it.take(1000) },
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(top = 10.dp)
                    .heightIn(min = 76.dp, max = 132.dp)
                    .clip(shape)
                    .background(t.bg)
                    .border(1.dp, t.border, shape)
                    .padding(vertical = 10.dp, horizontal = 12.dp)
                    .focusRequester(focus)
                    .semantics { contentDescription = "Sorry. What do you see now?" },
                textStyle = TextStyle(color = t.fg, fontSize = 16.sp, lineHeight = 22.sp, fontFamily = t.fontFamily),
                cursorBrush = SolidColor(t.accent),
                keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
                decorationBox = { inner ->
                    Box {
                        if (state.note.isEmpty()) T("What happened? (optional)", size = 16f, color = t.muted, lineHeight = 22f)
                        inner()
                    }
                },
            )
        }
        state.error?.let {
            T(it, size = 13.5f, color = t.red, lineHeight = 19f, modifier = Modifier.padding(top = 8.dp).semantics { liveRegion = LiveRegionMode.Assertive })
        }
        Row(Modifier.fillMaxWidth().padding(top = 12.dp), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            if (stuck) {
                Button("Send", { answer(false) }, Modifier.weight(1f), small = true)
                Button("Back", { state.go(AskStep.Ask) }, Modifier.weight(1f), small = true, ghost = true)
            } else {
                Button("Working now", { answer(true) }, Modifier.weight(1f), small = true, ghost = true)
                Button("Still stuck", { state.go(AskStep.Stuck) }, Modifier.weight(1f), small = true, ghost = true)
            }
        }
        if (!stuck) {
            Box(
                Modifier
                    .align(Alignment.CenterHorizontally)
                    // A full-size touch target that reaches into the card's bottom padding, so the card doesn't look bottom-heavy.
                    .layout { m, c -> m.measure(c).let { p -> layout(p.width, p.height - 12.dp.roundToPx()) { p.place(0, 0) } } }
                    .heightIn(min = 48.dp)
                    .tap({ state.go(AskStep.Later) })
                    .padding(horizontal = 12.dp),
                contentAlignment = Alignment.Center,
            ) { T("I haven't updated yet", size = 14f, weight = SemiBold, color = t.muted) }
        }
    }
}
