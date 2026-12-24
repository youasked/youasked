// Every page of the site: its URL, search-result title and description, component and structured data.
// The browser picks the page from this list, and the build pre-renders each one to its own HTML file.
import type { ComponentType } from "react";
import { AlternativesPage, CANNY_FAQ, CHECKED_ISO, CannyPage, FEATUREBASE_FAQ, FeaturebasePage, HUB_FAQ } from "./Alternatives";
import { ChangelogPage, ENTRIES } from "./ChangelogPage";
import { docsModule } from "./docs/load";
import { DOCS, docPath, type DocPage } from "./docs/manifest";
import { RIVALS, RivalPage, checkedFor, rivalFaq, rivalPath, type Rival } from "./Vs";
import { Home } from "./Home";
import { HomeV3 } from "./v3/HomeV3";
import { HomeV5 } from "./v5/HomeV5";
import { PrivacyPage, SupportPage, TermsPage } from "./Legal";
import { MCP_FAQ, McpPage } from "./McpPage";
import { NotFoundPage } from "./NotFound";
import { crumbsFor } from "./Page";
import { PricingPage } from "./Pricing";
import { SITE } from "./content";
import { LANDING_FAQ, PRICING_FAQ, type Faq } from "./faq";
import { LIFETIME_PRICES, PLANS, PLAN_ORDER, price } from "./plans-view";

export type Route = {
  path: string;
  title: string;
  description: string;
  component: ComponentType;
  /** Questions shown on the page, also emitted as FAQPage structured data. */
  faq?: Faq[];
  /** Left out of the sitemap and told not to be indexed. */
  hidden?: boolean;
  /** Priority hint for the sitemap. */
  priority?: number;
  /** The page brings its own nav and footer. */
  bare?: boolean;
  /** Repo-relative file whose last commit date is the page's lastmod. */
  source?: string;
  /** For docs pages: the manifest entry. */
  doc?: DocPage;
  /** When the facts on the page were last checked, for dateModified. */
  modified?: string;
  /** Text on the page's social preview image. Pages without one share the site's og.png. */
  card?: { eyebrow: string; title: string; sub?: string };
};

function rivalRoute(r: Rival): Route {
  const Page = () => <RivalPage rival={r} />;
  return {
    path: rivalPath(r),
    title: r.title,
    description: r.description,
    component: Page,
    faq: rivalFaq(r),
    priority: 0.7,
    source: "apps/site/src/Vs.tsx",
    card: { eyebrow: "Compare", title: `YouAsked vs ${r.name}`, sub: r.lede.split(". ")[0] + "." },
    modified: checkedFor(r).iso,
  };
}

function docRoute(page: DocPage): Route {
  const Page = () => {
    const docs = docsModule();
    return docs ? <docs.DocRoute page={page} /> : null;
  };
  return {
    path: docPath(page.slug),
    title: page.seoTitle,
    description: page.description,
    component: Page,
    priority: page.slug ? (page.group === "SDKs" || page.slug.startsWith("guides/") ? 0.8 : 0.7) : 0.9,
    source: `apps/site/src/docs/pages/${page.slug || "index"}.md`,
    doc: page,
    card: { eyebrow: page.slug.startsWith("guides/") ? "Guide" : page.slug ? `Docs · ${page.group}` : "Docs", title: page.slug ? page.title : "YouAsked docs", sub: page.lede },
  };
}

export const ROUTES: Route[] = [
  {
    path: "/",
    title: "YouAsked: in-app feature requests that tell users when you ship",
    description:
      "Feature requests inside your web, iOS and Android apps (React, React Native, Swift, Kotlin, Vue, Svelte and more). Users ask and vote, you hear it on Telegram, Slack or Discord, and everyone who asked is told when you ship.",
    component: HomeV5,
    source: "apps/site/src/v5/HomeV5.tsx",
    faq: LANDING_FAQ,
    priority: 1,
    bare: true,
  },
  {
    path: "/lab/v4",
    title: "YouAsked (v4 homepage)",
    description: "The v4 YouAsked homepage, kept for comparison.",
    component: HomeV3,
    hidden: true,
    bare: true,
  },
  {
    // The previous homepage, kept for comparison.
    path: "/lab/classic",
    title: "YouAsked (previous homepage)",
    description: "The previous YouAsked homepage.",
    component: Home,
    hidden: true,
  },
  {
    path: "/pricing",
    title: "YouAsked pricing: free for one app, flat plans after that",
    description:
      "One live app free for good, with unlimited users. Solo, Pro and Studio for more apps and no badge: monthly, yearly, or a lifetime licence paid once, with a 14-day money-back guarantee.",
    component: PricingPage,
    card: { eyebrow: "Pricing", title: "Your first app is free.", sub: "Unlimited users on every plan, free included. Flat paid plans from $9 a month when you want more." },
    source: "apps/site/src/Pricing.tsx",
    faq: PRICING_FAQ,
    priority: 0.9,
  },
  ...DOCS.map(docRoute),
  {
    path: "/mcp",
    title: "User feedback MCP server for Claude Code, Cursor and Codex | YouAsked",
    description:
      "An MCP server that lets your coding agent list user feature requests, read them, reply and mark them shipped. One line to add to Claude Code, Cursor or Codex.",
    component: McpPage,
    card: { eyebrow: "MCP server", title: "Your coding agent reads what users ask for", sub: "List requests, reply and mark them shipped from Claude Code, Cursor or Codex." },
    source: "apps/site/src/McpPage.tsx",
    faq: MCP_FAQ,
    priority: 0.8,
  },
  {
    path: "/alternatives",
    title: "Feature request tools compared: free plans and prices | YouAsked",
    description:
      "What Canny, UserJot, Featurebase, Quackback, Sleekplan, WishKit, Fider and YouAsked give you for free, what the first paid plan costs, and which ones work inside an app. Checked December 2026.",
    component: AlternativesPage,
    modified: CHECKED_ISO,
    card: { eyebrow: "Compare", title: "Feature request tools compared", sub: "Free plans and prices of Canny, UserJot, Featurebase and others, read on their own sites." },
    source: "apps/site/src/Alternatives.tsx",
    faq: HUB_FAQ,
    priority: 0.8,
  },
  {
    path: "/alternatives/canny",
    title: "Canny alternative: YouAsked vs Canny pricing and features",
    description:
      "Canny charges by tracked users; YouAsked is flat with unlimited users and votes. An honest comparison of pricing, in-app widgets, agents and MCP, and where Canny is the better pick.",
    component: CannyPage,
    modified: CHECKED_ISO,
    card: { eyebrow: "Compare", title: "YouAsked vs Canny", sub: "Canny prices by tracked users. YouAsked is one flat price with unlimited users and votes." },
    source: "apps/site/src/Alternatives.tsx",
    faq: CANNY_FAQ,
    priority: 0.8,
  },
  {
    path: "/vs/featurebase",
    title: "YouAsked vs Featurebase: pricing, features and where each wins",
    description:
      "Featurebase prices per seat and per AI resolution; YouAsked is one flat plan. Compare pricing, scope, MCP and in-app feedback, and see where Featurebase is the better fit.",
    component: FeaturebasePage,
    modified: CHECKED_ISO,
    card: { eyebrow: "Compare", title: "YouAsked vs Featurebase", sub: "Featurebase prices per seat and per AI resolution. YouAsked is one flat price." },
    source: "apps/site/src/Alternatives.tsx",
    faq: FEATUREBASE_FAQ,
    priority: 0.8,
  },
  ...RIVALS.map(rivalRoute),
  {
    path: "/changelog",
    title: "YouAsked changelog: what we shipped",
    description: "What's new in YouAsked, newest first: public boards, share cards, pricing and more.",
    component: ChangelogPage,
    card: { eyebrow: "Changelog", title: "What we shipped", sub: "New in YouAsked, newest first." },
    source: "apps/site/src/ChangelogPage.tsx",
    priority: 0.5,
  },
  {
    path: "/privacy",
    title: "Privacy policy | YouAsked",
    description: "What YouAsked collects from developers and from the people who use apps with YouAsked, who processes it, and how to access, export or delete it.",
    component: PrivacyPage,
    source: "apps/site/src/Legal.tsx",
    priority: 0.3,
  },
  {
    path: "/support",
    title: "Support | YouAsked",
    description: "Get help with YouAsked: email support, setup docs, connecting Claude or ChatGPT, and exporting or deleting your data.",
    component: SupportPage,
    source: "apps/site/src/Legal.tsx",
    priority: 0.3,
  },
  {
    path: "/terms",
    title: "Terms of service | YouAsked",
    description: "The terms for using YouAsked: subscriptions, the 14-day money-back guarantee, acceptable use, liability and governing law.",
    component: TermsPage,
    source: "apps/site/src/Legal.tsx",
    priority: 0.3,
  },
];

export const NOT_FOUND: Route = {
  path: "/404",
  title: "Page not found | YouAsked",
  description: "That page doesn't exist. Head back to YouAsked.",
  component: NotFoundPage,
  hidden: true,
};

export function routeFor(pathname: string): Route {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  return ROUTES.find((r) => r.path === path) ?? NOT_FOUND;
}

/* ---------------------------------------------------------------- structured data */

/** Last commit date per page path, set by scripts/prerender.mjs before it renders (empty in the browser). */
const dateFor = (path: string): string | undefined => (globalThis as { __YA_DATES__?: Record<string, string> }).__YA_DATES__?.[path];

const abs = (path: string) => `${SITE}${path === "/" ? "/" : path}`;

function offers(): Record<string, unknown>[] {
  const subscriptions = PLAN_ORDER.flatMap((k) =>
    (["month", "year"] as const).map((interval) => ({
      "@type": "Offer",
      name: `${PLANS[k].name} (${interval === "month" ? "monthly" : "yearly"})`,
      price: String(price(k, interval, false)),
      priceCurrency: "USD",
      url: `${SITE}/pricing`,
      availability: "https://schema.org/InStock",
      priceSpecification: {
        "@type": "UnitPriceSpecification",
        price: String(price(k, interval, false)),
        priceCurrency: "USD",
        billingDuration: 1,
        unitCode: interval === "month" ? "MON" : "ANN",
      },
    })),
  );
  const lifetime = (["solo", "pro"] as const).map((k) => ({
    "@type": "Offer",
    name: `${PLANS[k].name} (lifetime, paid once)`,
    price: String(LIFETIME_PRICES[k]),
    priceCurrency: "USD",
    url: `${SITE}/pricing`,
    availability: "https://schema.org/LimitedAvailability",
  }));
  return [...subscriptions, ...lifetime];
}

/** "Add YouAsked feature requests to an Expo app", from the sidebar label. */
function howToName(nav: string) {
  if (nav === "Any website") return "Add YouAsked feature requests to any website";
  const name = nav.replace(/ \(.*\)$/, "");
  return `Add YouAsked feature requests to ${/^[aeiou]/i.test(name) ? "an" : "a"} ${name} app`;
}

export function jsonLdFor(route: Route): object[] {
  const out: object[] = [];
  if (route.path === "/") {
    out.push(
      {
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "YouAsked",
        url: SITE,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        description: route.description,
        image: `${SITE}/og.png`,
        offers: offers(),
      },
      {
        "@context": "https://schema.org",
        "@type": "Organization",
        "@id": `${SITE}/#org`,
        name: "YouAsked",
        url: SITE,
        logo: `${SITE}/apple-touch-icon.png`,
        parentOrganization: { "@type": "Organization", "@id": "https://aderyx.com/#org", name: "Aderyx", url: "https://aderyx.com" },
        sameAs: ["https://github.com/youasked/youasked", "https://www.npmjs.com/package/@youasked/react", "https://chatgpt.com/plugins/plugin_asdk_app_6afb198a785881918c35d7fd771853d4", "https://claude.ai/directory/youasked"],
      },
    );
  } else {
    const crumbs = crumbsFor(route.path);
    if (crumbs.length) {
      out.push({
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        itemListElement: [["YouAsked", "/"], ...crumbs].map(([name, href], i) => ({
          "@type": "ListItem",
          position: i + 1,
          name,
          item: abs(href),
        })),
      });
    }
    if (route.path === "/pricing") {
      out.push({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "YouAsked",
        url: SITE,
        applicationCategory: "DeveloperApplication",
        operatingSystem: "Web",
        offers: offers(),
      });
    }
    const docs = docsModule();
    if (route.path.startsWith("/alternatives") || route.path.startsWith("/vs/")) {
      const modified = route.modified ?? dateFor(route.path);
      out.push({
        "@context": "https://schema.org",
        "@type": "WebPage",
        name: route.title,
        description: route.description,
        url: abs(route.path),
        inLanguage: "en",
        ...(modified ? { dateModified: modified } : {}),
        publisher: { "@type": "Organization", name: "YouAsked", url: SITE },
      });
    }
    if (route.doc && docs) {
      const doc = route.doc;
      const source = docs.sourceFor(doc);
      const modified = dateFor(route.path);
      out.push({
        "@context": "https://schema.org",
        "@type": "TechArticle",
        headline: doc.title,
        description: route.description,
        url: abs(route.path),
        inLanguage: "en",
        ...(modified ? { dateModified: modified } : {}),
        author: { "@type": "Organization", name: "YouAsked", url: SITE },
        publisher: { "@type": "Organization", name: "YouAsked", url: SITE, logo: { "@type": "ImageObject", url: `${SITE}/apple-touch-icon.png` } },
        about: { "@type": "SoftwareApplication", name: "YouAsked", applicationCategory: "DeveloperApplication", url: SITE },
        encoding: { "@type": "MediaObject", encodingFormat: "text/markdown", contentUrl: `${abs(route.path)}.md` },
      });
      if (doc.howTo) {
        out.push({
          "@context": "https://schema.org",
          "@type": "HowTo",
          name: howToName(doc.nav),
          description: doc.lede,
          totalTime: "PT5M",
          step: docs.tocFor(source)
            .filter((t) => t.depth === 2)
            .map((t, i) => ({ "@type": "HowToStep", position: i + 1, name: t.text, url: `${abs(route.path)}#${t.id}` })),
        });
      }
    }
    if (route.path === "/changelog") {
      out.push({
        "@context": "https://schema.org",
        "@type": "ItemList",
        name: "YouAsked changelog",
        itemListElement: ENTRIES.map((e, i) => ({ "@type": "ListItem", position: i + 1, name: e.title })),
      });
    }
  }
  if (route.faq?.length) {
    out.push({
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: route.faq.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    });
  }
  return out;
}
