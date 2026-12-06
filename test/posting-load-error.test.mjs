/**
 * FILE: test/posting-load-error.test.mjs
 * PURPOSE: Posting must not look like it is still loading when the posts log and the overview both failed
 *   (Mushi report cd063bd6, 6 Dec 2026). The shared wait box kept the title "Please wait…", the moving bar
 *   and the skeleton, with the studio's answer inside and no Try again. A hard error shows "Couldn't load posts",
 *   the answer, and Try again, which reads the posts log and the overview again.
 *   Bookings still draw once the posts log is in, even when YouTube or the connections returned 500.
 * USAGE: node --test test/posting-load-error.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));

function fn(name) {
  const m = new RegExp(`\\n(?:async )?function ${name}\\(`).exec(script);
  assert.ok(m, name);
  let depth = 0, started = false;
  for (let i = m.index + 1; i < script.length; i++) {
    const c = script[i];
    if (c === "{") { depth++; started = true; }
    else if (c === "}") { depth--; if (started && depth === 0) return script.slice(m.index + 1, i + 1); }
  }
  throw new Error("unclosed " + name);
}
const maybe = (name) => (script.includes(`function ${name}(`) ? fn(name) : "");

const PY = 'Python is not set up yet (nothing at /x/python). Run "npm run setup" once.';
const EN = {
  "load.retry": "The studio is not answering yet. Trying again…",
  "load.wait": "Loading {w}…",
  "load.servererr": "The studio answered with a problem: {e}",
  "load.postsfail": "Couldn't load posts",
  "load.again": "Try again",
  "wait.title": "Please wait…",
  "nav.posting": "Posting",
  "posting.sum": "{n} coming up",
  "pv.week": "Week", "pv.cal": "Calendar", "pv.list": "List {n}",
  "posting.t.reels": "All reels {n}", "posting.t.sent": "Sent {n}",
  "plan.noneyet": "Nothing to plan",
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");
const box = { innerHTML: "" };
const $ = (id) => (id === "#home" ? box : { value: "", focus() {}, setSelectionRange() {} });

function page(api) {
  const src = `${maybe("postsFailHtml")}\n${fn("loadingHtml")}\n${fn("loadPosting")}\n${fn("renderPosting")}
    return { loadPosting, renderPosting, failOverview(msg) { overviewFailed = true; overviewError = msg; overviewLoaded = false; }, html: () => $("#home").innerHTML };`;
  const prelude = `let yt = { app: false, connected: false }, postsLog = [], connections = {}, postsHash = "", lastSync = 0, ytVideos = null, drawer = null, reel = null;
    let postsLoaded = false, postsFailed = false, postsLogIn = false, postsError = "";
    let overview = { reels: [] }, overviewLoaded = false, overviewFailed = false, overviewError = "";
    let page = "posting", postTab = "schedule", postView = "days", postNet = "all", postQ = "", postPage = 0, postSeen = "all", postFocus = false, homeFilter = "all";
    let planner = null, stp = null, lang = "en";
    const SEGMENTS = ["all"];
    function renderHome() {}
    function dayOf(iso) { return String(iso || "").slice(0, 10); }
    function bookedAhead() { return postsLog.filter((p) => ["planned", "scheduled", "queued"].includes(p.status) && p.network !== "all" && p.at); }
    function recentPosts() { return []; }
    function stateCounts() { return { all: 0, topost: 0 }; }
    function postNetBar() { return ""; }
    function vxPostBar() { return ""; }
    function vxPostKeep() { return true; }
    function repeatMap() { return new Map(); }
    function tcListHtml(_all, _card, near) { return near.map(([, ps]) => ps.map((p) => \`<div class="postline">\${p.slug}</div>\`).join("")).join(""); }
    ${src}`;
  const noop = () => "";
  const names = ["api", "tr", "esc", "$", "setTimeout", "toast", "ico", "paintSync", "paintDrawer", "postNews", "loadStale", "loadAuto", "atHome", "crumbs",
    "autoHtml", "versionsLineHtml", "staleHtml", "levelsHtml", "p30Fold", "healthStrip", "p30Health", "tcViewSlug", "ftShown", "postPager"];
  const env = {
    api, tr, esc, $, setTimeout: () => 0, toast() {}, ico: () => "", paintSync() {}, paintDrawer() {}, postNews() {}, loadStale() {}, loadAuto() {},
    atHome: () => true, crumbs: () => "<nav>Posting</nav>",
    autoHtml: noop, versionsLineHtml: noop, staleHtml: noop, levelsHtml: noop, p30Fold: () => "", healthStrip: noop, p30Health: noop,
    tcViewSlug: (v) => v, ftShown: () => false, postPager: () => "",
  };
  return new Function(...names, prelude)(...names.map((k) => env[k]));
}

test("renderPosting with posts and overview failed shows Couldn't load posts and the answer, and no w9bar or skel", async () => {
  const h = page(() => Promise.reject(new Error(PY)));
  await h.loadPosting();
  h.failOverview(PY);
  h.renderPosting();
  const out = h.html();
  assert.match(out, /Couldn't load posts/);
  assert.match(out, /Python is not set up yet/);
  assert.match(out, /Try again/);
  assert.match(out, /data-loadagain/);
  assert.doesNotMatch(out, /w9bar/);
  assert.doesNotMatch(out, /skel/);
  assert.doesNotMatch(out, /Please wait/);
});

test("Try again re-reads the posts log and the overview", async () => {
  const calls = [];
  const loadOverview = () => { calls.push("/api/overview"); return Promise.reject(new Error(PY)); };
  const loadPosting = () => { calls.push("/api/posts"); return Promise.resolve(); };
  const document = { querySelector() { return { disabled: false }; } };
  let painted = 0;
  const src = `${fn("retryLoad")}\nreturn retryLoad();`;
  await new Function("loadOverview", "loadPosting", "document", "atHome", "renderHome", src)(loadOverview, loadPosting, document, () => true, () => { painted += 1; });
  assert.equal(painted, 1);
  assert.ok(calls.includes("/api/overview"));
  assert.ok(calls.includes("/api/posts"));
});

test("booked posts show on Posting once the posts log is in, even when YouTube and the connections return 500", async () => {
  const booked = [{ id: 7, slug: "lunch-1201", network: "instagram", status: "scheduled", at: "2026-12-20T19:00+09:00", url: "" }];
  const h = page((p) => (p === "/api/posts" ? Promise.resolve(booked) : Promise.reject(new Error(PY))));
  await h.loadPosting();
  h.failOverview(PY);
  h.renderPosting();
  const out = h.html();
  assert.match(out, /lunch-1201/);
  assert.doesNotMatch(out, /Please wait/);
  assert.doesNotMatch(out, /w9bar/);
});
