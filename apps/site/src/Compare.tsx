// The comparison pages, in one list for the Compare strip (/ and /pricing), the footer and the hub.
// Each line states the one difference the page is about, in words the page itself backs up.

/** When the Nolt, Upvoty, Frill, WishKit and Fider facts (Vs.tsx) were checked on the vendors' sites. */
export const VS_CHECKED = "12 December 2026";
export const VS_CHECKED_ISO = "2026-12-12";

export type Comparison = { name: string; href: string; line: string };

export const COMPARISONS: Comparison[] = [
  { name: "UserJot", href: "/alternatives/userjot", line: "Both are free to start. YouAsked adds Android and React Native, and free alerts, GitHub and webhooks." },
  { name: "Canny", href: "/alternatives/canny", line: "Canny prices by tracked users. YouAsked is one flat price." },
  { name: "Featurebase", href: "/vs/featurebase", line: "Featurebase prices per seat and per AI resolution. YouAsked is flat." },
  { name: "Nolt", href: "/alternatives/nolt", line: "Nolt is a web board from $29 a month billed yearly. YouAsked lives in your app." },
  { name: "Upvoty", href: "/alternatives/upvoty", line: "Upvoty keeps its API, webhooks and MCP for the top plan. YouAsked has them on every plan." },
  { name: "Frill", href: "/alternatives/frill", line: "Frill adds surveys and announcements on the web. YouAsked is in-app, web and mobile." },
  { name: "WishKit", href: "/alternatives/wishkit", line: "WishKit is SwiftUI for Apple platforms. YouAsked covers iOS, Android and web." },
  { name: "Fider", href: "/alternatives/fider", line: "Fider is AGPL open source to self-host. YouAsked is source-available, with in-app SDKs." },
];

/** "Comparing tools?" cards linking to each comparison page and the hub. */
export function CompareStrip({ heading = "Comparing feature request tools?" }: { heading?: string }) {
  return (
    <div className="cmp">
      <div className="cmp-head">
        <h2>{heading}</h2>
        <p>
          Honest comparisons with prices checked on each vendor's own site, including where the other tool is the better pick.{" "}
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
