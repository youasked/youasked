// The code that puts YouAsked into an app, for assistants that can't run a command there. It's the code from the guides
// with the key filled in: test/new-app.test.ts compares the two, so change them together.

export const BUILT_WITH = ["nextjs", "react", "web", "expo", "react-native", "ios", "android"] as const;
export type BuiltWith = (typeof BUILT_WITH)[number];

const guide = (page: string) => `https://youasked.dev/docs/${page}`;

const CODE: Record<BuiltWith, { name: string; installer: boolean; code: (key: string, app: string) => string }> = {
  nextjs: {
    name: "Next.js",
    installer: true,
    code: (key) => `1. npm i @youasked/react
2. components/feature-requests.tsx:
"use client";
import type { ReactNode } from "react";
import { YouAsked } from "@youasked/react";

export function FeatureRequests({ children }: { children: ReactNode }) {
  return <YouAsked appKey="${key}">{children}</YouAsked>;
}
3. app/layout.tsx, once, inside <body> (in the Pages Router: pages/_app.tsx, around <Component {...pageProps} />):
import { FeatureRequests } from "@/components/feature-requests";
<FeatureRequests>{children}</FeatureRequests>`,
  },
  react: {
    name: "React",
    installer: true,
    code: (key) => `1. npm i @youasked/react
2. src/main.tsx, once, around the app (in Remix or React Router: around <Outlet /> in app/root.tsx):
import { YouAsked } from "@youasked/react";
<YouAsked appKey="${key}">
  <App />
</YouAsked>`,
  },
  web: {
    name: "any website",
    installer: true,
    code: (key) => `One tag before </body>, on every page (in the base layout, or the site builder's custom code):
<script src="https://cdn.jsdelivr.net/npm/@youasked/js"
        data-app-key="${key}" data-label="Ask us" defer></script>
Or in a project with a bundler (Vue, Svelte, Angular, Astro): npm i @youasked/js, then once, in the browser only:
import youasked from "@youasked/js";
youasked.init({ appKey: "${key}", label: "Ask us" });`,
  },
  expo: {
    name: "Expo",
    installer: true,
    code: (key) => `1. npm i @youasked/react-native
2. app/_layout.tsx, around the root Stack or Tabs (without Expo Router: around the root component in App.tsx):
import { YouAsked } from "@youasked/react-native";
<YouAsked appKey="${key}">
  <Stack />
</YouAsked>`,
  },
  "react-native": {
    name: "React Native",
    installer: true,
    code: (key) => `1. npm i @youasked/react-native
2. App.tsx, around the root component:
import { YouAsked } from "@youasked/react-native";
<YouAsked appKey="${key}">
  <Navigation />
</YouAsked>`,
  },
  ios: {
    name: "SwiftUI",
    installer: true,
    code: (key) => `1. Add the Swift package https://github.com/youasked/youasked, from 0.1.0, product YouAsked.
2. In the App struct:
import YouAsked
init() {
    YouAsked.configure(appKey: "${key}")
}
3. On the root view:
ContentView()
    .youAsked()`,
  },
  android: {
    name: "Jetpack Compose",
    installer: false,
    code: (key, app) => `1. settings.gradle.kts, in dependencyResolutionManagement's repositories: maven("https://jitpack.io")
2. app/build.gradle.kts: implementation("com.github.youasked:youasked:0.1.0")
3. In Application.onCreate:
YouAsked.configure(this, appKey = "${key}")
4. Around the app's content in setContent:
YouAskedHost(appName = ${JSON.stringify(app).replace(/\$/g, "\\$")}) {
    AppContent()
}`,
  },
};

/** What to do next, for whoever has the app's code: the command, the code by hand, or both. */
export function setupCode(key: string, app: string, builtWith?: BuiltWith): string {
  const command = `npx youasked init --key ${key}`;
  if (!builtWith) {
    return [
      `In the folder of a website, or of an Expo, React Native or Xcode project, run: ${command}`,
      "It installs the package, saves the key, adds the widget in the app's own colour, and prints anything left to do. Add --dry-run to see every change first.",
      `For the code to add by hand, call this again with built_with (${BUILT_WITH.join(", ")}).`,
    ].join("\n");
  }
  const c = CODE[builtWith];
  return [
    ...(c.installer ? [`With a terminal in the project, run: ${command}`, "It makes the same small change as the steps below, in the app's own colour, and prints anything left to do. Add --dry-run to see every change first.", ""] : []),
    `${c.installer ? "Or by hand" : "The code"}, for ${c.name}:`,
    c.code(key, app),
    "",
    `Guide: ${guide(builtWith)}`,
  ].join("\n");
}
