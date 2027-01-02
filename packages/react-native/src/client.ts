import { clientInfoHeader } from "./platform";
// Copied from packages/react/src/client.ts (types and endpoints are identical). The differences:
// the anonymous id is async (AsyncStorage), headers say the caller is a native app, and a 402
// `test_mode` answer becomes its own error code. To be unified with the web package later.

export type Status = "open" | "planned" | "in_progress" | "shipped" | "declined" | "closed";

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
  /** First name of the person who asked, when they opted in to being thanked and it has shipped. */
  creditName: string | null;
  createdAt: number;
  voted: boolean;
  mine: boolean;
  /** Only the person who wrote it and the team can read it. */
  private?: boolean;
  /** From mine(): the last message in it, and whether the team's reply is still unread. */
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
  /** Images sent with this message, by the team or the person. */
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
  /** Only the team reads what people write: each person sees their own conversations and nobody else's requests. */
  private?: boolean;
  unseen: Notice[];
  whatsNew: WhatsNew | null;
};

export type NewRequest = {
  title: string;
  body: string;
  /** Ids from `upload()`. */
  attachments?: string[];
  context?: { path?: string; topic?: string };
  credit?: boolean;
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
    /** A ready-to-show sentence from the server, when it sent one (spam, rate limits, delete). */
    public detail?: string,
  ) {
    super(code);
  }
}

function base64Url(text: string): string {
  // Hand-rolled so it works on any Hermes version (no TextEncoder or btoa needed).
  const bytes: number[] = [];
  const utf8 = unescape(encodeURIComponent(text));
  for (let i = 0; i < utf8.length; i++) bytes.push(utf8.charCodeAt(i));
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] ?? 0) << 8) | (bytes[i + 2] ?? 0);
    out += chars[(n >> 18) & 63] + chars[(n >> 12) & 63];
    if (i + 1 < bytes.length) out += chars[(n >> 6) & 63];
    if (i + 2 < bytes.length) out += chars[n & 63];
  }
  return out;
}

declare const __DEV__: boolean | undefined;
/** Expo Go, development builds and debug builds. */
export const inDev = () => typeof __DEV__ !== "undefined" && Boolean(__DEV__);

export type ClientOptions = {
  appKey: string;
  apiUrl: string;
  user?: YouAskedUser | null;
  signature?: string | null;
  /** The anonymous device id. Async because it lives in AsyncStorage when that's installed. */
  getAnon: () => Promise<string>;
};

export function createClient({ appKey, apiUrl, user, signature, getAnon }: ClientOptions) {
  const base = apiUrl.replace(/\/$/, "") + "/v1";

  async function headers(json: boolean): Promise<Record<string, string>> {
    const h: Record<string, string> = {
      "x-youasked-key": appKey,
      "x-youasked-anon": await getAnon(),
      // Native apps send no Origin header, so say who is calling (and whether it's a dev build).
      "x-youasked-platform": "react-native",
    };
    const device = clientInfoHeader();
    if (device) h["x-youasked-client"] = device;
    if (inDev()) h["x-youasked-dev"] = "1";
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
    const h = await headers(body !== undefined && !raw);
    if (raw) h["content-type"] = raw.type || "image/png";
    let res: Response;
    try {
      res = await fetch(base + path, {
        method: method ?? (body === undefined && !raw ? "GET" : "POST"),
        headers: h,
        body: (raw ?? (body === undefined ? undefined : JSON.stringify(body))) as never,
        // In a browser (Expo web), send the site's name along and not the whole page address. Phones send neither.
        referrerPolicy: "strict-origin",
      } as RequestInit);
    } catch {
      throw new YouAskedError("network");
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const code = (data as { error?: string }).error;
      throw new YouAskedError(res.status === 402 && code === "test_mode" ? "test_mode" : (code ?? `http_${res.status}`), (data as { message?: string }).message);
    }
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
    /** After a fix: whether it's working for them now, with what they see if it isn't. */
    outcome: (id: string, working: boolean, note?: string) => call<{ ok: true }>(`/requests/${encodeURIComponent(id)}/outcome`, { working, note }),
    mine: () => call<{ requests: FeatureRequest[] }>("/me/requests").then((d) => d.requests),
    seen: (ids: string[]) => call<{ ok: true }>("/notifications/seen", { ids }),
  };
}

export type Client = ReturnType<typeof createClient>;

/** Where the "Feedback by YouAsked" line goes, tagged so YouAsked knows which app sent the visitor. */
export const badgeUrl = (appName: string | undefined) =>
  `https://youasked.dev/?ref=badge-${(appName ?? "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "app"}`;
