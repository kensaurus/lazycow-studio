/**
 * FILE: test/recovery.test.mjs
 * PURPOSE: The rules by which the studio helps itself (server/recovery.mjs): second tries only where they help, no work
 *          when there is nothing to do, longer waits for what keeps failing.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { retryAfter } from "../server/autoplan.mjs";
import { dueGate, dueNow, fileStamp, MOST_STARTS, passingFailure, resumable, shorterLog, silentFor, waitLonger, writeWhole } from "../server/recovery.mjs";

test("a second try for a passing trouble, never for a rule of the reel (the failures of the job history)", () => {
  for (const [code, line] of [[1, "RuntimeError: rendering failed for fire-1207 9x16; see raw_9x16.log"], [1, "RuntimeError: remotion failed for pov-1114 9x16; see raw_9x16.log"],
    [1, "subprocess.TimeoutExpired: Command '['ffmpeg.exe', '-i', 'D:\\\\clips\\\\a.mp4']' timed out"], [1, "MemoryError"], [null, ""], [3221225477, "x"], [137, ""], [1, "PermissionError: [WinError 32] in use"]])
    assert.equal(passingFailure(code, [line]), true, line || String(code));
  for (const line of ["ValueError: fact guard: bare-bokujo", "RuntimeError: pov-1129: too many photos: 3 of 9 (keep video the main track)", "KeyError: 'ja'", "studio.shot.ShotError: a.mp4 at 2.0 s came out black",
    "OSError: [Errno 28] No space left on device", "RuntimeError: connect-1108-long: length 36.5s outside 8-25 s", "something nobody has seen"])
    assert.equal(passingFailure(1, [line]), false, line);
  assert.equal(passingFailure(null, ["OSError: No space left on device"]), false);
});

test("a render that went down with the studio each time is not started again by itself", () => {
  assert.equal(resumable({}), true); assert.equal(resumable({ starts: MOST_STARTS - 1 }), true); assert.equal(resumable({ starts: MOST_STARTS }), false);
});

test("the minute check: a post whose time has come, or one a stopped studio left half handed over, even for next month", () => {
  const T = Date.parse("2026-12-28T10:00:00Z"), later = "2027-01-20T19:00+09:00", ago = (min) => new Date(T - min * 60e3).toISOString().replace("Z", "000+00:00");
  const due = (r) => dueNow([{ status: "scheduled", at: "2026-12-01T10:00Z" }, r], retryAfter, T);
  assert.equal(due({ status: "queued", at: "2026-12-28T09:59Z", note: "" }), true); assert.equal(due({ status: "queued", at: later, note: "" }), false);
  assert.equal(due({ status: "queued", at: "2026-12-28T09:59Z", note: "retry 1/2 after 2026-12-28T10:05+00:00: x" }), false);
  for (const step of ["publishing", "sending"]) {
    assert.equal(due({ status: "queued", at: later, note: `${step} since ${ago(29)}` }), false, "somebody is at it");
    assert.equal(due({ status: "queued", at: later, note: `${step} since ${ago(31)}` }), true, "its sender is gone");
  }
  assert.equal(due({ status: "queued", at: "2026-12-28T09:59Z", note: `sending since ${ago(1)}` }), false, "going out now");
  assert.equal(due({ status: "failed", at: later, note: `publishing since ${ago(31)}` }), false);
  const server = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(server, /if \(dueNow\(rows, retryAfter, now\)\) sendDue\("post-due"/, "the minute check asks this rule");
});

test("what is due: a look only when something changed, came due, or an hour has gone", () => {
  const g = dueGate({ mostMs: 1000 }), T = Date.parse("2026-12-28T10:00:00Z");
  assert.equal(g.needed("a", "s1", T), true, "never looked");
  g.ran("a", "s1", null, T);
  assert.equal(g.needed("a", "s1", T + 500), false); assert.equal(g.needed("b", "s1", T), true, "each project on its own");
  assert.equal(g.needed("a", "s2", T + 500), true, "the catalog changed: a new booking, an approval");
  assert.equal(g.needed("a", "s1", T + 1000), true, "an hour"); assert.equal(g.needed("a", "s1", T - 5000), true, "the clock went back");
  g.ran("a", "s1", "2026-12-28T10:00:00.400Z", T);
  assert.equal(g.needed("a", "s1", T + 399), false); assert.equal(g.needed("a", "s1", T + 400), true, "its time has come");
  g.ran("a", "s1", "nonsense", T); assert.equal(g.needed("a", "s1", T + 400), false);
  g.forget("a"); assert.equal(g.needed("a", "s1", T), true);
});

test("what keeps failing waits 1, 2, 4 hours and at most a day; one success and it starts over", () => {
  const H = 3600e3, w = waitLonger({}, { slackMs: 0 }), waits = [];
  for (let k = 0; k < 7; k++) { w.failed("p1", 0); waits.push(w.tries.p1.next / H); }
  assert.deepEqual(waits, [1, 2, 4, 8, 16, 24, 24]);
  assert.equal(w.ready("p1", 23 * H), false); assert.equal(w.ready("p1", 24 * H), true); assert.equal(w.ready("p2", 0), true);
  w.failed("p1", 0, 6 * H); assert.equal(w.tries.p1.next, 6 * H);
  w.worked("p1"); assert.equal(w.ready("p1", 0), true);
  const few = waitLonger({}, { most: 2 }); for (const id of ["a", "b", "a", "c"]) few.failed(id, 0);
  assert.deepEqual(Object.keys(few.tries), ["a", "c"], "the oldest go");
});

test("silence is counted from the last word of a running job", () => {
  assert.equal(silentFor({ status: "running", started: 10, heard: 40 }, 100), 60); assert.equal(silentFor({ status: "running", started: 10 }, 100), 90);
  assert.equal(silentFor({ status: "done", started: 10 }, 100), 0); assert.equal(silentFor(null, 100), 0);
});

test("files: replaced whole, a stamp that changes with them, and a history that stays short without losing a line", (t) => {
  const dir = mkdtempSync(join(tmpdir(), "recovery-")); t.after(() => rmSync(dir, { recursive: true, force: true }));
  const f = join(dir, "renders", "jobs.jsonl");
  assert.equal(fileStamp(f), ""); writeWhole(f, "one\n"); const was = fileStamp(f); assert.equal(readFileSync(f, "utf8"), "one\n");
  const all = Array.from({ length: 50 }, (_, i) => `{"n":${i}}`).join("\n") + "\n";
  writeFileSync(f, all); assert.notEqual(fileStamp(f), was);
  const even = (r) => r.n % 2 === 0;
  assert.equal(shorterLog(f, even, 26), 0); assert.equal(readFileSync(f, "utf8"), all, "not worth it: untouched");
  assert.equal(shorterLog(f, even, 25), 25);
  const kept = readFileSync(f, "utf8").trim().split("\n"), old = join(dir, "renders", "jobs.old.jsonl"), moved = readFileSync(old, "utf8").trim().split("\n");
  assert.equal(kept.length + moved.length, 50); assert.deepEqual([...kept, ...moved].sort(), all.trim().split("\n").sort(), "no line is lost");
  assert.equal(shorterLog(f, () => true, 1), 25); assert.equal(readFileSync(old, "utf8").trim().split("\n").length, 50, "a second time adds to it");
  assert.equal(shorterLog(join(dir, "none.jsonl"), even), 0);
});
