// Social preview images for each page (1200x630 PNG), drawn once at build time with the same satori +
// resvg pipeline and fonts as the worker's share cards (worker/og.ts). Drawing in the worker needs more
// CPU than the Workers free plan allows, so pages get static files in dist/og/pages/ instead.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import satori from "satori";
import { Resvg, initWasm } from "@resvg/resvg-wasm";

const vendor = new URL("../worker/vendor/", import.meta.url);
const font = (f) => readFileSync(new URL(f, vendor));
const FONTS = [
  { name: "Bricolage Grotesque", data: font("display-700.woff"), weight: 700, style: "normal" },
  { name: "Instrument Sans", data: font("body-400.woff"), weight: 400, style: "normal" },
  { name: "Instrument Sans", data: font("body-600.woff"), weight: 600, style: "normal" },
];

const MARK = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><defs><linearGradient id="g" x1="0.1" y1="0" x2="0.9" y2="1"><stop offset="0" stop-color="#6d84ff"/><stop offset="1" stop-color="#2b4bee"/></linearGradient></defs><path d="M11.4 3.2c-4.97 0-9 3.47-9 7.75 0 2.3 1.17 4.37 3.03 5.8L4.6 20.2l4.1-2.06c.86.2 1.76.31 2.7.31 4.97 0 9-3.47 9-7.75S16.37 3.2 11.4 3.2Z" fill="url(#g)"/><path d="m7.9 11.2 2.5 2.4 4.7-4.7" fill="none" stroke="#fff" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/><circle cx="19.4" cy="4.4" r="2.6" fill="#ffe066" stroke="#0b1020" stroke-width="1.3"/></svg>',
).toString("base64")}`;

const h = (type, style, children, extra = {}) => ({ type, props: { style: { display: "flex", ...style }, children, ...extra } });
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function layout({ eyebrow, title, sub, url }) {
  const t = clip(title, 70);
  const size = t.length <= 16 ? 96 : t.length <= 30 ? 76 : 60;
  return h(
    "div",
    {
      width: 1200,
      height: 630,
      padding: "72px 80px",
      flexDirection: "column",
      justifyContent: "space-between",
      color: "#f6f7fb",
      fontFamily: "Instrument Sans",
      backgroundColor: "#0b1020",
      backgroundImage:
        "radial-gradient(circle at 92% 8%, rgba(58,82,240,0.55) 0%, rgba(11,16,32,0) 55%), radial-gradient(circle at 95% 105%, rgba(255,224,102,0.16) 0%, rgba(11,16,32,0) 40%)",
    },
    [
      h("div", { alignItems: "center", justifyContent: "space-between" }, [
        h("div", { alignItems: "center", gap: 14 }, [
          h("img", {}, undefined, { src: MARK, width: 48, height: 48 }),
          h("div", { fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: 38, letterSpacing: -1.1 }, "YouAsked"),
        ]),
        h(
          "div",
          { padding: "10px 20px", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)", fontSize: 24, fontWeight: 600, color: "#c9d1ef" },
          eyebrow,
        ),
      ]),
      h("div", { flexDirection: "column", gap: 22, maxWidth: 1000 }, [
        h("div", { fontFamily: "Bricolage Grotesque", fontWeight: 700, fontSize: size, lineHeight: 1.02, letterSpacing: -2.5, lineClamp: 2 }, t),
        sub ? h("div", { fontSize: 30, lineHeight: 1.4, color: "#c9d1ef", lineClamp: 3 }, clip(sub, 170)) : h("div", {}),
      ]),
      h("div", { alignItems: "center", gap: 10, fontSize: 24, color: "#9aa6d4" }, [
        h("div", { width: 10, height: 10, borderRadius: 5, backgroundColor: "#ffe066" }),
        h("div", {}, url),
      ]),
    ],
  );
}

let wasmReady;

/** Draws one PNG per card into dist/og/pages/<name>.png and returns path -> image URL path. */
export async function renderPageCards(cards, dist, site) {
  wasmReady ??= initWasm(readFileSync(new URL("../../../node_modules/@resvg/resvg-wasm/index_bg.wasm", import.meta.url)));
  await wasmReady;
  const dir = new URL("og/pages/", dist);
  mkdirSync(dir, { recursive: true });
  const out = {};
  for (const card of cards) {
    const name = card.path === "/" ? "home" : card.path.slice(1).replace(/\//g, "-");
    const url = `${new URL(site).host}${card.path === "/" ? "" : card.path}`;
    const svg = await satori(layout({ ...card, url }), { width: 1200, height: 630, fonts: FONTS });
    writeFileSync(new URL(`${name}.png`, dir), new Resvg(svg, { fitTo: { mode: "width", value: 1200 } }).render().asPng());
    out[card.path] = `/og/pages/${name}.png`;
  }
  return out;
}
