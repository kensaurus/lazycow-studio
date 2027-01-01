/**
 * FILE: test/mcp-every-tool.test.mjs
 * PURPOSE: Every MCP tool works end to end, and every studio route the MCP server calls is a real, documented route.
 * OVERVIEW: (1) A static contract: each "/api/..." path in server/mcp.mjs is a path in docs/openapi.yaml (which
 *           test/openapi-routes.test.mjs ties to server/review.mjs). (2) A fake studio answers every route the tools use;
 *           each tool is called once with valid arguments, through the packaged copy too (npx lazycow mcp),
 *           and must answer without an error, with text, and through the routes it is documented to use.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { guideOf } from "../server/guide.mjs";

const STATUS = Symbol("the answer's HTTP status, when it is not 200");
const SERVER = fileURLToPath(new URL("../server/mcp.mjs", import.meta.url));
const BIN = fileURLToPath(new URL("../packages/lazycow/bin/lazycow.mjs", import.meta.url));
const code = readFileSync(SERVER, "utf8");
const spec = readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8");
const specPaths = new Set([...spec.matchAll(/^ {2}(\/[^\s:]*):\s*$/gm)].map((m) => m[1]));

test("every studio route the MCP server calls is in docs/openapi.yaml", () => {
  const used = new Set();
  for (const m of code.matchAll(/studio\("(GET|POST)",\s*[`"](\/api\/[^`"?$]*)/g)) used.add(`${m[1]} ${m[2]}`);
  // The research tools share one helper: POST /api/research/<action>.
  for (const m of code.matchAll(/research\("([a-z-]+)"/g)) used.add(`POST /api/research/${m[1]}`);
  assert.ok(used.size >= 25, `found ${used.size} routes`);
  const missing = [...used].map((r) => r.split(" ")[1]).filter((p) => !specPaths.has(p.replace(/\/$/, "")));
  assert.deepEqual(missing, [], "MCP calls a route the API documents nowhere");
});

test("no tool switches a reel to a new version: that approves it, which stays a person's press", () => {
  assert.doesNotMatch(code, /studio\("POST",\s*"\/api\/versions\/use"/);
  assert.doesNotMatch(code, /studio\("POST",\s*"\/api\/(?:reels\/)?approve"/);
});

/** The JSON Schema subset the outputSchemas use (type incl. a list of types, properties, required, items). [] = conforms. */
function conforms(schema, v, at = "$") {
  const types = [].concat(schema.type || []);
  const kind = v === null ? "null" : Array.isArray(v) ? "array" : Number.isInteger(v) ? "integer" : typeof v;
  if (types.length && !types.includes(kind) && !(kind === "integer" && types.includes("number"))) return [`${at}: ${kind}, not ${types.join("|")}`];
  const out = [];
  if (kind === "object") {
    for (const k of schema.required || []) if (v[k] === undefined) out.push(`${at}.${k}: missing`);
    for (const [k, s] of Object.entries(schema.properties || {})) if (v[k] !== undefined) out.push(...conforms(s, v[k], `${at}.${k}`));
  }
  if (kind === "array" && schema.items) v.forEach((x, i) => out.push(...conforms(schema.items, x, `${at}[${i}]`)));
  return out;
}

/* ---------- a fake studio that answers every route the tools use ---------- */
function fakeStudio() {
  const calls = [];
  const reel = { slug: "fire-1107", title: "Fire", theme: "fire", status: "approved", house: false, rendered: true, seconds: 14, clips: 7, job: { status: "none" } };
  let running = "main";
  const job = (slug, status = "running") => ({ slug, kind: "build", status, pct: 10, label: "working", position: 0 });
  const routes = {
    "GET /api/health": () => ({ version: "9.9.9", build: "abc", stale: false, queue: { running: null, queued: 0 }, verdict: "ok", checks: [] }),
    "GET /api/about": () => ({ name: "Lazycow Studio", version: "9.9.9" }),
    "GET /api/config": () => ({ workspace: "Test", audienceTz: "Asia/Tokyo" }),
    "POST /api/game": () => ({ on: true, known: true, week: { start: "2026-06-29", end: "2026-07-05", left: 3 }, goals: [{ id: "film", page: "footage", n: 1, of: 3, done: false, en: { title: "Film 3 clips" }, ja: { title: "3本撮る" } }], plan: { day: "2026-07-04", time: "10:00", what: "Bread", state: "ahead" }, busy: 4, totals: { clips: 9 } }),
    "GET /api/guide": () => guideOf({ guide: JSON.parse(readFileSync(new URL("../shared/guide.json", import.meta.url), "utf8")), contents: null }),
    "GET /api/overview": () => ({ reels: [reel], library: {}, filmNext: [] }),
    "GET /api/reels/diverse": () => ({ picked: [{ slug: "fire-1107", fresh: 80, sameness: 0, mmr: 0.56 }], from: 1, k: 3 }),
    "GET /api/storyboard": (q) => ({ slug: q.get("slug"), locked: false, reviewed: true, shots: [{ shot: 1, id: 5, path: "C:/f/a.mp4", file: "a.mp4", at: 0, sec: 2, shows: "a lake", lines: [{ kind: "hook", ja: "朝", en: "Morning", sec: 1.8 }], wrong: "a car" }] }),
    "GET /api/storyboard/others": (q) => ({ slug: q.get("slug"), shot: Number(q.get("shot")), for: q.get("words") || "Morning", now: 0.2, others: [{ id: 12, path: "C:/f/b.mp4", file: "b.mp4", kind: "video", seconds: 9, shows: "a sunrise", match: 0.31, usedIn: 1 }] }),
    "POST /api/storyboard/swap": (q, b) => ({ slug: b.slug, shot: b.shot, from: "a.mp4", to: "b.mp4", job: b.render === false ? null : job(b.slug, "queued") }),
    "POST /api/storyboard/say": (q, b) => ({ slug: b.slug, shot: b.shot, from: "朝", to: b.words, job: b.render === false ? null : job(b.slug, "queued") }),
    "POST /api/reel/season": (q, b) => ({ slug: b.slug, season: b.season }),
    "POST /api/storyboard/slower": (q, b) => ({ slug: b.slug, from: 9, to: 15.5, stillFast: ["長い言葉"], job: b.render === false ? null : job(b.slug, "queued") }),
    "POST /api/render": (q, b) => job(b.slug, "queued"),
    "GET /api/vlogs": () => ({ plan: { name: "Trip", parts: 1 }, parts: [{ n: 1, title: "The coast", days: ["2026-11-01"], estSec: 600, chapters: [{}], built: null, job: null }], planning: null, planError: null }),
    "GET /api/vlogs/suggest": () => ({ videos: 12, photos: 30, videoMin: 40, have: [{}], best: "series", options: [{ id: "series", groups: [[], []], minutes: 20, usd: 0.82 }] }),
    "POST /api/vlogs/plan": () => ({ ...job("vlog-plan"), kind: "vlog" }),
    "POST /api/vlogs/build": (q, b) => ({ ...job(`vlog-${b.n}`), kind: "vlog" }),
    "GET /api/drafts": () => [{ slug: "story-fire-1107", status: "approved", faces: 0, consent: 0, notes: "" }],
    "GET /api/job": (q) => (q.get("slug") === "fire-1107" ? job("fire-1107") : { status: "none" }),
    "GET /api/reel": () => ({ slug: "fire-1107", shots: [{ path: "a.mp4" }], words: ["Hello"] }),
    "GET /api/themes": () => ({ fire: { title: "Fire", slots: 6 }, view: { title: "View", slots: 5 } }),
    "POST /api/kinds": (q, b) => ({ kinds: [{ id: "vlog", name: { en: "Vlog", ja: "Vlog" }, about: { en: "Your day.", ja: "一日。" } }], chosen: b.kinds, most: 3 }),
    "POST /api/autopilot": () => ({ made: [{ slug: "fire-1113", theme: "fire" }] }),
    "POST /api/assemble": () => ({ project: { shots: [1, 2, 3] }, job: job("fire-1114", "queued") }),
    "POST /api/remix": (q, b) => job(b.slug, "queued"),
    "POST /api/job/cancel": (q, b) => job(b.slug, "cancelled"),
    "GET /api/posts": () => [{ id: 1, slug: "fire-1107", network: "bluesky", status: "posted", at: "2026-11-10T19:00", url: "https://bsky.app/x" }],
    "POST /api/posts/plan": () => ({ id: 42 }),
    "POST /api/stills/export": () => ({ set: "0101-090000-01-pano-views", size: "xiaohongshu", files: ["xiaohongshu-01.jpg"], zip: "xiaohongshu.zip", folder: "C:/data/stills/x", missing: 0, small: 0 }),
    "POST /api/backup": () => ({ file: "C:/data/backups/lazycow-backup-main-20261220-030000.zip", name: "lazycow-backup-main-20261220-030000.zip", bytes: 33000000, files: 460, posts: 846, removed: 0 }),
    "GET /api/anywhere": () => ({ on: true, url: "https://k.tail1.ts.net", tailscale: { state: "ready" }, devices: [{ id: "a", name: "Phone", seen: 1 }] }),
    "GET /api/anywhere/connections": () => ({ services: [{ name: "YouTube", state: "safe" }] }),
    "POST /api/alerts": (q, b) => ({ on: b.on === true, kind: "ntfy", lang: "en", filmDay: 5, events: { "post.failed": true }, address: { set: true, host: "ntfy.sh" }, key: { set: false }, last: null }),
    "POST /api/posts/move": () => [{ id: 7, slug: "fire-1107", network: "youtube", status: "scheduled", at: "2026-11-21T19:00+09:00" }],
    "POST /api/posts/stop": (q, b) => (b.done ? { stopped: b.done.map((id) => ({ id, status: "dropped" })) }
      : b.dryRun === false ? { job: { slug: "posts-stop", status: "running" } }
      : { from: b.from, rows: [{ id: 7, network: "bluesky", how: "drop" }, { id: 8, network: "youtube", how: "youtube" }] }),
    "GET /api/connections": () => ({ bluesky: { name: "Bluesky", connected: true, account: "@test", canSchedule: false, error: null } }),
    "GET /api/plugins": () => ({ folder: "C:/x/plugins", plugins: [{ id: "town-tube", name: "Town Tube", version: "1.0.0", about: "", on: true, changed: false, problem: "", hash: "a".repeat(64), files: [{ name: "plugin.json", bytes: 90 }], channel: { id: "town-tube" } }] }),
    "GET /api/connections/check": () => ({ at: "2026-11-18T20:00:00+09:00", counts: { ok: 1, warn: 0, bad: 1 }, networks: [
      { network: "youtube", name: "YouTube", via: "studio", account: "Test", state: "ok", checks: [{ id: "signin-main", ok: true, say: "Test: signed in.", fix: "", url: "" }] },
      { network: "bluesky", name: "Bluesky", via: "studio", account: "@test", state: "bad", checks: [{ id: "lastpost", ok: false, say: "The post did not go out: Bluesky 401", fix: "Book it again.", url: "" }] }] }),
    "GET /api/channels": () => ({ channels: [{ id: "bluesky", name: "Bluesky", account: "test" }] }),
    "GET /api/youtube": () => ({ app: true, connected: true }),
    "POST /api/youtube/upload": (q, b) => ({ ...job(b.slug), kind: "youtube" }),
    "POST /api/publish": (q, b) => ({ ...job(`post-${b.slug}-${b.network}`), kind: "post" }),
    "POST /api/helper/schedule": (q, b) => ({ ...job(`helper-${b.slug}-${b.network}`, "queued"), kind: "helper" }),
    "GET /api/workspaces": () => ({ running, list: [{ id: "main", name: "Main", main: true }, { id: "trip", name: "Trip" }] }),
    "POST /api/workspaces/pack": () => ({ file: "C:/home/exports/trip-20261222-ab12.lazycow.zip", name: "trip-20261222-ab12.lazycow.zip", bytes: 2000000, apps: 1, reels: 3 }),
    "POST /api/workspaces/unpack": () => ({ made: "trip-2", name: "Trip 2", reels: 3, apps: [{ name: "demo", app: "Demo" }] }),
    "POST /api/workspaces/merge": () => ({ from: "Trip", to: "Main", apps: [], reels: 3, explainers: 0, words: 2, same: 0, backup: { name: "b.zip" } }),
    "POST /api/workspaces/move-app": () => ({ to: "Demo", id: "demo", from: "Trip", apps: [{ name: "demo", app: "Demo" }], copied: false, stayed: 0 }),
    "POST /api/workspaces/switch": (q, b) => { running = b.id; return { ok: true }; },
    "GET /api/log": () => ({ jobs: [{ slug: "fire-1107", status: "ok" }, { slug: "x", status: "error" }], spend: { total: 1.2, today: 0, rows: [] }, reels: [reel], youtube: { used: 1600 } }),
    "POST /api/research/ideas": () => ({ summary: "Ideas.", angles: [], sources: ["https://a.example/"] }),
    "POST /api/research/site-check": () => ({ summary: "Checked.", facts: [], mismatches: [], sources: ["https://a.example/"] }),
    "POST /api/research/page": () => ({ summary: "A page.", title: "T", sellingPoints: [], sources: ["https://a.example/"] }),
    "POST /api/research/events": () => ({ summary: "1 event.", events: [{ title: "E", url: "https://e.example/", dates: ["2026-12-01"] }], undated: [], sources: ["https://e.example/"] }),
    "POST /api/research/links": () => ({ summary: "All links load.", broken: [], unsure: [], checked: 2, sources: [] }),
    "POST /api/ai/estimate": (q, b) => ({ summary: "Fits.", tools: b.tools.map((t) => ({ tool: t, usd: 0.1 })), total: 0.1, fits: true, refusal: null, caps: {}, spent: {} }),
    "POST /api/ai/run": (q, b) => ({ job: { slug: `ai-${b.options?.into || b.slug}`, kind: "ai", status: "running", pct: 0, label: "pricing" }, estimate: {} }),
    "GET /api/ai/review": () => ({ slug: "fire-1107", review: { hook: { score: 7 }, summary: "Good.", fixes: [] } }),
    "POST /api/ai/review": () => ({ slug: "fire-1107", hook: { score: 7 }, summary: "Good.", fixes: [], usd: 0.01 }),
    "GET /api/perf/summary": () => ({ ready: false, measured: 3, needed: 15, sentences: ["Early hints only."] }),
    "GET /api/perf/predictions": () => ({ rows: [], measured: 12, inside: 11, coverage: 0.92, width: 28.5, summary: "11 of 12 landed inside, but the ranges are wide.",
      skill: { n: 12, rho: 0.05, low: -0.45, high: 0.53, verdict: "none", byNetwork: { youtube: { n: 12, rho: 0.05, verdict: "none" } } }, rankBy: "score" }),
    "GET /api/perf/insights": () => ({ at: "2026-12-14T12:00:00+09:00", related: { done: 1, of: 3, items: [] },
      outside: { n: 9, median: 980, studio: 150, studioN: 12, ratio: 6.5, p: 0.001, sure: true },
      trend: { network: "youtube", n: 14, rho: -0.6, low: -0.83, high: -0.22, verdict: "down", first: 1.4, last: 0.6 } }),
    "GET /api/perf": (q) => ({ slug: q.get("slug"), features: {}, posts: [{ post_id: 1, network: "youtube", live: true, latest: { views: 10 }, vsMedian: { ratio: 2, sentence: "2.0x the median views on YouTube (3 measured posts there)" } }],
      choices: [{ feature: "look", level: "film", label: "film look", reels: 6, ratio: 1.2 }, { feature: "mood", level: "calm", label: "calm mood", reels: 0, ratio: null }] }),
    "GET /api/perf/table": () => ({ days: 30, networks: ["youtube"], rows: [{ slug: "fire-1107", network: "youtube", at: "2026-11-10T19:00+09:00", views: 10, likes: 1, comments: 0, measured: true, best: true }] }),
    "GET /api/perf/channel": () => ({ channels: [{ channel: "Test", subscribers: 1, views: 10, byKind: { short: { videos: 1, views: 10, median: 10 } }, items: [] }] }),
    "GET /api/youtube/meta": () => ({ title: "Fog at dawn", description: "Fog.", tags: ["fog", "dawn"], lang: "en", localizations: { ja: { title: "朝霧", description: "霧" } }, video: null }),
    "GET /api/footage/moments": () => ({ videos: 3, indexed: 2, moments: 17, model: "PE-Core-B-16/meta" }),
    "POST /api/footage/moments": () => ({ id: "moments", status: "running" }),
    "GET /api/happenings": () => ({ days: 1, happenings: [{ where: "2026-10-31", files: 9, new: 8, videos: 1, shows: ["pizza"], items: [{ id: 30, kind: "video", at: null, shows: ["pizza"], new: true, seconds: 20, unseen: 12 }] }] }),
    "POST /api/happenings": () => ({ project: { slug: "day-1031", look: "whip", shots: [{ sec: 2 }, { sec: 2 }, { sec: 2 }, { sec: 2 }] }, job: { slug: "day-1031", status: "queued" } }),
    "GET /api/sources/keep": () => ({ at: null, places: [{ id: "sky", label: "Sky", kept: 14, error: null }] }),
    "POST /api/sources/keep": () => ({ id: "sky", label: "Sky" }),
    "GET /api/daily": () => ({ cameras: [{ id: "garden", label: "Garden", from: "/films", on: true, hour: 20, waiting: [], runs: [{ day: "2026-12-27", state: "nothing", code: "still", why: "nothing moved" }] }], limits: { still: 1 } }),
    "POST /api/daily": () => ({ camera: { id: "garden", label: "Garden", on: true, hour: 20 }, limits: {} }),
    "GET /api/words/replay": () => ({ at: "2026-12-24T17:00:00+09:00", code: "0.51.5", accepted: { at: "2026-12-20T10:00:00+09:00", code: "0.51.4" }, saved: false, cases: 3, bad: 1, good: 2, judged: 0, added: 0,
      back: [], refused: [{ id: "fog-1:1:0a1b2c", ja: "朝ごはん。", en: "Breakfast.", by: "ai-review", why: "", reel: "approved", shots: [{ clip: "a.mp4", tags: ["kitchen"], tod: "day", season: null }] }],
      better: [], open: { bad: [{ id: "fog-1:0:0a1b2c", ja: "星。", en: "", by: "ai-review", why: "a field at noon", reel: "rejected", shots: [] }], good: [] }, unplaced: [] }),
    "GET /api/seen": () => ({ window: 60, max: 0.55, networks: { youtube: { past: { n: 3, footage: 0.8, lines: 0.5 }, ahead: { n: 1, footage: 1, lines: 0 }, videos: [{ slug: "r1", at: "2026-12-26T10:00:00+09:00", ahead: true, footage: 1, lines: 0, share: 0.7, over: true }] } }, scenes: 9, shown: 4, freshCount: 5, most: [{ tags: ["bread"], times: 6 }], fresh: [], facts: [] }),
    "GET /api/footage/map": () => ({ count: 3, over: 3, points: [], groups: [{ id: 0, label: "fog", count: 3 }], seasons: { autumn: 3 }, filmNext: [{ kind: "season", says: "Spring: 0 of 3 clips." }], sentence: "3 clips in 1 group." }),
    "GET /api/eyes": () => ({ on: false, perRun: 40, model: "gemma", looked: 0, noAnswer: 0, left: 3 }),
    "POST /api/eyes/settings": () => ({ on: true, perRun: 40, model: "gemma", looked: 0, noAnswer: 0, left: 3 }),
    "POST /api/eyes/run": () => ({ key: "eyes", kind: "look", state: "running" }),
    "GET /api/render-engine": () => ({ engine: "remotion", template: "", engines: ["remotion", "hyperframes", "both"], hyperframes: { installed: "", template: "starter", starter: true, problem: "" } }),
    "GET /api/voice": () => ({ installed: false, name: "Supertonic 3", megabytes: 401, license: "OpenRAIL-M", page: "", label: "", folder: "" }),
    "POST /api/voice/install": () => ({ slug: "voice-install", kind: "install", status: "running" }),
    "POST /api/gbp/applied": (q, b) => ({ applied: b.remove ? null : { on: "2026-12-02", case: b.case || "" } }),
    "POST /api/render-engine": (q, b) => ({ engine: b.engine, template: "", engines: ["remotion", "hyperframes", "both"], hyperframes: { installed: "0.10.7", template: "starter", starter: true, problem: "" } }),
    "GET /api/site/videos": () => ({ videos: [{ slug: "fire-1", url: "https://youtube.com/shorts/abcdefghijk", title: "Fire", jsonld: { "@type": "VideoObject" }, snippet: "<iframe></iframe>" }] }),
    "GET /api/site/speed": () => ({ pages: [{ url: "https://a.example/", scores: { performance: 42, seo: 91 }, numbers: { lcp: "4 s" }, fixes: [{ title: "Smaller images", ms: 900 }] }], sentence: "Lowest: performance 42/100." }),
    "GET /api/site/llms": () => ({ text: "# Fog Inn\n", facts: 0, videos: 0, missing: ["facts"] }),
    "GET /api/site/searches": () => ({ site: "sc-domain:a.example", kind: "video", days: 28, rows: [{ query: "fog", clicks: 1, impressions: 9, ctr: 0.11, position: 3.2 }], sentence: "1 search." }),
    "GET /api/gbp/performance": () => ({ days: [], totals: { seen: 9, website: 1, calls: 0, directions: 2 }, updates: [{ day: "2026-11-01", before: { seen: 3 }, after: { seen: 6 } }], updateDays: ["2026-11-01"], sentence: "1 update." }),
    "GET /api/shortlinks/visits": () => ({ links: [{ reel: "fire-1", network: "x", short: "https://s.example/a", clicks: 4, day1: 1, week1: 3 }], byReel: [{ reel: "fire-1", clicks: 4 }], sentence: "4 clicks." }),
    "GET /api/versions/todo": () => ({ ready: [{ slug: "fire-1107", n: 2, live: 1, why: "captions matched to their pictures", changes: [], verdict: "better",
      before: { hook: 5, mismatches: [{ at: 3 }] }, after: { hook: 6, mismatches: [] }, qa: { ok: true }, first: "2026-12-14T12:00+09:00" }],
      open: [{ slug: "lake-2", mismatches: 1, hook: 6 }], kept: [{ slug: "ex-1", n: null, status: "explainer", after: null }], booked: 3,
      making: { slug: "versions", kind: "versions", status: "none" }, switching: {} }),
    "GET /api/versions": (q) => ({ slug: q.get("slug"), versions: [{ n: 2, status: "candidate", verdict: "better", why: "captions matched to their pictures", review: { hook: 6, mismatches: [] } }, { n: 1, status: "live", why: "the reel as approved" }] }),
    "POST /api/versions/recut": () => ({ slug: "versions", kind: "versions", status: "running", pct: 2, label: "starting", eta: 800 }),
    "POST /api/versions/discard": (q, b) => ({ slug: `ver-${b.slug}`, kind: "versions", status: "running", pct: 2, label: "starting" }),
    "GET /api/mentions": () => ({ terms: ["Fog Inn"], days: 14, items: [{ network: "bluesky", who: "a", text: "went to Fog Inn", url: "https://bsky.app/x", kind: "visit", todo: "nothing" }], count: { visit: 1 }, sorted: true, failed: [], sentence: "1 mention." }),
    "GET /api/visits/reels": () => ({ source: "plausible", days: 30, total: 10, reels: [{ slug: "fire-1", visits: 10, keyEvents: 0, networks: { youtube: 9, bluesky: 1 } }], none: ["lake-2"], other: [], byNetwork: true, sentence: "10 visits in 30 days came from 1 reel." }),
    "GET /api/perf/times": () => ({ network: "youtube", zone: "Asia/Tokyo", measured: 20, need: 8, days: [], hours: [{ level: "18-20", sentence: "posting at 18-20: about 1.4x" }], best: { hour: "18-20" }, sentence: "posting at 18-20: about 1.4x." }),
    "GET /api/plan-check": () => ({ slug: "r1", level: "warn", verdict: "look", parts: [{ id: "reading", verdict: "look", says: "1 line too fast to read.", items: [{ says: "10 characters in 2.0 s" }] }] }),
    "GET /api/opening": () => ({ slug: "r1", verdict: "look", parts: [{ id: "words", verdict: "ok", value: 0, says: "The words are there on the first frame." }, { id: "moves", verdict: "look", value: 0.4, limit: 2, says: "The first second stands almost still." }] }),
    "GET /api/pulls": () => ({ recipes: [{ id: "question", group: "ask", about: { en: "Ask it, answer it." }, fields: ["question", "answer", "why", "place", "press"] }, { id: "word", group: "language", about: { en: "Hear it, say it." }, fields: { word: { type: "word" }, press: { optional: true } }, scenes: [{}] }], tongues: [{ id: "th", name: { en: "Thai" }, tones: { mid: [3, 3] } }], marks: {}, questions: [{ q: "Is cold coffee bad?", from: "you" }] }),
    "GET /api/tricks": () => ({ turn: 0, sets: { capsule: { name: { en: "Toy capsules" }, what: { en: "One by one." } } }, ideas: [{ trick: "capsule", seen: 0, parts: [{ id: 4, words: "Snow", kind: "photo" }], rough: { parts: [] }, script: { slug: "capsule-1231", trick: "capsule", scenes: [] } }] }),
    "POST /api/pulls/script": (q, b) => ({ script: { slug: "cold-coffee", title: b.fields.question || b.fields.word?.t, learn: b.learn, scenes: [] }, ok: true, errors: [], warnings: [], seconds: 20, pull: { parts: [], good: 0, of: 0 } }),
    "POST /api/explainers/check": (q, b) => ({ ok: true, errors: [], warnings: [], seconds: 20, slug: b.script.slug, scenes: 5, pull: { parts: [{ id: "hook", verdict: "look", says: "Ask something.", scene: 0 }], good: 7, of: 8 } }),
    "POST /api/job/first": (q, b) => ({ ...job(b.slug, "queued"), position: 1, queue: b.on === false ? ["lake-2", b.slug] : [b.slug, "lake-2"] }),
    "POST /api/undecide": () => ({ ok: true, slug: "fire-1107", was: "approved", waiting: [] }),
    "GET /api/posts/unused": () => ({ approved: 3, booked: 1, free: 2, counts: { ready: 1, out_of_season: 1 }, videos: [{ slug: "fire-1107", title: "Fire", code: "ready", why: "It fits.", do: "Book it.", from: "2099-11-21", networks: {} }, { slug: "snow-1", title: "Snow", code: "out_of_season", why: "It is about winter.", do: "", from: null, networks: {} }] }),
    "GET /api/posts/unapproved": () => ({ list: [{ slug: "fire-1107", title: "Fire", days: 1, late: false, next: "watch", needs: ["consent"], posts: [{ id: 3, network: "youtube", at: "2099-11-21T19:00+09:00", what: "waits" }] }] }),
    "GET /api/explainers": () => ({ scripts: [{ slug: "kumo-saved", title: "Kept", seconds: 20, made: false, status: null }], sheets: [] }),
    "GET /api/autopost": () => ({ settings: { plan: { on: false } }, today: "2099-11-20", ready: { bluesky: true, youtube: false } }),
    "POST /api/autopost/run": (q, b) => (b.what === "preview" ? { dryRun: true, timeZone: "Asia/Tokyo", approved: 1, waiting: [], skipped: [], plan: [{ slug: "fire-1107", network: "bluesky", at: "2099-11-21T19:00+09:00", day: "2099-11-21", headline: "A fire\nat dusk" }] } : { [STATUS]: 400, error: "only a preview here" }),
    "GET /api/explainers/script": (q) => ({ slug: q.get("slug"), script: q.get("slug") === "kumo-saved" ? { slug: "kumo-saved", title: "Kept", scenes: [] } : null }),
    "POST /api/explainers/film": (q, b) => ({ file: "0123456789abcdef.mp4", seconds: 9, width: 1080, height: 1920, audio: true, script: { slug: "kiln", film: { file: "0123456789abcdef.mp4" }, from: b.path } }),
    "POST /api/explainers/save": (q, b) => b.agent !== true ? { saved: false } : b.script.slug === "kumo-out" ? { [STATUS]: 409, error: "approved", code: "locked" } : b.script.slug === "kumo-saved" && b.replace === false ? { [STATUS]: 409, error: "taken", code: "taken" } : ({ slug: b.script.slug, ok: true, saved: true, job: b.render ? job(b.script.slug, "queued") : null }),
    "GET /api/openings": (q) => ({ slug: q.get("slug"), items: [], youtube: { status: "coming soon", read: "2026-12-28" }, job: null }),
    "POST /api/openings": (q, b) => job(`openings-${b.slug}`),
    "GET /api/asks": () => ({ questions: [{ id: "q1", ja: "今日は焼ける？", answerJa: "焼けた", seriesJa: "今日の窯", status: "approved", in: "bread-1105" }], ledger: [{ id: "q1", slug: "bread-1105", ja: "今日は焼ける？", state: "owed", early: [] }], stray: [], free: 0, owed: 1 }),
    "POST /api/asks": (q, b) => ({ id: "q2", ja: b.ja, answerJa: b.answerJa, status: "suggested" }),
    "POST /api/asks/reel": (q, b) => ({ slug: b.slug, of: b.answer, answerJa: "焼けた", job: job(b.slug) }),
    "POST /api/alternate": (q, b) => ({ slug: `${b.slug}-b`, opening: "IMG_1.MOV" }),
    "GET /api/look": () => ({ sheets: [{ mime: "image/jpeg", data: "/9j/2Q==", shows: ["30", "31"] }], left_out: {} }),
    "GET /api/setup": () => ({ today: "2026-12-29", settings: [{ id: "goals.make", type: "number", now: null, min: 1, max: 20, does: "Videos a week.", what: { en: "Videos", ja: "本数" } }], yours: [{ id: "accounts", page: "#/accounts", what: { en: "Sign in", ja: "サインイン" } }], waiting: null, last: null }),
    "POST /api/setup": (q, b) => ({ plan: { id: "a", rows: b.changes, questions: [], left: [] }, same: [] }),
    "GET /api/assistant": () => ({ state: "ready", who: "someone@example.com", plan: "pro", busy: false, now: null, runs: [{ job: "reels", state: "done", made: ["ev-one"], lines: 0 }], limits: [{ window: "seven_day", used: 12, ends: 4102444800000 }] }),
    "POST /api/assistant": () => ({ state: "ready", busy: true, now: { job: "check", n: 2, steps: [] } }),
    "GET /api/words": () => ({ approved: { hook: 4, line: 9 }, suggested: 2, reels: 30, wordSets: 28, topHook: null, depth: [{ topic: "view", hooks: 2, lines: 2, uses: 30, perLine: 7.5, thin: true }] }),
    "POST /api/words": () => ({ suggested: [{ ja: "焼きたてのパン。", en: "Fresh bread." }], dropped: [], topic: "view" }),
    "POST /api/words/check": () => ({ level: "warn", count: 1, items: [{ text: "Nestled in the hills", tells: [{ id: "en-travel-cliche", group: "sales", found: "nestled", why: "w", fix: "Name what only this place has." }] }] }),
    "GET /api/comments": () => ({ counts: { open: 1, questions: 1 }, networks: { youtube: { ok: true, count: 1 } }, items: [{ id: "youtube:1", network: "youtube", author: "A", text: "Is there Wi-Fi?", kind: "question", topics: ["work"], state: "open", draft: { text: "Fibre, 100 Mbps." } }] }),
    "POST /api/comments/check": () => ({ counts: { open: 1, questions: 1 }, networks: { youtube: { ok: true, count: 1 } }, items: [{ id: "youtube:1", network: "youtube", author: "A", text: "Is there Wi-Fi?", kind: "question", topics: ["work"], state: "open", draft: { text: "Fibre, 100 Mbps." } }] }),
    "POST /api/product/kits": (q, b) => ({ name: b.name || "demo-1-0", app: { name: "Demo" }, release: { version: "1.0" }, screens: [{ id: "home" }], recordings: [], warnings: [] }),
    "POST /api/product/version/delete": () => ({ name: "demo-1-0", versions: [] }),
    "POST /api/product/kit": () => ({ name: "demo-1-0", stories: [] }),
    "GET /api/product/kit": () => ({ name: "demo-1-0", stories: [], screens: [{ id: "home" }], recordings: [] }),
    "POST /api/product/voice": () => ({ line: "Hello", recorded: true, id: "abc" }),
    "POST /api/workspaces/backup": () => ({ name: "trip.zip" }),
    "POST /api/product/mushi/signin": () => ({ connected: [{ name: "demo-1-0", app: "Demo", project: "Demo", view: "https://mushi.example/videos", videos: [{ name: "demo-1-0", preset: "social-9x16" }] }], failed: [] }),
    "POST /api/product/mushi": () => ({ sent: { id: "v1", preset: "social-9x16", at: "2026-12-22T10:00:00" }, view: "https://mushi.example/videos", project: "Demo" }),
    "POST /api/product/render": (q, b) => ({ id: `pv-${b.name}--${b.preset}`, job: { ...job(`pv-${b.name}--${b.preset}`, "queued"), kind: "product" }, plan: { seconds: 20, scenes: 3, warnings: [] } }),
    "GET /api/themes/presets": () => ({ presets: [{ id: "sound", kind: { en: "Genre: just the sound" }, about: { en: "No music." }, theme: { hook: { en: "Just the sound." } }, make: { music: "off" } }] }),
    "POST /api/sources/add": (q, b) => ({ path: b.path, mode: b.mode }),
    "GET /api/themes/stories": () => ({ stories: [{ id: "cafe", theme: { title: { en: "Coffee", ja: "コーヒー" }, hook: { en: "Every cup by hand", ja: "一杯ずつ手で" }, lines: [{ en: "Come by", ja: "お立ち寄りください" }], shots: ["a cup"], shotsJa: ["カップ"] } }] }),
    "POST /api/themes": (q, b) => ({ key: b.key, theme: b.theme }),
    "POST /api/themes/presets/apply": (q, b) => ({ key: b.key || b.id, theme: { title: "Just the sound" }, genre: { preset: b.id, music: "off" } }),
    "GET /api/stills": () => ({ sets: [{ id: "0101-090000-01-pano-views", styleEn: "Seamless panorama", themeEn: "Views", slides: ["slide-01.jpg", "slide-02.jpg"], approved: { at: "2027-01-01" }, posts: {} },
      { id: "0101-090000-02-film-food", styleEn: "Film strip", themeEn: "Food", slides: ["slide-01.jpg"], approved: null, posts: { bluesky: { state: "booked", at: "2099-01-05T12:15+09:00" } } }] }),
    "POST /api/stills/schedule": (q, b) => ({ queued: true, id: 9, at: b.at, set: b.id, network: b.network }),
    "POST /api/stills/unschedule": (q, b) => ({ unbooked: 1, set: b.id, network: b.network }),
    "POST /api/stills/make": (q, b) => ({ slug: "stills", kind: "stills", status: "running", pct: 0, label: `${b.n} ${b.format || "carousel"}` }),
    "GET /api/perf/suggest": () => ({ ready: false, measured: 3, needed: 15, note: "Exploring.", suggestions: [{ mode: "explore", look: "punch", recipe: "r", style: "s", length: "short", hour: 19 }] }),
  };
  const server = createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => { raw += c; });
    req.on("end", () => {
      const u = new URL(req.url, "http://x");
      const body = raw ? JSON.parse(raw) : undefined;
      calls.push(`${req.method} ${u.pathname}`);
      const route = routes[`${req.method} ${u.pathname}`];
      if (req.method === "POST" && req.headers.origin !== `http://127.0.0.1:${server.address().port}`) {
        res.writeHead(403, { "content-type": "application/json" });
        return res.end('{"error":"not from the studio"}');
      }
      if (!route) { res.writeHead(404, { "content-type": "text/plain" }); return res.end("no such route"); }
      const said = route(u.searchParams, body);
      res.writeHead(said?.[STATUS] || 200, { "content-type": "application/json" });
      res.end(JSON.stringify(said));
    });
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ server, port: server.address().port, calls, routes })));
}

function client(args, port, tools = "all", job = "") {
  const child = spawn(process.execPath, args, { env: { ...process.env, STUDIO_PORT: String(port), STUDIO_API_TOKEN: "", LAZYCOW_DIR: "", LAZYCOW_MCP_TOOLS: tools, LAZYCOW_JOB: job }, stdio: ["pipe", "pipe", "pipe"] });
  const waiting = new Map();
  createInterface({ input: child.stdout }).on("line", (line) => {
    const msg = JSON.parse(line);
    waiting.get(msg.id)?.(msg);
    waiting.delete(msg.id);
  });
  child.stderr.resume();
  let id = 0;
  const call = (method, params) => new Promise((ok, fail) => {
    const n = ++id;
    const timer = setTimeout(() => fail(new Error(`no answer to ${method} ${params?.name || ""}`)), 40_000);
    waiting.set(n, (m) => { clearTimeout(timer); ok(m); });
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, ...(params ? { params } : {}) }) + "\n");
  });
  const stop = () => new Promise((ok) => { child.once("exit", ok); child.stdin.end(); });
  return { call, stop };
}

/** One valid call per tool, and a route each one must reach. */
const CASES = {
  studio_status: [{}, "GET /api/health"],
  studio_guide: [{ question: "Where do I add videos?" }, "GET /api/guide"],
  weekly_goals: [{ film_day: { day: "2026-07-04", time: "10:00", what: "Bread" } }, "POST /api/game"],
  list_reels: [{ status: "approved", limit: 5 }, "GET /api/overview"],
  pick_diverse_reels: [{ k: 3, status: "approved" }, "GET /api/reels/diverse"],
  reel_details: [{ slug: "fire-1107" }, "GET /api/reel"],
  list_themes: [{}, "GET /api/themes"],
  video_kinds: [{ kinds: ["vlog", "travel"] }, "POST /api/kinds"],
  make_reels: [{ themes: ["fire"], since: "2026-10-01", mood: "calm", arc: "build", treatments: false }, "POST /api/autopilot"],
  make_reel: [{ theme: "fire", slug: "fire-1114" }, "POST /api/assemble"],
  other_opening: [{ slug: "fire-1107" }, "POST /api/alternate"],
  three_openings: [{ slug: "fire-1107" }, "POST /api/openings"],
  reel_questions: [{}, "GET /api/asks"],
  propose_question: [{ ja: "今日は焼ける？", en: "Bread today?", answerJa: "焼けた", answerEn: "Yes", seriesJa: "今日の窯", shows: "a loaf of bread in an oven" }, "POST /api/asks"],
  question_in_reel: [{ slug: "fire-1107", answer: "bread-1105" }, "POST /api/asks/reel"],
  remix_reel: [{ slug: "fire-1107", ambience: false }, "POST /api/remix"],
  make_product_video: [{ kitUrl: "https://kits.example/demo/manifest.json", preset: "social-9x16", name: "demo-1-0" }, "POST /api/product/render"],
  app_video_extras: [{ name: "demo-1-0", delete_version: "social-9x16~20261222120000" }, "POST /api/product/version/delete"],
  app_stories: [{ name: "demo-1-0", stories: [{ id: "scan", scenes: [{ pic: "home", words: "Snap it" }] }] }, "POST /api/product/kit"],
  connect_mushi: [{ step: "connect", apps: [{ name: "demo-1-0", project: "11111111-2222-4333-8444-555555555555" }] }, "POST /api/product/mushi/signin"],
  send_video_to_mushi: [{ name: "demo-1-0", preset: "social-9x16" }, "POST /api/product/mushi"],
  job_status: [{ slug: "fire-1107" }, "GET /api/job"],
  render_next: [{ slug: "fire-1107" }, "POST /api/job/first"],
  undo_review: [{ slug: "fire-1107" }, "POST /api/undecide"],
  unused_videos: [{ limit: 5 }, "GET /api/posts/unused"],
  bookings_to_watch: [{}, "GET /api/posts/unapproved"],
  cancel_job: [{ slug: "fire-1107" }, "POST /api/job/cancel"],
  list_posts: [{ network: "bluesky" }, "GET /api/posts"],
  plan_post: [{ slug: "fire-1107", network: "bluesky", at: "2099-11-20T19:00+09:00" }, "POST /api/posts/plan"],
  stop_bookings: [{ from: "2026-11-30" }, "POST /api/posts/stop"],
  move_post: [{ id: 7, at: "2026-11-21T19:00+09:00" }, "POST /api/posts/move"],
  list_accounts: [{}, "GET /api/connections"],
  check_connections: [{}, "GET /api/connections/check"],
  list_plugins: [{}, "GET /api/plugins"],
  publish_reel: [{ slug: "fire-1107", network: "bluesky" }, "POST /api/publish"],
  schedule_reel: [{ slug: "fire-1107", network: "tiktok", at: "2026-11-20T19:00+09:00" }, "POST /api/helper/schedule"],
  list_projects: [{}, "GET /api/workspaces"],
  export_project: [{ id: "trip" }, "POST /api/workspaces/pack"],
  import_project: [{ file: "C:/a.lazycow.zip" }, "POST /api/workspaces/unpack"],
  merge_projects: [{ from: "trip", to: "main" }, "POST /api/workspaces/merge"],
  move_app: [{ from: "trip", app: "demo", name: "Demo" }, "POST /api/workspaces/move-app"],
  switch_project: [{ id: "trip" }, "POST /api/workspaces/switch"],
  read_log: [{ section: "jobs", failed_only: true }, "GET /api/log"],
  research_ideas: [{ topic: "autumn" }, "POST /api/research/ideas"],
  research_site_check: [{}, "POST /api/research/site-check"],
  research_page: [{ url: "https://a.example/" }, "POST /api/research/page"],
  research_events: [{ days: 30 }, "POST /api/research/events"],
  research_links: [{}, "POST /api/research/links"],
  ai_estimate: [{ slug: "fire-1107", tools: ["sharpen"] }, "POST /api/ai/estimate"],
  perf_reel: [{ slug: "cafe-1" }, "GET /api/perf"],
  perf_posts: [{ days: 30 }, "GET /api/perf/table"],
  youtube_channel: [{}, "GET /api/perf/channel"],
  list_comments: [{ state: "open" }, "GET /api/comments"],
  check_words: [{ texts: ["Nestled in the hills"] }, "POST /api/words/check"],
  word_bank: [{}, "GET /api/words"],
  add_lines: [{ lines: [{ kind: "line", ja: "焼きたてのパン。", en: "Fresh bread.", from: "Bread baked here every morning." }] }, "POST /api/words"],
  look_at_pictures: [{ ids: [30, 31] }, "GET /api/look"],
  setup_options: [{}, "GET /api/setup"],
  propose_setup: [{ wish: "I run a cafe", changes: [{ set: "goals.make", to: 2, why: "Two a week" }] }, "POST /api/setup"],
  assistant_status: [{}, "GET /api/assistant"],
  ask_assistant: [{ job: "check", n: 2 }, "POST /api/assistant"],
  suggest_lines: [{ n: 4, topic: "bread" }, "POST /api/words"],
  check_plan: [{ slug: "r1" }, "GET /api/plan-check"],
  video_ideas: [{ lang: "en" }, "GET /api/pulls"],
  free_days: [{ days: 3 }, "POST /api/autopost/run"],
  picture_ideas: [{ turn: 1 }, "GET /api/tricks"],
  read_script: [{ slug: "kumo-saved" }, "GET /api/explainers/script"],
  check_script: [{ script: { slug: "cold-coffee", scenes: [] } }, "POST /api/explainers/check"],
  add_film: [{ file: "C:/films/kiln.mp4", title: "The kiln", youtube: "One firing.", caption: "One firing.", parts: [{ at: 0, words: "Watch the door" }] }, "POST /api/explainers/film"],
  save_script: [{ recipe: "question", fields: { question: "Is cold coffee bad?", answer: "No", why: "Because heat hides the sugar", place: "We pick sweet beans", press: "Come and taste" }, render: true }, "POST /api/explainers/save"],
  best_times: [{ network: "youtube" }, "GET /api/perf/times"],
  visits_by_reel: [{ days: 30 }, "GET /api/visits/reels"],
  youtube_metadata: [{ slug: "fire-1107" }, "GET /api/youtube/meta"],
  footage_map: [{ over: 3 }, "GET /api/footage/map"],
  seen_again: [{}, "GET /api/seen"],
  replay_lines: [{}, "GET /api/words/replay"],
  find_happenings: [{ where: "2026-10-31" }, "GET /api/happenings"],
  make_happening: [{ title: { en: "One burned." }, clips: [{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }] }, "POST /api/happenings"],
  keep_camera_films: [{ from: "/films", label: "Sky" }, "POST /api/sources/keep"],
  daily_short: [{ from: "/films", label: "Garden", on: true }, "POST /api/daily"],
  closer_look: [{ on: true }, "POST /api/eyes/settings"],
  closer_look_run: [{}, "POST /api/eyes/run"],
  moments: [{}, "GET /api/footage/moments"],
  index_moments: [{ force: true }, "POST /api/footage/moments"],
  render_engine: [{ engine: "both" }, "POST /api/render-engine"],
  natural_voice: [{ install: "aivis" }, "POST /api/voice/install"],
  website_snippets: [{ what: "llms" }, "GET /api/site/llms"],
  website_searches: [{ kind: "video" }, "GET /api/site/searches"],
  gbp_performance: [{ days: 90 }, "GET /api/gbp/performance"],
  gbp_applied: [{ case: "2-1234567890123" }, "POST /api/gbp/applied"],
  short_link_clicks: [{}, "GET /api/shortlinks/visits"],
  mentions: [{ fresh: true }, "GET /api/mentions"],
  reel_versions: [{}, "GET /api/versions/todo"],
  reel_storyboard: [{ slug: "fire-1107", shot: 1, words: "a sunrise" }, "GET /api/storyboard/others"],
  swap_shot: [{ slug: "fire-1107", shot: 1, id: 12 }, "POST /api/storyboard/swap"],
  set_words: [{ slug: "fire-1107", shot: 1, words: "A quiet morning" }, "POST /api/storyboard/say"],
  set_season: [{ slug: "fire-1107", season: "summer" }, "POST /api/reel/season"],
  slow_lines: [{ slug: "fire-1107" }, "POST /api/storyboard/slower"],
  render_reel: [{ slug: "fire-1107" }, "POST /api/render"],
  trip_films: [{ ideas: true }, "GET /api/vlogs/suggest"],
  make_trip_films: [{ replace: true, films: 2, minutes: 8 }, "POST /api/vlogs/plan"],
  recut_reels: [{ slugs: ["fire-1107", "lake-2"] }, "POST /api/versions/recut"],
  keep_live_version: [{ slug: "fire-1107", n: 2 }, "POST /api/versions/discard"],
  ai_review: [{ slug: "fire-1107", last_only: true }, "GET /api/ai/review"],
  ai_run: [{ slug: "fire-1107", tools: ["sharpen"], into: "fire-1107-ai" }, "POST /api/ai/run"],
  perf_summary: [{ network: "tiktok" }, "GET /api/perf/summary"],
  perf_predictions: [{}, "GET /api/perf/predictions"],
  perf_insights: [{}, "GET /api/perf/insights"],
  perf_suggest: [{ n: 1, seed: 1 }, "GET /api/perf/suggest"],
  make_photo_posts: [{ storyFormat: "poll", subject: "views" }, "POST /api/stills/make"],
  export_photo_set: [{ id: "0101-090000-01-pano-views", size: "xiaohongshu" }, "POST /api/stills/export"],
  book_photo_set: [{ id: "0101-090000-01-pano-views", network: "bluesky", at: "2099-01-05T12:15+09:00" }, "POST /api/stills/schedule"],
  add_footage_folder: [{ path: "C:\\Videos\\Shop" }, "POST /api/sources/add"],
  add_theme_preset: [{ preset: "sound" }, "POST /api/themes/presets/apply"],
  back_up: [{ now: true }, "POST /api/backup"],
  alerts: [{ on: true }, "POST /api/alerts"],
  anywhere: [{ connections: true }, "GET /api/anywhere/connections"],
};

/** The short list an agent sees unless LAZYCOW_MCP_TOOLS=all. */
const SHORT = ["studio_status", "list_reels", "reel_details", "make_reels", "job_status", "list_posts", "plan_post", "publish_reel", "list_accounts",
  "perf_summary", "perf_suggest", "check_words", "list_themes", "setup_options", "propose_setup", "find_tools", "use_read_tool", "use_write_tool"];

test("save_script with a language lesson: the word's own fields and the language go through, and what is missing is named", { timeout: 60_000 }, async () => {
  const { server, port } = await fakeStudio();
  const c = client([SERVER], port, "all");
  try {
    await c.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    const save = async (a) => (await c.call("tools/call", { name: "save_script", arguments: a })).result;
    const good = await save({ recipe: "word", learn: "th", fields: { word: { t: "ขอบคุณ", read: "khàawp-khun", ja: "thank you", tones: ["low", "mid"] } } });
    assert.equal(good.isError ?? false, false, JSON.stringify(good.content)); assert.equal(good.structuredContent.script.learn, "th");
    for (const [a, says] of [[{ recipe: "word", learn: "th", fields: {} }, /word needs words/], [{ recipe: "word", fields: { word: { t: "a" } } }, /learn: the language it teaches, one of th/], [{ recipe: "nothing", fields: {} }, /no template called nothing.*question, word/]]) {
      const r = await save(a); assert.equal(r.isError, true); assert.match(r.content[0].text, says);
    }
    const ideas = (await c.call("tools/call", { name: "video_ideas", arguments: {} })).result;
    assert.match(ideas.content[0].text, /language\/word: Hear it, say it\. Fields: word \(word\), \[press\]/); assert.match(ideas.content[0].text, /th Thai \(tones: mid\)/);
  } finally { await c.stop(); server.close(); }
});

test("the assistant's picture job keeps picture films only, always for a person to approve, and never writes over another film", { timeout: 60_000 }, async () => {
  const { server, port, calls, routes } = await fakeStudio(), c = client([SERVER], port, "save_script", "pictures"), kept = [];
  const save = routes["POST /api/explainers/save"];
  routes["POST /api/explainers/save"] = (q, b) => { kept.push(b.script); return save(q, b); };
  try {
    await c.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    const ask = (args) => c.call("tools/call", { name: "save_script", arguments: args }).then((r) => r.result);
    const film = { slug: "tk-new", trick: "capsule", scenes: [] };
    assert.equal((await ask({ script: { slug: "cold-coffee", scenes: [] } })).isError, true, "not a picture film");
    assert.equal((await ask({ script: { ...film, slug: "tk-hers" }, replace: true })).isError, true, "somebody else's film");
    assert.equal(kept.length, 0);
    assert.notEqual((await ask({ script: film, ask: false })).isError, true);
    assert.equal(kept[0].ask, true, "it waits for a person, whatever was asked");
    assert.notEqual((await ask({ script: film, replace: true })).isError, true, "its own film it may mend");
  } finally { await c.stop(); server.close(); void calls; }
});

test("save_script does not write over a script that is there, unless told to", { timeout: 60_000 }, async () => {
  const { server, port, calls } = await fakeStudio();
  const c = client([SERVER], port, "all");
  const save = async (a) => (await c.call("tools/call", { name: "save_script", arguments: a })).result;
  const saved = () => calls.filter((x) => x === "POST /api/explainers/save").length;
  try {
    await c.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    const script = { slug: "kumo-saved", title: "New", scenes: [] };
    const no = await save({ script });
    assert.equal(no.structuredContent.saved, false);
    assert.match(no.content[0].text, /^Not kept\. .*kumo-saved.*replace: true/);
    const out = await save({ script, slug: "kumo-out", replace: true });
    assert.equal(out.structuredContent.saved, false); assert.match(out.content[0].text, /^Not kept\. kumo-out is approved, booked or already out/);
    assert.equal(saved(), 2, "the studio is asked in one step, and says no itself");
    assert.equal((await save({ script, replace: true })).structuredContent.saved, true);
    assert.equal((await save({ script, slug: "kumo-new" })).structuredContent.saved, true);
  } finally { await c.stop(); server.close(); }
});

test("by default an agent sees a short list, and every other tool runs through find_tools and the two runners", { timeout: 120_000 }, async () => {
  const { server, port, calls, routes } = await fakeStudio();
  const c = client([SERVER], port, ""), every = client([SERVER], port, "all"), fresh = client([SERVER], port, "");
  const hello = { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } };
  let at = c;
  try {
    await c.call("initialize", hello);
    const run = async (name, a) => (await at.call("tools/call", { name, arguments: a })).result;
    const listed = (await c.call("tools/list", {})).result.tools;
    assert.deepEqual(listed.map((t) => t.name).sort(), [...SHORT].sort());
    const by = Object.fromEntries(listed.map((t) => [t.name, t]));
    // A client may always allow the reading runner; the other one must never look harmless.
    assert.equal(by.use_read_tool.annotations.readOnlyHint, true);
    assert.equal(by.use_write_tool.annotations.readOnlyHint, false);
    assert.equal(by.use_write_tool.annotations.destructiveHint, true);

    // Every tool that is not listed is found by find_tools without a query, with the runner that takes it, and only that one.
    const all = (await run("find_tools", {})).structuredContent.tools;
    assert.deepEqual(all.map((t) => t.name).sort(), Object.keys(CASES).sort());
    for (const { name, run_with: runner } of all) {
      const [args, route] = CASES[name], before = calls.length;
      const ok = await run(runner, { name, arguments: args });
      assert.ok(!ok.isError, `${runner} ${name}: ${ok.content[0].text}`);
      assert.ok(calls.slice(before).includes(route), `${name} did not call ${route}`);
      const n = calls.length, wrong = await run(runner === "use_read_tool" ? "use_write_tool" : "use_read_tool", { name, arguments: args });
      assert.ok(wrong.isError && wrong.content[0].text.includes(runner), `${name} must be refused by the other runner`);
      assert.equal(calls.length, n, `${name}: a refused run must not reach the studio`);
    }
    const reads = all.filter((t) => t.run_with === "use_read_tool").map((t) => t.name);
    for (const paidOrPosting of ["ai_review", "ai_run", "publish_reel", "schedule_reel", "move_post", "stop_bookings", "recut_reels"]) assert.ok(!reads.includes(paidOrPosting), paidOrPosting);
    // A tool that goes out to the web may spend credits. These are free (Google's own numbers, the short links' own counts,
    // the project's own accounts); a new one is added here only after looking, else to SPENDS in server/mcp.mjs.
    await every.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    const goesOut = new Set((await every.call("tools/list", {})).result.tools.filter((t) => t.annotations.openWorldHint).map((t) => t.name));
    const web = reads.filter((n) => goesOut.has(n)).sort();
    assert.deepEqual(web, ["anywhere", "check_connections", "gbp_performance", "list_comments", "short_link_clicks", "visits_by_reel", "website_searches", "youtube_channel"]);

    // From here on over a second connection: every tool twice is close to what one may ask for in a minute (RATE, server/mcp.mjs).
    await fresh.call("initialize", hello);
    at = fresh;
    // What a person would ask for, in their words, comes first.
    for (const [query, name] of [["photo posts", "make_photo_posts"], ["switch project", "switch_project"], ["read comments", "list_comments"],
      ["how much would the AI steps cost, the price", "ai_estimate"], ["backups", "back_up"], ["research events nearby", "research_events"]]) {
      assert.equal((await run("find_tools", { query })).structuredContent.tools[0].name, name, query);
    }
    // The same in Japanese, and in words no tool's own text uses (20 Dec 2026 review: "re-edit reel" missed recut_reels,
    // and any Japanese query listed every tool).
    for (const [query, name] of [["re-edit reel", "recut_reels"], ["which caption is over which shot", "reel_storyboard"], ["replace one clip with another", "swap_shot"], ["クリップを差し替えたい", "swap_shot"], ["字幕と映像が合っているか見たい", "reel_storyboard"], ["reschedule a post", "move_post"], ["cancel all posts from Friday", "stop_bookings"],
      ["vlog from my trip", "make_trip_films"], ["carousel", "make_photo_posts"], ["trending topics", "research_ideas"], ["is my youtube login still working", "check_connections"], ["how many views did every post get", "perf_posts"],
      ["リールを再編集したい", "recut_reels"], ["予約の日時を変えたい", "move_post"], ["投稿を止めて", "stop_bookings"], ["コメントを読む", "list_comments"], ["バックアップを取って", "back_up"], ["旅行動画を作って", "make_trip_films"],
      ["AIの費用はいくら？", "ai_estimate"], ["ﾄﾚﾝﾄﾞを調べて", "research_ideas"], ["写真のカルーセル", "make_photo_posts"], ["字幕を直したい", "suggest_lines"], ["いつ投稿するのがいい？", "best_times"], ["プロジェクトを切り替える", "switch_project"], ["近くのイベント", "research_events"],
      ["faq video", "video_ideas"], ["よくある質問の動画", "video_ideas"], ["台本を書いて", "save_script"], ["is my script good", "check_script"], ["import my own edited video", "add_film"], ["a creative idea for a viral film", "picture_ideas"], ["面白い動画のアイデア", "picture_ideas"], ["編集済みの動画を取り込みたい", "add_film"],
      // 30 Dec 2026: "find free days and book" found the tool that stops bookings, "直したい 台本" nothing, "approve video" one that sends it elsewhere.
      ["find free days and book a proposal", "free_days"], ["空いている日に予約したい", "free_days"], ["直したい 台本", "read_script"], ["fix a script", "read_script"], ["approve this video", "list_reels"], ["動画を承認したい", "list_reels"], ["reply to a comment", "list_comments"], ["render this one first", "render_next"], ["この動画を先に作って", "render_next"], ["booked but not approved", "bookings_to_watch"], ["未承認の予約", "bookings_to_watch"]]) {
      assert.equal((await run("find_tools", { query })).structuredContent.tools[0].name, name, query);
    }
    // One full answer and names for the rest, so a search stays small; detail: "full" gives them all.
    const best = await run("find_tools", { query: "versions better cut" }), full = await run("find_tools", { query: "versions better cut", detail: "full" });
    const [first, ...rest] = best.structuredContent.tools;
    assert.ok(first.inputSchema && rest.length >= 2 && rest.every((t) => !t.inputSchema && t.title && t.run_with));
    assert.ok(full.structuredContent.tools.every((t) => t.inputSchema));
    assert.ok(best.content[0].text.length * 2 < full.content[0].text.length, `${best.content[0].text.length} of ${full.content[0].text.length} characters`);
    // A name finds exactly that tool; money is marked where it can be spent, and nowhere else.
    const named = await run("find_tools", { query: "ai_run" });
    assert.deepEqual(named.structuredContent.tools.map((t) => [t.name, t.costs_money]), [["ai_run", true]]);
    assert.match(named.content[0].text, /can cost money/);
    const costs = all.filter((t) => t.costs_money).map((t) => t.name).sort();
    assert.deepEqual(costs, ["ai_review", "ai_run", "make_trip_films", "mentions", "research_events", "research_ideas", "research_links", "research_page", "research_site_check", "suggest_lines"]);
    assert.ok(costs.every((n) => !reads.includes(n)), "what can cost money never runs as a read");
    // A plan that is there is never replaced without being asked.
    const keep = calls.length, refused = await run("use_write_tool", { name: "make_trip_films", arguments: { films: 3 } });
    assert.ok(refused.isError && /replace: true/.test(refused.content[0].text) && !calls.slice(keep).includes("POST /api/vlogs/plan"));
    // What stays a person's press is said, with its page; nonsense gets one short line, not every tool.
    for (const [query, page] of [["approve this video", "#/review/"], ["sign in to tiktok", "#/accounts"], ["change the spending limit", "#/keys"], ["delete a reel", "#/reels"]]) assert.ok((await run("find_tools", { query })).content[0].text.includes(page), query);
    const miss = await run("find_tools", { query: "qwxz" }); assert.deepEqual(miss.structuredContent.tools, []); assert.ok(miss.content[0].text.length < 400);
    // Free days: what is empty, what would fit, and which tool books it. It only looks.
    const free = await run("use_read_tool", { name: "free_days", arguments: { days: 3 } });
    assert.deepEqual(free.structuredContent.free, [{ network: "bluesky", days: ["2099-11-20", "2099-11-21", "2099-11-22"] }]);
    assert.deepEqual(free.structuredContent.proposals, [{ slug: "fire-1107", network: "bluesky", at: "2099-11-21T19:00+09:00", headline: "A fire at dusk", book_with: "publish_reel" }]);
    assert.match(free.content[0].text, /once the person says yes \(nothing is booked now\)/);
    // Not signed in (YouTube here), or posted by hand: still an offer, as a reminder, at that network's usual hour on the audience's clock.
    const usual = routes["GET /api/channels"]; routes["GET /api/channels"] = () => ({ channels: [{ id: "youtube-shorts", name: "YouTube Shorts", hours: { usual: "18:00" }, maxSec: 180 }] });
    const byHand = await run("use_read_tool", { name: "free_days", arguments: { days: 3 } }); routes["GET /api/channels"] = usual;
    assert.deepEqual(byHand.structuredContent.proposals.map((p) => [p.network, p.at, p.book_with]), [["youtube", "2099-11-21T18:00+09:00", "plan_post"]]); assert.match(byHand.content[0].text, /Not signed in: youtube/);
    // Booked without a yes: listed with its link, and still nobody's press but the person's.
    const open_ = await run("use_read_tool", { name: "bookings_to_watch" }); assert.match(open_.content[0].text, /tomorrow, ready to watch, do the people in it agree\?.*held until approved.*#\/review\/fire-1107/); assert.match(open_.content[0].text, /The person watches each one and presses Approve/);
    const front = await run("use_write_tool", { name: "render_next", arguments: { slug: "fire-1107" } }); assert.match(front.content[0].text, /made next\. The line: fire-1107, lake-2/); assert.ok(!calls.some((x) => /\/approve$/.test(x)), "no tool approves");
    // What Python says is put into words, with what to do next.
    const add = routes["POST /api/sources/add"], move = routes["POST /api/posts/move"];
    routes["POST /api/sources/add"] = () => ({ [STATUS]: 500, error: "ValueError: not a folder: /none", code: "error" }); routes["POST /api/posts/move"] = () => ({ [STATUS]: 400, error: "KeyError: 99", code: "bad_input" });
    for (const [name, args, says] of [["add_footage_folder", { path: "/none" }, /no folder at \/none.*full path/], ["move_post", { id: 99, at: "2099-01-05T19:00" }, /no post with id 99.*list_posts/]]) { const x = await run("use_write_tool", { name, arguments: args }); assert.ok(x.isError && says.test(x.content[0].text) && !/Error:/.test(x.content[0].text), x.content[0].text); }
    routes["POST /api/sources/add"] = add; routes["POST /api/posts/move"] = move;
    // A script is read before it is mended; a wrong name says which there are.
    assert.equal((await run("use_read_tool", { name: "read_script", arguments: { slug: "kumo-saved" } })).structuredContent.script.title, "Kept");
    assert.deepEqual((await run("use_read_tool", { name: "read_script" })).structuredContent.scripts.map((x) => x.slug), ["kumo-saved"]);
    const lost = await run("use_read_tool", { name: "read_script", arguments: { slug: "kumo-lost" } }); assert.ok(lost.isError && /There are: kumo-saved/.test(lost.content[0].text));
    // A reminder for a reel that is not there, or for a time that is over, is not written down.
    for (const [args, says] of [[{ slug: "nope", at: "2099-11-20T19:00" }, /no reel called nope/], [{ slug: "fire-1107", at: "2020-01-01T19:00" }, /has passed/]]) { const x = await run("plan_post", { network: "bluesky", ...args }); assert.ok(x.isError && says.test(x.content[0].text), x.content[0].text); }
    const found = await run("find_tools", { query: "move a booking" });
    assert.equal(found.structuredContent.tools[0].name, "move_post");
    assert.match(found.content[0].text, /"required":\["id","at"\]/, "the arguments are in the text the agent reads");
    const bad = await run("use_write_tool", { name: "move_post", arguments: { id: "seven" } });
    assert.ok(bad.isError && /Invalid arguments for move_post/.test(bad.content[0].text));
    const none = await run("use_read_tool", { name: "no_such_tool" });
    assert.ok(none.isError && /find_tools/.test(none.content[0].text));
    // A tool named in an older setup or script keeps working although it is not listed.
    assert.ok(!(await run("list_projects", {})).isError);
  } finally { await c.stop(); await every.stop(); await fresh.stop(); server.close(); }
});

for (const [label, args] of [["server/mcp.mjs", [SERVER]], ["the npm package (lazycow mcp)", [BIN, "mcp"]]]) {
  test(`every tool answers through ${label}`, { timeout: 120_000 }, async () => {
    const { server, port, calls } = await fakeStudio();
    const c = client(args, port);
    try {
      const init = await c.call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
      assert.ok(init.result?.serverInfo, "initialize");
      const listed = (await c.call("tools/list", {})).result.tools;
      const tools = listed.map((t) => t.name).sort();
      const outSchema = Object.fromEntries(listed.filter((t) => t.outputSchema).map((t) => [t.name, t.outputSchema]));
      assert.deepEqual(tools, Object.keys(CASES).sort(), "the test covers exactly the tools the server lists");
      const structured = {};
      for (const [name, [a, route]] of Object.entries(CASES)) {
        const before = calls.length;
        const r = await c.call("tools/call", { name, arguments: a });
        assert.ok(!r.error, `${name}: protocol error ${JSON.stringify(r.error)}`);
        assert.ok(!r.result.isError, `${name}: ${r.result.content?.[0]?.text}`);
        assert.ok(r.result.content?.[0]?.text?.length > 0, `${name}: no text`);
        assert.ok(calls.slice(before).includes(route), `${name} did not call ${route}: ${calls.slice(before).join(", ")}`);
        const sc = r.result.structuredContent;
        if (sc !== undefined) {
          assert.ok(sc && typeof sc === "object" && !Array.isArray(sc), `${name}: structuredContent must be an object`);
          assert.doesNotMatch(JSON.stringify(sc), /access_token|refresh_token|"app_password":"/, `${name}: no secrets`);
        }
        // MCP 2025-06-18+: a tool that declares an outputSchema MUST give structured results that conform to it.
        if (outSchema[name]) assert.deepEqual(conforms(outSchema[name], sc), [], `${name}: structuredContent does not match its outputSchema`);
        structured[name] = sc;
      }
      assert.ok(Array.isArray(structured.list_reels?.items) && structured.list_reels.items[0].slug === "fire-1107", "a list arrives as { items }");
      assert.equal(structured.plan_post?.id, 42, "an object arrives as itself");
      for (const n of SHORT.filter((x) => CASES[x])) assert.ok(outSchema[n], `${n}: an everyday tool says what it answers with`);
      // One reel's versions, through the same tool.
      const one = await c.call("tools/call", { name: "reel_versions", arguments: { slug: "fire-1107" } });
      assert.match(one.result.content[0].text, /v2 candidate \(better\)/);
      assert.deepEqual(conforms(outSchema.reel_versions, one.result.structuredContent), []);
      // Throwing away a version that is not a candidate is refused before anything is deleted.
      const n0 = calls.length;
      const live = await c.call("tools/call", { name: "keep_live_version", arguments: { slug: "fire-1107", n: 1 } });
      assert.ok(live.result.isError && /not a candidate/.test(live.result.content[0].text), "the live cut cannot be thrown away");
      assert.ok(!calls.slice(n0).includes("POST /api/versions/discard"));
      // A list of slugs is checked item by item, like one slug.
      const n1 = calls.length;
      const badList = await c.call("tools/call", { name: "recut_reels", arguments: { slugs: ["fire-1107", "-rf"] } });
      assert.ok(badList.result?.isError, "a list item that is not a slug is refused");
      assert.equal(calls.length, n1);
      assert.ok(Object.values(structured).filter(Boolean).length >= 20, "most tools give data a program can read");
      // A bad argument is refused by the server, never sent to the studio.
      const before = calls.length;
      const bad = await c.call("tools/call", { name: "reel_details", arguments: { slug: "-rf /" } });
      assert.ok(bad.error || bad.result?.isError, "a slug that is not a slug is refused");
      assert.equal(calls.length, before);
    } finally {
      await c.stop();
      server.close();
    }
  });
}

test("ideas from your own footage name their files in the answer's text, and own: true is passed on (BL-012)", async () => {
  const src = readFileSync(new URL("../server/mcp.mjs", import.meta.url), "utf8").replaceAll("\r\n", "\n");
  const at = src.indexOf("async run(a)", src.indexOf('name: "research_ideas"'));
  const code = src.slice(at, src.indexOf("\n    },", at) + 6);
  const line = src.slice(src.indexOf("function withSources"), src.indexOf("/* ---------- tools ---------- */"));
  let asked;
  const research = async (k, b) => { asked = [k, b]; return { summary: "1 idea.", sources: [], angles: [{ from: "own", title: "Never posted", why: "Good footage: a.jpg" }, { from: "ai", title: "T", why: "w" }] }; };
  const tool = new Function("research", "reply", `${line}; return { ${code} };`)(research, (text, data) => ({ text, data }));
  const out = await tool.run({ own: true });
  assert.deepEqual([asked[0], asked[1].own], ["ideas", true]);
  assert.match(out.text, /From your own footage:\n- Never posted: Good footage: a\.jpg/);
  assert.doesNotMatch(out.text, /- T: w/);
});
