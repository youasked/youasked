package dev.youasked

import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/** "Only you": an app where only the team reads what people write. */
class PrivateTest {
    private fun said(w: Words) = listOf(
        w.launcher, w.subtitle, w.greeting, w.placeholder, w.composer, w.posted("Dark mode").text, w.postedLink, w.cardTitle, w.cardText, w.cardButton,
        w.row, w.rowText, w.mine, w.mineEmpty, w.mineError, w.mineButton, w.nudgeKicker, w.nudgeTitle, w.nudgeText, w.nudgeButton,
    )

    @Test
    fun aPrivateAppNeverTalksAboutVotesOrOtherPeople() {
        for (s in said(words(only = true, app = "Acme"))) {
            assertFalse(s, Regex("vote|board|popular|others|everyone|request|shape|feature", RegexOption.IGNORE_CASE).containsMatchIn(s))
        }
    }

    @Test
    fun aPrivateAppSaysWhoReadsIt() {
        val w = words(only = true, app = "Acme")
        assertEquals("Hi! Questions, ideas, something not working? Tell us here. Only the Acme team sees what you send.", w.greeting)
        assertEquals("Sent. Only the Acme team can see it, and they'll reply right here.", w.posted("Dark mode").text)
        assertEquals("Questions, ideas or bugs. Only the team sees it.", w.cardText)
        assertEquals("Messages you send to the Acme team show up here, with their replies.", w.mineEmpty)
    }

    /** Word for word what these screens said before apps could be private. */
    @Test
    fun everyOtherAppReadsAsItDid() {
        assertEquals(
            listOf(
                "Feature requests", "Ideas, votes and what's new", "Hey! What would make Acme better for you?", "Ask for a feature…", "Ask for a feature",
                "Got it. Dark mode is on the board, and we'll tell you right here when it ships.", "View request",
                "Shape what's next", "Vote on ideas or suggest your own", "Suggest an idea", "Request a feature", "Vote on what we build next",
                "Your requests", "Requests you post or vote on show up here, with their status.", "Couldn't load your requests", "Request a feature",
                "Help shape Acme", "Got an idea for Acme?", "Ask for a feature or vote on what others want.", "Share an idea",
            ),
            said(words(only = false, app = "Acme")),
        )
    }

    @Test
    fun aPrivateAppHasNoBoard() {
        for (tab in BoardTab.entries) assertEquals(Route.Mine, shown(Route.Board(tab), only = true))
        assertEquals(Route.Board(BoardTab.New), shown(Route.Board(BoardTab.New), only = false))
        for (r in listOf(Route.Home(), Route.Mine, Route.Detail("r1"))) assertEquals(r, shown(r, only = true))
    }

    @Test
    fun backAlwaysEndsAtHome() {
        assertEquals(Route.Home(), backFrom(Route.Mine, only = true))
        assertEquals(Route.Home(), backFrom(Route.Board(), only = true))
        assertEquals(Route.Mine, backFrom(Route.Detail("r1"), only = true))
        assertEquals(Route.Home(), backFrom(Route.Detail("r1", Route.From.Home), only = true))
        // As before everywhere else.
        assertEquals(Route.Board(), backFrom(Route.Mine, only = false))
        assertEquals(Route.Home(), backFrom(Route.Board(), only = false))
        assertEquals(Route.Board(), backFrom(Route.Detail("r1"), only = false))
        assertEquals(Route.Board(), backFrom(Route.Detail("r1", Route.From.Board), only = false))
        assertEquals(Route.Mine, backFrom(Route.Detail("r1", Route.From.Mine), only = false))
    }

    @Test
    fun aConversationShowsTheLastWordInIt() {
        val r = FeatureRequest("r1", 1, "It crashes", "", Status.Open, 1, 0, null, null, null, null, 5, voted = true, mine = true, isPrivate = true)
        assertEquals("You: It crashes", lastLine(r, "Acme"))
        assertEquals("You: When I open it", lastLine(r.copy(body = "When I\n\nopen it "), "Acme"))
        assertEquals("Acme: Which phone?", lastLine(r.copy(last = LastMessage("Which phone?", team = true, at = 9)), "Acme"))
        assertEquals(5L, lastIn(r).at)
        assertEquals(9L, lastIn(r.copy(last = LastMessage("Which phone?", team = true, at = 9))).at)
        assertTrue(r.isPrivate)
    }

    @Test
    fun typingIsOnlyLookedUpOnceWeKnowTheAppIsOpen() {
        assertFalse(canLookUp(null))
        assertFalse(canLookUp(Parse.config(JSONObject("""{"private":true}"""))))
        assertTrue(canLookUp(Parse.config(JSONObject("{}"))))
    }
}
