import SwiftUI

/// "Is it working now?" for somebody who reported a problem that has been fixed. On a phone the fix may be in an update
/// they don't have yet, so they can say so: nothing is sent, and they're asked again the next time the app starts.
@MainActor
final class AskModel: ObservableObject {
    @Published private(set) var flow = AskFlow()
    @Published var note = ""
    @Published var typing = false
    let notice: Notice
    private let client: any YouAskedAPI
    private let onDone: @MainActor () -> Void
    private let onLater: @MainActor () -> Void
    private var offScreen = false
    private var closed = false

    init(notice: Notice, client: any YouAskedAPI, onDone: @escaping @MainActor () -> Void, onLater: @escaping @MainActor () -> Void) {
        self.notice = notice; self.client = client; self.onDone = onDone; self.onLater = onLater
    }

    func answer(working: Bool) {
        guard flow.send() else { return }
        let said = working ? nil : note.trimmingCharacters(in: .whitespacesAndNewlines).nilIfEmpty
        Task {
            do {
                try await client.outcome(notice.requestId, working: working, note: said)
                Haptic.success()
                flow.sent(working: working)
                sayGoodbye()
            } catch {
                let e = error as? YouAskedError
                flow.failed(errorText(e?.code ?? "network", detail: e?.detail))
            }
        }
    }

    func stillStuck() {
        flow.go(.stuck)
        typing = flow.step == .stuck
    }

    func back() {
        flow.go(.ask)
        if flow.step == .ask { typing = false }
    }

    func later() {
        flow.go(.later)
        if flow.finished { sayGoodbye() }
    }

    /// The last line stays up for a moment. If they've already moved on, there's nothing to wait for.
    private func sayGoodbye() {
        typing = false
        if offScreen { return close() }
        Task {
            try? await Task.sleep(nanoseconds: 2_600_000_000)
            close()
        }
    }

    func close() {
        guard !closed else { return }
        closed = true
        if flow.step == .later { onLater() } else { onDone() }
    }

    func appeared() { offScreen = false }

    /// The card went away because they opened something else. An answer they gave still counts.
    func disappeared() {
        offScreen = true
        if flow.finished { close() }
    }
}

struct DidItWork: View {
    @Environment(\.yaTheme) private var t
    @ObservedObject var ask: AskModel
    @State private var height: CGFloat = 40

    var body: some View {
        // A stack, not a Group: a Group would count as gone when the question turns into the thanks.
        VStack(alignment: .leading, spacing: 0) {
            if ask.flow.finished {
                HStack(spacing: 8) {
                    IconCheck(color: t.green, size: 18)
                    Text(ask.flow.goodbye).ya(15, .semibold, line: 21).frame(maxWidth: .infinity, alignment: .leading)
                }
                .accessibilityElement(children: .combine)
            } else {
                question
            }
        }
        .onAppear { ask.appeared() }
        .onDisappear { ask.disappeared() }
    }

    private var question: some View {
        let asking = ask.flow.step == .ask
        return VStack(alignment: .leading, spacing: 0) {
            HStack(spacing: 8) {
                if asking {
                    Text("We think this is fixed").ya(12.5, .semibold, .muted, style: .caption)
                } else {
                    Text("Sorry. What do you see now?").ya(17, .heavy, style: .headline, tracking: -0.2, line: 22)
                }
                Spacer(minLength: 0)
                Tap(label: "Dismiss", action: { ask.close() }) { IconClose(color: t.muted, size: 18).frame(width: 30, height: 30) }
                    .padding(-4)
            }
            if asking { Text("Is it working now?").ya(17, .heavy, style: .headline, tracking: -0.2, line: 22).padding(.top, 3) }
            Text("You told us: “\(ask.notice.title)”").ya(13.5, .regular, .muted, line: 19).padding(.top, 6)
            if asking, let note = ask.notice.shipNote, !note.isEmpty { Text(note).ya(13.5, .regular, .fg, line: 19).padding(.top, 6) }
            if !asking { noteField }
            if let error = ask.flow.error { Text(error).ya(13.5, .regular, .red, line: 19).padding(.top, 8) }
            HStack(spacing: 8) {
                if asking {
                    YAButton(label: "Working now", small: true, ghost: true, fill: true) { ask.answer(working: true) }
                    YAButton(label: "Still stuck", small: true, ghost: true, fill: true) { ask.stillStuck() }
                } else {
                    YAButton(label: "Send", small: true, fill: true) { ask.answer(working: false) }
                    YAButton(label: "Back", small: true, ghost: true, fill: true) { ask.back() }
                }
            }
            .padding(.top, 12)
            if asking {
                Tap(action: { ask.later() }) {
                    Text("I haven't updated yet").ya(14, .semibold, .muted).padding(.horizontal, 12).frame(minHeight: 36)
                }
                .frame(maxWidth: .infinity)
                .padding(.top, 6).padding(.bottom, -6)
            }
        }
    }

    private var noteField: some View {
        let shape = RoundedRectangle(cornerRadius: max(t.radius - 3, 8), style: .continuous)
        return GrowingTextView(text: $ask.note, isFocused: $ask.typing, height: $height, placeholder: "What happened? (optional)",
                               accessibilityLabel: "Sorry. What do you see now?", maxLength: 1000, maxHeight: 112)
            .frame(height: max(height, 72))
            .padding(.horizontal, 12)
            .background(shape.fill(t.bg))
            .overlay(shape.stroke(t.border, lineWidth: 1))
            .padding(.top, 10)
    }
}

/// The question among the other bubbles on the home screen.
struct AskBubble: View {
    @StateObject private var ask: AskModel
    /// They started writing what they see, so the keyboard is on its way up.
    let onTyping: () -> Void

    init(notice: Notice, onTyping: @escaping () -> Void) {
        _ask = StateObject(wrappedValue: YAModel.shared.question(notice))
        self.onTyping = onTyping
    }

    var body: some View {
        Bubble(tone: .ask, stretch: true) { DidItWork(ask: ask).padding(.vertical, 4) }
            .onValueChange(of: ask.typing) { if $0 { onTyping() } }
    }
}
