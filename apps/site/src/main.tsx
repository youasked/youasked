import { StrictMode } from "react";
import { createRoot, hydrateRoot } from "react-dom/client";
import { Site } from "./App";
import { loadDocsModule } from "./docs/load";
import { routeFor } from "./routes";
import "./fonts.css";
import "./styles.css";
import "./pages.css";

const root = document.getElementById("root")!;
const app = (
  <StrictMode>
    <Site path={location.pathname} />
  </StrictMode>
);
// The build pre-renders each page into #root; in dev it's empty. Docs pages fetch their module first,
// so the first client render matches the pre-rendered HTML.
async function start() {
  if (routeFor(location.pathname).doc) await loadDocsModule();
  if (root.hasChildNodes()) hydrateRoot(root, app);
  else createRoot(root).render(app);
}
void start();
