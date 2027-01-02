import Foundation

// What's said when a list has nothing in it. "No requests yet" is only for an app nobody has asked anything of.

/// "Popular right now" on the start screen.
enum PopularPart: Equatable {
    case list, loading, leftOut, note(String)

    /// `shipped` is nil until that list has loaded.
    init(open: Int, shipped: Int?, shippedFailed: Bool = false) {
        if open > 0 {
            self = .list
        } else if let shipped {
            // What shipped has its own part right below, so an empty one above it adds nothing.
            self = shipped > 0 ? .leftOut : .note("No requests yet. Yours could be the first.")
        } else {
            self = shippedFailed ? .note("No open requests right now.") : .loading
        }
    }
}

/// An empty tab on the full list.
struct EmptyTab: Equatable {
    var title: String
    var message: String

    /// `everything` is every request there is, whatever became of it. Nil when that couldn't be loaded.
    init(_ tab: BoardTab, everything: [FeatureRequest]?) {
        if tab == .shipped {
            title = "Nothing shipped yet"
            message = "Requests show up here once they're live."
            return
        }
        title = everything?.isEmpty == true ? "No requests yet" : "No open requests"
        let shipped = everything?.contains { $0.status == .shipped } ?? false
        message = shipped ? "See what's shipped, or ask for something new." : "Tell us what you'd like next. Others can vote on it."
    }
}
