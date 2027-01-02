/**
 * FILE: test/first-reel.test.mjs
 * PURPOSE: The way to the first reel (server/ui/js/37-first-reel.js, 22 Dec 2026): Today says where the first reel is
 *          (being read, made, ready, stopped, approved) with one button, and gets out of the way after it.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const part = readFileSync(new URL("../server/ui/js/37-first-reel.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const css = readFileSync(new URL("../server/ui/css/12-first-reel.css", import.meta.url), "utf8");
const kindsPart = readFileSync(new URL("../server/ui/js/70-kinds.js", import.meta.url), "utf8");
const wayOn = readFileSync(new URL("../server/ui/js/80-way-on.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const line = (start) => wayOn.split("\n").find((l) => l.startsWith(start));
const body = (name, from = part) => { const at = from.indexOf(`function ${name}(`); return from.slice(at, from.indexOf("\n}", at) + 2); };

const reel = (over = {}) => ({ slug: "cafe-1", house: false, rendered: false, status: "making", seconds: 12.5, clips: 8, hook: "k.jpg", ...over });
function model({ themes = {}, uploads = [], reels = [], lib = 10, posts = [], job = null, sample = false, tryat = 0, connections = {}, yt = {}, added = 0, making = null, chosen = ["vlog", "travel"], fit = null, out = {}, faces = false, can = 9, who = [] } = {}) {
  const env = {
    autoWaiting: 0, board: { jobs: new Map(making ? [["make-1", { kind: "make", status: making }]] : []) }, isActive: (j) => ["queued", "running"].includes(j.status), overviewLoaded: true, postsLoaded: true, overview: { reels, library: { ranch: lib } }, postsLog: posts, foot: { job, h: { out, who, usable: can, withPeople: { usable: can } } }, autoFaces: faces, revOnly: "", fjFew: null, fjElse: false, lookChecks: (r) => (r?.checks || []).filter((c) => c.look), vxType: () => "reel", pcImg: (t) => `<img ${t}>`, mkIsAny: (k) => k === "any", mkAnyId: () => "any", connections, yt, fjGo: 0, fjAdd: added, fjPics: [], lang: "en",
    inSample: () => sample, lsGet: () => tryat, busyJob: (r) => ["queued", "running"].includes(r.job?.status), wsView: {},
    tr: (k, v) => (v ? `${k}|${JSON.stringify(v)}` : k), esc: (s) => String(s), ico: (i) => `<svg ${i}>`, thumb: (p) => `/f?${p}`, mins: (s) => `${s}s left`,
    reelName: (s) => `R:${s}`, plainFail: () => "plain reason", homeStoriesHtml: () => "<STORIES>", addDropHtml: (t, s) => `<DROP ${t} ${s}>`, MK: { stories: [], need: 4, fit }, p30PickHtml: () => "", phNext: () => null,
    themes, uploads, vkLoad: () => {}, VK: { v: { chosen, kinds: [{ id: "vlog" }, { id: "travel" }, { id: "animation", page: "explainers" }] } }, VK_PAGE: { explainers: "#/explainer" }, vkName: (k) => k,
  };
  const names = Object.keys(env);
  return new Function(...names, `${line("const woAgreeBtn")}\n${line("const woUsed")}\n${["woShort", "woWhoHtml", "woOutHtml", "woFewHtml", "woOff", "woOffHtml"].map((n) => body(n, wayOn)).join("\n")}\n${body("fjState")}\n${body("fjStage")}\n${body("fjLookBtn")}\n${body("vkOwnHtml", kindsPart)}\n${body("fjOwnHtml")}\n${body("fjHtml")}\nreturn { fjState, fjHtml, html: () => fjHtml(fjState()) };`)(...names.map((k) => env[k]));
}

test("nothing to say with no footage and no reel, and once a reel is booked or out", () => {
  assert.equal(model({ lib: 0 }).fjState(), null);
  assert.equal(model().fjState(), null, "footage in, no reel asked for: Today's own next step");
  assert.equal(model({ reels: [reel({ rendered: true, status: "rendered" })], posts: [{ network: "youtube", status: "scheduled" }] }).fjState(), null);
  assert.equal(model({ reels: [reel({ house: true, rendered: true, status: "rendered" })] }).fjState(), null, "a house reel is not the person's");
  assert.equal(model({ reels: Array.from({ length: 4 }, (_, i) => reel({ slug: `r${i}`, rendered: true, status: "rendered" })) }).fjState(), null, "well past the first");
  assert.equal(model().html(), "");
});

test("a reel made again with your own words is being made, not ready", () => {
  const again = reel({ rendered: true, status: "rendered", job: { status: "running", stage: 2, stages: 7, pct: 20, eta: 900 } });
  assert.equal(model({ reels: [again] }).fjState().at, "make", "Watch it would play the old words");
  assert.equal(model({ reels: [again, reel({ slug: "cafe-2", rendered: true, status: "rendered" })] }).fjState().r.slug, "cafe-2", "another one that waits comes first");
  const board = readFileSync(new URL("../server/ui/js/36-storyboard.js", import.meta.url), "utf8");
  assert.match(board, /&v=\$\{revCache\[slug\]\?\.v \|\| 0\}/, "after a remake the cards show the new pictures");
});

test("the video described in the setup is offered first, with its kinds; the ready-made stories come after it (29 Dec 2026)", () => {
  const html = model({ themes: { "my-theme": { title: "Weekend by train", own: true }, sunset: { title: "Sunset" } } }).fjHtml({ at: "pick" });
  assert.match(html, /fj_c\.own\.t[\s\S]*class="primary big" data-fjmake="my-theme"[\s\S]*Weekend by train[\s\S]*vlog, travel[\s\S]*<details[\s\S]*<STORIES>/);
  assert.doesNotMatch(html, /fj_c\.pick\.t|data-fjmake="sunset"/, "it is not asked again what the video is about");
  assert.doesNotMatch(html, /vk\.own/, "both are cut from footage");
  assert.match(model({ themes: { "my-theme": { title: "Weekend by train", own: true } }, chosen: ["animation"] }).fjHtml({ at: "pick" }), /href="#\/explainer">vk\.own\.animation/, "drawn videos have a page of their own, and it says so");
});
test("while clips are being picked, the card says so, for as long as it takes (2 Jan 2027: after a minute it offered Make again)", () => {
  assert.equal(model({ making: "running" }).fjState().at, "make");
  assert.notEqual(model({ making: "done" }).fjState()?.at, "make");
});
test("the upright picture can be watched while the rest is made", () => {
  const at = (look) => model({ reels: [reel({ job: { status: "running", stage: 3, stages: 7, pct: 40, ...(look ? { look } : {}) } })] }).html();
  assert.match(at("E:/r/cafe-1_9x16_clean.mp4"), /primary big" data-fjlook="E:\/r\/cafe-1_9x16_clean\.mp4"/); assert.doesNotMatch(at(""), /data-fjlook/);
});
test("words that do not fit most of the pictures are said while the video is made (2 Jan 2027: coffee over bean paste)", () => {
  const weak = (n) => Array.from({ length: n }, (_, i) => ({ i, file: `${i}.mp4`, flags: ["weak match to its line"], look: true }));
  const making = (n, job = {}) => model({ reels: [reel({ clips: 9, theme: "cafe", hookText: "Coffee,\nmade slowly.", checks: weak(n), job: { status: "running", pct: 10, cancellable: true, ...job } })] }).html();
  const off = making(5);
  assert.match(off, /wo\.off\|\{"n":5,"all":9\}/); assert.match(off, /Coffee,made slowly\./); assert.match(off, /href="#\/reel\/cafe-1"/); assert.match(off, /data-woswap="cafe-1"/);
  assert.doesNotMatch(making(3), /wo\.off/, "one in three is an ordinary video");
  assert.doesNotMatch(making(5, { cancellable: false }), /data-woswap/, "what cannot be stopped is not offered");
});

test("a list that was opened stays open when the page is drawn again", () => {
  assert.match(part, /addEventListener\("toggle"[\s\S]{0,120}fjElse = e\.target\.open/); assert.equal((part.match(/fj-else"\$\{fjElse \? " open" : ""\}/g) || []).length, 2);
});

test("files on their way in say how far they are, on Today", () => {
  const m = model({ lib: 0, uploads: [{ state: "done", pct: 1 }, { state: "up", pct: .5 }] });
  assert.deepEqual([m.fjState().at, m.fjState().job.done, m.fjState().job.pct], ["read", 1, 75]);
  assert.match(m.html(), /fj_c\.copy\.t[\s\S]*1 \/ 2/);
  assert.equal(model({ lib: 0, uploads: [{ state: "error", pct: .2 }] }).fjState(), null, "one that failed is not on its way");
});

test("the choice of a first story stands in the first screen, with the clips it will be made of (27 Dec 2026)", () => {
  const html = model().fjHtml({ at: "pick" });
  assert.match(html, /at-pick[\s\S]*fj-main[\s\S]*fj_c\.pick\.t<\/h2><p>fj_c\.pick\.sub\|\{"n":"10"\}<\/p><STORIES>/, "the choice is inside the stage; it lay under an empty one");
  assert.equal((html.match(/<li class="done"/g) || []).length, 1);
});

test("a first folder just added is being read, before the server lists the work", () => {
  assert.equal(model({ lib: 0, added: Date.now() }).fjState().at, "read");
  assert.equal(model({ lib: 0, added: Date.now() - 60_000 }).fjState(), null, "nothing came of it: the box again");
  assert.equal(model({ lib: 0, added: Date.now() - 60_000, job: { kind: "watch", status: "running" } }).fjState().at, "read");
});

test("a second video that waits comes before \"Now post it\", and a no to every one offers another", () => {
  const yes = reel({ rendered: true, status: "approved" }), wait = reel({ slug: "day-2", rendered: true, status: "rendered" });
  const m = model({ reels: [yes, wait] });
  assert.equal(m.fjState().r.slug, "day-2"); assert.match(m.html(), /fj_c\.ready\.t2/);
  const no = model({ reels: [reel({ rendered: true, status: "rejected" })] });
  assert.equal(no.fjState().at, "pick"); assert.match(no.html(), /fj_c\.no\.t[\s\S]*<STORIES>[\s\S]*href="#\/reel\/cafe-1"/);
  assert.match(model({ reels: [yes] }).html(), /data-fjposted="cafe-1"/, "posted by hand can be said");
});

test("a search keeps its letters when the list arrives while somebody types", () => {
  const src = readFileSync(new URL("../server/ui/js/17-footage.js", import.meta.url), "utf8");
  assert.match(src, /id="footQ"[^>]*value="\$\{esc\(foot\.typed \?\? foot\.q\)\}"/);
  assert.match(src, /foot\.typed = e\.target\.value;/);
});

test("reading, making, ready, stopped and approved, each with its step and at most one main button", () => {
  const states = {
    read: model({ lib: 0, job: { kind: "watch", status: "running", of: 10, done: 4, pct: 40 } }),
    make: model({ reels: [reel({ job: { status: "running", stage: 3, stages: 7, pct: 35, eta: 180 } })] }),
    ready: model({ reels: [reel({ rendered: true, status: "rendered" })] }),
    fail: model({ reels: [reel({ job: { status: "error", lines: ["boom"] } })] }),
    ok: model({ reels: [reel({ rendered: true, status: "approved" })] }),
  };
  const step = { read: 1, make: 2, ready: 3, fail: 2, ok: 4 };
  for (const [at, m] of Object.entries(states)) {
    assert.equal(m.fjState()?.at, at);
    const html = m.html();
    assert.equal((html.match(/<li class="done"/g) || []).length, step[at] - 1, `${at}: the steps behind it are ticked`);
    assert.equal((html.match(/aria-current="step"/g) || []).length, 1);
    assert.ok((html.match(/class="(btn )?primary big"/g) || []).length <= 1, `${at}: one main button`);
  }
  assert.match(states.make.html(), /aria-valuenow="35"[\s\S]*fj_c\.make\.st\.draw<\/b> · 180s left/);
  assert.match(states.ready.html(), /href="#\/review" data-fjwatch="cafe-1"/);
  assert.match(states.fail.html(), /plain reason[\s\S]*data-render="cafe-1"/);
  assert.match(states.ok.html(), /data-fjphone="cafe-1"[\s\S]*href="#\/accounts"/);
});

test("\"You can close this page\" comes only once the studio has the order", () => {
  // 1 Jan 2027: a ready-made story takes the page some steps first; closed in that time, nothing was ever made.
  const before = model().fjHtml({ at: "make", r: null, job: null }), after = model({ reels: [reel({ job: { status: "queued" } })] }).html();
  assert.ok(before.includes("fj_c.make.hold") && !before.includes("fj_c.make.sub"));
  assert.ok(after.includes("fj_c.make.sub") && !after.includes("fj_c.make.hold"));
});

test("with fewer clips than a reel needs, Today asks for more instead of offering a video", () => {
  const two = model({ lib: 2, themes: { "my-theme": { title: "A day here", own: true } } }).fjHtml({ at: "pick" });
  assert.match(two, /fj_c\.few\.t\|\{"m":"?2"?\}[\s\S]*<DROP [\s\S]*fj_c\.few\.sub/);
  assert.doesNotMatch(two, /data-fjmake|<STORIES>/, "two clips can make no reel");
  assert.equal((two.match(/<li class="done"/g) || []).length, 0, "the first step is not done yet");
  assert.match(model({ lib: 4 }).fjHtml({ at: "pick" }), /<STORIES>/);
});
test("too few clips fit: the card says how many and why, with one way on that works (1 Jan 2027)", () => {
  const themes = { "my-theme": { title: "A day here", own: true, edit: { shots: ["steam over a cup", "hands"] } } }, out = { people: 20, short: 3, filler: 0 };
  const card = model({ lib: 36, themes, fit: { "my-theme": 1 }, out }).fjHtml({ at: "pick" });
  assert.match(card, /wo\.t1\|\{"n":"?1"?,"need":"?4"?\}[\s\S]*wo\.people\|\{"n":"?20"?\}[\s\S]*wo\.short[\s\S]*primary big" data-woagree[\s\S]*data-woany[\s\S]*<DROP wo\.more\|\{"m":"?3"?\}[\s\S]*steam over a cup/);
  assert.doesNotMatch(card, /data-fjmake|fj_c\.own\.t|wo\.filler/, "no promise it cannot keep, no reason that is none");
  assert.equal((card.match(/primary big/g) || []).length, 1);
  const agreed = model({ lib: 36, themes, fit: { "my-theme": 1 }, out, faces: true }).fjHtml({ at: "pick" });
  assert.match(agreed, /primary big" data-woany/); assert.doesNotMatch(agreed, /data-woagree|wo\.people/, "people are in already");
  assert.doesNotMatch(model({ lib: 36, themes, fit: { "my-theme": 1 }, out, can: 1 }).fjHtml({ at: "pick" }), /data-woany/, "from the clips that are there: only when they are enough");
  assert.match(model({ lib: 36, themes, fit: { "my-theme": 9 }, out }).fjHtml({ at: "pick" }), /data-fjmake="my-theme"/, "enough clips: the offer as before");
  assert.match(model({ lib: 36, themes, out }).fjHtml({ at: "pick" }), /data-fjmake="my-theme"/, "not counted yet is not too few");
});
test("the clips that were refused are shown, and one press lets them in (2 Jan 2027: snow in the yard was no video, and nothing said which)", () => {
  const themes = { "my-theme": { title: "A day here", own: true, edit: { shots: ["snow"] } } }, clip = (id, why, people = false) => ({ id, why, people, file: `${id}.mp4`, thumb: "t.jpg" });
  const at = { lib: 7, themes, fit: { "my-theme": 1 }, out: { filler: 2, people: 1 } };
  const card = model({ ...at, who: [clip(1, "filler", true), clip(2, "filler"), clip(3, "people")] }).fjHtml({ at: "pick" });
  assert.match(card, /class="primary" data-wokeep="1 2" data-woagreed="1"[\s\S]*wo\.keepboth/, "people are in one of them: asked in the same press");
  assert.equal((card.match(/class="primary/g) || []).length, 1, "one main button");
  assert.match(model({ ...at, who: [clip(1, "filler"), clip(2, "filler")] }).fjHtml({ at: "pick" }), /data-wokeep="1 2" data-kind[\s\S]*wo\.keepall/);
});
test("another video: the ones not used yet, and a way back", () => {
  const reels = [reel({ theme: "my-theme", rendered: true, status: "approved" })], themes = { "my-theme": { title: "A day here", own: true } };
  const again = model({ lib: 12, themes, reels }).fjHtml({ at: "pick", more: true });
  assert.match(again, /wo\.another<[\s\S]*<STORIES>[\s\S]*data-wohome/); assert.doesNotMatch(again, /data-fjmake="my-theme"/, "that one is made already");
});
test("the time left is said once it means something, not from the first percent", () => {
  const early = model({ reels: [reel({ job: { status: "running", stage: 1, stages: 7, pct: 6, eta: 900 } })] }).html();
  assert.match(early, /fj_c\.make\.wait/); assert.doesNotMatch(early, /900s left/);
  assert.match(model({ reels: [reel({ job: { status: "running", stage: 1, stages: 7, pct: 6, eta: 900, typical: 800 } })] }).html(), /900s left/, "with history behind it, at once");
});

test("the sample just opened says it is working, and an old sample with its reel deleted does not", () => {
  assert.equal(model({ lib: 0, sample: true, tryat: Date.now() - 5000 }).fjState()?.at, "read");
  const read = model({ lib: 10, sample: true, tryat: Date.now() - 5000 });
  assert.equal(read.fjState()?.at, "make", "all read and nothing running yet: on to the reel, never back to an empty reading bar");
  assert.match(read.html(), /fj-bar fj-wait"(?![^>]*aria-valuenow)/, "no number while there is none");
  assert.equal(model({ lib: 10, sample: true, tryat: Date.now() - 3600e3 }).fjState(), null);
});

test("an approved reel stops being Today's business once a network is connected", () => {
  assert.equal(model({ reels: [reel({ rendered: true, status: "approved" })], connections: { bluesky: { connected: true } } }).fjState(), null);
  assert.equal(model({ reels: [reel({ rendered: true, status: "approved" })], yt: { connected: true } }).fjState(), null);
});

test("no style name of the card is one the page already uses for something else", () => {
  // "busy" was: the picture was laid over the whole page (seen in a screenshot, not by any test).
  const base = readFileSync(new URL("../server/ui/css/00-base.css", import.meta.url), "utf8");
  for (const [, extra] of body("fjHtml").matchAll(/fj-pic\$\{[^}]*\? " ([a-z]+)"/g)) assert.ok(!base.includes(`\n  .${extra} {`), `.${extra} is taken`);
  assert.match(css, /prefers-reduced-motion/);
});
