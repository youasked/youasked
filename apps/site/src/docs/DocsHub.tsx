// The framework chooser on /docs.
import type { PlatformKey } from "../platform-logos";
import { PlatformIcon } from "../v5/Platforms";

const TILES: { href: string; name: string; note: string; logo: PlatformKey | null }[] = [
  { href: "/docs/nextjs", name: "Next.js", note: "App Router or Pages Router", logo: "nextdotjs" },
  { href: "/docs/react", name: "React", note: "Vite, Remix, Create React App", logo: "react" },
  { href: "/docs/expo", name: "Expo", note: "Expo Router, works in Expo Go", logo: "expo" },
  { href: "/docs/react-native", name: "React Native", note: "Bare React Native CLI", logo: "react" },
  { href: "/docs/ios", name: "iOS", note: "Swift package, SwiftUI", logo: "swift" },
  { href: "/docs/android", name: "Android", note: "Kotlin, Jetpack Compose", logo: "android" },
  { href: "/docs/web", name: "Any website", note: "Vue, Svelte, Angular, HTML", logo: "html5" },
  { href: "/install.md", name: "Your coding agent", note: "Claude Code, Codex, Cursor", logo: null },
];

export function FrameworkChooser() {
  return (
    <div className="dpick" role="list">
      {TILES.map((t) => (
        <a key={t.href} href={t.href} className="dpick-tile" role="listitem">
          <span className="dpick-logo">
            {t.logo ? (
              <PlatformIcon k={t.logo} size={20} />
            ) : (
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <path d="M4 17l6-6-6-6M12 19h8" />
              </svg>
            )}
          </span>
          <span className="dpick-text">
            <b>{t.name}</b>
            <small>{t.note}</small>
          </span>
        </a>
      ))}
    </div>
  );
}
