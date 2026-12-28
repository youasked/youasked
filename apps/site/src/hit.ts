/** What was copied, in one word: the prompt for a coding agent, our command, a line that connects an assistant, a whole docs page, or other code. */
export function kindOfCopy(text: string): "prompt" | "init" | "connect" | "page" | "code" {
  if (text.length > 1500) return "page";
  if (/\byouasked\.dev\/(install|docs)\b/.test(text) && /^\s*(add|read)\b/i.test(text)) return "prompt";
  if (/^\s*\$?\s*npx (-y )?youasked\b/.test(text)) return "init";
  return /\bmcp\b/.test(text) && text.length < 400 ? "connect" : "code";
}

/** Adds one to a daily total when somebody copies something. That one word is sent, and nothing about who. */
export function noteCopied(text: string) {
  try {
    navigator.sendBeacon?.("/hit", kindOfCopy(text));
  } catch {
    // never worth an error
  }
}
