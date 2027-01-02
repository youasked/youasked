// The page test/words.mjs drives: the real widget with made-up answers. Nothing leaves the browser. Everything a person
// or an app would write is in Chinese here, so any Latin letters left on screen are the widget's own words.
import { createRoot, type Root } from "react-dom/client";
import { AskAbout, AskBar, AskForIt, FeatureCard, RequestButton, WORDS, YouAsked, openYouAsked, type Strings, type YouAskedProps } from "../src";

const now = Date.now();
const picture = (h: number, w = 300) => `/pic?h=${h}&w=${w}`;
const req = (id: string, extra = {}) => ({ id, number: 7, title: `标题${id}`, body: `内容${id}`, status: "open", votes: 3, comments: 2, shipNote: null, shippedAt: null, context: null, creditName: null, createdAt: now - 7_200_000, voted: false, mine: false, ...extra });
const notice = (id: string, extra = {}) => ({ id, kind: "shipped", requestId: "1", title: "标题1", shipNote: "说明", reply: null, ...extra });
const base = { app: { name: "应用" }, watermark: true, identified: true, canCredit: true, unseen: [] as unknown[], whatsNew: null as unknown, private: false };
const pics = [{ id: "a", url: picture(300) }, { id: "b", url: picture(500) }, { id: "c", url: picture(400) }];
const talk = Array.from({ length: 9 }, (_, i) => ({ id: `c${i}`, body: `消息${i}`.repeat(12), team: i % 2 === 0, author: null, mine: i % 2 === 1, createdAt: now - 60_000 * (90 - i * 10) }));

export const state = { config: { ...base }, list: [req("1"), req("2", { status: "planned", mine: true })], mine: [] as unknown[], shipped: null as unknown[] | null, detail: {} as Record<string, unknown>, fail: "" as string, off: false, real: false, down: "" as string, calls: 0 };
const answer = (path: string, method: string): unknown => {
  state.calls++;
  if (state.down && path.startsWith(state.down)) throw new TypeError("Failed to fetch");
  if (state.off) return { status: 402, body: { error: "test_mode", message: "This app is in test mode." } };
  if (state.fail && method !== "GET") return { status: 400, body: { error: state.fail, message: "Server sentence in English" } };
  if (path === "/config") return state.config;
  if (path.startsWith("/requests/similar")) return { requests: state.list.slice(0, 1) };
  if (path.startsWith("/me/requests")) return { requests: state.mine };
  if (path === "/requests" && method === "POST") return { request: req("9") };
  if (path.startsWith("/requests?")) return { requests: path.includes("shipped") ? state.shipped ?? state.list.filter((r) => r.status === "shipped") : state.list };
  if (/^\/requests\/[^/]+$/.test(path)) return state.detail;
  if (path.endsWith("/comments")) return { comment: { id: "new", body: "新", team: false, author: null, mine: true, createdAt: Date.now() } };
  return { ok: true, voted: true, votes: 4, earlyAccess: true };
};
const realFetch = window.fetch;
window.fetch = async (input, init) => {
  const url = String(input);
  if (state.real || !url.includes("/v1/")) return realFetch(input, init);
  const out = answer(url.split("/v1")[1], init?.method ?? "GET") as { status?: number; body?: unknown };
  return out && typeof out.status === "number" && "body" in out ? Response.json(out.body, { status: out.status }) : Response.json(out);
};

let root: Root | null = null;
let props: Partial<YouAskedProps> = {};
const draw = () =>
  root!.render(
    <YouAsked appKey="ya_pub_test" apiUrl="http://test.invalid" user={{ id: "u" }} signature="s" appearance={{ mode: "light" }} {...props}>
      <div id="pieces">
        <AskBar />
        <FeatureCard limit={1} />
        <RequestButton />
        <RequestButton variant="row" />
        <RequestButton variant="icon" />
        <AskAbout topic="图表" />
        <AskForIt query="导出" />
        <AskForIt query="" />
      </div>
    </YouAsked>,
  );

const T = {
  WORDS,
  state,
  req,
  notice,
  talk,
  pics,
  picture,
  open: openYouAsked,
  start(set: { config?: object; list?: unknown[]; mine?: unknown[]; shipped?: unknown[]; detail?: object; fail?: string; off?: boolean; real?: boolean; down?: string }, p: Partial<YouAskedProps>) {
    root?.unmount();
    localStorage.clear();
    Object.assign(state, { list: [req("1"), req("2", { status: "planned", mine: true })], mine: [], shipped: null, detail: {}, fail: "", off: false, real: false, down: "", calls: 0 }, set, { config: { ...base, ...set.config } });
    props = p;
    root = createRoot(document.getElementById("app")!);
    draw();
  },
  set(p: Partial<YouAskedProps>) {
    props = { ...props, ...p };
    draw();
  },
  /** Every word replaced by a marker that keeps its {placeholders}. */
  marked: Object.fromEntries(Object.entries(WORDS).map(([k, v]) => [k, `⟦${k} ${(v.match(/\{\w+\}/g) ?? []).join(" ")}⟧`])) as Strings,
};
export type TestPage = typeof T;
(window as unknown as { T: TestPage }).T = T;
