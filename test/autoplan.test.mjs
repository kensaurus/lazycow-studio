// Runs by itself: which approved reels are booked where and when (server/autoplan.mjs), and the start-at-sign-in
// file (scripts/autostart.mjs).
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { AUTO_NETS, bookingHours, EXPLAINER_NOT_FOR, fitsNetwork, planAhead, postSlots, readyMap, switchedOff, todayIn } from "../server/autoplan.mjs";
import { EXPLORE_EVERY, EXPLORE_HOURS, explainerHour, openerOf, testHours, WEEKLY, weeklySlots, YT_GATE } from "../server/helper.mjs";
import { setStartup, startupDir, startupScript, startupState } from "../scripts/autostart.mjs";

const spec = { channels: [
  { id: "x", variant: "c-silent" }, { id: "tiktok", variant: "a-loop" }, { id: "linkedin", variant: "b-explainer" },
  { id: "gbp", variant: "c-silent", maxSec: 30 }, { id: "facebook", variant: "b-explainer" }, { id: "youtube-shorts", variant: "a-loop" },
  { id: "bluesky", variant: "c-silent" }, { id: "line-oa", variant: "a-loop" }, { id: "instagram", off: true },
] };
// Wednesday 2026-11-11 09:00 JST.
const NOW = Date.parse("2026-11-11T09:00:00+09:00");

test("which reel may go where follows the page planner", () => {
  const short = { slug: "fire-1111", stats: { faces: 0 } }, long = { slug: "fire-1111-long", stats: { faces: 0 } }, people = { slug: "team-1111", stats: { faces: 2 } };
  assert.equal(fitsNetwork(short, "x", spec), true);
  assert.equal(fitsNetwork(short, "linkedin", spec), false, "LinkedIn takes long cuts only");
  assert.equal(fitsNetwork(long, "linkedin", spec), true);
  assert.equal(fitsNetwork(long, "tiktok", spec), false, "a long cut only where the channel takes explainers");
  assert.equal(fitsNetwork(long, "facebook", spec), true);
  assert.equal(fitsNetwork(people, "gbp", spec), false, "Google Maps never shows people");
  assert.equal(fitsNetwork({ ...short, durationSec: 33 }, "gbp", spec), false, "longer than Maps takes (30 s)");
  assert.equal(fitsNetwork({ ...short, durationSec: 20 }, "gbp", spec), true);
  assert.equal(fitsNetwork(short, "youtube", spec), true, "youtube reads the youtube-shorts channel");
  assert.equal(fitsNetwork(short, "instagram", spec), false, "a network switched off is never planned");
  assert.equal(fitsNetwork(short, "pinterest", spec), false, "a network missing from the spec is never planned");
  assert.equal(switchedOff("instagram", spec), true, "a network switched off in Settings is left out of the plan");
  assert.equal(switchedOff("youtube", spec), false, "youtube reads the youtube-shorts channel");
  assert.equal(switchedOff("youtube", { channels: [{ id: "youtube-shorts", off: true }] }), true);
  assert.equal(switchedOff("pinterest", spec), false, "missing from the spec is not the same as switched off");
});

test("plans from today, one a day per network, each within its own limit", () => {
  // Thirty themes (r0-..., r29-...): the theme rule (3 days on every network, BL-055) never runs out of reels here.
  const reels = Array.from({ length: 30 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["x", "tiktok", "facebook", "bluesky"] }));
  const r = planAhead({ reels, networks: ["x", "tiktok", "facebook", "bluesky"], posts: [], now: NOW, aheadDays: 14, tiktokAheadDays: 9, perWeek: 7 });  // the day limits, not the week cap
  const by = (n) => r.plan.filter((p) => p.network === n);
  assert.equal(by("x").length, 14, "X: today 19:00 through 13 days ahead");
  assert.equal(by("x")[0].at, "2026-11-11T19:00+09:00");
  assert.ok(by("tiktok").every((p) => Date.parse(p.at) <= NOW + 9 * 86400e3), "TikTok inside its 9 days");
  assert.equal(by("tiktok").length, 9);
  for (const n of ["x", "facebook"]) assert.equal(new Set(by(n).map((p) => p.day)).size, by(n).length, `${n}: one a day`);
  for (const n of ["x", "bluesky"]) assert.equal(new Set(by(n).map((p) => p.slug)).size, by(n).length, `${n}: never the same reel twice`);
});

test("Facebook books every other day and never a theme it had within 3 days (16 Nov: one of 8 daily reels was shown)", () => {
  const themes = ["aerial", "carstay", "fire", "autumn", "aerial", "connect", "office", "aerial", "warm", "pov"];
  const reels = themes.map((t, i) => ({ slug: `${t}-11${10 + i}`, headline: `h${i}`, networks: ["facebook"] }));
  const r = planAhead({ reels, networks: ["facebook"], posts: [], now: NOW, aheadDays: 14 });
  const days = r.plan.map((p) => p.day);
  assert.ok(days.length >= 5, `about half the days (${days.length})`);
  for (let i = 1; i < days.length; i++) assert.ok(Date.parse(days[i]) - Date.parse(days[i - 1]) >= 2 * 86400e3, `${days[i - 1]} then ${days[i]}`);
  for (let i = 0; i < r.plan.length; i++) for (let j = i + 1; j < r.plan.length; j++) {
    const gap = (Date.parse(r.plan[j].day) - Date.parse(r.plan[i].day)) / 86400e3;
    if (gap <= 3) assert.notEqual(r.plan[i].slug.split("-")[0], r.plan[j].slug.split("-")[0], `${r.plan[i].slug} and ${r.plan[j].slug}`);
  }
  assert.ok(r.skipped.some((s) => s.why === "Facebook posts every other day"));
  // Other networks keep one a day.
  const x = planAhead({ reels: reels.map((p) => ({ ...p, networks: ["x"] })), networks: ["x"], now: NOW, aheadDays: 5 });
  assert.equal(x.plan.length, 5);
});

test("days that already hold a post and reels a network already had are skipped", () => {
  const reels = [{ slug: "a", headline: "A", networks: ["x"] }, { slug: "b", headline: "B", networks: ["x"] }, { slug: "c", headline: "C", networks: ["x"] }];
  const posts = [{ slug: "a", network: "x", status: "scheduled", at: "2026-11-11T19:00+09:00" }];
  const r = planAhead({ reels, networks: ["x"], posts, now: NOW, aheadDays: 3 });
  assert.deepEqual(r.plan.map((p) => [p.day, p.slug]), [["2026-11-12", "b"], ["2026-11-13", "c"]]);
});

test("YouTube books no more than the day's uploads left", () => {
  const reels = Array.from({ length: 10 }, (_, i) => ({ slug: `r-${i}`, headline: `h${i}`, networks: ["youtube"] }));
  const r = planAhead({ reels, networks: ["youtube"], now: NOW, aheadDays: 10, youtubeLeft: 2 });
  assert.equal(r.plan.length, 2);
  assert.ok(r.skipped.some((s) => /uploads for today/.test(s.why)));
});

test("weekly networks keep their day: LinkedIn Sunday, LINE Saturday", () => {
  const reels = [{ slug: "a-long", headline: "A", networks: ["linkedin", "line-oa"] }, { slug: "b-long", headline: "B", networks: ["linkedin", "line-oa"] }];
  const r = planAhead({ reels, networks: ["linkedin", "line-oa"], now: NOW, aheadDays: 14 });
  for (const p of r.plan) assert.equal(new Date(`${p.day}T00:00:00Z`).getUTCDay(), p.network === "linkedin" ? 0 : 6);
  assert.equal(r.plan.filter((p) => p.network === "linkedin").length, 2);
});

test("every network keeps a theme off for 3 days, and the best-scored reel goes first, not the first by id (BL-055)", () => {
  // 21 Nov: TikTok was booked eight aerial-* reels in a row: reels came in id order and only Facebook had a theme rule.
  const reels = ["aerial-1", "aerial-2", "aerial-3", "aerial-4", "autumn-1", "carstay-1", "fire-1", "field-1"].map((slug, i) =>
    ({ slug, headline: `h${i}`, networks: ["tiktok", "x"], score: slug === "fire-1" ? 90 : slug === "field-1" ? 80 : 50 }));
  for (const net of ["tiktok", "x"]) {
    const r = planAhead({ reels, networks: [net], posts: [], now: NOW, aheadDays: 8 });
    const rows = r.plan;
    assert.equal(rows[0].slug, "fire-1", `${net}: the best score first`);
    assert.equal(rows[1].slug, "field-1");
    for (let i = 0; i < rows.length; i++) for (let j = i + 1; j < rows.length; j++) {
      const gap = (Date.parse(rows[j].day) - Date.parse(rows[i].day)) / 86400e3;
      if (gap <= 3) assert.notEqual(rows[i].slug.split("-")[0], rows[j].slug.split("-")[0], `${net}: ${rows[i].slug} and ${rows[j].slug}`);
    }
    assert.ok(rows.filter((p) => p.slug.startsWith("aerial")).length <= 2, `${net}: no run of aerial reels`);
  }
  // themeDays: 0 switches the general rule off (Facebook keeps its own).
  const off = planAhead({ reels: reels.map((p) => ({ ...p, score: undefined })), networks: ["x"], posts: [], now: NOW, aheadDays: 4, themeDays: 0 });
  assert.deepEqual(off.plan.map((p) => p.slug), ["aerial-1", "aerial-2", "aerial-3", "aerial-4"]);
});

test("a stalled network is not booked, and says why (BL-055)", () => {
  const reels = Array.from({ length: 6 }, (_, i) => ({ slug: `t${i}-1111`, headline: `h${i}`, networks: ["tiktok", "youtube"] }));
  const r = planAhead({ reels, networks: ["tiktok", "youtube"], posts: [], now: NOW, aheadDays: 3, stalled: ["tiktok"] });
  assert.ok(r.plan.length && r.plan.every((p) => p.network === "youtube"));
  const why = r.skipped.find((s) => s.network === "tiktok");
  assert.ok(why && why.stalled && /0 views/.test(why.why) && /stalled/.test(why.why));
});

test("the YouTube gate: 18 s or more first, no title again within 14 days, no opener again within 7 (BL-056)", () => {
  assert.equal(openerOf("不便だからこそ、尾根まで見渡せる。｜Cafe Kumo"), "不便だからこそ");
  assert.deepEqual(YT_GATE, { minSec: 18, openerDays: 7, titleDays: 14 });
  const reels = [
    { slug: "a1-1111", headline: "短い一本。", seconds: 14, score: 95, networks: ["youtube"] },
    { slug: "b1-1111", headline: "不便だからこそ、景色がいい。", seconds: 20, score: 60, networks: ["youtube"] },
    { slug: "c1-1111", headline: "不便だからこそ、星が近い。", seconds: 22, score: 70, networks: ["youtube"] },
    { slug: "d1-1111", headline: "同じ題。", seconds: 21, score: 99, networks: ["youtube"] },
    { slug: "e1-1111", headline: "区画がないからこそ、好きな場所に。", seconds: 19, score: 10, networks: ["youtube"] },
  ];
  // d1's title already went out on YouTube 10 days ago under another reel: never booked again inside 14 days.
  const posts = [{ slug: "old-1101", network: "youtube", status: "posted", at: "2026-11-01T19:00+09:00" }];
  const r = planAhead({ reels: [...reels, { slug: "old-1101", headline: "同じ題。", networks: [] }], networks: ["youtube"], posts, now: NOW, aheadDays: 5 });
  const order = r.plan.map((p) => p.slug);
  assert.ok(!order.includes("d1-1111"), "an exact title repeat within 14 days");
  assert.equal(order[0], "c1-1111", "18 s or more beats a higher-scored 14 s Short");
  assert.equal(order[1], "e1-1111", "the same opener as the day before waits");
  assert.equal(order[2], "b1-1111");
  assert.equal(order[3], "a1-1111", "the 14 s Short goes last");
  // Other networks are not gated: the 14 s reel with the best score goes first on X.
  const x = planAhead({ reels: reels.map((p) => ({ ...p, networks: ["x"] })), networks: ["x"], now: NOW, aheadDays: 1 });
  assert.equal(x.plan[0].slug, "d1-1111");
});

test("every network the studio books by itself is known", () => {
  assert.deepEqual([...AUTO_NETS].sort(), ["bluesky", "facebook", "gbp", "instagram", "line-oa", "linkedin", "mastodon", "pinterest", "tiktok", "webhook", "x", "youtube"]);
  assert.equal(todayIn("Asia/Tokyo", Date.parse("2026-11-11T16:00:00Z")), "2026-11-12");
});

test("start at sign-in writes one small file and removes it again", () => {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-startup-"));
  assert.equal(startupState(dir).on, false);
  const on = setStartup(true, dir, "C:\\studio", "C:\\Program Files\\nodejs\\node.exe");
  assert.equal(on.on, true);
  const text = readFileSync(on.file, "utf8");
  assert.match(text, /start "" \/min "C:\\Program Files\\nodejs\\node\.exe" "C:\\studio[\\/]scripts[\\/]launch\.mjs" --at-signin/);
  assert.equal(setStartup(false, dir, "C:\\studio").on, false);  // the same studio folder that switched it on (test/autostart.test.mjs: another folder's file is left alone)
  assert.equal(existsSync(on.file), false);
  assert.equal(startupDir({}, "linux"), null);
  assert.equal(startupState(null).supported, false);
  assert.throws(() => setStartup(true, null));
  assert.match(startupScript("C:\\s", "node"), /\r\n/);
});

test("each network's hours come from channels.json postTimesJst: 19:00 when listed, weekly slots left alone (BL-070)", () => {
  const ch = { channels: [{ id: "x", postTimesJst: ["08:00", "12:00", "19:00"] }, { id: "youtube-shorts", postTimesJst: ["12:00", "19:00"] },
    { id: "pinterest", postTimesJst: ["21:00"] }, { id: "linkedin", postTimesJst: ["Sun 19:00"] }, { id: "instagram", off: true, postTimesJst: ["12:00"] }] };
  assert.deepEqual(postSlots(ch), { x: { usual: "19:00", others: ["08:00", "12:00"] }, youtube: { usual: "19:00", others: ["12:00"] },
    pinterest: { usual: "21:00", others: [] } });
  assert.deepEqual(postSlots(ch, "Europe/London"), {}, "the hours are Japan time: another audience keeps 19:00");
});

test("one booking in four per network goes to another listed hour, in turn, marked as a test (BL-102: 48 of 57 posts at 18-20 JST)", () => {
  const reels = Array.from({ length: 30 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["x", "bluesky", "facebook", "line-oa", "linkedin", "gbp"] }));
  const slots = { x: { usual: "19:00", others: ["08:00", "12:00"] }, bluesky: { usual: "19:00", others: ["12:00"] }, facebook: { usual: "19:00", others: ["12:00"] },
    "line-oa": { usual: "19:00", others: ["12:00"] }, linkedin: { usual: "19:00", others: ["12:00"] }, gbp: { usual: "19:00", others: ["08:00"] } };
  const nets = ["x", "bluesky", "facebook", "line-oa", "linkedin", "gbp"];
  const r = planAhead({ reels, networks: nets, posts: [], now: NOW, aheadDays: 14, slots, perWeek: 7 });  // the hour turn, not the week cap
  const by = (n) => r.plan.filter((p) => p.network === n);
  const hour = (p) => p.at.slice(11, 16);
  // X: 14 days, bookings 4, 8 and 12 at 08:00, 12:00, then 16:00 (14 Dec 2026: the turn goes on to other waking hours); the rest at 19:00.
  assert.deepEqual(by("x").map(hour), ["19:00", "19:00", "19:00", "08:00", "19:00", "19:00", "19:00", "12:00", "19:00", "19:00", "19:00", "16:00", "19:00", "19:00"]);
  assert.deepEqual(by("x").filter((p) => p.test).map((p) => [p.test, p.usual]), [["hour", "19:00"], ["hour", "19:00"], ["hour", "19:00"]]);
  assert.match(by("x")[3].why, /test hour: 08:00 instead of the usual 19:00/);
  assert.ok(by("x").filter((p) => !p.test).every((p) => !("why" in p) && !("usual" in p)), "only test bookings carry the marks");
  // Facebook keeps every other day; its 4th booking is the test.
  assert.deepEqual(by("facebook").map((p) => p.test ? hour(p) : "-"), ["-", "-", "-", "12:00", "-", "-", "-"]);
  for (const n of nets) assert.equal(new Set(by(n).map((p) => p.day)).size, by(n).length, `${n}: one a day at most`);
  // Weekly and Maps keep their fixed hours, whatever slots say.
  assert.ok(by("line-oa").every((p) => hour(p) === "10:00" && !p.test));
  assert.ok(by("linkedin").every((p) => hour(p) === "19:00" && !p.test));
  assert.ok(by("gbp").every((p) => hour(p) === "12:00" && !p.test));
  // Same input, same plan: the turn is deterministic.
  assert.deepEqual(planAhead({ reels, networks: nets, posts: [], now: NOW, aheadDays: 14, slots, perWeek: 7 }).plan, r.plan);
});

test("the test-hour turn counts the bookings a network already has, so it holds across daily runs; a test hour already past today stays usual", () => {
  const reels = Array.from({ length: 10 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["bluesky"] }));
  const slots = { bluesky: { usual: "19:00", others: ["12:00"] } };
  // Three bookings already held (posted or queued): the next one is the 4th, a test.
  const posts = [8, 9, 10].map((d, i) => ({ id: i, slug: `old${i}-1101`, network: "bluesky", status: i ? "queued" : "posted", at: `2026-11-0${d - 7}T19:00+09:00` }));
  const r = planAhead({ reels, networks: ["bluesky"], posts, now: Date.parse("2026-11-11T09:00:00+09:00"), aheadDays: 2, slots });
  assert.deepEqual(r.plan.map((p) => [p.at, p.test || null]), [["2026-11-11T12:00+09:00", "hour"], ["2026-11-12T19:00+09:00", null]]);
  // At 13:00 the 12:00 test hour has passed: today's booking stays at 19:00.
  const late = planAhead({ reels, networks: ["bluesky"], posts, now: Date.parse("2026-11-11T13:00:00+09:00"), aheadDays: 1, slots });
  assert.deepEqual(late.plan.map((p) => [p.at, p.test || null]), [["2026-11-11T19:00+09:00", null]]);
  assert.equal(EXPLORE_EVERY, 4);
});

test("test turns go round the listed hours, then other waking hours, never the usual one (14 Dec 2026)", () => {
  // 30 of 39 YouTube Shorts went out at 19:00 and 2 at 12:00: one other hour could never tell hours apart.
  assert.deepEqual(testHours({ usual: "19:00", others: ["12:00"] }), ["12:00", "08:00", "16:00", "21:00"]);
  assert.deepEqual(testHours({ usual: "12:00", others: ["19:00"] }), ["19:00", "08:00", "16:00", "21:00"]);
  assert.ok(EXPLORE_HOURS.every((h) => /^\d\d:00$/.test(h)));
  const reels = Array.from({ length: 40 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["bluesky"] }));
  const r = planAhead({ reels, networks: ["bluesky"], posts: [], now: Date.parse("2026-11-11T00:30:00+09:00"), aheadDays: 20, slots: { bluesky: { usual: "19:00", others: ["12:00"] } } });
  const tests = r.plan.filter((p) => p.test === "hour").map((p) => p.at.slice(11, 16));
  assert.deepEqual(tests.slice(0, 4), ["12:00", "08:00", "16:00", "21:00"]);
  assert.equal(r.plan.filter((p) => !p.test).every((p) => p.at.slice(11, 16) === "19:00"), true);
});

test("with no slots the planner books as before: 19:00 everywhere, no test marks", () => {
  const reels = Array.from({ length: 30 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["x", "bluesky"] }));
  const r = planAhead({ reels, networks: ["x", "bluesky"], posts: [], now: NOW, aheadDays: 14 });
  assert.ok(r.plan.every((p) => p.at.slice(11, 16) === "19:00" && !p.test));
});

// Track C (24 Nov): a replaced account starts its own "since"; a stalled network says it is paused.
test("a new account name starts that network's since; the first name, the same name or clearing it does not", async () => {
  const { withAccount } = await import("../server/autoplan.mjs");
  const at = new Date("2026-11-24T10:00:00Z");
  const first = withAccount({ accounts: {} }, "tiktok", "@cafekumo", at);
  assert.equal(first.accounts.tiktok, "@cafekumo"); assert.equal(first.since, undefined, "a first name is not a change");
  const same = withAccount(first, "tiktok", "CafeKumo", at);
  assert.equal(same.since, undefined, "the same handle, other case and no @");
  const moved = withAccount(first, "tiktok", "@cafe.kumo", at);
  assert.deepEqual(moved.since, { tiktok: "2026-11-24T10:00:00.000Z" });
  assert.equal(first.since, undefined, "the input is not changed");
  const cleared = withAccount(moved, "tiktok", "", new Date("2026-11-25T00:00:00Z"));
  assert.equal(cleared.accounts.tiktok, undefined); assert.deepEqual(cleared.since, moved.since, "clearing keeps the date");
  const other = withAccount(moved, "x", "@new", at);
  assert.deepEqual(other.since, moved.since, "another network's first name leaves TikTok's date alone");
});

test("a stalled network says it is paused until a post is seen", () => {
  const reels = [{ slug: "a-1111", headline: "a", networks: ["tiktok", "x"] }];
  const r = planAhead({ reels, networks: ["tiktok", "x"], posts: [], now: NOW, aheadDays: 2, stalled: ["tiktok"] });
  const s = r.skipped.find((x) => x.stalled);
  assert.equal(s.network, "tiktok"); assert.match(s.why, /^TikTok paused until a post is seen/);
  assert.ok(r.plan.every((p) => p.network !== "tiktok"));
});

// BL-157 (27 Nov): a new TikTok account with 1 view in 7 days had 22 posts booked, three a day. An account in use whose
// measured posts all have nothing books one a day until a post there is seen; the owner's per-day setting returns then.
test("a network not seen yet books one post a day, and says why", () => {
  const reels = Array.from({ length: 40 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["tiktok", "x"] }));
  const opts = { reels, networks: ["tiktok", "x"], posts: [], now: NOW, aheadDays: 7, tiktokAheadDays: 7, perDay: { tiktok: 3 }, perWeek: 21 };  // the day limits, not the week cap
  const busy = planAhead(opts).plan.filter((p) => p.network === "tiktok");
  assert.ok(busy.length > 7, "seen: three a day as set");
  const r = planAhead({ ...opts, unseen: ["tiktok"] });
  const tk = r.plan.filter((p) => p.network === "tiktok");
  assert.equal(tk.length, 7, "one a day for the 7 days");
  assert.equal(new Set(tk.map((p) => p.day)).size, 7);
  assert.equal(r.plan.filter((p) => p.network === "x").length, 7, "other networks are untouched");
  const why = r.skipped.find((s) => s.unseen && s.network === "tiktok");
  assert.match(why.why, /one post a day until a post there is seen/);
  assert.ok(!planAhead({ ...opts, perDay: {}, unseen: ["tiktok"] }).skipped.some((s) => s.unseen), "already one a day: nothing to say");
  assert.ok(!planAhead({ ...opts, unseen: ["tiktok"], stalled: ["tiktok"] }).plan.some((p) => p.network === "tiktok"), "stalled still wins: none");
});


test("explainers go every other day in a slot of their own, beside the day's reel (27 Nov: \"just post them together\")", () => {
  const reels = [
    ...Array.from({ length: 8 }, (_, i) => ({ slug: `ex-topic${i}`, headline: `ex ${i}`, networks: ["youtube", "instagram", "facebook"], score: 432, seconds: 24 })),
    ...["fire-1", "field-1", "aerial-1", "lookup-1", "warm-1", "pov-1", "office-1", "day-1"].map((slug, i) => ({ slug, headline: `reel ${i}`, networks: ["youtube", "instagram", "facebook"], score: 100 - i, seconds: 24 })),
  ];
  const slots = { youtube: { usual: "19:00", others: ["12:00"] }, instagram: { usual: "19:00", others: ["12:00"] } };
  const r = planAhead({ reels, networks: ["youtube", "instagram", "facebook"], posts: [], now: NOW, aheadDays: 8, slots, explainerSlot: true, perWeek: 14 });  // off by default since 30 Nov
  for (const net of ["youtube", "instagram"]) {
    const rows = r.plan.filter((p) => p.network === net), ex = rows.filter((p) => p.slug.startsWith("ex-")), reel = rows.filter((p) => !p.slug.startsWith("ex-"));
    assert.equal(new Set(reel.map((p) => p.day)).size, reel.length, `${net}: one reel a day`);
    assert.ok(reel.length >= 7, `${net}: the reels are not pushed out (${rows.map((p) => `${p.day} ${p.slug}`).join(", ")})`);
    assert.ok(ex.length >= 4, `${net}: an explainer every other day`);
    for (const p of ex) {
      assert.equal(p.slot, "explainer");
      assert.match(p.at, /T21:30/, `${net}: explainers at an hour the network does not list`);
      assert.ok(reel.some((q) => q.day === p.day), `${net}: ${p.day} has its reel too`);
    }
    for (let i = 1; i < ex.length; i++) assert.ok((Date.parse(ex[i].day) - Date.parse(ex[i - 1].day)) / 86400e3 >= 2, `${net}: two explainers on ${ex[i - 1].day} and ${ex[i].day}`);
  }
  // Facebook posts every other day: explainers stay in its one slot.
  const fb = r.plan.filter((p) => p.network === "facebook");
  assert.ok(fb.every((p) => !p.slot) && new Set(fb.map((p) => p.day)).size === fb.length, "Facebook keeps one post a day");
  // An explainer already booked in the reel's hour (before this rule) counts as the explainer slot: the reel still goes.
  const day = todayIn("Asia/Tokyo", NOW + 86400e3);
  const had = planAhead({ reels, networks: ["instagram"], posts: [{ id: 1, slug: "ex-topic0", network: "instagram", status: "queued", at: `${day}T19:00+09:00` }], now: NOW, aheadDays: 3, slots, explainerSlot: true });
  assert.ok(had.plan.some((p) => p.day === day && !p.slug.startsWith("ex-")), "a reel joins the day an explainer already has");
  assert.ok(!had.plan.some((p) => p.slug.startsWith("ex-") && Math.abs(Date.parse(p.day) - Date.parse(day)) / 86400e3 <= 1), "and the next explainer waits a day");
  // Switched off: explainers share the one slot again, under the theme rule.
  const off = planAhead({ reels, networks: ["youtube"], posts: [], now: NOW, aheadDays: 6, slots, explainerSlot: false });
  assert.equal(new Set(off.plan.map((p) => p.day)).size, off.plan.length, "explainerSlot: false keeps one post a day");
  assert.equal(explainerHour({ usual: "19:00", others: ["12:00"] }), "21:30");
  assert.equal(explainerHour({ usual: "21:30", others: [] }), "12:00");
});

test("an explainer is never planned where it is never made (the same list as studio/explainer.py NOT_FOR)", () => {
  const spec2 = { channels: [{ id: "gbp", variant: "c-silent" }, { id: "x", variant: "c-silent" }] };
  const ex = { slug: "ex-kotatsu-3am", kind: "explainer", stats: { faces: 0 } };
  assert.equal(fitsNetwork(ex, "gbp", spec2), false, "30 Nov: refused every day with 'its files for this network could not be made'");
  assert.equal(fitsNetwork(ex, "x", spec2), true);
  assert.equal(fitsNetwork({ slug: "fire-1111", stats: { faces: 0 } }, "gbp", spec2), true, "a reel still goes to Google Maps");
  const py = readFileSync(new URL("../py/studio/explainer.py", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const list = /^NOT_FOR = \(([^)]*)\)/m.exec(py)?.[1].match(/"([^"]+)"/g).map((s) => s.slice(1, -1));
  assert.deepEqual([...EXPLAINER_NOT_FOR].sort(), [...list].sort(), "server/autoplan.mjs and py/studio/explainer.py agree");
});

// 30 Nov 2026 (docs/network-rules.md): X's rules forbid scripting its website, so the helper never posts there; the other
// Chrome networks only where Chrome posting is on. A new install starts with none; an older project keeps its own.
test("Chrome posting: never on X, off on a new install, kept for a project from before, set one network at a time", async () => {
  const { chromeOn, withChrome, readyMap, NO_CHROME, NET_RULES, CHROME_NETS } = await import("../server/autoplan.mjs");
  assert.deepEqual(NO_CHROME, ["x"]);
  assert.match(NET_RULES.x.says, /permanent suspension/);
  for (const n of CHROME_NETS) assert.ok(NET_RULES[n]?.url?.startsWith("https://"), n);
  assert.equal(chromeOn("tiktok", {}, false), false, "a new install");
  assert.equal(chromeOn("tiktok", {}, true), true, "a project from before keeps it");
  assert.equal(chromeOn("x", {}, true), false, "never X");
  assert.equal(chromeOn("x", { chrome: ["x"] }, true), false, "never X, even if a file says so");
  assert.equal(chromeOn("youtube", { chrome: ["youtube"] }), false, "not a Chrome network");
  const o = withChrome({ on: ["tiktok"] }, "tiktok", false, true);
  assert.deepEqual(o.chrome.sort(), ["gbp", "line-oa", "linkedin", "pinterest"], "the old set written out, less the one turned off and X");
  assert.deepEqual(o.on, ["tiktok"], "other keys kept");
  assert.deepEqual(withChrome({}, "linkedin", true, false).chrome, ["linkedin"]);
  assert.deepEqual(withChrome({}, "x", true, false).chrome, [], "X cannot be turned on");
  const ready = readyMap({ chrome: true, chromeNets: ["linkedin"] });
  assert.equal(ready.linkedin, true);
  assert.equal("x" in ready || "tiktok" in ready, false, "\"You post it\" networks are not booked or waited on");
});

test("a network that has not earned its place is left out of the plan with one line saying why", async () => {
  const reels = [{ slug: "a", networks: ["bluesky", "youtube"] }, { slug: "b", networks: ["bluesky", "youtube"] }];
  const r = planAhead({ reels, networks: ["bluesky", "youtube"], posts: [], now: Date.parse("2026-11-30T00:00:00Z"), aheadDays: 2,
    unearned: [{ network: "bluesky", posts: 21, perPost: 0.05, metric: "reactions", days: 30 }] });
  assert.ok(r.plan.length && r.plan.every((p) => p.network === "youtube"));
  const s = r.skipped.find((x) => x.unearned);
  assert.equal(s.network, "bluesky");
  assert.match(s.why, /21 posts in 30 days reached about 0\.05 reactions each/);
});

// 30 Nov 2026 (an outside review, Buffer's data): three to five posts a week per network, one a day at most.
test("a network takes five posts a week at most and one a day; the explainer's second daily slot is off by default", () => {
  const reels = Array.from({ length: 30 }, (_, i) => ({ slug: `t${i}-1130`, headline: `題${i}`, networks: ["youtube", "x"] }))
    .concat(Array.from({ length: 6 }, (_, i) => ({ slug: `ex-topic${i}`, headline: `解説${i}`, networks: ["youtube"] })));
  const r = planAhead({ reels, networks: ["youtube", "x"], posts: [], now: Date.parse("2026-11-30T01:00:00+09:00"), aheadDays: 14 });
  for (const net of ["youtube", "x"]) {
    const mine = r.plan.filter((p) => p.network === net);
    const days = mine.map((p) => p.day);
    assert.equal(new Set(days).size, days.length, `${net}: one a day`);
    const weeks = {};
    for (const d of days) { const t = Date.parse(`${d}T00:00:00Z`); const w = new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 864e5).toISOString().slice(0, 10); weeks[w] = (weeks[w] || 0) + 1; }
    assert.ok(Object.values(weeks).every((n) => n <= 5), `${net}: ${JSON.stringify(weeks)}`);
  }
  assert.ok(r.skipped.some((s) => /5 posts this week \(5 a week at most\)/.test(s.why)));
  const booked = [{ id: 1, slug: "t0-1130", network: "x", status: "scheduled", at: "2026-11-30T19:00:00+09:00" }];
  const two = planAhead({ reels, networks: ["x"], posts: booked, now: Date.parse("2026-11-30T01:00:00+09:00"), aheadDays: 7, perWeek: 2 });
  assert.equal(two.plan.filter((p) => p.day <= "2026-12-06").length, 1, "a booking already made counts toward the week");
});

test("LINE: a broadcast that would go past the month's free messages is not booked once the friend count is known", async () => {
  const { lineRoom, LINE_FREE } = await import("../server/autoplan.mjs");
  assert.equal(LINE_FREE, 200);
  const plan = ["2026-12-05", "2026-12-12", "2026-12-19", "2026-12-26"].map((d) => ({ slug: d, network: "line-oa", day: d, at: `${d}T10:00:00+09:00` }));
  const posts = [{ network: "line-oa", status: "scheduled", at: "2026-12-01T10:00:00+09:00" }, { network: "line-oa", status: "dropped", at: "2026-12-02T10:00:00+09:00" }];
  const r = lineRoom([...plan, { slug: "y", network: "youtube", at: "2026-12-05T19:00:00+09:00" }], posts, { friends: 47 });
  assert.deepEqual(r.keep.filter((p) => p.network === "line-oa").map((p) => p.usedAfter), [94, 141, 188]);
  assert.equal(r.keep.find((p) => p.network === "line-oa").cost, 47);
  assert.equal(r.over.length, 1);
  assert.match(r.over[0].why, /would use 47 messages \(one per friend\) and 188 of the 200 free in 2026-12/);
  assert.equal(lineRoom(plan, posts, {}).keep.length, 4, "friends unknown: booked as before");
});

// 6 Dec 2026: YouTube's five a week all fell on Monday to Wednesday, leaving Thursday to Sunday empty.
test("five posts a week are spread over the week, not packed into its first days", () => {
  const reels = Array.from({ length: 30 }, (_, i) => ({ slug: `t${i}-1130`, headline: `題${i}`, networks: ["youtube"] }));
  const r = planAhead({ reels, networks: ["youtube"], posts: [], now: Date.parse("2026-11-29T20:00:00+09:00"), aheadDays: 7 });
  const days = r.plan.filter((p) => p.day >= "2026-11-30" && p.day <= "2026-12-06").map((p) => p.day);
  assert.deepEqual(days, ["2026-11-30", "2026-12-01", "2026-12-02", "2026-12-04", "2026-12-05"]);
  assert.ok(r.skipped.some((s) => s.day === "2026-12-03" && /spreads its 5 posts a week over the week/.test(s.why)));
  const early = [0, 1, 2].map((i) => ({ id: i + 1, slug: `t${20 + i}-1130`, network: "youtube", status: "scheduled", at: `2026-11-30T${12 + i}:00:00+09:00` }));
  const r2 = planAhead({ reels, networks: ["youtube"], posts: early, now: Date.parse("2026-11-29T20:00:00+09:00"), aheadDays: 7 });
  assert.deepEqual(r2.plan.filter((p) => p.day <= "2026-12-06").map((p) => p.day), ["2026-12-04", "2026-12-05"], "three on Monday already: the next two wait for their share of the week");
});

test("an explainer in its own slot counts once toward the week", () => {
  const reels = Array.from({ length: 20 }, (_, i) => ({ slug: `t${i}-1130`, headline: `題${i}`, networks: ["youtube"] }))
    .concat(Array.from({ length: 6 }, (_, i) => ({ slug: `ex-topic${i}`, headline: `解説${i}`, networks: ["youtube"] })));
  const r = planAhead({ reels, networks: ["youtube"], posts: [], now: Date.parse("2026-11-30T01:00:00+09:00"), aheadDays: 7, explainerSlot: true, perWeek: 6 });
  assert.equal(r.plan.filter((p) => p.day >= "2026-11-30" && p.day <= "2026-12-06").length, 6);
});

test("no headline twice on one network within 30 days, counting bookings already made", async () => {
  const { HEADLINE_DAYS } = await import("../server/helper.mjs");
  assert.equal(HEADLINE_DAYS, 30);
  const reels = [{ slug: "a-1", headline: "同じ題", networks: ["x"] }, { slug: "b-1", headline: "別の題", networks: ["x"] }];
  const posts = [{ id: 1, slug: "z-1", network: "x", status: "posted", at: "2026-11-20T19:00:00+09:00" }];
  const r = planAhead({ reels: [...reels, { slug: "z-1", headline: "同じ題", networks: [] }], networks: ["x"], posts, now: Date.parse("2026-11-30T01:00:00+09:00"), aheadDays: 5 });
  assert.deepEqual(r.plan.map((p) => p.slug), ["b-1"], "a-1 repeats z-1's headline from 10 days ago");
});

test("the hour band the readings found better makes a listed hour the usual one, and its bookings say why (BL-250)", () => {
  const ch = { channels: [{ id: "x", postTimesJst: ["08:00", "12:00", "19:00"] }, { id: "pinterest", postTimesJst: ["21:00"] }] };
  assert.deepEqual(postSlots(ch, "Asia/Tokyo", "10-13"), { x: { usual: "12:00", others: ["08:00", "19:00"], learned: "10-13" },
    pinterest: { usual: "21:00", others: [] } }, "a network with no hour in the band keeps its usual hour");
  assert.deepEqual(postSlots(ch, "Asia/Tokyo", ""), postSlots(ch), "no finding: unchanged");
  assert.deepEqual(postSlots(ch, "Europe/London", "10-13"), {}, "the hours are Japan time");
  const reels = Array.from({ length: 6 }, (_, i) => ({ slug: `r${i}-1111`, headline: `h${i}`, networks: ["x"] }));
  const r = planAhead({ reels, networks: ["x"], now: Date.parse("2026-12-01T00:00:00Z"), aheadDays: 3, slots: postSlots(ch, "Asia/Tokyo", "10-13") });
  const usual = r.plan.filter((p) => !p.test);
  assert.ok(usual.length >= 2 && usual.every((p) => p.at.includes("T12:00") && /did better/.test(p.why)), JSON.stringify(r.plan));
});

// BL-070: the days and hours were written in planWeek, in channels.json (Google Maps: Friday only) and in the console.
test("channels.json is the one place that says when each network posts, and it says what the plan has always done", () => {
  const real = JSON.parse(readFileSync(new URL("../shared/channels.json", import.meta.url), "utf8"));
  assert.deepEqual(WEEKLY, { linkedin: { at: { 0: "19:00" }, once: true }, gbp: { at: { 5: "12:00", 6: "12:00" }, once: false }, "line-oa": { at: { 6: "10:00" }, once: true } });
  const hours = bookingHours(real);
  assert.deepEqual(hours.gbp, { usual: "12:00", others: [], days: [5, 6] });
  assert.deepEqual(hours["line-oa"], { usual: "10:00", others: [], days: [6] });
  assert.deepEqual(hours.linkedin, { usual: "19:00", others: [], days: [0] });
  assert.deepEqual(hours.x, { usual: "19:00", others: ["08:00", "12:00"] });
  assert.deepEqual(hours["youtube-shorts"], { usual: "19:00", others: ["12:00"] });
  assert.deepEqual(hours.pinterest, { usual: "21:00", others: [] });
  assert.deepEqual(bookingHours(real, "Asia/Tokyo", "10-13").x, { usual: "12:00", others: ["08:00", "19:00"], learned: "10-13" }, "the learned hour, as the plan books it");
  assert.deepEqual(bookingHours(real, "Europe/London").x, { usual: "19:00", others: [] });
  assert.deepEqual(bookingHours(real, "Europe/London").gbp.days, [5, 6], "set days hold in any zone");
  assert.deepEqual(weeklySlots({ channels: [{ id: "x", postTimesJst: ["19:00"] }, { id: "blog", postTimesJst: ["Tue 08:00", "Thu 20:00"] }] }), { blog: { at: { 2: "08:00", 4: "20:00" }, once: false } });
});

test("what the plan books is on the hours the console shows", () => {
  const real = JSON.parse(readFileSync(new URL("../shared/channels.json", import.meta.url), "utf8")), hours = bookingHours(real);
  const nets = ["gbp", "line-oa", "linkedin", "pinterest", "x"];
  const reels = Array.from({ length: 40 }, (_, i) => ({ slug: `t${i}-1111`, headline: `h${i}`, networks: nets }));
  const r = planAhead({ reels, networks: nets, posts: [], now: NOW, aheadDays: 21, slots: postSlots(real), perWeek: 7 });
  for (const n of nets) {
    const mine = r.plan.filter((p) => p.network === n && !p.test);
    assert.ok(mine.length >= 1, n);
    for (const p of mine) {
      assert.equal(p.at.slice(11, 16), hours[n].usual, `${n} ${p.at}`);
      if (hours[n].days) assert.ok(hours[n].days.includes(new Date(`${p.day}T00:00:00Z`).getUTCDay()), `${n} ${p.day}`);
    }
  }
});

test("the console takes the hours from the server and works none out", () => {
  const js = ["03-loop-reels.js", "11-settings-accounts.js"].map((f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8")).join("\n");
  assert.doesNotMatch(js, /postTimesJst/);
  assert.match(js, /chanOf\(n\)\?\.hours/);
  const src = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(src, /c\.hours = hours\[c\.id\]/);
  const plan = readFileSync(new URL("../server/helper.mjs", import.meta.url), "utf8");
  const body = plan.slice(plan.indexOf("export function planWeek("), plan.indexOf("export function inLane("));
  assert.doesNotMatch(body, /"gbp"|"12:00" : net/, "no network's days are written in the plan");
});

test("days between TikTok posts: one video every three days, the other networks keep their own pace", () => {
  const reels = Array.from({ length: 14 }, (_, k) => ({ slug: `${"abcdefghijklmn"[k]}-1`, headline: `h${k}`, networks: ["tiktok", "x"] }));
  const held = [{ id: 1, slug: "z-1", network: "tiktok", status: "queued", at: new Date(NOW + 86400e3).toISOString() }];
  const go = (gaps) => planAhead({ reels, networks: ["tiktok", "x"], posts: held, now: NOW, aheadDays: 14, tiktokAheadDays: 9, perWeek: 7, gaps }), days = (r, n) => r.plan.filter((p) => p.network === n).map((p) => Date.parse(p.day) / 86400e3);
  const slow = go({ tiktok: 3 }), all = [Math.floor((NOW + 86400e3) / 86400e3), ...days(slow, "tiktok")];
  assert.ok(all.length >= 3); for (let i = 1; i < all.length; i++) assert.ok(all[i] - all[i - 1] >= 3, all.join());
  assert.ok(slow.skipped.some((s) => s.network === "tiktok" && /every 3 days/.test(s.why)));
  assert.equal(days(slow, "x").length, days(go({}), "x").length); assert.ok(days(go({}), "tiktok").length > all.length);
});

test("a network with a browser of its own waits for that one, not for your Chrome", () => {
  const own = { tiktok: "http://127.0.0.1:9444" };
  assert.equal(readyMap({ chrome: true, own, ownUp: [] }).tiktok, false);
  assert.equal(readyMap({ chrome: false, own, ownUp: ["tiktok"] }).tiktok, true);
  assert.equal(readyMap({ chrome: true, own, ownUp: [] }).linkedin, true);
});
