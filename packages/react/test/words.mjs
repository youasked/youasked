// Opens every screen of the widget in a real browser and checks that all its words can be replaced, that they follow a
// language change without a reload, that a conversation with pictures opens at its newest message, and that nothing shows
// where the app isn't on.
// Run: node test/words.mjs [folder for screenshots]. Needs Chrome (set CHROME to use another path). The parts run at the
// same time: "words" opens every screen, "chat" does languages and pictures, "off" is an app that isn't on, or has no key, "sent" reads the calls a
// real server on another address gets.
import { build } from "esbuild";
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";

const shots = process.argv[2];
const half = process.env.HALF;
if (!half) {
  const run = (h) => new Promise((r) => spawn(process.execPath, process.argv.slice(1), { stdio: "inherit", env: { ...process.env, HALF: h } }).on("exit", r));
  process.exit((await Promise.all([run("words"), run("chat"), run("off"), run("sent")])).some(Boolean) ? 1 : 0);
}
const dir = mkdtempSync(join(tmpdir(), "ya-words-"));
await build({ entryPoints: [new URL("./page.tsx", import.meta.url).pathname], bundle: true, splitting: true, format: "esm", jsx: "automatic", outdir: join(dir, "js"), logLevel: "error" });
const { readFileSync } = await import("node:fs");
const svg = (h, w) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><rect width="${w}" height="${h}" fill="#9bb7e8"/></svg>`;
/** A server of its own, like ours: what the browser really sends it. `only` is an app where just the team reads, `slow` holds back its settings. */
const got = [], ours = { only: false, slow: 0 };
const api = createServer((q, r) => {
  const cors = { "access-control-allow-origin": q.headers.origin ?? "*", "access-control-allow-headers": "*, content-type, x-youasked-key, x-youasked-user, x-youasked-sig, x-youasked-anon, x-youasked-client", "access-control-allow-methods": "GET,POST,DELETE", "content-type": "application/json" };
  let body = "";
  q.on("data", (d) => (body += d)).on("end", () => {
    if (q.method === "OPTIONS") return r.writeHead(204, cors).end();
    got.push({ method: q.method, url: q.url, referer: q.headers.referer, body });
    const say = (x) => r.writeHead(200, cors).end(JSON.stringify(x));
    const one = { id: "r1", number: 1, title: "Dark mode", body: "", status: "open", votes: 1, comments: 0, shipNote: null, shippedAt: null, context: null, creditName: null, createdAt: Date.now(), voted: false, mine: true };
    if (q.url === "/v1/config") return setTimeout(say, ours.slow, { app: { name: "Shop" }, mode: "live", watermark: false, identified: true, canCredit: false, private: ours.only, unseen: [], whatsNew: null });
    say(q.url === "/v1/requests" ? { request: one } : { requests: q.url.includes("similar") ? [one] : [] });
  });
});
await new Promise((r) => api.listen(0, "127.0.0.1", r));
const server = createServer((q, r) => {
  const u = new URL(q.url, "http://x");
  // Pictures arrive late, like on a phone.
  if (u.pathname === "/pic") return setTimeout(() => r.writeHead(200, { "content-type": "image/svg+xml", "cache-control": "no-store" }).end(svg(u.searchParams.get("h"), u.searchParams.get("w"))), 500);
  if (u.pathname.startsWith("/js/")) return r.writeHead(200, { "content-type": "text/javascript" }).end(readFileSync(join(dir, u.pathname)));
  // Like a site that tells browsers to send its whole addresses along.
  r.writeHead(200, { "content-type": "text/html", "referrer-policy": "unsafe-url" }).end('<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><body style="margin:0;font-family:system-ui"><div id="app"></div><script type="module" src="/js/page.js"></script>');
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const chrome = spawn(process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", ["--headless=new", "--remote-debugging-port=0", "--host-resolver-rules=MAP shop.example 127.0.0.1", `--user-data-dir=${join(dir, "chrome")}`, "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let failed = 0;
const ok = (yes, what, more = "") => {
  if (!yes) failed++;
  console.log(`${yes ? "PASS" : "FAIL"} ${what}${yes || !more ? "" : `: ${more}`}`);
};
try {
  const port = await new Promise((r) => chrome.stderr.on("data", (d) => { const m = /127\.0\.0\.1:(\d+)/.exec(d); if (m) r(m[1]); }));
  let page;
  while (!page) { page = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find((t) => t.type === "page"); if (!page) await sleep(100); }
  const ws = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((r) => (ws.onopen = r));
  let n = 0;
  const waiting = new Map();
  const errors = [];
  const said = [];
  ws.onmessage = (m) => {
    const d = JSON.parse(m.data);
    if (d.id) { waiting.get(d.id)(d); waiting.delete(d.id); }
    if (d.method === "Runtime.exceptionThrown") errors.push(d.params.exceptionDetails.exception?.description?.slice(0, 300));
    if (d.method === "Runtime.consoleAPICalled") said.push(d.params.args.map((a) => a.value ?? "").join(" "));
    if (d.method === "Runtime.consoleAPICalled" && d.params.type === "error") errors.push(d.params.args.map((a) => a.value ?? a.description).join(" ").slice(0, 300));
  };
  const send = (method, params = {}) => new Promise((r) => { waiting.set(++n, r); ws.send(JSON.stringify({ id: n, method, params })); });
  const ev = async (code) => {
    const d = await send("Runtime.evaluate", { expression: `(async()=>{${code}})()`, awaitPromise: true, returnByValue: true });
    if (d.result?.exceptionDetails) throw new Error(d.result.exceptionDetails.exception?.description);
    return d.result?.result?.value;
  };
  const size = (w, h) => send("Emulation.setDeviceMetricsOverride", { width: w, height: h, deviceScaleFactor: 2, mobile: w < 600 });
  const shot = async (name) => shots && writeFileSync(join(shots, `${name}.png`), Buffer.from((await send("Page.captureScreenshot", { format: "png" })).result.data, "base64"));
  await send("Runtime.enable");
  await send("Page.enable");
  await size(375, 740);
  const visit = async (host, path = "/") => {
    await send("Page.navigate", { url: `http://${host}:${server.address().port}${path}` });
    for (let i = 0; i < 100 && !(await ev("return !!window.T && location.hostname === '" + host + "'")); i++) await sleep(50);
  };
  await visit("127.0.0.1");

  // Everything readable or announced, minus the markers. Latin letters that remain are words nobody could translate.
  const seen = new Set();
  const read = `const out=[];const w=document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    while(w.nextNode()){const p=w.currentNode.parentElement;if(!p.closest("script,style"))out.push(p.textContent)}
    for(const e of document.querySelectorAll("*"))for(const a of ["aria-label","placeholder","title","alt"])if(e.getAttribute(a))out.push(e.getAttribute(a));
    return [...new Set(out)]`;
  const strip = (t) => { for (let was; was !== t; ) { was = t; t = t.replace(/⟦(\w+)[^⟦⟧]*⟧/g, (_, k) => (seen.add(k), "")); } return t; };
  const check = async (what) => {
    await sleep(150);
    const left = (await ev(read)).map(strip).filter((t) => /[A-Za-z]{2,}/.test(t.replace(/YA-\d+/g, "")));
    ok(!left.length, `${what}: every word can be replaced`, JSON.stringify(left).slice(0, 400));
  };
  const start = (set, props = "") => ev(`T.start(${set}, {strings:T.marked, locale:"ja", offset:0, ${props}}); await new Promise(r=>setTimeout(r,140))`);
  const press = (key, i = 0) => ev(`const b=[...document.querySelectorAll("button,a")].filter(b=>(b.textContent+"|"+(b.getAttribute("aria-label")??"")).includes("⟦${key} ")); b[${i}]?.click(); return b.length`);
  const type = (sel, text) => ev(`const e=document.querySelector("${sel}"); const set=Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype,"value").set; set.call(e,"${text}"); e.dispatchEvent(new Event("input",{bubbles:true}))`);
  const open = (o) => ev(`T.open(${o}); await new Promise(r=>setTimeout(r,350))`);

  if (half === "off") {
    const pieces = "[...document.querySelectorAll('.ya-scope button, .ya-scope .ya-card')].filter((e) => e.offsetParent !== null || getComputedStyle(e).position === 'fixed').length";
    const look = () => ev(`return {pieces: ${pieces}, calls: T.state.calls, text: document.body.innerText}`);

    await visit("shop.example");
    await start(`{off:true}`);
    await sleep(400);
    let now = await look();
    ok(now.pieces === 0, "an app that isn't on: nothing shows on a live site", `${now.pieces} pieces`);
    ok(said.some((s) => /test mode/.test(s)), "and the console says why", said.join(" | "));
    await open("{}");
    ok(!(await ev("return !!document.querySelector('.ya-panel')")), "a button of the app's own opens nothing");

    await visit("shop.example");
    said.length = 0;
    await start(`{}`, `appKey:undefined`);
    await sleep(400);
    now = await look();
    ok(now.pieces === 0 && now.calls === 0, "no key on a live site: nothing shows and nothing is asked", JSON.stringify(now).slice(0, 200));
    ok(said.length === 1 && /appKey/.test(said[0]), "and the console says it once", said.join(" | "));
    await shot("off-live");

    await visit("127.0.0.1");
    said.length = 0;
    await start(`{}`, `appKey:undefined, strings:{}, locale:"en"`);
    await sleep(900);
    now = await look();
    ok(now.pieces > 6 && now.calls === 0, "no key on this computer: a demo, and nothing leaves it", JSON.stringify(now).slice(0, 200));
    ok(said.length === 1 && /npx youasked init/.test(said[0]), "the console says how to connect it", said.join(" | "));
    await open("{}");
    await sleep(600);
    ok(/npx youasked init/.test(await ev("return document.querySelector('.ya-panel')?.innerText ?? ''")), "and so does the sheet");
    await shot("off-demo");
    await start(`{}`, `appKey:undefined, demo:true, strings:{}, locale:"en"`);
    await open("{}");
    ok(!/npx youasked init/.test(await ev("return document.querySelector('.ya-panel')?.innerText ?? 'x npx youasked init'")), "a demo somebody asked for doesn't mention it");

    // Our server can't be reached: the card must not wait for ever, and it fills itself once we can be reached again.
    const card = () => ev(`return {grey: document.querySelectorAll(".ya-card .ya-skel").length, button: !!document.querySelector(".ya-card .ya-btn"), rows: document.querySelectorAll(".ya-card .ya-list > *").length}`);
    for (const [what, path] of [["the settings", "/config"], ["the requests", "/requests?"]]) {
      await visit("shop.example");
      await start(`{down:"${path}"}`);
      await sleep(400);
      const c = await card();
      ok(c.grey === 0 && c.button, `${what} can't be loaded: no grey boxes for ever, the card keeps its button`, JSON.stringify(c));
      await shot(`down-${path.slice(1, 5)}`);
    }
    for (const event of ["visibilitychange", "online"]) {
      await visit("shop.example");
      await start(`{down:"/config"}`);
      await ev(`T.state.down = ""; (${event === "online"} ? window : document).dispatchEvent(new Event("${event}"))`);
      await sleep(400);
      const c = await card();
      ok(c.grey === 0 && c.rows === 1, `back after ${event}: the card fills itself`, JSON.stringify(c));
    }

    // Astro's and Turbo's page transitions: a new <body>, and everything in <head> that the next page doesn't have goes.
    await visit("127.0.0.1");
    await start(`{}`, `strings:{}, locale:"en", appearance:{}`);
    await sleep(400);
    await ev(`const next = document.createElement("body"); next.style.background = "#0b1020"; next.append(document.querySelector("#app"));
      document.querySelectorAll("head style").forEach((e) => e.remove()); document.body.replaceWith(next)`);
    await sleep(400);
    const after = await ev(`const f = document.querySelector(".ya-fab"); return f ? getComputedStyle(f).position + " " + f.closest(".ya-scope").dataset.yaMode : "gone"`);
    ok(after === "fixed dark", "a page transition: the launcher moves to the new page, with its styles and in the new page's light or dark", after);
    await open("{}");
    await sleep(500);
    ok(await ev("return !!document.querySelector('.ya-panel') && document.body.contains(document.querySelector('.ya-panel'))"), "and the sheet opens there");

    // The widget sits around somebody's whole app, so nothing their onOpen does may take that down.
    for (const [what, code] of [["is async", "async () => { window.told++ }"], ["throws", "() => { window.told++; throw new Error('theirs') }"]]) {
      await visit("127.0.0.1");
      await ev("window.told = 0");
      await start(`{}`, `strings:{}, locale:"en", onOpen:${code}`);
      for (let i = 0; i < 2; i++) {
        await open("{}");
        await ev(`document.querySelector(".ya-panel [aria-label='Close']").click(); await new Promise(r=>setTimeout(r,500))`);
      }
      const left = await ev(`return {told: window.told, app: !!document.querySelector("#pieces"), sheet: !!document.querySelector(".ya-panel")}`);
      ok(left.told === 2 && left.app && !left.sheet, `an onOpen that ${what}: called each time, and the app stays`, JSON.stringify(left));
    }
    const theirs = errors.filter((e) => /^Error: theirs/.test(e));
    ok(theirs.length === 2, "and an error in it still shows in the console", errors.join(" | ").slice(0, 300));
    errors.splice(0, errors.length, ...errors.filter((e) => !theirs.includes(e)));
  } else if (half === "sent") {
    const url = `http://127.0.0.1:${api.address().port}`;
    const page = "/orders/17?email=maya@example.com#token=xyz";
    const begin = async (o) => { Object.assign(ours, { only: false, slow: 0 }, o); got.length = 0; await visit("127.0.0.1", page); await start(`{real:true}`, `strings:{}, locale:"en", apiUrl:"${url}"`); await sleep(300); await open("{}"); };
    const press = () => ev(`[...document.querySelectorAll(".ya-panel button")].find((b) => b.getAttribute("aria-label") === "Send").click(); await new Promise(r=>setTimeout(r,1100))`);
    const looked = () => got.filter((g) => g.url.includes("similar"));
    await begin();
    await type(".ya-panel textarea", "blood test");
    await sleep(600);
    ok(looked().length === 1 && looked()[0].method === "POST" && looked()[0].url === "/v1/requests/similar" && looked()[0].body === '{"q":"blood test"}', "typed text is looked up, in the body", JSON.stringify(looked()));
    await press();
    ok(!got.some((g) => /blood/.test(g.url)), "typed text is in no address", got.map((g) => g.url).join(" "));
    const sent = JSON.parse(got.find((g) => g.method === "POST" && g.url === "/v1/requests")?.body ?? "{}");
    ok(sent.title === "blood test" && sent.context?.path === "/orders/17", "the request says which page it was on, up to the ?", JSON.stringify(sent));
    ok(!/maya@example|xyz/.test(JSON.stringify(got)), "what comes after ? and # in the page's address is never sent", JSON.stringify(got.find((g) => /maya@example|xyz/.test(JSON.stringify(g)))));
    ok(got.every((g) => !g.referer || new URL(g.referer).pathname === "/"), "nor does the browser add the page to each call", got[0]?.referer);

    await begin({ only: true });
    await type(".ya-panel textarea", "blood test");
    await sleep(700);
    ok(got.length > 1 && !looked().length && !/blood/.test(JSON.stringify(got)), "with only you, nothing is looked up and nothing is sent while typing", JSON.stringify(got));
    await press();
    ok(got.some((g) => g.url === "/v1/requests" && g.body.includes("blood test")) && !looked().length, "it's sent when they press Send");

    await begin({ only: true, slow: 1500 });
    await type(".ya-panel textarea", "blood test");
    await sleep(700);
    ok(!/blood/.test(JSON.stringify(got)), "before we know who can read it, nothing is sent either", JSON.stringify(got));
    await begin({ slow: 1500 });
    await type(".ya-panel textarea", "blood test");
    for (let i = 0; i < 80 && !looked().length; i++) await sleep(100);
    ok(looked().length === 1, "and once we know everyone can, it's looked up", `${JSON.stringify(got.map((g) => g.url))} ${await ev("return document.querySelector(\".ya-panel textarea\")?.value")}`);
  } else if (half === "words") {
  // ---------------------------------------------------------------- an app with a public board
  await start(`{list:[T.req("1"),T.req("2",{status:"shipped",shippedAt:Date.now()-3*864e5,mine:true}),T.req("3",{votes:1,voted:true,status:"in_progress"})], config:{unseen:[T.notice("n1")]}}`);
  await check("the pieces in the page and the it's-live card");
  await press("dismiss");
  await open("{}");
  await check("the start screen");
  await type(".ya-composer-input", "你好你好");
  await sleep(500);
  await check("the start screen while typing");
  await press("send");
  await check("while it sends");
  await sleep(900);
  await check("after sending");
  await press("seeOthers");
  await check("the board");
  await press("tabShipped");
  await check("the shipped tab");
  await press("yours");
  await check("your requests, empty");
  await start(`{mine:[T.req("7",{mine:true,private:true}),T.req("8",{mine:true})]}`);
  await open(`{view:"mine"}`);
  const votes = await ev(`return [...document.querySelectorAll(".ya-panel .ya-row")].map((e) => !!e.querySelector(".ya-vote"))`);
  ok(JSON.stringify(votes) === "[false,true]", "your requests: no vote button on the one only you can see", JSON.stringify(votes));
  await start(`{list:[T.req("1")]}`);
  await open(`{topic:"图表"}`);
  await check("asked about one topic");
  await ev("T.state.fail='looks_like_spam'");
  await type(".ya-composer-input", "你好你好");
  await press("send");
  await sleep(900);
  await check("a message that was refused");
  for (const [code, key] of [["slow_down", "errorSlowDown"], ["bad_signature", "errorIdentity"], ["title_too_short", "errorTooShort"], ["network", "errorNetwork"], ["whatever", "errorOther"]]) {
    await ev(`T.state.fail='${code}'`);
    await press("send");
    await sleep(900);
    await check(`error ${key}`);
  }
  await start(`{list:[]}`);
  await open("{}");
  await check("the start screen of an empty board");
  await open(`{view:"board"}`);
  await check("an empty board");
  await press("tabShipped");
  await check("an empty shipped tab");
  // Nothing is open, and everything people asked for has shipped.
  await start(`{list:[],shipped:[T.req("2",{status:"shipped",shippedAt:Date.now()-3*864e5})]}`);
  await open("{}");
  await check("the start screen when everything has shipped");
  let text = await ev(`return document.querySelector(".ya-panel").innerText`);
  ok(text.includes("recentlyShipped") && !text.includes("emptyPopular") && !text.includes("⟦popular"), "everything has shipped: it doesn't say there are no requests yet", text.slice(0, 300));
  await press("all");
  await press("tabTop");
  await check("an empty board when everything has shipped");
  text = await ev(`return document.querySelector(".ya-panel").innerText`);
  ok(text.includes("emptyOpenText") && !text.includes("emptyBoard"), "and nor does the board", text.slice(0, 300));
  await start(`{list:[],shipped:[]}`);
  await open("{}");
  text = await ev(`return document.querySelector(".ya-panel").innerText`);
  ok(text.includes("emptyPopular"), "an app nobody has asked anything of says so", text.slice(0, 300));
  await check("the start screen with no requests at all");
  await start(`{detail:{request:T.req("1",{status:"planned",voted:true,mine:true,source:"reddit",sourceUrl:"https://x.test"}),comments:T.talk.slice(0,2).map(c=>({...c,mine:false,team:false})),canDelete:true,attachments:T.pics.slice(0,1)}}`);
  await open(`{requestId:"1"}`);
  await check("one request");
  await press("tryEarly");
  await press("deleteRequest");
  await check("one request, asking before it's deleted");
  await start(`{detail:{request:T.req("1",{status:"shipped",shippedAt:Date.now(),shipNote:null,creditName:"安娜",source:"appstore"}),comments:[]}}`);
  await open(`{requestId:"1"}`);
  await check("a shipped request");
  for (const s of ["declined", "closed", "pending"]) {
    await start(`{detail:{request:T.req("1",{status:"${s}"}),comments:[]}}`);
    await open(`{requestId:"1"}`);
    await check(`a request that is ${s}`);
  }
  await start(`{config:{whatsNew:{total:7,items:[{id:"1",title:"标题",shipNote:null,shippedAt:Date.now(),mine:true}]}}}`);
  await check("the what's-new card");
  await press("seeWhatsNew");
  await check("what's new in the chat");
  await start(`{config:{unseen:[T.notice("n1",{shipNote:null}),T.notice("n2",{kind:"reply",requestId:"2",reply:"回复",replyAttachments:T.pics})]}}`);
  await open("{}");
  await check("notices in the chat");
  await start(`{}`, `nudge:{everyDays:1,activeSeconds:1,skipVisits:0}`);
  await ev("await new Promise(r=>setTimeout(r,2600))");
  await check("the corner message");
  await start(`{}`, `nudge:{everyDays:1,activeSeconds:1,skipVisits:0}, persona:{name:"安娜 李",role:"创始人"}`);
  await ev("await new Promise(r=>setTimeout(r,2600))");
  await check("the corner message from a person");

  // ---------------------------------------------------------------- private conversations
  await start(`{config:{private:true}}`);
  await check("the pieces in a private app");
  await open("{}");
  await check("the private start screen");
  await type(".ya-composer-input", "你好你好");
  await press("send");
  await sleep(1000);
  await check("after a private message");
  await open(`{view:"mine"}`);
  await check("your conversations, empty");
  await start(`{config:{private:true}, mine:[1,2,3,4,5].map(i=>T.req(String(i),{private:true,unread:i===1,last:{body:"回复",team:i%2===1,at:Date.now()-i*36e5}}))}`, `persona:{name:"安娜"}`);
  await open("{}");
  await check("your conversations");
  await press("seeAll");
  await check("all your conversations");
  await start(`{config:{private:true}, detail:{request:T.req("1",{private:true,comments:0}),comments:[],canDelete:true}}`);
  await open(`{requestId:"1"}`);
  await check("a new conversation");
  await press("deleteMessage");
  await check("a new conversation, asking before it's deleted");
  await start(`{config:{private:true}, detail:{request:T.req("1",{private:true,createdAt:Date.now()}),comments:T.talk.map(c=>({...c,attachments:T.pics.slice(0,1)})),attachments:T.pics.slice(0,1)}}`);
  await open(`{requestId:"1"}`);
  await check("a conversation with pictures");
  await start(`{config:{private:true,unseen:[T.notice("n",{kind:"reply",reply:"回复回复",replyAttachments:T.pics})]}}`);
  await check("the reply card with words and pictures");
  ok(await ev(`return document.querySelector(".ya-toast-pics")?.textContent.includes("pictures_other 3")`), "the card says how many pictures came with it");
  await start(`{config:{private:true,unseen:[T.notice("n",{kind:"reply",reply:"",replyAttachments:T.pics.slice(0,1)})]}}`);
  await check("the reply card with only a picture");
  await start(`{config:{private:true,unseen:[T.notice("n",{ask:true})]}}`);
  await check("is it working now?");
  await press("stuck");
  await check("still stuck");
  await press("send");
  await check("thanks for a no");
  await start(`{config:{private:true,unseen:[T.notice("n",{ask:true})]}}`);
  await press("working");
  await check("thanks for a yes");
  await start(`{config:{unseen:[T.notice("n",{ask:true})]}}`);
  await open(`{requestId:"1"}`);
  ok(await ev(`return Boolean(document.querySelector(".ya-panel")) && !document.querySelector(".ya-ask")`), "they open the request itself first");
  await press("close");
  await sleep(500);
  ok(await ev(`return Boolean(document.querySelector(".ya-ask"))`), "and are still asked afterwards: reading it isn't an answer");
  // Answering in the sheet and closing it straight away is an answer too.
  await start(`{config:{unseen:[T.notice("n",{ask:true})]}}`);
  await open("{}");
  await press("working");
  await sleep(150);
  await press("close");
  await sleep(600);
  ok(await ev(`return !document.querySelector(".ya-panel") && !document.querySelector(".ya-ask")`), "they answer and close the sheet at once: they're not asked again");
  await start(`{config:{unseen:[],whatsNew:{total:1,items:[{id:"9",title:"标题9",shipNote:null,shippedAt:Date.now(),mine:true}]}}}`);
  await open("{}");
  await sleep(1200);
  ok(await ev(`const b=document.querySelector(".ya-body"); return b.offsetHeight === b.clientHeight && getComputedStyle(b).overflowX === "hidden"`), "the confetti for something they asked for leaves no sideways scrollbar");

  // ---------------------------------------------------------------- Show us
  await start(`{}`);
  await open("{}");
  await press("showUs");
  await sleep(700);
  await check("show us: find the screen");
  await press("capture");
  await sleep(500);
  await check("show us: circle it");
  const drag = async (x, y) => { for (const [type, dx] of [["mousePressed", 0], ["mouseMoved", 60], ["mouseReleased", 60]]) await send("Input.dispatchMouseEvent", { type, x: x + dx, y: y + dx, button: "left", buttons: 1, clickCount: 1 }); };
  await drag(40, 80);
  await check("show us: one box");
  for (let i = 0; i < 5; i++) await drag(40 + i * 30, 180 + i * 40);
  await check("show us: enough boxes");
  await press("done");
  await sleep(2500);
  await check("a screenshot ready to send");

  // Words with no screen above: they need a failure or a second screenshot. Read them in the code when they change.
  const all = await ev("return Object.keys(T.WORDS)");
  const HARD = ["capturing", "captureFailed", "showUsFailed", "errorImageSize", "errorImageType", "imageN", "removeImage", "toSend", "screenshotN", "removeScreenshotN", "deleting", "removed", "loading", "whatsNewCount_one", "greetingPrivatePerson", "privateNoteYours"];
  // Japanese has one plural form, so the "one" forms are checked in Spanish below.
  const unseen = all.filter((k) => !seen.has(k) && !HARD.includes(k) && !k.endsWith("_one"));
  ok(!unseen.length, `${seen.size} of ${all.length} words were on screen`, `never seen: ${unseen.join(", ")}`);

  } else {
  // ---------------------------------------------------------------- languages
  await start(`{config:{private:true}}`, `strings:{private:"Privado",workingNow:"¿Ya funciona?",justNow:"ahora"}, locale:"es"`);
  await ev(`T.state.detail={request:T.req("1",{private:true}),comments:T.talk}`);
  await open(`{requestId:"1"}`);
  const words = () => ev(`return document.querySelector(".ya-panel").textContent`);
  let t = await words();
  ok(t.includes("Privado") && /hace 2\s?h/.test(t), "Spanish words and times", t.slice(0, 200));
  ok(t.includes("Team"), "what isn't translated stays English");
  await ev(`T.set({strings:{private:"Privato"},locale:"it"}); await new Promise(r=>setTimeout(r,100))`);
  t = await words();
  ok(t.includes("Privato") && /2\s?h fa/.test(t) && !t.includes("Privado"), "the open chat follows a language change", t.slice(0, 200));
  await ev(`T.set({strings:undefined,locale:undefined}); await new Promise(r=>setTimeout(r,100))`);
  ok(/Private.*2h ago/.test(await words()), "back to English");
  await ev(`T.set({locale:"not a locale"}); await new Promise(r=>setTimeout(r,100))`);
  ok(/Private/.test(await words()), "a locale that doesn't exist doesn't break anything");

  await start(`{list:[T.req("1",{votes:1}),T.req("2")]}`, `strings:{votes_one:"{n} voto",votes_other:"{n} votos"}, locale:"es"`);
  await open("{}");
  t = await ev(`return [...document.querySelectorAll(".ya-vote")].map(b=>b.getAttribute("aria-label")).join()`);
  ok(/1 voto(,|$)/.test(t) && t.includes("3 votos"), "one vote, three votes", t);

  // ---------------------------------------------------------------- pictures
  const convo = `{config:{private:true}, detail:{request:T.req("1",{private:true}),attachments:T.pics,comments:[...T.talk,{id:"last",body:"图片在下面",team:true,author:null,mine:false,createdAt:Date.now(),attachments:T.pics}]}}`;
  const gap = () => ev(`const b=document.querySelector(".ya-private"); return Math.round(b.scrollHeight-b.scrollTop-b.clientHeight)`);
  for (const [w, h] of [[375, 740], [375, 560], [1280, 800]]) {
    await size(w, h);
    await start(convo);
    await open(`{requestId:"1"}`);
    await sleep(1600);
    ok((await gap()) <= 2, `opens at the newest message at ${w}x${h}, once pictures have loaded`, `${await gap()} px left`);
  }
  ok(await ev(`const b=[...document.querySelectorAll(".ya-bubble")].at(-1); return !!(b.querySelector(".ya-rich").compareDocumentPosition(b.querySelector(".ya-pics")) & 4)`), "words come before pictures");
  // A page with the plain "every input is a wide block" rule most small sites have.
  await size(375, 740);
  await ev(`const s=document.createElement("style"); s.id="theirs"; s.textContent="input,textarea{display:block;width:100%;padding:12px;margin-top:6px}"; document.head.append(s)`);
  await start(convo);
  await open(`{requestId:"1"}`);
  await sleep(400);
  const bar = await ev(`const b=document.querySelector(".ya-replybar"); return {file:b.querySelector("input[type=file]").getClientRects().length, text:Math.round(b.querySelector("textarea").getBoundingClientRect().width)}`);
  ok(bar.file === 0 && bar.text > 180, "the page's own input styles don't push the text box out of a reply", JSON.stringify(bar));
  await shot("their-input-styles");
  await ev(`document.getElementById("theirs").remove()`);
  // One picture keeps its own shape: no empty strip under a wide one, and a tall one stops before it fills the screen.
  for (const [name, w, h] of [["wide", 1600, 900], ["very wide", 1200, 200], ["square", 600, 600], ["tall", 390, 844]]) {
    for (const width of [375, 1280]) {
      await size(width, 740);
      await start(`{config:{private:true}, detail:{request:T.req("1",{private:true}),comments:[{id:"p",body:"图片",team:true,author:null,mine:false,createdAt:Date.now(),attachments:[{id:"x",url:T.picture(${h},${w})}]}]}}`);
      await open(`{requestId:"1"}`);
      await sleep(700);
      const box = await ev(`const a=document.querySelector(".ya-pic").getBoundingClientRect(),i=document.querySelector(".ya-pic img").getBoundingClientRect(); return [a.width,a.height,i.width,i.height].map(Math.round)`);
      const want = Math.min(280, (box[0] * h) / w);
      ok(Math.abs(box[1] - box[3]) <= 1 && Math.abs(box[0] - box[2]) <= 1 && Math.abs(box[1] - want) <= 1, `a single ${name} picture fills its box at ${width} px`, box.join(" "));
      if (width === 375) await shot(`pic-${name.replace(" ", "-")}`);
    }
  }
  await size(375, 740);
  await start(convo);
  await open(`{requestId:"1"}`);
  await ev(`const b=document.querySelector(".ya-private"); b.dispatchEvent(new WheelEvent("wheel",{deltaY:-200})); b.scrollTop=0; await new Promise(r=>setTimeout(r,1600))`);
  ok((await gap()) > 100, "scrolling up is left alone while pictures load");
  await size(375, 400);
  await start(convo);
  await open(`{requestId:"1"}`);
  await sleep(1500);
  await size(375, 740);
  await size(375, 400);
  await sleep(300);
  ok((await gap()) <= 2, "stays at the newest message when the keyboard opens", `${await gap()} px left`);
  await size(375, 740);
  const tap = await ev(`const r=[...document.querySelectorAll(".ya-icon-btn")].map(b=>getComputedStyle(b,"::after")).map(s=>[s.width,s.height].join("x")); return [...new Set(r)].join()`);
  ok(tap === "44pxx44px", "close and back can be tapped in a 44 px area", tap);
  ok((await ev(`return getComputedStyle(document.querySelector(".ya-team")).fontSize`)) === "12px", "the Team label is 12 px");

  // In plain English, for looking at.
  if (shots) {
    const look = { appearance: { mode: "light", accent: "#172b44", radius: 24, buttonRadius: "pill" } };
    for (const [name, set, o] of [["convo", convo, `{requestId:"1"}`], ["card", `{config:{private:true,unseen:[T.notice("n",{title:"Our photos won't upload",kind:"reply",reply:"Hi! It works again now. I put the two buttons to press in the pictures below.",replyAttachments:T.pics})]}}`], ["ask", `{config:{private:true,unseen:[T.notice("n",{title:"Our photos won't upload",shipNote:"Photos upload again.",ask:true})]}}`], ["home", `{list:[T.req("1"),T.req("2",{status:"shipped",shippedAt:Date.now()-3*864e5,mine:true})],config:{unseen:[T.notice("n1")]}}`, "{}"]]) {
      await ev(`T.start(${set}, ${JSON.stringify(look)}); await new Promise(r=>setTimeout(r,400))`);
      if (o) await open(o);
      await sleep(1500);
      await shot(name);
    }
  }
  }
  ok(!errors.length, "no errors in the page", errors.join(" | ").slice(0, 500));
} finally {
  chrome.kill();
  server.close();
  api.close();
  await sleep(300);
  rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
}
console.log(`${half}: ${failed ? `${failed} failed` : "all good"}`);
process.exit(failed ? 1 : 0);
