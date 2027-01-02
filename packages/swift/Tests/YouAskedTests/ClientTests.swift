import SwiftUI
import XCTest
@testable import YouAsked

final class ClientTests: XCTestCase {
    func testBase64URL() {
        XCTAssertEqual(Base64URL.encode(""), "")
        XCTAssertEqual(Base64URL.encode("f"), "Zg")          // no padding
        XCTAssertEqual(Base64URL.encode("fo"), "Zm8")
        XCTAssertEqual(Base64URL.encode(Data([0xfb, 0xff, 0xfe])), "-__-")  // + and / become - and _
        XCTAssertEqual(Base64URL.encode("é✓"), "w6ninJM")      // UTF-8, not Latin-1
    }

    func testAnonymousHeaders() throws {
        let c = LiveClient(appKey: "ya_pub_test", anonID: "anon-1234", isDebug: false)
        let h = c.headers(json: false)
        XCTAssertEqual(h["x-youasked-key"], "ya_pub_test")
        XCTAssertEqual(h["x-youasked-anon"], "anon-1234")
        XCTAssertEqual(h["x-youasked-platform"], "ios")
        XCTAssertNil(h["x-youasked-dev"])
        XCTAssertNil(h["x-youasked-user"])
        XCTAssertNil(h["content-type"])
    }

    func testDevHeaderOnlyInDebug() {
        XCTAssertEqual(LiveClient(appKey: "k", anonID: "a", isDebug: true).headers(json: true)["x-youasked-dev"], "1")
        XCTAssertNil(LiveClient(appKey: "k", anonID: "a", isDebug: false).headers(json: true)["x-youasked-dev"])
        XCTAssertEqual(LiveClient(appKey: "k", anonID: "a", isDebug: true).headers(json: true)["content-type"], "application/json")
    }

    func testUserHeaders() throws {
        let c = LiveClient(appKey: "k", user: YouAskedUser(id: "u/1", email: nil, name: "Sam é"), signature: "abc123", anonID: "a", isDebug: false)
        let h = c.headers(json: false)
        XCTAssertEqual(h["x-youasked-sig"], "abc123")
        var b64 = try XCTUnwrap(h["x-youasked-user"]).replacingOccurrences(of: "-", with: "+").replacingOccurrences(of: "_", with: "/")
        while b64.count % 4 != 0 { b64 += "=" }
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: try XCTUnwrap(Data(base64Encoded: b64))) as? [String: Any])
        XCTAssertEqual(json["id"] as? String, "u/1")
        XCTAssertEqual(json["name"] as? String, "Sam é")
        XCTAssertNil(json["email"])
    }

    func testNoSignatureWithoutUserAndNoUserWithEmptyId() {
        XCTAssertNil(LiveClient(appKey: "k", signature: "sig", anonID: "a", isDebug: false).headers(json: false)["x-youasked-sig"])
        XCTAssertNil(LiveClient(appKey: "k", user: YouAskedUser(id: ""), signature: "sig", anonID: "a", isDebug: false).headers(json: false)["x-youasked-user"])
    }

    func testRequestURLsAndMethods() throws {
        let c = LiveClient(appKey: "k", apiURL: URL(string: "https://example.com/")!, anonID: "a", isDebug: false)
        XCTAssertEqual(try c.makeRequest("/config").url?.absoluteString, "https://example.com/v1/config")
        XCTAssertEqual(try c.makeRequest("/config").httpMethod, "GET")
        XCTAssertEqual(try c.makeRequest("/x", json: Data("{}".utf8)).httpMethod, "POST")
        XCTAssertEqual(try c.makeRequest("/x", method: "DELETE").httpMethod, "DELETE")
        XCTAssertEqual(try c.makeRequest("/uploads", raw: (Data([1]), "image/png")).value(forHTTPHeaderField: "content-type"), "image/png")
        XCTAssertEqual(LiveClient.encodeComponent("a b&c+d/é"), "a%20b%26c%2Bd%2F%C3%A9")
    }

    // MARK: errors, through a stubbed URLSession

    final class Stub: URLProtocol {
        nonisolated(unsafe) static var status = 200
        nonisolated(unsafe) static var body = "{}"
        nonisolated(unsafe) static var seen: URLRequest?
        override class func canInit(with request: URLRequest) -> Bool { true }
        override class func canonicalRequest(for request: URLRequest) -> URLRequest { request }
        override func startLoading() {
            Stub.seen = request
            client?.urlProtocol(self, didReceive: HTTPURLResponse(url: request.url!, statusCode: Stub.status, httpVersion: nil, headerFields: nil)!, cacheStoragePolicy: .notAllowed)
            client?.urlProtocol(self, didLoad: Data(Stub.body.utf8))
            client?.urlProtocolDidFinishLoading(self)
        }
        override func stopLoading() {}
    }

    private func stubbed() -> LiveClient {
        let cfg = URLSessionConfiguration.ephemeral
        cfg.protocolClasses = [Stub.self]
        return LiveClient(appKey: "k", anonID: "a", isDebug: false, session: URLSession(configuration: cfg))
    }

    /// What the last call sent.
    private func sentBody() throws -> [String: Any] {
        let sent = try XCTUnwrap(Stub.seen?.httpBody ?? Stub.seen?.httpBodyStream.map { s -> Data in
            s.open(); defer { s.close() }
            var d = Data(); var buf = [UInt8](repeating: 0, count: 1024)
            while s.hasBytesAvailable { let n = s.read(&buf, maxLength: 1024); if n <= 0 { break }; d.append(buf, count: n) }
            return d
        })
        return try XCTUnwrap(JSONSerialization.jsonObject(with: sent) as? [String: Any])
    }

    func testTestModeIsItsOwnError() async {
        Stub.status = 402; Stub.body = #"{"error":"test_mode"}"#
        do { _ = try await stubbed().config(); XCTFail("should throw") } catch { XCTAssertEqual(error as? YouAskedError, .testMode) }
    }

    func testServerCodeAndMessage() async {
        Stub.status = 429; Stub.body = #"{"error":"slow_down","message":"Easy there."}"#
        do { _ = try await stubbed().vote("r1"); XCTFail("should throw") } catch {
            XCTAssertEqual(error as? YouAskedError, YouAskedError("slow_down", detail: "Easy there."))
        }
        Stub.status = 500; Stub.body = "not json"
        do { _ = try await stubbed().mine(); XCTFail("should throw") } catch { XCTAssertEqual((error as? YouAskedError)?.code, "http_500") }
    }

    func testDecodesListAndSendsTheTextInTheBody() async throws {
        Stub.status = 200
        Stub.body = #"{"requests":[{"id":"a","number":3,"title":"T","body":"","status":"in_progress","votes":2,"comments":0,"shipNote":null,"shippedAt":null,"context":null,"creditName":null,"createdAt":1700000000000,"voted":true,"mine":false}]}"#
        let rows = try await stubbed().similar("dark mode & more")
        XCTAssertEqual(rows.first?.status, .inProgress)
        XCTAssertEqual(rows.first?.voted, true)
        XCTAssertEqual(Stub.seen?.httpMethod, "POST")
        XCTAssertEqual(Stub.seen?.url?.absoluteString, "https://api.youasked.dev/v1/requests/similar")
        XCTAssertEqual(try sentBody() as? [String: String], ["q": "dark mode & more"])
    }

    /// Addresses end up in logs. Nothing a person writes may be in one.
    func testNothingWrittenGoesInAnAddress() async throws {
        Stub.status = 200; Stub.body = "{}"
        let c = stubbed(), words = "marmalade"
        let calls: [() async throws -> Void] = [
            { _ = try await c.similar(words) },
            { _ = try await c.create(NewRequest(title: words, body: words, context: RequestContext(topic: words))) },
            { _ = try await c.comment("r1", body: words) },
            { try await c.outcome("r1", working: false, note: words) },
        ]
        for (i, call) in calls.enumerated() {
            Stub.seen = nil
            try? await call()  // the answer is empty on purpose, only what was sent matters
            let url = try XCTUnwrap(Stub.seen?.url, "call \(i)")
            XCTAssertFalse(url.absoluteString.contains(words), url.absoluteString)
            XCTAssertNil(url.query, url.absoluteString)
            XCTAssertTrue(try sentBody().description.contains(words), "call \(i)")
        }
    }

    /// Looking things up while somebody writes sends their words before they press Send.
    func testWhenTextMayBeLookedUp() {
        let open = Config(app: .init(name: "Penny")), onlyYou = Config(app: .init(name: "Penny"), isPrivate: true)
        XCTAssertNil(Similar.query("dark mode", config: onlyYou))
        XCTAssertNil(Similar.query("dark mode", config: nil))  // the settings haven't arrived
        XCTAssertEqual(Similar.query(" dark mode\n", config: open), "dark mode")
        XCTAssertEqual(Similar.query("dark", config: open), "dark")
        XCTAssertNil(Similar.query("dar ", config: open))
    }

    /// Settings from another app don't count as having arrived.
    @MainActor func testSettingsStartOverForAnotherApp() async throws {
        let m = YAModel.shared
        m.configure(appKey: "", apiURL: defaultAPIURL, demo: true, appName: "Penny")
        for _ in 0..<300 where m.config == nil { try await Task.sleep(nanoseconds: 10_000_000) }
        XCTAssertNotNil(Similar.query("dark mode", config: m.config))
        m.configure(appKey: "", apiURL: defaultAPIURL, demo: true, appName: "Otter")
        XCTAssertNil(Similar.query("dark mode", config: m.config))
    }

    func testCreateBodyOmitsNils() async throws {
        Stub.status = 200
        Stub.body = #"{"request":{"id":"a","number":1,"title":"T","body":"","status":"open","votes":1,"comments":0,"createdAt":1,"voted":true,"mine":true}}"#
        let created = try await stubbed().create(NewRequest(title: "T", body: "", context: RequestContext(topic: "charts")))
        XCTAssertEqual(created.request.id, "a")
        let json = try sentBody()
        XCTAssertEqual((json["context"] as? [String: String])?["topic"], "charts")
        XCTAssertNil(json["attachments"])
        XCTAssertNil(json["credit"])
    }

    // MARK: "Is it working now?"

    private func notice(_ id: String, _ requestId: String, _ kind: String, ask: Bool = false) -> Notice {
        Notice(id: id, kind: kind, requestId: requestId, title: "T", ask: ask)
    }
    private func news(_ ids: String...) -> WhatsNew {
        WhatsNew(items: ids.map { .init(id: $0, title: "", shipNote: nil, shippedAt: 1, mine: true) }, total: ids.count + 2)
    }

    func testReadsTheQuestion() async throws {
        Stub.status = 200
        Stub.body = #"{"app":{"name":"Penny"},"unseen":[{"id":"1","kind":"shipped","requestId":"a","title":"T","shipNote":null,"reply":null,"replyAttachments":[],"ask":true},{"id":"2","kind":"shipped","requestId":"b","title":"T","shipNote":null,"reply":null}]}"#
        let c = try await stubbed().config()
        XCTAssertEqual(c.unseen.map(\.ask), [true, false])
        XCTAssertFalse(c.isPrivate)
    }

    func testSendsTheAnswer() async throws {
        Stub.status = 200; Stub.body = #"{"ok":true}"#
        try await stubbed().outcome("req/1", working: false, note: "Still a dollar off")
        XCTAssertEqual(Stub.seen?.url?.absoluteString.hasSuffix("/v1/requests/req%2F1/outcome"), true)
        XCTAssertEqual(Stub.seen?.httpMethod, "POST")
        var sent = try sentBody()
        XCTAssertEqual(sent["working"] as? Bool, false)
        XCTAssertEqual(sent["note"] as? String, "Still a dollar off")
        try await stubbed().outcome("r1", working: true, note: nil)
        sent = try sentBody()
        XCTAssertEqual(sent["working"] as? Bool, true)
        XCTAssertNil(sent["note"])
    }

    func testAQuestionGoesFirst() {
        let all = [notice("1", "a", "reply"), notice("2", "b", "shipped"), notice("3", "a", "shipped", ask: true)]
        XCTAssertEqual(Ask.first(all, news: nil)?.id, "3")
        XCTAssertEqual(Ask.first(Array(all.prefix(2)), news: nil)?.id, "2")
        XCTAssertEqual(Ask.first(Array(all.prefix(1)), news: nil)?.id, "1")
        XCTAssertNil(Ask.first([], news: nil))
        // In the sheet too, and it leaves once it's answered while the others stay for the visit.
        XCTAssertEqual(Ask.onHome(all, news: nil, unseen: all).map(\.id), ["3", "1", "2"])
        XCTAssertEqual(Ask.onHome(all, news: news("b"), unseen: []).map(\.id), ["1"])
    }

    func testWhatsNewNeverHidesOrRepeatsAQuestion() {
        XCTAssertTrue(Ask.covered(news("a"), notice("1", "a", "shipped")))
        XCTAssertFalse(Ask.covered(news("a"), notice("1", "a", "shipped", ask: true)))
        let left = Ask.withoutAsked(news("a", "b"), [notice("1", "a", "shipped", ask: true)])
        XCTAssertEqual(left?.items.map(\.id), ["b"])
        XCTAssertEqual(left?.total, 3)
        XCTAssertNil(Ask.withoutAsked(news("a"), [notice("1", "a", "shipped", ask: true)]))
        XCTAssertEqual(Ask.withoutAsked(news("a"), [notice("1", "a", "shipped")])?.items.count, 1)
        XCTAssertNil(Ask.withoutAsked(nil, []))
    }

    /// Opening the request, or the sheet, must not answer the question for them.
    func testAQuestionIsNotSeenUntilItsAnswered() {
        let all = [notice("1", "a", "reply"), notice("2", "a", "shipped", ask: true), notice("3", "b", "reply")]
        XCTAssertEqual(Ask.told(all), ["1", "3"])
        XCTAssertEqual(Ask.told(all, about: "a"), ["1"])
        XCTAssertEqual(Ask.aboutSame(all, all[1]), ["1", "2"])
    }

    func testStepsOfTheQuestion() {
        var f = AskFlow()
        f.go(.stuck)
        XCTAssertTrue(f.send())
        XCTAssertFalse(f.send())       // one answer at a time
        f.go(.ask)
        XCTAssertEqual(f.step, .stuck) // and no going back while it's on its way
        f.failed("No connection")
        XCTAssertEqual(f.step, .stuck)
        XCTAssertEqual(f.error, "No connection")
        XCTAssertTrue(f.send())
        XCTAssertNil(f.error)
        f.sent(working: false)
        XCTAssertTrue(f.finished)
        XCTAssertEqual(f.goodbye, "Thanks. We'll look again and reply here.")
        var g = AskFlow()
        g.go(.later)
        XCTAssertEqual(g.goodbye, "No problem. We'll ask again next time.")
    }

    @MainActor func testAnswerThatFailsCanBeSentAgain() async throws {
        var done = 0, later = 0
        let ask = AskModel(notice: notice("1", "a", "shipped", ask: true), client: stubbed(), onDone: { done += 1 }, onLater: { later += 1 })
        func settled() async throws { for _ in 0..<300 where ask.flow.busy { try await Task.sleep(nanoseconds: 10_000_000) } }
        ask.stillStuck()
        ask.note = "  Same as before "
        Stub.status = 500; Stub.body = "{}"
        ask.answer(working: false)
        try await settled()
        XCTAssertEqual(ask.flow.error, "Something went wrong. Try again.")
        XCTAssertEqual(ask.note, "  Same as before ")
        ask.disappeared()
        XCTAssertEqual(done, 0)        // leaving without an answer keeps the question
        Stub.status = 200; Stub.body = #"{"ok":true}"#
        ask.answer(working: false)
        try await settled()
        XCTAssertEqual(ask.flow.step, .again)
        XCTAssertEqual(try sentBody()["note"] as? String, "Same as before")
        XCTAssertEqual(done, 1)        // already off the screen, so it's settled straight away
        ask.close()
        XCTAssertEqual([done, later], [1, 0])
    }

    @MainActor func testNotUpdatedYetWaits() async {
        var done = 0, later = 0
        let ask = AskModel(notice: notice("1", "a", "shipped", ask: true), client: stubbed(), onDone: { done += 1 }, onLater: { later += 1 })
        Stub.seen = nil
        ask.later()
        ask.disappeared()
        XCTAssertEqual([done, later], [0, 1])
        XCTAssertNil(Stub.seen)        // nothing is sent
    }

    /// The whole way through the model, on the demo: the card comes first, outlives being looked at, and doesn't come back once it's put off.
    @MainActor func testTheQuestionInTheApp() async throws {
        let m = YAModel.shared
        m.demoOptions = [.question, .onlyYou]
        m.configure(appKey: "", apiURL: defaultAPIURL, demo: true, appName: "Penny")
        defer { m.demoOptions = [] }
        for _ in 0..<300 where m.config == nil { try await Task.sleep(nanoseconds: 10_000_000) }
        XCTAssertTrue(m.only)
        let q = try XCTUnwrap(m.toastNotice)
        XCTAssertTrue(q.ask)
        m.markSeen(Ask.told(m.unseen, about: q.requestId))
        XCTAssertEqual(m.toastNotice, q)
        m.askLater(q)
        XCTAssertNotEqual(m.toastNotice, q)
        m.reload()
        try await Task.sleep(nanoseconds: 600_000_000)
        XCTAssertTrue(m.unseen.contains { $0.requestId == q.requestId })  // loaded again, with the older reply
        XCTAssertFalse(m.unseen.contains(where: \.ask))
        m.answered(q)
        XCTAssertFalse(m.unseen.contains { $0.requestId == q.requestId })
    }

    // MARK: apps where only the team reads what people write

    func testReadsPrivate() async throws {
        Stub.status = 200
        Stub.body = #"{"app":{"name":"Penny"},"private":true,"unseen":[]}"#
        let c = try await stubbed().config()
        XCTAssertTrue(c.isPrivate)
        Stub.body = #"{"requests":[{"id":"a","title":"The total is wrong","private":true,"last":{"body":"Thanks.\n Which phone is it on?","team":true,"at":1700000000000},"unread":true},{"id":"b","title":"Family plan?","createdAt":5}]}"#
        let rows = try await stubbed().mine()
        XCTAssertEqual(rows.map(\.isPrivate), [true, false])
        XCTAssertEqual(rows.map(\.unread), [true, false])
        XCTAssertEqual(rows[0].lastLine(app: "Penny"), "Penny: Thanks. Which phone is it on?")
        XCTAssertEqual(rows[1].lastLine(app: "Penny"), "You: Family plan?")
        XCTAssertEqual(rows[1].lastWord.at, 5)
    }

    private func everyWord(_ w: Words) -> [String] {
        [w.subtitle, w.greeting, w.placeholder, w.composerLabel, w.openSent, w.mineTitle, w.mineFailed, w.mineEmpty, w.newRequest, w.launcher, w.launcherHint,
         w.nudge, w.nudgeOpen, w.cardOpen] + [Words.askBar, Words.cardHeading, Words.cardDescription, Words.button, Words.buttonSub].map(w.entry)
    }

    func testOnlyYouNeverTalksAboutOtherPeople() {
        let w = Words(only: true, app: "Penny")
        for s in everyWord(w) + [w.sent, w.lock] {
            XCTAssertNil(s.range(of: "vote|request|popular|others|shape what's next", options: [.regularExpression, .caseInsensitive]), s)
        }
        XCTAssertTrue(w.greeting.contains("Only the Penny team sees what you send."))
        XCTAssertEqual(w.entry("Tell Penny anything"), "Tell Penny anything")  // the developer's own words stay
    }

    func testEveryoneReadsAsBefore() {
        XCTAssertEqual(everyWord(Words(only: false, app: "Penny")), [
            "Ideas, votes and what's new", "Hey! What would make Penny better for you?", "Ask for a feature…", "Ask for a feature", "View request", "Your requests",
            "Couldn't load your requests", "Requests you post or vote on show up here, with their status.", "Request a feature", "Feature requests",
            "Opens feature requests", "Ask for a feature or vote on what others want.", "Share an idea", "Suggest an idea",
            "Ask for a feature…", "Shape what's next", "Vote on ideas or suggest your own", "Request a feature", "Vote on what we build next",
        ])
    }

    /// The words the entry points come with are the ones `Words` knows to change.
    @MainActor func testEntryPointsHaveWordsForOnlyYou() async {
        let w = Words(only: true, app: "Penny")
        XCTAssertEqual(w.entry(YAAskBar().placeholder), "Message the team…")
        XCTAssertEqual(w.entry(YAFeatureCard().heading), "Message the Penny team")
        XCTAssertEqual(w.entry(YAFeatureCard().description), "Questions, ideas or bugs. Only the team sees it.")
        XCTAssertEqual(w.entry(YARequestButton().label), "Message the team")
        XCTAssertEqual(YARequestButton().sublabel.map(w.entry), "Questions, ideas or bugs")
    }

    // MARK: nothing open

    /// "No requests yet" is only said when that's true.
    func testEmptyStartScreen() {
        XCTAssertEqual(PopularPart(open: 2, shipped: nil), .list)
        XCTAssertEqual(PopularPart(open: 0, shipped: 3), .leftOut)
        XCTAssertEqual(PopularPart(open: 0, shipped: 0), .note("No requests yet. Yours could be the first."))
        XCTAssertEqual(PopularPart(open: 0, shipped: nil), .loading)
        XCTAssertEqual(PopularPart(open: 0, shipped: nil, shippedFailed: true), .note("No open requests right now."))
    }

    func testEmptyTabs() {
        func asked(_ s: RequestStatus...) -> [FeatureRequest] { s.enumerated().map { FeatureRequest(id: "\($0)", number: $0, title: "T", status: $1) } }
        for tab in [BoardTab.top, .new] {
            XCTAssertEqual(EmptyTab(tab, everything: []).title, "No requests yet")
            XCTAssertEqual(EmptyTab(tab, everything: []).message, "Tell us what you'd like next. Others can vote on it.")
            XCTAssertEqual(EmptyTab(tab, everything: asked(.shipped, .shipped)).title, "No open requests")
            XCTAssertEqual(EmptyTab(tab, everything: asked(.shipped, .shipped)).message, "See what's shipped, or ask for something new.")
            // Somebody asked, but it was turned down: nothing to see on the Shipped tab.
            XCTAssertEqual(EmptyTab(tab, everything: asked(.declined)).title, "No open requests")
            XCTAssertEqual(EmptyTab(tab, everything: asked(.declined)).message, "Tell us what you'd like next. Others can vote on it.")
            XCTAssertEqual(EmptyTab(tab, everything: nil).title, "No open requests")
        }
        XCTAssertEqual(EmptyTab(.shipped, everything: nil).title, "Nothing shipped yet")
    }

    func testDemoAllShipped() async throws {
        let c = DemoClient(appName: "Penny", options: .allShipped) { _ in }
        let open = try await c.list(sort: "top", status: "active")
        let everything = try await c.list(sort: "new", status: "all")
        XCTAssertTrue(open.isEmpty)
        XCTAssertEqual(EmptyTab(.top, everything: everything).title, "No open requests")
        XCTAssertEqual(PopularPart(open: open.count, shipped: everything.count), .leftOut)
    }

    // MARK: the demo

    func testDemoAsksAndHearsBack() async throws {
        let c = DemoClient(appName: "Penny", showsNews: false, options: .question) { _ in }
        let config = try await c.config()
        let first = try XCTUnwrap(Ask.first(config.unseen, news: config.whatsNew))
        XCTAssertTrue(first.ask)
        try await c.outcome(first.requestId, working: false, note: nil)
        let after = try await c.get(first.requestId)
        XCTAssertEqual(after.request?.status, .open)
        XCTAssertEqual(after.comments?.last?.body, "It's still not working for me.")
    }

    func testDemoOnlyYou() async throws {
        let c = DemoClient(appName: "Penny", options: [.onlyYou]) { _ in }
        let config = try await c.config()
        XCTAssertTrue(config.isPrivate)
        XCTAssertFalse(config.canCredit)
        let mine = try await c.mine()
        XCTAssertFalse(mine.isEmpty)
        XCTAssertTrue(mine.allSatisfy { $0.mine && $0.isPrivate && $0.votes == 1 })
        XCTAssertEqual(mine.map(\.lastWord.at), mine.map(\.lastWord.at).sorted(by: >))
        XCTAssertEqual(mine.first?.unread, true)
        _ = try await c.get(mine[0].id)
        let read = try await c.mine()
        XCTAssertEqual(read.first?.unread, false)
        let everyone = try await DemoClient(appName: "Penny") { _ in }.config()
        XCTAssertFalse(everyone.isPrivate)
        XCTAssertFalse(everyone.unseen.contains(where: \.ask))
    }

    // MARK: theme and nudge

    func testColorParsing() {
        XCTAssertEqual(RGBA(css: "#2B4BEE"), RGBA(43, 75, 238))
        XCTAssertEqual(RGBA(css: "#fff"), RGBA(255, 255, 255))
        XCTAssertEqual(RGBA(css: "rgb(10, 20, 30)"), RGBA(10, 20, 30))
        XCTAssertEqual(RGBA(css: "hsl(0, 100%, 50%)"), RGBA(255, 0, 0))
        XCTAssertNil(RGBA(css: "nope"))
    }

    func testThemeDerivesFromAccent() {
        XCTAssertTrue(Theme.resolve(.default, scheme: .dark).dark)
        XCTAssertFalse(Theme.resolve(Appearance(mode: .light), scheme: .dark).dark)
        XCTAssertTrue(Theme.resolve(Appearance(mode: .dark), scheme: .light).dark)
        XCTAssertEqual(Theme.resolve(Appearance(buttonRadius: .pill), scheme: .light).buttonRadius, 999)
        XCTAssertEqual(Theme.resolve(Appearance(buttonRadius: 12), scheme: .light).buttonRadius, 12)
        XCTAssertNil(Theme.resolve(.default, scheme: .light).buttonRadius)
    }

    /// The same rules as on the web: white on most colours, links that can be read, and no button lost in the sheet.
    func testColoursOnTheAccent() {
        func theme(_ css: String, _ scheme: ColorScheme = .light) -> Theme { Theme.resolve(Appearance(accent: RGBA(css: css)!.color), scheme: scheme) }
        for css in ["#2B4BEE", "#3b82f6", "#8b5cf6", "#ef4444", "#16a34a"] { XCTAssertEqual(theme(css).accentFg, RGBA(255, 255, 255).color, css) }
        for css in ["#ffc629", "#10b981"] { XCTAssertEqual(theme(css).accentFg, RGBA(css: "#0d1220")!.color, css) }
        XCTAssertEqual(theme("#2B4BEE").accentText, theme("#2B4BEE").accent)
        XCTAssertNotEqual(theme("#ffc629").accentText, theme("#ffc629").accent)
        // Black on a dark sheet, and a yellow so pale that it's lost on a white one.
        for lost in [theme("#000000", .dark), theme("#ffe066")] {
            XCTAssertEqual(lost.accent, lost.fg)
            XCTAssertEqual(lost.accentFg, lost.bg)
        }
    }

    func testNudgeSchedule() {
        let day = NudgeLogic.day
        let s = NudgeSettings(everyDays: 7, activeSeconds: 30, skipVisits: 1)
        let now = 100 * day
        // First visit is skipped, second is allowed.
        var m = NudgeLogic.countVisit(NudgeMemory(), now: now)
        XCTAssertFalse(NudgeLogic.isDue(m, settings: s, now: now))
        m = NudgeLogic.countVisit(m, now: now + NudgeLogic.visitGap + 1)
        XCTAssertEqual(m.visits, 2)
        XCTAssertTrue(NudgeLogic.isDue(m, settings: s, now: now + day))
        // Same visit (inside the gap) doesn't count twice.
        XCTAssertEqual(NudgeLogic.countVisit(m, now: now + NudgeLogic.visitGap + 60_000).visits, 2)
        // Never twice within the interval, and each dismissal doubles the wait (capped at 8x).
        m.lastShownAt = now
        XCTAssertFalse(NudgeLogic.isDue(m, settings: s, now: now + 6 * day))
        XCTAssertTrue(NudgeLogic.isDue(m, settings: s, now: now + 7 * day))
        m.dismissals = 1
        XCTAssertFalse(NudgeLogic.isDue(m, settings: s, now: now + 13 * day))
        XCTAssertTrue(NudgeLogic.isDue(m, settings: s, now: now + 14 * day))
        m.dismissals = 9
        XCTAssertFalse(NudgeLogic.isDue(m, settings: s, now: now + 55 * day))
        XCTAssertTrue(NudgeLogic.isDue(m, settings: s, now: now + 56 * day))
        // Opening the sheet recently holds it back too.
        m.dismissals = 0; m.lastShownAt = 0; m.lastEngagedAt = now
        XCTAssertFalse(NudgeLogic.isDue(m, settings: s, now: now + 3 * day))
        // Resolving: off wins, custom overrides the dashboard, automatic follows the server.
        XCTAssertNil(NudgeLogic.resolve(server: s, option: .off))
        XCTAssertNil(NudgeLogic.resolve(server: nil, option: .automatic))
        XCTAssertEqual(NudgeLogic.resolve(server: nil, option: .on), .defaults)
        XCTAssertEqual(NudgeLogic.resolve(server: s, option: .custom(NudgeSettings(everyDays: 1)))?.everyDays, 1)
    }

    func testRoutes() {
        XCTAssertEqual(YAModel.route(view: nil, requestId: "x", draft: nil, topic: nil, placeholder: nil), .detail(id: "x", from: nil))
        XCTAssertEqual(YAModel.route(view: nil, requestId: nil, draft: nil, topic: "charts", placeholder: nil),
                       .home(draft: nil, focus: true, topic: "charts", placeholder: "What would make charts better?"))
        XCTAssertEqual(YAModel.route(view: .new, requestId: nil, draft: "Q", topic: "search", placeholder: nil),
                       .home(draft: "Q", focus: true, topic: "search", placeholder: nil))
        XCTAssertEqual(YAModel.route(view: .shipped, requestId: nil, draft: nil, topic: nil, placeholder: nil), .board(tab: .shipped))
    }
}
