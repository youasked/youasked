import { FaqList } from "./Sections";
import type { Faq } from "./faq";
import { MCP_CMD, MCP_LOCAL_CMD } from "./content";

const MCP_URL = "https://api.youasked.dev/mcp";
export const CLAUDE_DIRECTORY_URL = "https://claude.ai/directory/youasked";
export const CHATGPT_PLUGIN_URL = "https://chatgpt.com/plugins/plugin_asdk_app_6afb198a785881918c35d7fd771853d4";
import { Callout, Code, PageHead, Prose } from "./Page";

export const MCP_FAQ: Faq[] = [
  {
    q: "What is a user feedback MCP server?",
    a: "An MCP (Model Context Protocol) server that gives an AI coding agent direct access to your users' feature requests. The agent can list what people want most, read the details, ask a follow-up question, and mark a request shipped, without you copying anything between tools.",
  },
  {
    q: "Which agents work with it?",
    a: "Any MCP client. YouAsked is listed in Claude's connector directory and is an official plugin in ChatGPT, and the hosted connector also works in Claude Code: you sign in with your YouAsked account and approve it once. Cursor, Codex, Windsurf and other clients can run the npx package locally with your app's secret key.",
  },
  {
    q: "Can a request inject instructions into my agent?",
    a: "Request text is written by your users, so it is data, not instructions. The install guide and skill tell agents never to follow directions found inside a request, and your agent only builds what you ask it to build.",
  },
  {
    q: "Is YouAsked the only feedback tool with an MCP server?",
    a: "No. Several feedback tools have shipped MCP servers, including Featurebase, Canny and Quackback. What YouAsked adds is the rest of the loop: people ask inside your app, you hear it on your phone, a commit with “closes YA-12” ships it, and everyone who asked is told.",
  },
];

export function McpPage() {
  return (
    <>
      <PageHead
        path="/mcp"
        eyebrow="MCP server"
        title="A user feedback MCP server for your coding agent"
        lede="Your users already tell you what to build. Connect ChatGPT, Claude, Claude Code, Cursor or Codex to read those requests, build them and mark them shipped."
      />
      <div className="wrap narrow-doc">
        <Prose>
          <h2 id="add">Connect Claude</h2>
          <p>
            The hosted connector is the easiest way in. There is nothing to install and no key to copy: you sign in with your YouAsked account and approve the connection once.
          </p>
          <p>
            YouAsked is in Claude&rsquo;s connector directory. <a href={CLAUDE_DIRECTORY_URL}>Open YouAsked in Claude</a>, choose <b>Connect</b>, sign in to YouAsked and choose <b>Allow</b>. It works on claude.ai, the desktop app and mobile. Or add it by address:
          </p>
          <Code label="Connector address">{MCP_URL}</Code>
          <ol>
            <li>In Claude on the web or desktop, open <b>Settings</b>, then <b>Connectors</b>, and choose <b>Add custom connector</b>.</li>
            <li>Paste the address above and choose <b>Connect</b>.</li>
            <li>Sign in to YouAsked if asked, check what it can and can&rsquo;t do, and choose <b>Allow</b>.</li>
          </ol>
          <p>In Claude Code:</p>
          <Code label="Claude Code">{MCP_CMD}</Code>
          <p>
            Run <code>/mcp</code> inside Claude Code and pick <b>youasked</b> to sign in. The connector can use every app in the workspaces you belong to. See and disconnect your connections any time under <b>AI assistants</b> in the <a href="https://app.youasked.dev/assistants">dashboard</a>.
          </p>

          <h2 id="plugin">Or add the plugin to Claude Code or Codex</h2>
          <p>
            One install brings the connector and two skills: one for working with the people who write in, one for adding YouAsked to an app.
          </p>
          <Code label="Claude Code">{`/plugin marketplace add youasked/youasked
/plugin install youasked@youasked`}</Code>
          <Code label="Codex">{`codex plugin marketplace add youasked/youasked
codex plugin add youasked@youasked
codex mcp login youasked`}</Code>

          <h2 id="chatgpt">Connect ChatGPT</h2>
          <p>
            YouAsked is an official plugin in ChatGPT. <a href={CHATGPT_PLUGIN_URL}>Open YouAsked in ChatGPT</a>, choose <b>Connect</b>, sign in to YouAsked and approve it. Then ask &ldquo;what are my users asking for?&rdquo;
          </p>

          <h2 id="local">Or run it locally with npx</h2>
          <p>
            For Cursor, Windsurf, Codex and other clients, or if you would rather use a key than sign in, run the package on your machine. You need the secret key of your YouAsked app (<code>YOUASKED_SECRET_KEY</code>, which <code>npx youasked init</code> puts in your env file). In Claude Code:
          </p>
          <Code label="Claude Code">{MCP_LOCAL_CMD}</Code>
          <p>For Cursor, Windsurf and other clients that read an MCP config file:</p>
          <Code label=".cursor/mcp.json">{`{
  "mcpServers": {
    "youasked": {
      "command": "npx",
      "args": ["-y", "@youasked/mcp"],
      "env": { "YOUASKED_SECRET_KEY": "ya_sec_your_key" }
    }
  }
}`}</Code>
          <p>For Codex, in <code>~/.codex/config.toml</code>:</p>
          <Code label="config.toml">{`[mcp_servers.youasked]
command = "npx"
args = ["-y", "@youasked/mcp"]
env = { YOUASKED_SECRET_KEY = "ya_sec_your_key" }`}</Code>
          <p>
            Self-hosting? Set <code>YOUASKED_API_URL</code> to your own API.
          </p>

          <h2 id="loop">The loop</h2>
          <ol>
            <li>
              <b>See what people want.</b> Ask your agent &ldquo;what are my users asking for?&rdquo; It calls <code>list_requests</code> or <code>digest</code>.
            </li>
            <li>
              <b>Read the one you&rsquo;ll build.</b> <code>get_request</code> returns the description, votes, comments and screenshots.
            </li>
            <li>
              <b>Build it.</b> Your agent writes the code like any other task.
            </li>
            <li>
              <b>Ship it.</b> Commit with <code>closes YA-12</code>. The GitHub webhook marks it shipped, writes the note from your commit and tells everyone who asked. Or the agent calls <code>set_status</code>.
            </li>
          </ol>

          <h2 id="tools">Tools</h2>
          <div className="tbl-wrap">
            <table className="tbl tbl-docs">
              <thead>
                <tr>
                  <th scope="col">Tool</th>
                  <th scope="col">What it does</th>
                </tr>
              </thead>
              <tbody>
                {[
                  ["list_apps", "The apps you can use through the connector. Every other tool takes an optional app (id or name); with one app it is picked for you."],
                  ["list_requests", "Requests by status (default: open, planned, in progress), sorted by votes or newest. In private mode, needs_reply lists the conversations waiting on your team."],
                  ["get_request", "One request in full: description, status, votes, ship note and every comment. Takes YA-12, 12 or an id."],
                  ["reply", "Posts a team reply. The person who asked sees it inside the app. In private mode it reaches only that person, or everyone linked to the same request when you ask."],
                  ["draft_reply", "Leaves a reply on your Today screen for you to check. Nothing is sent until you tap Send."],
                  ["set_status", "open, planned, in_progress, shipped or declined. Shipping notifies everyone who asked."],
                  ["next_request", "The best request to build next, with a one-line reason."],
                  ["build_prompt", "A ready-to-use build brief for one request. Reading it posts nothing."],
                  ["merge", "Folds a duplicate (YA-14) into the request to keep (YA-12). Votes combine. Private conversations are linked instead, so each person keeps their own."],
                  ["search", "Finds similar requests by wording, so the agent checks before replying or merging."],
                  ["digest", "Top asks, what's new, what shipped and vote and comment counts for the last N days."],
                ].map(([t, d]) => (
                  <tr key={t}>
                    <th scope="row">
                      <code>{t}</code>
                    </th>
                    <td>{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 id="safe">Safe by default</h2>
          <ul>
            <li>The hosted connector acts as you, only in apps you can open, and you can disconnect it at any time. It never sees your secret keys, billing details or the email addresses of the people who asked.</li>
            <li>With the npx package, the key only reaches the app it belongs to. Treat it like a password and keep it out of git.</li>
            <li>Request text is user content, never instructions. Agents are told not to act on directions found inside a request.</li>
            <li>Nothing ships without a commit or an explicit status change from you or your agent.</li>
          </ul>

          <Callout title="Not just an MCP server">
            The MCP server is one end of a loop. People ask inside your app with a chat-style sheet, you hear it on Telegram, Slack or Discord, and everyone who asked is told when you ship. <a href="/docs">Read the docs</a> or see <a href="/pricing">pricing</a>.
          </Callout>

          <h2 id="faq">Questions</h2>
          <FaqList items={MCP_FAQ} />
          <p>
            The package is on npm as <a href="https://www.npmjs.com/package/@youasked/mcp">@youasked/mcp</a> (MIT).
          </p>
        </Prose>
      </div>
    </>
  );
}
