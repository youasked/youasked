// Run from apps/dashboard: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { lastVisit, startOfYesterday, whoCame } from "../src/quiet";

const now = new Date(2027, 0, 2, 9, 30);
const long = { liveSince: new Date(2026, 11, 20).getTime(), last: null, message: false };

test("nobody, one, many and a lot", () => {
  assert.equal(whoCame("TipSplit", { ...long, people: 0 }, now), "Nobody has opened TipSplit since yesterday");
  assert.equal(whoCame("TipSplit", { ...long, people: 1 }, now), "1 person opened TipSplit since yesterday");
  assert.equal(whoCame("TipSplit", { ...long, people: 14 }, now), "14 people opened TipSplit since yesterday");
  assert.equal(whoCame("TipSplit", { ...long, people: 1234 }, now), "1,234 people opened TipSplit since yesterday");
});

test("the day it goes live there's no yesterday to speak of, and before that there's nothing to say", () => {
  assert.equal(whoCame("TipSplit", { people: 3, liveSince: new Date(2027, 0, 2, 0, 5).getTime(), last: null, message: false }, now), "3 people opened TipSplit today");
  assert.equal(whoCame("TipSplit", { people: 3, liveSince: new Date(2027, 0, 1, 23, 55).getTime(), last: null, message: false }, now), "3 people opened TipSplit since yesterday");
  assert.equal(whoCame("TipSplit", { people: 0, liveSince: null, last: null, message: false }, now), null);
});

test("yesterday starts at midnight where the maker is, also over a clock change", () => {
  const was = process.env.TZ;
  const at = (tz: string, iso: string) => { process.env.TZ = tz; return new Date(startOfYesterday(new Date(iso))).toISOString(); };
  try {
    assert.equal(at("Asia/Singapore", "2027-01-02T01:00:00Z"), "2026-12-31T16:00:00.000Z");
    assert.equal(at("America/Los_Angeles", "2027-01-02T01:00:00Z"), "2026-12-31T08:00:00.000Z");
    // The night the clocks go back is 25 hours long.
    assert.equal(at("America/New_York", "2026-11-02T15:00:00Z"), "2026-11-01T04:00:00.000Z");
  } finally {
    if (was === undefined) delete process.env.TZ; else process.env.TZ = was;
  }
});

test("the last visit, when there was one", () => {
  assert.equal(lastVisit({ ...long, people: 0, last: new Date(2026, 11, 30, 12).getTime() }, "en-US"), "The last visit was on December 30. ");
  assert.equal(lastVisit({ ...long, people: 0 }), "");
});
