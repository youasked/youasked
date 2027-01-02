import { useEffect, useRef, useState, type FormEvent } from "react";
import { api, ApiError, explain, type NewApp, type Setup } from "../api";
import { PRICES } from "../../../api/src/plans";
import { ReadersChoice } from "../components";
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
  const [onlyYou, setOnlyYou] = useState(true);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ text: string; upgrade: boolean }>();
  const first = ws!.apps.length === 0;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setBusy(true);
    setProblem(undefined);
    try {
      const { app } = await api<{ app: NewApp }>(`/v1/dash/workspaces/${wid}/apps`, { method: "POST", body: { name: name.trim(), privateMode: onlyYou } });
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
      <p className="sub">{first ? "What's the app people will write to you from? You can rename it later." : "Each app has its own requests, board and keys."}</p>
      <form onSubmit={submit} className="stack">
        <label htmlFor="appname" className="sr-only">App name</label>
        <input id="appname" className="input input-lg" autoFocus placeholder="App name, for example Acme" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        <ReadersChoice onlyYou={onlyYou} onPick={setOnlyYou} disabled={busy} later />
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

type Claimable = { app: { name: string; privateMode?: boolean }; setup: Setup };

/**
 * What the app's users will see: the real widget on made-up requests. Someone whose coding agent picked YouAsked may
 * never have seen it before this page. It's a picture, so nothing in it can be tapped.
 */
function Look({ name, onlyYou }: { name: string; onlyYou: boolean }) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [ready, setReady] = useState(false);
  const [up, setUp] = useState(false);
  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.origin !== location.origin || e.data?.type !== "ya-preview-ready") return;
      setUp(true);
      setTimeout(() => setReady(true), 500);
    };
    addEventListener("message", on);
    return () => removeEventListener("message", on);
  }, []);
  // The picture follows the choice next to it.
  useEffect(() => {
    if (!up) return;
    const draft = { appName: name, persona: {}, message: null, place: "bottom", popup: false, view: onlyYou ? "private" : "board", replay: 0 };
    frame.current?.contentWindow?.postMessage({ type: "ya-preview", draft }, location.origin);
  }, [up, name, onlyYou]);
  return (
    <figure className="look" data-ready={ready || undefined}>
      <div className="look-phone"><iframe ref={frame} src="/preview.html" title={`An example of what people see in ${name}`} tabIndex={-1} inert /></div>
      <figcaption>An example of what people see in {name}</figcaption>
    </figure>
  );
}

/** The end of `npx youasked init`: the app is set up and works on localhost, and this turns it on for its users. */
export function Claim() {
  const { query } = useRoute();
  const token = query.get("token") ?? "";
  const { me, wid, setWid, reloadWs } = useSession();
  const [pick, setPick] = useState(wid);
  /** Nothing tapped yet: what the app was made with, which is only you unless somebody said otherwise. */
  const [chosen, setChosen] = useState<boolean>();
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  /** An app made here that nothing ever happened in, taking up the plan's room. */
  const [empty, setEmpty] = useState<{ id: string; name: string }>();
  const [full, setFull] = useState(false);
  const found = useLoad(() => (token ? api<Claimable>(`/v1/auth/claim?token=${encodeURIComponent(token)}`) : Promise.resolve(null)), [token]);
  const fail = useFail();
  const toast = useToast();

  // The link stays in their .env file, so it does get opened again. After our own claim it's used too, so not then.
  const used = !done && found.error instanceof ApiError && found.error.status === 409;
  const mine = used ? ((found.error as ApiError).data.app as { id: string; name: string } | undefined) : undefined;
  if (mine) {
    return (
      <div className="focus">
        <h1>YouAsked is already on in {mine.name}</h1>
        <p className="sub">You've used this link before, so there's nothing left to do.</p>
        <div className="row">
          <Link to={appUrl(mine.id, "/today")} className="btn btn-primary">Open {mine.name}</Link>
        </div>
      </div>
    );
  }
  if (used || !token || (!done && found.error instanceof ApiError && found.error.status === 404)) {
    const some = me.workspaces.some((w) => w.appLive);
    return (
      <div className="focus">
        <h1>{used ? "Someone has already used this link" : token ? "This link doesn't work any more" : "This link is missing its end"}</h1>
        <p className="sub">
          {used ? <>The app is in another YouAsked account. If that's yours too, sign out and use that email instead of {me.account.email}.</> : <>In your project, run <code>npx youasked doctor</code>. If the app still needs turning on, it prints a fresh link.</>}
        </p>
        <div className="row">
          {some ? <Link to="/" className="btn btn-default">Go to your app</Link> : <Link to="/new" className="btn btn-default">Start with a new app</Link>}
        </div>
      </div>
    );
  }
  if (found.error != null) return <div className="focus"><ErrorState error={found.error} retry={found.retry} /></div>;
  if (!found.data) return <div className="focus"><Skeleton rows={2} /></div>;
  const name = found.data.app.name;
  const paid = me.workspaces.find((w) => w.id === pick)?.live;
  const onlyYou = chosen ?? found.data.app.privateMode ?? true;

  const claim = async (replace?: string) => {
    setBusy(true);
    try {
      const { app } = await api<{ app: { id: string; name: string; live?: boolean } }>("/v1/dash/claim", { method: "POST", body: { claimToken: token, workspaceId: pick, replace, privateMode: onlyYou } });
      setDone(true);
      setWid(pick);
      await reloadWs();
      navigate(appUrl(app.id, "/today"), true);
      toast(app.live === false ? `${app.name} is yours` : "YouAsked is on");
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
        <h1>{paid ? "Your plan is full" : "Your free plan covers one app"}</h1>
        <p className="sub">{paid ? `People already use every app on it, so ${name} needs a bigger plan.` : `People already use the one you have, so ${name} needs a paid plan.`} It keeps working on your own computer in the meantime.</p>
        <div className="row">
          <Link to="/billing" className="btn btn-primary">See plans{paid ? "" : `, from $${PRICES.solo.year / 12} a month`}</Link>
          <Link to="/" className="btn btn-quiet">Not now</Link>
        </div>
      </div>
    );
  }
  if (empty) {
    return (
      <div className="focus">
        <h1>{empty.name === name ? `Replace the empty ${name}?` : `Replace ${empty.name} with ${name}?`}</h1>
        <p className="sub">
          {paid ? "Your plan is full." : "Your free plan covers one app."} {empty.name === name ? `You made a ${name} here earlier, and nobody has used it yet` : `Nobody has used ${empty.name} yet`}, so no requests are lost. Its keys stop working, and it can't be brought back.
        </p>
        <div className="row">
          <Button kind="primary" onClick={() => claim(empty.id)} busy={busy} disabled={busy || done}>Replace {empty.name === name ? "it" : empty.name}</Button>
          <Link to="/billing" className="btn btn-default">Keep both{paid ? " on a bigger plan" : `, from $${PRICES.solo.year / 12} a month`}</Link>
          <Link to="/" className="btn btn-quiet">Not now</Link>
        </div>
      </div>
    );
  }
  const several = me.workspaces.length > 1;
  return (
    <div className="focus claim">
      <div>
        <h1>Turn on YouAsked in {name}</h1>
        <p className="sub">So far it only works on your own computer. Once it's on, your users can write to you, as soon as your app is out with YouAsked in it. This doesn't publish your app or change your code.</p>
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
        <ReadersChoice onlyYou={onlyYou} onPick={setChosen} disabled={busy || done} later />
        <div className="row">
          <Button kind="primary" onClick={() => claim()} busy={busy} disabled={!pick || busy || done}>Turn on YouAsked</Button>
        </div>
        <p className="hint">Free for one app with unlimited users, and it shows a small “Feedback by YouAsked” line. You're signed in as {me.account.email}.</p>
      </div>
      <Look name={name} onlyYou={onlyYou} />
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
