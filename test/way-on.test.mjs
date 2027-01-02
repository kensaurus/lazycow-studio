/**
 * FILE: test/way-on.test.mjs
 * PURPOSE: A way on where somebody got stuck (server/ui/js/80-way-on.js, 1 Jan 2027): a press that found too few clips
 *          stays on Today, posting by hand has its videos, and the footage count is never a bare 0 beside unused clips.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const read = (f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const fn = (name, from) => { const at = from.indexOf(`function ${name}(`); assert.ok(at >= 0, name); return from.slice(at, from.indexOf("\n}", at) + 2); };
function load(over = {}) {
  const went = [], ctx = vm.createContext({
    I18N: { en: {}, ja: {} }, document: { addEventListener() {} }, window: { addEventListener() {}, scrollTo() {} }, location: { hash: "#/home", set to(v) { this.hash = v; } }, lang: "en", autoFaces: false,
    tr: (k, v) => (v ? `${k}|${JSON.stringify(v)}` : k), esc: String, ico: (i) => `<svg ${i}>`, vzN: String, thumb: (p) => `/f?${p}`, mins: (s) => `${s}s`, lsGet: (_k, d) => d ?? "", lsSet() {}, wsView: { running: "main" },
    themes: {}, MK: { need: 4, fit: {} }, foot: {}, overview: { reels: [] }, postsLog: [], autoWaiting: 0, autoThemes: null, page: "home", renderHome: () => went.push("home"), busyJob: () => false,
    reelName: (s) => `R:${s}`, isSkipped: () => false, needsReview: () => [], consentAll: () => false, rvWhere: () => ({ ready: [] }), bookedAhead: () => [], addDropHtml: () => "<DROP>", mkIsAny: (k) => k === "any", mkAnyId: () => "any", ...over });
  vm.runInContext(`let fjGo = 0;\n${read("80-way-on.js")}\n${fn("fjStop", read("37-first-reel.js"))}\n${fn("mwUsable", read("87-footage.js"))}\nfunction fjWhy() {}\n;globalThis.T = { woTry, woHandHtml, woByHand, woCanHtml, woPosted, woMakingHtml, woUsed, fjStop, facesLoad, few: () => fjFew, more: () => fjMore, go: (v) => { fjGo = v; } };`, ctx);
  return Object.assign(ctx, { went });
}

test("a press that found too few clips stays on Today, and any other reason goes to Make reels", () => {
  const a = load({ MK: { need: 4, fit: {}, fail: { key: "mine", n: 1, why: "x" } } }); a.T.go(1); a.T.fjStop();
  assert.equal(JSON.stringify(a.T.few()), '{"key":"mine","n":1}'); assert.equal(a.location.hash, "#/home");
  const b = load({ MK: { need: 4, fit: {}, fail: null } }); b.T.go(1); b.T.fjStop();
  assert.equal(b.T.few(), null); assert.equal(b.location.hash, "#/reels");
  const c = load({ page: "reels", MK: { need: 4, fit: {}, fail: { key: "mine", n: 1 } } }); c.T.fjStop();
  assert.equal(c.T.few(), null, "pressed on Make reels, later: that page says it"); assert.equal(c.location.hash, "#/home");
});

test("with people agreed the same video is tried again, and made when enough fit", async () => {
  const made = [], enough = load({ themes: { mine: { own: true } }, mkFitOf: async () => 9, autopilot: (k) => made.push(k[0]) });
  await enough.T.woTry("mine"); assert.deepEqual(made, ["mine"]);
  const a = load({ themes: { mine: { own: true } }, autopilot: (k) => made.push(k[0]) });
  a.mkFitOf = async () => { a.MK.fit.mine = 2; return 2; };
  await a.T.woTry("mine");
  assert.equal(made.length, 1); assert.equal(JSON.stringify(a.T.few()), '{"key":"mine","n":2}', "still too few: the card, with the new number");
});

test("what was agreed once is known in every browser, and a no in this one stays a no", () => {
  const on = (over) => { const a = load(over); a.T.facesLoad(); return a.autoFaces; };
  assert.equal(on({ consentAll: () => true }), true); assert.equal(on({}), false); assert.equal(on({ lsGet: (k, d) => (k.startsWith("studio.faces") ? "1" : d) }), true);
  assert.equal(on({ consentAll: () => true, lsGet: (k, d) => (k.startsWith("studio.faces") ? "0" : d) }), false);
});

test("posting by hand: the approved videos with both ways out, and none that is out already", () => {
  const r = (slug, over = {}) => ({ slug, status: "approved", rendered: true, hook: "k.jpg", ...over });
  const a = load({ overview: { reels: [r("one"), r("two"), r("house", { house: true }), r("no", { status: "rendered" })] }, postsLog: [{ slug: "two", network: "tiktok", status: "posted" }] });
  const html = a.T.woHandHtml();
  assert.ok(a.T.woByHand()); assert.match(html, /R:one[\s\S]*data-fjphone="one"[\s\S]*data-phhere="one"[\s\S]*data-fjposted="one"/);
  assert.doesNotMatch(html, /R:two|R:house|R:no/); assert.match(html, /wo\.hand\.out\|\{"n":1\}[\s\S]*href="#\/accounts"/);
  assert.match(load({ needsReview: () => [1, 2] }).T.woHandHtml(), /wo\.hand\.none[\s\S]*href="#\/review"[\s\S]*wo\.hand\.review\|\{"n":2\}/);
  assert.equal(load({ rvWhere: () => ({ ready: ["youtube"] }) }).T.woByHand(), false);
});

test("the footage page says how many clips can be used, and why not the others", () => {
  const h = { all: 36, usable: 8, out: { people: 25, short: 3 }, withPeople: { usable: 33 } };
  const html = load().T.woCanHtml(h); assert.match(html, /wo\.can\|\{"n":"8","all":"36"\}/);
  const asks = load({ foot: { h } }).T.woCanHtml(h); assert.match(asks, /wo\.people[\s\S]*wo\.short/); assert.match(asks, /data-woagree/);
  const on = load({ foot: { h }, autoFaces: true }).T.woCanHtml(h); assert.match(on, /"n":"33"/); assert.match(on, /wo\.peopleon/); assert.doesNotMatch(on, /wo\.people\|/);
  assert.equal(load().T.woCanHtml({ all: 5, usable: 5, out: {} }), "", "nothing left out, nothing to say");
});

test("a story counts as used by its own id or a theme saved from it", () => {
  const a = load({ overview: { reels: [{ theme: "morning-2" }, { theme: "rain", house: true }] } });
  assert.deepEqual([a.T.woUsed("morning"), a.T.woUsed("morn"), a.T.woUsed("rain")], [true, false, false]);
});
