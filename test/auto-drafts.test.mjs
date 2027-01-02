/**
 * FILE: test/auto-drafts.test.mjs
 * PURPOSE: Drafts from new footage (BL-142, 26 Nov): a look-only studio (STUDIO_QUIET=1) never makes reels by itself,
 *          even after a person adds a folder or presses Look for new files; and the day's count is kept per project
 *          (<data>/auto-drafts.json), so one project's drafts never use up another's day. The old shared
 *          STUDIO_HOME/auto-drafts.json is read safely and never written.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { draftsFile, draftsRoom, nextDraftsState, queueCoverage, queueFullWhy, readDraftsState, writeDraftsState } from "../server/auto-drafts.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const server = serverSource();
const fn = (name) => { const at = server.indexOf(`async function ${name}(`); assert.ok(at > 0, name); return server.slice(at, server.indexOf("\n}", at) + 2); };
const today = "2026-11-26";

test("a look-only studio never drafts: no room whatever the setting, and autoDrafts stops before anything is asked", () => {
  assert.equal(draftsRoom({ quiet: true, perDay: 2, state: {}, today }), 0);
  assert.equal(draftsRoom({ quiet: true, perDay: 10, state: { day: "2026-11-01", n: 9 }, today }), 0);
  assert.equal(draftsRoom({ quiet: false, perDay: 2, state: {}, today }), 2);
  const body = fn("autoDrafts");
  const first = body.split("\n")[1].trim();
  assert.match(first, /^if \(QUIET\) return;/, "the QUIET check is the first thing autoDrafts does");
  assert.ok(body.indexOf("if (QUIET) return;") < body.indexOf('cmd: "autopilot"'), "before any reel is asked for");
  assert.match(body, /draftsRoom\(\{ quiet: QUIET,/);
  // Both person-pressed paths still end in autoDrafts (they catalogue footage in a quiet studio too); the guard is in it.
  assert.match(server, /startTask\("footage", "watch", \["sources", "watch"\], \(job\) => \{ if \(\(job\.result\?\.added \|\| 0\) > 0 \|\| why === "sample"\) autoDrafts\(/);
});

test("the day's cap: room is what is left today, a new day starts again, off is off", () => {
  assert.equal(draftsRoom({ quiet: false, perDay: 2, state: { day: today, n: 1 }, today }), 1);
  assert.equal(draftsRoom({ quiet: false, perDay: 2, state: { day: today, n: 2 }, today }), 0);
  assert.equal(draftsRoom({ quiet: false, perDay: 2, state: { day: today, n: 7 }, today }), 0);
  assert.equal(draftsRoom({ quiet: false, perDay: 2, state: { day: "2026-11-25", n: 2 }, today }), 2);
  assert.equal(draftsRoom({ quiet: false, perDay: 0, state: {}, today }), 0);
  const next = nextDraftsState({ day: "2026-11-25", n: 2, themeAt: 3, total: 5 }, { today, made: [{ slug: "a-1", steer: { mode: "explore" } }], picked: 2, themeCount: 4, why: "3 new files", at: "2026-11-26T10:00:00Z" });
  assert.deepEqual(next, { day: today, n: 1, themeAt: 1, total: 6, last: "2026-11-26T10:00:00Z", lastWhy: "3 new files", lastMade: ["a-1"], lastSteer: [{ mode: "explore" }] });
});

test("the count is per project: each project's data folder has its own file, and the old shared file is never written", () => {
  const home = mkdtempSync(join(tmpdir(), "lazycow-drafts-"));
  try {
    const a = join(home, "projects", "a"), b = join(home, "projects", "b"), legacy = join(home, "auto-drafts.json");
    for (const d of [a, b]) mkdirSync(d, { recursive: true });
    assert.equal(draftsFile(a), join(a, "auto-drafts.json"));
    assert.ok(writeDraftsState(draftsFile(a), nextDraftsState({}, { today, made: [{ slug: "x-1" }, { slug: "x-2" }], picked: 2, themeCount: 3, why: "t" })));
    assert.equal(draftsRoom({ quiet: false, perDay: 2, state: readDraftsState(draftsFile(a), { legacy, today }), today }), 0, "project a used its day");
    assert.equal(draftsRoom({ quiet: false, perDay: 2, state: readDraftsState(draftsFile(b), { legacy, today }), today }), 2, "project b still has its own");
    assert.ok(!existsSync(legacy), "nothing is written to STUDIO_HOME");
    // The review server keeps the file in the project's data folder, not in STUDIO_HOME.
    assert.match(server, /const AUTO_DRAFTS_FILE = draftsFile\(DATA\);/);
    assert.doesNotMatch(server, /writeFileSync\([^)]*AUTO_DRAFTS_LEGACY/);
  } finally { rmSync(home, { recursive: true, force: true }); }
});

test("the old shared file: only today's count carries over to a project with no file yet; junk is ignored", () => {
  const home = mkdtempSync(join(tmpdir(), "lazycow-drafts-"));
  try {
    const legacy = join(home, "auto-drafts.json"), mine = join(home, "p", "auto-drafts.json");
    writeFileSync(legacy, JSON.stringify({ day: today, n: 1, themeAt: 2, total: 40, last: "2026-11-26T01:00:00Z", lastMade: ["other-1"] }));
    assert.deepEqual(readDraftsState(mine, { legacy, today }), { day: today, n: 1 }, "today's count only: total and last run were another project's");
    assert.deepEqual(readDraftsState(mine, { legacy, today: "2026-11-27" }), {}, "yesterday's count is no count");
    writeFileSync(legacy, "{not json");
    assert.deepEqual(readDraftsState(mine, { legacy, today }), {});
    writeFileSync(legacy, "[1,2]");
    assert.deepEqual(readDraftsState(mine, { legacy, today }), {});
    assert.deepEqual(readDraftsState(mine, { today }), {}, "no old file at all");
    const before = readFileSync(legacy, "utf8");
    readDraftsState(mine, { legacy, today });
    assert.equal(readFileSync(legacy, "utf8"), before, "reading never changes the old file");
  } finally { rmSync(home, { recursive: true, force: true }); }
});


test("30 Nov 2026: the queue's coverage is booked future days (audience zone) plus one day per approved reel with no booking", () => {
  const now = Date.parse("2026-11-30T12:00:00Z");
  const posts = [
    { slug: "a", network: "youtube", status: "scheduled", at: "2026-12-01T10:00:00Z" },
    { slug: "a", network: "tiktok", status: "queued", at: "2026-12-01T11:00:00Z" },   // the same day: counts once
    { slug: "b", network: "youtube", status: "planned", at: "2026-12-01T16:00:00Z" },  // 01:00 on 2 Dec in Tokyo
    { slug: "c", network: "youtube", status: "posted", at: "2026-11-29T10:00:00Z" },   // out already: no day
    { slug: "d", network: "youtube", status: "scheduled", at: "2026-11-30T08:00:00Z" }, // earlier today: gone out
    { slug: "e", network: "all", status: "skipped", at: "2026-12-03T10:00:00Z" },     // set aside: not a booking
    { slug: "f", network: "youtube", status: "failed", at: "2026-12-04T10:00:00Z" },
  ];
  const tokyo = queueCoverage({ posts, approved: ["a", "c", "e", "f", "g", "g"], timeZone: "Asia/Tokyo", now });
  assert.deepEqual(tokyo, { days: 4, bookedDays: 2, approved: 2 }, "f and g have no booking: one day each; e is set aside and covers none");
  assert.equal(queueCoverage({ posts, approved: [], timeZone: "UTC", now }).bookedDays, 1, "in UTC both posts fall on 1 Dec");
  assert.deepEqual(queueCoverage({}), { days: 0, bookedDays: 0, approved: 0 });
  assert.equal(queueFullWhy({ days: 16 }, 14), "approved and booked reels already cover 16 days");
  assert.equal(queueFullWhy({ days: 14 }, 14), "approved and booked reels already cover 14 days");
  assert.equal(queueFullWhy({ days: 13 }, 14), null);
  assert.equal(queueFullWhy({ days: 13 }), null, "the default is 14 days");
});

test("30 Nov 2026: autoDrafts stops on a full queue before anything is asked, uses the audience's day, and keeps skipped themes", () => {
  const body = fn("autoDrafts");
  assert.ok(body.indexOf("queueFullWhy(") > 0 && body.indexOf("queueFullWhy(") < body.indexOf('cmd: "autopilot"'), "checked before a reel is asked for");
  assert.match(body, /held: \{ at: new Date\(\)\.toISOString\(\), why: full, days: cover\.days \}/, "the reason is kept");
  assert.match(body, /today = draftsToday\(\)/);
  assert.match(body, /none \? Math\.min\(1, await draftsPerDay\(\)\)/, "the very first video comes alone (2 Jan 2027: a second one doubled the wait)");
  assert.doesNotMatch(body, /new Date\(\)\.toISOString\(\)\.slice\(0, 10\)/, "not the UTC date");
  assert.match(server, /const draftsToday = \(\) => todayIn\(draftsTz\(\)\);/);
  const next = nextDraftsState({}, { today, made: [{ slug: "b-1" }], picked: 2, themeCount: 2, why: "t", at: "x",
    skipped: [{ theme: "a", skipped: "not enough fresh footage: every clip for this theme is already in 3 reels" }] });
  assert.deepEqual(next.lastSkipped, [{ theme: "a", why: "not enough fresh footage: every clip for this theme is already in 3 reels" }]);
  assert.deepEqual(next.lastMade, ["b-1"]);
});

// 30 Nov 2026 review: approved reels that were set aside (a Skip row on "all") read as days covered for good.
test("an approved reel that is set aside covers no day", async () => {
  const { queueCoverage } = await import("../server/auto-drafts.mjs");
  const approved = Array.from({ length: 20 }, (_, i) => `r${i}`);
  const posts = approved.map((s) => ({ slug: `story-${s}`, network: "all", status: "skipped" }));
  assert.equal(queueCoverage({ posts, approved, timeZone: "Asia/Tokyo" }).days, 0);
  assert.equal(queueCoverage({ posts: posts.slice(5), approved, timeZone: "Asia/Tokyo" }).days, 5);
});
