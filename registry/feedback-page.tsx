import type { Metadata } from "next";
import { FeatureBoard } from "@youasked/react";

export const metadata: Metadata = { title: "Feature requests" };

/** The whole board on a page of its own. Needs <FeatureRequests> around your app, in app/layout.tsx. */
export default function FeedbackPage() {
  return (
    <main className="mx-auto w-full max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-semibold tracking-tight">Feature requests</h1>
      <p className="mt-1 text-muted-foreground">Vote on what we build next, or ask for something new.</p>
      <FeatureBoard className="mt-6" />
    </main>
  );
}
