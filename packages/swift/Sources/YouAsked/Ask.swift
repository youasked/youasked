import Foundation

// Which card shows first, what an answer to "Is it working now?" clears away, and the steps of asking it.
// Kept apart from the screens so it can be tested without a phone. Mirrors packages/react-native/src/ask.ts.

enum Ask {
    /// An "it's live" notice for something already in the what's-new list waits for that list. A question never waits.
    static func covered(_ news: WhatsNew?, _ n: Notice) -> Bool {
        n.kind == "shipped" && !n.ask && (news?.items.contains { $0.id == n.requestId } ?? false)
    }

    /// The card to show over the app: a question first, then "it's live", then replies.
    static func first(_ unseen: [Notice], news: WhatsNew?) -> Notice? {
        let standing = unseen.filter { !covered(news, $0) }
        return standing.first { $0.ask } ?? standing.first { $0.kind == "shipped" } ?? standing.first { $0.kind == "reply" }
    }

    /// The notices on the home screen, questions first. A question leaves once it's answered; the rest stay for the visit.
    static func onHome(_ notices: [Notice], news: WhatsNew?, unseen: [Notice]) -> [Notice] {
        let waiting = Set(unseen.map(\.id))
        return notices.filter { $0.ask && waiting.contains($0.id) } + notices.filter { !$0.ask && !covered(news, $0) }
    }

    /// What's new, without the things this person is being asked about: one fix is never told twice.
    static func withoutAsked(_ news: WhatsNew?, _ unseen: [Notice]) -> WhatsNew? {
        guard let news else { return nil }
        let asked = Set(unseen.filter(\.ask).map(\.requestId))
        let items = news.items.filter { !asked.contains($0.id) }
        return items.isEmpty ? nil : WhatsNew(items: items, total: news.total - (news.items.count - items.count))
    }

    /// Everything still waiting about the same request. Once they've answered, none of it is news.
    static func aboutSame(_ unseen: [Notice], _ n: Notice) -> [String] {
        unseen.filter { $0.id == n.id || $0.requestId == n.requestId }.map(\.id)
    }

    /// What counts as seen once it has been on screen. A question waits for its answer.
    static func told(_ notices: [Notice], about requestId: String? = nil) -> [String] {
        notices.filter { !$0.ask && (requestId == nil || $0.requestId == requestId) }.map(\.id)
    }
}

/// Where somebody is in answering "Is it working now?".
struct AskFlow: Equatable {
    enum Step { case ask, stuck, thanks, again, later }
    private(set) var step = Step.ask
    private(set) var busy = false
    private(set) var error: String?

    var finished: Bool { step == .thanks || step == .again || step == .later }

    /// "Still stuck", "Back" or "I haven't updated yet". Nothing moves while an answer is on its way.
    mutating func go(_ next: Step) {
        guard !busy, !finished else { return }
        step = next
        error = nil
    }

    /// False when there's already an answer on its way.
    mutating func send() -> Bool {
        guard !busy, !finished else { return false }
        busy = true
        error = nil
        return true
    }

    mutating func sent(working: Bool) {
        busy = false
        step = working ? .thanks : .again
    }

    /// They stay where they were, with what they wrote, and can press the same button again.
    mutating func failed(_ message: String) {
        busy = false
        error = message
    }

    /// The last thing they read before the card goes.
    var goodbye: String {
        switch step {
        case .thanks: return "Great, thanks for telling us."
        case .again: return "Thanks. We'll look again and reply here."
        default: return "No problem. We'll ask again next time."
        }
    }
}
