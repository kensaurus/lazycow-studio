/**
 * FILE: test/share.test.mjs
 * PURPOSE: "Show us your reel" and the marks beside Approve (server/ui/js/62-share.js): the GitHub page opens with the
 *          words ready and nothing of the project in them, the studio sends nothing, the card comes once and never in the
 *          sample; a video that starts still has its key only where another opening can be made.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";

const src = readFileSync(new URL("../server/ui/js/62-share.js", import.meta.url), "utf8");
function load({ sample = false, lang = "en" } = {}) {
  const store = {}, I18N = { en: {}, ja: {} };
  const ctx = { I18N, lang, about: { version: "9.9.9" }, page: "review", overview: { reels: [{ slug: "secret-cafe", title: "Secret Cafe" }] }, brandView: { name: "Secret Cafe" }, URLSearchParams, document: { addEventListener() {} },
    lsGet: (k, d) => store[k] ?? d, lsSet: (k, v) => { store[k] = v; }, inSample: () => sample, esc: (s) => String(s).replace(/&/g, "&amp;").replace(/"/g, "&quot;"), escUrl: (s) => String(s).replace(/&/g, "&amp;"), ico: () => "", kenji: () => "", why: () => "", whyText: () => "", vxType: (r) => r.type || "reel",
    tr: (k, v = {}) => { assert.ok(k in I18N[ctx.lang], k); return I18N[ctx.lang][k].replace(/\{(\w+)\}/g, (m, n) => v[n] ?? m); }, api: () => new Promise(() => {}), renderHome() {} };
  vm.createContext(ctx);
  vm.runInContext(src + "\n;globalThis.T = { shAsk, shHtml, shUrl, opHtml, opSaid };", ctx);
  return { ...ctx.T, store };
}

test("the card opens GitHub's own page with the words ready, and nothing of the project in them", () => {
  for (const lang of ["en", "ja"]) {
    const u = new URL(load({ lang }).shUrl());
    assert.equal(u.origin + u.pathname, "https://github.com/kensaurus/lazycow-studio/discussions/new");
    assert.equal(u.searchParams.get("category"), "show-and-tell");
    assert.match(u.searchParams.get("body"), /9\.9\.9/);
    assert.doesNotMatch(decodeURIComponent(u.href), /secret|cafe/i);
  }
});

test("it is asked for once, after a yes, and never in the sample", () => {
  const a = load();
  assert.equal(a.shHtml(), "", "nothing before the first yes");
  a.shAsk();
  assert.match(a.shHtml(), /data-shgo/);
  a.store["lc.share.done"] = "1"; a.shAsk();
  assert.equal(a.shHtml(), "", "answered: it does not come back");
  const s = load({ sample: true }); s.shAsk();
  assert.equal(s.shHtml(), "");
});

test("a video that starts still says so, with a key only where another opening can be made", () => {
  const a = load(), parts = [{ id: "words", verdict: "ok", value: 0 }, { id: "moves", verdict: "look", value: 0.4 }];
  const html = (r) => { a.opSaid[r.slug] = { v: 0, parts }; return a.opHtml(r); };
  assert.match(html({ slug: "a", theme: "cafe", status: "rendered" }), /op-m ok[\s\S]*op-m look[\s\S]*data-opgo="a"/);
  for (const r of [{ slug: "b", status: "rendered" }, { slug: "c", theme: "cafe", type: "explainer" }, { slug: "d", theme: "cafe", status: "approved" }, { slug: "e", theme: "cafe", house: true }]) {
    assert.match(html(r), /op-m look/); assert.doesNotMatch(html(r), /data-opgo/, r.slug);
  }
  const late = (fix, r = {}) => { a.opSaid.z = { v: 0, parts: [{ id: "words", verdict: "look", value: 0.1, ...(fix ? { fix } : {}) }] }; return a.opHtml({ slug: "z", theme: "cafe", status: "rendered", ...r }); };
  assert.match(late("again"), /data-opagain="z"/, "words that come late: the same video again puts them there");
  assert.match(late("again", { type: "explainer" }), /data-opagain/);
  for (const html of [late(""), late("again", { status: "approved" }), late("again", { house: true })]) assert.doesNotMatch(html, /data-opagain/);
  assert.doesNotMatch(a.opHtml({ slug: "not-asked-yet" }), /op-m/, "an empty place until they are known");
});
