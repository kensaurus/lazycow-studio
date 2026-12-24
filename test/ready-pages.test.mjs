/**
 * FILE: test/ready-pages.test.mjs
 * PURPOSE: Pages open at once (24 Dec 2026): a page's read made ahead is handed out once and never after a change, and
 *          the posting log and the dates are worked out once. Runs the page's own code (server/ui/js).
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

const js = (f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8").replaceAll("\r\n", "\n");
const cut = (src, from, to) => {
  const a = src.indexOf(from), b = src.indexOf(to, a);
  assert.ok(a >= 0 && b > a, `${from} … ${to}`);
  return src.slice(a, b);
};

function reads() {
  const asked = [], clock = { at: 0 };
  let slow = null;
  const ctx = vm.createContext({ performance: { now: () => performance.now() + clock.at }, structuredClone, AbortController, Error, setTimeout, clearTimeout, Promise, Map, Set, asked,
    apiSend: async (path) => { asked.push(path); if (slow) { const p = slow; slow = p.once ? null : p; await p; } return { n: asked.length }; } });
  vm.runInContext(`${cut(js("00-core.js"), "const API_SHARE", "async function apiSend(")}
    ${cut(js("00-core.js"), "function apiWithin(", "// A POST that starts work")}
    this.api = api; this.warm = apiWarm; this.unready = apiUnready; this.within = apiWithin;`, ctx);
  return { ...ctx, asked, clock, hold(p) { slow = p; } };
}

test("a read made ahead is handed out once, then the studio is asked again", async () => {
  const r = reads();
  await r.warm("/api/words");
  await r.warm("/api/words");
  assert.equal(r.asked.length, 1, "a fresh one is not read twice");
  assert.equal((await r.api("/api/words")).n, 1);
  assert.equal(r.asked.length, 1, "the page did not wait");
  assert.equal((await r.api("/api/words")).n, 2, "the second time it is read");
});

test("pointing at a tab again after two minutes reads again, and never keeps an old answer as a new one", async () => {
  const r = reads();
  for (let i = 0; i < 5; i++) { await r.warm("/api/words"); r.clock.at += 180e3; }
  assert.equal(r.asked.length, 5, "one read each time");
  assert.equal((await r.api("/api/words")).n, 5, "the page gets the newest");
});

test("a page's reads never take every connection: at most four at once, so a video can start", async () => {
  const r = reads(); let go; r.hold(new Promise((ok) => { go = ok; }));
  const all = ["/api/autopost", "/api/connections", "/api/youtube", "/api/perf/scores", "/api/themes", "/api/reel?slug=a", "/api/plan-check", "/api/jobs"].map((p) => r.api(p));
  await new Promise((ok) => setTimeout(ok, 5));
  assert.equal(r.asked.length, 4, "two slow ones and two others");
  assert.ok(r.asked.includes("/api/themes"), "a slow read does not hold the others up");
  go(); await Promise.all(all);
  assert.equal(r.asked.length, 8, "all are read in the end");
});

test("a footage search is a read: it forgets nothing", async () => {
  const r = reads();
  await r.warm("/api/words");
  await r.api("/api/library", { method: "POST" });
  assert.equal((await r.api("/api/words")).n, 1);
});

test("a read on its way that is never answered does not hold a page with a time limit", async () => {
  const r = reads(); const never = new Promise(() => {}); never.once = true; r.hold(never);
  r.warm("/api/perf/insights?weeks=4");
  assert.equal((await r.within("/api/perf/insights?weeks=4", 40)).n, 2, "asked once more after the limit");
});

test("a write or news from the studio forgets what was read ahead, also a read still on its way", async () => {
  const r = reads();
  await r.warm("/api/comments");
  await r.api("/api/reply", { method: "POST" });
  assert.equal((await r.api("/api/comments")).n, 3, "read again after the write");
  let go; r.hold(new Promise((ok) => { go = ok; }));
  const late = r.warm("/api/log");
  r.unready(); go(); await late; r.hold(null);
  const before = r.asked.length;
  await r.api("/api/log");
  assert.equal(r.asked.length, before + 1, "the answer from before the change is not used");
});

test("a page opened while its read is on the way waits for that one, and it is not handed out again", async () => {
  const r = reads(); let go; r.hold(new Promise((ok) => { go = ok; }));
  const warm = r.warm("/api/research"), page = r.api("/api/research");
  go(); await warm;
  assert.equal((await page).n, 1);
  assert.equal(r.asked.length, 1, "one read for both");
  r.hold(null);
  assert.equal((await r.api("/api/research")).n, 2, "the next look is a new read");
});

test("whoever saves something, every open page is told (review.mjs)", () => {
  const src = readFileSync(new URL("../server/review.mjs", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  assert.match(src, /forgetSharedReads\(\);\n\s*res\.once\("finish", \(\) => \{ if \(res\.statusCode < 400\) tellChanged\(\); \}\);/);
  assert.match(src, /writeEvent\("changed", \{\}\)/);
  assert.match(js("00-core.js"), /addEventListener\("changed"/, "the page listens to it, so sharedEvents() passes it on");
});

test("a job's steps keep what was read ahead; its end does not", () => {
  const line = /const news = (.+);\n/.exec(js("00-core.js"))[1], news = vm.runInNewContext(line);
  const job = (status) => ({ name: "job", data: JSON.stringify({ slug: "a", status }) });
  assert.deepEqual([job("queued"), job("running"), job("done"), job("error"), { name: "posts", data: "" }, { name: "open" }].map(news), [false, false, true, true, true, false]);
});

test("every page read ahead is a page, and reads only", () => {
  const src = js("49-ready.js"), table = cut(src, "const READY", "];");
  const paths = [...table.matchAll(/"(\/api\/[^"]+)"/g)].map((m) => m[1]);
  assert.ok(paths.length >= 13);
  const all = readFileSync(new URL("../server/editor.html", import.meta.url), "utf8");
  assert.match(all, /49-ready\.js/);
  assert.doesNotMatch(src, /method:|post\(/);
});

test("a reel's posts come from the log as it is now", () => {
  const ctx = vm.createContext({ Map });
  vm.runInContext(`let postsLog = [{ slug: "a", status: "scheduled" }, { slug: "b", status: "posted" }];
    ${cut(js("02-nav-tools.js"), "let postsBy", "function postState")}
    this.of = postsOf; this.set = (v) => { postsLog = v; }; this.add = (p) => postsLog.push(p); this.mark = (i, s) => { postsLog[i].status = s; };`, ctx);
  const got = (s) => JSON.stringify(ctx.of(s).map((p) => p.status));
  assert.equal(got("a"), '["scheduled"]');
  ctx.mark(0, "posted"); assert.equal(got("a"), '["posted"]', "a changed row");
  ctx.add({ slug: "a", status: "failed" }); assert.equal(got("a"), '["posted","failed"]', "a new row");
  ctx.set([{ slug: "b", status: "skipped" }]); assert.equal(got("a"), "[]", "a new log"); assert.equal(got("b"), '["skipped"]');
});

test("a date in the audience's zone is right for each zone and minute, also from the kept ones", () => {
  const ctx = vm.createContext({ Map, Intl, Math });
  vm.runInContext(`const PC_TZ = "UTC"; let AUD_TZ = "Asia/Tokyo";
    ${cut(js("18-editor.js"), "const tzKnown", '// "2026-11-12T19:00" read')}
    this.wall = wallOf; this.zone = (z) => { AUD_TZ = z; };`, ctx);
  const t = Date.parse("2026-12-24T15:00:59Z");
  for (let i = 0; i < 2; i++) {
    ctx.zone("Asia/Tokyo"); assert.equal(ctx.wall(t), "2026-12-25T00:00"); assert.equal(ctx.wall(t + 1000), "2026-12-25T00:01");
    ctx.zone("America/New_York"); assert.equal(ctx.wall(t), "2026-12-24T10:00");
    ctx.zone("Not/AZone"); assert.equal(ctx.wall(t), "2026-12-24T15:00", "this computer's zone");
  }
});
