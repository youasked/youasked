// A day with no messages: say whether anybody came, so quiet doesn't look like broken.
import type { Opened } from "./api";

/** Midnight at the start of yesterday, by the clock of the computer or phone they're looking at. */
export function startOfYesterday(now = new Date()): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1).getTime();
}

/** "14 people opened TipSplit since yesterday". Null when nobody outside the maker's own computer ever has. */
export function whoCame(app: string, o: Opened, now = new Date()): string | null {
  if (o.liveSince === null) return null;
  const today = o.liveSince >= new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const when = today ? "today" : "since yesterday";
  if (!o.people) return `Nobody has opened ${app} ${when}`;
  return `${o.people.toLocaleString("en")} ${o.people === 1 ? "person" : "people"} opened ${app} ${when}`;
}

/** "The last visit was on December 30. ", so a quiet day doesn't look like nobody ever came. Empty when nobody has. */
export const lastVisit = (o: Opened, locale?: string) => (o.last ? `The last visit was on ${new Date(o.last).toLocaleDateString(locale, { month: "long", day: "numeric" })}. ` : "");
