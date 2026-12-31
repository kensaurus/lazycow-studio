// The automatic swap's rules (server/swap.mjs): which bookings still need one, which goes next, and that only a
// success counts while a failing booking waits and then stops instead of being tried forever.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { bookedBeforeNewWords, classify, changedAt, CHANGE_STAMPS, pickNext, noteStart, noteResult, MAX_TRIES, YT_PER_DAY } from "../server/swap.mjs";

const NOW = Date.parse("2026-11-10T12:00:00Z");
const reel = { wordsAt: "2026-11-10T09:00:00Z" };
const local = (t) => new Date(t).toLocaleString("sv-SE");  // the log's own stamp: this computer's time, no offset
const booking = (o = {}) => ({ id: 1, slug: "a", network: "tiktok", status: "scheduled", created: local("2026-11-09T10:00:00Z"), at: "2026-11-20T19:00:00+09:00", ...o });

test("which bookings still need a swap, and why not yet", () => {
  const ctx = { needsReview: false, busy: false, now: NOW };
  assert.equal(classify(booking(), reel, ctx), "ready");
  assert.equal(classify(booking({ at: "2026-11-09T19:00:00+09:00" }), reel, ctx), null, "already past: out, not 'soon'");
  assert.equal(classify(booking({ at: new Date(NOW + 10 * 60e3).toISOString() }), reel, ctx), "soon");
  assert.equal(classify(booking({ created: local("2026-11-10T10:00:00Z") }), reel, ctx), null, "booked after the new words");
  assert.equal(classify(booking({ status: "queued" }), reel, ctx), null, "the studio sends it from the newest render");
  assert.equal(classify(booking({ network: "line-oa" }), reel, ctx), "elsewhere"); assert.equal(classify(booking({ network: "x" }), reel, ctx), "elsewhere", "nothing is deleted on X's website");
  assert.equal(classify(booking(), reel, { ...ctx, needsReview: true }), "review");
  assert.equal(classify(booking(), { ...reel, wordsPending: true }, ctx), "rendering");
  assert.equal(classify(booking(), { ...reel, picturesPending: true }, ctx), "rendering");
  assert.equal(classify(booking(), reel, { ...ctx, fails: { 1: { n: MAX_TRIES } } }), "failed");
});

test("a reel whose sound was fixed after a booking swaps it too; words or sound, the later one counts", () => {
  const ctx = { needsReview: false, busy: false, now: NOW };
  assert.equal(classify(booking(), { soundAt: "2026-11-10T09:00:00Z" }, ctx), "ready", "sound fixed after the booking");
  assert.equal(classify(booking(), { soundAt: "2026-11-08T09:00:00Z" }, ctx), null, "fixed before the booking: it already holds the fixed sound");
  assert.equal(classify(booking(), { wordsAt: "2026-11-08T09:00:00Z", soundAt: "2026-11-10T09:00:00Z" }, ctx), "ready");
  assert.equal(classify(booking(), {}, ctx), null, "nothing changed");
  assert.equal(classify(booking(), { versionAt: "2026-11-10T09:00:00Z" }, ctx), "ready", "a person chose a better version after the booking");
  // 2 Dec 2026: ex-onsen-heights got a new opening picture after its YouTube booking; the old video stayed booked.
  assert.equal(classify(booking(), { scriptAt: "2026-11-10T18:00:00+09:00" }, ctx), "ready", "an explainer's script changed after the booking");
  assert.equal(classify(booking(), { scriptAt: "2026-11-09T18:00:00+09:00" }, ctx), null, "changed before the booking: it holds the new render");
  assert.equal(changedAt({ wordsAt: "2026-11-08T09:00:00Z", scriptAt: "2026-11-10T09:00:00Z" }), Date.parse("2026-11-10T09:00:00Z"), "the later stamp counts");
  assert.equal(changedAt({}), 0);
});

test("only a success counts; a failure waits, then stops after the last try", () => {
  const s = { yt: 0, done: 0 };
  const b = { id: 7, slug: "a", network: "tiktok", why: "ready" };
  noteStart(s, b, NOW); noteResult(s, b, false, NOW, "the helper stopped");
  assert.equal(s.done, 0);
  assert.equal(pickNext([b], s, NOW + 5 * 60e3), null, "waits after a failure");
  assert.equal(pickNext([b], s, NOW + 11 * 60e3), b, "tried again after the wait");
  noteResult(s, b, false, NOW + 11 * 60e3, "again");
  assert.equal(pickNext([b], s, NOW + 30 * 60e3), null, "the second wait is longer");
  noteResult(s, b, false, NOW + 2 * 3600e3, "third");
  assert.equal(s.fails[7].n, MAX_TRIES); assert.equal(s.fails[7].next, null);
  assert.equal(classify(booking({ id: 7 }), reel, { now: NOW, fails: s.fails }), "failed", "stopped: listed, never picked");
  const ok = { id: 8, slug: "b", network: "tiktok", why: "ready" };
  noteStart(s, ok, NOW); noteResult(s, ok, true, NOW);
  assert.equal(s.done, 1); assert.equal(s.fails[8], undefined);
});

test("YouTube's allowance is spent when an upload starts and caps the day", () => {
  const s = { yt: 0 };
  const yt = { id: 3, slug: "c", network: "youtube", why: "ready" }, x = { id: 4, slug: "d", network: "tiktok", why: "ready" };
  for (let i = 0; i < YT_PER_DAY; i++) noteStart(s, yt, NOW);
  assert.equal(s.yt, YT_PER_DAY);
  assert.equal(pickNext([yt, x], s, NOW), x, "YouTube is skipped once the day's allowance is used");
});

test("a post booked before its reel got new words cannot be proved missing by the new words (aerial-1108, 14 Nov)", () => {
  assert.equal(bookedBeforeNewWords(booking(), reel), true, "booked 9 Nov, new words 10 Nov");
  assert.equal(bookedBeforeNewWords(booking({ created: local("2026-11-10T10:00:00Z") }), reel), false, "booked after the new words");
  assert.equal(bookedBeforeNewWords(booking(), {}), false, "words never changed");
  assert.equal(bookedBeforeNewWords(undefined, reel), false, "a row the log no longer has");
});

test("the Posting page's Replace line reads the same change stamps as the automatic swap", () => {
  const ui = readFileSync(new URL("../server/ui/js/18-editor.js", import.meta.url), "utf8");
  const body = ui.slice(ui.indexOf("function staleBooking("), ui.indexOf("function staleLine("));
  assert.ok(body.length > 0);
  for (const k of CHANGE_STAMPS) assert.ok(body.includes(`"${k}"`), `staleBooking reads ${k}`);
});

test("a change an hour after the booking counts, in any time zone", () => {
  assert.equal(classify(booking({ created: local("2026-11-10T08:00:00Z") }), reel, { needsReview: false, busy: false, now: NOW }), "ready");
  assert.equal(classify(booking({ created: local("2026-11-10T09:30:00Z") }), reel, { needsReview: false, busy: false, now: NOW }), null);
});

test("a person's approval swaps a booking whose video was made again with the same words, also with the automatic swap off", () => {
  const ctx = { needsReview: false, busy: false, now: NOW }, again = { updated: Date.parse("2026-11-10T09:00:00Z") / 1000 };
  assert.equal(classify(booking(), again, ctx), null, "nothing says that it changed: left alone by itself");
  assert.equal(classify(booking(), again, { ...ctx, asked: { 1: "now" } }), "ready");
  assert.equal(classify(booking(), again, { ...ctx, asked: { 1: "now" }, needsReview: true }), "review", "a yes taken back stops it");
  assert.equal(classify(booking({ created: local("2026-11-10T10:00:00Z") }), again, { ...ctx, asked: { 1: "now" } }), null, "booked with this very video");
  const own = { id: 2, network: "tiktok", why: "ready" }, mine = { id: 1, network: "tiktok", why: "ready" }, s = { on: false, asked: { 1: "now" } };
  assert.equal(pickNext([own, mine], s, NOW), mine); assert.equal(pickNext([own], s, NOW), null); assert.equal(pickNext([own], { on: true }, NOW), own);
  noteResult(s, mine, false, NOW, "x"); assert.ok(s.asked[1], "a failed one is still wanted");
  noteResult(s, mine, true, NOW); assert.deepEqual(s.asked, {});
});
