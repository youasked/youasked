// Bundle with esbuild, run with node --test. Real headers, copied from what browsers and assistants send.
import assert from "node:assert/strict";
import { test } from "node:test";
import { DOCS, docPath } from "../src/docs/manifest";
import { AGENT_PROMPT, INSTALL_CMD, MCP_CMD, MCP_LOCAL_CMD } from "../src/content";
import { kindOfCopy } from "../src/hit";
import { isTeam, markdownPath, pageName, reader, source, visitor } from "../worker/count";
import { GUESSES, moved, withoutMd } from "../worker/moved";
import { RESERVED_SLUGS } from "../../api/src/public";

const CHROME = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36";
const browser = (extra: Record<string, string> = {}) => ({ "user-agent": CHROME, "sec-fetch-mode": "navigate", "sec-fetch-dest": "document", "sec-fetch-site": "none", ...extra });
const who = (ua: string, extra: Record<string, string> = {}) => reader(new Headers({ "user-agent": ua, ...extra }));
const from = (headers: Record<string, string>, url = "https://youasked.dev/") => source(new Request(url, { headers }));

test("people, assistants and terminals are told apart, and scanners are ignored", () => {
  assert.equal(reader(new Headers(browser())), "person");
  assert.equal(who(CHROME), null, "a script borrowing Chrome's name");
  assert.equal(who(CHROME.replace("Chrome/", "HeadlessChrome/"), { "sec-fetch-mode": "navigate", "sec-fetch-dest": "document" }), null);
  assert.equal(who("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)"), "claude");
  assert.equal(who("Claude-User (claude-code/2.1.305; +https://support.anthropic.com/)"), "claude");
  assert.equal(who("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; ClaudeBot/1.0; +claudebot@anthropic.com)"), "claude-crawler");
  assert.equal(who("Mozilla/5.0 (compatible; Claude-SearchBot/1.0)"), "claude-search");
  assert.equal(who("Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko); compatible; ChatGPT-User/1.0; +https://openai.com/bot"), "chatgpt");
  assert.equal(who("Mozilla/5.0 (Macintosh) Chrome/131.0.0.0 Safari/537.36; compatible; OAI-SearchBot/1.3; +https://openai.com/searchbot"), "chatgpt-search");
  assert.equal(who("Mozilla/5.0 (compatible; bingbot/2.0; +http://www.bing.com/bingbot.htm)"), "bing-search");
  assert.equal(who("Mozilla/5.0 (compatible; Firecrawl/1.0)"), "firecrawl");
  assert.equal(who("curl/8.7.1"), "terminal");
  assert.equal(who("node"), "terminal");
  assert.equal(who("Mozilla/5.0 (compatible; AhrefsBot/7.0; +http://ahrefs.com/robot/)"), null);
  assert.equal(who(""), null);
});

test("a robot in a real browser isn't a person: it sits on a rented server", () => {
  const at = (asn?: number, asOrganization?: string, extra = {}) => visitor(Object.assign(new Request("https://youasked.dev/", { headers: browser(extra) }), asn ? { cf: { asn, asOrganization } } : {}));
  assert.equal(at(396982, "Google LLC"), "server");
  assert.equal(at(16509, "Amazon.com"), "server");
  assert.equal(at(214996, "Example Hosting B.V."), "server", "a small one that says so");
  assert.equal(at(9506, "Singtel Fibre Broadband"), "person");
  assert.equal(at(16591, "Google Fiber Inc."), "person", "somebody's home");
  assert.equal(at(13335, "Cloudflare, Inc."), "person", "iCloud Private Relay and WARP");
  assert.equal(at(212238, "Datacamp Limited"), "person", "where many VPN apps come out");
  assert.equal(at(), "person", "no network known");
  assert.equal(at(16509, "Amazon.com", { "user-agent": "Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; Claude-User/1.0; +Claude-User@anthropic.com)" }), "claude", "assistants keep their name");
});

test("what was copied goes under the right word", () => {
  assert.equal(kindOfCopy(AGENT_PROMPT), "prompt", "the button on the home page");
  assert.equal(kindOfCopy("Read https://youasked.dev/docs/nextjs.md and help me add YouAsked to my app."), "prompt");
  assert.equal(kindOfCopy(INSTALL_CMD), "init");
  assert.equal(kindOfCopy("$ npx -y youasked init --yes"), "init");
  assert.equal(kindOfCopy(MCP_CMD), "connect");
  assert.equal(kindOfCopy(MCP_LOCAL_CMD), "connect");
  assert.equal(kindOfCopy("npm install @youasked/react"), "code");
  assert.equal(kindOfCopy("// see https://youasked.dev/docs/react\nimport { YouAsked } from '@youasked/react'"), "code", "code that mentions our docs");
  assert.equal(kindOfCopy(`# Next.js\n${"Every docs page can be copied whole. ".repeat(60)}`), "page");
});

test("a visit counts once, with where it came from", () => {
  assert.equal(from(browser()), "direct");
  assert.equal(from(browser({ "sec-fetch-site": "cross-site", referer: "https://www.google.com/" })), "google");
  assert.equal(from(browser({ "sec-fetch-site": "cross-site", referer: "https://gemini.google.com/app" })), "gemini");
  assert.equal(from(browser({ "sec-fetch-site": "cross-site", referer: "https://chatgpt.com/" })), "chatgpt");
  assert.equal(from(browser({ "sec-fetch-site": "cross-site", referer: "https://t.co/abc" })), "x");
  assert.equal(from(browser({ "sec-fetch-site": "cross-site", referer: "https://www.example.org/list" })), "site:example.org");
  assert.equal(from(browser(), "https://youasked.dev/?ref=badge-plantpal"), "ref:badge", "never which app it was");
  assert.equal(from(browser(), "https://youasked.dev/?ref=HN"), "ref:hn");
  assert.equal(from(browser(), "https://youasked.dev/?ref=<script>"), "direct");
  assert.equal(from(browser({ "sec-fetch-site": "same-origin", referer: "https://youasked.dev/docs" })), null, "already here");
  assert.equal(from(browser({ "sec-fetch-site": "same-site", referer: "https://app.youasked.dev/" })), null);
  assert.equal(from(browser({ "cache-control": "max-age=0" })), null, "reloaded");
  assert.equal(from(browser({ "sec-purpose": "prefetch;prerender" })), null, "nobody has seen it yet");
});

test("page names are tidy, boards stay anonymous, and our own team is left out", () => {
  assert.equal(pageName("/docs/nextjs/", false), "/docs/nextjs");
  assert.equal(pageName("/", false), "/");
  assert.equal(pageName("/plantpal/roadmap", true), "/board");
  assert.equal(isTeam(new Headers({ cookie: "ya_ref=hn; ya_team=1" })), true);
  assert.equal(isTeam(new Headers({ cookie: "xya_team=1" })), false);
  assert.equal(isTeam(new Headers()), false);
});

test("assistants that ask for Markdown, and docs opened with curl, get the Markdown version", () => {
  const claude = new Headers({ "user-agent": "Claude-User (claude-code/2.1.355; +https://support.anthropic.com/)", accept: "text/markdown, text/html, */*" });
  const curl = new Headers({ "user-agent": "curl/8.7.1", accept: "*/*" });
  assert.equal(markdownPath(claude, "/install"), "/install.md");
  assert.equal(markdownPath(claude, "/docs/nextjs/"), "/docs/nextjs.md");
  assert.equal(markdownPath(claude, "/docs"), "/docs.md");
  assert.equal(markdownPath(claude, "/guides/close-the-loop-with-commits"), "/guides/close-the-loop-with-commits.md");
  assert.equal(markdownPath(claude, "/"), "/index.md");
  assert.equal(markdownPath(claude, "/pricing"), null, "no Markdown version, so the page itself");
  assert.equal(markdownPath(claude, "/docs/nextjs.md"), null, "already Markdown");
  assert.equal(markdownPath(claude, "/plantpal"), null, "a public board");
  assert.equal(markdownPath(curl, "/install"), "/install.md");
  assert.equal(markdownPath(curl, "/"), null, "a link checker still sees the home page");
  assert.equal(markdownPath(new Headers({ ...browser(), accept: "text/html,application/xhtml+xml,*/*;q=0.8" }), "/install"), null);
  assert.equal(markdownPath(new Headers({ "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)", accept: "text/html,*/*" }), "/install"), null, "search engines see what people see");
});

test("a page without a Markdown version is found by its own address, never on another site", () => {
  assert.equal(withoutMd(new URL("https://youasked.dev/pricing.md?ref=x")).href, "https://youasked.dev/pricing?ref=x");
  for (const path of ["//example.com/pricing.md", "/\\example.com/pricing.md", "///example.com/pricing.md"]) assert.equal(withoutMd(new URL(`https://youasked.dev${path}`)).host, "youasked.dev", path);
});

test("guessed addresses land on a page that exists", () => {
  assert.equal(moved("/docs/install"), "/install");
  assert.equal(moved("/docs/install/"), "/install");
  assert.equal(moved("/docs/install.md"), "/install.md");
  assert.equal(moved("/docs/quickstart.md"), "/docs.md");
  assert.equal(moved("/docs/guides/close-the-loop-with-commits"), "/guides/close-the-loop-with-commits");
  assert.equal(moved("/Contact"), "/support");
  assert.equal(moved("/docs/script-tag"), "/docs/web");
  assert.equal(moved("/docs/llms-full.txt"), "/llms-full.txt");
  assert.equal(moved("/privacy-policy"), "/privacy");
  assert.equal(moved("/docs/nextjs"), null, "a real page is never sent elsewhere");
  assert.equal(moved("/some-app"), null, "a public board isn't either");
  const real = new Set([...DOCS.map((d) => docPath(d.slug)), "/mcp", "/pricing", "/support", "/terms", "/alternatives"]);
  for (const guess of ["/docs/setup", "/docs/mcp", "/docs/swift", "/docs/kotlin", "/docs/vue", "/docs/slack", "/api", "/about", "/legal", "/compare"]) {
    assert.ok(real.has(moved(guess)!), `${guess} goes to ${moved(guess)}`);
    assert.ok(!real.has(guess), `${guess} isn't a page itself`);
  }
});

test("a guessed comparison lands on ours", () => {
  assert.equal(moved("/vs/canny"), "/alternatives/canny");
  assert.equal(moved("/canny-alternatives"), "/alternatives/canny");
  assert.equal(moved("/userjot-alternative"), "/alternatives/userjot");
  assert.equal(moved("/alternatives/featurebase"), "/vs/featurebase");
  assert.equal(moved("/compare/fider"), "/alternatives/fider");
  assert.equal(moved("/signup"), "https://app.youasked.dev/start");
  assert.equal(moved("/canny-tool"), null);
});

test("no app's public board can be hidden by a forwarded address", () => {
  const words = [...Object.keys(GUESSES), "/canny-alternative", "/fider-alternatives"].map((p) => p.slice(1)).filter((p) => !p.includes("/"));
  assert.ok(words.length > 15);
  assert.deepEqual(words.filter((w) => !RESERVED_SLUGS.has(w)), []);
});
