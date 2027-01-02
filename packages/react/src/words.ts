// Every word the widget shows. English is built in; pass `strings` to <YouAsked> to change or translate any of
// them, and `locale` for dates and plurals. Whatever you leave out stays English.
import { Fragment, createElement, type ReactNode } from "react";

/** {app}, {title}, {n} and so on are filled in by the widget. Keep them in a translation, in any order. */
export const WORDS = {
  // buttons and labels used all over
  back: "Back",
  close: "Close",
  dismiss: "Dismiss",
  send: "Send",
  reply: "Reply",
  replyPlaceholder: "Reply…",
  message: "Message",
  seeAll: "See all",
  seeAllCount: "See all {n}",
  loading: "Loading",
  someone: "Someone",
  you: "You",
  team: "Team",
  boardTitle: "Feature requests",

  // the start screen
  subtitle: "Ideas, problems and what's new",
  subtitlePrivate: "Messages to the team",
  greeting: "Hey! Got an idea for {app}, or something not working? Tell us here.",
  greetingPrivate: "Hi! Questions, ideas, something not working? Tell us here. Only the {app} team sees what you send.",
  greetingPrivatePerson: "Hi! Questions, ideas, something not working? Tell me here. Only the {app} team sees what you send.",
  greetingTopic: "Let's talk about {topic}. What's missing, or what bugs you?",
  placeholder: "An idea, or what's not working…",
  placeholderPrivate: "Message the team…",
  placeholderTopic: "What would make {topic} better?",
  askLabel: "Tell us an idea or a problem",
  askLabelPrivate: "Message the team",
  popular: "Popular right now",
  recentlyShipped: "Recently shipped",
  all: "All",
  similar: "Sounds like one of these. Vote instead?",
  posting: "Posting",
  posted: "Got it. {title} is on the board, where others can see it too. We'll tell you right here when there's news.",
  postedPrivate: "Sent. Only the {app} team can see it, and they'll reply right here.",
  viewRequest: "View request",
  openConversation: "Open conversation",
  seeOthers: "See what others asked for",
  creditMe: "Credit me when it ships",
  madeWith: "Feedback by YouAsked",

  // private conversations
  conversations: "Your conversations",
  private: "Private",
  privateNote: "Private. Only the {app} team sees your messages.",
  privateNoteYours: "Private. Only you and the {app} team can see these.",
  privateNoteReply: "Only the {app} team can see this. They'll reply right here.",
  newReply: "New reply",
  newMessage: "New message",
  emptyPrivate: "Messages you send to the {app} team show up here, with their replies.",

  // the board and one request
  yours: "Yours",
  sortBy: "Sort requests",
  tabTop: "Top",
  tabNew: "New",
  tabShipped: "Shipped",
  emptyShipped: "Nothing shipped yet",
  emptyShippedText: "Requests show up here once they're live.",
  emptyBoard: "No requests yet",
  emptyBoardText: "Tell us what you'd like next. Others can vote on it.",
  emptyPopular: "No requests yet. Yours could be the first.",
  emptyOpen: "No open requests",
  emptyOpenText: "See what's shipped, or ask for something new.",
  request: "Request a feature",
  yourRequests: "Your requests",
  emptyYours: "Nothing yet",
  emptyYoursText: "Requests you post or vote on show up here, with their status.",
  upvote: "Upvote",
  voted: "Voted",
  voteLabel: "Upvote: {title}. {votes}",
  unvoteLabel: "Remove vote: {title}. {votes}",
  votes_one: "{n} vote",
  votes_other: "{n} votes",
  youAsked: "You asked",
  statusPlanned: "Planned",
  statusInProgress: "In progress",
  statusShipped: "Shipped",
  statusDeclined: "Not planned",
  statusClosed: "Closed",
  statusPending: "Awaiting approval",
  removed: "This request was removed.",
  tryEarly: "Try it early",
  tryEarlyOff: "Get access before everyone else",
  tryEarlyOn: "You're on the list. We'll let you in first.",
  alsoReddit: "Also asked on Reddit.",
  alsoAppStore: "Also asked in App Store reviews.",
  youAskedNote: "You asked for this. We'll tell you here when it ships.",
  conversation: "Conversation",
  noMessages: "No messages yet. Add details or ask a question below.",
  creditThanks: "Thanks to {name} for asking.",
  deleteRequest: "Delete my request",
  deleteRequestConfirm: "Delete this request? This can't be undone.",
  deleteMessage: "Delete this message",
  deleteMessageConfirm: "Delete this message? This can't be undone.",
  delete: "Delete",
  deleting: "Deleting…",
  keepIt: "Keep it",

  // replies, "it's live" and "is it working now?"
  replyAbout: "New reply about",
  repliedAbout: "{app} replied about {title}",
  pictures_one: "{n} picture",
  pictures_other: "{n} pictures",
  sentPictures_one: "Sent you a picture.",
  sentPictures_other: "Sent you {n} pictures.",
  later: "Later",
  youAskedFor: "You asked for",
  live: "It's live",
  liveNotice: "You asked for {title}.",
  liveCard: "You asked for {title}. It's live.",
  thanksForAsking: "Thanks for asking.",
  seeIt: "See it",
  nice: "Nice",
  fixedKicker: "We think this is fixed",
  workingNow: "Is it working now?",
  youToldUs: "You told us: “{title}”",
  working: "Working now",
  stuck: "Still stuck",
  stuckTitle: "Sorry. What do you see now?",
  stuckPlaceholder: "What happened? (optional)",
  workingThanks: "Great, thanks for telling us.",
  stuckThanks: "Thanks. We'll look again and reply here.",

  // what's new
  whatsNew: "What's new",
  whatsNewCount_one: "{n} thing shipped since your last visit",
  whatsNewCount_other: "{n} things shipped since your last visit",
  whatsNewYours: "Including something you asked for",
  seeWhatsNew: "See what's new",
  notNow: "Not now",
  newsYou: "You asked for this",
  newsThanks: "That one was yours. Thanks for asking.",

  // pictures and "Show us"
  attach: "Attach an image",
  toSend: "Images to send",
  removeImage: "Remove image {n}",
  imageN: "Image {n}",
  yourImage: "Your image",
  imageFrom: "Image from {app}",
  openFull: "{image} {n}, open full size",
  screenshot: "Screenshot",
  screenshotN: "Screenshot {n}",
  screenshots: "Screenshots",
  yourScreenshot: "Your screenshot",
  screenshotOfRequest: "Screenshot attached to this request",
  removeScreenshot: "Remove screenshot",
  removeScreenshotN: "Remove screenshot {n}",
  showUs: "Show us",
  showUsLabel: "Show us what you mean",
  showUsFind: "Go to what you want to show us, then capture it.",
  showUsDrag: "Drag to move",
  showUsHint: "Drag to circle what you mean, or press Done for the whole screen",
  showUsMore: "Add another, or press Done",
  showUsFull: "That's enough boxes. Press Done.",
  showUsFailed: "Couldn't capture this page. Try again, or cancel.",
  captureFailed: "Couldn't capture this page. You can still describe it in words.",
  capture: "Capture",
  capturing: "Capturing…",
  undo: "Undo",
  cancel: "Cancel",
  done: "Done",

  // the corner message
  hello: "Hey! Got an idea for {app}, or something not working? Tell us here.",
  helloPerson: "Hey! Got an idea for {app}, or something not working? Tell me here.",
  messageFrom: "Message from {name}: {text}. Reply",
  replyTo: "Reply to {name}…",

  // the pieces you place in your own pages
  cardTitle: "Shape what's next",
  cardText: "Vote on ideas or suggest your own",
  cardTitlePrivate: "Message the {app} team",
  cardTextPrivate: "Questions, ideas or bugs. Only the team sees it.",
  suggest: "Suggest an idea",
  sendMessage: "Send a message",
  rowText: "Vote on what we build next",
  rowTextPrivate: "Questions, ideas or bugs",
  wantMore: "Want more from {topic}?",
  cantFind: "Can't find “{query}”?",
  cantFindIt: "Can't find it?",
  askForIt: "Ask for it",

  // when something goes wrong
  errorIdentity: "We couldn't confirm who you are. Refresh the page and try again.",
  errorSlowDown: "That's a lot of requests in an hour. Try again a bit later.",
  errorSpam: "That looks like spam, so we didn't post it. Reword it and try again.",
  errorTooShort: "Add a few more words so others know what you mean.",
  errorNetwork: "Couldn't reach the server. Check your connection and try again.",
  errorOther: "Something went wrong. Try again.",
  errorImageType: "Use a PNG, JPEG or WebP image.",
  errorImageSize: "Images can be up to 2 MB each.",

  justNow: "just now",
};

type Key = keyof typeof WORDS;
type CountKey = Key extends infer K ? (K extends `${infer Base}_other` ? Base : never) : never;
/** Your words. Languages with more plural forms can add them too, like `votes_few`. */
export type Strings = Partial<Record<Key | `${CountKey}_${"zero" | "two" | "few" | "many"}`, string>>;

type Vars = Record<string, string | number>;
const fill = (text: string, vars?: Vars) => (vars ? text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all)) : text);

const ERRORS: Record<string, Key> = {
  signature_required: "errorIdentity",
  bad_signature: "errorIdentity",
  slow_down: "errorSlowDown",
  looks_like_spam: "errorSpam",
  title_too_short: "errorTooShort",
  network: "errorNetwork",
  too_large: "errorImageSize",
  bad_image: "errorImageType",
};

export type Say = ReturnType<typeof createWords>;

export function createWords(strings: Strings = {}, locale?: string) {
  const own = strings as Record<string, string | undefined>;
  const raw = (key: string) => own[key] || (WORDS as Record<string, string>)[key] || "";
  let plural: Intl.PluralRules | null = null;
  let relative: Intl.RelativeTimeFormat | null = null;
  // A locale the browser doesn't know falls back to English rather than breaking the page.
  try {
    plural = new Intl.PluralRules(locale || "en");
    if (locale && !/^en\b/i.test(locale)) relative = new Intl.RelativeTimeFormat(locale, { style: "narrow", numeric: "always" });
  } catch {
    locale = undefined;
  }

  const say = (key: Key, vars?: Vars) => fill(raw(key), vars);

  return Object.assign(say, {
    /** The right plural form, with {n} filled in. */
    count(key: CountKey, n: number) {
      const form = `${key}_${plural?.select(n) ?? (n === 1 ? "one" : "other")}`;
      return fill(raw(form) || raw(`${key}_other`), { n });
    },
    /** Like say, but the filled-in parts can be elements, e.g. a bold title. */
    rich(key: Key, vars: Record<string, ReactNode>): ReactNode {
      return raw(key)
        .split(/(\{\w+\})/)
        .map((part, i) => {
          const name = /^\{(\w+)\}$/.exec(part)?.[1];
          return createElement(Fragment, { key: i }, name && name in vars ? vars[name] : part);
        });
    },
    /** The server's own sentence is English, so your words for that error win over it. */
    error(code: string | null, detail?: string) {
      const key = ERRORS[code ?? ""] ?? "errorOther";
      return own[key] || detail || raw(key);
    },
    ago(t: number) {
      const s = Math.max(0, Math.round((Date.now() - t) / 1000));
      if (s < 60) return raw("justNow");
      const m = Math.round(s / 60);
      const h = Math.round(m / 60);
      const d = Math.round(h / 24);
      if (d >= 30) return new Date(t).toLocaleDateString(locale, { month: "short", day: "numeric" });
      const [n, unit] = m < 60 ? ([m, "minute"] as const) : h < 24 ? ([h, "hour"] as const) : ([d, "day"] as const);
      return relative ? relative.format(-n, unit) : `${n}${unit[0]} ago`;
    },
  });
}
