// Renders a docs page's Markdown to React, the same on the server and in the browser.
//
// Conventions on top of GitHub-flavoured Markdown:
//   ```tsx title="app/layout.tsx"       a code block with a file name
//   ```pm                               package-manager tabs; the body is "install <pkgs>",
//   install @youasked/react             "install -D <pkgs>" or "run <command>", and any further
//   ```                                 lines are shown under the command as they are
//   > **You should see:** …             a green callout ("Heads up", "Warning" and "Never" are amber)
//   ## Heading {#custom-id}             a heading with a fixed anchor (otherwise it's made from the text)
import { Fragment, type ReactNode } from "react";
import { marked, type Token, type Tokens } from "marked";
import { Code, PmCode, type Lang } from "../Code";
import { Callout } from "../Page";
import { DOCS, docPath, type DocPage } from "./manifest";

export type TocItem = { id: string; text: string; depth: 2 | 3 };

const LANGS = new Set<Lang>(["tsx", "ts", "js", "jsx", "bash", "json", "html", "kotlin", "swift", "python", "ruby", "php", "elixir", "go", "toml", "env", "text", "http"]);
const LANG_ALIAS: Record<string, Lang> = { sh: "bash", shell: "bash", typescript: "ts", javascript: "js", kt: "kotlin", py: "python", dotenv: "env", rb: "ruby", ex: "elixir", vue: "html", svelte: "html", erb: "html", blade: "html", heex: "html" };

export const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/`/g, "")
    .replace(/&[a-z]+;/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

/** "Title {#id}" → ["Title", "id"]. */
function splitHeading(text: string): [string, string] {
  const m = /^(.*?)\s*\{#([a-z0-9-]+)\}\s*$/.exec(text);
  return m ? [m[1], m[2]] : [text, slugify(text)];
}

function parseInfo(info = ""): { lang: Lang; title?: string } {
  const [first = "", ...rest] = info.trim().split(/\s+/);
  const lang = (LANG_ALIAS[first] ?? (LANGS.has(first as Lang) ? first : "text")) as Lang;
  const title = /title="([^"]*)"/.exec(rest.join(" "))?.[1];
  return { lang, title };
}

/** The `pm` block's body as PmCode props. */
function parsePm(text: string) {
  const [cmd = "", ...after] = text.split("\n");
  const m = /^(install|run)\s+(-D\s+)?(.+)$/.exec(cmd.trim());
  if (!m) return { run: cmd.trim(), after: after.join("\n") || undefined };
  return m[1] === "run" ? { run: m[3], after: after.join("\n") || undefined } : { pkgs: m[3], dev: Boolean(m[2]), after: after.join("\n") || undefined };
}

const CALLOUT_TONE: Record<string, "success" | "warn" | undefined> = {
  "you should see": "success",
  "heads up": "warn",
  warning: "warn",
  never: "warn",
};

/* ------------------------------------------------------------------ inline */

function inline(tokens: Token[] | undefined, key = ""): ReactNode {
  if (!tokens) return null;
  return tokens.map((t, i) => {
    const k = `${key}${i}`;
    switch (t.type) {
      case "text":
        return "tokens" in t && t.tokens ? <Fragment key={k}>{inline(t.tokens, k)}</Fragment> : <Fragment key={k}>{t.text}</Fragment>;
      case "escape":
        return <Fragment key={k}>{t.text}</Fragment>;
      case "strong":
        return <b key={k}>{inline(t.tokens, k)}</b>;
      case "em":
        return <em key={k}>{inline(t.tokens, k)}</em>;
      case "del":
        return <del key={k}>{inline(t.tokens, k)}</del>;
      case "codespan":
        return <code key={k}>{t.text}</code>;
      case "br":
        return <br key={k} />;
      case "link": {
        const ext = /^https?:/.test(t.href) && !t.href.startsWith("https://youasked.dev");
        return (
          <a key={k} href={t.href} {...(ext ? { rel: "noopener" } : {})}>
            {inline(t.tokens, k)}
          </a>
        );
      }
      case "image": {
        // ![alt](/shots/a.webp "1560x585") keeps the image's place while it loads.
        const [, width, height] = /^(\d+)x(\d+)$/.exec(t.title ?? "") ?? [];
        return <img key={k} src={t.href} alt={t.text} width={width} height={height} loading="lazy" />;
      }
      default:
        return <Fragment key={k}>{"text" in t ? String(t.text) : ""}</Fragment>;
    }
  });
}

const plain = (tokens: Token[] | undefined): string =>
  (tokens ?? []).map((t) => ("tokens" in t && t.tokens ? plain(t.tokens) : "text" in t ? String(t.text) : "")).join("");

/* ------------------------------------------------------------------ blocks */

function Heading({ depth, text, tokens }: { depth: number; text: string; tokens: Token[] }) {
  const [, id] = splitHeading(text);
  // Drop the "{#id}" from the last text token.
  const shown = tokens.map((t) => (t.type === "text" ? { ...t, text: (t as Tokens.Text).text.replace(/\s*\{#[a-z0-9-]+\}\s*$/, "") } : t));
  const H = (depth === 2 ? "h2" : depth === 3 ? "h3" : "h4") as "h2";
  return (
    <H id={id} className="doc-h">
      {inline(shown as Token[], id)}
      <a className="doc-anchor" href={`#${id}`} aria-label="Link to this section">
        #
      </a>
    </H>
  );
}

function block(t: Token, k: string): ReactNode {
  switch (t.type) {
    case "space":
    case "def":
      return null;
    case "heading":
      if (t.depth === 1) return null; // the page title comes from the manifest
      return <Heading key={k} depth={t.depth} text={t.text} tokens={t.tokens ?? []} />;
    case "paragraph":
      return <p key={k}>{inline(t.tokens, k)}</p>;
    case "code": {
      const info = parseInfo(t.lang);
      if (t.lang?.trim() === "pm") return <PmCode key={k} {...parsePm(t.text)} />;
      return (
        <Code key={k} lang={info.lang} label={info.title}>
          {t.text}
        </Code>
      );
    }
    case "blockquote": {
      const first = t.tokens?.[0];
      const lead = first?.type === "paragraph" ? first.tokens?.[0] : undefined;
      if (first?.type === "paragraph" && lead?.type === "strong") {
        const title = lead.text.replace(/:$/, "");
        const rest = first.tokens!.slice(1);
        if (rest[0]?.type === "text") rest[0] = { ...rest[0], text: (rest[0] as Tokens.Text).text.replace(/^\s+/, "") } as Token;
        return (
          <Callout key={k} title={title} tone={CALLOUT_TONE[title.toLowerCase()]}>
            {rest.length > 0 && <p>{inline(rest, k)}</p>}
            {t.tokens!.slice(1).map((b, i) => block(b, `${k}.${i}`))}
          </Callout>
        );
      }
      return <blockquote key={k}>{t.tokens?.map((b, i) => block(b, `${k}.${i}`))}</blockquote>;
    }
    case "list": {
      const L = t.ordered ? "ol" : "ul";
      return (
        <L key={k} {...(t.ordered && t.start !== 1 && t.start !== "" ? { start: Number(t.start) } : {})}>
          {t.items.map((item: Tokens.ListItem, i: number) => (
            <li key={i}>
              {item.tokens.map((b, j) =>
                // Tight lists put their text straight in the item.
                b.type === "text" ? <Fragment key={j}>{inline((b as Tokens.Text).tokens ?? [b], `${k}.${i}.${j}`)}</Fragment> : block(b, `${k}.${i}.${j}`),
              )}
            </li>
          ))}
        </L>
      );
    }
    case "table":
      return (
        <div key={k} className="tbl-wrap">
          <table className={`tbl tbl-docs tbl-md${t.header.length === 2 ? " tbl-pair" : ""}`} role="table">
            <thead role="rowgroup">
              <tr role="row">
                {t.header.map((c: Tokens.TableCell, i: number) => (
                  <th key={i} scope="col" role="columnheader">
                    {inline(c.tokens, `${k}h${i}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody role="rowgroup">
              {t.rows.map((row: Tokens.TableCell[], r: number) => (
                <tr key={r} role="row">
                  {/* On a phone each row becomes a block, and every answer carries its column's name. */}
                  {row.map((c, i) => (
                    <td key={i} role="cell" data-l={t.header[i]?.text.replace(/[`*]/g, "")}>
                      {inline(c.tokens, `${k}r${r}c${i}`)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    case "hr":
      return <hr key={k} />;
    case "html":
      return null; // no raw HTML in docs pages
    case "text":
      return <p key={k}>{inline(t.tokens ?? [t], k)}</p>;
    default:
      return null;
  }
}

/* ------------------------------------------------------------------ API */

const cache = new Map<string, Token[]>();
function lex(md: string) {
  let tokens = cache.get(md);
  if (!tokens) cache.set(md, (tokens = marked.lexer(md, { gfm: true })));
  return tokens;
}

export function Markdown({ source }: { source: string }) {
  return <>{lex(source).map((t, i) => block(t, String(i)))}</>;
}

/** The page's h2 and h3 headings, for the on-page table of contents. */
export function tocFor(source: string): TocItem[] {
  return lex(source)
    .filter((t): t is Tokens.Heading => t.type === "heading" && (t.depth === 2 || t.depth === 3))
    .map((t) => {
      const [text, id] = splitHeading(plain(t.tokens));
      return { id, text, depth: t.depth as 2 | 3 };
    });
}

/** The h2 headings as plain text, for HowTo steps. */
export const stepsFor = (source: string) => tocFor(source).filter((t) => t.depth === 2).map((t) => t.text);

/**
 * The page as a standalone Markdown document: title, summary and canonical URL on top, `pm` blocks
 * turned into plain npm commands, heading ids dropped.
 */
export function markdownTwin(source: string, page: DocPage, url: string) {
  const home = new URL(url).origin;
  // The docs home has tiles for these, which aren't part of its Markdown.
  const platforms = page.slug ? "" : `## Pick your platform\n\n${DOCS.filter((d) => d.group === "SDKs").map((d) => `- [${d.nav}](${home}${docPath(d.slug)}.md): ${d.lede}`).join("\n")}\n\n`;
  const body = source
    .replace(/```pm\n([\s\S]*?)```/g, (_, text: string) => {
      const p = parsePm(text.replace(/\n$/, ""));
      const cmd = p.run ? `npx ${p.run}` : `npm install ${p.dev ? "-D " : ""}${p.pkgs}`;
      return "```bash\n" + cmd + (p.after ? `\n${p.after}` : "") + "\n```";
    })
    .replace(/```(\w+)\s+title="([^"]*)"/g, "```$1 title=\"$2\"")
    .replace(/^(#{2,4} .*?)[ \t]*\{#[a-z0-9-]+\}[ \t]*$/gm, "$1")
    // Read on its own, a page needs whole links, and links within it have lost their targets.
    .replace(/\]\(\/(?!\/)/g, `](${home}/`)
    .replace(/\[([^\]]+)\]\(#[^)]*\)/g, "$1");
  return `# ${page.title}\n\n> ${page.lede}\n\nSource: ${url}\n\n${platforms}${body.trim()}\n`;
}
