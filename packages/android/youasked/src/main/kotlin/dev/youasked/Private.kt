package dev.youasked

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.unit.dp

// "Only you": an app where only the team reads what people write. Each person has their own conversations, like a
// support chat inside the app, and nobody sees anyone else's requests or votes.

/**
 * Whether what someone is typing may be looked up among other people's requests. Not where only the team reads what
 * people write, and not before the settings are in, because until then we don't know which kind of app this is.
 */
internal fun canLookUp(config: Config?): Boolean = config != null && !config.isPrivate

// ---------------------------------------------------------------- words

/** Everything that reads differently when only the team can see it. */
internal data class Words(
    val launcher: String,
    val subtitle: String,
    val greeting: String,
    val placeholder: String,
    /** What the composer is, for TalkBack. */
    val composer: String,
    val posted: (title: String) -> AnnotatedString,
    val postedLink: String,
    val cardTitle: String,
    val cardText: String,
    val cardButton: String,
    val row: String,
    val rowText: String,
    val mine: String,
    val mineEmpty: String,
    val mineError: String,
    val mineButton: String,
    val nudgeKicker: String,
    val nudgeTitle: String,
    val nudgeText: String,
    val nudgeButton: String,
)

internal fun words(only: Boolean, app: String): Words = if (only) Words(
    launcher = "Message the team",
    subtitle = "Messages to the team",
    greeting = "Hi! Questions, ideas, something not working? Tell us here. Only the $app team sees what you send.",
    placeholder = "Message the team…",
    composer = "Message the team",
    posted = { AnnotatedString("Sent. Only the $app team can see it, and they'll reply right here.") },
    postedLink = "Open conversation",
    cardTitle = "Message the $app team",
    cardText = "Questions, ideas or bugs. Only the team sees it.",
    cardButton = "Send a message",
    row = "Message the team",
    rowText = "Questions, ideas or bugs",
    mine = "Your conversations",
    mineEmpty = "Messages you send to the $app team show up here, with their replies.",
    mineError = "Couldn't load your conversations",
    mineButton = "New message",
    nudgeKicker = "Message the $app team",
    nudgeTitle = "Questions, ideas, something not working?",
    nudgeText = "Only the $app team sees what you send.",
    nudgeButton = "Send a message",
) else Words(
    launcher = "Feature requests",
    subtitle = "Ideas, votes and what's new",
    greeting = "Hey! What would make $app better for you?",
    placeholder = "Ask for a feature…",
    composer = "Ask for a feature",
    posted = { rich("Got it. " to false, it to true, " is on the board, and we'll tell you right here when it ships." to false) },
    postedLink = "View request",
    cardTitle = "Shape what's next",
    cardText = "Vote on ideas or suggest your own",
    cardButton = "Suggest an idea",
    row = "Request a feature",
    rowText = "Vote on what we build next",
    mine = "Your requests",
    mineEmpty = "Requests you post or vote on show up here, with their status.",
    mineError = "Couldn't load your requests",
    mineButton = "Request a feature",
    nudgeKicker = "Help shape $app",
    nudgeTitle = "Got an idea for $app?",
    nudgeText = "Ask for a feature or vote on what others want.",
    nudgeButton = "Share an idea",
)

// ---------------------------------------------------------------- screens

/** The screen to show. Where only the team reads what people write there is no board, just their own conversations. */
internal fun shown(route: Route, only: Boolean): Route = if (only && route is Route.Board) Route.Mine else route

/** One step back from a screen. */
internal fun backFrom(route: Route, only: Boolean): Route = when (route) {
    is Route.Home -> Route.Home()
    is Route.Board -> Route.Home()
    Route.Mine -> if (only) Route.Home() else Route.Board()
    is Route.Detail -> when (route.from) {
        Route.From.Home -> Route.Home()
        Route.From.Mine -> Route.Mine
        Route.From.Board, null -> shown(Route.Board(), only)
    }
}

/** "You: It crashes when I open it", on one line. */
internal fun lastLine(r: FeatureRequest, appName: String): String {
    val last = lastIn(r)
    return "${if (last.team) appName else "You"}: ${last.body.replace(Regex("\\s+"), " ").trim()}"
}

/** The last message in it; before anybody has answered, that's what they wrote. */
internal fun lastIn(r: FeatureRequest): LastMessage = r.last ?: LastMessage(r.body.ifEmpty { r.title }, team = false, at = r.createdAt)

/** One of your own conversations: what it's about, the last word in it, and whether a reply is waiting. */
@Composable
internal fun ConversationRow(request: FeatureRequest, onOpen: () -> Unit, line: Boolean = true) {
    val ui = ui()
    val t = ui.theme
    val unread = request.unread
    Row(
        Modifier
            .fillMaxWidth()
            .tap(onOpen, scale = false)
            .semantics(mergeDescendants = true) { if (unread) contentDescription = "${request.title}. New reply" }
            .then(if (line) Modifier.bottomHairline(t.border) else Modifier)
            .padding(vertical = 9.dp, horizontal = 2.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            T(request.title, size = 14.5f, weight = SemiBold, lineHeight = 19f, maxLines = 1)
            T(lastLine(request, ui.appName), size = 13.5f, weight = if (unread) SemiBold else androidx.compose.ui.text.font.FontWeight.Normal, color = if (unread) t.fg else t.muted, lineHeight = 18f, maxLines = 1)
        }
        when {
            unread -> Box(Modifier.size(8.dp).background(Color(0xFFFF3B30), CircleShape))
            request.status != Status.Open -> StatusPill(request.status)
            else -> T(ago(lastIn(request).at), size = 12.5f, color = t.muted)
        }
    }
}

@Composable
internal fun Conversations(requests: List<FeatureRequest>, onOpen: (FeatureRequest) -> Unit) {
    Column { requests.forEachIndexed { i, r -> ConversationRow(r, { onOpen(r) }, line = i < requests.size - 1) } }
}

/** The promise, said where people decide what to write. */
@Composable
internal fun LockNote() {
    val ui = ui()
    Row(Modifier.fillMaxWidth().padding(top = 14.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(7.dp)) {
        IconLock(ui.theme.muted, 14.dp)
        T("Private. Only the ${ui.appName} team sees your messages.", size = 13f, lineHeight = 18f, color = ui.theme.muted, modifier = Modifier.weight(1f))
    }
}
