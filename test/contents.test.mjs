/** The numbers on the tabs, the menu and the answer to assistants: one rule each (server/contents.mjs), and "not known" is never 0. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { contentsOf, nextUp, NEXT_AT } from "../server/contents.mjs";

const UI = new URL("../server/ui/js/", import.meta.url), read = (f) => readFileSync(new URL(f, UI), "utf8");
const page = new Function(`${read("00-counts.js")}\nreturn { nextUp };`)();
const NOW = Date.parse("2026-12-20T12:00:00Z"), ahead = "2026-12-21T09:00:00Z", past = "2026-12-19T09:00:00Z";
const reel = (slug, more = {}) => ({ slug, type: "reel", rendered: true, status: "approved", updated: 1766000000, ...more });

test("the one next thing is the same on the page and in the answer", () => {
  const ns = [0, 2];
  for (const clips of ns) for (const made of ns) for (const review of ns) for (const ready of ns) for (const booked of ns) for (const sent of ns) {
    const c = { clips, made, review, ready, booked, sent };
    assert.equal(page.nextUp(c), nextUp(c), JSON.stringify(c));
    assert.ok(nextUp(c) in NEXT_AT);
  }
  assert.equal(nextUp({}), "add"); assert.equal(nextUp({ clips: 9 }), "make"); assert.equal(nextUp({ made: 1, review: 1, booked: 4 }), "review");
  assert.equal(nextUp({ made: 1, ready: 1 }), "book"); assert.equal(nextUp({ made: 1, ready: 9, booked: 4 }), "wait", "posts are booked: more to book is not what comes next"); assert.equal(nextUp({ made: 1, booked: 1 }), "wait"); assert.equal(nextUp({ made: 1, sent: 1 }), "learn");
});
test("each place counts what its page lists", () => {
  const overview = { library: { ranch: 7, total: 9 }, reels: [reel("a"), reel("b", { status: "rendered" }), reel("c", { type: "explainer", status: "rendered" }), reel("h", { house: true, status: "rendered" }), reel("n", { status: "rendered" })] };
  const posts = [{ slug: "a", network: "x", status: "scheduled", at: past }, { slug: "a", network: "x", status: "replaced", at: past }, { slug: "a", network: "youtube", status: "queued", at: ahead },
    { slug: "b", network: "x", status: "planned", at: past }, { slug: "n", network: "all", status: "skipped", at: null }, { slug: "c", network: "youtube", status: "skipped", at: null }];
  const files = { apps: [{ name: "kumo", app: "Kumo", videos: 3, files: 5, newest: past }, { name: "bean", app: "Bean", videos: 1, files: 1, newest: null }], photos: { n: 2, newest: past }, words: null, comments: { n: 4, open: 1 }, versions: { n: 0 } };
  const { places: P, next } = contentsOf({ overview, posts, vlogs: [{ built: { made: past } }, { built: null }], files, now: NOW, busy: (s) => s === "z" });
  assert.deepEqual(Object.fromEntries(Object.entries(P).map(([k, v]) => [k, v.n])), { "footage/library": 7, reels: 4, explainer: 1, videos: 1, product: 4, photos: 2, words: null, review: 1, versions: 0, posting: 1, "posting/sent": 1, comments: 4 });
  assert.equal(P.product.apps, 2); assert.equal(P.product.newest, past); assert.equal(P.videos.planned, 2); assert.equal(P.posting.next, ahead);
  assert.deepEqual(next, { do: "review", page: "review" });
});
test("a reel marked Don't post is neither waiting nor ready, and the page and the answer agree on what is ready", () => {
  const nav = read("02-nav-tools.js").replace(/\r\n/g, "\n"), cut = (from) => { const i = nav.indexOf(from); assert.ok(i > 0, from); return nav.slice(i, nav.indexOf("\n}\n", i) + 3); };
  const rank = /^const POST_RANK = .*$/m.exec(nav)[0], skipped = /^const isSkipped = .*$/m.exec(nav)[0];
  const ready = (reels, posts) => new Function("postsLog", "reels", `const busyJob = () => false, ytVideos = null; let postsBy = { log: null, n: 0, by: new Map() }; ${rank}\n${cut("function postsOf(")}\n${cut("function postState(")}\n${skipped}\n${cut("function reelState(")}\n${read("00-counts.js")}\nreturn reels.filter(readyToPost).map((r) => r.slug);`)(posts, reels);
  const reels = ["free", "shelved", "posted", "booked", "later", "gone", "failed", "back"].map((s) => reel(s)).concat(reel("draft", { rendered: false }), reel("no", { status: "rejected" }), reel("wait", { status: "rendered" }), reel("waitoff", { status: "rendered" }));
  const row = (slug, status, network = "x", at = past) => ({ slug, status, network, at });
  const posts = [row("shelved", "skipped", "all", null), row("waitoff", "skipped", "all", null), row("posted", "posted"), row("booked", "scheduled", "x", ahead), row("later", "planned", "x", ahead), row("gone", "replaced"), row("failed", "failed"), row("back", "dropped")];
  assert.deepEqual(ready(reels, posts), ["free", "gone", "failed", "back"]);
  const c = contentsOf({ overview: { library: { total: 1 }, reels }, posts, vlogs: [], files: null, now: NOW });
  assert.equal(c.ready, 4); assert.equal(c.places.review.n, 1);
  const only = contentsOf({ overview: { library: { total: 1 }, reels: [reel("waitoff", { status: "rendered" })] }, posts, vlogs: [], files: null, now: NOW });
  assert.equal(only.places.review.n, 0); assert.notEqual(only.next.do, "review", "never sent to an empty Review page");
});
test("every place with a number has its words in both languages, so its tab shows it", () => {
  const src = read("57-places.js"), [en, ja] = [src.slice(src.indexOf("Object.assign(I18N.en"), src.indexOf("Object.assign(I18N.ja")), src.slice(src.indexOf("Object.assign(I18N.ja"))];
  for (const k of [...Object.keys(contentsOf({ overview: null, posts: null, vlogs: [], files: null }).places).filter((k) => k !== "footage/library"), "footage", "youtube", "results"])
    for (const [l, t] of [["en", en], ["ja", ja]]) for (const one of ["", "1"]) assert.ok(t.includes(`"ct.n.${k}${one}":`), `${l} ct.n.${k}${one}`);
});
test("what cannot be read is not known, never 0", () => {
  const { places } = contentsOf({ overview: null, posts: null, vlogs: [], files: null, now: NOW });
  for (const k of ["footage/library", "reels", "explainer", "product", "photos", "words", "review", "versions", "posting", "posting/sent", "comments"]) assert.equal(places[k].n, null, k);
});
test("every place is a page of the studio", () => {
  const nav = read("02-nav-tools.js"), known = Object.keys(contentsOf({ overview: null, posts: null, vlogs: [], files: null }).places);
  for (const k of known) assert.ok(new RegExp(`"${k}"`).test(nav) || new RegExp(`^  ${k}: \\{ level`, "m").test(nav), k);
});
