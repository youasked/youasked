// Addresses people and assistants guess that aren't a page here, and where each one should land.
// Only used once nothing else answered, so a real page always wins.
const GUESSES: Record<string, string> = {
  "/docs/install": "/install",
  "/docs/installation": "/install",
  "/docs/setup": "/install",
  "/docs/quickstart": "/docs",
  "/docs/getting-started": "/docs",
  "/docs/introduction": "/docs",
  "/documentation": "/docs",
  "/getting-started": "/docs",
  "/quickstart": "/docs",
  "/docs/mcp": "/mcp",
  "/docs/pricing": "/pricing",
  "/docs/next": "/docs/nextjs",
  "/docs/next-js": "/docs/nextjs",
  "/docs/swift": "/docs/ios",
  "/docs/swiftui": "/docs/ios",
  "/docs/kotlin": "/docs/android",
  "/docs/jetpack-compose": "/docs/android",
  "/docs/javascript": "/docs/web",
  "/docs/js": "/docs/web",
  "/docs/html": "/docs/web",
  "/docs/vue": "/docs/web",
  "/docs/nuxt": "/docs/web",
  "/docs/svelte": "/docs/web",
  "/docs/sveltekit": "/docs/web",
  "/docs/angular": "/docs/web",
  "/docs/astro": "/docs/web",
  "/docs/telegram": "/docs/integrations",
  "/docs/slack": "/docs/integrations",
  "/docs/discord": "/docs/integrations",
  "/api": "/docs/api",
  "/api-docs": "/docs/api",
  "/about": "/support",
  "/contact": "/support",
  "/contact-us": "/support",
  "/legal": "/terms",
  "/compare": "/alternatives",
};

/** The page a guessed address means, or null. Keeps .md, so a Markdown reader stays in Markdown. */
export function moved(path: string): string | null {
  const md = path.endsWith(".md");
  const page = (md ? path.slice(0, -3) : path).replace(/\/+$/, "").toLowerCase();
  const to = GUESSES[page] ?? /^\/docs(\/guides\/[a-z0-9-]+)$/.exec(page)?.[1] ?? null;
  // Only docs, guides and /install have a Markdown twin.
  return to && md && /^\/(docs|guides|install)(\/|$)/.test(to) ? `${to}.md` : to;
}
