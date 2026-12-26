/** What the cow says: every page has its line and a next page, a network's advice has that network's page, and the advice
 *  for a project comes from its own numbers (shared/guide.json, server/guide.mjs, server/ui/js/58-guide.js). */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contentsOf } from "../server/contents.mjs";
import { guideOf } from "../server/guide.mjs";

const read = (f) => readFileSync(new URL(`../${f}`, import.meta.url), "utf8");
const G = JSON.parse(read("shared/guide.json")), NOW = Date.parse("2026-12-20T12:00:00Z"), day = (n) => new Date(NOW + n * 864e5).toISOString();
const reel = (slug, status = "approved") => ({ slug, type: "reel", rendered: true, status, updated: 1766000000 });
const of = (reels, posts = [], networks = [{ id: "youtube", name: "YouTube" }, { id: "tiktok", name: "TikTok" }]) =>
  guideOf({ guide: G, contents: contentsOf({ overview: { library: { total: 3 }, reels }, posts, vlogs: [], files: { apps: [], photos: { n: 0 }, words: { n: 0 }, comments: { n: 0, open: 0 }, versions: { n: 0 } }, now: NOW }), posts, networks, now: NOW });

test("every page of the studio has its line, a next page and two related ones", () => {
  const nav = read("server/ui/js/02-nav-tools.js"), list = nav.slice(nav.indexOf("const FEATURES = {"), nav.indexOf("\n};", nav.indexOf("const FEATURES = {")));
  const pages = [...list.matchAll(/^  ([a-z]+): \{ level[^\n]*/gm)].filter((m) => !m[0].includes("href:")).map((m) => m[1]);
  assert.ok(pages.length > 15);
  for (const p of pages) assert.ok(G.pages[p], `shared/guide.json has no line for ${p}`);
  for (const [k, p] of Object.entries(G.pages)) {
    assert.ok(p.en && p.ja, k); assert.equal(p.also.length, 2, k); assert.ok(p.en.length <= 90, `${k}: ${p.en.length} letters`);
    for (const to of [p.next, ...p.also]) { assert.ok(G.pages[to], `${k} leads to ${to}`); assert.notEqual(to, k); }
  }
});
test("a tip that names a network has that network's page and the day it was read", () => {
  const names = /YouTube|TikTok|Facebook|Instagram|Pinterest|LinkedIn|Threads|Bluesky/;
  const steps = G.steps.map((s) => s.id), HOST = /^https:\/\/(blog\.youtube|([a-z]+\.)*(google|tiktok|fb|pinterest)\.com)\//;
  for (const t of G.tips) {
    assert.ok(t.en && t.ja && steps.includes(t.step) && ["video", "reach"].includes(t.for), t.id);
    assert.ok(t.en.length <= 130, `${t.id}: ${t.en.length} letters`);
    for (const p of t.pages) assert.ok(G.pages[p], `${t.id}: ${p}`);
    if (names.test(t.en)) assert.ok(t.source, `${t.id} names a network and no source`);
    if (t.source) { assert.match(t.source.url, HOST, t.id); assert.match(t.source.read, /^\d{4}-\d\d-\d\d$/, t.id); }
  }
  for (const s of steps) assert.ok(G.tips.some((t) => t.step === s), s);
});
test("the steps know where the project stands", () => {
  const here = (g) => g.steps.filter((s) => s.here).map((s) => s.id);
  assert.deepEqual(here(of([])), ["make"]); assert.deepEqual(here(of([reel("a", "rendered")])), ["review"]);
  assert.deepEqual(here(of([reel("a")])), ["post"]);
  assert.deepEqual(here(of([reel("a")], [{ slug: "a", network: "youtube", status: "scheduled", at: day(-3) }])), ["learn"]);
  assert.equal(of([]).steps[1].done, false);
});
test("what it says now comes from the numbers, and it is quiet when nothing is asked for", () => {
  const ids = (g) => g.now.map((x) => x.id), at = (slug, network, n) => ({ slug, network, status: n < 0 ? "scheduled" : "queued", at: day(n) });
  assert.deepEqual(ids(of([reel("a", "rendered")])), ["review"], "one thing at a time");
  const quiet = of([reel("a")], [at("a", "youtube", -9)]).now.find((x) => x.id === "quiet-week");
  assert.equal(quiet?.page, "reels", "nothing is left to book: Post is not where to go");
  assert.deepEqual(ids(guideOf({ guide: G, posts: [], networks: [], now: NOW, contents: { places: { product: { n: 36 }, videos: { n: 5 } }, ready: 0, next: { do: "make" } } })), [], "app videos and long videos are not booked in Post");
  assert.deepEqual(ids(of([reel("a")])), ["ready"], "a finished video with no day, and an empty week: said once");
  assert.deepEqual(ids(of([reel("a"), reel("b")], [at("a", "youtube", 2), at("a", "tiktok", 2)])), [], "posts are booked: the other finished video does not nag");
  const one = of([reel("a")], [at("a", "youtube", 2)]).now;
  assert.deepEqual(one.map((x) => x.id), ["one-network"]); assert.match(one[0].en, /TikTok/);
  assert.deepEqual(ids(of([reel("a")], [at("a", "youtube", 2)], [{ id: "youtube", name: "YouTube" }])), [], "no other network in use: nothing to say");
  assert.deepEqual(guideOf({ guide: G, contents: null, posts: null }).now, [], "not known is not advice");
});
test("on a return visit it first says what the numbers ask for, whichever answer comes first", () => {
  const js = read("server/ui/js/58-guide.js").replace(/\r\n/g, "\n"), cut = (from) => { const i = js.indexOf(from); assert.ok(i > 0, from); return js.slice(i, js.indexOf("\n}\n", i) + 3); };
  const run = new Function("G", "fresh", "seen", "day", `let overviewLoaded = false, GM = { v: null }, page = "home", lang = "en"; const store = {}, el = { dataset: {}, hidden: true, innerHTML: "", querySelector: () => null, contains: () => false };
    const document = { getElementById: () => el, documentElement: { dataset: {} } }, atHome = () => true, gdAddr = () => "home", ctSec = () => "today", tr = (k) => k, esc = (x) => x, lsSet = () => {}, gdTalk = () => {}, gdFocus = () => "", gdFold = () => {}, pxCow = () => "", setTimeout = () => {};
    const Date = { now: () => day * 864e5 }, gdSeen = new Set(seen), gdHtml = (a) => gdLines(a)[GD.i % gdLines(a).length].kind, GD = { v: { old: true, now: [], pages: G.pages, tips: G.tips, steps: G.steps }, at: "", i: 0, off: false, open: false };
    ${/^const gdT = .*$/m.exec(js)[0]}\n${cut("function gdLines(")}\n${cut("function gdPaint(")}
    const said = []; gdPaint(); said.push(el.innerHTML); overviewLoaded = true; gdPaint(); said.push(el.innerHTML); GD.v = fresh; gdPaint(true); said.push(el.innerHTML); return said;`);
  const fresh = { ...of([reel("a", "rendered")]), pages: G.pages };
  for (const day of [0, 1, 2]) assert.deepEqual(run(G, fresh, ["home"], day), ["page", "page", "now"], `day ${day}`);
  assert.deepEqual(run(G, fresh, [], 0), ["page", "page", "page"], "the first visit says what the page is for");
});

test("this week's goal speaks where its work is done and on Today, after what waits for somebody, and never when it is off", () => {
  const js = read("server/ui/js/58-guide.js").replace(/\r\n/g, "\n"), i = js.indexOf("function gdLines("), src = js.slice(i, js.indexOf("\n}\n", i) + 3);
  const lines = (addr, say, on = true) => new Function("GD", "GM", `const ctSec = (p) => (["home", "guide", "log", "pasture"].includes(p) ? "today" : "make"), lang = "en";
    ${/^const gdT = .*$/m.exec(js)[0]}\n${src}\nreturn gdLines(${JSON.stringify(addr)}).map((x) => x.kind);`)({ v: { ...of([reel("a", "rendered")]), pages: G.pages, tips: G.tips, steps: G.steps } }, { v: { on, say: say && { page: say, en: "1 more video", ja: "あと1本" } } });
  assert.ok(lines("reels", "reels").includes("goal") && lines("home", "reels").includes("goal"));
  const k = lines("home", "reels"); assert.ok(k.indexOf("now") < k.indexOf("goal"), k.join());
  for (const bad of [lines("words", "reels"), lines("pasture", "reels"), lines("reels", "reels", false), lines("reels", null)]) assert.ok(!bad.includes("goal"));
});

test("the short films: each step and each page opens one that exists, in both languages", async () => {
  const { FILMS } = await import("../scripts/howto/steps.mjs"), ids = new Set(FILMS.map((f) => f.id)), F = G.films;
  for (const l of ["en", "ja"]) assert.match(F[l], /^https:\/\/\S+#$/, l);
  assert.deepEqual(Object.keys(F.steps), G.steps.map((s) => s.id), "one for every step");
  for (const [at, id] of [...Object.entries(F.steps), ...Object.entries(F.pages)]) assert.ok(ids.has(id), `${at}: ${id}`);
  for (const p of Object.keys(F.pages)) assert.ok(G.pages[p], p);
  // The written guide shows the same films, and every line of a film is said and written in both languages.
  for (const [l, file] of [["en", "docs/user-guide.md"], ["ja", "docs/user-guide.ja.md"]]) for (const id of ids) assert.ok(read(file).includes(`${F[l]}${id}"`), `${file}: ${id}`);
  for (const f of FILMS) for (const s of [f.title, f.next, ...f.steps]) assert.ok(s.en && s.ja, `${f.id}: ${JSON.stringify(s)}`);
});
