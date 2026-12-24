// The comparison pages, in one list for the Compare strip (/ and /pricing), the footer and the hub.
// Each line states the one difference the page is about, in words the page itself backs up.

/** When the Nolt, Frill, WishKit and Fider facts (Vs.tsx) were first read on the vendors' sites. */
export const VS_CHECKED = "12 December 2026";
export const VS_CHECKED_ISO = "2026-12-12";

export type Comparison = { name: string; href: string; line: string };

export const COMPARISONS: Comparison[] = [
  { name: "UserJot", href: "/alternatives/userjot", line: "Both are free to start. YouAsked adds Android and React Native, and free alerts, GitHub and webhooks." },
  { name: "Canny", href: "/alternatives/canny", line: "Canny charges by how many people leave feedback. YouAsked costs the same however many do." },
  { name: "Featurebase", href: "/vs/featurebase", line: "Featurebase is a support suite, priced per seat. YouAsked does feature requests, free for one app." },
  { name: "Nolt", href: "/alternatives/nolt", line: "Nolt is a hosted board with a pop-up for websites. YouAsked also has iOS, Android and React Native SDKs." },
  { name: "Upvoty", href: "/alternatives/upvoty", line: "Upvoty keeps its API, webhooks and MCP for the $49 plan. YouAsked has them on every plan." },
  { name: "Frill", href: "/alternatives/frill", line: "Frill adds surveys and announcements inside web apps. YouAsked covers mobile apps too." },
  { name: "WishKit", href: "/alternatives/wishkit", line: "WishKit is SwiftUI for Apple platforms, plus a web script. YouAsked adds Android and React Native." },
  { name: "Fider", href: "/alternatives/fider", line: "Fider is open source and free to host yourself. YouAsked adds SDKs that put requests inside your app." },
];

/** "Comparing tools?" cards linking to each comparison page and the hub. */
export function CompareStrip({ heading = "Comparing feature request tools?" }: { heading?: string }) {
  return (
    <div className="cmp">
      <div className="cmp-head">
        <h2>{heading}</h2>
        <p>
          We read the prices on each vendor’s own site, and we say where the other tool is the better pick.{" "}
          <a href="/alternatives">See all alternatives</a>
        </p>
      </div>
      <ul className="cmp-list">
        {COMPARISONS.map((c) => (
          <li key={c.href}>
            <a href={c.href}>
              <b>YouAsked vs {c.name}</b>
              <span>{c.line}</span>
              <i aria-hidden="true">→</i>
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
}
