// Opens the widget in headless Chrome (react-native-web) and answers "Is it working now?" every way there is.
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
async function phone(name, { unseen = [reply, ask], whatsNew = null, scheme = "light", refuse = false, card = false, h = 844, w = 390 } = {}, steps) {
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setViewport({ width: w, height: h, deviceScaleFactor: 2 });
  await page.evaluateOnNewDocument(
    (given) => {
      const sent = (window.sent = []);
      let refuse = given.refuse;
      const real = window.fetch;
      window.fetch = async (url, init = {}) => {
        if (!String(url).startsWith("https://api.test")) return real(url, init);
        const path = String(url).slice("https://api.test/v1".length);
        if (init.method === "POST") sent.push([path, JSON.parse(init.body ?? "{}")]);
        if (path.endsWith("/outcome") && refuse) {
          refuse = false;
          return new Response("{}", { status: 500 });
        }
        const body = path === "/config" ? { app: { name: "Penny" }, watermark: false, identified: false, canCredit: false, unseen: given.unseen, whatsNew: given.whatsNew } : path.startsWith("/requests?") ? { requests: [] } : path === "/requests/r1" ? { request: { id: "r1", number: 1, title: "The total is wrong after I add a tip", body: "", status: "shipped", votes: 1, comments: 0, shipNote: null, shippedAt: Date.now(), context: null, creditName: null, createdAt: Date.now(), voted: true, mine: true }, comments: [], attachments: [] } : { ok: true };
        return new Response(JSON.stringify(body), { headers: { "content-type": "application/json" } });
      };
    },
    { unseen, whatsNew, refuse },
  );
  await page.goto(`http://127.0.0.1:${server.address().port}/?scheme=${scheme}${card ? "&card" : ""}`, { waitUntil: "load" });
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
const outcomes = async (it) => (await it.sent()).filter(([p]) => p.endsWith("/outcome"));

await Promise.all([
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
