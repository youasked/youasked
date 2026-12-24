import { useState, type FormEvent } from "react";
import { PLANS } from "../../../api/src/plans";
import { API_URL, api, signInUrl, type Plan } from "../api";
import { mockEnabled } from "../mock";
import { Brand, Button, ErrorState, GitHubMark, GoogleG, Icon, Spinner, useFail, useLoad } from "../ui";

type Providers = { google: boolean; github: boolean; email: boolean; password?: boolean };

const LOGIN_ERRORS: Record<string, string> = {
  link_expired: "That sign-in link has expired. Request a new one below.",
  link_invalid: "That sign-in link isn't valid, or it was already used. Request a new one below.",
  bad_state: "Sign-in took too long, or came back in a different browser. Please try again. If your AI assistant sent you here, start from there.",
  denied: "Sign-in was canceled. You can try again whenever you like.",
  provider_unavailable: "That sign-in option isn't available right now. Try another way.",
  provider_error: "The provider had a problem signing you in. Try again, or use another way.",
  email_unverified: "That account's email isn't verified with the provider. Verify it there, or use an email link instead.",
  wrong_password: "That email and password don't match. Check both and try again.",
  too_many_tries: "Too many tries. Wait an hour, then try again.",
};

export function SignIn({ next, onSignedIn, error }: { next: string; onSignedIn: () => void; error?: string | null }) {
  const providers = useLoad(() => api<Providers>(`/v1/auth/providers?for=${/^\/(start|claim|billing|invite|cli)\b/.exec(next)?.[1] ?? "back"}`), []);
  // Straight from `npx youasked init`: say which app this is about.
  const token = /^\/claim\?(?:.*&)?token=([\w-]+)/.exec(next)?.[1];
  const claim = useLoad(() => (token ? api<{ app: { name: string } }>(`/v1/auth/claim?token=${token}`).catch(() => null) : Promise.resolve(null)), [token]);
  const claiming = claim.data?.app.name;
  // "Start with Solo" on the website lands here first for somebody new.
  const plan = /^\/billing\?(?:.*&)?plan=(solo|pro|studio)\b/.exec(next)?.[1] as Plan | undefined;
  // "Get started" on the website: somebody new, so it talks about making an account.
  const starting = next === "/start";
  // An assistant sent them here to connect. A new account would have none of their apps in it, so say which one to use.
  const connecting = next.startsWith("/connect?");
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  // Password sign-in exists for one app store review account; everyone else uses Google, GitHub or a link.
  const [withPassword, setWithPassword] = useState(error === "wrong_password" || error === "too_many_tries");
  const fail = useFail();
  const mock = mockEnabled();

  const oauth = async (p: "google" | "github") => {
    if (mock) {
      await api("/v1/auth/mock-login");
      onSignedIn();
    } else location.href = signInUrl(p, next);
  };
  const sendLink = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await api("/v1/auth/email", { method: "POST", body: { email: email.trim(), next } });
      setSent(true);
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const p = providers.data;
  return (
    <div className="signin">
      <div className="signin-card">
        <Brand />
        {sent ? (
          <div className="sent" role="status">
            <h1>Check your email</h1>
            <p>
              We sent a sign-in link to <b>{email}</b>. It works for 15 minutes. If it doesn't show up, look in spam, or{" "}
              <button className="linklike" onClick={() => setSent(false)}>try a different address</button>.
            </p>
            {mock && <Button onClick={() => oauth("google")}>Mock: open the link</Button>}
          </div>
        ) : (
          <>
            <h1>{claiming ? `Turn on YouAsked in ${claiming}` : starting ? "Create your free account" : plan ? "Create an account or sign in" : connecting ? "Sign in to connect your assistant" : "Sign in to YouAsked"}</h1>
            <p className="sub">{claiming ? "It's in your project, ready for your users to ask for features and vote. Sign in, and what they ask for comes to you. Free for one app, no card." : starting ? "One live app with unlimited users. No card." : plan ? `Then check the ${PLANS[plan].name} plan and pay. You can also start free and upgrade later.` : connecting ? "Use the account your apps are in. Next you'll see what it can and can't do." : "Feature requests that tell people when you ship."}</p>
            {error && <p className="inline-error" role="alert"><Icon name="warn" size={16} /> {LOGIN_ERRORS[error] ?? "Sign-in didn't work. Try again."}</p>}
            {providers.loading && !p && <Spinner />}
            {providers.error != null && <ErrorState error={providers.error} retry={providers.retry} />}
            {p && (
              <div className="signin-actions">
                {p.google && (
                  <Button className="btn-wide" onClick={() => oauth("google")}>
                    <GoogleG /> Continue with Google
                  </Button>
                )}
                {p.github && (
                  <Button className="btn-wide" onClick={() => oauth("github")}>
                    <GitHubMark /> Continue with GitHub
                  </Button>
                )}
                {p.email && (p.google || p.github) && <div className="or"><span>or</span></div>}
                {p.email && (
                  <form onSubmit={sendLink}>
                    <label htmlFor="email" className="sr-only">Email address</label>
                    <input id="email" className="input" type="email" required placeholder="you@company.com" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                    <Button kind="primary" type="submit" busy={busy} className="btn-wide">
                      <Icon name="mail" size={16} /> Email me a sign-in link
                    </Button>
                  </form>
                )}
                {p.password &&
                  (withPassword ? (
                    <form method="post" action={`${API_URL}/v1/auth/password`} className="signin-password">
                      <input type="hidden" name="next" value={next} />
                      <label htmlFor="pw-email" className="sr-only">Email address</label>
                      <input id="pw-email" name="email" className="input" type="email" required placeholder="Email" autoComplete="username" />
                      <label htmlFor="pw-password" className="sr-only">Password</label>
                      <input id="pw-password" name="password" className="input" type="password" required placeholder="Password" autoComplete="current-password" />
                      <Button type="submit" className="btn-wide">Sign in</Button>
                    </form>
                  ) : (
                    <button type="button" className="linklike signin-pw-link" onClick={() => setWithPassword(true)}>
                      Sign in with a password
                    </button>
                  ))}
                {!p.google && !p.github && !p.email && !p.password && (
                  <p className="hint">Sign-in isn't set up on this server yet. If you run it yourself, add a Google, GitHub or email provider.</p>
                )}
              </div>
            )}
          </>
        )}
        <p className="legal">{claiming ? "New here? Signing in creates your account." : starting ? "Already have an account? The same buttons sign you in." : "New here? Signing in creates your account. One live app is free; paid plans come with a 14-day money-back guarantee."}</p>
      </div>
    </div>
  );
}
