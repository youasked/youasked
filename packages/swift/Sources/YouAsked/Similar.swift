import Foundation

/// "Sounds like one of these. Vote instead?" looks things up while somebody is still writing, before they press Send.
/// So it only happens once the settings say that everyone can read requests here. Until they arrive, and in an
/// "Only you" app, nothing leaves the phone before Send.
enum Similar {
    /// What to look up for the text in the message box, or nil to look up nothing.
    static func query(_ text: String, config: Config?) -> String? {
        guard let config, !config.isPrivate else { return nil }
        let q = text.trimmingCharacters(in: .whitespacesAndNewlines)
        return q.count >= 4 ? q : nil
    }
}
