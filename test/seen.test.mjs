/* What a network's viewers have seen (24 Dec 2026): a reel that repeats too much there, or is out of season, is not booked. */
import test from "node:test";
import assert from "node:assert/strict";
import { planWeek, seenAgain, outOfSeason, themeClash } from "../server/helper.mjs";

const seen = {
  window: 60, max: 0.55, footageWeight: 0.7, edge: 21,
  shots: { old: [["a.mp4", 4], ["b.mp4", 4]], twin: [["a2.mp4", 6], ["c.mp4", 2]], fresh: [["d.mp4", 4], ["a.mp4", 2]], leaves: [["e.mp4", 4]] },
  alike: { "a.mp4": ["a2.mp4"], "a2.mp4": ["a.mp4"] },
  lines: { old: [0, 1], twin: [0, 2], fresh: [3] }, season: { leaves: "autumn" },
};
const reel = (slug, headline) => ({ slug, headline, networks: ["youtube", "x"] });
const now = Date.parse("2027-01-04T01:00:00+09:00");
const plan = (o) => planWeek({ networks: ["youtube"], limits: { youtube: 60, x: 30 }, explainerSlot: false, days: 1, start: "2027-01-05", now, seen, ...o });
const sent = { slug: "old", network: "youtube", status: "posted", at: "2026-12-20T19:00:00+09:00" };

test("a shot that looks like one already shown counts as seen, under another file name too", () => {
  assert.deepEqual(seenAgain("twin", ["old"], seen), { footage: 0.75, lines: 0.5, share: 0.7 * 0.75 + 0.3 * 0.5 });
  assert.equal(seenAgain("fresh", [], seen).share, 0);
  assert.equal(seenAgain("old", ["old"], seen).share, 0, "a reel is not compared with itself");
});

test("a reel that repeats what the network showed is not booked there, and the plan says which and how much", () => {
  const r = plan({ reels: [reel("twin", "Two")], posts: [sent] });
  assert.deepEqual(r.plan, []);
  assert.match(r.skipped[0].why, /twin, is 68% seen within 60 days \(at most 55%\)/);
  assert.equal(r.skipped[0].repeats, true);
  // Another network's viewers did not see it, nor did this one's more than 60 days ago; and without the data nothing is refused.
  assert.equal(plan({ reels: [reel("twin", "Two")], posts: [{ ...sent, network: "x" }] }).plan.length, 1);
  assert.equal(plan({ reels: [reel("twin", "Two")], posts: [{ ...sent, at: "2026-10-20T19:00:00+09:00" }] }).plan.length, 1);
  assert.equal(plan({ reels: [reel("twin", "Two")], posts: [sent], seen: null }).plan.length, 1);
});

test("the new one goes out instead, and two that look alike are not booked in one plan", () => {
  assert.equal(plan({ reels: [reel("twin", "Two"), reel("fresh", "Three")], posts: [sent] }).plan[0].slug, "fresh");
  const two = plan({ reels: [reel("old", "One"), reel("twin", "Two")], posts: [], days: 5 });
  assert.deepEqual(two.plan.map((p) => p.slug), ["old"]);
});

test("an autumn reel is not booked in January; its season has three weeks on either side", () => {
  const r = plan({ reels: [reel("leaves", "Red")], posts: [] });
  assert.deepEqual(r.plan, []);
  assert.match(r.skipped[0].why, /out of season: leaves shows autumn/);
  for (const [season, day, out] of [["autumn", "2026-12-20", false], ["autumn", "2026-12-23", true], ["autumn", "2026-08-12", false], ["winter", "2027-01-05", false],
    ["winter", "2027-03-20", false], ["winter", "2027-06-01", true], ["winter", "2026-11-12", false], ["mixed", "2027-01-05", false]]) assert.equal(outOfSeason(season, day), out, `${season} ${day}`);
});

test("reels about events are not one theme: two of them may follow each other, two of a theme may not", () => {
  assert.equal(themeClash("ev-pizza", [["2027-01-04", "ev-snow"]], "2027-01-05", 3), false);
  assert.equal(themeClash("ev-pizza", [["2027-01-04", "ev-pizza"]], "2027-01-05", 3), true);
  assert.equal(themeClash("day-0105", [["2027-01-04", "day-0104"]], "2027-01-05", 3), true);
});
