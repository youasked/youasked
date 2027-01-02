import type { Notice, WhatsNew } from "./client";

// Which card shows first, and what an answer to "Is it working now?" clears away. Kept apart from the screens so it can
// be tested without a phone.

/** An "it's live" notice for something already in the what's-new list waits for that list. A question never waits. */
export function coveredBy(news: WhatsNew | null, n: Notice): boolean {
  return n.kind === "shipped" && !n.ask && Boolean(news?.items.some((i) => i.id === n.requestId));
}

/** A question goes first, then "it's live", then replies. */
export function firstNotice(unseen: Notice[], news: WhatsNew | null): Notice | undefined {
  const standing = unseen.filter((n) => !coveredBy(news, n));
  return standing.find((n) => n.ask) ?? standing.find((n) => n.kind === "shipped") ?? standing.find((n) => n.kind === "reply");
}

/** What's new, without the things this person is being asked about: one fix is never told twice. */
export function withoutAsked(news: WhatsNew | null, unseen: Notice[]): WhatsNew | null {
  if (!news) return null;
  const asked = new Set(unseen.filter((n) => n.ask).map((n) => n.requestId));
  const items = news.items.filter((i) => !asked.has(i.id));
  return items.length ? { items, total: news.total - (news.items.length - items.length) } : null;
}

/** Everything still waiting about the same request. Once they've answered, none of it is news. */
export function aboutSame(unseen: Notice[], n: Notice): string[] {
  return unseen.filter((o) => o.id === n.id || o.requestId === n.requestId).map((o) => o.id);
}
