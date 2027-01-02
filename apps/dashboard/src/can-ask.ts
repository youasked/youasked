import type { Req } from "./api";

/** The first version of each phone package that asks "Is it working now?". The web always does. */
const ASKS: Record<string, number[]> = { "react-native": [0, 4, 5], android: [0, 4, 3], swift: [0, 4, 3] };

type From = Pick<Req, "context">;
const sdk = (r: From) => r.context?.client?.sdk?.split("/")[0] ?? "";

/** True when they wrote from an app that can't ask. */
export function appCantAsk(r: From) {
  const from = r.context?.client;
  const since = ASKS[sdk(r)];
  if (since) return !atLeast(from?.sdk, since);
  return Boolean(from?.platform && from.platform !== "web");
}

/** On a phone the fix only reaches them with the app's next update. */
export const isPhoneApp = (r: From) => Boolean(ASKS[sdk(r)]);

/** Whether "react-native/0.4.10" is at least 0.4.5. */
export function atLeast(sdk: string | undefined, min: number[]) {
  const have = sdk?.split("/")[1]?.split(/[.-]/).map(Number) ?? [];
  for (let i = 0; i < min.length; i++) if ((have[i] || 0) !== min[i]) return (have[i] || 0) > min[i];
  return true;
}
