/* The way a video goes (docs/journey.md, server/ui/js/51-journey.js): five steps with one name and one number each. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const ui = readdirSync(new URL("../server/ui/js/", import.meta.url)).filter((f) => f.endsWith(".js")).map((f) => read(`../server/ui/js/${f}`)).join("\n");
const js = read("../server/ui/js/51-journey.js"), page = read("../server/editor.html");
const fn = (name) => { const at = js.indexOf(`function ${name}(`); assert.ok(at >= 0, name); return js.slice(at, js.indexOf("\n}\n", at) + 2); };
const run = (env, src, out) => new Function(...Object.keys(env), `${src}\nreturn ${out};`)(...Object.values(env));
const label = (key) => [...ui.matchAll(new RegExp(`"${key.replaceAll(".", "\\.")}": "([^"]*)"`, "g"))].map((m) => m[1]);
const tr = (k, v) => (v ? `${k}|${Object.values(v).join("|")}` : k), esc = (s) => String(s);

test("the menu is Today and the five steps in order with their numbers; Settings is no step but the gear in the corner", () => {
  const nav = page.slice(page.indexOf('class="topnav"'), page.indexOf("</nav>", page.indexOf('class="topnav"')));
  assert.deepEqual([...nav.matchAll(/data-sec="(\w+)"/g)].map((m) => m[1]), ["today", "footage", "make", "review", "post", "learn"]);
  assert.match(page.slice(page.indexOf("</nav>", page.indexOf('class="topnav"'))), /<button id="setBtn"[^>]*data-page="setup" data-sec="settings"[^>]*>[\s\S]{0,120}id="setCount"/, "27 Dec 2026: the menu began with a page a person needs once");
  assert.deepEqual([...nav.matchAll(/<i class="jn" aria-hidden="true">(\d)<\/i>/g)].map((m) => m[1]), ["1", "2", "3", "4", "5"]);
  assert.match(ui, /const STEPS = \["footage", "make", "review", "post", "learn"\];/);
});

test("a step has one name: the AI map says the same words as the menu", () => {
  for (const [step, part] of [["footage", "footage"], ["review", "review"], ["post", "networks"], ["learn", "results"]])
    assert.deepEqual(label(`d_wf.s.${part}`), label(`nav.${step}`), step);
});

test("the numbers in the menu are the ones the steps' pages show, and nothing before the lists are in", () => {
  const env = { overviewLoaded: true, postsLogIn: true, postsLoaded: true, busyJob: (r) => r.busy, needsReview: () => [1, 2, 3], upcomingPosts: () => [1, 2],
    overview: { reels: [{ busy: true }, { busy: false }, { busy: true, house: true }] } };
  const count = (more = {}) => run({ ...env, ...more }, fn("jnCount"), "jnCount");
  assert.deepEqual(["make", "review", "post", "learn"].map(count()), [1, 3, 2, 0]);
  assert.deepEqual(["make", "review", "post"].map(count({ overviewLoaded: false })), [0, 0, 0]);
  assert.equal(count({ postsLogIn: false })("review"), 0, "a shelved video would count until the posting log is in");
});

test("Review's small filter shows only with two kinds, and falls back when the chosen kind is gone", () => {
  const env = { tr, esc, vxTypeCounts: (l) => Object.entries(l.reduce((a, x) => ({ ...a, [x]: (a[x] || 0) + 1 }), {})) };
  const got = (list, kind) => run(env, `let rvKind = "${kind}";\n${fn("rvKinds")}`, `[rvKinds(${JSON.stringify(list)}), rvKind]`);
  assert.deepEqual(got(["reel", "reel"], "reel"), ["", "all"]);
  assert.equal(got(["reel", "explainer"], "vlog")[1], "all");
  const [html, kind] = got(["reel", "reel", "explainer"], "explainer");
  assert.equal(kind, "explainer"); assert.match(html, /vx\.all 3<.*vx\.reel 2<.*aria-pressed="true" data-rvkind="explainer">vx\.explainer 1</);
});

test("Post's Filter names what is chosen, and is not there when there is nothing to choose", () => {
  const draw = (net, kind, a = "<nets>", b = "<kinds>") => run({ tr, esc, ico: () => "", NET_NAME: { x: "X" }, postNet: net, vxPostSel: kind, jnFilterOpen: false }, fn("jnFilter"), `jnFilter(${JSON.stringify(a)}, ${JSON.stringify(b)})`);
  assert.equal(draw("all", "all", "", ""), "");
  assert.doesNotMatch(draw("all", "all"), /jn-filter on/);
  assert.match(draw("x", "reel"), /class="jn-filter on".*jn_post\.filter: X · vx\.reel<.*<nets><kinds>/);
});

test("the AI pages share one bar; simple mode leaves out the map it hides", () => {
  const bar = (shown, pg, sec) => run({ tr, esc, ftShown: () => shown, page: pg, keysSec: sec }, `${js.match(/const AI_SECS = [^\n]+/)[0]}\n${fn("aiBar")}`, "aiBar()");
  assert.match(bar(true, "workflow", "keys"), /href="#\/workflow" class="on" aria-current="page"/);
  assert.match(bar(true, "keys", "caps"), /href="#\/keys\/caps" class="on"/);
  assert.doesNotMatch(bar(false, "keys", "caps"), /#\/workflow/);
});

test("every label of the journey is in English and Japanese", () => {
  const keys = (from) => { const at = js.indexOf(`Object.assign(I18N.${from}`); return [...js.slice(at, js.indexOf("});", at)).matchAll(/"([a-z]+_?[a-z]*\.[\w.]+)":/g)].map((m) => m[1]).sort(); };
  assert.ok(keys("en").length > 20); assert.deepEqual(keys("en"), keys("ja"));
});

test("Ctrl K finds a place by its new name, its old name and a plain word", async () => {
  const src = readFileSync(new URL("../server/ui/js/51-journey.js", import.meta.url), "utf8"), ks = readFileSync(new URL("../server/ui/js/11-settings-accounts.js", import.meta.url), "utf8");
  const words = new Function(`${src.match(/const JN_WORDS = \{[\s\S]*?\n\};/)[0]} return JN_WORDS;`)();
  const places = new Function("tr", `${ks.match(/const KEYS_SECS = \[[\s\S]*?\]\];/)[0]}\n${src.match(/const JN_FOOT = [\s\S]*?\]\];/)[0]}\n${src.match(/const JN_SETS = \{[\s\S]*?\};/)[0]}\n${src.match(/function jnPlaces[\s\S]*?\n\}/)[0].replace(/\r/g, "")} return jnPlaces();`)((k) => k);
  const to = (q) => [...Object.entries(words).filter(([, w]) => w.includes(q)).map(([id]) => id), ...places.filter((p) => p[5].includes(q)).map((p) => p[4])];
  for (const [q, id] of [["mcp", "connect"], ["token", "connect"], ["fresh footage", "#/footage/health"], ["seen again", "#/footage/seen"], ["activity log", "log"], ["ai blocks", "#/keys/blocks"], ["spend", "#/keys/caps"]]) assert.ok(to(q).includes(id), q);
  assert.equal(places.filter((p) => p[4].startsWith("#/keys/")).length, 12, "every settings section but Claude & API, which has its own entry");
});

test("a page opened from the menu starts at its top; Back returns to where you were", () => {
  const core = read("../server/ui/js/00-core.js"), src = core.slice(core.indexOf("const pageTop = {};"), core.indexOf("function routeTo()"));
  const home = { offsetHeight: 800, scrollTop: 0 }, win = { navigation: { addEventListener: (_, f) => (win.go = f) } };
  const nav = new Function("window", "$", `let page = "review", to = ""; function routeTo() { page = to; }\n${src}\nreturn (p, kind) => { to = p; window.go({ navigationType: kind }); route(); };`)(win, () => home);
  home.scrollTop = 500; nav("posting", "push"); assert.equal(home.scrollTop, 0);
  home.scrollTop = 120; nav("review", "traverse"); assert.equal(home.scrollTop, 500);
  nav("review", "push"); assert.equal(home.scrollTop, 500, "the same page is not moved");
});

test("What needs you: every count leaves out what is older than a week, like the badge", () => {
  const src = read("../server/ui/js/20-needs-you.js"), at = src.indexOf("  openHtml(all) {"), body = src.slice(at, src.indexOf("\n  },\n", at));
  assert.match(body, /const now = this\.live\(all\), n = \(lv\) => now\.filter/);
  assert.doesNotMatch(body, /all\.filter\(\(x\) => x\.lv === lv\)/);
});
