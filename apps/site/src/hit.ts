/** Adds one to a daily total when somebody copies the install prompt or a command. One word is sent, and nothing about who. */
export function noteCopied(text: string) {
  const what = /youasked\.dev\/(install|docs)[^\s]*\.md/.test(text) && text.length < 1500 ? "prompt" : /^\s*\$?\s*npx (-y )?youasked\b/.test(text) ? "init" : /\bmcp\b/.test(text) && text.length < 400 ? "connect" : text.length > 1500 ? "page" : "code";
  try {
    navigator.sendBeacon?.("/hit", what);
  } catch {
    // never worth an error
  }
}
