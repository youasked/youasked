# YouAsked go-to-market, researched 2026-12-21

Research only. Nothing was posted, submitted, signed up for or emailed. Sources were opened on 2026-12-21 unless marked otherwise. Where I could not open a primary source, it is marked "unverified" and is not used as a basis for a decision.

New pricing assumed: Free (1 live app, unlimited users, "Feedback by YouAsked" badge), Solo $9, Pro $18, Studio $39, Lifetime Solo $99 / Pro $199.

---


> **Corrections (21 Dec, after checking the repo):** the free plan is now live (1 live app, unlimited users, badge on; Solo 3 apps, Pro 10). `docs-seo` was already merged into master on 18 Dec. A Featurebase comparison page already exists at /vs/featurebase, and /alternatives/canny exists; UserJot still has none.

## 1. What already exists (do not redo)

Read: `docs/launch-plan.md` (2026-11), `docs/research/launch-seo.md` and `competitors.md`, `docs/growth-1211/` (STATUS, CHANNELS, OUTREACH, SEO-AUDIT).

Done:
- Docs site with one page per framework, Markdown twins, `llms.txt` and `llms-full.txt`, IndexNow pinged (STATUS, Phase 2-3).
- Comparison pages live: `/alternatives` plus canny, nolt, upvoty, frill, wishkit, fider. Two guides live (commit-closes-request; vibe-coded apps).
- Claude connector directory: published 2026-12-13. ChatGPT plugin published 2026-12-11.
- GitHub repo description, topics and README rewritten.
- Paste-ready copy for every directory, MCP registry, Show HN, Reddit, dev.to, X and newsletter pitch (`OUTREACH.md`).

Pending, all on Aden (STATUS "What Aden must click or run"):
1. `npm login` and publish the 5 metadata-patch tarballs (npm is behind local code and carries old descriptions and README links).
2. Official MCP Registry publish (needs step 1 first), then Smithery, Glama, awesome-mcp-servers, awesome-remote-mcp-servers, Cline marketplace PRs/issues.
3. AlternativeTo, SaaSHub, DevHunt, Console.dev, Uneed/Peerlist and similar.
4. Every Show HN, Reddit, X, dev.to and newsletter submission. None has happened.
5. Merge branch `docs-seo` to master (blocked by an uncommitted `.gitignore` change).

Gaps I found:
- **OUTREACH.md is now wrong.** It says "No free plan", "Solo 1 app", and the lifetime cap/terms differ from the new pricing. Every pasted blurb needs a pass before use. Claude can do this on day 1.
- **Comparison pages are missing for Featurebase and UserJot**, the two $29 competitors named in the pricing pitch. The launch plan listed Featurebase.
- The old Show HN blocker ("no free tier, can only try on localhost") is solved by the new Free plan, provided sign-up is short. A no-sign-up demo board would be better still (HN asks for "ideally without barriers such as signups or emails").
- No "how did you hear about us" field at signup is documented. PostHog says UTMs alone misattribute sources and recommends this field.

---

## 2. Evidence summary

Ranking used: large data/field experiment > company-published numbers with scale > founder retrospective > opinion. For this topic almost everything is founder retrospectives or vendor blogs. There is no large-sample causal study on dev-tool launches that I could find, so I say so below instead of inventing one.

### 2.1 How dev tools got their first users

| Claim | Source (year, numbers) | Quality | Transfer to a solo founder, $0, 0 users |
|---|---|---|---|
| A competitor in our exact category got its first customers through a launch plus a "Powered by" link | [Canny, "How we bootstrapped to ramen profitability"](https://canny.io/blog/?p=238) (2017): $19/mo first sale; Product Hunt week, 350+ companies tried it, dozens paid after the trial; MRR $100 (Dec 2016) to $1,000 (May 2017) to $3,500 (Oct 2017); "Powered by Canny" named as the strongest organic channel; ~5,000 people from their earlier community were emailed. | Founder retro, self-reported | High on the badge. Medium on PH: they had a 5,000-person list we lack. |
| Featurebase grew by being the cheaper alternative, with comparison pages, import and a badge | [Featurebase, "Bootstrapping to $100K ARR"](https://www.featurebase.app/blog/bootstrapping-to-100k-arr.md) (2023): 163 customers; $10K to $50K ARR from comparison pages, ads and switcher content; "Powered by Featurebase" links "drove a lot of traffic"; raising prices by $14-20 changed sign-ups not at all; their first MVP launches on PH, IH, Reddit and Discord "absolutely sucked". No per-channel numbers. | Founder retro | High. Same product category. It also says our $9 vs their $29 may be underpricing; test price later, not now. |
| One HN hit can make a dev tool, but it was luck plus positioning | [Supabase alpha postmortem](https://supabase.com/blog/alpha-launch-postmortem) (2020): HN front page, ~30,000 visitors in the week (peak ~15,000 day one, GA undercounts HN), ~100 signups before to 1,400+ in 7 days, repo 300 to 1,300 stars overnight. The post was submitted by a user, not planned. | Company-published, real numbers | Medium-low. Supabase had a viral positioning ("open source Firebase alternative") and a category with huge demand. Our category is a niche. |
| PostHog: friends, then cold outreach, then HN, then $2K of Twitter ads | [PostHog, "How we got our first 1,000 users"](https://newsletter.posthog.com/p/how-we-got-our-first-1000-users): first ~10 users from personal network, a couple dozen more from cold outreach over a few weeks, 300 deployments within days of the HN launch, ~$2,000 on Twitter promotion, 1,000 users ~6 months after starting. Earlier ideas "found it very hard to get 10 companies to use". | Company-published | High on the order of operations: manual onboarding of the first 10-30, then public launch. |
| HN signup lift is smaller than people expect and hits roughly 1 in 10 | [PostHog, "40 things we've learned about marketing"](https://newsletter.posthog.com/p/40-things-weve-learned-about-marketing): "the actual signup boost you get from it is much lower"; "1 in 10 hit rate". Also: sponsorships mostly do not work, SEO takes 5-6 months, start with competitor-comparison pages, ask "where did you hear about us" at signup. | Company-published opinion with experience at scale | High. Sets expectations. |
| Plausible: a founder essay hit HN, but search later delivered more signups than HN | [Indie Hackers/Plausible posts and interviews](https://www.indiehackers.com/product/plausible-insights); essay on Google Analytics reached the top of HN, figures differ by source (~20,000-25,000 visitors). First customers came from build-in-public on the blog, IH and niche communities; 60 free beta users by May 2019. | Founder retro; figures differ across sources, so treat as approximate | Medium. Shows that an opinion essay can outperform a "launch" post. |
| Cal.com: Product Hunt + HN + open-source + public metrics | [Cal.com via Product Hunt story](https://www.producthunt.com/stories/calendso) and others: #1 Product of the Day/Week/Month (April 2021), repo 0 to ~5,000 stars in weeks. Star counts vary by source; I could not verify later figures. | Secondary | Low. They had a Maker Grant, a waitlist of thousands and a mass-market category. |
| Resend: first customer through a personal contact; founder's launch tweet >1M views (third-party claim) | [Starter Story breakdown](https://www.starterstory.com/resend-breakdown) and [Resend handbook](https://www.resend.com/handbook/company/how-we-got-here). The handbook is the better source; the tweet claim is third-party. | Mixed | Low. Zeno Rocha already had a large following. Do not plan around a 1M-view tweet. |

I did not find a retro with numbers for UserJot or Fider early days. Tally's launch is below.

### 2.2 Channels

**Show HN / Hacker News**
- HN's own [Show HN rules](https://news.ycombinator.com/showhn.html): must be something people can try; not a landing page or sign-up page; "ideally without barriers such as signups or emails"; do not ask friends to upvote or comment ("That's not ok on HN"); you must be available to discuss it.
- Dispersion is huge. One vendor guide (daily.dev, unverified method) puts a front-page Show HN at roughly 5,000-30,000 unique visitors in 24h and the median Show HN at 2 points; I could not confirm its method. Supabase (above) is a verified top-end data point. Conversion on HN traffic is often poor in individual reports (one IH case: ~500 HN visitors and no direct conversions; not independently checked).
- Expectation for us: a base rate near PostHog's "1 in 10". Treat as a lottery ticket that costs one day, not a plan.
- Transfer: medium. Our strongest HN angle is the technical story (commit message tells everyone who asked), plus FSL-licence discussion.

**Product Hunt in 2025-2026**
- Tally's own [launch results](https://blog.tally.so/product-hunt-launch-results/): 9.8K homepage visitors, 766 sign-ups on launch day and 785 the next, weekly sign-ups 2,300 baseline to ~4,400 two weeks later (+91%). That is a #1 Product of the Month result by a product with a free tier.
- Counter-evidence is anecdotal on PH's own forum: one launch with 676 visits, 87 sign-ups and 4 subscriptions; another not featured got 30 visitors and 2 sign-ups ([PH forum threads](https://www.producthunt.com/p/general/launched-last-week-7-with-179-upvotes-guess-the-traffic-sign-ups-and-paying-customers-so-far)). Featurebase's first MVP PH launch "sucked".
- 2026 algorithm claims (account age, early-hour velocity, comment quality) come from marketing blogs; I found no official source, so I do not rely on them.
- Verdict: PH helps a product that already has a free tier, users who can comment, and a few real stories. At 0 users it is low-expected-value. Move it to week 3-4, after real users exist. Same view as launch-seo.md.

**Reddit**
- I could not open Reddit (fetch blocked), so I could not check any subreddit's current rules. The aggregator guides conflict with each other. Third-party guides (unverified) suggest: r/SideProject wants feedback-framed posts, not ads; general 90/10 norm; weekly showcase threads in some subs.
- Per the existing outreach note, r/iOSProgramming limits self-promotion to Saturdays (not re-verified). **Aden must read each sub's sidebar and rules page on the day.** A modmail asking "is this OK?" is the safest route and is free.
- PostHog's published experience is that cheap Reddit awareness campaigns are worth a small test ($500, 2 weeks), not that organic posts scale.

**X / build in public**
- PostHog: founder social posts drive discovery, but platforms are "fickle and transient" as a foundation.
- Plausible and Canny both built early audiences through IH and blogs. One IH post warns that your build-in-public audience is not your market (UserJot-adjacent builders' post, unverified, single voice).
- Feasible for us, low variance upside, but our 0-follower account means reach comes from replies and the right audience, not from a "launch tweet".

**dev.to / Hashnode**
- No hard data found. They are cheap, long-lived, and AI assistants cite them. Use for one canonical technical post, cross-posted to our blog with canonical URL. Medium-low payoff.

**YouTube / sponsorships**
- PostHog: "A majority of [sponsorships] don't work", and mediocre video is expensive. Skip paid sponsorships at $0 budget. Free: offer the product to small creators who review indie stacks; low yield, high effort.

**GitHub stars and awesome-lists**
- Cal.com and Supabase got big star bumps only after a launch spike. Awesome-list PRs are free but yield small steady traffic; awesome-mcp-servers requires a Glama listing. No measured referral numbers found.

**Directories and launch sites**
- [Featurebase IH comment (unverified, one user)](https://www.indiehackers.com/product/featurebase): AlternativeTo brought "10+ customers". Featurebase's own post credits AlternativeTo, BetaList and PH for post-relaunch traction, with no figures. This is the best-supported directory.
- Real: AlternativeTo, DevHunt (dev-specific), Console.dev (editorial), the MCP registries. Marginal: Uneed, Peerlist, BetaList, SaaSHub. Pay-to-play (skip): mcp.so $69 tier, SaaSHub featured $99/mo, Glama $49/mo boosted listings (Apideck, 2026).
- Not eligible: awesome-selfhosted (FSL is not free software; inference, matches CHANNELS.md).

**SEO and comparison pages**
- Strongest evidence for our category: Featurebase reached $10K to $50K ARR with "alternative to X" pages, ads and switcher content. PostHog recommends defensive SEO (comparisons, integrations) first and warns it takes 5-6 months.
- PostHog also reports that visitors from AI platforms grew 41x over 12 months (their own data, our traffic mix will differ).
- Plausible: HN gave more visitors, search gave more signups.

**AI-assistant distribution**
- llms.txt: [SE Ranking study of ~300,000 domains](https://seranking.com/blog/llms-txt/) and [Search Atlas, 13,911 domains](https://searchatlas.com/blog/limits-of-llms-txt-for-ai-search-citation-study/) found no link between having llms.txt and being cited. We already have it; keep it, do not invest more.
- MCP directories: no maintainer-published numbers on traffic from a listing. Smithery is now a plain directory run by Arcade.dev and its proxy shuts down on 31 Oct 2026 per Apideck's guide (secondary source; check that our Smithery plan does not depend on their hosting). Glama listing is free. Official MCP Registry is the canonical one that others ingest.
- AI app builders: Lovable's partner program is for agencies (10% commission), Replit advertises custom integrations; I found no verified third-party tool marketplace for Lovable or Bolt, and nothing on starter-kit distribution. Treat as unproven.
- Practical: the highest-leverage AI move is already ours: the npm README, docs, and a one-line "ask your agent to add YouAsked" prompt, because the agent writing the app's code decides which feedback tool to add.

### 2.3 "Powered by" badge loops
- Best evidence is from our own category: Canny ("Powered by Canny" strongest organic channel, 2017) and Featurebase ("Powered by Featurebase links drove a lot of traffic", 2023). Both company-reported, no percentages.
- Figures like "Typeform ~20% of signups" and "Calendly 15-20%" appear in a single marketing blog ([Datadab](https://www.datadab.com/blog/boost-user-acquisition-powered-by-links/)) with no source. **Unverified, do not quote.**
- Tally: founders describe free forms with a "Made with Tally" badge as the main loop, 7,500 users and $30K ARR after one year (their IH AMA, self-reported). No attribution percentage exists that I could find.
- Hotmail "PS: I love you": the signature story is well known, the "12 million users in 18 months" figure circulates in secondary sources, and I found no primary confirmation ([TechCrunch retrospective](https://techcrunch.com/2009/10/18/ps-i-love-you-get-your-free-email-at-hotmail) covers the origin). Fine as folklore, not as a benchmark.
- What the sources agree makes it work (qualitative): the badge is seen by the next potential buyer (a developer or founder, not a random consumer); it is a link, not just text; and removal is a paid upgrade (Typeform, Kit, Webflow, Calendly do not offer removal on free plans; Datadab, one source).
- Our case is favourable on audience (people who see the widget are often builders using similar apps) and unfavourable on volume: the loop needs live free apps with real end-user traffic. At 0 users it produces 0. Expect it to matter in months, not days.
- What to build/measure: the badge must link to `youasked.dev/?ref=badge&app=<id>`, show on the widget sheet and on public boards, and conversion to sign-up must be tracked separately from other traffic. Do not make it ugly or intrusive: a paid-removal that feels like a hostage is a known annoyance.

### 2.4 Open source / source-available as marketing
- PostHog credits being open source and the only self-hostable product in its space with early traction ([first-1000 post](https://newsletter.posthog.com/p/how-we-got-our-first-1000-users)) and says open source "needs a decently-sized, highly engaged community" for any model to work ([PostHog](https://posthog.com/blog/open-source-business-models)). They also say hosted-only is "not very defensible" against others hosting the free edition.
- Sentry created FSL as "freedom without free-riding": it forbids offering a competing commercial service, converts to Apache 2.0 or MIT after two years, and Sentry reports >100,000 cloud customers and $100M annual revenue ([Sentry](https://open.sentry.io/licensing), [TechCrunch 2023](https://techcrunch.com/2023/11/20/with-functional-source-license-sentry-wants-to-grant-developers-freedom-without-harmful-free-riding/amp)). Critics (The Register) note it is not OSI open source.
- Handling "I could clone it": a founder post (Inbox Zero, unverified) argues the risk is smaller for cheap products. At $9 vs a clone-and-host cost of hours of work plus ongoing hosting, the logic holds. The honest line, already in OUTREACH.md, is to never call YouAsked "open source": SDKs are MIT, server is FSL source-available. Keep that exact wording; HN readers will check.
- No hard data on self-host to hosted conversion exists in what I found. The value for us is trust (read the code the widget runs), a cheap license answer to "what if you shut down" (already promised in lifetime terms), and technical content for HN/dev.to. Not a star-farming play: 0 stars is the starting point.

### 2.5 What founders say did NOT work
- Featurebase: its first MVP launches on PH, IH, Reddit, Discord "absolutely sucked" and the project was shelved for over a year; a month spent targeting crypto/gaming after a few customers from there failed; underpricing. ([Featurebase](https://www.featurebase.app/blog/bootstrapping-to-100k-arr.md))
- Canny: built before talking to customers (cost months); wrote too much code and started marketing late; the original public feedback community had weak retention; relying on HN posts that hit by chance is a bad plan. ([Canny](https://canny.io/blog/?p=238))
- PostHog: HN signup boost is small and hit rate low; most sponsorships fail; mass generic content, hype and clickbait fail; mediocre video is not worth it; copying competitors does not win; existing free users convert worse than new prospects. ([PostHog](https://newsletter.posthog.com/p/40-things-weve-learned-about-marketing), [first 1,000](https://newsletter.posthog.com/p/how-we-got-our-first-1000-users))
- PostHog, prior ideas: "very hard to get 10 companies to use our products". Treat 0 sign-ups after two weeks of outreach as a signal about the pitch, not the channel.
- A dev.to retro (blazestudios, single-founder, unverified): positive replies in dev communities were mistaken for validation; none of them signed up.

---

## 3. Ranked channels for YouAsked

Effort in hours of Aden's time, over the first month. "Payoff" is expected sign-ups and quality, honestly guessed from the evidence above. No number below is measured for YouAsked.

| Rank | Channel | Effort | Payoff | Why |
|---|---|---|---|---|
| 1 | **Hand-recruited first 20-30 users** (DM/email/community conversations with indie devs and vibecoders, set them up personally) | High, ~1 h/day | Highest quality; the only thing that works at 0 users | PostHog (first ~10 from network, dozens from cold outreach), Canny (5 customers from the widget), Plausible (60 beta users). Gives quotes, stories and the first live badges. |
| 2 | **Comparison / switcher pages + AlternativeTo** (add Featurebase, UserJot, Canny-switch import; submit AlternativeTo) | Low-medium (Claude drafts, Aden submits) | Slow but compounding, highest evidence for the category | Featurebase's $10K-$50K ARR step; PostHog's "defensive SEO". Takes months. |
| 3 | **Badge loop + public boards** | Low (engineering tweaks, tracking) | Zero now, compounding later | Canny and Featurebase both name it. Only works once apps are live. |
| 4 | **MCP / agent surfaces** (npm publish, official MCP Registry, Glama, awesome-mcp-servers, Cline) | Low-medium (one sitting, mostly Aden clicks) | Small direct traffic, positions us where agent-driven builders look, and feeds AI citations | Cheap, and the "user feedback MCP" niche is nearly empty (launch-seo.md). No measured traffic numbers exist. |
| 5 | **Show HN** (one shot, week 2) | Medium (a day of replying) | Lottery: expected small, tail large | HN rules, PostHog 1-in-10, Supabase tail. Needs a no-sign-up try path. |
| 6 | **Build-in-public on X + one IH post** | Low daily | Slow, audience-building, some builders convert | Plausible, Canny; but "your build-in-public audience is not your market". |
| 7 | **Reddit, 2-3 careful posts** | Medium (reading rules, replying) | Variable; can be removed; also feeds AI citations | Rules unverified here; lead with story, no sales. |
| 8 | **dev.to / Hashnode technical post** | Medium | Long-lived, small | Cross-post the Show HN story. |
| 9 | **DevHunt, Console.dev, Uneed, Peerlist** | Low, one sitting | Small | Free, dev-specific. Console.dev takes 1-2 weeks. |
| 10 | **Product Hunt** | Medium-high | Defer to day ~28 | Needs users who can comment; Featurebase's first PH launch failed, Tally's #1 launch worked with a free tier and an existing audience. |
| Skip | Paid sponsorships, paid ads, paid directory placements, YouTube production, newsletters cold-pitch before there is a story | | | PostHog: most sponsorships fail. No budget. |

---

## 4. First 14 days

Principle: users first, then public noise. Hold Show HN until a no-sign-up demo works and at least 3-5 real apps are live. All posting/submitting is by Aden; Claude only drafts and prepares. Dates assume Day 1 = Tuesday 2026-12-22. Note the holiday period (24-31 Dec) lowers developer attention; Show HN and any launch should avoid 24-26 and 31 Dec-1 Jan, so Show HN is set for Tue 2026-01-05 (day 15) in the base plan; Day 14 is Mon 4 Jan. If Aden wants it earlier, the earliest sensible slot is Tue 29 Dec, with lower odds.

### Day 0 / Day 1 (Tue 22 Dec): fix the foundation
Aden (about 1 hour):
- `npm login` and publish the 5 tarballs (OUTREACH step A). Confirms npm shows the right description and links.
- Merge `docs-seo` to master (commands in STATUS.md).
Claude prepares:
- Rewrite `OUTREACH.md` copy for the new pricing (free plan, 3/10 apps, badge, lifetime). Remove every "no free plan" line.
- Draft a "where did you hear about us" field and `?ref=` handling for the badge (brief to the engineering session).
- Draft `/alternatives/featurebase` and `/alternatives/userjot` in the existing format (facts re-checked on vendors' own sites with "last checked" date).
- A 5-line "give your coding agent this prompt" snippet for the README and the docs hub.

### Day 2 (Wed 23 Dec): agent and registry surfaces
Aden (about 1.5 hours): publish to the official MCP Registry (command in OUTREACH §1), submit Glama (free), then open the awesome-mcp-servers PR (Glama link required). Check Smithery's current terms before listing, because of the proxy change.
Claude: check each list's current format and emoji legend, and update the PR text.

### Day 3 (Thu 24 Dec): directories, one sitting
Aden (about 1 hour): AlternativeTo (add as alternative on Canny, Featurebase, UserVoice, UserJot pages; licence field "source-available/proprietary", not "open source"), DevHunt, Console.dev. Skip anything that asks for payment.
Claude: final listing copy, 400x400 logo (`growth-1211/logo-400.png`), 3 screenshots, and a 15-second GIF of ask, vote, ship, "you asked, it's live".

### Days 3-10: the recruiting block (the part that matters most)
Goal: 20 hand-set-up developers by Day 14 (stretch: 5 live with real end-user traffic). Each day about 45 minutes.
Aden does:
- Message 5 people a day (10-15 minutes each batch). Targets: indie hackers in the X/IH/Reddit threads asking "how do you collect feature requests?", vibecoders posting Expo/Next apps, small studios on Indie Hackers "Build Board", GitHub authors of small apps using Supabase/Expo. Use search: "feature request" "how do you collect", "users keep DMing me", "what tool do you use for feedback", on X, Reddit and IH.
- Offer: "Free plan, I will set it up with you in 10 minutes on a call or over chat. Tell me what breaks." No sales language.
- Be honest it is beta and that you are a solo founder.
Claude prepares:
- A list of 60 candidates with the public post that qualifies them, a one-line personal opener for each (Aden approves every message before it is sent; no bulk sends, no replying to real users without showing him the text first).
- A short onboarding checklist and a message template that asks what they are building, the stack, and where it got stuck.
- A tracker (sheet): person, source, date contacted, replied, installed, live, first request received, quote permission.

### Day 7 (Mon 28 Dec): technical post
Aden: publish one post on dev.to or the YouAsked blog: "How a commit message tells your users their feature request shipped" (technical, with the real flow and the licence reasoning). Claude drafts it with real screenshots and a code sample, checked against the docs.

### Day 8 (Tue 29 Dec): first Reddit post
Aden: read the sub rules page and pinned posts right before posting; if unsure, send modmail first.
Order of subs (one per day, never the same text twice, answer every comment, no links in the first post if the sub dislikes it; put the link in a comment only if allowed):
1. **r/SideProject** (feedback-framed project post: "I built feature requests that live inside your app, what would you want from it?").
2. **r/reactnative** or **r/expo** (RN/Expo SDK angle: there is no other RN feedback widget in the competitor survey, per `competitors.md`; check their rules, as promotional posts may need a flair or a weekly thread).
3. **r/ClaudeAI** and **r/vibecoding** (the MCP angle: "I let Claude Code read and ship my users' feature requests"; teach, do not pitch; r/vibecoding may have no-shilling rules, check).
4. **r/nextjs** / **r/reactjs** only if the sub's rules allow a showcase; otherwise skip.
5. **r/iOSProgramming / r/androiddev**: hold. Self-promotion is restricted (Saturday-only on iOSProgramming per earlier notes, not re-verified). Only use the allowed thread.
I could not verify any of these rules in this research (Reddit blocked automated fetching). The above is the shortlist, not clearance.

### Day 15 (Tue 5 Jan): Show HN (one day past the window, on purpose)
Requirements before posting (prepare during days 11-14): a no-sign-up demo board, working Free-plan sign-up under one minute, the repo public, a 3-minute screen recording of the loop, and Aden able to answer comments for 6-8 hours. Do not post at a time Aden cannot reply. HN rule: never ask anyone to upvote.
Title options (HN titles should be plain and specific, no hype; limit about 80 characters):
1. `Show HN: YouAsked – In-app feature requests that tell users when you ship`
2. `Show HN: A commit message ("closes YA-12") tells everyone who asked their request shipped`
3. `Show HN: Feature voting inside your React Native/Next app, readable by Claude Code`
4. `Show HN: I built a Canny alternative with a free tier, MIT SDKs and an MCP server`
Recommendation: option 2 for the story, option 1 as fallback (clearest). In the first comment: who you are, why (Graiden users asked for features and never heard back), what is rough, licence (SDKs MIT, server FSL source-available, not OSI open source), pricing in one sentence, and the specific thing you want feedback on.
Claude prepares: first comment, answers to expected questions (why not Canny, licensing, privacy, how duplicate detection works, pricing), and a status check every hour on the day.

### Days 9-10 (Wed 30 - Thu 31 Dec): X and IH
Aden (15 min a day): post short demos, not announcements. One thread: "I let Claude Code ship my users' feature requests" with the 30-45 s video from `launch-plan.md`. Post the real numbers each day ("day 9: 7 apps live, 14 requests"). One Indie Hackers post framed as a lesson.
Claude: video via Remotion (already planned, no AI-video spend), thread text, and daily number cards.

### Days 11-13 (Fri 1 - Sun 3 Jan): close the loop with the first users
Aden: ask each live user for one thing (a quote, a "feedback" request via their own widget, a public board link). Ship at least one request someone really made, and let the "you asked, it's live" email/card fire. This is the first proof post. Claude drafts the case-study text; Aden approves and any reply to a real user is shown to him first.

### Day 14 (Mon 4 Jan): review
Compare metrics (below) against "working" thresholds; decide whether to schedule Product Hunt (target Tue 2026-01-19 or later) and which of Reddit/HN/directories to repeat.

---

## 5. Metrics and what "working" means after 14 days

Put a source in the sign-up flow ("where did you hear about us") and tag all links: `?ref=hn`, `?ref=reddit-sideproject`, `?ref=x`, `?ref=badge`, `?ref=mcp`, `?ref=altto`. PostHog warns UTMs alone misattribute.

| Channel | Track | "Working" at 14 days | Red flag |
|---|---|---|---|
| Hand recruiting | messages sent, replies, installs, live apps, first request received | 20-30 contacted per week; 40% reply; 10+ sign-ups; 5 live apps with at least 1 real end-user request each | 0 replies after 40 messages: the pitch is wrong, rewrite before any public launch |
| Directories and MCP | referral visits, sign-ups with `ref`, registry listing approved | listings live; 20-100 visits each; 1-5 sign-ups total | nothing indexed after 7 days |
| Comparison pages | impressions and clicks in Search Console, AlternativeTo page views | pages indexed; first impressions on "X alternative" queries | not indexed (re-ping IndexNow) |
| Show HN | points, comments, visitors, sign-ups, installs | any front page: hundreds of visitors, 10-40 sign-ups; no front page (most likely): 5-20 points and good comments are still useful feedback | sign-up wall complaints; no-demo complaints |
| Reddit | upvotes, comments, removals, sign-ups | 1 post positive and not removed; 2-10 sign-ups | removal or ban: stop that sub |
| X / IH | profile visits, replies from builders, sign-ups | 3-5 builder replies a week; a few sign-ups | follower count rising with 0 sign-ups (audience is not the market) |
| Badge | impressions of the badge (widget loads on free apps), clicks, sign-ups from `ref=badge` | not meaningful in 14 days; just confirm it records | broken link or no tracking |
| Overall | activation (sign-up to first widget loaded to first real request), 7-day retention of live apps, paid conversions | 10+ sign-ups, 5+ live, 1+ unprompted quote. First paying customer is a bonus, not required. | sign-ups but 0 installs: onboarding problem |

A realistic bar for 14 days from 0: tens of sign-ups, single digits of live apps, 0-2 paid. Anything higher is a bonus and should not be used for forecasting.

---

## 6. What not to do

- Do not call YouAsked "open source" anywhere. SDKs and MCP package are MIT; the server is FSL-1.1-MIT source-available. HN and AlternativeTo readers will check.
- Do not post to Show HN, PH or Reddit with a sign-up wall or an empty product. Do not ask anyone to upvote (HN and PH both forbid it).
- Do not launch on Product Hunt first, at 0 users. Featurebase's first PH/IH/Reddit launch "sucked"; Tally's worked with an audience and a free tier.
- Do not cross-post identical text to many subreddits, or reply with links to people who did not ask.
- Do not message real users or commenters without showing the text to Aden first (his standing rule).
- Do not pay for sponsorships, directory boosts, or "launch" services (PostHog: most sponsorships fail; mcp.so $69, SaaSHub $99/mo, Glama $49/mo are not worth it at $0).
- Do not spend more time on llms.txt or AI-SEO tricks; two large studies found no effect on citations. Good docs, an honest npm README and being in the registries is enough.
- Do not mistake build-in-public followers or positive Reddit comments for demand. Count live apps and real requests.
- Do not cite Typeform/Calendly badge percentages or Hotmail's "12M in 18 months" as fact; neither has a primary source here.
- Do not raise or cut prices during the first month on a hunch. Featurebase's price increase did not reduce sign-ups, so there is room later, but the free tier plus the badge is the current experiment.
- Do not skip the Christmas week problem: low developer attention, posts get buried.

---

## 7. Open items for Aden

1. Is there a no-sign-up demo board for Show HN? If not, build one before Day 14.
2. Confirm which Free-plan limits the copy should state (1 app, badge on public board and widget).
3. Decide if the Show HN waits for Tue 5 Jan or goes Tue 29 Dec (lower odds, holiday week).
4. Reddit: Aden reads each sub's rules before posting; this document did not clear any.
