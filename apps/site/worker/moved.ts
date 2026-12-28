// Addresses people and assistants guess that aren't a page here, and where each one should land.
// Only used once nothing else answered, so a real page always wins. A one-word address here must also be in the
// API's RESERVED_SLUGS, or it would hide the public board of an app with that name.
export const GUESSES: Record<string, string> = {
  "/docs/install": "/install",
  "/docs/installation": "/install",
  "/docs/setup": "/install",
  "/docs/quickstart": "/docs",
  "/docs/getting-started": "/docs",
  "/docs/get-started": "/docs",
  "/docs/sdk": "/docs",
  "/docs/sdks": "/docs",
  "/sdk": "/docs",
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
  "/docs/script-tag": "/docs/web",
  "/docs/script": "/docs/web",
  "/docs/vue": "/docs/web",
  "/docs/nuxt": "/docs/web",
  "/docs/svelte": "/docs/web",
  "/docs/sveltekit": "/docs/web",
  "/docs/angular": "/docs/web",
  "/docs/astro": "/docs/web",
  "/docs/api-reference": "/docs/api",
  "/docs/rest-api": "/docs/api",
  "/docs/reference": "/docs/api",
  "/docs/telegram": "/docs/integrations",
  "/docs/slack": "/docs/integrations",
  "/docs/discord": "/docs/integrations",
  "/docs/llms.txt": "/llms.txt",
  "/docs/llms-full.txt": "/llms-full.txt",
  "/api": "/docs/api",
  "/api-docs": "/docs/api",
  "/about": "/support",
  "/contact": "/support",
  "/contact-us": "/support",
  "/legal": "/terms",
  "/terms-of-service": "/terms",
  "/privacy-policy": "/privacy",
  "/security": "https://github.com/youasked/youasked/security/policy",
  "/compare": "/alternatives",
  "/vs": "/alternatives",
  "/demo": "/#try",
  "/roadmap": "/youasked/roadmap",
  "/feedback": "/youasked",
  "/blog": "/changelog",
  "/github": "https://github.com/youasked/youasked",
  "/login": "https://app.youasked.dev/",
  "/signin": "https://app.youasked.dev/",
  "/sign-in": "https://app.youasked.dev/",
  "/signup": "https://app.youasked.dev/start",
  "/sign-up": "https://app.youasked.dev/start",
  "/register": "https://app.youasked.dev/start",
  "/dashboard": "https://app.youasked.dev/",
  "/app": "https://app.youasked.dev/",
};

/** /vs/canny, /canny-alternative and /canny-alternatives all mean our page about Canny. */
const RIVALS = "canny|userjot|nolt|upvoty|frill|wishkit|fider|featurebase";
const RIVAL = new RegExp(`^/(?:vs|compare|alternatives)/(${RIVALS})$|^/(${RIVALS})-alternatives?$`);

/** The page a guessed address means, or null. Keeps .md, so a Markdown reader stays in Markdown. */
export function moved(path: string): string | null {
  const md = path.endsWith(".md");
  const page = (md ? path.slice(0, -3) : path).replace(/\/+$/, "").toLowerCase();
  const rival = RIVAL.exec(page);
  if (rival) return `${(rival[1] ?? rival[2]) === "featurebase" ? "/vs" : "/alternatives"}/${rival[1] ?? rival[2]}`;
  const to = GUESSES[page] ?? /^\/docs(\/guides\/[a-z0-9-]+)$/.exec(page)?.[1] ?? null;
  // Only docs, guides and /install have a Markdown twin.
  return to && md && /^\/(docs|guides|install)(\/|$)/.test(to) ? `${to}.md` : to;
}

/** /pricing.md as /pricing, always on the same site: a path like //example.com/pricing.md must not lead away. */
export function withoutMd(url: URL): URL {
  const page = new URL(url);
  page.pathname = url.pathname.slice(0, -3);
  return page;
}
