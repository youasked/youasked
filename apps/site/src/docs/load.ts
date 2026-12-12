// The docs module is split out of the main bundle. The browser loads it before hydrating a /docs page
// (main.tsx), and the build registers it up front (entry-server.tsx), so rendering stays synchronous.
type DocsModule = typeof import("./DocView");

let docs: DocsModule | undefined;

export const setDocsModule = (m: DocsModule) => {
  docs = m;
};

export const loadDocsModule = () => import("./DocView").then(setDocsModule);

/** The docs module, once loaded or registered. */
export const docsModule = () => docs;
