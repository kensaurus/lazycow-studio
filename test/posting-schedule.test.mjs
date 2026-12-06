/**
 * FILE: test/posting-schedule.test.mjs
 * PURPOSE: Posting shows booked posts once the posts log has arrived, even when YouTube, connections or overview
 *   returned 500 (Mushi report cd063bd6, 6 Dec 2026). The helper answers that log before it loads CLIP.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
function fn(name) {
  const m = new RegExp(`\\n(?:async )?function ${name}\\(`).exec(script);
  assert.ok(m, name);
  let depth = 0, started = false;
  for (let i = m.index + 1; i < script.length; i++) {
    if (script[i] === "{") { depth++; started = true; }
    else if (script[i] === "}") { depth--; if (started && depth === 0) return script.slice(m.index + 1, i + 1); }
  }
  throw new Error("unclosed " + name);
}

const PY = 'Python is not set up yet (nothing at /x/python). Run "npm run setup" once.';
const EN = {
  "load.retry": "The studio is not answering yet. Trying again…",
  "load.wait": "Loading {w}…",
  "load.servererr": "The studio answered with a problem: {e}",
  "wait.title": "Please wait…", "nav.posting": "Posting", "pe.none": "Nothing here yet", "load.stale": "stale",
  "posting.sum": "{n} coming up", "pv.week": "Week", "pv.cal": "Calendar", "pv.list": "List {n}",
  "posting.t.reels": "All reels {n}", "posting.t.sent": "Sent {n}",
};
const tr = (k, v = {}) => (EN[k] ?? k).replace(/\{(\w+)\}/g, (_, n) => v[n] ?? "");
const esc = (s) => String(s ?? "");
const box = { innerHTML: "" };
const $ = (id) => (id === "#home" ? box : { hidden: true, textContent: "", className: "", title: "", focus() {}, setSelectionRange() {} });

function page(api) {
  const src = `${fn("loadPosting")}\n${fn("loadingHtml")}\n${fn("renderPosting")}
    return { loadPosting, renderPosting, flags: () => ({ postsLoaded, postsFailed, postsLogIn, postsError, html: $("#home").innerHTML }) };`;
  const prelude = `let yt = { app: false, connected: false }, postsLog = [], connections = {}, postsHash = "", lastSync = 0, ytVideos = null, drawer = null;
    let postsLoaded = false, postsFailed = false, postsLogIn = false, postsError = "";
    let overview = { reels: [] }, overviewLoaded = false, overviewFailed = true, overviewError = ${JSON.stringify(PY)};
    let page = "posting", postTab = "schedule", postView = "days", postNet = "all", postQ = "", postPage = 0, postSeen = "all", postFocus = false, homeFilter = "all";
    let planner = null, stp = null, lang = "en";
    const SEGMENTS = ["all"], POST_PAGE = 20, SCHED_VIEWS = ["lanes", "cal", "days"];
    function renderHome() {}
    function bookedAhead() { return postsLog.filter((p) => ["planned", "scheduled", "queued"].includes(p.status) && p.network !== "all" && p.at); }
    function dayOf(iso) { return String(iso || "").slice(0, 10); }
    function postLine(p) { return \`<div class="postline">\${p.slug}</div>\`; }
    function tcListHtml(_a, _c, near) { return near.map(([, ps]) => ps.map((p) => \`<div class="postline">\${p.slug}</div>\`).join("")).join(""); }
    ${src}`;
  const names = ["api", "tr", "esc", "$", "setTimeout", "toast", "ico", "paintSync", "paintDrawer", "postNews", "loadStale", "loadAuto", "atHome", "crumbs", "kenji",
    "stateCounts", "recentPosts", "postNetBar", "vxPostBar", "vxPostKeep", "repeatMap", "autoHtml", "versionsLineHtml",
    "staleHtml", "levelsHtml", "p30Fold", "healthStrip", "p30Health", "tcViewSlug", "ftShown", "postPager"];
  const noop = () => "";
  const stubs = {
    stateCounts: () => ({ all: 0 }), recentPosts: () => [], postNetBar: () => "", vxPostBar: () => "",
    vxPostKeep: () => true, repeatMap: () => new Map(),
    autoHtml: noop, versionsLineHtml: noop, staleHtml: noop, levelsHtml: noop, p30Fold: () => "", healthStrip: noop, p30Health: noop,
    tcViewSlug: (v) => v, ftShown: () => false, postPager: () => "",
  };
  const env = { api, tr, esc, $, setTimeout: () => 0, toast() {}, ico: () => "", paintSync() {}, paintDrawer() {}, postNews() {}, loadStale() {}, loadAuto() {}, atHome: () => true, crumbs: () => "<nav>Posting</nav>", kenji: () => "", ...stubs };
  return new Function(...names, prelude)(...names.map((k) => env[k]));
}

const booked = [{ id: 7, slug: "lunch-1201", network: "instagram", status: "scheduled", at: "2026-12-20T19:00+09:00", url: "" }];

test("booked posts show on Posting when YouTube and the connections return 500", async () => {
  const api = (p) => p === "/api/posts" ? Promise.resolve(booked) : Promise.reject(new Error(PY));
  const h = page(api);
  // Point the list stub at the log loadPosting stored. The stub reads a box the test sets from the flags.
  await h.loadPosting();
  const f = h.flags();
  assert.equal(f.postsLogIn, true);
  assert.equal(f.postsLoaded, false, "YouTube failed, so the old flag stays false");
  h.renderPosting();
  const html = h.flags().html;
  assert.match(html, /lunch-1201/);
  assert.doesNotMatch(html, /Please wait/);
});

test("with no posts log yet, Posting says what the studio answered", async () => {
  const h = page(() => Promise.reject(new Error(PY)));
  await h.loadPosting();
  h.renderPosting();
  const html = h.flags().html;
  assert.match(html, /The studio answered with a problem: Python is not set up yet/);
  assert.doesNotMatch(html, /lunch-1201/);
});

function run(cmd, args, env, input) {
  return new Promise((ok, fail) => {
    const c = spawn(cmd, args, { cwd: ROOT, env });
    let out = "", err = "";
    c.stdout.on("data", (d) => { out += d; });
    c.stderr.on("data", (d) => { err += d; });
    if (input != null) { c.stdin.write(input); c.stdin.end(); }
    c.on("error", fail);
    c.on("exit", (code) => code === 0 ? ok({ out, err }) : fail(new Error(`${cmd} ${code}: ${err || out}`)));
  });
}

test("the helper returns a booked post before CLIP is loaded", async () => {
  const data = mkdtempSync(join(tmpdir(), "lc-posts-"));
  const env = { ...process.env, PYTHONPATH: join(ROOT, "py"), STUDIO_DATA: data, STUDIO_HOME: join(data, "home"), PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1", STUDIO_AESTHETIC_FETCH: "0" };
  await run("python3", ["-c", "from datetime import datetime, timedelta\nfrom studio.posting import plan\nat = (datetime.now() + timedelta(days=3)).replace(microsecond=0).isoformat(timespec='minutes')\nplan('lunch-1201', 'instagram', at)\n"], env);
  const { out, err } = await run("python3", ["-c", "from studio.service import main; main()"], env, JSON.stringify({ cmd: "posts", _rid: 1 }) + "\n");
  assert.doesNotMatch(err, /cv2|open_clip|torch/);
  const lines = out.trim().split(/\n/).map((l) => JSON.parse(l));
  assert.equal(lines[0].ready, true);
  assert.equal(lines[1].ok, true);
  assert.ok(lines[1].data.some((p) => p.slug === "lunch-1201" && p.network === "instagram"));
});
