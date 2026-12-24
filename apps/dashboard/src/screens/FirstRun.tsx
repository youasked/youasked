import { useState, type FormEvent } from "react";
import { api, ApiError, explain, type NewApp, type Setup } from "../api";
import { Link, navigate, useRoute } from "../router";
import { appUrl, useSession } from "../session";
import { Button, Empty, ErrorState, Icon, Skeleton, useFail, useLoad, useToast } from "../ui";

export const secretStore = {
  get: (id: string) => {
    try {
      return sessionStorage.getItem("ya_secret_" + id);
    } catch {
      return null;
    }
  },
  set: (id: string, v: string | null) => {
    try {
      if (v) sessionStorage.setItem("ya_secret_" + id, v);
      else sessionStorage.removeItem("ya_secret_" + id);
    } catch {
      /* storage blocked */
    }
  },
};

export function CreateApp() {
  const { wid, ws, reloadWs } = useSession();
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; upgrade: boolean }>();
  const first = ws!.apps.length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const { app } = await api<{ app: NewApp }>(`/v1/dash/workspaces/${wid}/apps`, { method: "POST", body: { name: name.trim() } });
      secretStore.set(app.id, app.secretKey);
      await reloadWs();
      navigate(appUrl(app.id, "/install"));
    } catch (err) {
      const upgrade = err instanceof ApiError && (err.upgrade || err.status === 402);
      setProblem({
        text: upgrade
          ? `Your ${ws!.workspace.plan ? "plan" : "free plan"} is at its app limit. ${ws!.workspace.plan ? "Upgrade" : "Pick a plan"} to add another app.`
          : explain(err),
        upgrade,
      });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="focus">
      <h1>{first ? "Let's set up your first app" : "New app"}</h1>
      <p className="sub">{first ? "What's the app people will ask for features in? You can rename it later." : "Each app has its own requests, board and keys."}</p>
      <form onSubmit={submit} className="stack">
        <label htmlFor="appname" className="sr-only">App name</label>
        <input id="appname" className="input input-lg" autoFocus placeholder="App name, for example Acme" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <div className="row">
          <Button kind="primary" type="submit" busy={busy} disabled={!name.trim()}>Create app</Button>
          {!first && <Link to="/" className="btn btn-quiet">Cancel</Link>}
        </div>
        {problem && (
          <p className="inline-error" role="alert">
            <Icon name="warn" size={16} /> {problem.text} {problem.upgrade && <Link to="/billing">See plans</Link>}
          </p>
        )}
      </form>
      {first && (
        <p className="hint">Already ran <code>npx youasked init</code> in your project? Open the claim link it printed and your app lands here.</p>
      )}
    </div>
  );
}

type Claimable = { app: { name: string }; setup: Setup };

/** The end of `npx youasked init`: the app is set up and works on localhost, and this puts it live. */
export function Claim() {
  const { query } = useRoute();
  const token = query.get("token") ?? "";
  const { me, wid, setWid, reloadWs } = useSession();
  const [pick, setPick] = useState(wid);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  /** An app made here that nothing ever happened in, taking up the plan's room. */
  const [empty, setEmpty] = useState<{ id: string; name: string }>();
  const [full, setFull] = useState(false);
  const found = useLoad(() => (token ? api<Claimable>(`/v1/auth/claim?token=${encodeURIComponent(token)}`) : Promise.resolve(null)), [token]);
  const fail = useFail();
  const toast = useToast();

  // Opened a second time, or by someone else after it was used. After our own claim the link is gone too, so not then.
  const gone = !token || (!done && found.error instanceof ApiError && found.error.status === 404);
  if (gone) {
    const mine = me.workspaces.some((w) => w.appLive);
    return (
      <Empty
        icon="key"
        title={token ? "This link has already been used" : "This link is missing its code"}
        action={mine ? <Link to="/" className="btn btn-primary">Go to your app</Link> : <Link to="/new" className="btn btn-default">Start with a new app</Link>}
      >
        {mine ? "If that was you, your app is already here." : <>In your project, <code>npx youasked doctor</code> prints the link again if the app is still waiting for you.</>}
      </Empty>
    );
  }
  if (found.error != null) return <div className="focus"><ErrorState error={found.error} retry={found.retry} /></div>;
  if (!found.data) return <div className="focus"><Skeleton rows={2} /></div>;
  const name = found.data.app.name;

  const claim = async (replace?: string) => {
    setBusy(true);
    try {
      const { app } = await api<{ app: { id: string; name: string; live?: boolean } }>("/v1/dash/claim", { method: "POST", body: { claimToken: token, workspaceId: pick, replace } });
      setDone(true);
      setWid(pick);
      await reloadWs();
      navigate(appUrl(app.id, "/today"), true);
      toast(app.live === false ? `${app.name} is yours` : `${app.name} is live`);
    } catch (e) {
      const code = e instanceof ApiError ? e.code : "";
      if (code === "empty_app_in_the_way" && e instanceof ApiError) setEmpty(e.data.empty as { id: string; name: string });
      else if (e instanceof ApiError && e.status === 402) setFull(true);
      else fail(e);
      setBusy(false);
    }
  };

  if (full) {
    return (
      <div className="focus">
        <h1>Your plan has room for one app</h1>
        <p className="sub">It's taken by an app people already use, so {name} can't go live next to it yet. It keeps working on your own computer in the meantime.</p>
        <div className="row">
          <Link to="/billing" className="btn btn-primary">See plans</Link>
          <Link to="/" className="btn btn-quiet">Back to your app</Link>
        </div>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="focus">
        <h1>Swap in {name}?</h1>
        <p className="sub">
          {empty.name === name ? `You already have a ${name} here, and it's still empty: no installs and no messages.` : `Your plan has room for one app, and ${empty.name} is still empty: no installs and no messages.`} We'll remove the empty one and put this one live.
        </p>
        <div className="row">
          <Button kind="primary" onClick={() => claim(empty.id)} busy={busy} disabled={busy || done}>Swap it in</Button>
          <Link to="/billing" className="btn btn-quiet">Keep both on a plan</Link>
        </div>
      </div>
    );
  }
  const several = me.workspaces.length > 1;
  return (
    <div className="focus">
      <h1>Put {name} live</h1>
      <p className="sub">It works on your own computer now. This makes it yours and opens it to everyone who uses your app. Nothing in your code changes.</p>
      {several && (
        <div className="radio-list" role="radiogroup" aria-label="Where it should live">
          {me.workspaces.map((w) => (
            <label key={w.id} className="radio-row" data-on={pick === w.id || undefined}>
              <input type="radio" name="ws" checked={pick === w.id} onChange={() => setPick(w.id)} />
              <span>
                <b>{w.name}</b>
                <small>{w.live ? "Paid plan" : "Free plan"} · you are {w.role === "owner" ? "the owner" : `an ${w.role}`}</small>
              </span>
            </label>
          ))}
        </div>
      )}
      <div className="row">
        <Button kind="primary" onClick={() => claim()} busy={busy} disabled={!pick || busy || done}>Put it live</Button>
      </div>
      <p className="hint">Free for one app, with unlimited users. You're signed in as {me.account.email}.</p>
    </div>
  );
}

export function Invite() {
  const { query } = useRoute();
  const id = query.get("id") ?? "";
  const { reloadWs, setWid } = useSession();
  const inv = useLoad(() => api<{ invite: { id: string; workspace: string | { id: string; name: string }; role: string; accepted: boolean; expired: boolean } }>(`/v1/dash/invites/${id}`), [id]);
  const [busy, setBusy] = useState(false);
  const fail = useFail();
  if (inv.loading) return <div className="focus"><Skeleton rows={2} /></div>;
  if (inv.error != null || !inv.data) {
    return (
      <Empty icon="warn" title="We can't find that invite" action={<Link to="/" className="btn btn-default">Go to your apps</Link>}>
        It may have been canceled, or it was sent to a different email address than the one you're signed in with.
      </Empty>
    );
  }
  const i = inv.data.invite;
  const wsName = typeof i.workspace === "string" ? i.workspace : i.workspace.name;
  if (i.accepted || i.expired) {
    return (
      <Empty icon="clock" title={i.accepted ? "You already joined" : "This invite has expired"} action={<Link to="/" className="btn btn-default">Go to your apps</Link>}>
        {i.accepted ? `You're already a member of ${wsName}.` : "Ask a workspace admin to send a new one."}
      </Empty>
    );
  }
  return (
    <div className="focus">
      <h1>Join {wsName}</h1>
      <p className="sub">You've been invited as {i.role === "admin" ? "an admin" : "a member"}. You'll see its apps and requests.</p>
      <Button
        kind="primary"
        busy={busy}
        onClick={async () => {
          setBusy(true);
          try {
            const r = await api<{ workspace?: { id: string } }>(`/v1/dash/invites/${id}/accept`, { method: "POST" });
            if (r?.workspace?.id) setWid(r.workspace.id);
            await reloadWs();
            navigate("/", true);
          } catch (e) {
            fail(e);
            setBusy(false);
          }
        }}
      >
        Join workspace
      </Button>
    </div>
  );
}
