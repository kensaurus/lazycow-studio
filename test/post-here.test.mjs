/**
 * FILE: test/post-here.test.mjs
 * PURPOSE: "Post from this computer" (server/ui/js/79-post-here.js): somebody without a connected account gets every approved
 *          reel out, with the words as the upload page asks for them, and is told so; and a picture in "Mom's cafe" is drawn.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (f) => readFileSync(new URL(`../server/ui/js/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const part = read("79-post-here.js"), first = read("37-first-reel.js"), room = read("53-room.js");
const body = (name, from = part) => { const at = from.indexOf(`function ${name}(`); assert.ok(at >= 0, name); return from.slice(at, from.indexOf("\n}", at) + 2); };
const run = (names, env, give) => new Function(...Object.keys(env), `${names.map((n) => body(n)).join("\n")}\nreturn ${give};`)(...Object.values(env));

test("YouTube's title and description come apart, and no label of ours is pasted into a post", () => {
  const phWords = run(["phWords"], {}, "phWords");
  assert.deepEqual(phWords("TITLE: A day here.\r\n\r\nDESCRIPTION:\r\nThe morning starts early.\r\n\r\n#cafe\r\n"), { title: "A day here.", text: "The morning starts early.\n\n#cafe" });
  assert.deepEqual(phWords("TITLE: 朝の店\n\nDESCRIPTION:\n"), { title: "朝の店", text: "" });
  assert.deepEqual(phWords("A day here.\n\n#cafe\n"), { title: "", text: "A day here.\n\n#cafe" });
  assert.deepEqual(phWords(undefined), { title: "", text: "" });
});

const reel = (slug, over = {}) => ({ slug, status: "approved", rendered: true, house: false, ...over });
let asked = 0;
const next = ({ reels, posts = [], signed = false, known = true, sample = false }) => run(["phNext"], { phAsk: () => { asked++; }, suNets: () => ({ known, signed }), inSample: () => sample, overview: { reels }, postsLog: posts, busyJob: () => false, isSkipped: () => false, bookedAhead: () => posts.filter((p) => ["planned", "scheduled", "queued"].includes(p.status)) }, "phNext()")?.slug ?? null;

test("with nothing connected, each approved reel gets its way out, not the first one only", () => {
  const reels = [reel("one"), reel("two"), reel("three", { status: "rendered" })], out = [{ slug: "one", network: "youtube", status: "posted" }];
  assert.equal(next({ reels, posts: out }), "two");
  assert.equal(next({ reels, posts: [...out, { slug: "two", network: "x", status: "planned" }] }), null, "one that is planned has its way");
  assert.equal(next({ reels, posts: [...out, { slug: "two", network: "x", status: "failed" }] }), "two", "one that failed has none");
  assert.equal(next({ reels, posts: out, signed: true }), null, "the studio posts it");
  assert.equal(next({ reels, posts: out, known: false }), null, "not known yet: nothing is said"); assert.equal(asked, 1, "and Today asks for it");
  assert.equal(next({ reels, posts: out, sample: true }), null, "the sample is nobody's to post");
  assert.match(first, /const r = phNext\(\); return r \? \{ at: "ok", r, later: true \} : null;/);
});

test("the card and the phone's window both lead to it, also when no phone can be reached", () => {
  assert.equal((first.match(/data-phhere=/g) || []).length, 3, "the card, under the code, and where the code failed");
  assert.match(part, /href="\$\{up\}" target="_blank" rel="noopener" data-phgo="1"/, "a link opens the page: no pop-up blocker stops it");
});

test("right after a post by hand, Today does not say that nothing is booked", () => {
  const at = room.indexOf('"rp.out1" : "rp.out"'), empty = room.indexOf('return [tr("rp.empty")');
  assert.ok(at > 0 && at < empty);
});

test("every line is there in English and Japanese", () => {
  const [en, ja] = ["en", "ja"].map((l) => { const at = part.indexOf(`Object.assign(I18N.${l}, {`); return [...part.slice(at, part.indexOf("\n});", at)).matchAll(/"(phr\.[\w.]+)": "/g)].map((m) => m[1]).sort(); });
  assert.ok(en.length > 20); assert.deepEqual(en, ja);
});

test("a picture whose folder has an apostrophe is drawn: its address stands in url('…')", () => {
  const line = read("00-core.js").split("\n").find((l) => l.startsWith("const file = (p)"));
  const file = new Function(`${line}\nreturn file;`)(), a = file("C:\\Users\\O'Brien\\Mom's cafe\\hook.jpg");
  assert.ok(!a.includes("'"), a); assert.equal(new URL(a, "http://x").searchParams.get("p"), "C:\\Users\\O'Brien\\Mom's cafe\\hook.jpg");
});
