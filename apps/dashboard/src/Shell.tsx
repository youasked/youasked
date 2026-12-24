import { useEffect, useState, type ReactNode } from "react";
import { api, appApi, type Req } from "./api";
import { mockEnabled } from "./mock";
import { Link, navigate, useRoute } from "./router";
import { appUrl, findApp, useSession } from "./session";
import { Brand, Icon, Mark, Menu, MenuItem, useLoad } from "./ui";
import type { TodayData } from "./screens/Today";

type Theme = "system" | "light" | "dark";

export function Shell({ children, theme, setTheme }: { children: ReactNode; theme: Theme; setTheme: (t: Theme) => void }) {
  const { path } = useRoute();
  const { ws, me, signOut, version } = useSession();
  const [sheet, setSheet] = useState(false);
  const seg = path.split("/").filter(Boolean);
  const appId = seg[0] === "a" ? seg[1] : undefined;
  const app = findApp(ws, appId ?? "") ?? ws!.apps[0];
  const hasApps = ws!.apps.length > 0;
  // A paid plan makes every app live; unpaid, the workspace's first app is live on the free plan, and an
  // app can be live on its own (always_live). The API folds all of that into app.live.
  const live = app ? app.live : ws!.workspace.live;
  const bare = !hasApps && (seg[0] === "new" || seg[0] === "claim");

  useEffect(() => setSheet(false), [path]);

  // Sidebar counts: requests waiting for approval and suggested duplicates.
  const counts = useLoad(
    async () => {
      if (!app) return { pending: 0, dupes: 0, today: 0 };
      const [p, d, t] = await Promise.all([
        appApi<{ requests: Req[] }>(app.id, "/requests?status=pending").catch(() => ({ requests: [] })),
        appApi<{ pairs: unknown[] }>(app.id, "/duplicates").catch(() => ({ pairs: [] })),
        appApi<TodayData>(app.id, "/today").catch(() => null),
      ]);
      return { pending: p.requests.length, dupes: d.pairs.length, today: t ? t.replies.length + t.live.length + t.decide.length + t.waitingCount + t.pendingCount : 0 };
    },
    [app?.id, version],
  );
  const pending = counts.data?.pending ?? 0;
  const dupes = counts.data?.dupes ?? 0;

  if (bare) {
    return (
      <div className="bare">
        <header className="bare-head">
          <Brand />
          <Menu label="Account" align="right" trigger={() => <span className="avatar">{initials(me.account.name ?? me.account.email)}</span>}>
            {(close) => (
              <>
                <div className="menu-note">{me.account.email}</div>
                <MenuItem icon="logout" onClick={() => { close(); signOut(); }}>Sign out</MenuItem>
              </>
            )}
          </Menu>
        </header>
        <main className="bare-main">{children}</main>
      </div>
    );
  }

  const nav = app
    ? [
        { to: appUrl(app.id, "/today"), label: "Today", icon: "sun", badge: counts.data?.today ? { n: counts.data.today, hint: "to check" } : undefined },
        { to: appUrl(app.id), label: "Requests", icon: "inbox", badge: pending ? { n: pending, hint: "waiting for approval" } : undefined, exact: true },
        { to: appUrl(app.id, "/agents"), label: "Agents", icon: "spark" },
      ]
    : [];
  // A phone's bottom bar. Before there's an app, the two places somebody new needs, instead of "More" on its own.
  const tabs: typeof nav = app
    ? nav
    : [
        { to: "/new", label: "New app", icon: "plus" },
        { to: "/billing", label: "Billing", icon: "card" },
      ];
  // Everything set once or looked at now and then, out of the way of the daily screens.
  const more = app
    ? [
        { to: appUrl(app.id, "/duplicates"), label: "Duplicates", icon: "dup", badge: dupes ? { n: dupes, hint: "suggested" } : undefined },
        { to: appUrl(app.id, "/heard"), label: "Heard elsewhere", icon: "ear" },
        { to: appUrl(app.id, "/board"), label: "Public board", icon: "globe" },
        { to: appUrl(app.id, "/message"), label: "Your message", icon: "chat" },
        { to: appUrl(app.id, "/integrations"), label: "Integrations", icon: "plug" },
        { to: appUrl(app.id, "/settings"), label: "Settings", icon: "cog" },
      ]
    : [];
  const wsNav = [
    { to: "/team", label: "Team", icon: "users" },
    { to: "/billing", label: "Billing", icon: "card" },
  ];
  const active = (to: string, exact?: boolean) => (exact ? path === to || path.startsWith(to + "/r/") : path === to || path.startsWith(to + "/"));

  const appSwitcher = (
    <Menu
      label="Switch app"
      trigger={() => (
        <span className="switcher">
          <span className="app-dot">{(app?.name ?? "?").slice(0, 1).toUpperCase()}</span>
          <span className="switcher-text">
            <b>{app?.name ?? "No app yet"}</b>
            {ws!.workspace.name !== app?.name && <small>{ws!.workspace.name}</small>}
          </span>
          <Icon name="down" size={15} />
        </span>
      )}
    >
      {(close) => (
        <>
          <div className="menu-note">Apps in {ws!.workspace.name}</div>
          {ws!.apps.map((a) => (
            <MenuItem key={a.id} active={a.id === app?.id} onClick={() => { close(); navigate(appUrl(a.id, "/today")); }}>
              {a.name}
            </MenuItem>
          ))}
          <div className="menu-sep" />
          <MenuItem icon="plus" onClick={() => { close(); navigate("/new"); }}>New app</MenuItem>
        </>
      )}
    </Menu>
  );

  const account = (
    <Menu
      label="Account"
      align="left"
      trigger={() => (
        <span className="account">
          <span className="avatar">{initials(me.account.name ?? me.account.email)}</span>
          <span className="switcher-text">
            <b>{me.account.name ?? me.account.email}</b>
            {me.account.name && <small>{me.account.email}</small>}
          </span>
          <Icon name="more" size={16} />
        </span>
      )}
    >
      {(close) => (
        <>
          <div className="menu-note">Appearance</div>
          {(["system", "light", "dark"] as Theme[]).map((t) => (
            <MenuItem key={t} icon={t === "dark" ? "moon" : "sun"} active={theme === t} onClick={() => setTheme(t)}>
              {t === "system" ? "Match my system" : t === "light" ? "Light" : "Dark"}
            </MenuItem>
          ))}
          <div className="menu-sep" />
          <MenuItem icon="logout" onClick={() => { close(); signOut(); }}>Sign out</MenuItem>
        </>
      )}
    </Menu>
  );

  return (
    <div className="shell">
      <aside className="side">
        <Link to="/" className="brand"><Mark className="brand-mark" /> YouAsked</Link>
        {appSwitcher}
        <nav aria-label="App">
          {nav.map((n) => (
            <Link key={n.to} to={n.to} className="nav-item" aria-current={active(n.to, n.exact) ? "page" : undefined}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {n.badge && <em className="count" title={`${n.badge.n} ${n.badge.hint}`}>{n.badge.n}</em>}
            </Link>
          ))}
        </nav>
        {more.length > 0 && <div className="side-label">This app</div>}
        <nav aria-label="More for this app">
          {more.map((n) => (
            <Link key={n.to} to={n.to} className="nav-item" aria-current={active(n.to) ? "page" : undefined}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {n.badge && <em className="count quiet" title={`${n.badge.n} ${n.badge.hint}`}>{n.badge.n}</em>}
            </Link>
          ))}
        </nav>
        <div className="side-label">Workspace</div>
        <nav aria-label="Workspace">
          {wsNav.map((n) => (
            <Link key={n.to} to={n.to} className="nav-item" aria-current={active(n.to) ? "page" : undefined}>
              <Icon name={n.icon} />
              <span>{n.label}</span>
            </Link>
          ))}
        </nav>
        <div className="side-foot">{account}</div>
      </aside>

      <div className="main-col">
        <header className="topbar">
          <Link to="/" className="brand"><Mark className="brand-mark" /></Link>
          {appSwitcher}
        </header>
        {mockEnabled() ? (
          <div className="banner demo-banner" role="note">
            <span><b>Demo.</b> A sample app with made-up requests. Click around: nothing is saved.</span>
            <a href="/login" className="banner-link" onClick={(e) => { e.preventDefault(); leaveDemo(); }}>Start free <Icon name="right" size={14} /></a>
          </div>
        ) : app && !live && (
          <div className="banner" role="note">
            <span><b>Test mode.</b> The free plan covers one live app. This one works on localhost until you pick a plan.</span>
            <Link to="/billing" className="banner-link">See plans <Icon name="right" size={14} /></Link>
          </div>
        )}
        <main className="main">
          {children}
          {path === appUrl(appId ?? "", "/today") && <HeardFrom />}
        </main>
      </div>

      <nav className="tabbar" aria-label="Main">
        {tabs.map((n) => (
          <Link key={n.to} to={n.to} className="tab" aria-current={active(n.to, n.exact) ? "page" : undefined}>
            <span className="tab-icon">
              <Icon name={n.icon} size={21} />
              {n.badge && <em className="dot" />}
            </span>
            {n.label}
          </Link>
        ))}
        <button className="tab" onClick={() => setSheet(true)}>
          <span className="tab-icon"><Icon name="menu" size={21} /></span>
          More
        </button>
      </nav>

      {sheet && (
        <div className="scrim sheet-scrim" onMouseDown={(e) => e.target === e.currentTarget && setSheet(false)}>
          <div className="sheet" role="dialog" aria-label="More">
            <div className="sheet-grab" />
            <div className="sheet-group">
              <div className="side-label">Apps</div>
              {ws!.apps.map((a) => (
                <Link key={a.id} to={appUrl(a.id)} className="nav-item" aria-current={a.id === app?.id ? "page" : undefined}>
                  <span className="app-dot sm">{a.name.slice(0, 1).toUpperCase()}</span>
                  <span>{a.name}</span>
                </Link>
              ))}
              <Link to="/new" className="nav-item"><Icon name="plus" /><span>New app</span></Link>
            </div>
            {app && (
              <div className="sheet-group">
                <div className="side-label">{app.name}</div>
                {more.map((n) => (
                  <Link key={n.to} to={n.to} className="nav-item" aria-current={active(n.to) ? "page" : undefined}>
                    <Icon name={n.icon} /><span>{n.label}</span>
                  </Link>
                ))}
              </div>
            )}
            <div className="sheet-group">
              <div className="side-label">Workspace</div>
              {wsNav.map((n) => (
                <Link key={n.to} to={n.to} className="nav-item" aria-current={active(n.to) ? "page" : undefined}>
                  <Icon name={n.icon} /><span>{n.label}</span>
                </Link>
              ))}
            </div>
            <div className="sheet-group row">
              <div className="seg" role="group" aria-label="Appearance">
                {(["system", "light", "dark"] as Theme[]).map((t) => (
                  <button key={t} data-on={theme === t || undefined} onClick={() => setTheme(t)}>
                    {t === "system" ? "Auto" : t === "light" ? "Light" : "Dark"}
                  </button>
                ))}
              </div>
              <button className="btn btn-quiet btn-sm" onClick={signOut}><Icon name="logout" size={15} /> Sign out</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/** Two letters from a name, one from an email address: the second would come from the company's domain. */
const initials = (s: string) => (s.includes("@") ? s.slice(0, 1) : s.split(/[\s.]+/).filter(Boolean).slice(0, 2).map((p) => p[0]).join("")).toUpperCase();

const SOURCES = ["My coding agent suggested it", "Google or another search", "ChatGPT, Claude or another AI chat", "X / Twitter", "Reddit", "Hacker News", "Saw it in someone's app", "A friend or colleague", "GitHub or npm"];

/** One question for new accounts, so we know which channels bring people. One line at the foot of Today; answering or skipping hides it for good. */
function HeardFrom() {
  const { me } = useSession();
  const [done, setDone] = useState(false);
  const [other, setOther] = useState<string | null>(null);
  const a = me.account;
  const fresh = a.createdAt !== undefined && Date.now() - a.createdAt < 14 * 86400_000;
  if (done || !fresh || a.heardFrom) return null;
  const send = (heardFrom: string) => {
    setDone(true);
    api("/v1/dash/me", { method: "PATCH", body: { heardFrom } }).catch(() => {});
  };
  return (
    <div className="hear">
      <details>
        <summary>How did you hear about YouAsked? <Icon name="down" size={15} /></summary>
        <div className="hear-opts">
          {SOURCES.map((s) => (
            <button key={s} type="button" className="hear-opt" onClick={() => send(s)}>{s}</button>
          ))}
          {other === null ? (
            <button type="button" className="hear-opt" onClick={() => setOther("")}>Somewhere else</button>
          ) : (
            <form className="hear-other" onSubmit={(e) => { e.preventDefault(); if (other.trim()) send(`Other: ${other.trim()}`); }}>
              <input className="input" autoFocus maxLength={100} placeholder="Where?" value={other} onChange={(e) => setOther(e.target.value)} aria-label="Where did you hear about YouAsked?" />
              <button type="submit" className="hear-opt">Send</button>
            </form>
          )}
        </div>
      </details>
      <button type="button" className="hear-skip" aria-label="Don't ask again" onClick={() => send("skip")}>
        <Icon name="x" size={14} />
      </button>
    </div>
  );
}

/** Out of the demo and on to sign-in, remembering that the demo is where this person came from. */
function leaveDemo() {
  try {
    sessionStorage.removeItem("ya_mock");
    if (!/(?:^|;\s*)ya_ref=/.test(document.cookie)) document.cookie = "ya_ref=demo; Domain=youasked.dev; Path=/; Max-Age=7776000; Secure; SameSite=Lax";
  } catch {
    /* storage or cookies blocked */
  }
  location.href = "/login";
}
