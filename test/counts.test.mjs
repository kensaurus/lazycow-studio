/** The page and the server count by the same rules (server/ui/js/00-counts.js, server/counts.mjs), and pages use them. */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import * as server from "../server/counts.mjs";

const DIR = new URL("../server/ui/js/", import.meta.url);
const page = new Function("POST_NETS", "chanOf", "reelState",
  `${readFileSync(new URL("00-counts.js", DIR), "utf8")}\nreturn { stillToGo, isBooked, wentOut, isShelved, waitsForReview, netsInUse, readyToPost };`)(
  ["youtube", "x", "gone"], (n) => ({ youtube: {}, x: { off: true } })[n], (r) => r.state);
const NOW = Date.parse("2026-12-20T12:00:00Z");
const STATES = ["planned", "scheduled", "queued", "posted", "missing", "failed", "replaced", "dropped", "skipped"];  // py/studio/db.py

test("every post state counts the same on the page and in the summary", () => {
  for (const status of STATES) for (const at of ["2026-12-21T09:00:00+09:00", "2026-12-19T09:00:00+09:00", null]) for (const network of ["youtube", "all"]) {
    const p = { status, at, network };
    assert.equal(page.stillToGo(p, NOW), server.stillToGo(p, NOW), JSON.stringify(p));
  }
  const ahead = (status) => ({ status, at: "2026-12-21T09:00:00+09:00", network: "x" });
  assert.deepEqual(STATES.filter((s) => server.stillToGo(ahead(s), NOW)), ["planned", "scheduled", "queued"]);
  assert.deepEqual(STATES.filter((s) => page.isBooked(ahead(s), NOW)), ["scheduled", "queued"], "a reminder is not booked");
  assert.ok(page.wentOut({ status: "scheduled", at: "2026-12-19T09:00:00Z" }, NOW) && !page.wentOut({ status: "queued", at: "2026-12-19T09:00:00Z" }, NOW),
    "a late post the studio has still to send is not out");
});
test("what waits for review counts the same", () => {
  for (const status of ["rendered", "approved", "rejected", "draft"]) for (const flag of [null, "house", "wordsPending", "picturesPending", "busy", "shelved"]) for (const rendered of [true, false]) {
    const r = { status, rendered, [flag || "x"]: true }, is = { busy: flag === "busy", shelved: flag === "shelved" };
    assert.equal(page.waitsForReview(r, is), server.waitsForReview(r, is));
    assert.equal(server.waitsForReview(r, is), status === "rendered" && rendered && !flag, JSON.stringify(r));
  }
});
test("a reel marked Don't post waits for its yes while a booking is ahead", () => {
  const mark = { status: "skipped", network: "all", at: null }, ahead = { status: "scheduled", network: "x", at: "2026-12-21T09:00:00+09:00" }, past = { ...ahead, at: "2026-12-19T09:00:00+09:00" };
  for (const [posts, want] of [[[], false], [[ahead], false], [[mark], true], [[mark, past], true], [[mark, ahead], false]]) {
    assert.equal(server.isShelved(posts, NOW), want, JSON.stringify(posts));
    assert.equal(page.isShelved(posts, NOW), want);
  }
});
test("a booking that was taken back leaves its time free, and Words does not call it booked", () => {
  const line = /^const holdsSlot = .*$/m.exec(readFileSync(new URL("07-posting.js", DIR), "utf8"))[0];
  const holds = new Function(`${line}\nreturn holdsSlot;`)();
  assert.deepEqual(STATES.filter((status) => holds({ status, at: "2026-12-21T09:00:00+09:00" })), ["planned", "scheduled", "queued", "posted"]);
  assert.match(readFileSync(new URL("09-ideas-words.js", DIR), "utf8"), /const posts = postsLog\.filter\(\(p\) => slugs\.has\(p\.slug\) && p\.network !== "all" && \(isLive\(p\) \|\| stillToGo\(p\)\)\)/);
});
test("a network that is off, or not known here, is not in use", () => assert.deepEqual(page.netsInUse(), ["youtube"]));
test("ready to post: approved, not a house reel, and nowhere yet", () => {
  assert.ok(page.readyToPost({ status: "approved", state: "topost" }));
  for (const r of [{ status: "rendered", state: "topost" }, { status: "approved", state: "scheduled" }, { status: "approved", state: "topost", house: true }]) assert.ok(!page.readyToPost(r));
});
test("no page writes its own list of states for what is still to go", () => {
  const own = /\[(?:"(?:planned|scheduled|queued)"(?:, )?){2,3}\]\.includes\([a-z]\.status\)[^;]*(?:> now|> Date\.now\(\)|> new Date\()/;
  const bad = readdirSync(DIR).filter((f) => f !== "00-counts.js").flatMap((f) => readFileSync(new URL(f, DIR), "utf8").split("\n").map((l, i) => (own.test(l) ? `${f}:${i + 1}` : "")).filter(Boolean));
  assert.deepEqual(bad, []);
  assert.equal(readdirSync(DIR).some((f) => /PLAN_NETS/.test(readFileSync(new URL(f, DIR), "utf8"))), false, "one list of the networks in use: netsInUse()");
});
test("Review gives no date on a network Plan posts has paused, and names it", () => {
  const src = readFileSync(new URL("19-making.js", DIR), "utf8").replace(/\r\n/g, "\n");
  const from = src.indexOf("let cLandMemo"), body = src.slice(from, src.indexOf("\n}", from) + 2);
  const run = (quiet) => new Function("postsLog", "overview", "connections", "yt", "autoView", "tcStalled", "netsInUse", "planBooks", "planLeaves", "planReady", "wallOf", `${body}\nreturn cLandTaken();`)(
    [], { reels: [] }, {}, {}, { ready: { youtube: true, bluesky: true, gbp: true } }, () => new Map(quiet.map((n) => [n, {}])), () => ["youtube", "bluesky", "x", "gbp"], () => true, (n) => n === "gbp", () => true, () => "2026-12-24T10:00");
  assert.deepEqual([run([]).nets, run([]).paused], [["youtube", "bluesky"], []]);
  assert.deepEqual([run(["bluesky"]).nets, run(["bluesky"]).paused], [["youtube"], ["bluesky"]]);
});
