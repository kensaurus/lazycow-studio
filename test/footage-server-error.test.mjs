/**
 * FILE: test/footage-server-error.test.mjs
 * PURPOSE: Footage must say what the studio answered when /api/library fails, not draw an empty
 *   folder list (Mushi report bfe0117d, 6 Dec 2026). A fresh install has no Python, so the library
 *   read returns 500. The page kept foot.items empty and painted that as no folders. A real empty
 *   library still says there is no footage. A studio that is away stays on the waiting line.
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
  "load.servererr": "The studio answered with a problem: {e}",
  "f.empty": "No footage yet.",
  "f.emptyhint": "Add a footage folder.",
  "f.count": "{n} clips",
  "sys.retry": "Try again",
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");
const PY = "Python is not set up yet (nothing at /x/venv/bin/python). Run \"npm run setup\" once, or double-click Start Lazycow.";

function model(answer) {
  const foot = { items: [], q: "", f: "all", loading: false, tag: null, place: null, group: "event", more: new Set(), openG: new Set(), closedG: new Set() };
  const sys = { down: false };
  const timers = [];
  const env = {
    foot, sys, tr, esc, ico: () => "", kenji: () => "",
    post: () => answer(), tdFoot: { base: null }, atHome: () => false, page: "footage", renderHome: () => {},
    setTimeout: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
    clearTimeout: () => {},
  };
  const names = Object.keys(env);
  const src = `${body("footKnown")}\n${body("footCount")}\n${body("loadFootage")}\n${body("footGrid")}\nreturn { footKnown, footCount, loadFootage, footGrid };`;
  return { ...new Function(...names, src)(...names.map((k) => env[k])), foot, sys, timers };
}

test("a failed library read shows the studio's answer, not an empty folder list", async () => {
  const m = model(() => Promise.reject(new Error(PY)));
  await m.loadFootage();
  const grid = m.footGrid();
  assert.match(grid, /The studio answered with a problem: Python is not set up yet/);
  assert.match(grid, /npm run setup/);
  assert.doesNotMatch(grid, /No footage yet/);
  assert.doesNotMatch(grid, /class="fgroups"/);
  assert.match(m.footCount(), /The studio answered with a problem: Python is not set up yet/);
  assert.notEqual(m.footCount(), "…");
  assert.equal(m.footKnown(), false, "a failed read is not a count of 0 clips");
  assert.ok(m.timers.some((t) => t.ms === 4000), "the read is asked again");
});

test("a studio that is away does not read as no footage", async () => {
  const m = model(() => Promise.reject(Object.assign(new Error("The studio is not answering"), { offline: true })));
  await m.loadFootage();
  const grid = m.footGrid();
  assert.match(grid, /The studio is not answering yet/);
  assert.doesNotMatch(grid, /No footage yet/);
  assert.doesNotMatch(grid, /The studio answered with a problem/);
  assert.equal(m.footCount(), "…");
  assert.equal(m.foot.away, true);
  assert.equal(m.footKnown(), false);
  assert.equal(m.timers.length, 0, "away is asked again once the studio is back, not on a timer");
});

test("an answer of no clips still says there is no footage", async () => {
  const m = model(() => Promise.resolve({ items: [] }));
  await m.loadFootage();
  assert.match(m.footGrid(), /No footage yet/);
  assert.doesNotMatch(m.footGrid(), /The studio answered with a problem/);
  assert.equal(m.footCount(), "0 clips");
  assert.equal(m.footKnown(), true);
});

function sourceMapOf(foot) {
  const env = { foot, sys: { down: false }, tr, esc, ico: () => "", mapNodes: () => null };
  const names = Object.keys(env);
  return new Function(...names, `${body("sourceMap")}\nreturn sourceMap;`)(...names.map((k) => env[k]));
}

test("a failed sources read shows the studio's answer on the folder map", async () => {
  const foot = { src: null, away: false };
  const timers = [];
  const env = {
    foot, api: () => Promise.reject(new Error(PY)), atHome: () => false, page: "footage", renderHome: () => {},
    setTimeout: (fn, ms) => { timers.push(ms); return timers.length; }, clearTimeout: () => {},
  };
  const names = Object.keys(env);
  const loadSources = new Function(...names, `${body("loadSources")}\nreturn loadSources;`)(...names.map((k) => env[k]));
  await loadSources();
  assert.equal(foot.src.answered, PY);
  assert.ok(foot.src.error, "a failed read is not 0 places");
  assert.deepEqual(foot.src.sources, []);
  assert.ok(timers.includes(4000), "the folder list is asked again");
  const map = sourceMapOf(foot)();
  assert.match(map, /The studio answered with a problem: Python is not set up yet/);
  assert.doesNotMatch(map, /skel/);
  assert.match(body("footStrip"), /foot\.src\?\.answered && !foot\.away && !sys\.down \? esc\(tr\("load\.servererr"/);
});

test("a sources read while the studio is away stays unknown", () => {
  const map = sourceMapOf({ src: { sources: [], error: "The studio is not answering", answered: "" }, away: true })();
  assert.match(map, /skel/);
  assert.doesNotMatch(map, /The studio answered with a problem/);
});
