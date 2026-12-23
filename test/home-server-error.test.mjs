/**
 * FILE: test/home-server-error.test.mjs
 * PURPOSE: Home must say what the studio answered, not "not answering yet", when the studio is up but a read fails
 *   (Mushi report e58a6fe2, 6 Dec 2026). A fresh clone without `npm run setup` had no Python: /api/youtube,
 *   /api/posts and /api/connections answered 500 "Python not found at …", and Home showed "The studio is not answering
 *   yet. Trying again…" forever, with the reason only in the browser's network tab. Now Home shows the studio's own
 *   words, and the missing-Python answer says how to set it up. A studio that really is away keeps the old line.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";
import { serverSource } from "./fixtures/server-source.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => {
  let at = script.indexOf(`\nasync function ${name}(`);
  if (at < 0) at = script.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return script.slice(at + 1, script.indexOf("\n}", at + 1) + 2);
};
const EN = { "load.retry": "The studio is not answering yet. Trying again…", "load.wait": "Loading {w}…", "wait.title": "Please wait…", "load.servererr": "The studio answered with a problem: {e}", "load.couldnt": "Couldn't load {w}", "load.posts": "posts", "sys.retry": "Try again" };
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n]);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

/** loadPosting + loadingHtml with the page's state, the API answering with `fail` for every read. */
function home(fail) {
  const api = () => Promise.reject(fail);
  const env = { api, tr, esc, setTimeout: () => 0, toast: () => {}, ico: () => "", paintSync: () => {}, drawer: null, paintDrawer: () => {}, postNews: () => {}, loadStale: () => {}, loadAuto: () => {}, page: "home", atHome: () => true, renderHome: () => {} };
  const names = Object.keys(env);
  const src = `let yt = {}, postsLog = [], connections = {}, postsHash = "", lastSync = 0, ytVideos = [];
    let postsLoaded = false, postsFailed = false, postsLogIn = false, postsError = "";
    let overviewFailed = false, overviewError = "", overviewLoaded = false;
    ${body("loadFailHtml")}\n${body("loadPosting")}\n${body("loadingHtml")}
    return { loadPosting, loadingHtml, state: () => ({ postsFailed, postsError }) };`;
  return new Function(...names, src)(...names.map((k) => env[k]));
}

test("Home shows the studio's own answer when a read fails while the studio is up", async () => {
  const h = home(new Error('Python is not set up yet (nothing at /x/venv/bin/python). Run "npm run setup" once, or double-click Start Lazycow.'));
  await h.loadPosting();
  assert.equal(h.state().postsFailed, true);
  const box = h.loadingHtml("Today");
  assert.match(box, /The studio answered with a problem: Python is not set up yet/);
  assert.match(box, /npm run setup/);
  assert.doesNotMatch(box, /not answering yet/);
});

test("a studio that is really away still reads as not answering", async () => {
  const h = home(Object.assign(new Error("The studio is not answering"), { offline: true }));
  await h.loadPosting();
  assert.match(h.loadingHtml("Today"), /The studio is not answering yet/);
});

test("the missing-Python answer says how to set it up, and both languages have the new line", () => {
  const src = serverSource();
  const line = src.split(/\r?\n/).find((l) => l.includes("function startHelper") || l.includes("existsSync(PY)"));
  assert.ok(line, "startHelper's Python check");
  assert.match(src, /Python is not set up yet \(nothing at \$\{PY\}\)\. Run "npm run setup" once, or double-click Start Lazycow\./);
  assert.doesNotMatch(src, /`Python not found at \$\{PY\}`/);
  const i18n = readFileSync(new URL("../server/ui/js/01-i18n.js", import.meta.url), "utf8");
  assert.equal(i18n.match(/"load\.servererr": "/g)?.length, 2, "English and Japanese");
});
