import Foundation

/// What the screens say. In an "Only you" app only the team reads what people write, so there nothing talks about
/// votes or other people's requests. Same words as the React Native package.
struct Words: Equatable {
    /// Only the team reads what people write.
    var only: Bool
    var app: String

    // The start screen.
    var subtitle: String { only ? "Messages to the team" : "Ideas, votes and what's new" }
    var greeting: String {
        only ? "Hi! Questions, ideas, something not working? Tell us here. Only the \(app) team sees what you send."
            : "Hey! What would make \(app) better for you?"
    }
    var placeholder: String { only ? "Message the team…" : "Ask for a feature…" }
    var composerLabel: String { only ? "Message the team" : "Ask for a feature" }
    var sent: String { "Sent. Only the \(app) team can see it, and they'll reply right here." }
    var openSent: String { only ? "Open conversation" : "View request" }
    /// The promise, said where people decide what to write.
    var lock: String { "Private. Only the \(app) team sees your messages." }

    // Their own list.
    var mineTitle: String { only ? "Your conversations" : "Your requests" }
    var mineFailed: String { only ? "Couldn't load your conversations" : "Couldn't load your requests" }
    var mineEmpty: String {
        only ? "Messages you send to the \(app) team show up here, with their replies." : "Requests you post or vote on show up here, with their status."
    }
    var newRequest: String { only ? "New message" : "Request a feature" }

    // The floating button, for VoiceOver.
    var launcher: String { only ? "Message the team" : "Feature requests" }
    var launcherHint: String { only ? "Opens your conversations" : "Opens feature requests" }

    // The occasional prompt.
    var nudge: String { only ? "Questions, ideas or bugs. Only the team sees it." : "Ask for a feature or vote on what others want." }
    var nudgeOpen: String { only ? "Send a message" : "Share an idea" }

    // Entry points, as Entries.swift has them. Words the developer chose are left alone; only these change.
    static let askBar = "Ask for a feature…"
    static let cardHeading = "Shape what's next"
    static let cardDescription = "Vote on ideas or suggest your own"
    static let button = "Request a feature"
    static let buttonSub = "Vote on what we build next"

    var cardOpen: String { only ? "Send a message" : "Suggest an idea" }

    func entry(_ given: String) -> String {
        guard only else { return given }
        switch given {
        case Self.askBar: return placeholder
        case Self.cardHeading: return "Message the \(app) team"
        case Self.cardDescription: return "Questions, ideas or bugs. Only the team sees it."
        case Self.button: return "Message the team"
        case Self.buttonSub: return "Questions, ideas or bugs"
        default: return given
        }
    }
}

extension FeatureRequest {
    /// The last word in a conversation. Before anybody answers, that's what they wrote themselves.
    var lastWord: LastMessage { last ?? LastMessage(body: body.isEmpty ? title : body, team: false, at: createdAt) }

    /// "Pennywise: Which phone is it on?", on one line.
    func lastLine(app: String) -> String {
        let m = lastWord
        return "\(m.team ? app : "You"): \(m.body.split(whereSeparator: \.isWhitespace).joined(separator: " "))"
    }
}
