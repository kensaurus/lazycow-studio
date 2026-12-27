/**
 * FILE: test/footage-load-fail.test.mjs
 * PURPOSE: A hard read (HTTP 500 while the studio is up) is one error state, not a loading
 *   skeleton and not an invitation to add footage (Mushi report bfe0117d, 6 Dec 2026).
 *   Footage › Add footage replaces the drop zone and "Where footage comes from · starting".
 *   Posting says "Couldn't load posts" with no progress bar and no skeleton rows.
 *   Tab subtitles say "Couldn't load" only. The page-header meta does not repeat the error.
 * USAGE: node --test test/footage-load-fail.test.mjs
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
/** One top-level function, or "" when this build does not have it yet. */
const take = (name) => {
  let at = script.indexOf(`\nasync function ${name}(`);
  if (at < 0) at = script.indexOf(`\nfunction ${name}(`);
  if (at < 0) return "";
  return script.slice(at + 1, script.indexOf("\n}", at + 1) + 2);
};
const EN = {
  "load.couldnt": "Couldn't load {w}",
  "load.short": "Couldn't load",
  "load.posts": "posts",
  "load.footage": "footage",
  "load.servererr": "The studio answered with a problem: {e}",
  "load.retry": "The studio is not answering yet. Trying again…",
  "load.wait": "Loading {w}…",
  "sys.retry": "Try again",
  "src.title": "Where footage comes from",
  "ah.drop": "Drag photos and videos here",
  "fs.add": "Add footage",
  "nav.posting": "Posting",
  "f.empty": "No footage yet.",
  "f.emptyhint": "Add a footage folder.",
  "f.count": "{n} clips",
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");
const PY = "Python is not set up yet (nothing at /x/venv/bin/python). Run \"npm run setup\" once, or double-click Start Lazycow.";
const use = (src, env) => {
  const names = Object.keys(env);
  return new Function(...names, src)(...names.map((k) => env[k]));
};

test("Sources with sources failed shows the error state and no drop zone or starting line", () => {
  const foot = {
    g: { connected: false, app: true }, src: { sources: [], last: {}, watch: {}, error: PY, answered: PY },
    addMore: "", otherOpen: true, session: null, away: false, items: [], itemsOk: false, error: PY,
    loading: false, q: "", f: "all", h: null, srcLoading: true, job: { status: "running", kind: "scan", label: "starting" },
  };
  const env = {
    foot, sys: { down: false }, collect: {}, tr, trR: (k) => k, esc, ico: () => "", gpConnectHref: () => "#g",
    AH_KIND: { cloud: { cls: "k-cloud", icon: "" }, people: { cls: "k-people", icon: "" }, pc: { cls: "k-pc", icon: "" } },
    srcKind: (x) => [x.kind], collectBody: () => "<COLLECT>", sourceMap: () => "Where footage comes from · starting",
    lsGet: (_k, d) => d, matchMedia: () => ({ matches: false }),
    FOOT_TABS: { health: "health", library: "lib", map: "map", sources: "add" },
    footTabNow: () => "add", footNone: () => false, footAttention: () => false, fmap: { v: null }, fmSum: () => "",
    loadSources: () => {}, loadCollect: () => {}, ago: () => "", tdLibNew: () => "", hapTab: () => "", seenTab: () => "", runwayOf: () => null, moreReels: () => 0,
  };
  const src = `${take("footKnown")}\n${take("srcKnown")}\n${take("footHard")}\n${take("srcHard")}\n${take("loadFailHtml")}\n${take("addCard")}\n${take("addDropHtml")}\n${take("addUsed")}\n${take("addMapOpen")}\n${take("addHub")}\n${take("footStrip")}\n${take("footGrid")}\nreturn { addHub, footStrip, footGrid };`;
  const m = use(src, env);
  const body = m.addHub();
  assert.match(body, /Couldn't load footage/);
  assert.match(body, /The studio answered with a problem: Python is not set up yet/);
  assert.match(body, /npm run setup/);
  assert.match(body, /Try again/);
  assert.doesNotMatch(body, /ah-drop|data-pickfolder|Drag photos and videos here/);
  assert.doesNotMatch(body, /Where footage comes from/);
  assert.doesNotMatch(body, /starting/);
  assert.doesNotMatch(body, /w9bar|class="skel"/);
  const sub = m.footStrip().match(/data-fdrawer="add"[\s\S]*?<span>([\s\S]*?)<\/span>/);
  assert.equal(sub[1], "Couldn't load");
  assert.doesNotMatch(sub[1], /Python|studio answered/);
  const grid = m.footGrid();
  assert.match(grid, /Couldn't load footage/);
  assert.match(grid, /The studio answered with a problem: Python is not set up yet/);
  assert.doesNotMatch(grid, /No footage yet|class="skel"|class="fgroups"/);
  assert.match(take("renderFootage"), /srcHard\(\) \? "" : \(foot\.job/);
});

test("Posting with posts failed shows Couldn't load posts and no progress bar or skeleton", async () => {
  const home = { innerHTML: "" };
  const env = {
    api: () => Promise.reject(new Error(PY)), tr, esc, setTimeout: () => 0, toast: () => {}, ico: () => "",
    paintSync: () => {}, drawer: null, paintDrawer: () => {}, postNews: () => {}, loadStale: () => {}, loadAuto: () => {},
    page: "posting", atHome: () => true, renderHome: () => {}, $: (s) => (s === "#home" ? home : null), crumbs: () => "",
  };
  const src = `let yt = {}, postsLog = [], connections = {}, postsHash = "", lastSync = 0, ytVideos = [];
    let postsLoaded = false, postsFailed = false, postsLogIn = false, postsError = "";
    let overviewLoaded = false, overviewFailed = false, overviewError = "";
    ${take("loadFailHtml")}\n${take("loadingHtml")}\n${take("loadPosting")}\n${take("renderPosting")}
    return { loadPosting, renderPosting };`;
  const p = use(src, env);
  await p.loadPosting();
  p.renderPosting();
  const box = home.innerHTML;
  assert.match(box, /Couldn't load posts/);
  assert.match(box, /The studio answered with a problem: Python is not set up yet/);
  assert.match(box, /Try again/);
  assert.doesNotMatch(box, /w9bar/);
  assert.doesNotMatch(box, /class="skel"/);
  assert.doesNotMatch(box, /Please wait/);
});

test("the footage page header does not repeat a failed read", () => {
  const page = take("renderFootage");
  const head = page.slice(page.lastIndexOf("pagehead"), page.lastIndexOf("footStrip"));
  assert.match(head, /!footKnown\(\)[^?]*\? "" : tr\("f\.count"/, "no number while it is not known");
  assert.doesNotMatch(head, /footCount|load\.servererr|load\.couldnt|Couldn't load/);
});
