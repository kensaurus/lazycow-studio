/** The pasture (server/game.mjs): three small goals a week, counted from what is there; nothing is lost in a quiet week,
 *  an approval earns nothing, and the person's choices are checked before they are kept. */
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { contentsOf } from "../server/contents.mjs";
import { createGame, gameOf, momentOf, mondayOf, planIcs, wall } from "../server/game.mjs";
import { planAlerts } from "../server/notify.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const G = JSON.parse(read("shared/game.json")), TZ = "Asia/Tokyo", NOW = Date.parse("2026-12-23T03:00:00Z");  // a Wednesday, noon in Tokyo
const post = (slug, day, network = "youtube", status = "scheduled") => ({ slug, network, status, at: `${day}T19:00+09:00` });
const reel = (slug, status = "approved") => ({ slug, type: "reel", rendered: true, status, updated: 1766000000 });
const of = ({ clips = 0, reels = [], posts = [], days = {}, kept = {}, apps = [], now = NOW } = {}) =>
  gameOf({ game: G, contents: contentsOf({ overview: { library: { ranch: clips }, reels }, posts, vlogs: [], files: { apps, photos: { n: 0 }, words: { n: 0 }, comments: { n: 0, open: 0 }, versions: { n: 0 } }, now }), posts, days: { clips: {}, made: {}, ...days }, kept, now, tz: TZ });
const goal = (v, id) => v.goals.find((g) => g.id === id);

test("a new project gets three small goals, and none is met", () => {
  const v = of();
  assert.deepEqual(v.goals.map((g) => [g.id, g.n, g.of]), [["film", 0, 3], ["make", 0, 1], ["post", 0, 1]]);
  assert.equal(v.week.start, "2026-12-21"); assert.equal(v.week.end, "2026-12-27"); assert.equal(v.week.left, 5);
  assert.equal(v.all, false); assert.equal(v.busy, 0); assert.equal(v.weeks.length, 12);
  assert.ok(v.items.every((x) => !x.have)); assert.equal(v.say, null, "nothing to nag about before there is anything");
});
test("the week counts what was filmed, first made and goes out, and one video on five networks is one", () => {
  const v = of({ clips: 9, reels: [reel("a"), reel("b")], posts: [post("a", "2026-12-26"), post("a", "2026-12-26", "tiktok"), post("b", "2026-12-28"), post("b", "2026-12-22", "all", "skipped"), post("b", "2026-12-22", "x", "failed")],
    days: { clips: { "2026-12-20": 7, "2026-12-21": 2 }, made: { "2026-12-23": 1 } } });
  assert.deepEqual(v.goals.map((g) => g.n), [2, 1, 1]);
  assert.equal(goal(v, "film").en.line, "1 more clip and this week's filming is done."); assert.equal(goal(v, "film").ja.title, "3本撮る");
  assert.deepEqual(v.say.id, "film"); assert.deepEqual(v.weeks.at(-2), { start: "2026-12-14", clips: 7, made: 0, out: 0, kinds: 1 });
});
test("the day is the audience's: Sunday evening in London is already Monday in Tokyo", () => {
  const v = of({ reels: [reel("a")], posts: [{ slug: "a", network: "x", status: "posted", at: "2026-12-20T16:00:00Z" }] });
  assert.equal(goal(v, "post").n, 1);
  assert.equal(mondayOf("2026-12-27"), "2026-12-21"); assert.equal(mondayOf("2027-01-01"), "2026-12-28");
  assert.equal(new Date(momentOf("2026-07-05", "09:30", "Europe/London")).toISOString(), "2026-07-05T08:30:00.000Z");
  assert.deepEqual(wall(Date.parse("2026-12-31T15:00:00Z"), TZ), { day: "2027-01-01", time: "00:00" });
});
test("older clips brought in this week count, from what the library had when the week began", () => {
  assert.equal(goal(of({ clips: 40, kept: { base: { week: "2026-12-21", clips: 10 } } }), "film").n, 30);
  assert.equal(goal(of({ clips: 40, kept: { base: { week: "2026-12-14", clips: 10 } } }), "film").n, 0, "last week's count is not this week's");
});
test("the goals follow the person's own pace, stay small, and the person has the last word", () => {
  const days = { clips: { "2026-12-01": 40, "2026-12-08": 6, "2026-12-15": 8 }, made: { "2026-12-01": 9, "2026-12-08": 9 } };
  const v = of({ clips: 54, days });
  assert.equal(goal(v, "film").of, 8); assert.equal(goal(v, "make").of, 3, "never more than a small goal by itself");
  assert.equal(goal(of({ clips: 54, days, kept: { sizes: { make: 12 } } }), "make").of, 12);
});
test("a quiet week is a rest: nothing falls, and coming back is welcome", () => {
  const days = { clips: { "2026-11-24": 3 }, made: { "2026-11-24": 1 } }, v = of({ clips: 30, reels: [reel("a")], days });
  assert.equal(v.away, 3); assert.equal(v.say.id, "back"); assert.equal(v.busy, 1); assert.equal(v.totals.weeks, 1);
  assert.ok(v.items.find((x) => x.id === "brown").have, "what was earned stays");
  assert.ok(!/streak|lost|broke/i.test(JSON.stringify([G.goals, G.say]))); assert.equal("streak" in v, false);
});
test("a video counts when there is one to watch, not when it is asked for", () => {
  const p = (made) => ({ places: { "footage/library": { n: 16 }, reels: { n: 1, made }, videos: { n: 0 }, product: { n: 0 }, photos: { n: 0 }, "posting/sent": { n: 0 } } });
  const has = (made) => gameOf({ game: G, contents: p(made), days: { clips: {}, made: {} }, posts: [] }).items.find((x) => x.id === "straw").have;
  assert.deepEqual([has(0), has(1)], [false, true]);
});

test("an approval earns nothing", () => {
  const bare = (v) => JSON.stringify([v.goals, v.items, v.friends, v.totals, v.here]);
  assert.equal(bare(of({ reels: [reel("a", "rendered")] })), bare(of({ reels: [reel("a", "approved")] })));
  assert.ok(!/approv|承認/i.test(JSON.stringify([G.goals, G.say, G.wear, G.friends])));
});
test("a project of app videos is not asked to film", () => {
  const v = of({ apps: [{ name: "a", app: "A", videos: 5, files: 9, newest: null }] });
  assert.deepEqual(v.goals.map((g) => g.id), ["make", "post"]); assert.equal(v.totals.made, 5);
});
test("what is not known is not a goal met or a cheer", () => {
  const v = gameOf({ game: G, contents: null, days: null, posts: null, now: NOW, tz: TZ });
  assert.equal(v.known, false); assert.equal(v.say, null); assert.deepEqual(v.here, []);
});
test("the filming day: ahead, today, passed, and done by the clips themselves", () => {
  const plan = (day, days) => of({ clips: 3, days, kept: { plan: { day, time: "10:00", what: "Bread" } } });
  assert.equal(plan("2026-12-26").plan.state, "ahead"); assert.equal(plan("2026-12-23").say.en, "Filming day! Bread at 10:00.");
  assert.equal(plan("2026-12-22").say.id, "passed"); assert.equal(plan("2026-12-22", { clips: { "2026-12-23": 1 } }).plan.state, "done");
  const at = momentOf("2026-12-26", "10:00", TZ), p = { day: "2026-12-26", time: "10:00", what: "Bread", at };
  assert.equal(new Date(at).toISOString(), "2026-12-26T01:00:00.000Z");
  assert.deepEqual([-61, -60, 60, 61].map((m) => planAlerts(p, at + m * 6e4).length), [0, 1, 1, 0]); assert.equal(planAlerts(null, at).length, 0);
  assert.equal(planAlerts(p, at, true)[0].title, "10:00から撮影です");
  const ics = planIcs({ day: "2026-12-26", time: "10:00", what: "Bread, 窯から出るところを正面から、湯気が見えるくらい近くで撮る" }, { tz: TZ, ja: true, now: NOW });
  assert.match(ics, /\r\nDTSTART:20261226T010000Z\r\n/); assert.match(ics, /SUMMARY:撮影：Bread\\,/); assert.ok(ics.split("\r\n").every((l) => Buffer.byteLength(l) <= 75));
});
test("cheers come once, and never for what was there before the pasture opened", () => {
  const all = { clips: 5, reels: [reel("a")], posts: [post("a", "2026-12-24")], days: { clips: { "2026-12-22": 5 }, made: { "2026-12-22": 1 } } };
  const first = of(all); assert.equal(first.first, true); assert.deepEqual(first.fresh, []); assert.ok(first.all && first.here.includes("all@2026-12-21"));
  assert.deepEqual(of({ ...all, kept: { cheered: ["bell", "straw"] } }).fresh, ["film@2026-12-21", "make@2026-12-21", "post@2026-12-21", "all@2026-12-21"]);
  assert.deepEqual(of({ ...all, kept: { cheered: first.here } }).fresh, []);
});
test("the choices are checked and kept; a studio for looking writes nothing", () => {
  const dir = mkdtempSync(join(tmpdir(), "game-")), file = join(dir, "game.json"), keep = createGame({ file, game: G }), save = (b) => keep.save(b, ["bell", "straw"], "2026-12-23");
  try {
    for (const [b, says] of [[{ on: 1 }, /on: true or false/], [{ sizes: { film: 0 } }, /sizes\.film: a whole number from 1/], [{ sizes: { nap: 1 } }, /film, make, post/], [{ plan: { day: "2026-02-30" } }, /plan\.day: a date/], [{ plan: { day: "2026-12-22" } }, /today or a day after/],
      [{ plan: { day: "2026-12-24", time: "25:00" } }, /plan\.time/], [{ wear: { hat: "crown" } }, /not in the box yet/], [{ wear: { hat: "bell" } }, /wear\.hat: one of straw/], [{ wear: { shoe: "bell" } }, /hat, neck or coat/], [[], /at least one/]]) assert.throws(() => save(b), says, JSON.stringify(b));
    assert.equal(existsSync(file), false, "nothing wrong was kept");
    save({ sizes: { film: 7 }, plan: { day: "2026-12-26", time: "09:30", what: `  Bread \n ${"x".repeat(300)}` }, wear: { hat: "straw" }, seen: true });
    const v = JSON.parse(readFileSync(file, "utf8")); assert.equal(v.plan.what.length, 120); assert.deepEqual(v.cheered, ["bell", "straw"]);
    assert.equal(of({ reels: [reel("a")], kept: v }).wear.hat, "straw"); assert.equal(of({ kept: v }).wear.hat, null, "a hat that is not there any more is not worn");
    save({ sizes: { film: null }, plan: null, wear: { hat: null } }); assert.deepEqual([keep.read().sizes, keep.read().plan, keep.read().wear], [{}, null, {}]);
    keep.base("2026-12-21", 10); keep.base("2026-12-21", 14); assert.equal(keep.read().base.clips, 10); keep.base("2026-12-21", 8); assert.equal(keep.read().base.clips, 8, "clips taken away: counted from there");
    const was = readFileSync(file, "utf8"), look = createGame({ file, game: G, look: true }); look.save({ on: false }, [], "2026-12-23"); assert.equal(look.read().on, false); assert.equal(readFileSync(file, "utf8"), was);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
test("every prize has its words, a place to go and a count that exists", () => {
  for (const x of [...G.wear, ...G.friends]) { assert.ok(x.en && x.ja, x.id); assert.ok(["clips", "made", "out", "weeks"].includes(x.need.of) && x.need.n > 0, x.id); }
  assert.equal(new Set([...G.wear, ...G.friends].map((x) => x.id)).size, G.wear.length + G.friends.length);
});
