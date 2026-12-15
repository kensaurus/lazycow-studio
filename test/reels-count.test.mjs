/**
 * FILE: test/reels-count.test.mjs
 * PURPOSE: The Reels tab's count must not stay on "…" when /api/overview fails
 *   (Mushi report e3bbb585, 6 Dec 2026). The chip is painted only after that read
 *   succeeds, and a failure was not asked again, so the box never changed while
 *   /api/youtube, /api/posts and /api/connections kept returning 500.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => {
  let at = script.indexOf(`\nasync function ${name}(`);
  if (at < 0) at = script.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return script.slice(at + 1, script.indexOf("\n}", at + 1) + 2);
};

const EN = {
  "load.retry": "The studio is not answering yet. Trying again…",
  "load.wait": "Loading {w}…",
  "load.servererr": "The studio answered with a problem: {e}",
  "load.couldnt": "Couldn't load {w}",
  "load.posts": "posts",
  "sys.retry": "Try again",
  "wait.title": "Please wait…",
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");

function page(api, waiting = []) {
  const chip = { textContent: "…", title: "", className: "chip", hidden: false };
  const timers = [];
  const env = {
    api, tr, esc, ico: () => "", $: (s) => (s === "#homeCount" ? chip : null),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    paintSync: () => {}, paintStatus: () => {}, needsReview: () => waiting, tdNavPaint: () => {}, setTitle: () => {},
    atHome: () => false, renderHome: () => {}, renderQueue: () => {}, location: { hash: "#/" },
  };
  const names = Object.keys(env);
  const src = `let overview = { reels: [] }, overviewLoaded = false, overviewFailed = false, overviewError = "", lastSync = 0, reel = null;
    let postsFailed = false, postsError = "", postsLogIn = false;
    ${body("paintReelCount")}
    ${body("loadOverview")}
    ${body("loadFailHtml")}
    ${body("loadingHtml")}
    return { loadOverview, loadingHtml, postsCame: () => { postsLogIn = true; paintReelCount(); }, flags: () => ({ overviewLoaded, overviewFailed, overviewError }) };`;
  return { ...new Function(...names, src)(...names.map((k) => env[k])), chip, timers };
}

const PY = "Python is not set up yet (nothing at /x/venv/bin/python). Run \"npm run setup\" once, or double-click Start Lazycow.";

test("a failed overview read replaces the Reels tab's … and is asked again", async () => {
  const p = page(() => Promise.reject(new Error(PY)));
  await p.loadOverview().catch(() => {});
  assert.notEqual(p.chip.textContent, "…");
  assert.notEqual(p.chip.textContent, "...");
  assert.equal(p.chip.hidden, false);
  assert.match(p.chip.title, /Python is not set up yet/);
  assert.match(p.loadingHtml("Reels"), /The studio answered with a problem: Python is not set up yet/);
  assert.doesNotMatch(p.loadingHtml("Reels"), /Loading Reels/);
  assert.ok(p.timers.some((t) => t.ms === 4000), "the read is asked again");
});

test("the Make tab counts reels to review only once the posting log says which are shelved", async () => {
  // 15 Dec 2026: a shelved reel showed as "1 to review" beside Reels all day.
  const reels = ["a", "b", "c"].map((slug) => ({ slug, house: false, rendered: true, status: "rendered" }));
  const p = page(async () => ({ reels }), [reels[0]]);
  await p.loadOverview();
  assert.equal(p.chip.hidden, true, "nothing until it is known what waits");
  p.postsCame();
  assert.equal(String(p.chip.textContent), "1");
  assert.equal(p.chip.className, "chip warn");
});

test("once overview arrives, the Make tab has no number while nothing waits for a review", async () => {
  const p = page(async () => ({ reels: [{ slug: "a", house: false, rendered: true, status: "approved" }, { slug: "h", house: true, rendered: true, status: "rendered" }] }));
  await p.loadOverview();
  assert.equal(String(p.chip.textContent), "", "the size of the library is not news");
  assert.equal(p.chip.hidden, true);
  assert.equal(p.flags().overviewLoaded, true);
  assert.equal(p.flags().overviewFailed, false);
});
