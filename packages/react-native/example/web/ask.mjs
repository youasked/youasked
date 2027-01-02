// Opens the widget in headless Chrome (react-native-web), answers "Is it working now?" every way there is, and looks
// at an app where only the team reads what people write.
// Usage: node web/ask.mjs [folder for screenshots]   Needs Chrome (set CHROME) and puppeteer-core (see shots.mjs).
import { createRequire } from "node:module";
import { createServer } from "node:http";
import { mkdirSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const puppeteer = createRequire(process.env.PUPPETEER_FROM ?? import.meta.url)("puppeteer-core");
process.env.ENTRY = "ask.tsx";
await import("./build.mjs");

const out = process.argv[2];
if (out) mkdirSync(out, { recursive: true });
const web = resolve(dirname(fileURLToPath(import.meta.url)), "out");
const server = createServer((req, res) => {
  const js = req.url?.startsWith("/bundle.js");
  res.setHeader("content-type", js ? "text/javascript" : "text/html");
  res.end(readFileSync(resolve(web, js ? "bundle.js" : "index.html")));
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const browser = await puppeteer.launch({ executablePath: process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: true, args: ["--no-sandbox"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (yes, what, more = "") => {
  if (!yes) failed++;
  console.log(`${yes ? "PASS" : "FAIL"} ${what}${yes || !more ? "" : `: ${more}`}`);
};

const ask = { id: "n2", kind: "shipped", requestId: "r1", title: "The total is wrong after I add a tip", shipNote: "Fixed in version 2.1.", reply: null, ask: true };
const reply = { id: "n1", kind: "reply", requestId: "r1", title: ask.title, shipNote: null, reply: "Thanks, fixing it now." };

/** One phone: a page with the pretend API. `refuse` makes the first answer fail. */
async function phone(name, { unseen = [reply, ask], whatsNew = null, scheme = "light", refuse = false, card = false, entries = false, own = null, only = own !== null, slow = 0, shipped = [], h = 844, w = 390 } = {}, steps) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(
    (given) => {
      const sent = (window.sent = []);
      let refuse = given.refuse;
      const asked = (window.asked = []);
      const real = window.fetch;
      window.fetch = async (url, init = {}) => {
        if (!String(url).startsWith("https://api.test")) return real(url, init);
        const path = String(url).slice("https://api.test/v1".length);
        asked.push([init.method ?? "GET", path, init.body ?? "", init.referrerPolicy]);
        if (path === "/config" && given.slow) await new Promise((r) => setTimeout(r, given.slow));
        if (init.method === "POST") sent.push([path, JSON.parse(init.body ?? "{}")]);
        if (path.endsWith("/outcome") && refuse) {
          refuse = false;
          return new Response("{}", { status: 500 });
        }
        const body = path === "/config" ? { app: { name: "Penny" }, watermark: false, identified: false, canCredit: false, private: given.only, unseen: given.unseen, whatsNew: given.whatsNew } : path === "/me/requests" ? { requests: given.own ?? [] } : path === "/requests" ? { request: { id: "r5", number: 5, title: "Is there a family plan?", body: "", status: "open", votes: 1, comments: 0, shipNote: null, shippedAt: null, context: null, creditName: null, createdAt: Date.now(), voted: true, mine: true } } : path.startsWith("/requests?") ? { requests: path.includes("shipped") ? given.shipped : [] } : path === "/requests/r1" ? { request: { id: "r1", number: 1, title: "The total is wrong after I add a tip", body: "", status: given.own ? "open" : "shipped", votes: 1, comments: 0, shipNote: null, shippedAt: given.own ? null : Date.now(), context: null, creditName: null, createdAt: Date.now(), voted: true, mine: true }, comments: [], attachments: [] } : { ok: true };
        return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
      };
    },
    { unseen, whatsNew, refuse, own, only, shipped, slow },
  );
  await page.goto(`http://127.0.0.1:${server.address().port}/?scheme=${scheme}${card ? "&card" : ""}${entries ? "&entries" : ""}`, { waitUntil: "load" });
  await sleep(1100);
  const it = {
    page,
    text: () => page.evaluate(() => document.body.innerText),
    sent: () => page.evaluate(() => window.sent),
    tap: async (label) => {
      const hit = await page.evaluate((t) => {
        const all = [...document.querySelectorAll("[role=button],[tabindex]")].filter((e) => e.textContent?.trim() === t || e.getAttribute("aria-label") === t);
        all.at(-1)?.click();
        return all.length;
      }, label);
      if (!hit) ok(false, `${name}: there is a "${label}" to tap`, (await it.text()).slice(0, 200));
      await sleep(450);
    },
    shot: (n) => out && page.screenshot({ path: resolve(out, `${n}.png`) }),
  };
  await steps(it);
  ok(!errors.length, `${name}: no errors on the page`, errors.join(" | "));
  await page.close();
}
const mine = (id, number, title, more = {}) => ({ id, number, title, body: "", status: "open", votes: 1, comments: 1, shipNote: null, shippedAt: null, context: null, creditName: null, createdAt: Date.now() - 864e5, voted: true, mine: true, private: true, last: { body: title, team: false, at: Date.now() - 864e5 }, unread: false, ...more });
const talks = [
  mine("r1", 1, "The total is wrong after I add a tip", { last: { body: "Thanks. Which phone is it on?", team: true, at: Date.now() - 36e5 }, unread: true }),
  mine("r2", 2, "Can I pay with my friend's card?"),
  mine("r3", 3, "It doesn't open on the train", { status: "shipped" }),
];
/** Words that only make sense when people can read each other's requests. */
const SHARED = /Popular right now|No requests yet|Vote|vote|Request a feature|others can see|what others asked|Shape what's next/;
const outcomes = async (it) => (await it.sent()).filter(([p]) => p.endsWith("/outcome"));

/** Opens the sheet and writes something without sending it, then gives every call the app made. */
const typing = async (it, wait = 800) => {
  await it.page.evaluate(() => window.openYouAsked({ view: "home" }));
  await sleep(700);
  await it.page.type("textarea", "blood test");
  await sleep(wait);
  return it.page.evaluate(() => window.asked);
};
const quiet = { unseen: [], h: 700 };

await Promise.all([
  phone("typing, everyone reads", quiet, async (it) => {
    const all = await typing(it), looked = all.filter(([, p]) => p.includes("similar"));
    ok(looked.length === 1 && looked[0][0] === "POST" && looked[0][1] === "/requests/similar" && looked[0][2] === '{"q":"blood test"}', "typed text is looked up, in the body and not in the address", JSON.stringify(all));
    ok(all.every((c) => c[3] === "strict-origin"), "and on the web the browser doesn't add the page's address", JSON.stringify(all));
  }),
  phone("typing, only you", { ...quiet, only: true }, async (it) => {
    const all = await typing(it);
    ok(all.length > 1 && !JSON.stringify(all).includes("blood"), "with only you, nothing is looked up and nothing is sent while typing", JSON.stringify(all));
  }),
  phone("typing, before the settings are here", { ...quiet, slow: 4000 }, async (it) => {
    const all = await typing(it, 500);
    ok(!JSON.stringify(all).includes("blood"), "before we know who can read it, nothing is sent", JSON.stringify(all));
    await sleep(2800);
    ok((await it.page.evaluate(() => window.asked)).some(([, p]) => p === "/requests/similar"), "and once we know everyone can, it's looked up");
  }),
  phone("works", {}, async (it) => {
    const t = await it.text();
    ok(t.includes("Is it working now?") && t.includes("The total is wrong") && t.includes("Fixed in version 2.1."), "they're asked, with their own words and the note", t);
    ok(!t.includes("New reply about"), "an older reply doesn't go first", t);
    await it.shot("1-question");
    await it.tap("Working now");
    await sleep(200);
    ok((await it.text()).includes("Great, thanks for telling us."), "they're thanked");
    await it.shot("2-thanks");
    await sleep(2700);
    const after = await it.text();
    ok(!after.includes("New reply about") && !after.includes("Is it working now?"), "no older card comes up after the answer", after);
    ok(JSON.stringify(await outcomes(it)) === JSON.stringify([["/requests/r1/outcome", { working: true }]]), "the answer is sent once", JSON.stringify(await outcomes(it)));
  }),
  phone("stuck", { refuse: true }, async (it) => {
    await it.tap("Still stuck");
    ok((await outcomes(it)).length === 0, "nothing is sent before they press Send");
    await it.page.type("textarea", "Still says $0");
    await it.shot("3-stuck");
    await it.tap("Send");
    ok((await it.text()).includes("Something went wrong. Try again."), "a failed answer says so");
    ok((await it.page.$eval("textarea", (e) => e.value)) === "Still says $0", "and keeps what they wrote");
    await it.shot("4-failed");
    await it.tap("Send");
    ok((await it.text()).includes("We'll look again and reply here."), "then it goes through");
    ok(JSON.stringify((await outcomes(it)).at(-1)) === JSON.stringify(["/requests/r1/outcome", { working: false, note: "Still says $0" }]), "with what they see");
  }),
  phone("old version", { unseen: [ask] }, async (it) => {
    await it.tap("I haven't updated yet");
    ok((await it.text()).includes("We'll ask again next time."), "they hear what happens next");
    await sleep(2700);
    ok(!(await it.text()).includes("Is it working now?"), "somebody without the update can put it off");
    ok((await it.sent()).length === 0, "and nothing is sent or marked as read", JSON.stringify(await it.sent()));
    await it.page.reload({ waitUntil: "load" });
    await sleep(1100);
    ok((await it.text()).includes("Is it working now?"), "they're asked again when the app starts again");
  }),
  phone("in the sheet", { whatsNew: { total: 2, items: [{ id: "r1", title: ask.title, shipNote: null, shippedAt: Date.now(), mine: true }, { id: "r9", title: "Dark mode", shipNote: null, shippedAt: Date.now(), mine: false }] } }, async (it) => {
    await it.tap("Feature requests");
    await sleep(900);
    const t = await it.text();
    ok(t.includes("Is it working now?") && t.includes("Dark mode"), "the question is in the sheet too, next to what's new", t);
    ok(t.split("The total is wrong").length - 1 <= 2 && !t.includes("You asked for this"), "the same fix isn't told again under what's new", t);
    ok(!(await it.sent()).some(([p, b]) => p === "/notifications/seen" && b.ids.includes("n2")), "opening the sheet doesn't count as an answer");
    await it.shot("5-sheet");
    await it.tap("Working now");
    await sleep(3000);
    ok(!(await it.text()).includes("Is it working now?"), "and it goes once it's answered");
  }),
  phone("answers and closes at once", {}, async (it) => {
    await it.tap("Feature requests");
    await sleep(900);
    await it.tap("Working now");
    await it.tap("Close");
    await sleep(900);
    ok(!(await it.text()).includes("Is it working now?"), "answering and closing straight away: they're not asked again", await it.text());
  }),
  phone("opens the request first", { unseen: [ask], card: true }, async (it) => {
    ok(!(await it.text()).includes("You asked for The total"), "the card on the page doesn't say it's live while they're being asked", await it.text());
    await it.page.evaluate(() => window.openYouAsked({ requestId: "r1" }));
    await sleep(1200);
    ok((await it.text()).includes("YA-1"), "they read the request itself", await it.text());
    await it.tap("Close");
    await sleep(900);
    ok((await it.text()).includes("Is it working now?"), "and are still asked afterwards: reading it isn't an answer", await it.text());
  }),
  phone("a new thing", { unseen: [{ ...ask, ask: undefined }] }, async (it) => {
    const t = await it.text();
    ok(t.includes("It's live") && !t.includes("Is it working now?"), "something new is only said to be live", t);
  }),
  phone("only you, first time", { unseen: [], own: [], entries: true }, async (it) => {
    const page = await it.text();
    ok(["Message the team…", "Message the Penny team", "Send a message", "Questions, ideas or bugs"].every((w) => page.includes(w)) && !SHARED.test(page), "only you: every way in talks about writing to the team", page);
    await it.shot("8-only-entries");
    await it.page.evaluate(() => window.openYouAsked());
    await sleep(1200);
    const t = await it.text();
    ok(t.includes("Only the Penny team sees what you send.") && !t.includes("Your conversations") && !SHARED.test(t), "only you: a first visit promises it's private, with no empty list", t);
    await it.shot("9-only-first");
    await it.page.type("textarea", "Is there a family plan?");
    await it.tap("Send");
    await sleep(1400);
    const sent = await it.text();
    ok(sent.includes("Sent. Only the Penny team can see it") && !SHARED.test(sent), "only you: and says so again once it's sent", sent);
    await it.shot("10-only-sent");
  }),
  phone("only you, with conversations", { unseen: [], own: talks }, async (it) => {
    await it.page.evaluate(() => window.openYouAsked());
    await sleep(1200);
    const t = await it.text();
    ok(t.includes("Your conversations") && t.includes("Penny: Thanks. Which phone is it on?") && t.includes("You: Can I pay") && !SHARED.test(t), "only you: their own conversations, with the last word in each", t);
    await it.shot("11-only-list");
    await it.page.evaluate(() => window.openYouAsked({ requestId: "r1" }));
    await sleep(1000);
    const one = await it.text();
    ok(one.includes("YA-1") && one.includes("Private. Only the Penny team") && !one.includes("You asked for this") && !SHARED.test(one), "only you: no vote button on a conversation", one);
    await it.shot("12-only-one");
    await it.page.evaluate(() => window.openYouAsked({ view: "board" }));
    await sleep(1000);
    const board = await it.text();
    ok(board.includes("Your conversations") && board.includes("New message") && !SHARED.test(board), "only you: a link to the board opens their conversations", board);
  }),
  phone("everyone", { unseen: [], entries: true }, async (it) => {
    const page = await it.text();
    ok(["An idea, or what's not working…", "Shape what's next", "Vote on what we build next"].every((w) => page.includes(w)), "everyone: the words are as they were", page);
  }),
  phone("everyone, with a private one", { unseen: [], only: false, own: [mine("r2", 2, "Can I pay with my friend's card?"), mine("r4", 4, "Dark mode", { private: false })] }, async (it) => {
    await it.page.evaluate(() => window.openYouAsked({ view: "mine" }));
    await sleep(1000);
    const votes = await it.page.evaluate(() => [...document.querySelectorAll("[aria-label*=' vote']")].map((e) => e.getAttribute("aria-label")));
    ok((await it.text()).includes("friend's card") && votes.length === 1 && votes[0].includes("Dark mode"), "everyone: no vote button on the one only they can see", votes.join(" | "));
    await it.shot("13-mixed");
  }),
  phone("everything has shipped", { unseen: [], shipped: [mine("r3", 3, "It doesn't open on the train", { status: "shipped", shippedAt: Date.now() - 864e5, private: false })] }, async (it) => {
    await it.page.evaluate(() => window.openYouAsked());
    await sleep(1200);
    const t = await it.text();
    ok(t.includes("Recently shipped") && !t.includes("No requests yet") && !t.includes("Popular right now"), "everything has shipped: the start screen doesn't say there are no requests yet", t);
    await it.shot("14-shipped-start");
    await it.page.evaluate(() => window.openYouAsked({ view: "board" }));
    await sleep(1000);
    const board = await it.text();
    ok(board.includes("No open requests") && !board.includes("No requests yet"), "and nor does the board", board);
    await it.shot("15-shipped-board");
  }),
  phone("nobody has asked yet", { unseen: [] }, async (it) => {
    await it.page.evaluate(() => window.openYouAsked());
    await sleep(1200);
    ok((await it.text()).includes("No requests yet. Yours could be the first."), "an app nobody has asked anything of says so", await it.text());
  }),
  phone("dark", { scheme: "dark", unseen: [ask] }, async (it) => it.shot("6-dark")),
  phone("small", { w: 320, h: 568, unseen: [{ ...ask, title: "When I add a tip and split between seven people the total at the bottom is a dollar more than the bill and my friends think I'm cheating" }] }, async (it) => {
    const wide = await it.page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
    ok(!wide, "it fits a small phone");
    await it.shot("7-small");
  }),
]);
await browser.close();
server.close();
process.exit(failed ? 1 : 0);
