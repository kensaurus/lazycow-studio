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
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");

function page(api, waiting = []) {
  const chip = { textContent: "…", title: "", className: "chip", hidden: false };
  const timers = [], drawn = { chat: 0 };
  const env = {
    api, tr, esc, ico: () => "", $: (s) => (s === "#homeCount" ? chip : null),
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
    paintSync: () => {}, paintStatus: () => {}, needsReview: () => waiting, tdNavPaint: () => {}, setTitle: () => {},
    atHome: () => false, renderHome: () => {}, renderQueue: () => {}, cvIsOpen: () => true, cvPaint: () => { drawn.chat++; }, newsOpen: false, paintNewsPanel: () => {}, wsPanel: null, paintWs: () => {}, location: { hash: "#/" }, document: { activeElement: null },
  };
  const names = Object.keys(env);
  const src = `let overview = { reels: [] }, overviewLoaded = false, overviewFailed = false, overviewError = "", lastSync = 0, reel = null;
    const FIRST_CHECK = 6000; let postsFailed = false, postsError = "", postsLogIn = false;
    ${body("paintReelCount")}
    ${body("loadOverview")}
    ${body("overviewCheck")}
    ${body("takeOverview")}
    ${body("loadFailHtml")}
    ${body("loadingHtml")}
    return { loadOverview, loadingHtml, reels: () => overview.reels.length, postsCame: () => { postsLogIn = true; paintReelCount(); }, flags: () => ({ overviewLoaded, overviewFailed, overviewError }) };`;
  return { ...new Function(...names, src)(...names.map((k) => env[k])), chip, timers, drawn };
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
  assert.equal(p.drawn.chat, 1, "an open setup chat draws the newest videos now");
  assert.equal(p.flags().overviewLoaded, true);
  assert.equal(p.flags().overviewFailed, false);
});

test("a tab's first look asks for the last known list, and the real one, once the page is quiet, replaces what was old", async () => {
  const asked = [];
  const was = { reels: [{ slug: "kumo-1", rendered: true }] }, now = { reels: [{ slug: "kumo-1", rendered: true }, { slug: "kumo-2", rendered: true }] };
  const p = page((path) => { asked.push(path); return Promise.resolve(structuredClone(path.endsWith("last=1") ? was : now)); }, [{ slug: "kumo-1" }]);
  await p.loadOverview();
  assert.equal(p.reels(), 1, "drawn from the kept list");
  await p.timers.find((t) => t.ms >= 3000).fn();
  assert.equal(p.reels(), 2, "then the real list");
  await p.loadOverview();
  assert.deepEqual(asked, ["/api/overview?last=1", "/api/overview", "/api/overview"], "only the first look takes the kept one");
});
