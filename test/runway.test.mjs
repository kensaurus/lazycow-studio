/**
 * FILE: test/runway.test.mjs
 * PURPOSE: Post says which coming days have no post, how many approved videos have no day and why (js/72-runway.js), and
 *          nothing is booked before a person's press: the proposal comes from the preview, which books nothing.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const js = read("server/ui/js/72-runway.js"), posting = read("server/ui/js/07-posting.js");
const pure = js.slice(js.indexOf("function rwRunway"), js.indexOf("let RW = null"));
const { rwRunway, rwReasons, rwTiles } = new Function(`${pure}\nreturn { rwRunway, rwReasons, rwTiles };`)();
const on = (...days) => days.map((day, i) => ({ day, slug: `v${i}` }));

test("the first empty day is the first one with no post, today included", () => {
  const v = rwRunway(on("2026-12-02", "2026-12-03", "2026-12-05"), "2026-12-02");
  assert.equal(v.gap, "2026-12-04"); assert.equal(v.last, "2026-12-05"); assert.equal(v.videos, 3);
  assert.equal(v.soon[0], "2026-12-04"); assert.equal(v.soon.length, 11, "14 days, three of them taken");
  assert.equal(rwRunway(on("2026-12-03"), "2026-12-02").gap, "2026-12-02");
});

test("late in the evening today is no longer a day to fill; a post that went out today still counts", () => {
  assert.equal(rwRunway(on("2026-12-03"), "2026-12-02", true).gap, "2026-12-04");
  assert.equal(rwRunway(on("2026-12-02", "2026-12-03"), "2026-12-02", true).gap, "2026-12-04");
});

test("eight weeks from this Monday, over the turn of the year, and the days gone by are marked", () => {
  const v = rwRunway(on("2027-01-01"), "2026-12-30");
  assert.equal(v.weeks.length, 8); assert.equal(v.weeks[0][0].d, "2026-12-28"); assert.equal(v.weeks[7][6].d, "2027-02-21");
  assert.deepEqual(v.weeks[0].map((x) => (x.past ? "-" : x.n)), ["-", "-", 0, 0, 1, 0, 0]);
});

test("nothing booked: every day is empty and there is no last day", () => {
  const v = rwRunway([], "2026-12-30"); assert.equal(v.last, ""); assert.equal(v.soon.length, 14); assert.equal(v.videos, 0);
});

test("two posts of one video on one day are one video", () => {
  const v = rwRunway([{ day: "2026-12-30", slug: "a" }, { day: "2026-12-30", slug: "a" }, { day: "2026-12-30", slug: "b" }], "2026-12-30");
  assert.equal(v.weeks[0][2].n, 2);
});

test("why a video has no day: its season, no network for it, a repeat, or no free place", () => {
  const pool = [{ slug: "snow" }, { slug: "long" }, { slug: "same" }, { slug: "next" }, { slug: "quiet" }];
  const fits = (r, n) => ({ snow: ["youtube"], long: [], same: ["youtube", "facebook"], next: ["facebook"], quiet: ["tiktok"] })[r.slug].includes(n);
  const skipped = [{ network: "youtube", repeats: true, why: "every approved reel left repeats what YouTube showed" }, { network: "facebook", why: "Facebook posts every other day" }, { network: "tiktok", stalled: true, why: "paused" }];
  const w = rwReasons(pool, { skipped, nets: ["youtube", "facebook", "tiktok"], fits, off: (r) => r.slug === "snow" });
  const names = Object.fromEntries(Object.entries(w).map(([k, xs]) => [k, xs.map((r) => r.slug)]));
  assert.deepEqual(names, { season: ["snow"], net: ["long", "quiet"], repeat: ["same"], full: ["next"] });
});

test("the planner still says 'no approved reel' and 'repeats' the way this page reads them", () => {
  const helper = read("server/helper.mjs");
  assert.match(helper, /why: `no approved reel left/); assert.match(helper, /repeats: true, why:/);
});

test("the proposal: one picture per video and day, the earliest first, and only the empty days when asked", () => {
  const plan = [{ slug: "b", network: "facebook", day: "2026-12-04", at: "2026-12-04T12:00+09:00" }, { slug: "a", network: "youtube", day: "2026-12-03", at: "2026-12-03T19:00+09:00" }, { slug: "a", network: "bluesky", day: "2026-12-03", at: "2026-12-03T12:00+09:00" }];
  const t = rwTiles(plan);
  assert.deepEqual(t.map((x) => [x.slug, x.at.slice(11, 16), x.posts.length]), [["a", "12:00", 2], ["b", "12:00", 1]]);
  assert.deepEqual(rwTiles(plan, ["2026-12-04"]).map((x) => x.slug), ["b"]);
});

test("nothing is booked before the press: only rwBook books, and only the button calls it", () => {
  assert.match(js, /what: "preview"/); assert.doesNotMatch(js, /what: "plan"/);
  assert.equal(js.match(/planBook\(/g).length, 1); assert.equal(js.match(/rwBook\(\)/g).length, 2, "its own definition and the button");
  assert.match(js, /dataset\.rwbook\) return rwBook\(\)/);
});

test("closing the window while it books does not stop the rest", async () => {
  const body = posting.slice(posting.indexOf("async function planBook"), posting.indexOf("const planFailed"));
  const sent = [], waiters = new Map();
  const planBook = new Function("tr", "planPut", "post", "jobWaiters", "reelName", "plainFail", `${body}\nreturn planBook;`)((k) => k, async (x) => { if (x.slug === "bad") throw new Error("no file"); sent.push(x.slug); },
    async (p, b) => { sent.push(b.slug); setImmediate(() => waiters.get(b.slug)({ status: "done" })); }, waiters, String, String);
  const r = await planBook([{ slug: "y", net: "youtube", at: "" }, { slug: "bad", net: "facebook", at: "" }, { slug: "f", net: "facebook", at: "" }], () => {});
  assert.deepEqual(sent, ["f", "y"]); assert.equal(r.ok, 2); assert.deepEqual(r.failed.map((f) => f.why), ["no file"]);
  assert.match(posting, /if \(planner === mine\) renderHome\(true\)/, "a closed window is not written to");
});

test("every line is there in English and Japanese", () => {
  const keys = (l) => [...js.slice(js.indexOf(`Object.assign(I18N.${l}`)).split("\n});")[0].matchAll(/"(rw\.[\w.]+)":/g)].map((m) => m[1]).sort();
  assert.deepEqual(keys("en"), keys("ja"));
});

test("the calendar opens on the month with the coming days", () => {
  const v6 = read("server/ui/js/06-versions.js"), calHome = new Function(`${v6.slice(v6.indexOf("function calHome"), v6.indexOf("\n}", v6.indexOf("function calHome")) + 2)}\nreturn calHome;`)();
  assert.deepEqual(["2026-12-30", "2026-12-28", "2026-12-27", "2027-01-01", "2027-02-28", "2027-03-29"].map(calHome), ["2027-01", "2027-01", "2026-12", "2027-01", "2027-02", "2027-04"]);
});
