/**
 * FILE: test/shared-reads.test.mjs
 * PURPOSE: Reads that arrive together share one helper call; a write forgets them (2 Dec 2026: /api/overview 7-31 s).
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import http from "node:http";
import { sharedRead, lastRead, lastAnswers, nextAsk, forgetSharedReads, forgetAroundWrite, onJobEvent, SHARED_MS, LAST_MS } from "../server/shared-reads.mjs";
import { resultsRoutes } from "../server/routes/results.mjs";

test("the same read asked while one is under way shares its answer, and is reused for a short while only", async () => {
  forgetSharedReads();
  let calls = 0, clock = 1000;
  const now = () => clock;
  const fn = () => new Promise((ok) => setTimeout(() => ok({ n: ++calls }), 5));
  const [a, b] = await Promise.all([sharedRead("k", fn, now), sharedRead("k", fn, now)]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  clock += SHARED_MS - 1;
  assert.equal((await sharedRead("k", fn, now)).n, 1, "still fresh");
  clock += 2;
  assert.equal((await sharedRead("k", fn, now)).n, 2, "past the window: asked again");
});

test("a write forgets the shared answers, and a failed read is not kept", async () => {
  forgetSharedReads();
  let calls = 0;
  const fn = async () => ({ n: ++calls });
  await sharedRead("k", fn);
  forgetSharedReads();
  assert.equal((await sharedRead("k", fn)).n, 2);
  await assert.rejects(sharedRead("bad", async () => { throw new Error("helper timeout"); }));
  assert.equal((await sharedRead("bad", fn)).n, 3, "the next read tries again");
});

test("a tab's first look gets the last answer at once; the read behind it asks again, and a write leaves nothing to hand out", async () => {
  forgetSharedReads();
  let calls = 0, clock = 1000;
  const now = () => clock, fn = async () => ({ n: ++calls });
  await sharedRead("posts", fn, now);
  clock += SHARED_MS + 1;
  assert.equal((await lastRead("posts", fn, now)).n, 1, "the kept one, past the short window");
  assert.equal((await sharedRead("posts", fn, now)).n, 2, "the page's second read is the real list");
  clock += LAST_MS;
  assert.equal((await lastRead("posts", fn, now)).n, 3, "never older than LAST_MS");
  forgetSharedReads();
  assert.equal((await lastRead("posts", fn, now)).n, 4, "nothing old after a write");
  clock += SHARED_MS + 1;
  let go; const slow = sharedRead("posts", () => new Promise((ok) => { go = () => ok({ n: 5 }); }), now);
  assert.equal((await lastRead("posts", fn, now)).n, 4, "a new tab does not wait for the read that is on its way");
  forgetSharedReads(); go(); await slow;
  assert.equal((await lastRead("posts", fn, now)).n, 5, "an answer from before a write is not kept");
});

test("the server shares its reads and warms the reel list as it starts (review.mjs)", async () => {
  const { readFileSync } = await import("node:fs");
  const src = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(src, /structuredClone\(await read\("overview", \(\) => ask\(\{ cmd: "overview" \}\)\)\)/, "a copy: jobs are laid on it");
  assert.match(readFileSync(new URL("../server/routes/posts.mjs", import.meta.url), "utf8"), /\? lastRead : sharedRead\)\("posts", \(\) => ask\(\{ cmd: "posts" \}\)\)/);
  assert.match(src, /if \(req\.method !== "GET" && req\.method !== "HEAD" && !READS_BY_POST\.has\(url\.pathname\)\) \{\r?\n\s*forgetAroundWrite\(res, tellChanged\);/, "a write forgets them");
  assert.match(src, /if \(!changesNothing\(req\)\) \{ forgetSharedReads\(\); DUE\.forget\("post-due"\); \}/, "so does any other helper command, and what is due is looked at again (an approval)");
  assert.match(src, /const changesNothing = \(req\) => \(SHARED_CMDS\.has\(req\.cmd\) && !req\.action\) \|\| \(req\.cmd === "storyboard" && req\.action !== "swap"\) \|\| req\.cmd === "perf_read"\s*\|\| \(req\.cmd === "live" && \(\(req\.action === "settings" && !req\.set\) \|\| req\.action === "waiting"\)\) \|\| req\.cmd === "tricks" \|\| req\.cmd === "explainer_mix" \|\| req\.cmd === "explainer_humanize";/, "a swap changes a reel; reading its storyboard, or the scores, or looking for picture ideas, does not");
  assert.match(src, /const READS_BY_POST = new Set\(\["\/api\/ui\/usage", "\/api\/library", "\/api\/agent\/test", "\/api\/game", "\/api\/anywhere\/enter", "\/api\/tricks\/rough", "\/api\/explainers\/mix", "\/api\/explainers\/humanize"\]\);/, "pairing a phone, counting a page visit, searching the footage, testing the line to an AI app and the choices on the pasture forget nothing");
  assert.match(src, /server\.once\("listening"[^]*?sharedRead\("overview", \(\) => ask\(\{ cmd: "overview" \}\)\)\.catch/, "warmed at start");
});

test("a job that ends makes the next read ask the helper again; a running one does not", async () => {
  forgetSharedReads();
  let calls = 0;
  const fn = async () => ({ n: ++calls });
  await sharedRead("overview", fn);
  onJobEvent({ slug: "office-1129-4", kind: "build", status: "running" });
  onJobEvent({ slug: "office-1129", kind: "build", status: "queued" });
  assert.equal((await sharedRead("overview", fn)).n, 1, "still shared while jobs run");
  onJobEvent({ slug: "office-1129-4", kind: "build", status: "done" });
  assert.equal((await sharedRead("overview", fn)).n, 2, "read again after the job ended");
  onJobEvent({ slug: "stop", kind: "stop", status: "error" });
  assert.equal((await sharedRead("overview", fn)).n, 3, "an error ends it too");
  const src = (await import("node:fs")).readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  assert.match(src, /if \(event === "job"\) onJobEvent\(job\);/, "every job event reaches it");
});

test("asking which accounts are connected keeps the shared reel list; a command that writes drops it", () => {
  const src = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8");
  const set = /const SHARED_CMDS = new Set\(\[([^\]]+)\]\)/.exec(src)[1];
  assert.match(set, /"connections"/);
  for (const reads of ["library", "ids", "asset", "review"]) assert.match(set, new RegExp(`"${reads}"`), reads);  // asked by nearly every page (24 Dec 2026)
  for (const writes of ["package", "veto", "cover", "alternate", "audio_fetch", "autopilot"]) assert.ok(!set.includes(`"${writes}"`), writes);
  assert.match(src, /SHARED_CMDS\.has\(req\.cmd\) && !req\.action/, "the same command with an action is a write");
});

test("a slow look gives its last answer at once, says it is reading a new one, and keeps the last when a read fails", async () => {
  let calls = 0, clock = 1000, fail = false;
  const looks = lastAnswers({ freshMs: 100, most: 2, now: () => clock });
  const fn = async () => { if (fail) throw new Error("no"); return { n: ++calls }; };
  assert.deepEqual(await looks.get("map", fn), { n: 1 });
  clock += 50; assert.deepEqual(await looks.get("map", fn), { n: 1 }, "still fresh: not read again");
  clock += 100; assert.deepEqual(await looks.get("map", fn), { n: 1, reading: true }, "the last answer, at once");
  await new Promise((ok) => setTimeout(ok, 5));
  assert.deepEqual(await looks.get("map", fn), { n: 2 }, "the one read behind it");
  clock += 200; fail = true; await looks.get("map", fn); await new Promise((ok) => setTimeout(ok, 5));
  assert.equal((await looks.get("map", fn)).n, 2, "a failed read keeps the last answer");
  await assert.rejects(looks.get("new", fn), /no/, "nothing kept: the failure is said");
  fail = false; await looks.get("b", fn); await looks.get("c", fn);
  clock = 0; assert.equal((await looks.get("map", fn)).n, 5, "only the latest few are kept");
  looks.forget(); assert.equal((await looks.get("c", fn)).n, 6);
});

test("a read that asks to be kept for ten minutes is kept that long, and dropped by a write; Review's scores ask for it", async () => {
  let calls = 0, clock = 1000; const get = () => sharedRead("scores", async () => ++calls, () => clock, 600_000);
  forgetSharedReads();
  assert.equal(await get(), 1);
  clock += 599_000; assert.equal(await get(), 1, "3 to 5 s of work, done again at every visit to Review");
  clock += 2_000; assert.equal(await get(), 2);
  forgetSharedReads(); assert.equal(await get(), 3);

  let asked = 0;
  const answer = resultsRoutes({ ask: async () => ({ n: ++asked }), send: (_res, _status, data) => data });
  const at = Date.now, open = () => answer({ method: "GET" }, {}, new URL("http://x/api/perf/scores"));
  try {
    await open(); Date.now = () => at() + 60_000; await open();
    assert.equal(asked, 1, "a minute later the same answer is given");
  } finally { Date.now = at; forgetSharedReads(); }
});

test("a write drops the kept answers when its work is over: also when it fails after saving, and when its page has left", async () => {
  let saved = 0, told = 0, midway = null, over = null;
  const scores = () => sharedRead("scores", async () => saved, Date.now, 600_000);
  const server = http.createServer(async (req, res) => {
    forgetAroundWrite(res, () => { told++; });
    res.once("close", () => { if (!res.writableEnded) scores(); });  // and again right after its own page has left
    await scores(); midway?.();                                   // a page reads the scores while the write is under way
    await new Promise((ok) => setTimeout(ok, 60));
    saved++; res.writeHead(req.url === "/fails" ? 504 : 200); res.end("{}"); over?.();
  });
  await new Promise((ok) => server.listen(0, "127.0.0.1", () => ok(null)));
  const at = `http://127.0.0.1:${/** @type {any} */ (server.address()).port}`;
  try {
    await fetch(`${at}/works`, { method: "POST" }); assert.equal(await scores(), 1); assert.equal(told, 1);
    await fetch(`${at}/fails`, { method: "POST" }); assert.equal(await scores(), 2, "a failed write may have saved a part"); assert.equal(told, 1);
    const stop = new AbortController(), begun = new Promise((ok) => { midway = ok; }), done = new Promise((ok) => { over = ok; });
    const left = fetch(`${at}/works`, { method: "POST", signal: stop.signal }).catch(() => "left");
    await begun; stop.abort(); assert.equal(await left, "left"); await done;
    assert.equal(await scores(), 3, "the page left, the write went on");
  } finally { server.close(); forgetSharedReads(); }
});

test("what somebody opened goes before the sums, and nothing goes before a write", () => {
  const read = (cmd) => ({ cmd, reads: true }), write = (cmd) => ({ cmd, reads: false });
  assert.equal(nextAsk([read("perf_read"), read("posts"), read("review")]), 2, "the reel just opened");
  assert.equal(nextAsk([read("perf_read"), write("project"), read("ids")]), 1, "its timeline");
  assert.equal(nextAsk([read("perf_read"), write("save"), read("review")]), 0, "a change asked for earlier is seen");
  assert.equal(nextAsk([write("save"), read("library")]), 0);
  assert.equal(nextAsk([read("posts"), read("overview")]), 0, "otherwise in the order they came");
  assert.equal(nextAsk([read("perf_read"), read("contents"), read("connections"), read("themes")]), 2, "a quick question before the sums");
  assert.equal(nextAsk([read("perf_read"), write("save"), read("connections")]), 0, "never past a write");
  assert.equal(nextAsk([read("perf_read"), read("contents")]), 0, "the sums themselves in their order");
});

test("a round that found nothing to do forgets no answer (a check of what is due ran every few minutes, all day)", async () => {
  forgetSharedReads();
  let calls = 0;
  const fn = async () => ({ n: ++calls });
  await sharedRead("overview", fn);
  onJobEvent({ status: "done", idle: "nothing" });
  assert.equal((await sharedRead("overview", fn)).n, 1);
  onJobEvent({ status: "done" });
  assert.equal((await sharedRead("overview", fn)).n, 2);
});
