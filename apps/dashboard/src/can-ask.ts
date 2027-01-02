import type { Req } from "./api";

/** The web widget asks "Is it working now?", and React Native from 0.4.5. True when they wrote from an app that can't. */
export function appCantAsk(r: Pick<Req, "context">) {
  const from = r.context?.client;
  if (isReactNative(r)) return !atLeast(from?.sdk, [0, 4, 5]);
  return Boolean(from?.platform && from.platform !== "web");
}

/** On a phone the fix only reaches them with the app's next update. */
export const isReactNative = (r: Pick<Req, "context">) => Boolean(r.context?.client?.sdk?.startsWith("react-native"));

/** Whether "react-native/0.4.10" is at least 0.4.5. */
export function atLeast(sdk: string | undefined, min: number[]) {
  const have = sdk?.split("/")[1]?.split(/[.-]/).map(Number) ?? [];
  for (let i = 0; i < min.length; i++) if ((have[i] || 0) !== min[i]) return (have[i] || 0) > min[i];
  return true;
}
