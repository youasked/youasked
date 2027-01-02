// What's said when a list has nothing in it. "No requests yet" is only for an app nobody has asked anything of.
// Kept apart from the screens so it can be tested without a phone.

/**
 * "Popular right now" on the start screen. With nothing open, what has shipped speaks for itself, so the empty part is
 * left out. `shipped` is null while it loads.
 */
export function popularPart(open: unknown[] | null, shipped: unknown[] | null, shippedFailed: boolean): "loading" | "list" | "left out" | "empty" {
  if (open?.length) return "list";
  if (!open || (!shipped && !shippedFailed)) return "loading";
  return shipped?.length ? "left out" : "empty";
}

/** An empty tab on the full list. `shipped` is whether anything has shipped, or undefined when that couldn't be loaded. */
export function emptyTab(tab: "top" | "new" | "shipped", shipped: boolean | undefined): [title: string, text: string] {
  if (tab === "shipped") return ["Nothing shipped yet", "Requests show up here once they're live."];
  return [
    shipped === false ? "No requests yet" : "No open requests",
    shipped ? "See what's shipped, or ask for something new." : "Tell us what you'd like next. Others can vote on it.",
  ];
}
