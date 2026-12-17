// Everything a docs page needs at runtime (the Markdown sources, the renderer and the layout), in one
// module the browser loads only on /docs pages. The build imports it directly; see docs/load.ts.
import { DocPageView } from "./DocsLayout";
import { FrameworkChooser } from "./DocsHub";
import type { DocPage } from "./manifest";

export { markdownTwin, tocFor } from "./md";
export { sourceFor } from "./pages";

export function DocRoute({ page }: { page: DocPage }) {
  return <DocPageView page={page}>{page.slug ? null : <FrameworkChooser />}</DocPageView>;
}
