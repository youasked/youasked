// Code blocks for the docs: a header with the file name, the language and a copy button, a light
// syntax highlight that renders the same on the server and in the browser, and package-manager tabs
// for installs that remember the reader's choice across every block on the site.
import { useState, useSyncExternalStore, type ReactNode } from "react";
import { noteCopied } from "./hit";
import { copyText as toClipboard } from "./ui";

export type Lang = "tsx" | "ts" | "js" | "jsx" | "bash" | "json" | "html" | "kotlin" | "swift" | "python" | "ruby" | "php" | "elixir" | "go" | "toml" | "env" | "text" | "http";

const LANG_LABEL: Record<Lang, string> = {
  tsx: "TSX",
  jsx: "JSX",
  ts: "TypeScript",
  js: "JavaScript",
  bash: "Shell",
  json: "JSON",
  html: "HTML",
  kotlin: "Kotlin",
  swift: "Swift",
  python: "Python",
  ruby: "Ruby",
  php: "PHP",
  elixir: "Elixir",
  go: "Go",
  toml: "TOML",
  env: "Env",
  text: "Text",
  http: "HTTP",
};

/* ------------------------------------------------------------------ highlighting */

type Rule = [kind: string, re: RegExp];

const JS_KW =
  "import|export|from|default|const|let|var|function|return|if|else|await|async|new|type|interface|extends|implements|class|for|of|in|while|try|catch|throw|typeof|as|null|undefined|true|false|this|void|switch|case|break|continue";
const KT_KW = "import|package|val|var|fun|class|object|data|enum|override|private|public|internal|return|if|else|when|null|true|false|this|super|suspend|companion|is|in";
const SW_KW = "import|let|var|func|struct|class|enum|extension|protocol|return|if|else|guard|nil|true|false|self|some|init|static|public|private|try|await|async|throws|case|in|@main";
const PY_KW = "import|from|def|return|if|else|elif|not|and|or|None|True|False|for|in|with|as|class|try|except|raise|async|await|lambda";
const RB_KW = "module|class|def|end|return|if|unless|else|elsif|nil|true|false|and|or|not|do|self|require|yield|then|case|when";
const PHP_KW = "return|if|else|elseif|function|fn|new|null|true|false|use|namespace|class|public|private|static|foreach|as|echo|isset|empty";
const EX_KW = "def|defp|defmodule|do|end|case|cond|when|in|nil|true|false|fn|use|import|alias|if|else|with";
const GO_KW = "package|import|func|return|if|else|var|const|type|struct|nil|true|false|for|range|defer|go|err|map|string|int64|int|bool|byte";

const common = (kw: string, comment: RegExp): Rule[] => [
  ["c", comment],
  ["s", /`(?:\\[\s\S]|\$\{[^}]*\}|[^`\\])*`|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'/y],
  ["t", /(?<![\w$)\]])<\/?[A-Za-z][\w.-]*/y],
  ["k", new RegExp(`\\b(?:${kw})\\b`, "y")],
  ["n", /\b\d[\d_.]*\b/y],
  ["f", /\b[A-Za-z_$][\w$]*(?=\s*\()/y],
  ["p", /[{}()[\];,.=<>!?:+\-*/&|]+/y],
];

const RULES: Partial<Record<Lang, Rule[]>> = {
  tsx: common(JS_KW, /\/\/[^\n]*|\/\*[\s\S]*?\*\/|\{\/\*[\s\S]*?\*\/\}/y),
  kotlin: common(KT_KW, /\/\/[^\n]*|\/\*[\s\S]*?\*\//y),
  swift: common(SW_KW, /\/\/[^\n]*|\/\*[\s\S]*?\*\//y),
  python: common(PY_KW, /#[^\n]*/y),
  ruby: common(RB_KW, /#[^\n]*/y),
  php: common(PHP_KW, /\/\/[^\n]*|\/\*[\s\S]*?\*\/|<\?php|<\?=|\?>/y),
  elixir: common(EX_KW, /#[^\n]*/y),
  go: common(GO_KW, /\/\/[^\n]*/y),
  bash: [
    ["c", /#[^\n]*/y],
    ["s", /"(?:\\.|[^"\\])*"|'[^']*'/y],
    ["p", /^\$ /my],
    ["k", /\b(?:npx|npm|pnpm|yarn|bun|curl|claude|git|cd|export|pod)\b/y],
    ["n", /(?<=\s)--?[\w-]+/y],
  ],
  json: [
    ["k", /"(?:\\.|[^"\\])*"(?=\s*:)/y],
    ["s", /"(?:\\.|[^"\\])*"/y],
    ["n", /-?\b\d[\d.eE+-]*\b|\b(?:true|false|null)\b/y],
    ["p", /[{}[\],:]/y],
  ],
  html: [
    ["c", /<!--[\s\S]*?-->/y],
    ["t", /<\/?[A-Za-z][\w-]*|\/?>/y],
    ["s", /"[^"]*"|'[^']*'/y],
    ["f", /\b[\w-]+(?==)/y],
  ],
  toml: [
    ["c", /#[^\n]*/y],
    ["t", /^\s*\[[^\]\n]+\]/my],
    ["s", /"(?:\\.|[^"\\])*"/y],
    ["k", /^[\w.-]+(?=\s*=)/my],
    ["p", /[=[\],]/y],
  ],
  env: [
    ["c", /#[^\n]*/y],
    ["k", /^[A-Z_][A-Z0-9_]*(?==)/my],
    ["p", /=/y],
  ],
  http: [
    ["k", /^(?:GET|POST|PATCH|PUT|DELETE)\b/my],
    ["f", /^[\w-]+(?=:)/my],
  ],
};
RULES.ts = RULES.jsx = RULES.js = RULES.tsx;

/** Splits code into [kind, text] pieces. Unmatched text has kind "". */
export function tokenize(code: string, lang: Lang): [string, string][] {
  const rules = RULES[lang];
  if (!rules) return [["", code]];
  const out: [string, string][] = [];
  let plain = "";
  let i = 0;
  outer: while (i < code.length) {
    for (const [kind, re] of rules) {
      re.lastIndex = i;
      const m = re.exec(code);
      if (m && m.index === i && m[0].length) {
        if (plain) out.push(["", plain]), (plain = "");
        out.push([kind, m[0]]);
        i += m[0].length;
        continue outer;
      }
    }
    // Skip a whole word at a time so keywords never match inside identifiers.
    const word = /[A-Za-z0-9_$]+/y;
    word.lastIndex = i;
    const w = word.exec(code);
    const step = w && w.index === i ? w[0].length : 1;
    plain += code.slice(i, i + step);
    i += step;
  }
  if (plain) out.push(["", plain]);
  return out;
}

function Highlighted({ code, lang }: { code: string; lang: Lang }) {
  return (
    <>
      {tokenize(code, lang).map(([kind, text], i) => (kind ? <span key={i} className={`tk-${kind}`}>{text}</span> : text))}
    </>
  );
}

/* ------------------------------------------------------------------ copy */

function useCopy() {
  const [copied, setCopied] = useState(false);
  const copy = (text: string) => {
    toClipboard(text).then((ok) => {
      if (!ok) return;
      noteCopied(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    });
  };
  return [copied, copy] as const;
}

/** What lands on the clipboard: shell prompts ("$ ") are dropped. */
export const forClipboard = (code: string, lang: Lang) => (lang === "bash" ? code.replace(/^\$ /gm, "") : code);

const CopyIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="12" height="12" rx="3" />
    <path d="M5 15V6a3 3 0 0 1 3-3h9" />
  </svg>
);
const CheckIcon = () => (
  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </svg>
);

export function CopyButton({ text, label = "Copy code" }: { text: string; label?: string }) {
  const [copied, copy] = useCopy();
  return (
    <button type="button" className={`code-copy${copied ? " is-copied" : ""}`} onClick={() => copy(text)} aria-label={copied ? "Copied" : label}>
      {copied ? <CheckIcon /> : <CopyIcon />}
      <span>{copied ? "Copied" : "Copy"}</span>
    </button>
  );
}

/* ------------------------------------------------------------------ blocks */

function Shell({ label, lang, copyText, head, children }: { label?: ReactNode; lang: Lang; copyText: string; head?: ReactNode; children: ReactNode }) {
  return (
    <figure className="code" data-lang={lang}>
      <figcaption className="code-head">
        {head ?? <span className="code-label">{label}</span>}
        <span className="code-tools">
          {lang !== "text" && <span className="code-lang">{LANG_LABEL[lang]}</span>}
          <CopyButton text={copyText} />
        </span>
      </figcaption>
      {children}
    </figure>
  );
}

/** A code block. `label` is usually the file name; `lang` picks the highlighting and the language tag. */
export function Code({ children, label, lang = "text" }: { children: string; label?: string; lang?: Lang }) {
  return (
    <Shell label={label} lang={lang} copyText={forClipboard(children, lang)}>
      <pre tabIndex={0}>
        <code>
          <Highlighted code={children} lang={lang} />
        </code>
      </pre>
    </Shell>
  );
}

/* ------------------------------------------------------------------ package managers */

export const PMS = ["npm", "pnpm", "yarn", "bun"] as const;
export type Pm = (typeof PMS)[number];

const PM_KEY = "youasked:pm";
const listeners = new Set<() => void>();
function readPm(): Pm {
  try {
    const v = localStorage.getItem(PM_KEY);
    return (PMS as readonly string[]).includes(v ?? "") ? (v as Pm) : "npm";
  } catch {
    return "npm";
  }
}
function setPm(pm: Pm) {
  try {
    localStorage.setItem(PM_KEY, pm);
  } catch {
    /* private mode: the choice lasts for this page */
  }
  listeners.forEach((l) => l());
}
function usePm(): Pm {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    readPm,
    () => "npm",
  );
}

/** The install command for each package manager. `dev` adds it as a dev dependency. */
export function installCmd(pm: Pm, pkgs: string, dev = false) {
  if (pm === "npm") return `npm install ${dev ? "-D " : ""}${pkgs}`;
  return `${pm} add ${dev ? "-D " : ""}${pkgs}`;
}
/** `npx foo` for each package manager. */
export function runCmd(pm: Pm, cmd: string) {
  return pm === "npm" ? `npx ${cmd}` : pm === "pnpm" ? `pnpm dlx ${cmd}` : pm === "yarn" ? `yarn dlx ${cmd}` : `bunx ${cmd}`;
}

/**
 * Tabs for npm, pnpm, yarn and bun. Give `pkgs` for an install, or `run` for a one-off command
 * (npx youasked init). `after` lines are added under the command unchanged.
 */
export function PmCode({ pkgs, run, dev, after }: { pkgs?: string; run?: string; dev?: boolean; after?: string }) {
  const pm = usePm();
  const cmdFor = (p: Pm) => (run ? runCmd(p, run) : installCmd(p, pkgs ?? "", dev));
  const code = cmdFor(pm) + (after ? `\n${after}` : "");
  return (
    <Shell
      lang="bash"
      copyText={code}
      head={
        <span className="code-tabs" role="tablist" aria-label="Package manager">
          {PMS.map((p) => (
            <button key={p} type="button" role="tab" aria-selected={p === pm} className={p === pm ? "is-on" : ""} onClick={() => setPm(p)}>
              {p}
            </button>
          ))}
        </span>
      }
    >
      <pre tabIndex={0}>
        <code>
          <Highlighted code={code} lang="bash" />
        </code>
      </pre>
    </Shell>
  );
}
