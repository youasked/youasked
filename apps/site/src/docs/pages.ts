// The Markdown source of every docs page, bundled as text.
/// <reference types="vite/client" />
import { DOCS, type DocPage } from "./manifest";

const files = import.meta.glob("./pages/**/*.md", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** The Markdown for a page; the hub is pages/index.md. */
export function sourceFor(page: DocPage): string {
  const src = files[`./pages/${page.slug || "index"}.md`];
  if (src === undefined) throw new Error(`docs: no Markdown for ${page.slug || "the docs home"}`);
  return src;
}

/** Every page with its Markdown, in manifest order. */
export const DOC_SOURCES = DOCS.map((page) => ({ page, source: sourceFor(page) }));
