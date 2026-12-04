// Run with: npx tsx apps/api/test/reply-email.test.ts
// Reply emails: personal when we know who replied, the person's latest message for context, reply by
// email when the app has an inbox, a button when the app has a link, and no spaced capitals.
import assert from "node:assert/strict";
import { composeReply } from "../src/mail";
import { endsWithSignature, opensWithGreeting, replierName } from "../src/lib";

const base = { app: "Keep This Day", title: "How do I prevent plus ones?", body: "Good question.\n\nAden", first: "Yusra", wrote: "Also, how do I see it in the count?", images: [], unsubscribe: "https://api.youasked.dev/v1/unsubscribe?token=x" };

const full = composeReply({ ...base, who: "Aden", replyTo: "keep-this-day-abc+r14@in.youasked.dev", appUrl: "https://keepthisday.com/host" });
assert.equal(full.subject, 'Aden replied to "How do I prevent plus ones?"');
assert.equal(full.fromName, "Aden from Keep This Day");
assert.match(full.html, /Aden from Keep This Day replied\./);
assert.match(full.html, /You wrote/);
assert.match(full.html, /how do I see it in the count\?/);
assert.match(full.html, /Aden’s reply/);
assert.match(full.html, /Reply to this email to answer Aden\./);
assert.match(full.html, /href="https:\/\/keepthisday\.com\/host"/);
assert.match(full.html, /Open Keep This Day/);
assert.doesNotMatch(full.html, /text-transform:uppercase/);
assert.match(full.text, /Reply to this email to answer Aden\./);
assert.match(full.text, /Open Keep This Day: https:\/\/keepthisday\.com\/host/);

const plain = composeReply({ ...base, who: null, replyTo: null, appUrl: null });
assert.equal(plain.subject, 'Keep This Day replied to "How do I prevent plus ones?"');
assert.equal(plain.fromName, "Keep This Day via YouAsked");
assert.match(plain.html, /The Keep This Day team replied\./);
assert.match(plain.html, /You can answer from the feedback sheet in Keep This Day\./);
assert.doesNotMatch(plain.html, /Open Keep This Day/);

// a long message is clipped, and markup in it is escaped
const long = composeReply({ ...base, who: null, replyTo: null, appUrl: null, wrote: "<b>x</b>" + "a".repeat(700) });
assert.match(long.html, /&lt;b&gt;x&lt;\/b&gt;a+…/);

assert.equal(replierName("Aden Teo"), "Aden");
assert.equal(replierName("  Zoë  "), "Zoë");
assert.equal(replierName(""), null);
assert.equal(replierName(null), null);
console.log("reply-email: ok");

// a reply that already greets the person gets no second "Hi <name>," (YA-29: "Hi Kaydee, / Hi Kay,")
const greeted = composeReply({ ...base, body: "Hi Yusra,\n\nGood question.\n\nAden", who: "Aden", replyTo: null, appUrl: null });
assert.doesNotMatch(greeted.text, /^Hi Yusra,\n\nAden from/);
const noName = composeReply({ ...base, body: "Hi Yusra,\n\nGood question.\n\nAden", who: "Aden", replyTo: null, appUrl: null, first: null });
assert.equal(greeted.html, noName.html);
assert.equal(greeted.text, noName.text);
assert.match(full.text, /^Hi Yusra,/);
assert.equal(opensWithGreeting("Hi Kay,\n\nThanks"), true);
assert.equal(opensWithGreeting("  hello!"), true);
assert.equal(opensWithGreeting("Dear Kay"), true);
assert.equal(opensWithGreeting("Highly likely, yes."), false);
assert.equal(opensWithGreeting("Thanks for asking."), false);
assert.equal(endsWithSignature("Yes to both.\n\nAden"), true);
assert.equal(endsWithSignature("Yes.\n\nThanks, Aden"), true);
assert.equal(endsWithSignature("Yes to both, it works today."), false);
assert.equal(endsWithSignature("Here it is:\n\nhttps://keepthisday.com/ai"), false);
console.log("reply-email greeting: ok");
