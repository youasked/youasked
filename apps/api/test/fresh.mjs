// A new connection for every call. These scripts run wrangler in between, which blocks the whole process, and on a busy
// machine the server hangs up on an idle connection meanwhile. This way none can go stale, so a dropped one is a real
// failure. No retry: that could hide one.
const plainFetch = globalThis.fetch;
globalThis.fetch = (url, init = {}) => plainFetch(url, { ...init, headers: { ...Object.fromEntries(new Headers(init.headers)), connection: "close" } });
