// A small client for the YouAsked admin API. Everything is authorised with the app's secret key.
export const DEFAULT_API = "https://api.youasked.dev";

export type Status = "open" | "planned" | "in_progress" | "shipped" | "declined" | "closed" | "merged";

export type RequestSummary = {
  id: string;
  ref?: string;
  number: number;
  title: string;
  body?: string;
  status: Status;
  votes: number;
  comments: number;
  /** Times the ask was also found elsewhere (Reddit, App Store reviews). */
  elsewhere?: number;
  shipNote: string | null;
  createdAt: number;
  updatedAt?: number;
  author?: { email: string | null; name: string | null; anonymous: boolean };
  /** They said the last fix didn't help: what was tried, and their words. */
  stuck?: boolean;
  tried?: string | null;
  said?: string | null;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
  ) {
    super(
      code === "not_found"
        ? "No request with that number."
        : status === 401
          ? "The API rejected YOUASKED_SECRET_KEY. Check it's the secret key (ya_sec_…) for the right app."
          : `YouAsked API error: ${code} (${status})`,
    );
  }
}

export function createApi(secretKey: string, baseUrl = DEFAULT_API) {
  const base = baseUrl.replace(/\/$/, "");
  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${base}/v1/admin${path}`, {
      method,
      headers: { authorization: `Bearer ${secretKey}`, ...(body === undefined ? {} : { "content-type": "application/json" }) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const json = (await res.json().catch(() => ({}))) as T & { error?: string };
    if (!res.ok) throw new ApiError(res.status, json.error ?? "unknown");
    return json;
  }
  return {
    app: () => call<{ id: string; name: string }>("GET", "/app"),
    list: (status: string) => call<{ requests: RequestSummary[] }>("GET", `/requests?status=${encodeURIComponent(status)}`),
    lookup: (ref: string) =>
      call<{
        request: RequestSummary & { body: string; mergedInto: string | null; shippedAt: number | null; attachments?: string[] };
        comments: { id: string; body: string; team: boolean; author: string | null; createdAt: number; attachments?: string[] }[];
        voters: number;
        author?: { name: string | null; email: string | null; anonymous: boolean; appUserId: string | null } | null;
        using?: string | null;
        draft?: { agent: string; cause: string | null; files: string[]; reply: string | null } | null;
      }>("GET", `/lookup?ref=${encodeURIComponent(ref)}`),
    search: (q: string) => call<{ requests: (RequestSummary & { score: number })[] }>("GET", `/search?q=${encodeURIComponent(q)}`),
    digest: (days: number) =>
      call<{ days: number; top: RequestSummary[]; new: RequestSummary[]; shipped: RequestSummary[]; votes: number; comments: number }>(
        "GET",
        `/digest?days=${days}`,
      ),
    reply: (id: string, body: string, attachments: string[] = []) =>
      call<{ id: string; notified: number }>("POST", `/requests/${id}/comments`, { body, ...(attachments.length ? { attachments } : {}) }),
    brief: () => call<{ text: string; waiting: number; stuck: number; live: number; first: string | null }>("GET", "/brief"),
    draft: (id: string, d: { reply: string; cause: string; kind: string }) => call<{ ok: true }>("POST", "/agent/draft", { request: id, ...d }),
    /** Stores an image (png, jpeg or webp, up to 2 MB) on the app, for the next reply. Returns its upload id. */
    upload: async (bytes: Uint8Array, type: string) => {
      const res = await fetch(`${base}/v1/admin/uploads`, { method: "POST", headers: { authorization: `Bearer ${secretKey}`, "content-type": type }, body: new Blob([bytes as BlobPart]) });
      const json = (await res.json().catch(() => ({}))) as { id?: string; error?: string };
      if (!res.ok || !json.id) throw new ApiError(res.status, json.error ?? "unknown");
      return json.id;
    },
    setStatus: (id: string, status: string, shipNote?: string, bug?: boolean) =>
      call<{ request: RequestSummary; notified: boolean; told: number }>("PATCH", `/requests/${id}`, {
        status,
        ...(shipNote === undefined ? {} : { shipNote }),
        ...(bug === undefined ? {} : { bug }),
      }),
    build: (id: string) => call<{ prompt: string; issueUrl?: string; refined?: boolean }>("POST", `/requests/${id}/build`),
    merge: (id: string, into: string) => call<{ ok: true }>("POST", `/requests/${id}/merge`, { into }),
  };
}

export type Api = ReturnType<typeof createApi>;
