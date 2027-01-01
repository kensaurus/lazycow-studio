/* 15 Dec 2026 console audit: a reel's result stands beside how it was made (34-recipe.js), and a network the studio
   paused says how many of its posts are still booked, with Stop bookings for that network alone. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const fn = (name) => {
  let at = script.indexOf(`\nasync function ${name}(`);
  if (at < 0) at = script.indexOf(`\nfunction ${name}(`);
  assert.ok(at >= 0, name);
  return script.slice(at + 1, script.indexOf("\n}", at + 1) + 2);
};
const line = (name) => { const at = script.indexOf(`\nconst ${name} = `); assert.ok(at >= 0, name); return script.slice(at + 1, script.indexOf(";\n", at) + 1); };
const counts = readFileSync(new URL("../server/ui/js/00-counts.js", import.meta.url), "utf8");  // the page's own rules, not a copy
const run = (env, src, ret) => new Function(...Object.keys(env), `${src}\nreturn ${ret};`)(...Object.values(env));
const tr = (k, v) => (v ? `${k}|${JSON.stringify(v)}` : k);
const esc = (s) => String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;");

const panel = (v) => {
  const env = { reelHow: { slug: "cafe-1", v }, loadReelHow() {}, tr, why: (k, x) => `[?${tr(k, x)}]`, esc, lang: "en", NET_NAME: { youtube: "YouTube", x: "X" }, chOf: (n) => n, netLogo: (n) => `[${n}]`, ico: () => "",
    learnBar: () => 90, nameOf: (k, id) => `${k}:${id}`, rbLen: (x) => x };
  return run(env, [line("timesText"), line("timesTone"), fn("choiceName"), line("bestPost"), fn("reelHowHtml")].join("\n"), "reelHowHtml")("cafe-1");
};
const post = (network, ratio, views, age_h = 100) => ({ network, live: true, age_h, latest: { views }, vsMedian: ratio == null ? null : { ratio } });

test("a reel's panel leads with its best post against a typical one, then each choice and how other reels with it did", () => {
  const out = panel({ posts: [post("x", 0.63, 12), post("youtube", 5.838, 1297)],
    choices: [{ feature: "look", level: "film", ratio: 1.24, reels: 6 }, { feature: "recipe", level: "none", ratio: 0.9, reels: 40 }, { feature: "mood", level: "calm", ratio: null, reels: 0 }] });
  assert.match(out, /how-lead up"><b>t43_how\.best\|\{&quot;x&quot;:&quot;5\.8&quot;,&quot;net&quot;:&quot;YouTube&quot;\}/);
  assert.match(out, /1,297/);
  assert.match(out, /\[x\] 0\.6×/, "the other networks after it");
  assert.match(out, /looks:film/);
  assert.match(out, /t43_how\.other\|\{&quot;x&quot;:&quot;1\.2&quot;,&quot;n&quot;:6\}/);
  assert.match(out, /t43_how\.otherno/, "a choice no other measured reel has says so");
  assert.doesNotMatch(out, /recipes:none/, "no recipe is not a recipe");
  assert.match(out, /data-howlike="cafe-1" data-kind="make"/);
});

test("a reel not out yet has no panel, a new one says it is too early, an unseen one says nobody was shown it", () => {
  assert.equal(panel({ posts: [{ network: "youtube", live: false }], choices: [] }), "");
  assert.match(panel({ posts: [post("youtube", null, 3, 5)], choices: [] }), /t43_how\.wait/);
  assert.match(panel({ posts: [post("tiktok", null, 0, 200)], choices: [] }), /t43_how\.none/);
});

test("a paused network with posts still booked says how many, with Stop for that network alone", () => {
  const at = (h) => new Date(Date.now() + h * 3600e3).toISOString();
  const env = { tr, esc, postsLoaded: true, postsLog: [{ network: "pinterest", status: "scheduled", at: at(5) }, { network: "pinterest", status: "queued", at: at(50) },
    { network: "pinterest", status: "posted", at: at(-5) }, { network: "pinterest", status: "dropped", at: at(9) }, { network: "youtube", status: "scheduled", at: at(5) }] };
  const f = run(env, `${counts}\n${line("stillAhead")}\n${fn("stillBooked")}`, "stillBooked");
  const got = f({ id: "earn:pinterest" });
  assert.match(got.say, /"n":2/);
  assert.equal(got.fix.attrs, 'data-stopnet="pinterest"');
  assert.equal(f({ id: "earn:x" }), null, "nothing booked there: the line stays as it was");
  assert.equal(f({ id: "signin:pinterest" }), null);
});

test("Stop bookings opened for one network ticks only that one and leaves Plan posts on", async () => {
  const env = { wallOf: (t) => new Date(t).toISOString(), autoView: {}, autoLoading: false, loadAuto: async () => {}, renderHome() {}, STP_JOB: "j", stpFollow() {}, api: async () => ({}), tr,
    post: async () => ({ rows: [{ network: "pinterest" }, { network: "youtube" }, { network: "facebook" }, { network: "youtube" }] }) };
  const m = run(env, `let stp = null;\n${fn("openStop")}\n${fn("stpPreview")}`, "{ open: openStop, get: () => stp }");
  m.open("pinterest"); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([...m.get().off].sort(), ["facebook", "youtube"]);
  assert.equal(m.get().autoOff, false);
  assert.equal(m.get().armed, false, "nothing stops before the person confirms");
  m.open(); await new Promise((r) => setTimeout(r, 5));
  assert.equal(m.get().off.size, 0); assert.equal(m.get().autoOff, true);
});

test("what the automatic plan could not book is said for this project's reels only, and footage only where there is some", () => {
  const env = { overview: { reels: [{ slug: "cafe-1" }] }, autoView: { runs: { plan: { refused: [{ slug: "cafe-1", network: "x" }, { slug: "another-projects", network: "line-oa" }] } } } };
  assert.deepEqual(run(env, line("planRefused"), "planRefused")().map((x) => x.slug), ["cafe-1"]);
  const left = (h) => run({ foot: { h }, tr, autoFaces: false }, fn("footLeftWords"), "footLeftWords")();
  assert.equal(left({ clips: 0, reelsLeft: 0 }), "", "an empty studio has not run out of anything");
  assert.match(left({ clips: 9, reelsLeft: 0 }), /t43_foot\.none/);
  assert.match(left({ clips: 9, reelsLeft: 0, fresh: 3 }), /t43_foot\.clips/, "three unused clips are not none");
});

test("the footage runway does not say nothing is booked before the posting log is in", () => {
  const at = new Date(Date.now() + 5 * 864e5).toISOString(), h = { reelsLeft: 2 };
  const days = (postsLog, postsLogIn) => run({ postsLog, postsLogIn, RW_LEAD: 3 }, `${counts}\n${fn("runwayOf")}`, "runwayOf")(h);
  assert.equal(days([], false).wait, true);
  assert.equal(days([], true).wait, undefined, "an empty log that has arrived does mean nothing is booked");
  assert.ok(days([{ network: "youtube", slug: "cafe-1", status: "scheduled", at }], true).days > 5);
});

test("a Stop bookings list that arrives late never sets the ticks of the dialog opened after it", async () => {
  const waits = [];
  const env = { wallOf: (t) => new Date(t).toISOString(), autoView: {}, autoLoading: false, loadAuto: async () => {}, renderHome() {}, STP_JOB: "j", stpFollow() {}, api: async () => ({}), tr,
    post: () => new Promise((ok) => waits.push(ok)) };
  const m = run(env, `let stp = null;\n${fn("openStop")}\n${fn("stpPreview")}`, "{ open: openStop, get: () => stp }");
  m.open(); m.open("pinterest");
  waits[1]({ rows: [{ network: "pinterest" }, { network: "x" }] }); await new Promise((r) => setTimeout(r, 5));
  waits[0]({ rows: [{ network: "youtube" }] }); await new Promise((r) => setTimeout(r, 5));
  assert.deepEqual([...m.get().off], ["x"]);
  assert.equal(m.get().preview.rows.length, 2, "the first dialog's list does not replace it");
});

test("a failed read of a reel's results says so instead of staying empty", () => {
  const env = { reelHow: { slug: "cafe-1", v: null, err: true }, loadReelHow() {}, tr, esc };
  assert.match(run(env, fn("reelHowHtml"), "reelHowHtml")("cafe-1"), /t43_how\.err/);
});

test("only looks and layouts count as used: a proven weekday does not make the studio steer", () => {
  const proven = (worked) => run({ perfView: { worked } }, `${line("STEERED")}\n${fn("learnProven")}`, "learnProven()");
  assert.equal(proven([{ feature: "weekday", level: "Saturday" }, { feature: "hour", level: "evening" }]), 0);
  assert.equal(proven([{ feature: "weekday" }, { feature: "look" }, { feature: "style" }]), 2);
  assert.equal(run({ perfView: null }, `${line("STEERED")}\n${fn("learnProven")}`, "learnProven()"), 0);
});

test("Workflow asks for the footage count itself, and never says nothing is waiting before it is in", () => {
  assert.match(fn("renderWorkflow"), /loadFootHealth\(\)/);
  const now = (h) => run({ foot: { h }, footLeftWords: () => (h?.clips ? "No unused footage left" : "") }, fn("footLeftNow"), "footLeftNow()");
  assert.equal(now(null), "…"); assert.equal(now({ loading: true }), "…"); assert.equal(now({ error: "x" }), "—");
  assert.equal(now({ clips: 4, reelsLeft: 0 }), "No unused footage left");
});

test("Workflow waits for the reels and the posting log instead of drawing zeros", () => {
  const draw = (more) => { const home = { innerHTML: "" };
    const env = { crumbs: () => "", aiBar: () => "", tr, esc, ico: () => "", loadWf() {}, loadFootHealth() {}, loadingHtml: () => "LOADING", $: () => home, wfView: { at: Date.now() }, overviewLoaded: true, postsLogIn: true, postsFailed: false, gxFresh: () => { throw new Error("drawn"); }, wfPrev: null, ...more };
    try { run(env, fn("renderWorkflow"), "renderWorkflow")(); } catch (e) { assert.equal(e.message, "drawn"); return "drawn"; }
    return home.innerHTML; };
  assert.match(draw({ overviewLoaded: false }), /LOADING$/);
  assert.match(draw({ postsLogIn: false }), /LOADING$/);
  assert.equal(draw({ postsLogIn: false, postsFailed: true }), "drawn", "a log that cannot be read does not block the page");
  assert.equal(draw({}), "drawn");
});

test("a network with nothing in the week has its reason in its row, and a row with posts has none", () => {
  const probs = [{ net: "x", row: { en: "You post here yourself", ja: "自分で投稿する設定" }, fix: { href: "#/posting" } }, { net: "youtube", row: { en: "no", ja: "no" } }, { net: "tiktok" }];
  const m = { mode: "chips", rows: [{ key: "youtube" }, { key: "x" }, { key: "tiktok" }], items: [{ row: "youtube" }], gaps: new Map() };
  const why = (lang, model = m) => run({ lang, esc, escUrl: (u) => u, PROB: { raw: probs } }, fn("lnWhys"), "lnWhys")(model);
  assert.equal(why("en"), '<a class="ln-why" style="--r:1" href="#/posting">You post here yourself ›</a>');
  assert.match(why("ja"), /自分で投稿する設定/);
  assert.equal(why("en", { ...m, gaps: new Map([["x", 1]]) }), "", "Posting draws empty slots in those rows");
});
