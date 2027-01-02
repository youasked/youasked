export type Status = "open" | "planned" | "in_progress" | "shipped" | "declined" | "closed" | "pending";

export type FeatureRequest = {
  id: string;
  /** Shown as YA-12; commits and PRs that say "closes YA-12" ship it. */
  number: number;
  title: string;
  body: string;
  status: Status;
  votes: number;
  comments: number;
  shipNote: string | null;
  shippedAt: number | null;
  /** Where it was asked from: the page path and/or a topic like "charts". */
  /** The topic the app gave it. The page it was written on is for the app's team, so the server never sends it here. */
  context: { topic?: string } | null;
  /** Set when the team found this ask elsewhere ("reddit" or "appstore") and added it. */
  source?: string;
  sourceUrl?: string | null;
  /** First name of the person who asked, when they opted in to being thanked and it has shipped. */
  creditName: string | null;
  createdAt: number;
  voted: boolean;
  mine: boolean;
  /** A private conversation: only the person who wrote it and the team ever see it. */
  private?: boolean;
  /** In your own list: the latest message, and whether the team's reply is still unread. */
  last?: { body: string; team: boolean; at: number };
  unread?: boolean;
};

export type Attachment = { id: string; url: string };

/** What shipped since this person was last shown the list. */
export type WhatsNew = {
  /** Items shown, newest first with the ones they asked for or voted on at the top. */
  items: { id: string; title: string; shipNote: string | null; shippedAt: number; mine: boolean }[];
  /** How many shipped in all; more than items.length when the list was cut short. */
  total: number;
};

export type RequestComment = {
  id: string;
  body: string;
  team: boolean;
  author: string | null;
  mine: boolean;
  createdAt: number;
  /** Images sent with this message (by the team or the person). Tap to open the full size. */
  attachments?: Attachment[];
};

export type Notice = {
  id: string;
  /** "shipped", or "reply" when the team answered */
  kind: string;
  requestId: string;
  title: string;
  shipNote: string | null;
  reply: string | null;
  /** Images the team sent with the reply. */
  replyAttachments?: Attachment[];
  /** They reported a problem, so ask whether the fix worked. */
  ask?: boolean;
};

export type Config = {
  app: { name: string };
  watermark: boolean;
  identified: boolean;
  /** Identified with a name, so "Credit me when it ships" makes sense. */
  canCredit: boolean;
  unseen: Notice[];
  whatsNew: WhatsNew | null;
  mode?: "test" | "live";
  /** The occasional in-app prompt, as set in the dashboard. null when it's off. */
  nudge?: import("./nudge").NudgeSettings | null;
  /** Who the widget's messages come from (photo, name, welcome note), as set in the dashboard. */
  persona?: import("./message").Persona | null;
  /**
   * Private mode: no public board. Each person sees only their own conversations with the team,
   * like a support chat. Set in the dashboard.
   */
  private?: boolean;
};

export type NewRequest = {
  title: string;
  body: string;
  /** Ids from `upload()`. */
  attachments?: string[];
  context?: { path?: string; topic?: string };
  credit?: boolean;
  /** A private conversation with the team, even when the app's board is public. */
  private?: boolean;
};

export type RequestDetail = {
  request?: FeatureRequest;
  comments?: RequestComment[];
  attachments?: Attachment[];
  /** Whether this person asked to try it before it ships. */
  earlyAccess?: boolean;
  /** The person wrote it and nobody else has joined in yet, so they can take it back. */
  canDelete?: boolean;
  redirect?: string;
};

export type YouAskedUser = { id: string | number; email?: string | null; name?: string | null };

export class YouAskedError extends Error {
  constructor(
    public code: string,
    /** A ready-to-show sentence from the server, when it sent one (spam and rate-limit answers do). */
    public detail?: string,
  ) {
    super(code);
  }
}

const ANON_KEY = "youasked:anon";
let memoryAnon: string | null = null;

function randomId(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2);
}

function anonId(): string {
  try {
    let id = localStorage.getItem(ANON_KEY);
    if (!id) {
      id = randomId();
      localStorage.setItem(ANON_KEY, id);
    }
    return id;
  } catch {
    return (memoryAnon ??= randomId());
  }
}

function base64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export type ClientOptions = { appKey: string; apiUrl: string; user?: YouAskedUser | null; signature?: string | null; appVersion?: string | null };

/** Bump with package.json. */
export const SDK_VERSION = "0.14.3";

export function createClient({ appKey, apiUrl, user, signature, appVersion }: ClientOptions) {
  // For the app's team only: the SDK and the site's own version. The browser and OS come from the User-Agent.
  const client = `platform=web&sdk=${encodeURIComponent(`react/${SDK_VERSION}`)}${appVersion ? `&app=${encodeURIComponent(String(appVersion).slice(0, 60))}` : ""}`;
  const base = apiUrl.replace(/\/$/, "") + "/v1";

  function headers(json: boolean): Record<string, string> {
    const h: Record<string, string> = { "x-youasked-key": appKey, "x-youasked-anon": anonId(), "x-youasked-client": client };
    if (user && user.id !== undefined && user.id !== null && user.id !== "") {
      h["x-youasked-user"] = base64Url(
        JSON.stringify({ id: String(user.id), email: user.email ?? undefined, name: user.name ?? undefined }),
      );
      if (signature) h["x-youasked-sig"] = signature;
    }
    if (json) h["content-type"] = "application/json";
    return h;
  }

  async function call<T>(path: string, body?: unknown, raw?: Blob, method?: "DELETE"): Promise<T> {
    const res = await fetch(base + path, {
      method: method ?? (body === undefined && !raw ? "GET" : "POST"),
      headers: raw ? { ...headers(false), "content-type": raw.type } : headers(body !== undefined),
      body: raw ?? (body === undefined ? undefined : JSON.stringify(body)),
      // Some sites tell browsers to send the whole page address along. We only want the site's name.
      referrerPolicy: "strict-origin",
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new YouAskedError((data as { error?: string }).error ?? `http_${res.status}`, (data as { message?: string }).message);
    return data as T;
  }

  return {
    config: () => call<Config>("/config"),
    list: (sort: "top" | "new", status: "active" | "shipped" | "all") =>
      call<{ requests: FeatureRequest[] }>(`/requests?sort=${sort}&status=${status}`).then((d) => d.requests),
    /** What someone is typing goes in the body, never in the address: addresses end up in logs. */
    similar: (q: string) => call<{ requests: FeatureRequest[] }>("/requests/similar", { q }).then((d) => d.requests),
    get: (id: string) => call<RequestDetail>(`/requests/${encodeURIComponent(id)}`),
    create: (input: NewRequest) =>
      call<{ request: FeatureRequest; attachments?: Attachment[] }>("/requests", input).then((d) => ({
        ...d.request,
        attachments: d.attachments ?? [],
      })),
    upload: (image: Blob) => call<Attachment>("/uploads", undefined, image),
    remove: (id: string) => call<{ ok: true }>(`/requests/${encodeURIComponent(id)}`, undefined, undefined, "DELETE"),
    earlyAccess: (id: string) => call<{ earlyAccess: boolean }>(`/requests/${encodeURIComponent(id)}/early-access`, {}),
    whatsNewSeen: () => call<{ ok: true }>("/whats-new/seen", {}),
    vote: (id: string) => call<{ voted: boolean; votes: number }>(`/requests/${encodeURIComponent(id)}/vote`, {}),
    comment: (id: string, body: string, attachments: string[] = []) =>
      call<{ comment: RequestComment }>(`/requests/${encodeURIComponent(id)}/comments`, { body, ...(attachments.length ? { attachments } : {}) }).then((d) => d.comment),
    mine: () => call<{ requests: FeatureRequest[] }>("/me/requests").then((d) => d.requests),
    outcome: (id: string, working: boolean, note?: string) => call<{ ok: true }>(`/requests/${encodeURIComponent(id)}/outcome`, { working, ...(note ? { note } : {}) }),
    seen: (ids: string[]) => call<{ ok: true }>("/notifications/seen", { ids }),
  };
}

export type Client = ReturnType<typeof createClient>;

/** Where the "Feedback by YouAsked" line goes, tagged so YouAsked knows which app sent the visitor. */
export const badgeUrl = (appName: string | undefined) =>
  `https://youasked.dev/?ref=badge-${(appName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "app"}`;
