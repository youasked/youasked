// The dashboard's API client and the shapes it expects. See docs/build-plan.md ("API contract").
import { mockFetch, mockEnabled } from "./mock";

export const API_URL: string = (import.meta.env.VITE_API_URL as string | undefined) ?? "https://api.youasked.dev";

/** What the person was using when they asked (set by the server from the SDK; team-only). */
export type ClientInfo = { platform?: "ios" | "android" | "web" | "macos" | "windows"; app?: string; build?: string; os?: string; device?: string; browser?: string; sdk?: string };

export type Status = "open" | "planned" | "in_progress" | "shipped" | "declined" | "closed" | "pending" | "merged";

export type Req = {
  id: string;
  number: number;
  title: string;
  body: string;
  status: Status;
  votes: number;
  comments: number;
  shipNote: string | null;
  shippedAt: number | null;
  context: { topic?: string; page?: string; url?: string; via?: "email"; from?: string; subject?: string; meta?: Record<string, string>; path?: string; client?: ClientInfo } | null;
  creditName: string | null;
  createdAt: number;
  updatedAt?: number;
  attachments?: { id: string; url: string }[];
  earlyAccess?: number;
  /** appUserId: the id the app itself passed for this person (signed-in only), for looking them up. */
  author?: { id?: string; email: string | null; name: string | null; anonymous: boolean; appUserId?: string | null };
  shareUrl?: string | null;
  shareImage?: string | null;
  /** Private mode: only the person who wrote it and the team see it. */
  private?: boolean;
  /** The latest message (the request's own text when nobody has replied yet). */
  last?: { body: string; team: boolean; at: number };
  /** The person wrote last and the team hasn't marked it done. */
  needsReply?: boolean;
  closedAt?: number | null;
  /** They said the last fix didn't work for them. */
  stuck?: boolean;
  /** Was it broken, or is it new? What someone said, or else what the agent's first look called it. Null: nobody knows yet. */
  kind?: "broken" | "new" | null;
  /** The request this conversation is filed under, and how many are filed under this one. */
  linkedTo?: string | null;
  linkedCount?: number;
};

/** A private conversation filed with others under one request. */
export type LinkedConversation = Pick<Req, "id" | "number" | "title" | "body" | "status" | "createdAt" | "last" | "needsReply" | "linkedTo"> & {
  author: { id: string; email: string | null; name: string | null; anonymous: boolean; appUserId?: string | null };
};
export type Linked = { root: { id: string; number: number; title: string; status: Status; votes: number }; conversations: LinkedConversation[] } | null;

export type Attachment = { id: string; url: string };
export type Comment = { id: string; body: string; is_team: number; created_at: number; name: string | null; email: string | null; attachments?: Attachment[] };
export type Voter = { email: string | null; name: string | null; is_anon: number };

export type Account = { id: string; email: string; name: string | null; avatarUrl: string | null; createdAt?: number; /** Answer to "How did you hear about YouAsked?"; null until asked, "skip" when dismissed. */ heardFrom?: string | null };
export type WorkspaceSummary = { id: string; name: string; role: Role; plan: Plan | null; live: boolean; /** True when the workspace has an app live without a paid plan (the free plan's app, or always_live). */ appLive?: boolean };
export type Role = "owner" | "admin" | "member";
export type Plan = "solo" | "pro" | "studio";
export type Interval = "month" | "year";

export type Me = { account: Account; workspaces: WorkspaceSummary[] };

export type WorkspaceApp = { id: string; name: string; publicKey: string; secretKeyHint?: string; live: boolean; /** Live on its own, outside any plan (apps we run). */ alwaysLive?: boolean; createdAt: number; privateMode?: boolean };
export type Member = { accountId: string; email: string; name: string | null; role: Role };
export type Invite = { id: string; email: string; role: Role; createdAt?: number };
export type Limits = { plan?: Plan | null; apps: number | null; members: number; listeningApps: number; removeBranding: boolean; linear: boolean; customDomain: boolean };
export type WorkspaceDetail = {
  workspace: {
    id: string;
    name: string;
    plan: Plan | null;
    interval: Interval | null;
    status: string | null;
    live: boolean;
    founding: boolean;
    currentPeriodEnd: number | null;
    /** The subscription's plan when one is live; plan above is the one in force. */
    subscriptionPlan?: Plan | null;
    /** A lifetime licence (Solo or Pro), paid once. */
    lifetimePlan?: "solo" | "pro" | null;
    /** Has a Stripe customer, so the billing portal has invoices to show. */
    hasBilling?: boolean;
  };
  limits: Limits | null;
  usage: { apps: number; members: number };
  members: Member[];
  invites: Invite[];
  apps: WorkspaceApp[];
  foundingLeft: number;
  lifetimeLeft?: number;
};

export type AppInfo = {
  id: string;
  name: string;
  watermark: boolean;
  requireSignature: boolean;
  allowedOrigins: string[] | null;
  moderation?: "off" | "approve";
  /** The occasional in-app prompt; null when it's off. */
  nudge?: { everyDays: number; activeSeconds: number; skipVisits: number; message: string | null; position: "bottom" | "top" } | null;
  slug?: string | null;
  publicBoard?: boolean;
  publicUrl?: string | null;
  description?: string | null;
  publicKey?: string;
  privateMode?: boolean;
  /** Who the widget's messages come from. The photo is uploaded with uploadAvatar. */
  persona?: Persona | null;
  /** Support email forwarded into YouAsked (paid plans). */
  emailInbox?: EmailInbox;
  /** Where the button in reply emails opens the app, or null for no button. */
  appUrl?: string | null;
};

export type EmailInbox = {
  enabled: boolean;
  address: string | null;
  domain: string;
  lastEmailAt: number | null;
  /** The last "confirm this forwarding address" email that reached the address. */
  setup: { from: string; subject: string; code: string | null; link: string | null; at: number } | null;
  /** Replies come from this address once its domain is verified. */
  sender: { address: string; verified: boolean } | null;
  /** BCC on a reply sent from your own mailbox; {n} is the conversation number. */
  logAddress: string | null;
};

export type SenderRecord = { type: "CNAME" | "TXT"; name: string; value: string; ok: boolean };
export type Sender = { address: string; domain: string; verified: boolean; records: SenderRecord[]; error?: string; connect?: { url: string; host: string } | null } | null;
export type FilteredEmail = { id: string; from: string; subject: string | null; body: string; reason: string | null; at: number };

export type Persona = { name: string | null; role: string | null; avatar: string | null; intro: string | null };

export type NewApp = { id: string; name: string; publicKey: string; secretKey: string };

export type TelegramState = {
  connected: boolean;
  mode: "interactive" | "notify";
  chatTitle?: string | null;
  botUsername?: string;
  shared?: boolean;
  link?: string | null;
  groupLink?: string | null;
  directLink?: string | null;
};
export type Integrations = {
  telegram?: TelegramState;
  github?: { payloadUrl: string; secret: string; repo?: string | null; hasToken?: boolean; tokenConnected?: boolean };
  webhook?: { url: string; format: "slack" | "discord" | "json" };
  events?: EventsEndpoint;
};

export type EventType = "reply.created" | "request.shipped";
export type EventsEndpoint = { url: string; events: EventType[]; secret: string };
export type EventDelivery = {
  id: string;
  event_id: string;
  type: EventType | "ping";
  payload: { data?: { user?: { id: string }; request?: { ref: string; title: string } } };
  attempts: number;
  status: "pending" | "delivered" | "failed";
  last_code: number | null;
  last_error: string | null;
  next_at: number | null;
  created_at: number;
  delivered_at: number | null;
};

export type Competitor = { name: string; appStoreId?: string; playId?: string };
export type ListeningConfig = { keywords: string[]; competitors: Competitor[]; subreddits: string[]; countries?: string[]; about?: string; appStoreId?: string };
export type ListeningItem = {
  id: string;
  source: "reddit" | "appstore" | "playstore" | "x" | string;
  url: string;
  text: string;
  feature: string;
  strength?: number;
  createdAt: number;
  matchedRequest?: { id: string; ref?: string; number?: number; title?: string; votes?: number } | null;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    public upgrade = false,
    public serverMessage = "",
    /** The whole answer, for the few errors that carry something to act on. */
    public data: Record<string, unknown> = {},
  ) {
    super(code);
  }
}

/** How far an app has got. seen: the widget has loaded in it. asked: something has arrived. alerts: someone gets told. cli: `npx youasked init` made it. */
export type Setup = { seen: boolean; asked: boolean; alerts: boolean; cli?: boolean };
/** People who opened the live app lately, when it was first opened outside localhost, and whether "Your message" is on. */
export type Opened = { people: number; liveSince: number | null; last: number | null; message: boolean; mail?: boolean };

/** Turns an API error into a sentence that says what went wrong and what to do. */
export function explain(e: unknown): string {
  if (!(e instanceof ApiError)) return "Something went wrong on our side of the screen. Check your connection and try again.";
  const known: Record<string, string> = {
    new_message: "They wrote again, so this reply is out of date. Your agent will look at the new message.",
    already_answered: "This one has already been answered.",
    already_done: "This one has already been dealt with.",
    unauthorized: "You are signed out. Sign in again to continue.",
    not_found: "That no longer exists. It may have been deleted or merged.",
    bad_bot_token: "That doesn't look like a Telegram bot token. Copy it again from @BotFather.",
    bot_token_rejected: "Telegram rejected that token. Check it in @BotFather and paste it again.",
    chat_not_found: "Telegram can't find that chat. Add your bot to the chat first, then try again.",
    https_only: "Webhook addresses must start with https://.",
    bad_url: "That doesn't look like a web address. Paste the full URL, starting with https://.",
    body_required: "Write something first.",
    same_request: "Pick a different request to merge into.",
    plan_required: "Pick a plan to use this.",
    upgrade_required: "Your plan doesn't include this. Upgrade to use it.",
    slug_taken: "That address is taken. Try another one.",
    slug_reserved: "That address is reserved. Try another one.",
    slug_required: "Choose an address for your public board first.",
    test_mode: "This app is in test mode. The free plan covers one live app; pick a plan to put more apps live.",
    bad_image: "Use a PNG, JPEG or WebP image.",
    too_large: "Images can be up to 2 MB each.",
    too_many_images: "A reply can have up to 4 images.",
    bad_slug: "Use 3 to 40 lowercase letters, numbers or dashes.",
    already_lifetime: "Your lifetime licence already covers that plan.",
    lifetime_sold_out: "Lifetime licences have sold out. Monthly and yearly plans are still open.",
    lifetime_upgrade_by_email: "To move your Solo licence up to Pro for the difference, email hello@youasked.dev.",
    lifetime_not_offered: "Lifetime is on Solo and Pro. Studio is monthly or yearly.",
    already_subscribed: "You already have a subscription. Change it in Manage billing.",
  };
  if (e.serverMessage && e.status < 500) return e.serverMessage;
  if (known[e.code]) return known[e.code];
  if (e.status === 401) return known.unauthorized;
  if (e.status === 402) return "Your plan doesn't include this. Upgrade to use it.";
  if (e.status === 403) return "You don't have permission to do that. Ask a workspace admin.";
  if (e.status === 404) return known.not_found;
  if (e.status === 429) return "Too many tries. Wait a minute and try again.";
  if (e.status === 503) return "That feature isn't switched on for this server yet. Try again later.";
  if (e.status >= 500) return "Our server hit a problem. Try again in a moment.";
  return e.code ? `Couldn't do that (${e.code.replaceAll("_", " ")}).` : "Couldn't do that. Try again.";
}

type Opts = { method?: string; body?: unknown; form?: FormData; /** Finishes even if the page is closing. */ keepalive?: boolean };

export async function api<T = unknown>(path: string, opts: Opts = {}): Promise<T> {
  const method = opts.method ?? "GET";
  let res: Response;
  try {
    res = mockEnabled()
      ? await mockFetch(method, path, opts.form ?? opts.body)
      : await fetch(API_URL + path, {
          method,
          keepalive: opts.keepalive,
          credentials: "include",
          headers: opts.body !== undefined ? { "content-type": "application/json" } : undefined,
          body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
        });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string; upgrade?: boolean; message?: string };
    throw new ApiError(res.status, j.error ?? "", Boolean(j.upgrade), j.message ?? "", j);
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

/** Same as api() but for app routes: /v1/dash/apps/:appId/… */
export const appApi = <T = unknown>(appId: string, path: string, opts?: Opts) => api<T>(`/v1/dash/apps/${appId}${path}`, opts);

/** The photo for "Your message": the image itself as the body, saved straight onto the app. */
export async function uploadAvatar(appId: string, image: Blob): Promise<{ url: string }> {
  let res: Response;
  try {
    res = await fetch(`${API_URL}/v1/dash/apps/${appId}/app/avatar`, { method: "POST", credentials: "include", headers: { "content-type": image.type }, body: image });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new ApiError(res.status, j.error ?? "", false, j.message ?? "");
  }
  return (await res.json()) as { url: string };
}

/** An image for a reply: the image itself as the body. Returns its id to pass as `attachments` when replying. */
export async function uploadReplyImage(appId: string, image: Blob): Promise<Attachment> {
  let res: Response;
  try {
    res = mockEnabled()
      ? await mockFetch("POST", `/v1/dash/apps/${appId}/uploads`, image)
      : await fetch(`${API_URL}/v1/dash/apps/${appId}/uploads`, { method: "POST", credentials: "include", headers: { "content-type": image.type }, body: image });
  } catch {
    throw new ApiError(0, "network");
  }
  if (!res.ok) {
    const j = (await res.json().catch(() => ({}))) as { error?: string; message?: string };
    throw new ApiError(res.status, j.error ?? "", false, j.message ?? "");
  }
  return (await res.json()) as Attachment;
}

export async function download(appId: string, format: "csv" | "json") {
  const path = `/v1/dash/apps/${appId}/export?format=${format}`;
  const res = mockEnabled() ? await mockFetch("GET", path) : await fetch(API_URL + path, { credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, "export_failed");
  const blob = await res.blob();
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `youasked-requests.${format}`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

export const signInUrl = (provider: "google" | "github", next: string) => `${API_URL}/v1/auth/${provider}/start?next=${encodeURIComponent(next)}`;

/** Adds one to a daily total when the install prompt or a command is copied. One word is sent, nothing about who or which app. */
export function noteCopied(text: string) {
  const what = /youasked\.dev\/install\.md/.test(text) ? "prompt" : /^npx (-y )?youasked\b/.test(text) ? "init" : /\bmcp\b/.test(text) ? "connect" : null;
  if (what && !mockEnabled()) api("/v1/dash/copied", { method: "POST", body: { what } }).catch(() => {});
}
