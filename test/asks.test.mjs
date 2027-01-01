/**
 * FILE: test/asks.test.mjs
 * PURPOSE: Ask, then answer, and three openings, on the server and the page: the answer is booked after its question on
 *          each network, what is owed is said on Today, the routes take only what they should and never approve by
 *          themselves, the series strip stays inside the safe zone, and the page part draws every state in both languages.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import { asksFirst, planAhead } from "../server/autoplan.mjs";
import { asksProblems } from "../server/problems.mjs";
import { asksRoutes } from "../server/routes/asks.mjs";
import { inside, rowFont, seriesBox, storyLayout, STYLES } from "../shared/story-layout.mjs";

const NOW = Date.parse("2026-11-11T09:00:00+09:00");
const nets = ["bluesky", "x"];
const reel = (slug) => ({ slug, headline: slug, networks: nets });
const plan = (reels, more = {}) => planAhead({ reels, networks: nets, posts: [], now: NOW, aheadDays: 14, perWeek: 7, ...more });

test("the answer goes out on a later day than its question, on each network", () => {
  const reels = [reel("fire-1111"), reel("lake-1111"), reel("bread-1111")], after = { "fire-1111": "bread-1111" };
  const r = plan(reels, { after });
  for (const n of nets) {
    const day = (s) => r.plan.find((p) => p.network === n && p.slug === s)?.day;
    assert.ok(day("bread-1111"), `${n}: the question is booked`);
    assert.ok(day("fire-1111") > day("bread-1111"), `${n}: ${day("bread-1111")} then ${day("fire-1111")}`);
  }
  assert.deepEqual(plan(reels, { after: {} }), plan(reels), "a project without questions is planned as before");
});

test("an answer waits while its question is not booked there, and follows one that is posted", () => {
  const after = { "fire-1111": "bread-1111" };
  assert.equal(plan([reel("fire-1111"), reel("lake-1111")], { after }).plan.some((p) => p.slug === "fire-1111"), false);
  const posts = [{ slug: "bread-1111", network: "bluesky", status: "posted", at: "2026-11-09T19:00+09:00" }];
  const at = (r, n, s) => r.plan.find((p) => p.network === n && p.slug === s)?.day;
  const both = plan([reel("fire-1111"), reel("lake-1111"), reel("bread-1111")], { after, posts });
  assert.equal(at(both, "bluesky", "fire-1111"), "2026-11-11", "asked there on the 9th: the answer is next");
  assert.ok(at(both, "x", "fire-1111") > at(both, "x", "bread-1111"), "not asked on X yet: the question first");
  const gone = plan([reel("fire-1111"), reel("lake-1111")], { after, posts });
  assert.ok(at(gone, "x", "fire-1111"), "the question can never go to X: the answer may, it shows the question again");
});

test("which reel waits for which comes from the planner's inputs", () => {
  assert.deepEqual(asksFirst({ a: { after: "b" }, c: {}, d: null }), { a: "b" });
  assert.deepEqual(asksFirst(null), {});
});

test("Today says what is owed once, and an answer booked too early, in both languages", () => {
  const row = (slug, more = {}) => ({ slug, ja: "山は、\n見える？", state: "owed", early: [], ...more });
  const out = asksProblems({ ledger: [row("ask-1"), row("ask-2"), row("ask-3", { state: "open" }), row("ask-4", { state: "answered", answer: "yes-4", early: ["bluesky"] })], stray: [{ slug: "yes-9", of: "ask-9" }] });
  assert.deepEqual(out.map((p) => p.id), ["asks:owed", "asks:early:ask-4", "asks:stray:yes-9"]);
  assert.match(out[0].detail, /山は、見える？.*ask-1.*1 more/);
  assert.equal(out[0].fix.href, "#/words/questions");
  for (const p of out) assert.ok(p.ja.title && p.ja.detail && p.ja.fix && p.dismissable && p.level === "amber", p.id);
  assert.deepEqual(asksProblems(undefined), []);
});

test("the strip that answers stays inside the safe zone in every size and layout", () => {
  for (const style of STYLES) for (const [w, h] of [[1080, 1920], [1080, 1350], [1920, 1080]]) {
    const L = storyLayout(w, h, ["朝の光"], style), b = seriesBox(L);
    assert.ok(inside(b, L.safe), `${style} ${w}x${h}`);
    assert.ok(rowFont(["とても長いシリーズの名前です、はい"], b.w, b.font) <= b.font);
  }
  assert.ok(rowFont(["あ".repeat(40)], 900, 60) * 40 <= 900, "a long row gets smaller, never wider");
});

/* ---- the routes, with a stand-in for the helper ---- */
function server({ refuse, pick } = {}) {
  const asked = [], renders = [], tasks = [], sent = [];
  const handle = asksRoutes({
    ask: async (m) => { asked.push(m); if (refuse) throw new Error(refuse); return m.action === "pick" ? pick : m.cmd === "openings" ? { slug: m.slug, items: [], cannot: m.slug === "drawn-1" ? "No other opening" : null } : { ok: true }; },
    startRender: (...a) => (renders.push(a), { slug: a[0] }), startTask: (...a) => (tasks.push(a), { slug: a[0] }), jobs: new Map(), jobView: (j) => j, diskGuard() {}, tickProblems: async () => {}, sendFile() {},
    send: (_, code, value) => { sent.push([code, value]); }, body: async (req) => req.b || {},
  });
  const call = async (method, path, b) => { const known = await handle({ method, b }, {}, new URL(path, "http://x")); return { known, code: sent.at(-1)?.[0], value: sent.at(-1)?.[1] }; };
  return { call, asked, renders, tasks };
}

test("a question goes to a reel, and only one thing at a time", async () => {
  const s = server();
  assert.equal((await s.call("POST", "/api/asks/reel", { slug: "a-1", ask: "q1", render: true })).code, 200);
  assert.deepEqual(s.asked[0], { cmd: "asks", action: "ask", slug: "a-1", id: "q1" });
  assert.deepEqual(s.renders[0], ["a-1", "build", { fresh: true, unlessApproved: true }], "never over an approved reel");
  for (const bad of [{ slug: "a-1" }, { slug: "a-1", ask: "q1", off: "ask" }, { slug: "../x", ask: "q1" }]) assert.equal((await s.call("POST", "/api/asks/reel", bad)).code, 400);
  assert.equal((await s.call("POST", "/api/asks", { action: "delete" })).code, 400);
  assert.equal((await s.call("GET", "/api/asks/else")).known, false, "other paths are left to the other files");
});

test("a refusal is said in the helper's own words, without the program's", async () => {
  const r = await server({ refuse: "ValueError: this reel has no shot that shows it (asking.py:210)" }).call("POST", "/api/asks/reel", { slug: "a-1", answer: "b-1" });
  assert.deepEqual([r.code, r.value.error], [400, "this reel has no shot that shows it"]);
});

test("three openings: made in the queue, and the pick goes the reel's own way", async () => {
  const s = server({ pick: { render: true } });
  assert.equal((await s.call("POST", "/api/openings", { slug: "a-1" })).code, 200);
  assert.deepEqual(s.renders[0], ["openings-a-1", "openings"]);
  assert.equal((await s.call("POST", "/api/openings", { slug: "drawn-1" })).code, 409);
  await s.call("POST", "/api/openings/pick", { slug: "a-1", n: 2 });
  assert.deepEqual(s.renders[1], ["a-1", "build", { fresh: true, unlessApproved: true }]);
  const locked = server({ pick: { use: true } });
  await locked.call("POST", "/api/openings/pick", { slug: "a-1", n: 2 });
  assert.deepEqual(locked.tasks[0], ["ver-a-1", "versions", ["versions", "use", "--slug", "a-1", "--n", "2"]]);
  const same = server({ pick: { same: true } });
  await same.call("POST", "/api/openings/pick", { slug: "a-1", n: 1 });
  assert.equal(same.renders.length + same.tasks.length, 0, "the opening it has: nothing to do");
  for (const bad of [{ slug: "a-1", n: 0 }, { slug: "a-1", n: "2; x" }, { n: 1 }]) assert.equal((await same.call("POST", "/api/openings/pick", bad)).code, 400);
});

/* ---- the page part ---- */
const src = readFileSync(new URL("../server/ui/js/64-asks.js", import.meta.url), "utf8");
function page(lang = "en") {
  const I18N = { en: {}, ja: {} }, shared = { "w.save": "Save", "w.cancel": "Cancel", "w.usedh": "Used", "w.approve": "Approve", "w.reject": "Reject", "w.retire": "Retire" };
  const ctx = { I18N, lang, page: "words", wTab: "questions", overview: { reels: [] }, document: { addEventListener() {}, querySelectorAll: () => [], querySelector: () => null }, CSS: { escape: (s) => s }, setTimeout: () => 0, clearTimeout() {}, FormData,
    esc: (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/"/g, "&quot;"), ico: () => "", why: (k) => `[?${ctx.tr(k)}]`, whyText: (t) => `[?${t}]`, vxType: (r) => r.type || "reel", reelName: (s) => s, jobLabel: (l) => l || "", loadingHtml: () => "loading", mkAsk: () => "", mkAsked: () => "",
    tr: (k, v = {}) => { const t = I18N[ctx.lang][k] ?? shared[k]; assert.ok(t, k); return t.replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m); }, api: () => new Promise(() => {}), post: async () => ({}), toast() {}, renderHome() {}, loadOverview() {} };
  vm.createContext(ctx);
  vm.runInContext(src + "\n;globalThis.T = { aqTabHtml, aqHtml, o3Html, o3Inner, set: (v) => { aqView = v; }, three: (s, v) => { o3[s] = v; }, found: (s, v) => { aqFound[s] = v; } };", ctx);
  return ctx.T;
}
const Q = { id: "q1", ja: "山は、\n見える？", en: "Will it show?", answerJa: "見えた", answerEn: "Yes", seriesJa: "きょうの山", status: "approved" };

test("Words › Questions has a next step in every state", () => {
  for (const lang of ["en", "ja"]) {
    const t = page(lang);
    t.set({ questions: [], ledger: [], free: 0, owed: 0 });
    assert.match(t.aqTabHtml(), /data-aqform/, "none yet: the form is open");
    t.set({ questions: [{ ...Q, in: "ask-1" }, { ...Q, id: "q2", ja: "<b>？", status: "suggested" }], ledger: [{ id: "q1", slug: "ask-1", ja: Q.ja, state: "owed" }] });
    const html = t.aqTabHtml();
    assert.match(html, /data-aqfind="ask-1"/); assert.match(html, /data-aqst="approved" data-id="q2"/); assert.doesNotMatch(html, /<b>？/);
    t.found("ask-1", [{ slug: "yes-1", match: 0.3 }]); assert.match(t.aqTabHtml(), /data-aquse="yes-1" data-of="ask-1"/);
    t.found("ask-1", []); assert.match(t.aqTabHtml(), /data-openmaker/, "nothing shows it: make one");
  }
});

test("in Review a reel takes a free question or answers one that waits; an approved reel takes neither", () => {
  const t = page();
  t.set({ questions: [Q], ledger: [{ id: "q0", slug: "ask-1", ja: "犬は？", state: "open" }] });
  const html = t.aqHtml({ slug: "new-1", status: "draft" });
  assert.match(html, /value="ask:q1"/); assert.match(html, /value="answer:ask-1"/);
  assert.doesNotMatch(t.aqHtml({ slug: "ask-1", status: "draft" }), /value="answer:ask-1"/, "never its own question");
  assert.match(t.aqHtml({ slug: "new-1", status: "draft", ask: Q.ja }), /data-aqoff="ask"/);
  assert.equal(t.aqHtml({ slug: "new-1", status: "approved" }), "");
});

test("three openings: one press makes them, one uses one, and YouTube's test is never said to be there", () => {
  const youtube = { status: "coming soon", read: "2026-12-28" }, item = (n, more = {}) => ({ n, letter: "ABC"[n - 1], ja: "朝の光", changes: n === 1 ? [] : ["shot"], ...more });
  for (const lang of ["en", "ja"]) {
    const t = page(lang), put = (v) => { t.three("a-1", { items: [], youtube, job: null, cannot: null, ...v }); return t.o3Inner("a-1"); };
    assert.match(put({}), /data-o3go="a-1"/);
    assert.equal(put({ cannot: "drawn" }), "", "nothing is offered where nothing can change");
    const html = put({ items: [item(1, { current: true }), item(2), item(3)] });
    assert.equal((html.match(/<video/g) || []).length, 3); assert.equal((html.match(/data-o3use/g) || []).length, 2, "the one it has needs no key");
    assert.match(html, /openings\/zip\?slug=a-1/); assert.match(html, lang === "ja" ? /近日公開.*2026-12-28/ : /coming soon.*2026-12-28/);
    assert.match(put({ items: [item(1), item(2), item(3)], stale: true }), /data-o3use="1"[^>]*disabled/, "a reel that changed: make them again first");
    assert.match(put({ job: { status: "error", lines: ["ValueError: No other opening was found"] } }), /role="alert">\s*No other opening/);
  }
  assert.equal(page().o3Html({ slug: "a-1", type: "explainer", rendered: true }), "");
});
