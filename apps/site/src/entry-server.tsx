// Build-time render of every page, so crawlers and AI agents that don't run JavaScript still get the
// full content. scripts/prerender.mjs writes each one to its own HTML file in dist/.
import { renderToString } from "react-dom/server";
import { Site } from "./App";
import { ROUTES, NOT_FOUND, jsonLdFor } from "./routes";
import { SITE } from "./content";
import { DOCS_ORDERED, docMdPath, docPath } from "./docs/manifest";
import * as Docs from "./docs/DocView";
import { setDocsModule } from "./docs/load";
export { API, SITE } from "./content";

setDocsModule(Docs);

/** Repo-relative source file per page path, so the build can date each page by its last commit. */
export const sources = [...ROUTES].filter((r) => r.source).map((r) => ({ path: r.path, source: r.source! }));

/** Text for each page's social preview image (drawn by scripts/og-pages.mjs). */
export const cards = ROUTES.filter((r) => r.card && !r.hidden).map((r) => ({ path: r.path, ...r.card! }));

/** Pages with their head data. `dates` (path -> YYYY-MM-DD) feeds dateModified in the structured data. */
export function pagesFor(dates: Record<string, string>) {
  (globalThis as { __YA_DATES__?: Record<string, string> }).__YA_DATES__ = dates;
  return [...ROUTES, NOT_FOUND].map((r) => ({
    path: r.path,
    title: r.title,
    description: r.description,
    hidden: Boolean(r.hidden),
    priority: r.priority ?? 0.5,
    jsonLd: jsonLdFor(r),
  }));
}

/** The Markdown twin of every docs page, in sidebar order, for /docs/<slug>.md and /llms-full.txt. */
export const markdownPages = DOCS_ORDERED.map((page) => ({
  file: docMdPath(page.slug).slice(1),
  path: docPath(page.slug),
  text: Docs.markdownTwin(Docs.sourceFor(page), { title: page.title, lede: page.lede, url: `${SITE}${docPath(page.slug)}` }),
}));

export function render(path: string) {
  return renderToString(<Site path={path} />);
}
