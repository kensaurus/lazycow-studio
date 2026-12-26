/**
 * FILE: test/first-reel.test.mjs
 * PURPOSE: The way to the first reel (server/ui/js/37-first-reel.js, 22 Dec 2026): Today says where the first reel is
 *          (being read, made, ready, stopped, approved) with one button, and gets out of the way after it.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const part = readFileSync(new URL("../server/ui/js/37-first-reel.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = readFileSync(new URL("../server/ui/css/12-first-reel.css", import.meta.url), "utf8");
const body = (name) => { const at = part.indexOf(`function ${name}(`); return part.slice(at, part.indexOf("\n}", at) + 2); };

const reel = (over = {}) => ({ slug: "cafe-1", house: false, rendered: false, status: "making", seconds: 12.5, clips: 8, hook: "k.jpg", ...over });
function model({ reels = [], lib = 10, posts = [], job = null, sample = false, tryat = 0, connections = {}, yt = {} } = {}) {
  const env = {
    overviewLoaded: true, postsLoaded: true, overview: { reels, library: { ranch: lib } }, postsLog: posts, foot: { job }, connections, yt, fjGo: 0, lang: "en",
    inSample: () => sample, lsGet: () => tryat, busyJob: (r) => ["queued", "running"].includes(r.job?.status), wsView: {},
    tr: (k, v) => (v ? `${k}|${JSON.stringify(v)}` : k), esc: (s) => String(s), ico: (i) => `<svg ${i}>`, thumb: (p) => `/f?${p}`, mins: (s) => `${s}s left`,
    reelName: (s) => `R:${s}`, plainFail: () => "plain reason", homeFirstHtml: () => "<FIRST>", p30PickHtml: () => "",
  };
  const names = Object.keys(env);
  return new Function(...names, `${body("fjState")}\n${body("fjStage")}\n${body("fjHtml")}\nreturn { fjState, fjHtml, html: () => fjHtml(fjState()) };`)(...names.map((k) => env[k]));
}

test("nothing to say with no footage and no reel, and once a reel is booked or out", () => {
  assert.equal(model({ lib: 0 }).fjState(), null);
  assert.equal(model().fjState(), null, "footage in, no reel asked for: Today's own next step");
  assert.equal(model({ reels: [reel({ rendered: true, status: "rendered" })], posts: [{ network: "youtube", status: "scheduled" }] }).fjState(), null);
  assert.equal(model({ reels: [reel({ house: true, rendered: true, status: "rendered" })] }).fjState(), null, "a house reel is not the person's");
  assert.equal(model({ reels: Array.from({ length: 4 }, (_, i) => reel({ slug: `r${i}`, rendered: true, status: "rendered" })) }).fjState(), null, "well past the first");
  assert.equal(model().html(), "");
});

test("a reel made again with your own words is being made, not ready", () => {
  const again = reel({ rendered: true, status: "rendered", job: { status: "running", stage: 2, stages: 7, pct: 20, eta: 900 } });
  assert.equal(model({ reels: [again] }).fjState().at, "make", "Watch it would play the old words");
  assert.equal(model({ reels: [again, reel({ slug: "cafe-2", rendered: true, status: "rendered" })] }).fjState().r.slug, "cafe-2", "another one that waits comes first");
  const board = readFileSync(new URL("../server/ui/js/36-storyboard.js", import.meta.url), "utf8");
  assert.match(board, /&v=\$\{revCache\[slug\]\?\.v \|\| 0\}/, "after a remake the cards show the new pictures");
});

test("a search keeps its letters when the list arrives while somebody types", () => {
  const src = readFileSync(new URL("../server/ui/js/17-footage.js", import.meta.url), "utf8");
  assert.match(src, /id="footQ"[^>]*value="\$\{esc\(foot\.typed \?\? foot\.q\)\}"/);
  assert.match(src, /foot\.typed = e\.target\.value;/);
});

test("reading, making, ready, stopped and approved, each with its step and at most one main button", () => {
  const states = {
    read: model({ lib: 0, job: { kind: "watch", status: "running", of: 10, done: 4, pct: 40 } }),
    make: model({ reels: [reel({ job: { status: "running", stage: 3, stages: 7, pct: 35, eta: 180 } })] }),
    ready: model({ reels: [reel({ rendered: true, status: "rendered" })] }),
    fail: model({ reels: [reel({ job: { status: "error", lines: ["boom"] } })] }),
    ok: model({ reels: [reel({ rendered: true, status: "approved" })] }),
  };
  const step = { read: 1, make: 2, ready: 3, fail: 2, ok: 4 };
  for (const [at, m] of Object.entries(states)) {
    assert.equal(m.fjState()?.at, at);
    const html = m.html();
    assert.equal((html.match(/<li class="done"/g) || []).length, step[at] - 1, `${at}: the steps behind it are ticked`);
    assert.equal((html.match(/aria-current="step"/g) || []).length, 1);
    assert.ok((html.match(/class="(btn )?primary big"/g) || []).length <= 1, `${at}: one main button`);
  }
  assert.match(states.make.html(), /aria-valuenow="35"[\s\S]*fj_c\.make\.st\.draw<\/b> · 180s left/);
  assert.match(states.ready.html(), /href="#\/review" data-fjwatch="cafe-1"/);
  assert.match(states.fail.html(), /plain reason[\s\S]*data-render="cafe-1"/);
  assert.match(states.ok.html(), /data-fjphone="cafe-1"[\s\S]*href="#\/accounts"/);
});

test("the time left is said once it means something, not from the first percent", () => {
  const early = model({ reels: [reel({ job: { status: "running", stage: 1, stages: 7, pct: 6, eta: 900 } })] }).html();
  assert.match(early, /fj_c\.make\.wait/); assert.doesNotMatch(early, /900s left/);
  assert.match(model({ reels: [reel({ job: { status: "running", stage: 1, stages: 7, pct: 6, eta: 900, typical: 800 } })] }).html(), /900s left/, "with history behind it, at once");
});

test("the sample just opened says it is working, and an old sample with its reel deleted does not", () => {
  assert.equal(model({ lib: 0, sample: true, tryat: Date.now() - 5000 }).fjState()?.at, "read");
  assert.equal(model({ lib: 10, sample: true, tryat: Date.now() - 3600e3 }).fjState(), null);
});

test("an approved reel stops being Today's business once a network is connected", () => {
  assert.equal(model({ reels: [reel({ rendered: true, status: "approved" })], connections: { bluesky: { connected: true } } }).fjState(), null);
  assert.equal(model({ reels: [reel({ rendered: true, status: "approved" })], yt: { connected: true } }).fjState(), null);
});

test("no style name of the card is one the page already uses for something else", () => {
  // "busy" was: the picture was laid over the whole page (seen in a screenshot, not by any test).
  const base = readFileSync(new URL("../server/ui/css/00-base.css", import.meta.url), "utf8");
  for (const [, extra] of body("fjHtml").matchAll(/fj-pic\$\{[^}]*\? " ([a-z]+)"/g)) assert.ok(!base.includes(`\n  .${extra} {`), `.${extra} is taken`);
  assert.match(css, /prefers-reduced-motion/);
});
