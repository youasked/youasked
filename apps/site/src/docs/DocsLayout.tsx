// The docs shell: grouped sidebar, the page (header, Markdown body, previous and next), and an
// on-page table of contents that follows the reader. On phones the sidebar and the contents move
// into a sticky bar under the site nav.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { SITE } from "../content";
import { PlatformIcon } from "../v5/Platforms";
import { DOC_GROUPS, DOCS_ORDERED, EXTRA_NAV, LEGACY_ANCHORS, docMdPath, docPath, type DocPage } from "./manifest";
import { Markdown, markdownTwin, tocFor, type TocItem } from "./md";
import { sourceFor } from "./pages";
import { noteCopied } from "../hit";

/* ------------------------------------------------------------------ nav */

function NavList({ current, onPick }: { current: string; onPick?: () => void }) {
  return (
    <nav className="dnav" aria-label="Docs">
      {DOC_GROUPS.map((g) => (
        <div className="dnav-group" key={g}>
          <p className="dnav-label">{g}</p>
          <ul>
            {DOCS_ORDERED.filter((d) => d.group === g).map((d) => {
              const href = docPath(d.slug);
              const on = href === current;
              return (
                <li key={href}>
                  <a href={href} className={on ? "is-on" : undefined} aria-current={on ? "page" : undefined} onClick={onPick}>
                    {d.nav}
                  </a>
                </li>
              );
            })}
            {(EXTRA_NAV[g] ?? []).map(([label, href]) => (
              <li key={href}>
                <a href={href} onClick={onPick}>
                  {label}
                </a>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </nav>
  );
}

/** The heading nearest the top of the viewport, for the contents rail. */
function useActiveHeading(ids: string[]) {
  const [active, setActive] = useState(ids[0] ?? "");
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter((e): e is HTMLElement => Boolean(e));
    if (!els[0]) return;
    const line = parseFloat(getComputedStyle(els[0]).scrollMarginTop) + 8; // just under where a link to it lands
    const update = () => {
      let cur = els[0]?.id ?? "";
      for (const el of els) {
        if (el.getBoundingClientRect().top - line <= 0) cur = el.id;
        else break;
      }
      // At the very bottom, the last heading wins even if it never reaches the line.
      if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4) cur = els[els.length - 1]?.id ?? cur;
      setActive(cur);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [ids.join(" ")]);
  return active;
}

function Toc({ items, active, onPick }: { items: TocItem[]; active: string; onPick?: () => void }) {
  return (
    <ul className="dtoc-list">
      {items.map((t) => (
        <li key={t.id} className={t.depth === 3 ? "is-sub" : undefined}>
          <a href={`#${t.id}`} className={t.id === active ? "is-on" : undefined} onClick={onPick}>
            {t.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ------------------------------------------------------------------ page actions */

function PageActions({ page, markdown }: { page: DocPage; markdown: string }) {
  const [copied, setCopied] = useState(false);
  const mdUrl = `${SITE}${docMdPath(page.slug)}`;
  const prompt = `Read ${mdUrl} and help me add YouAsked to my app. Ask me what I'm building if it isn't clear.`;
  const copy = () =>
    navigator.clipboard?.writeText(markdown).then(
      () => {
        noteCopied(markdown);
        setCopied(true);
        setTimeout(() => setCopied(false), 1600);
      },
      () => undefined,
    );
  return (
    <div className="dact">
      <button type="button" className="dact-btn" onClick={copy}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          {copied ? (
            <path d="M5 12.5l4.5 4.5L19 7.5" />
          ) : (
            <>
              <rect x="9" y="9" width="12" height="12" rx="3" />
              <path d="M5 15V6a3 3 0 0 1 3-3h9" />
            </>
          )}
        </svg>
        <span aria-live="polite">{copied ? "Copied" : "Copy as Markdown"}</span>
      </button>
      <a className="dact-btn" href={`https://chatgpt.com/?q=${encodeURIComponent(prompt)}`} target="_blank" rel="noopener">
        Open in ChatGPT
      </a>
      <a className="dact-btn" href={`https://claude.ai/new?q=${encodeURIComponent(prompt)}`} target="_blank" rel="noopener">
        Open in Claude
      </a>
      <a className="dact-link" href={docMdPath(page.slug)}>
        .md
      </a>
    </div>
  );
}

/* ------------------------------------------------------------------ mobile bar */

function MobileBar({ current, toc, active }: { current: string; toc: TocItem[]; active: string }) {
  const [open, setOpen] = useState<null | "nav" | "toc">(null);
  const back = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(null);
    document.addEventListener("keydown", onKey);
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.documentElement.style.overflow = "";
      back.current?.focus();
    };
  }, [open]);
  const close = () => setOpen(null);
  const activeText = toc.find((t) => t.id === active)?.text;
  return (
    <div className="dbar">
      <button type="button" className="dbar-btn" onClick={(e) => ((back.current = e.currentTarget), setOpen("nav"))} aria-expanded={open === "nav"}>
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 7h16M4 12h16M4 17h10" />
        </svg>
        Browse docs
      </button>
      {toc.length > 0 && (
        <button type="button" className="dbar-btn dbar-toc" onClick={(e) => ((back.current = e.currentTarget), setOpen("toc"))} aria-expanded={open === "toc"}>
          <span>{activeText ?? "On this page"}</span>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
      )}
      {open && (
        <div className="dsheet" role="dialog" aria-modal="true" aria-label={open === "nav" ? "Docs" : "On this page"}>
          <button type="button" className="dsheet-scrim" aria-label="Close" onClick={close} />
          <div className="dsheet-panel">
            <div className="dsheet-head">
              <b>{open === "nav" ? "Docs" : "On this page"}</b>
              <button type="button" className="dsheet-x" onClick={close} aria-label="Close" autoFocus>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
                  <path d="M6 6l12 12M18 6L6 18" />
                </svg>
              </button>
            </div>
            <div className="dsheet-body">{open === "nav" ? <NavList current={current} onPick={close} /> : <Toc items={toc} active={active} onPick={close} />}</div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ page */

function PrevNext({ page }: { page: DocPage }) {
  const i = DOCS_ORDERED.indexOf(page);
  const prev = DOCS_ORDERED[i - 1];
  const next = DOCS_ORDERED[i + 1];
  return (
    <nav className="dpn" aria-label="Previous and next">
      {prev ? (
        <a href={docPath(prev.slug)} className="dpn-prev">
          <small>Previous</small>
          <span>{prev.nav}</span>
        </a>
      ) : (
        <span />
      )}
      {next && (
        <a href={docPath(next.slug)} className="dpn-next">
          <small>Next</small>
          <span>{next.nav}</span>
        </a>
      )}
    </nav>
  );
}

export function DocPageView({ page, children }: { page: DocPage; children?: ReactNode }) {
  const source = sourceFor(page);
  const path = docPath(page.slug);
  const toc = tocFor(source);
  const active = useActiveHeading(toc.map((t) => t.id));
  const markdown = markdownTwin(source, page, `${SITE}${path}`);

  // Links to the old single-page docs (/docs#react-native) land on the page that has that section now.
  useEffect(() => {
    if (page.slug) return;
    const target = LEGACY_ANCHORS[location.hash.slice(1)];
    if (target) location.replace(target);
  }, [page.slug]);

  return (
    <div className="docs">
      <MobileBar current={path} toc={toc} active={active} />
      <div className="docs-shell">
        <aside className="docs-side">
          <NavList current={path} />
        </aside>
        <article className="docs-main">
          <header className="dhead">
            <nav className="crumbs dcrumbs" aria-label="Breadcrumb">
              <a href="/">YouAsked</a>
              <i aria-hidden="true">/</i>
              {page.slug ? (
                <>
                  <a href="/docs">Docs</a>
                  <i aria-hidden="true">/</i>
                  <span aria-current="page">{page.nav}</span>
                </>
              ) : (
                <span aria-current="page">Docs</span>
              )}
            </nav>
            <div className="dtitle">
              {page.platform && (
                <span className="dtitle-logo">
                  <PlatformIcon k={page.platform} size={20} />
                </span>
              )}
              <h1>{page.title}</h1>
            </div>
            <p className="dlede">{page.lede}</p>
            <PageActions page={page} markdown={markdown} />
          </header>
          {children}
          <div className="prose dbody">
            <Markdown source={source} />
          </div>
          <PrevNext page={page} />
        </article>
        <aside className="docs-toc-rail" aria-label="On this page">
          {toc.length > 0 && (
            <>
              <p className="dnav-label">On this page</p>
              <Toc items={toc} active={active} />
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
