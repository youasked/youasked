// `npx youasked watch`, `connect` and `init --key` send people here to connect a project folder. Tapping Connect sends the
// browser back to the command on this same computer with a one-time code; it can't go anywhere else.
import { useState } from "react";
import { api, type Me } from "../api";
import { Brand, Button, ErrorState, Spinner, useFail, useLoad } from "../ui";

type Apps = { apps: { id: string; name: string; publicKey: string }[] };

export function ConnectCli({ me, query }: { me: Me; query: URLSearchParams }) {
  const list = useLoad(() => api<Apps>("/v1/dash/cli/apps"), []);
  const [picked, setPicked] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const fail = useFail();
  const port = Number(query.get("port"));
  const state = query.get("state") ?? "";
  const challenge = query.get("challenge") ?? "";
  const folder = (query.get("folder") ?? "").slice(0, 60);
  /** From init or connect: the project already uses one app, and only that app's key will do. */
  const setup = query.get("for") === "init";
  const command = setup ? "npx youasked connect" : "npx youasked watch";
  const file = /^\.[\w.]{1,30}$/.test(query.get("file") ?? "") ? query.get("file") : ".env.local";
  const good = Number.isInteger(port) && port > 1023 && port < 65536 && /^[\w-]{16,64}$/.test(state) && /^[\w-]{43}$/.test(challenge);
  const back = (extra: Record<string, string>) => {
    location.href = `http://127.0.0.1:${port}/done?${new URLSearchParams({ state, ...extra })}`;
  };

  const apps = list.data?.apps ?? [];
  const known = apps.find((a) => a.publicKey === `ya_pub_${query.get("app")}`);
  const fixed = setup && query.get("app") !== null;
  const app = fixed ? known : (apps.find((a) => a.id === picked) ?? known ?? (apps.length === 1 ? apps[0] : undefined));

  const connect = async () => {
    if (!app) return;
    setBusy(true);
    try {
      const { code } = await api<{ code: string }>("/v1/dash/cli/grant", { method: "POST", body: { appId: app.id, challenge } });
      back({ code });
    } catch (e) {
      setBusy(false);
      fail(e);
    }
  };

  const otherAccount = async () => {
    await api("/v1/auth/logout", { method: "POST" }).catch(() => {});
    location.reload();
  };

  let body;
  if (!good) body = <><h1>This link isn't complete</h1><p className="sub">Go back to your terminal and run <code>{command}</code> again.</p></>;
  else if (list.error != null) body = <ErrorState error={list.error} retry={list.retry} />;
  else if (!list.data) body = <Spinner />;
  else if (fixed && !app)
    body = (
      <>
        <h1>This app is in another account</h1>
        <p className="sub">You're signed in as {me.account.email}. The app in your {folder ? <><span className="cc-folder">{folder}</span> folder</> : "project"} belongs to a different YouAsked account.</p>
        <div className="consent-actions">
          <Button kind="primary" className="btn-wide" onClick={otherAccount}>Use another account</Button>
          <Button className="btn-wide" onClick={() => back({ error: "denied" })}>Cancel</Button>
        </div>
      </>
    );
  else if (!apps.length) body = <><h1>You don't have an app yet</h1><p className="sub">In your terminal, run <code>npx youasked init</code> first. It adds YouAsked to your project.</p></>;
  else
    body = (
      <>
        {fixed && app ? (
          <>
            <h1>Connect {app.name} to YouAsked</h1>
            <p className="sub">This saves {app.name}'s YouAsked secret key in your {folder ? <><span className="cc-folder">{folder}</span> folder</> : "project"}, so you don't have to copy and paste it.</p>
          </>
        ) : (
          <>
            <h1>Which app is in your {folder ? <><span className="cc-folder">{folder}</span> folder</> : "project"}?</h1>
            <p className="sub">{setup ? "This saves the app's YouAsked secret key there, so you don't have to copy and paste it." : "Your coding agent will read this app's messages and draft replies for you."}</p>
            <div className="cc-apps" role="radiogroup" aria-label="Your apps">
              {apps.map((a) => (
                <button key={a.id} type="button" role="radio" aria-checked={a.id === app?.id} className="cc-app" onClick={() => setPicked(a.id)}>
                  <span className="app-dot sm">{a.name.slice(0, 1).toUpperCase()}</span>
                  <span className="grow">{a.name}</span>
                  <i />
                </button>
              ))}
            </div>
          </>
        )}
        <div className="consent-actions">
          <Button kind="primary" className="btn-wide" busy={busy} disabled={!app || busy} onClick={connect}>{app ? `Connect ${app.name}` : "Pick an app"}</Button>
          <Button className="btn-wide" disabled={busy} onClick={() => back({ error: "denied" })}>Cancel</Button>
        </div>
        <p className="legal">{setup ? <>It goes in <code>{file}</code>, which git ignores. Didn't you or your coding agent start this?</> : <>This saves the app's secret key in <code>{file}</code> on this computer. Didn't run <code>{command}</code> yourself?</>} Tap Cancel.</p>
        <p className="legal">Signed in as {me.account.email}</p>
      </>
    );
  return (
    <div className="signin">
      <div className="signin-card consent-card">
        <Brand />
        {body}
      </div>
    </div>
  );
}
