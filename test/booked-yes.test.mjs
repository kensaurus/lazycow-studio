/**
 * FILE: test/booked-yes.test.mjs
 * PURPOSE: Post › "Booked, not approved" (server/ui/js/73-booked-yes.js): that people agreed is asked first and sent only
 *   with the press that says so; a studio without the route shows nothing; both languages have every line.
 * USAGE: node --test test/booked-yes.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const js = readFileSync(new URL("../server/ui/js/73-booked-yes.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const film = (slug, more = {}) => ({ slug, days: 3, late: false, next: "watch", needs: [], posts: [{ id: 1, network: "youtube", at: "2027-01-04T19:00+09:00", what: "old" }], ...more });
/** The file with stand-ins for the page around it. answer(path, body) is the studio. */
function page(answer) {
  const sent = [], notes = [], clicks = [], env = {
    api: async (p) => answer(p), post: async (p, b) => { sent.push(b); return answer(p, b); }, postsLog: [], postsLogIn: true, overviewLoaded: true, overview: { reels: [] }, page: "posting", atHome: () => true,
    renderHome() {}, tr: (k, v) => (v ? `${k} ${JSON.stringify(v)}` : k), esc: String, ico: () => "", thumb: () => "", why: () => "", whenText: String, reelName: String, netLogo: () => "", chOf: String, NET_NAME: {}, fwPlayer: () => "", fwStart() {},
    toast: (t) => notes.push(t), loadPosting() {}, loadOverview() {}, rwTab() {}, rrTwice: (e, last) => e.detail > 1 || Date.now() - last < 400, requestAnimationFrame() {}, addEventListener() {}, I18N: { en: {}, ja: {} },
    document: { addEventListener: (t, f) => t === "click" && clicks.push(f), querySelector: () => null } };
  const it = new Function(...Object.keys(env), `${js}\nreturn { BY, byLoad, byRowHtml, byHtml, byYes, byNeeds };`)(...Object.values(env));
  return { ...it, sent, notes, press: (data, detail = 1) => clicks.forEach((f) => f({ detail, target: { closest: () => ({ dataset: data }) } })), I18N: env.I18N };
}

test("people in it: the question comes first, and consent is sent only with that press", async () => {
  const p = page((path) => (path.endsWith("unapproved") ? { list: [film("oven", { needs: ["consent"] })] } : { approved: ["oven"], refused: [], swaps: [{ id: 1 }], byHand: [] }));
  await p.byLoad(); p.BY.open = true;
  await p.byYes(false);
  assert.deepEqual(p.sent, [], "nothing is sent before the answer");
  assert.match(p.byHtml(), /data-byagreed/); assert.doesNotMatch(p.byHtml(), /data-byyes/);
  await p.byYes(true);
  assert.deepEqual(p.sent, [{ slugs: ["oven"], consent: true }]);
  assert.equal(p.BY.open, false, "the last one closes the window"); assert.match(p.notes[0], /by\.swaps1/);
});
test("a double click on Approve does not answer that everybody agreed", async () => {
  const p = page((path) => (path.endsWith("unapproved") ? { list: [film("oven", { needs: ["consent"] })] } : { approved: ["oven"], refused: [], swaps: [], byHand: [] }));
  await p.byLoad(); p.BY.open = true;
  p.press({ byyes: "1" }); p.press({ byagreed: "1" }, 2); p.press({ byagreed: "1" });
  assert.equal(p.BY.ask, "oven"); assert.deepEqual(p.sent, [], "the question stands, unanswered");
  p.BY.last = 0; p.press({ byagreed: "1" }); await new Promise((r) => setTimeout(r));
  assert.deepEqual(p.sent, [{ slugs: ["oven"], consent: true }]);
});
test("nobody to ask: one press approves and never claims that people agreed", async () => {
  const p = page((path) => (path.endsWith("unapproved") ? { list: [film("oven"), film("bread")] } : { approved: ["oven"], refused: [], swaps: [], byHand: [{ network: "linkedin", at: "x" }] }));
  await p.byLoad(); p.BY.open = true; await p.byYes(false);
  assert.deepEqual(p.sent, [{ slugs: ["oven"] }]);
  assert.deepEqual([p.BY.list.map((x) => x.slug), p.BY.open], [["bread"], true], "the next one"); assert.match(p.notes[0], /by\.byhand/);
});
test("a booking that is too near to swap is named, not promised", async () => {
  const p = page((path) => (path.endsWith("unapproved") ? { list: [film("oven")] } : { approved: ["oven"], refused: [], swaps: [], byHand: [], tooLate: [{ network: "youtube", at: "x" }] }));
  await p.byLoad(); p.BY.open = true; await p.byYes(false);
  assert.match(p.notes[0], /by\.toolate/); assert.doesNotMatch(p.notes[0], /by\.swaps/);
});
test("the list changes while somebody watches: the press never goes to another video", async () => {
  let list = [film("oven"), film("bread")]; const p = page((path) => (path.endsWith("unapproved") ? { list } : { approved: [], refused: [], swaps: [], byHand: [] }));
  await p.byLoad(); p.press({ byopen: "1" }); assert.equal(p.BY.sel, "oven");
  list = [film("roof"), film("oven")]; await p.byLoad(); await p.byYes(false);
  assert.deepEqual(p.sent.map((b) => b.slugs), [["oven"]], "still the one that was watched"); assert.equal(p.BY.sel, "roof", "then the next");
  list = [film("bread")]; await p.byLoad(); await p.byYes(false);
  assert.equal(p.sent.length, 1, "decided elsewhere: nothing is sent"); assert.match(p.byHtml(), /by\.decided/); assert.doesNotMatch(p.byHtml(), /data-byyes/);
});
test("approved, but the bookings could not be read: it says so and offers the swap again", async () => {
  let fail = true; const p = page((path) => (path.endsWith("unapproved") ? { list: [film("oven")] } : { approved: ["oven"], refused: [], swaps: fail ? [] : [{ id: 1 }], byHand: [], ...(fail ? { swapError: "busy" } : {}) }));
  await p.byLoad(); p.BY.open = true; await p.byYes(false);
  assert.match(p.byRowHtml(), /data-byswap="oven"/); fail = false;
  p.press({ byswap: "oven" }); await new Promise((r) => setTimeout(r));
  assert.deepEqual(p.sent.at(-1), { slugs: ["oven"], seen: { oven: { status: "approved" } } }); assert.doesNotMatch(p.byRowHtml(), /data-byswap/);
});
test("the studio finds people the list did not know of: it asks, and does not repeat by itself", async () => {
  const p = page((path) => { if (path.endsWith("unapproved")) return { list: [film("oven")] }; throw Object.assign(new Error("people"), { code: "faces", status: 409 }); });
  await p.byLoad(); p.BY.open = true; await p.byYes(false);
  assert.equal(p.sent.length, 1); assert.equal(p.BY.ask, "oven"); assert.equal(p.BY.err, "");
});
test("a video that is not ready has no approve button", async () => {
  const p = page(() => ({ list: [] }));
  for (const [more, need] of [[{ next: "make" }, "make"], [{ next: "making" }, "making"], [{ needs: ["consent", "words"] }, "words"]]) {
    assert.equal(p.byNeeds(film("oven", more)), need); p.BY.list = [film("oven", more)]; assert.doesNotMatch(p.byHtml(), /data-byyes|data-byagreed/);
  }
});
test("a studio without the route shows nothing and is not asked again", async () => {
  let n = 0; const p = page(() => { n++; throw Object.assign(new Error("no such route"), { status: 404 }); });
  await p.byLoad(); p.BY.at = 0;
  assert.equal(p.byRowHtml(), ""); assert.equal(n, 1);
});
test("every line is there in English and Japanese", () => {
  const p = page(() => ({}));
  assert.deepEqual(Object.keys(p.I18N.en).sort(), Object.keys(p.I18N.ja).sort());
});
