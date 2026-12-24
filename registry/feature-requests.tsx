"use client";

import type { ComponentProps } from "react";
import { YouAsked } from "@youasked/react";

/**
 * Feature requests inside your app. Wrap your app in this once.
 *
 * - Colours, corners, font and dark mode come from your shadcn/ui theme.
 * - A round button appears in the corner. Pass trigger="none" to place your own instead:
 *   <RequestButton variant="row" />, <AskBar /> or <FeatureCard /> from "@youasked/react".
 * - Keys, without an account: npx youasked init --keys-only
 * - Pass `demo` in place of `appKey` to see it with sample requests first.
 */
export function FeatureRequests(props: ComponentProps<typeof YouAsked>) {
  return <YouAsked {...props} />;
}
