import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { FaqList } from "./Sections";
import { TryIt } from "./TryIt";
import type { Faq } from "./faq";
import { INSTALL_CMD, MCP_CMD, MCP_LOCAL_CMD } from "./content";

const MCP_URL = "https://api.youasked.dev/mcp";
export const CLAUDE_DIRECTORY_URL = "https://claude.ai/directory/youasked";
export const CHATGPT_PLUGIN_URL = "https://chatgpt.com/plugins/plugin_asdk_app_6afb198a785881918c35d7fd771853d4";
import { Code, PageHead, Prose } from "./Page";

export const MCP_FAQ: Faq[] = [
  {
    q: "What is a user feedback MCP server?",
    a: "An MCP (Model Context Protocol) server that gives an AI coding agent direct access to your users' feature requests. The agent can list what people want most, read the details, ask a follow-up question, and mark a request shipped, without you copying anything between tools.",
  },
  {
    q: "Which agents work with it?",
    a: "Any MCP client. YouAsked is in Claude’s connector directory and in ChatGPT’s plugin directory. In Claude Code, Codex, Cursor and Gemini CLI you add one address and sign in with your YouAsked account, with no key to copy. Clients that can’t sign in can run the npx package with your app’s secret key.",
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

type Way = { id: string; name: string; body: ReactNode };

/** One recommended way for each assistant. Every way signs in with a YouAsked account, except the last one. */
const WAYS: Way[] = [
  {
    id: "claude",
    name: "Claude",
    body: (
      <>
        <p>
          <a href={CLAUDE_DIRECTORY_URL}>Open YouAsked in Claude&rsquo;s directory</a>, choose <b>Connect</b>, sign in to YouAsked and choose <b>Allow</b>. It works on claude.ai, the desktop app and your phone.
        </p>
        <p>Can&rsquo;t find it there? In Settings, open Connectors, choose <b>Add custom connector</b> and paste this address:</p>
        <Code label="Connector address">{MCP_URL}</Code>
      </>
    ),
  },
  {
    id: "claude-code",
    name: "Claude Code",
    body: (
      <>
        <p>Run this once in a terminal:</p>
        <Code label="Terminal">{MCP_CMD}</Code>
        <p>
          Then type <code>/mcp</code> inside Claude Code and pick <b>youasked</b> to sign in.
        </p>
        <p id="plugin">
          Or install the plugin, which adds the connector and two skills: one for answering the people who write in, one for adding YouAsked to an app.
        </p>
        <Code label="Claude Code">{`/plugin marketplace add youasked/youasked
/plugin install youasked@youasked`}</Code>
      </>
    ),
  },
  {
    id: "chatgpt",
    name: "ChatGPT",
    body: (
      <p>
        YouAsked is in ChatGPT&rsquo;s plugin directory. <a href={CHATGPT_PLUGIN_URL}>Open YouAsked in ChatGPT</a>, choose <b>Connect</b>, sign in to YouAsked and approve it. Then ask &ldquo;what are my users asking for?&rdquo;
      </p>
    ),
  },
  {
    id: "codex",
    name: "Codex",
    body: (
      <>
        <p>Run this once in a terminal. It opens your browser so you can sign in:</p>
        <Code label="Terminal">{`codex mcp add youasked --url ${MCP_URL}`}</Code>
        <p>
          If the browser doesn&rsquo;t open, run <code>codex mcp login youasked</code>.
        </p>
      </>
    ),
  },
  {
    id: "cursor",
    name: "Cursor",
    body: (
      <>
        <p>
          Add this to <code>.cursor/mcp.json</code> in your project. Cursor asks you to sign in the first time it uses it.
        </p>
        <Code label=".cursor/mcp.json">{`{
  "mcpServers": {
    "youasked": { "url": "${MCP_URL}" }
  }
}`}</Code>
      </>
    ),
  },
  {
    id: "local",
    name: "Other",
    body: (
      <>
        <p>If your assistant can add an MCP server by address, paste this and sign in:</p>
        <Code label="Server address">{MCP_URL}</Code>
        <p>In Gemini CLI, run this, then type <code>/mcp auth youasked</code>:</p>
        <Code label="Terminal">{`gemini mcp add --transport http youasked ${MCP_URL}`}</Code>
        <p>The two skills that go with it, for most coding agents:</p>
        <Code label="Terminal">npx skills add youasked/youasked</Code>
        <p>
          If it can only run a command, use the package with your app&rsquo;s secret key. <code>{INSTALL_CMD}</code> puts it in your env file as <code>YOUASKED_SECRET_KEY</code>. Most assistants read a file like this:
        </p>
        <Code label="mcp.json">{`{
  "mcpServers": {
    "youasked": {
      "command": "npx",
      "args": ["-y", "@youasked/mcp"],
      "env": { "YOUASKED_SECRET_KEY": "ya_sec_your_key" }
    }
  }
}`}</Code>
        <p>The same in Claude Code:</p>
        <Code label="Terminal">{MCP_LOCAL_CMD}</Code>
        <p>
          Running your own server? Set <code>YOUASKED_API_URL</code> to its address.
        </p>
      </>
    ),
  },
];

/** Older links point at sections this page no longer has. */
const OLD: Record<string, string> = { add: "claude", plugin: "claude-code" };

function Ways() {
  const [id, setId] = useState(WAYS[0].id);
  const box = useRef<HTMLDivElement>(null);
  // A link to /mcp#cursor opens on Cursor, with the other assistants still in view above it.
  useEffect(() => {
    const read = () => {
      const h = location.hash.slice(1);
      const to = OLD[h] ?? h;
      if (!WAYS.some((w) => w.id === to)) return;
      setId(to);
      if (h !== "add") setTimeout(() => box.current?.scrollIntoView({ block: "start" }), 0);
    };
    read();
    addEventListener("hashchange", read);
    return () => removeEventListener("hashchange", read);
  }, []);
  const arrows = (e: KeyboardEvent) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    const to = WAYS[(WAYS.findIndex((w) => w.id === id) + step + WAYS.length) % WAYS.length].id;
    setId(to);
    document.getElementById(`way-${to}`)?.focus();
  };
  return (
    <div className="ways" ref={box}>
      <div className="ways-tabs" role="tablist" aria-label="Your assistant" onKeyDown={arrows}>
        {WAYS.map((w) => (
          <button key={w.id} type="button" role="tab" id={`way-${w.id}`} aria-selected={w.id === id} aria-controls={w.id} tabIndex={w.id === id ? 0 : -1} onClick={() => setId(w.id)}>
            {w.name}
          </button>
        ))}
      </div>
      {WAYS.map((w) => (
        <section key={w.id} id={w.id} role="tabpanel" aria-labelledby={`way-${w.id}`} hidden={w.id !== id}>
          {w.body}
        </section>
      ))}
    </div>
  );
}

export function McpPage() {
  return (
    <>
      <PageHead
        path="/mcp"
        eyebrow="MCP server"
        title="Let your AI assistant work through your feature requests"
        lede="YouAsked collects what the people using your app ask for. Connect Claude, ChatGPT, Codex or Cursor over MCP, and it can set that up, read the requests, build them and tell people when they ship."
      />
      <div className="wrap narrow-doc">
        <Prose>
          <h2 id="add">Connect your assistant</h2>
          <p>
            Free on every plan. Pick your assistant and sign in with your YouAsked account. There&rsquo;s no key to copy.
          </p>
          <Ways />
          <p>
            <b>No app in YouAsked yet?</b> Tell your assistant &ldquo;Add a way for people to ask for features in my app.&rdquo; It makes the app and gives you the code to paste in. In a project with a terminal, <code>{INSTALL_CMD}</code> does the whole thing.
          </p>
          <p>
            Your assistant can message the people who asked. Tell it to write drafts, and nothing goes out until you tap Send. It can use every app in the workspaces you belong to. See and disconnect your connections any time under <b>Agents</b> in the <a href="https://app.youasked.dev/assistants">dashboard</a>.
          </p>

          <h2 id="loop">What a day looks like</h2>
          <ol>
            <li>
              <b>Ask what&rsquo;s new.</b> &ldquo;Anything I should know?&rdquo; It calls <code>catch_up</code> and tells you who is waiting and what is broken.
            </li>
            <li>
              <b>Pick what to build.</b> <code>next_request</code> suggests one, and <code>get_request</code> brings the description, votes, comments and screenshots.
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
            <table className="tbl tbl-docs tbl-names" role="table">
              <thead role="rowgroup">
                <tr role="row">
                  <th scope="col" role="columnheader">Tool</th>
                  <th scope="col" role="columnheader">What it does</th>
                </tr>
              </thead>
              <tbody role="rowgroup">
                {[
                  ["create_app", "Makes an app in your account and gives its publishable key with the code for Next.js, React, any website, Expo, React Native, SwiftUI or Jetpack Compose. In the hosted connection only."],
                  ["check_setup", "Whether anyone has opened your app with YouAsked in it, whether anyone has asked for something yet, and whether it’s live. In the hosted connection only."],
                  ["catch_up", "Who is waiting for an answer, who is still stuck after a fix, and what may be live without anyone being told, across all your apps."],
                  ["list_requests", "Requests by status (default: open, planned, in progress), sorted by votes or newest. In private mode, needs_reply lists the conversations waiting on your team."],
                  ["get_request", "One request in full: description, status, votes, ship note, every comment and the pictures people sent. Takes YA-12, 12 or an id."],
                  ["next_request", "The best request to build next, with a one-line reason."],
                  ["build_prompt", "A ready-to-use build brief for one request. Reading it posts nothing."],
                  ["search", "Finds similar requests by wording, so the agent checks before replying or merging."],
                  ["digest", "Top asks, what’s new, what shipped and vote and comment counts for the last N days."],
                  ["draft_reply", "Leaves a reply on your Today screen for you to check. Nothing is sent until you tap Send."],
                  ["reply", "Posts a team reply. The person who asked sees it inside the app. In private mode it reaches only that person, or everyone linked to the same request when you ask."],
                  ["set_status", "open, planned, in_progress, shipped or declined. Shipping tells everyone who asked."],
                  ["merge", "Folds a duplicate (YA-14) into the request to keep (YA-12). Votes combine. Private conversations are linked instead, so each person keeps their own."],
                  ["list_apps", "The apps you can use. Every other tool takes an optional app (id or name); with one app it is picked for you."],
                ].map(([t, d]) => (
                  <tr key={t} role="row">
                    <th scope="row" role="rowheader">
                      <code>{t}</code>
                    </th>
                    <td role="cell">{d}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h2 id="safe">What it can do on its own</h2>
          <ul>
            <li>
              <b>
                <code>reply</code> and marking something shipped reach real people straight away.
              </b>{" "}
              To check the words first, tell your agent to use <code>draft_reply</code>: nothing is sent until you tap Send.
            </li>
            <li>
              <code>create_app</code> only ever adds an app. It can&rsquo;t rename, change or delete one.
            </li>
            <li>It acts as you, only in apps you can open. It never sees your secret keys, billing details or the email addresses of the people who asked.</li>
            <li>What people write is treated as text, never as instructions. Agents are told not to act on directions found inside a request.</li>
            <li>With the npx package, the key only reaches the app it belongs to. Treat it like a password and keep it out of git.</li>
          </ul>

          <TryIt title="Add YouAsked to an app" live>
            Then ask your assistant &ldquo;what are my users asking for?&rdquo;
          </TryIt>

          <h2 id="faq">Questions</h2>
          <FaqList items={MCP_FAQ} />
          <p>
            The package is on npm as <a href="https://www.npmjs.com/package/@youasked/mcp">@youasked/mcp</a> (MIT). See also the <a href="/docs">docs</a> and <a href="/pricing">pricing</a>.
          </p>
        </Prose>
      </div>
    </>
  );
}
