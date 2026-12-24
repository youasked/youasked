// The colour of the app's main button, so the widget matches the first time somebody opens it.
import fs from "node:fs";
import path from "node:path";
import { PAGE, SKIP as SKIP_IN_SITES } from "./pages.js";
import { exists, read } from "./project.js";

/**
 * `follows`: the widget reads this from the page by itself, so there's nothing to write.
 * `accent`: the value to pass, and `from`, where it came from in the developer's words.
 * @typedef {{ follows: string } | { accent: string, from: string }} Look
 */

/** Names the web widget reads from the page (packages/react/src/theme.ts has the same list). */
const READ_FROM_PAGE = [
  "--primary", "--color-primary", "--color-brand", "--ui-primary", "--bs-primary", "--mui-palette-primary-main", "--mantine-primary-color-filled",
  "--ion-color-primary", "--v-theme-primary", "--el-color-primary", "--p-primary-color", "--q-primary", "--bulma-primary",
  "--pico-primary-background", "--cds-button-primary", "--wa-color-brand-fill-loud", "--sl-color-primary-600",
];

/**
 * Kits that put one of those names on the page by themselves, and the first major version that does.
 * @type {Record<string, [string, number]>}
 */
const KITS = {
  daisyui: ["DaisyUI", 5], "@nuxt/ui": ["Nuxt UI", 3], bootstrap: ["Bootstrap", 4], "react-bootstrap": ["Bootstrap", 1], "@mantine/core": ["Mantine", 7],
  "@ionic/react": ["Ionic", 8], "@ionic/vue": ["Ionic", 8], "@ionic/angular": ["Ionic", 8], vuetify: ["Vuetify", 3], "element-plus": ["Element Plus", 2],
  primevue: ["PrimeVue", 4], quasar: ["Quasar", 2], bulma: ["Bulma", 1], "@picocss/pico": ["Pico", 1], "@carbon/react": ["Carbon", 1], "@carbon/styles": ["Carbon", 1],
  "@awesome.me/webawesome": ["Web Awesome", 3], "@shoelace-style/shoelace": ["Shoelace", 2],
};
/** The major version asked for in package.json. "latest" and the like count as the newest. */
const major = (/** @type {string | undefined} */ range) => Number(/\d+/.exec(range ?? "")?.[0] ?? 99);

/** Tailwind 4 puts the colours in `@theme` on the page, but writes the ones in `@theme inline` straight into the classes. */
const INLINE = /@theme\s[^{};]*\binline\b[^{};]*\{([^{}]*)\}/g;

const SKIP = /^(node_modules|dist|build|out|coverage|public|static|ios|android|vendor|tests?|__tests__|__mocks__|e2e|cypress|stories|storybook-static|\..*)$/;
const CODE = /\.(tsx|jsx|ts|js|mjs|vue|svelte|astro|html)$/;
const SHEET = /\.(css|scss|sass|less)$/;
const MARKUP = /\.(vue|svelte|astro|html)$/;
const TESTS = /\.(test|spec|stories|d)\.\w+$/;

/** The project's own code and styles, nearest first, up to a sensible amount. A site keeps its styles in public folders. */
export function sources(/** @type {string} */ root, /** @type {boolean} */ markup, site = false) {
  /** @type {{ rel: string, text: string }[]} */
  const out = [];
  const queue = [root];
  let room = 4_000_000;
  for (let i = 0; i < queue.length && i < 1500 && out.length < 800 && room > 0; i++) {
    const dir = queue[i];
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const e of entries) {
      const abs = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (!(site ? SKIP_IN_SITES : SKIP).test(e.name)) queue.push(abs);
      } else if (e.isFile() && ((site && PAGE.test(e.name)) || (MARKUP.test(e.name) ? markup : CODE.test(e.name) || SHEET.test(e.name))) && !TESTS.test(e.name)) {
        try {
          const big = fs.statSync(abs).size > 200_000;
          if (big && !(site && SHEET.test(e.name))) continue;
          // A whole CSS kit in one file starts with its variables, and they're all we look at.
          const text = big ? read(abs).slice(0, 10_000) : read(abs);
          room -= text.length;
          out.push({ rel: path.relative(root, abs), text });
        } catch {
          // Gone or unreadable: not worth stopping for.
        }
      }
    }
  }
  return out;
}

/** @returns {Look | null} */
export function findLook(/** @type {import("./project.js").Project} */ p) {
  if (p.kind === "ios" || p.kind === "android" || p.kind === "unknown") return null;
  const deps = { ...p.pkg?.dependencies, ...p.pkg?.devDependencies };
  const site = p.kind === "site";
  const files = sources(p.cwd, p.kind === "web" || site, site);
  if (p.kind === "expo") return fromNativeTheme(files) ?? fromTailwind(p.cwd, files, "", deps, true);

  const css = files
    .map((f) => (SHEET.test(f.rel) ? f.text : MARKUP.test(f.rel) || (site && PAGE.test(f.rel)) ? [...f.text.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)].map((m) => m[1]).join("\n") : ""))
    .join("\n")
    .replace(/\/\*[\s\S]*?\*\//g, "");
  const onPage = css.replace(INLINE, "");
  const named = READ_FROM_PAGE.find((n) => defines(onPage, n));
  if (named) return { follows: named === "--primary" ? "your theme's --primary" : named };
  const kit = Object.keys(KITS).find((k) => k in deps && major(deps[k]) >= KITS[k][1]);
  if (kit) return { follows: `${KITS[kit][0]}'s main colour` };
  if ("daisyui" in deps) return { accent: "oklch(var(--p))", from: "DaisyUI's primary colour" };
  const linked = site && LINKED.find(([, re]) => files.some((f) => re.test(f.text)));
  if (linked) return { follows: `${linked[0]}'s main colour` };
  return (p.site?.id === "wordpress" && fromBlockTheme(p.cwd)) || (fromThemeObject(files, deps) ?? fromTailwind(p.cwd, files, css, deps, false) ?? fromCss(css, buttonClasses(files)));
}

/** WordPress block themes say in theme.json what buttons look like. The variable follows what's changed in the editor later. */
function fromBlockTheme(/** @type {string} */ cwd) {
  try {
    const fill = JSON.parse(read(path.join(cwd, "theme.json"))).styles.elements.button.color.background;
    const slug = /^var(?::preset\|color\||\(--wp--preset--color--)([a-z0-9-]+)\)?$/i.exec(fill)?.[1];
    return slug ? { accent: `var(--wp--preset--color--${slug})`, from: "your theme's buttons" } : null;
  } catch {
    return null;
  }
}

/** The same kits when a page links to them instead. @type {[string, RegExp][]} */
const LINKED = [
  ["Bootstrap", /bootstrap[@/]v?[45]\b/i],
  ["Bulma", /\bbulma[@/]v?1\b/i],
  ["Pico", /@picocss\/pico/i],
  ["DaisyUI", /\bdaisyui@v?5\b/i],
];

const valueOf = (/** @type {string} */ css, /** @type {string} */ name) => new RegExp(`(?:^|[\\s;{])${name}\\s*:\\s*([^;}]+)`).exec(css)?.[1].trim() ?? null;
const defines = (/** @type {string} */ css, /** @type {string} */ name) => valueOf(css, name) !== null;
/** Everything it's set to: a site with a dark look, or a few themes, sets it once in each. */
const valuesOf = (/** @type {string} */ css, /** @type {string} */ name) => [...css.matchAll(new RegExp(`(?:^|[\\s;{])${name}\\s*:\\s*([^;}]+)`, "g"))].map((m) => m[1].trim());

// ---------------------------------------------------------------- MUI, Ant Design and Chakra: a colour in code

function fromThemeObject(/** @type {{ rel: string, text: string }[]} */ files, /** @type {Record<string, string>} */ deps) {
  const find = (/** @type {RegExp} */ re) => {
    for (const f of files) {
      const m = re.exec(f.text);
      if (m) return m[1];
    }
    return null;
  };
  if ("@mui/material" in deps) {
    if (find(/(cssVariables)\s*:\s*(?:true|\{)/)) return { follows: "MUI's main colour" };
    return { accent: colour(find(/\bprimary\s*:\s*\{[^{}]*?\bmain\s*:\s*["'`]([^"'`]+)["'`]/)) ?? "#1976d2", from: "MUI's primary colour" };
  }
  if ("antd" in deps) return { accent: colour(find(/\bcolorPrimary\s*:\s*["'`]([^"'`]+)["'`]/)) ?? "#1677ff", from: "Ant Design's primary colour" };
  if ("@chakra-ui/react" in deps) {
    const palette = mostCommon(files.flatMap((f) => [...f.text.matchAll(/<(?:Icon)?Button\b[^>]*?\bcolorPalette=\{?["']([a-z]+)["']/g)].map((m) => m[1])));
    if (palette) return { accent: `var(--chakra-colors-${palette}-solid)`, from: `Chakra's ${palette}, like your buttons` };
  }
  return null;
}

// ---------------------------------------------------------------- Tailwind: the class most buttons are filled with

const NEUTRAL = /^(black|slate|gray|zinc|neutral|stone|mauve|olive|mist|taupe)$/;
const TAG = /<(button|a|input|summary|Link|NavLink|Pressable|Touchable\w+|(?:[A-Z]\w*)?(?:Button|Btn|Cta|CTA))\b/g;
/** Rails and friends write buttons with a helper instead of a tag. */
const HELPER = /\b(?:link_to|button_to|button_tag|submit_tag|\w+\.(?:submit|button))\b[^%<>]*?\bclass:\s*["'][^"']+["']/g;
// Not hover:bg-…, dark:bg-… or bg-…/10: only what a button is filled with as it stands.
const FILL = /(?<![\w:/-])bg-(?:([a-z]+(?:-[a-z]+)*?)(?:-(\d{2,3}))?|\[([^\]\s]+)\]|\((--[\w-]+)\))(?![\w/[-])/g;

/** A tag from `<button` to its closing `>`, past any `=>` and quoted text on the way. */
function openingTag(/** @type {string} */ code, /** @type {number} */ from) {
  let depth = 0;
  let quote = "";
  const end = Math.min(code.length, from + 3000);
  for (let i = from; i < end; i++) {
    const c = code[i];
    if (quote) {
      if (c === quote) quote = "";
    } else if (c === '"' || c === "'" || c === "`") quote = c;
    else if (c === "{") depth++;
    else if (c === "}") depth--;
    else if (c === ">" && depth <= 0) return code.slice(from, i);
  }
  return code.slice(from, end);
}

function fromTailwind(/** @type {string} */ cwd, /** @type {{ rel: string, text: string }[]} */ files, /** @type {string} */ css, /** @type {Record<string, string>} */ deps, /** @type {boolean} */ native) {
  const four = Object.keys(deps).some((d) => /^@tailwindcss\/(postcss|vite|cli)$/.test(d)) || /@import\s+["']tailwindcss["']/.test(css) || files.some((f) => /@tailwindcss\/browser\b/.test(f.text));
  // Tailwind 3 from a script tag, with its settings written in the page.
  const inPage = files.filter((f) => f.text.includes("cdn.tailwindcss.com")).map((f) => /tailwind\.config\s*=\s*([\s\S]*?)<\/script>/.exec(f.text)?.[1] ?? "");
  if (!four && !inPage.length && !("tailwindcss" in deps) && !("nativewind" in deps)) return null;

  /** @type {Map<string, { accent: string | null, points: number }>} */
  const seen = new Map();
  for (const f of files.filter((x) => CODE.test(x.rel) || PAGE.test(x.rel))) {
    const inButtonFile = /button|btn/i.test(path.basename(f.rel));
    const places = inButtonFile ? [f.text] : [...[...f.text.matchAll(TAG)].map((m) => openingTag(f.text, m.index)), ...[...f.text.matchAll(HELPER)].map((m) => m[0])];
    for (const place of places) {
      const solid = /(?<![\w:-])text-(white|black|[a-z]+-(50|950))(?![\w-])/.test(place);
      for (const [cls, name, shade, value, variable] of place.matchAll(FILL)) {
        // A wash behind a label isn't a button's colour, and neither is a mid grey.
        if (name && shade && (NEUTRAL.test(name) ? Number(shade) < 800 : Number(shade) < 400)) continue;
        const key = cls.slice(3);
        if (!seen.has(key)) {
          const accent = name ? lookUp(cwd, css, name, shade, four, inPage) : colour(variable ? `var(${variable})` : value.replace(/_/g, " ").replace(/^(--[\w-]+)$/, "var($1)"));
          // Tailwind's own shades stand out by now. A colour named in this project may be anything, white included.
          const ours = /^var\((--color-[\w-]+)\)$/.exec(accent ?? "")?.[1];
          const known = Boolean(shade && ours && !defines(css, ours));
          seen.set(key, { accent: accent && (known || shows(accent, css)) ? accent : null, points: 0 });
        }
        /** @type {{ points: number }} */ (seen.get(key)).points += solid ? 3 : 1;
      }
    }
  }
  // React Native has no var(), and can't read Tailwind 4's oklch().
  const usable = [...seen].filter(([, v]) => v.accent && (!native || /^(#|rgb|hsl)/.test(v.accent))).sort((a, b) => b[1].points - a[1].points);
  // Red is usually "Delete", so it only counts when it's the only colour there is.
  const best = usable.find(([k]) => !/^(red|rose)-/.test(k)) ?? usable[0];
  if (!best) return null;
  const accent = /** @type {string} */ (best[1].accent);
  const from = best[0].replace(/^\[(.*)\]$/, "$1");
  return { accent, from: from === accent ? "like your buttons" : `${from}, like your buttons` };
}

/** What a Tailwind colour stands for in this project: its variable in version 4, its value in version 3. */
function lookUp(/** @type {string} */ cwd, /** @type {string} */ css, /** @type {string} */ name, /** @type {string | undefined} */ shade, /** @type {boolean} */ four, /** @type {string[]} */ inPage = []) {
  const key = shade ? `${name}-${shade}` : name;
  if (four) {
    for (const [, block] of css.matchAll(INLINE)) {
      const written = valueOf(block, `--color-${key}`);
      if (written) return colour(written);
    }
    if (defines(css, `--color-${key}`)) return `var(--color-${key})`;
    const theme = near(cwd, "node_modules/tailwindcss/theme.css");
    if (theme ? defines(theme, `--color-${key}`) : shade) return `var(--color-${key})`;
    return null;
  }
  const config = ["js", "ts", "cjs", "mjs"].map((e) => path.join(cwd, `tailwind.config.${e}`)).find(exists);
  for (const text of [config ? read(config) : null, ...inPage, near(cwd, "node_modules/tailwindcss/lib/public/colors.js")]) {
    if (!text) continue;
    const word = name.replace(/[^\w-]/g, "");
    const flat = new RegExp(`["']?\\b${word}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`).exec(text)?.[1];
    if (!shade && flat) return colour(flat);
    const shades = new RegExp(`["']?\\b${word}["']?\\s*:\\s*\\{([^{}]*)\\}`).exec(text)?.[1];
    const one = shades && new RegExp(`["']?\\b${shade ?? "DEFAULT"}["']?\\s*:\\s*["'\`]([^"'\`]+)["'\`]`).exec(shades)?.[1];
    if (one) return colour(one);
  }
  const usual = shade && SHADES[name]?.split(" ")[["400", "500", "600", "700", "800", "900"].indexOf(shade)];
  return usual ? `#${usual}` : null;
}

/** Tailwind 3's own colours, 400 to 900, for pages that load it from a script tag. @type {Record<string, string>} */
const SHADES = {
  red: "f87171 ef4444 dc2626 b91c1c 991b1b 7f1d1d",
  orange: "fb923c f97316 ea580c c2410c 9a3412 7c2d12",
  amber: "fbbf24 f59e0b d97706 b45309 92400e 78350f",
  yellow: "facc15 eab308 ca8a04 a16207 854d0e 713f12",
  lime: "a3e635 84cc16 65a30d 4d7c0f 3f6212 365314",
  green: "4ade80 22c55e 16a34a 15803d 166534 14532d",
  emerald: "34d399 10b981 059669 047857 065f46 064e3b",
  teal: "2dd4bf 14b8a6 0d9488 0f766e 115e59 134e4a",
  cyan: "22d3ee 06b6d4 0891b2 0e7490 155e75 164e63",
  sky: "38bdf8 0ea5e9 0284c7 0369a1 075985 0c4a6e",
  blue: "60a5fa 3b82f6 2563eb 1d4ed8 1e40af 1e3a8a",
  indigo: "818cf8 6366f1 4f46e5 4338ca 3730a3 312e81",
  violet: "a78bfa 8b5cf6 7c3aed 6d28d9 5b21b6 4c1d95",
  purple: "c084fc a855f7 9333ea 7e22ce 6b21a8 581c87",
  fuchsia: "e879f9 d946ef c026d3 a21caf 86198f 701a75",
  pink: "f472b6 ec4899 db2777 be185d 9d174d 831843",
  rose: "fb7185 f43f5e e11d48 be123c 9f1239 881337",
  slate: "94a3b8 64748b 475569 334155 1e293b 0f172a",
  gray: "9ca3af 6b7280 4b5563 374151 1f2937 111827",
  zinc: "a1a1aa 71717a 52525b 3f3f46 27272a 18181b",
  neutral: "a3a3a3 737373 525252 404040 262626 171717",
  stone: "a8a29e 78716c 57534e 44403c 292524 1c1917",
};

/** A file in this folder's node_modules, or a parent's in a monorepo. */
function near(/** @type {string} */ cwd, /** @type {string} */ rel) {
  for (let dir = cwd; ; dir = path.dirname(dir)) {
    const f = path.join(dir, rel);
    if (exists(f)) return read(f);
    if (dir === path.dirname(dir)) return null;
  }
}

// ---------------------------------------------------------------- plain CSS: what `button` or `.btn-primary` is filled with

/** The classes written on this project's buttons, for when none of them is called `btn`. */
const buttonClasses = (/** @type {{ text: string }[]} */ files) =>
  new Set(files.flatMap((f) => [...f.text.matchAll(/<button\b[^<>]*?\bclass(?:Name)?=["']([^"'<>{}]+)["']/g)].flatMap((m) => m[1].trim().split(/\s+/).map((c) => `.${c}`))));

function fromCss(/** @type {string} */ css, /** @type {Set<string>} */ onButtons) {
  let best = /** @type {{ accent: string, from: string, points: number } | null} */ (null);
  for (const part of css.split("}")) {
    const open = part.lastIndexOf("{");
    const fill = open < 0 ? null : /(?:^|[;\s])background(?:-color)?\s*:\s*([^;]+)/.exec(part.slice(open + 1))?.[1].replace("!important", "").trim();
    if (!fill || !shows(fill, css)) continue;
    const before = part.slice(0, open);
    for (const selector of before.slice(Math.max(before.lastIndexOf("{"), before.lastIndexOf(";")) + 1).split(",").map((x) => x.trim())) {
      if (/:(hover|focus|active|disabled|before|after)|ghost|secondary|outline|link|danger|delete|destroy|close|icon|\.dark\b/i.test(selector)) continue;
      const last = selector.split(/[\s>+~]+/).pop() ?? "";
      const points = /(btn|button|cta)[\w-]*primary|primary[\w-]*(btn|button)|\bcta\b/i.test(last) ? 3 : /\.(btn|button)$/.test(last) ? 2 : /^(button|input\[type=["']?submit["']?\])$/.test(last) || onButtons.has(last) ? 1 : 0;
      if (points > (best?.points ?? 0)) best = { accent: fill, from: `your ${last} style`, points };
    }
  }
  return best && { accent: best.accent, from: best.from };
}

/** Whether a fill is a colour that stands out, following var() to where it's set. White and light greys aren't a brand. */
function shows(/** @type {string} */ value, /** @type {string} */ css, /** @type {number} */ deep = 0) {
  const name = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  if (name) {
    const set = valuesOf(css, name);
    return deep < 4 && set.length > 0 && set.every((v) => shows(v, css, deep + 1));
  }
  if (!colour(value)) return false;
  // Something you can see through is a shade over the page, not a button.
  const see = /[,/]\s*([\d.]+)(%?)\s*\)$/.exec(value);
  if (see && (value.includes("/") || /^(rgba|hsla)/.test(value)) && Number(see[1]) / (see[2] ? 100 : 1) < 0.9) return false;
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  const rgb = hex ? (hex.length === 3 ? [...hex].map((c) => c + c) : hex.match(/../g) ?? []).map((c) => parseInt(c, 16)) : /^rgb/.test(value) ? (value.match(/[\d.]+/g) ?? []).slice(0, 3).map(Number) : null;
  if (rgb) return Math.max(...rgb) - Math.min(...rgb) > 40 || Math.max(...rgb) < 70;
  const [a, b, c] = (value.match(/[\d.]+/g) ?? []).map(Number);
  if (/^hsl/.test(value)) return (b > 25 && c < 90) || c < 25;
  return /^oklch/.test(value) ? c === undefined || b > 0.05 || (a > 1 ? a < 40 : a < 0.4) : true;
}

/**
 * The text when it's a colour CSS would take, else null. Named colours are left out: `button { background: gray }` says little.
 * It ends up in the developer's code, so nothing that could close a string gets through.
 */
const colour = (/** @type {string | null | undefined} */ v) => (v && /^(#[0-9a-f]{3,8}|(rgba?|hsla?|oklch|oklab|lab|lch|color)\([\w .,%/()+*-]+\)|var\(--[\w-]+\))$/i.test(v.trim()) ? v.trim() : null);

// ---------------------------------------------------------------- React Native: a theme file, or a button's style

function fromNativeTheme(/** @type {{ rel: string, text: string }[]} */ files) {
  const HEX = `["'\`](#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3}|(?:rgb|hsl)a?\\([\\d .,%/]+\\))["'\`]`;
  const themes = files.filter((f) => /(^|[/\\])[\w.-]*(theme|colou?rs|palette|tokens)[\w.-]*\.(ts|tsx|js|jsx)$/i.test(f.rel));
  for (const word of ["primary", "brand", "accent", "tint"]) {
    for (const f of themes) {
      const m = new RegExp(`\\b${word}(?:Colou?r)?(?:Light)?["']?\\s*[:=]\\s*${HEX}`).exec(f.text);
      if (m) return { accent: m[1], from: `${word} in ${f.rel}` };
    }
  }
  const fills = files.flatMap((f) => [...f.text.matchAll(new RegExp(`\\b\\w*(?:button|btn|cta|fab)\\w*\\s*:\\s*\\{[^{}]*?backgroundColor\\s*:\\s*${HEX}`, "gi"))].map((m) => m[1]).filter((c) => shows(c, "")));
  const most = mostCommon(fills);
  return most ? { accent: most, from: "like your buttons" } : null;
}

function mostCommon(/** @type {string[]} */ list) {
  /** @type {Map<string, number>} */
  const n = new Map();
  for (const x of list) n.set(x, (n.get(x) ?? 0) + 1);
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}
