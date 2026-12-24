import { useState, type ReactNode } from "react";
import { api, appApi, type WorkspaceApp } from "../api";
import { Button, CopyButton, Dialog, ErrorState, Icon, PageHead, Skeleton, timeAgo, useFail, useInterval, useLoad, useToast } from "../ui";
import { AgentLogo } from "../agent-logos";
import { AgentLine, type TodayData } from "./Today";

type Connection = { id: string; name: string; connectedAt: number; lastUsedAt: number | null };

const MCP_URL = "https://api.youasked.dev/mcp";

/** The steps are simply there for someone with nothing connected, and folded away once something is. */
const Fold = ({ open, title, children }: { open: boolean; title: string; children: ReactNode }) =>
  open ? <div className="ag-more">{children}</div> : <details className="ag-more"><summary>{title}</summary>{children}</details>;

export function Assistants({ app }: { app?: WorkspaceApp }) {
  const today = useLoad(() => (app ? appApi<TodayData>(app.id, "/today") : Promise.resolve(null)), [app?.id]);
  useInterval(() => { if (app && document.visibilityState === "visible") today.reload(); }, 12_000);
  const list = useLoad(() => api<{ connections: Connection[] }>("/v1/dash/connections"), []);
  const [removing, setRemoving] = useState<Connection | null>(null);
  const toast = useToast();
  const fail = useFail();
  const rows = list.data?.connections;

  const disconnect = async () => {
    if (!removing) return;
    try {
      await api(`/v1/dash/connections/${removing.id}`, { method: "DELETE" });
      toast(`${removing.name} disconnected`);
      setRemoving(null);
      await list.reload();
    } catch (err) {
      fail(err);
    }
  };

  const claudeCode = `claude mcp add --transport http youasked ${MCP_URL}`;
  return (
    <div className="page narrow agents">
      <PageHead title="Agents" />
      {today.data && (
        <section className="ag-card">
          <h2>{today.data.agent.name ?? "Your coding agent"} drafts your replies</h2>
          <p>It reads what people send {app!.name}, looks through your code and drafts an answer. Nothing goes out until you send it.</p>
          <AgentLine d={today.data} under />
          {today.data.agent.online && <p className="ag-note">It runs in a terminal window on your computer, and stops when you close that window. It can't change your code{today.data.agent.name === "Codex" ? ", but Codex can read other files on your computer" : ""}.</p>}
        </section>
      )}

      <section className="ag-card">
        <h2>Ask Claude about your requests</h2>
        <p>{rows?.length ? "Open Claude" : "Connect Claude"} and ask things like “what are people stuck on this week?”. It can look up requests in all your apps, and reply or change a status when you tell it to.</p>
        {list.error != null && <ErrorState error={list.error} retry={list.retry} />}
        {list.loading && !rows && <Skeleton rows={1} />}
        {rows && rows.length > 0 && (
          <ul className="ag-list">
            {rows.map((c) => (
              <li key={c.id}>
                <span className="ag-logo">{/claude/i.test(c.name) ? <AgentLogo name="claude" /> : <Icon name="plug" size={16} />}</span>
                <span className="grow">
                  <b>{c.name}</b>
                  <small>{c.lastUsedAt ? `Last used ${timeAgo(c.lastUsedAt)}` : `Connected ${timeAgo(c.connectedAt)}, not used yet`}</small>
                </span>
                <Button size="sm" kind="quiet" onClick={() => setRemoving(c)}>Disconnect</Button>
              </li>
            ))}
          </ul>
        )}
        {rows && (
          <Fold open={rows.length === 0} title="Connect another">
            <b>Claude</b>
            <p>Open Settings, then Connectors. Choose Add custom connector and paste this address.</p>
            <div className="td-cmd"><code>{MCP_URL}</code><CopyButton text={MCP_URL} /></div>
            <b>Claude Code</b>
            <p>Run this once in a terminal.</p>
            <div className="td-cmd"><code>{claudeCode}</code><CopyButton text={claudeCode} /></div>
            <p><a href="https://youasked.dev/mcp">See everything it can do</a></p>
          </Fold>
        )}
      </section>

      {removing && (
        <Dialog title={`Disconnect ${removing.name}?`} onClose={() => setRemoving(null)}>
          <p>It loses access to your apps straight away. You can connect it again from the assistant later.</p>
          <div className="dialog-actions">
            <Button kind="quiet" onClick={() => setRemoving(null)}>Cancel</Button>
            <Button kind="danger" onClick={disconnect}>Disconnect</Button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
