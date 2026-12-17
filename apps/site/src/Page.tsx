import type { ReactNode } from "react";
import { COMPARISONS } from "./Compare";
import { docByPath } from "./docs/manifest";

/** Breadcrumb trail for each subpage, shown on the page and used for BreadcrumbList JSON-LD. */
export const CRUMBS: Record<string, [name: string, href: string][]> = {
  "/pricing": [["Pricing", "/pricing"]],
  "/docs": [["Docs", "/docs"]],
  "/mcp": [["MCP server", "/mcp"]],
  "/changelog": [["Changelog", "/changelog"]],
  "/privacy": [["Privacy policy", "/privacy"]],
  "/terms": [["Terms of service", "/terms"]],
  "/support": [["Support", "/support"]],
  "/alternatives": [["Alternatives", "/alternatives"]],
  "/alternatives/canny": [
    ["Alternatives", "/alternatives"],
    ["Canny", "/alternatives/canny"],
  ],
  "/vs/featurebase": [
    ["Alternatives", "/alternatives"],
    ["YouAsked vs Featurebase", "/vs/featurebase"],
  ],
};

export function crumbsFor(path: string): [name: string, href: string][] {
  const doc = path.startsWith("/docs/") || path.startsWith("/guides/") ? docByPath(path) : undefined;
  if (doc) return [["Docs", "/docs"], [doc.nav, path]];
  const vs = path.startsWith("/alternatives/") && !CRUMBS[path] ? COMPARISONS.find((c) => c.href === path) : undefined;
  if (vs) return [["Alternatives", "/alternatives"], [vs.name, path]];
  return CRUMBS[path] ?? [];
}

export function PageHead({ title, lede, path, children }: { /** Not shown; kept so pages can name their section. */ eyebrow?: string; title: string; lede?: ReactNode; path?: string; children?: ReactNode }) {
  const crumbs = path ? crumbsFor(path) : [];
  return (
    <header className="page-hero">
      <div className="wrap">
        {crumbs.length > 0 && (
          <nav className="crumbs" aria-label="Breadcrumb">
            <a href="/">YouAsked</a>
            {crumbs.map(([name, href], i) => (
              <span key={href}>
                <i aria-hidden="true">/</i>
                {i === crumbs.length - 1 ? <span aria-current="page">{name}</span> : <a href={href}>{name}</a>}
              </span>
            ))}
          </nav>
        )}
        <h1 className="h2 page-title">{title}</h1>
        {lede && <p className="lede page-lede">{lede}</p>}
        {children}
      </div>
    </header>
  );
}

export function Prose({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`prose ${className}`}>{children}</div>;
}

export { Code } from "./Code";

const CALLOUT_ICON = {
  success: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  warn: <path d="M12 4l9 16H3zM12 10v4M12 17.5v.01" />,
};

/** A note in the flow of a page. `tone` "success" is for "You should see …", "warn" for gotchas. */
export function Callout({ title, children, tone }: { title: string; children: ReactNode; tone?: "success" | "warn" }) {
  return (
    <aside className={`callout${tone ? ` is-${tone}` : ""}`}>
      <b>
        {tone && (
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            {CALLOUT_ICON[tone]}
          </svg>
        )}
        {title}
      </b>
      <div>{children}</div>
    </aside>
  );
}
