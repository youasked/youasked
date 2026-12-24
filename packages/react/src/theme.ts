export type Appearance = {
  /** "auto" follows the host page (a `.dark` class, data-theme, or its background). */
  mode?: "auto" | "light" | "dark";
  /** Brand colour for buttons, votes and links. Any CSS colour, including `var(--your-token)`. */
  accent?: string;
  accentForeground?: string;
  background?: string;
  foreground?: string;
  muted?: string;
  surface?: string;
  border?: string;
  /** Corner radius of cards, rows and the sheet. A number is px; any CSS length works. */
  radius?: string | number;
  /**
   * Corner radius of buttons, the ask bar, the composer and chips, separately from cards.
   * A number is px, any CSS length works, and "pill" makes them fully round. Leave it out and
   * each keeps its own shape (buttons follow `radius`, the ask bar and chips are round).
   */
  buttonRadius?: string | number | "pill";
  fontFamily?: string;
  /** Set false to ignore the page's own theme (shadcn's --primary and --background, and other kits' main colour). */
  inherit?: boolean;
};

type Tokens = {
  mode: "light" | "dark";
  accent: string;
  accentForeground?: string;
  /** The accent as text on the sheet, when the accent itself would be hard to read there. */
  accentText?: string;
  background: string;
  foreground: string;
  muted?: string;
  surface?: string;
  border?: string;
  radius: string;
  buttonRadius?: string;
  fontFamily: string;
};

const DEFAULTS: Record<"light" | "dark", Omit<Tokens, "mode">> = {
  light: { accent: "#2B4BEE", background: "#ffffff", foreground: "#141B2D", radius: "14px", fontFamily: "inherit" },
  dark: { accent: "#7d93ff", background: "#161d31", foreground: "#F4F6FA", radius: "14px", fontFamily: "inherit" },
};

/** Red, green and blue from 0 to 1, then how solid it is. */
type Rgb = [number, number, number, number];

let probe: HTMLElement | null = null;

/** Any CSS colour in sRGB, or null if it isn't one on this page, such as a var() nobody set. */
function toRgb(value: string): Rgb | null {
  if (typeof document === "undefined") return null;
  if (!probe) {
    probe = document.createElement("span");
    probe.style.cssText = "position:absolute;width:0;height:0;overflow:hidden;pointer-events:none;";
    probe.setAttribute("aria-hidden", "true");
  }
  if (!probe.isConnected) document.body.appendChild(probe);
  probe.style.backgroundColor = "";
  probe.style.backgroundColor = value;
  // Browsers give oklch() back as oklch(), and Tailwind 4 writes its whole palette that way. Mixed with itself, any
  // colour comes back in sRGB. A browser without color-mix ignores this line and keeps the one above.
  probe.style.backgroundColor = `color-mix(in srgb, ${value}, ${value})`;
  const text = getComputedStyle(probe).backgroundColor;
  const n = text.match(/-?[\d.]+(?:e[-+]?\d+)?/g)?.map(Number);
  if (!/^(rgba?|color)\(/.test(text) || !n || n.length < 3 || n[3] === 0) return null;
  const top = text.startsWith("color(") ? 1 : 255;
  const [r, g, b] = n.map((v) => Math.min(1, Math.max(0, v / top)));
  return [r, g, b, n[3] ?? 1];
}

/** WCAG relative luminance, 0 (black) to 1 (white). */
function luminance([r, g, b]: Rgb): number {
  const [x, y, z] = [r, g, b].map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * x + 0.7152 * y + 0.0722 * z;
}

function contrast(a: Rgb, b: Rgb): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

/** `amount` of `a` over `b`, like color-mix(in srgb, a amount, b). */
const blend = (a: Rgb, b: Rgb, amount: number) => a.map((v, i) => v * amount + b[i] * (1 - amount)) as Rgb;

/** Accepts full colours, and bare channels: shadcn v3's HSL ("222 47% 11%") and Vuetify's RGB ("24,103,192"). */
function cssColor(raw: string): string | undefined {
  const v = raw.trim();
  if (!v || typeof CSS === "undefined") return undefined;
  if (CSS.supports("color", v)) return v;
  if (CSS.supports("color", `hsl(${v})`)) return `hsl(${v})`;
  if (CSS.supports("color", `rgb(${v})`)) return `rgb(${v})`;
  return undefined;
}

/**
 * Where UI kits keep the colour of their main button, and the text on it, on the page's root. Read in each kit's own
 * CSS on 24 December 2026. The first one the page has wins. The installer looks for the same names (packages/cli/src/look.js).
 */
const MAIN_COLOUR: [fill: string, text?: string][] = [
  ["--primary", "--primary-foreground"], // shadcn/ui
  ["--color-primary", "--color-primary-content"], // DaisyUI 5, and Tailwind 4 themes that name one
  ["--color-brand"], // Tailwind 4 themes that name one
  ["--ui-primary"], // Nuxt UI
  ["--bs-primary"], // Bootstrap 5
  ["--mui-palette-primary-main"], // MUI with cssVariables
  ["--mantine-primary-color-filled"], // Mantine
  ["--ion-color-primary", "--ion-color-primary-contrast"], // Ionic
  ["--v-theme-primary"], // Vuetify
  ["--el-color-primary"], // Element Plus
  ["--p-primary-color"], // PrimeVue
  ["--q-primary"], // Quasar
  ["--bulma-primary"], // Bulma
  ["--pico-primary-background", "--pico-primary-inverse"], // Pico
  ["--cds-button-primary"], // Carbon
  ["--wa-color-brand-fill-loud"], // Web Awesome
  ["--sl-color-primary-600"], // Shoelace
];

/**
 * How light the page is behind everything: the furthest back thing that's painted, often a wrapper and not <body>.
 * When nothing is painted it's the browser's own canvas, which is white unless the page asks for `color-scheme: dark`.
 */
function pageLuminance(): number | null {
  const layers = document.elementsFromPoint(window.innerWidth / 2, window.innerHeight / 2).reverse();
  for (const el of [document.documentElement, document.body, ...layers]) {
    if (el.closest(".ya-scope")) break;
    const style = getComputedStyle(el);
    // A gradient or a solid colour. Something you can see through, like the shade behind a dialog, isn't the page.
    const gradient = style.backgroundImage.match(/gradient\(.*?((?:rgba?|hsla?|color|okl(?:ab|ch)|lab|lch)\([^()]*\))/)?.[1];
    const rgb = (gradient && toRgb(gradient)) || toRgb(style.backgroundColor);
    if (rgb && rgb[3] > 0.9) return luminance(rgb);
  }
  const canvas = toRgb("Canvas");
  return canvas && luminance(canvas);
}

export function hostIsDark(): boolean {
  for (const el of [document.documentElement, document.body]) {
    if (el.classList.contains("dark") || el.dataset.theme === "dark") return true;
    if (el.classList.contains("light") || el.dataset.theme === "light") return false;
  }
  const lum = pageLuminance();
  return lum !== null ? lum < 0.35 : (window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false);
}

function readHost(): Partial<Tokens> {
  const root = getComputedStyle(document.documentElement);
  const v = (name: string) => cssColor(root.getPropertyValue(name));
  const radius = root.getPropertyValue("--radius").trim();
  const main = MAIN_COLOUR.find(([fill]) => v(fill));
  return {
    accent: main && v(main[0]),
    accentForeground: main?.[1] && v(main[1]),
    background: v("--popover") ?? v("--card") ?? v("--background"),
    foreground: v("--popover-foreground") ?? v("--card-foreground") ?? v("--foreground"),
    muted: v("--muted-foreground"),
    surface: v("--muted") ?? v("--secondary"),
    border: v("--border"),
    radius: radius && CSS.supports("border-radius", radius) ? radius : undefined,
    fontFamily: getComputedStyle(document.body).fontFamily || undefined,
  };
}

function defined<T extends object>(obj: T): Partial<T> {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== "")) as Partial<T>;
}

export function resolveTokens(appearance: Appearance = {}): Tokens {
  const mode = appearance.mode === "dark" || (appearance.mode !== "light" && hostIsDark()) ? "dark" : "light";
  const host = appearance.inherit === false ? {} : readHost();
  const { mode: _m, inherit: _i, radius, buttonRadius, fontFamily, ...given } = appearance;
  // A var() this page doesn't have would leave buttons with no colour at all, so ours stand in for it.
  const colours: Partial<Tokens> = Object.fromEntries(Object.entries(given).filter(([, v]) => v === "transparent" || (v && toRgb(v))));
  // The page's text colour goes with the page's own button, not with an accent chosen here.
  if (colours.accent) delete host.accentForeground;
  const merged: Tokens = {
    ...DEFAULTS[mode],
    ...defined(host),
    ...colours,
    ...defined({ fontFamily }),
    ...(radius !== undefined ? { radius: typeof radius === "number" ? `${radius}px` : radius } : {}),
    ...(buttonRadius !== undefined
      ? { buttonRadius: buttonRadius === "pill" ? "999px" : typeof buttonRadius === "number" ? `${buttonRadius}px` : buttonRadius }
      : {}),
    mode,
  };
  const [background, foreground] = [toRgb(merged.background), toRgb(merged.foreground)];
  let accent = toRgb(merged.accent);
  // Nobody can see a black button on a dark sheet, or a white one on a light sheet. Turn it over, as apps do with theirs.
  if (accent && background && contrast(accent, background) < 1.35) {
    merged.accent = merged.foreground;
    merged.accentForeground = merged.background;
    accent = foreground;
  }
  // White on the accent, as most apps' own buttons have it, unless the accent is as light as a yellow.
  merged.accentForeground ||= accent && contrast(accent, [1, 1, 1, 1]) < 3 ? "#0d1220" : "#ffffff";
  if (accent && background && foreground) {
    // Links and chips are the accent as text, on the sheet or on a tint of the accent. A colour that suits a button can be
    // hard to read there, so lean it towards the text colour until it reads (4.5 to 1). Most don't need it.
    const behind = blend(accent, background, 0.12);
    const lean = [0, 0.15, 0.3, 0.45, 0.6, 0.8].find((n) => contrast(blend(foreground, accent, n), behind) >= 4.5) ?? 1;
    if (lean) merged.accentText = `color-mix(in srgb, ${merged.foreground} ${lean * 100}%, ${merged.accent})`;
  }
  return merged;
}

export function tokenStyle(t: Tokens): Record<string, string> {
  const style: Record<string, string> = {
    "--ya-accent": t.accent,
    "--ya-accent-fg": t.accentForeground ?? "#fff",
    "--ya-accent-text": t.accentText ?? t.accent,
    "--ya-bg": t.background,
    "--ya-fg": t.foreground,
    "--ya-radius": t.radius,
  };
  if (t.buttonRadius) style["--ya-button-radius"] = t.buttonRadius;
  if (t.fontFamily && t.fontFamily !== "inherit") style["--ya-font"] = t.fontFamily;
  if (t.muted) style["--ya-muted"] = t.muted;
  if (t.surface) style["--ya-surface"] = t.surface;
  if (t.border) style["--ya-border"] = t.border;
  return style;
}
