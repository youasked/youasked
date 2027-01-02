package dev.youasked

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class LogicTest {
    private val T0 = 1_700_000_000_000L
    private val s = NudgeSettings(everyDays = 7, activeSeconds = 30, skipVisits = 1)

    @Test
    fun nudgeSkipsFirstVisits() {
        val m = NudgeMemory().countVisit(T0)
        assertEquals(1, m.visits)
        assertFalse(isDue(m, s, 10 * DAY_MS))
        assertTrue(isDue(m.copy(visits = 2), s, 10 * DAY_MS))
    }

    @Test
    fun visitsOnlyCountAfterAGap() {
        val a = NudgeMemory().countVisit(T0)
        assertEquals(1, a.countVisit(T0 + 60_000).visits)
        assertEquals(2, a.countVisit(T0 + VISIT_GAP_MS + 1).visits)
    }

    @Test
    fun nudgeNeverShowsTwiceWithinTheInterval() {
        val now = 100 * DAY_MS
        val m = NudgeMemory(visits = 5, lastShownAt = now - 3 * DAY_MS)
        assertFalse(isDue(m, s, now))
        assertTrue(isDue(m, s, now + 5 * DAY_MS))
    }

    @Test
    fun nudgeBacksOffAfterEachDismissalUpToEightTimes() {
        val now = 1000 * DAY_MS
        fun due(dismissals: Int, since: Long) = isDue(NudgeMemory(visits = 5, lastShownAt = now - since * DAY_MS, dismissals = dismissals), s, now)
        assertTrue(due(0, 7)); assertFalse(due(1, 13)); assertTrue(due(1, 14))
        assertFalse(due(2, 27)); assertTrue(due(2, 28))
        assertFalse(due(3, 55)); assertTrue(due(3, 56))
        assertFalse(due(9, 55)); assertTrue(due(9, 56))
    }

    @Test
    fun nudgeStaysAwayFromPeopleWhoRecentlyOpenedTheSheet() {
        val now = 100 * DAY_MS
        assertFalse(isDue(NudgeMemory(visits = 5, lastEngagedAt = now - DAY_MS), s, now))
        assertTrue(isDue(NudgeMemory(visits = 5, lastEngagedAt = now - 8 * DAY_MS), s, now))
    }

    @Test
    fun nudgeMemoryRoundTripsAndSurvivesGarbage() {
        val m = NudgeMemory(3, 1, 2, 3, 4)
        assertEquals(m, NudgeMemory.fromJson(m.toJson()))
        assertEquals(NudgeMemory(), NudgeMemory.fromJson("not json"))
        assertEquals(NudgeMemory(), NudgeMemory.fromJson(null))
    }

    @Test
    fun resolveNudgeHonoursOffDashboardAndOverrides() {
        val server = NudgeSettings(everyDays = 14, activeSeconds = 60, skipVisits = 2, message = "Hi")
        assertNull(resolveNudge(server, YouAskedNudge.Off))
        assertNull(resolveNudge(null, YouAskedNudge.Dashboard))
        assertEquals(server, resolveNudge(server, YouAskedNudge.Dashboard))
        assertEquals(server.copy(activeSeconds = 5), resolveNudge(server, YouAskedNudge.Custom(activeSeconds = 5)))
        assertEquals(NudgeSettings(), resolveNudge(null, YouAskedNudge.Custom()))
    }

    @Test
    fun longMessagesKeepTheirFirstSentenceAsTitle() {
        assertEquals("Dark mode" to "", splitMessage("  Dark mode "))
        val (title, body) = splitMessage("Please add dark mode to the charts. It hurts my eyes at night, and the white background is far too bright when I check my spending in bed.")
        assertEquals("Please add dark mode to the charts.", title)
        assertTrue(body.startsWith("Please add dark mode"))
        val long = "a".repeat(200)
        assertEquals(120, splitMessage(long).first.length)
    }

    /** "No requests yet" only when nothing was ever asked for, as far as we can tell. */
    @Test
    fun nothingOpenIsNotTheSameAsNoRequests() {
        assertEquals("No open requests", nothingOpen(shipped = true).first)
        assertEquals("See what's shipped, or ask for something new.", nothingOpen(shipped = true).second)
        assertEquals("No requests yet" to "Tell us what you'd like next. Others can vote on it.", nothingOpen(shipped = false))
        assertEquals("No open requests", nothingOpen(shipped = null).first)
    }

    @Test
    fun popularIsLeftOutWhenEverythingHasShipped() {
        val one = listOf(FeatureRequest("r1", 1, "Dark mode", "", Status.Open, 1, 0, null, null, null, null, 5, voted = false, mine = false))
        val none = emptyList<FeatureRequest>()
        assertEquals(Popular.LeftOut, popular(open = none, shipped = one, shippedFailed = false))
        assertEquals(Popular.Nothing, popular(open = none, shipped = none, shippedFailed = false))
        // Open requests show right away, whatever the other list does.
        for (shipped in listOf(one, none, null)) assertEquals(Popular.Rows, popular(open = one, shipped = shipped, shippedFailed = false))
        // Until both are in, or if one never comes, don't claim anything.
        assertEquals(Popular.Loading, popular(open = null, shipped = one, shippedFailed = false))
        assertEquals(Popular.Loading, popular(open = none, shipped = null, shippedFailed = false))
        assertEquals(Popular.Nothing, popular(open = none, shipped = null, shippedFailed = true))
    }

    @Test
    fun routesFromOpenOptions() {
        assertEquals(Route.Detail("r1"), toRoute(OpenOptions(requestId = "r1")))
        assertEquals(Route.Home(null, true, "charts", "What would make charts better?"), toRoute(OpenOptions(view = OpenView.New, topic = "charts")))
        assertEquals(Route.Home("Export", true, "search", null), toRoute(OpenOptions(view = OpenView.New, draft = "Export", topic = "search")))
        assertEquals(Route.Board(BoardTab.Shipped), toRoute(OpenOptions(view = OpenView.Shipped)))
        assertEquals(Route.Home(), toRoute(OpenOptions()))
    }

    @Test
    fun agoReadsLikeTheOtherSdks() {
        val now = 10_000_000_000L
        assertEquals("just now", ago(now - 20_000, now))
        assertEquals("5m ago", ago(now - 5 * 60_000L, now))
        assertEquals("3h ago", ago(now - 3 * 3_600_000L, now))
        assertEquals("2d ago", ago(now - 2 * 86_400_000L, now))
    }

    @Test
    fun themePicksReadableTextOnTheAccent() {
        val light = resolveTheme(YouAskedAppearance(), systemDark = false)
        assertFalse(light.dark)
        val dark = resolveTheme(YouAskedAppearance(mode = YouAskedMode.Dark), systemDark = false)
        assertTrue(dark.dark)
        assertEquals(androidx.compose.ui.graphics.Color.White, light.accentFg)
        val yellow = resolveTheme(YouAskedAppearance(accent = androidx.compose.ui.graphics.Color(0xFFFFC629)), systemDark = false)
        assertTrue(yellow.accentFg != androidx.compose.ui.graphics.Color.White)
        assertEquals(999f, resolveTheme(YouAskedAppearance(buttonRadius = ButtonRadius.Pill), false).buttonRadius!!.value)
    }

    /** The same rules as on the web: white on most colours, links that can be read, and no button lost in the sheet. */
    @Test
    fun coloursOnTheAccent() {
        fun theme(argb: Long, dark: Boolean = false) = resolveTheme(YouAskedAppearance(accent = androidx.compose.ui.graphics.Color(argb)), systemDark = dark)
        for (c in listOf(0xFF2B4BEE, 0xFF3B82F6, 0xFF8B5CF6, 0xFFEF4444, 0xFF16A34A)) assertEquals(androidx.compose.ui.graphics.Color.White, theme(c).accentFg)
        for (c in listOf(0xFFFFC629, 0xFF10B981)) assertTrue(theme(c).accentFg != androidx.compose.ui.graphics.Color.White)
        assertEquals(theme(0xFF2B4BEE).accent, theme(0xFF2B4BEE).accentText)
        assertTrue(theme(0xFFFFC629).accentText != theme(0xFFFFC629).accent)
        // Black on a dark sheet, and a yellow so pale that it's lost on a white one.
        for (lost in listOf(theme(0xFF000000, dark = true), theme(0xFFFFE066))) {
            assertEquals(lost.fg, lost.accent)
            assertEquals(lost.bg, lost.accentFg)
        }
    }
}
