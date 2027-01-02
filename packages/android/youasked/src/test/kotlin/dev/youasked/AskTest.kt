package dev.youasked

import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.launch
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.yield
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** "Is it working now?": which card shows first, what an answer clears away, and what happens when it doesn't get through. */
class AskTest {
    private fun n(id: String, requestId: String, kind: String, ask: Boolean = false) = Notice(id, kind, requestId, "", null, null, ask)
    private fun news(vararg ids: String) = WhatsNew(ids.map { WhatsNewItem(it, "", null, 10, true) }, ids.size + 2)
    private fun config(unseen: List<Notice>, whatsNew: WhatsNew? = null) = Config("Acme", false, true, true, unseen, whatsNew, null)

    @Test
    fun aQuestionGoesBeforeEverythingElse() {
        val all = listOf(n("1", "a", "reply"), n("2", "b", "shipped"), n("3", "c", "shipped", ask = true))
        assertEquals("3", firstNotice(all, null)?.id)
        assertEquals("2", firstNotice(all.take(2), null)?.id)
        assertEquals("1", firstNotice(all.take(1), null)?.id)
        assertNull(firstNotice(emptyList(), null))
    }

    @Test
    fun whatsNewNeverHidesAQuestion() {
        assertTrue(coveredBy(news("a"), n("1", "a", "shipped")))
        assertFalse(coveredBy(news("a"), n("1", "a", "shipped", ask = true)))
        assertEquals("1", firstNotice(listOf(n("1", "a", "shipped", ask = true)), news("a"))?.id)
    }

    @Test
    fun aFixTheyAreAskedAboutIsNotToldAgainUnderWhatsNew() {
        val left = withoutAsked(news("a", "b"), listOf(n("1", "a", "shipped", ask = true)))
        assertEquals(listOf("b"), left?.items?.map { it.id })
        assertEquals(3, left?.total)
        assertNull(withoutAsked(news("a"), listOf(n("1", "a", "shipped", ask = true))))
        assertEquals(1, withoutAsked(news("a"), listOf(n("1", "a", "shipped")))?.items?.size)
        assertNull(withoutAsked(null, emptyList()))
    }

    @Test
    fun anAnswerClearsEverythingAboutThatRequestAndNothingElse() {
        val all = listOf(n("1", "a", "reply"), n("2", "a", "shipped", ask = true), n("3", "b", "reply"))
        assertEquals(listOf("1", "2"), aboutSame(all, all[1]))
    }

    @Test
    fun openingTheRequestOrTheSheetDoesNotCountAsAnAnswer() {
        val all = listOf(n("1", "a", "reply"), n("2", "a", "shipped", ask = true), n("3", "b", "shipped"))
        assertEquals(listOf("1", "3"), told(all))
    }

    @Test
    fun theHomeScreenAsksFirstAndStopsOnceAnswered() {
        val all = listOf(n("1", "a", "reply"), n("2", "b", "shipped"), n("3", "a", "shipped", ask = true))
        // The reply and the "it's live" card were marked as seen when the screen opened; they stay while it's open.
        assertEquals(listOf("3", "1", "2"), onHome(all, listOf(all[2]), null).map { it.id })
        assertEquals(listOf("3", "1"), onHome(all, listOf(all[2]), news("b")).map { it.id })
        assertEquals(listOf("1", "2"), onHome(all, emptyList(), null).map { it.id })
        // Nothing to ask: the order is the server's, as before.
        assertEquals(listOf("1", "2"), onHome(all.take(2), emptyList(), null).map { it.id })
    }

    @Test
    fun aQuestionPutOffWaitsUntilTheAppStartsAgain() {
        val loaded = config(listOf(n("1", "a", "shipped", ask = true)), news("a"))
        val asked = sortNews(loaded, 0, emptySet())
        assertEquals("1", firstNotice(asked.config.unseen, asked.whatsNew)?.id)
        assertNull(asked.whatsNew)

        val later = sortNews(loaded, 0, setOf("1"))
        assertTrue(later.config.unseen.isEmpty())
        // They said they don't have the update, so it isn't "what's new" to them either.
        assertNull(later.whatsNew)
        assertFalse(later.toast)
    }

    @Test
    fun onlyWhatShippedSinceTheLastVisitIsNew() {
        assertNull(sortNews(config(emptyList(), news("a")), 10, emptySet()).whatsNew)
        val fresh = sortNews(config(listOf(n("1", "a", "shipped")), news("a")), 9, emptySet())
        assertEquals(3, fresh.whatsNew?.total)
        assertTrue(fresh.toast)
        assertFalse(sortNews(config(listOf(n("1", "b", "reply")), news("a")), 9, emptySet()).toast)
    }

    @Test
    fun workingNow() = runBlocking {
        val sent = mutableListOf<Pair<Boolean, String?>>()
        val s = AskState()
        assertTrue(s.answer(true) { w, note -> sent += w to note })
        assertEquals(AskStep.Thanks, s.step)
        // It's answered: nothing more goes out.
        assertFalse(s.answer(true) { w, note -> sent += w to note })
        assertEquals(listOf<Pair<Boolean, String?>>(true to null), sent)
    }

    @Test
    fun stillStuckSendsWhatTheySee() = runBlocking {
        val sent = mutableListOf<Pair<Boolean, String?>>()
        val s = AskState()
        s.go(AskStep.Stuck)
        s.note = "  The list is still empty\n"
        assertTrue(s.answer(false) { w, note -> sent += w to note })
        assertEquals(AskStep.Again, s.step)
        // Saying what happens is optional.
        AskState(AskStep.Stuck, "  ").answer(false) { w, note -> sent += w to note }
        assertEquals(listOf(false to "The list is still empty", false to null), sent)
    }

    @Test
    fun anAnswerThatDoesNotGetThroughCanBeSentAgain() = runBlocking {
        val s = AskState(AskStep.Stuck, "Still broken")
        assertFalse(s.answer(false) { _, _ -> throw YouAskedException("network") })
        assertEquals("Couldn't reach the server. Check your connection and try again.", s.error)
        assertEquals(AskStep.Stuck, s.step)
        assertEquals("Still broken", s.note)
        assertTrue(s.answer(false) { _, _ -> })
        assertNull(s.error)
        assertEquals(AskStep.Again, s.step)
    }

    @Test
    fun aSecondTapWhileItIsSendingDoesNothing() = runBlocking {
        val gate = CompletableDeferred<Unit>()
        var calls = 0
        val s = AskState()
        val first = launch { s.answer(true) { _, _ -> calls++; gate.await() } }
        yield()
        s.go(AskStep.Later)
        assertFalse(s.answer(true) { _, _ -> calls++ })
        assertEquals(AskStep.Ask, s.step)
        gate.complete(Unit)
        first.join()
        assertEquals(1, calls)
        assertEquals(AskStep.Thanks, s.step)
    }
}
