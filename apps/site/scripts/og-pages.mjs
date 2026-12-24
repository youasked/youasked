// Social preview images for each page (1200x630 PNG), drawn once at build time with the same satori +
// resvg pipeline and fonts as the worker's share cards (worker/og.ts). Drawing in the worker needs more
// CPU than the Workers free plan allows, so pages get static files in dist/og/pages/ instead.
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import satori from "satori";
import { Resvg, initWasm } from "@resvg/resvg-wasm";

// The site's own two fonts, as plain .woff because satori can't read .woff2 or variable fonts.
const font = (f) => readFileSync(new URL(`../worker/fonts/${f}`, import.meta.url));
const FONTS = [
  { name: "Fraunces", data: font("fraunces-600.woff"), weight: 600, style: "normal" },
  { name: "Switzer", data: font("switzer-400.woff"), weight: 400, style: "normal" },
  { name: "Switzer", data: font("switzer-600.woff"), weight: 600, style: "normal" },
];

const MARK = `data:image/svg+xml;base64,${Buffer.from(
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><path d="M16 6h32a12 12 0 0 1 12 12v22a12 12 0 0 1-12 12H30L16 62V52a12 12 0 0 1-12-12V18A12 12 0 0 1 16 6Z" fill="#2b4bee"/><path d="M21 37 32 26l11 11" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/></svg>',
).toString("base64")}`;

const h = (type, style, children, extra = {}) => ({ type, props: { style: { display: "flex", ...style }, children, ...extra } });
const clip = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);

function layout({ eyebrow, title, sub, url }) {
  const t = clip(title, 70);
  const size = t.length <= 16 ? 112 : t.length <= 30 ? 88 : 70;
  return h(
    "div",
    {
      width: 1200,
      height: 630,
      padding: "72px 80px",
      flexDirection: "column",
      justifyContent: "space-between",
      color: "#f6f7fb",
      fontFamily: "Switzer",
      backgroundColor: "#03051a",
      backgroundImage:
        "radial-gradient(circle at 78% 0%, rgba(43,75,238,0.72) 0%, rgba(3,5,26,0) 58%), radial-gradient(circle at 104% 62%, rgba(108,76,246,0.42) 0%, rgba(3,5,26,0) 42%)",
    },
    [
      h("div", { alignItems: "center", justifyContent: "space-between" }, [
        h("div", { alignItems: "center", gap: 14 }, [
          h("img", {}, undefined, { src: MARK, width: 48, height: 48 }),
          h("div", { fontWeight: 600, fontSize: 36, letterSpacing: -0.9 }, "YouAsked"),
        ]),
        h(
          "div",
          { padding: "10px 20px", borderRadius: 999, backgroundColor: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.14)", fontSize: 24, fontWeight: 600, color: "#c9d1ef" },
          eyebrow,
        ),
      ]),
      h("div", { flexDirection: "column", gap: 22, maxWidth: 1000 }, [
        h("div", { fontFamily: "Fraunces", fontWeight: 600, fontSize: size, lineHeight: 1.04, letterSpacing: -2, lineClamp: 2 }, t),
        sub ? h("div", { fontSize: 30, lineHeight: 1.4, color: "#c9d1ef", lineClamp: 3 }, clip(sub, 170)) : h("div", {}),
      ]),
      h("div", { fontSize: 24, color: "#9aa6d4" }, url),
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
