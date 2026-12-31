/**
 * FILE: test/review-run.test.mjs
 * PURPOSE: A run through Review (server/ui/js/74-review-run.js): a yes or no can be taken back before it is sent, an early
 *          list from the studio does not undo it, and the wall counts what waits by Review's own rule.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed)
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { base, browser, open, quiet, reel, returning, why } from "./helpers/browser-studio.mjs";

const film = (slug, status = "rendered") => ({ ...reel(slug, status), type: "explainer", hook: `C:/r/${slug}/hook.jpg` });
const soon = new Date(Date.now() + 5 * 864e5).toISOString();
const beats = [{ kind: "hook", ja: "コーヒーは果物？", startSec: 0, endSec: 3 }, { kind: "line", ja: "種です", startSec: 3, endSec: 8 }];
const stubs = () => ({
  ...returning(),
  "/api/overview": { ...returning()["/api/overview"], reels: [film("kumo-one"), film("kumo-two"), film("kumo-three"), film("kumo-old", "approved"),
    { ...film("kumo-next"), job: { slug: "kumo-next", kind: "build", status: "queued", position: 1, eta: 600, typical: 200 } }] },
  "/api/posts": [{ id: 1, slug: "kumo-two", network: "youtube", status: "scheduled", at: soon, url: "" }],
  "/api/reel": { slug: "x", outputs: { "9x16": "C:/r/x.mp4" }, beats, shots: [], explainer: { scenes: ["draw", "draw"] } },
  "/api/autopost": { settings: { plan: { on: true, networks: ["youtube"], aheadDays: 14, hour: 9 }, verify: { on: true, missingAfterH: 6 }, catchUp: { on: true, graceH: 2 }, tidy: { on: true }, health: { on: true, warnDays: 3 }, drafts: { on: false, perDay: 2, queueDays: 14, kinds: [] }, learn: { steer: true, explore: 15 }, explainers: { approve: false } }, runs: {}, ready: { youtube: true }, networks: ["youtube"], waiting: [], chrome: false, startup: {}, planning: false, checking: false },
  "/api/perf/reach": { networks: [] }, "/api/posts/unapproved": { list: [] },
  "/api/youtube": { connected: true }, "/api/channels": { channels: [{ id: "youtube-shorts" }] },
});

test("a yes in a run can be taken back, the next one sends it, and a list read meanwhile does not bring it back", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: stubs(), full: true }); const sent = [];
  await ctx.route((u) => /^\/api\/(approve|reject)$/.test(u.pathname), (r) => { sent.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); return r.fulfill({ body: "ok" }); });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  assert.equal(await page.locator(".rr-scenes li").count(), 2, "one frame for each scene, with its words");
  assert.doesNotMatch(await page.locator(".rvbody").innerText(), /\bdraw\b/, "no code names of scenes");
  const at = () => page.evaluate(() => revFocus), first = await at();
  await page.keyboard.press("a"); await page.waitForFunction((s) => revFocus !== s, first);
  assert.deepEqual(sent, [], "held, not sent"); assert.equal(await page.evaluate(() => needsReview().length), 2);
  await page.evaluate(() => loadOverview()); assert.equal(await page.evaluate(() => needsReview().length), 2, "the studio's list still had it as waiting");
  await page.keyboard.press("u"); await page.waitForFunction((s) => revFocus === s, first); await page.waitForTimeout(450);
  assert.equal(await page.evaluate(() => needsReview().length), 3); assert.deepEqual(sent, [], "taken back, so nothing was sent");
  await page.keyboard.press("a"); await page.waitForFunction((s) => revFocus !== s, first);
  assert.match(await page.locator(".rr-prog").innerText(), /1 done, 2 to go/);
  const second = await at();
  await page.keyboard.press("r"); await page.locator("[data-tdreason='repeats']").click();
  await page.evaluate(() => { RR.last = Date.now(); document.querySelector("[data-tdrejgo]").click(); });  // right after the yes: a reason was picked, so it is meant
  await page.waitForFunction((s) => revFocus !== s, second); await page.waitForFunction(() => !RR.over.has("x"));
  await page.evaluate(() => { location.hash = "#/posting"; });  // leaving sends the last one at once
  await page.waitForFunction(() => !RR.hold); await quiet(page);
  assert.equal(await page.locator("#toast [data-rrundo]").count(), 0, "sent: no Undo that does nothing");
  await page.evaluate(() => rrUndo()); assert.match(await page.locator("#toast").innerText(), /Sent already: .*Open the video/s);
  assert.deepEqual(sent, [["/api/approve", { slug: `story-${first}`, seen: { updated: "2026-12-01T00:00:00Z", status: "rendered" } }], ["/api/reject", { slug: `story-${second}`, note: "", reason: "repeats" }]]);
  assert.deepEqual(errors, []); await ctx.close();
});

test("one press is one decision: a held key, a double click and a press right after it leave the next video alone", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: stubs(), full: true }); const sent = [], left = () => page.evaluate(() => needsReview().length);
  await ctx.route((u) => /^\/api\/(approve|reject)$/.test(u.pathname), (r) => { sent.push(r.request().postDataJSON().slug); return r.fulfill({ body: "ok" }); });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  await page.evaluate(() => { RR.last = 0; }); for (let i = 0; i < 4; i++) { await page.keyboard.down("a"); await page.waitForTimeout(150); } await page.keyboard.up("a");
  assert.equal(await left(), 2, "A held for more than 400 ms: one video"); assert.deepEqual(sent, []);
  await page.keyboard.press("u"); await page.waitForFunction(() => needsReview().length === 3); await page.evaluate(() => { RR.last = 0; });
  await page.locator("#home .rvacts [data-revok]").dblclick(); assert.equal(await left(), 2, "a double click: one video"); assert.deepEqual(sent, []);
  await page.evaluate(() => { RR.last = Date.now(); document.querySelector("#home .rvacts [data-revok]").click(); }); assert.equal(await left(), 2, "too soon to be meant for this one");
  await page.evaluate(() => { RR.last = 0; }); await page.keyboard.press("a"); assert.equal(await left(), 1, "the next press counts"); assert.equal(sent.length, 1);
  assert.deepEqual(errors, []); await ctx.close();
});

const NONE = () => { const s = stubs(); s["/api/autopost"].ready = { youtube: false }; s["/api/youtube"] = { connected: false }; return s; };
test("no network is ready: Approve and swap still swaps, also with checked words, and the video is not called unbooked", async (t) => {
  if (!browser) return t.skip(why);
  const s = NONE(); s["/api/posts/unapproved"] = { list: [{ slug: "kumo-one", posts: [{ id: 1, what: "old" }] }, { slug: "kumo-two", posts: [{ id: 2, what: "old" }] }] };
  s["/api/posts"] = ["kumo-one", "kumo-two"].map((slug, i) => ({ id: i + 1, slug, network: "youtube", status: "scheduled", at: soon, url: "" }));
  const { ctx, page, errors } = await open({ stubs: s, full: true }); const sent = [];
  await ctx.route((u) => /^\/api\/(approve|reels\/approve)$/.test(u.pathname), (r) => { const b = r.request().postDataJSON(); sent.push([new URL(r.request().url()).pathname, b]); return r.fulfill({ json: { approved: b.slugs, refused: [], swaps: [], byHand: [], tooLate: [{ id: 1, network: "youtube", at: soon }] } }); });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  await page.waitForFunction(() => RR.kept.size === 2 && rvWhere() && !rvWhere().ready.length);
  await page.evaluate(() => { revFocus = "kumo-one"; renderHome(true); });
  assert.doesNotMatch(await page.locator("#home .rvfocus").innerText(), /Not booked anywhere yet/); assert.match(await page.locator("#home .rvfocus").innerText(), /Booked for/);
  assert.match(await page.locator("#home .rvacts [data-revok]").innerText(), /Approve and swap/);
  await page.keyboard.press("a"); await page.waitForFunction(() => RR.hold); await page.evaluate(() => rrSend()); await quiet(page);
  assert.match(await page.locator(".rr-hand").innerText(), /Too late to swap on YouTube/);
  await page.evaluate(() => { RR.last = 0; revFocus = "kumo-two"; rvWords["kumo-two"] = "words over the wrong picture"; renderHome(true); });
  await page.locator("#home .rvacts [data-words]").click(); await quiet(page);
  const seen = { updated: "2026-12-01T00:00:00Z", status: "rendered" };
  assert.deepEqual(sent, [["/api/reels/approve", { slugs: ["kumo-one"], seen: { "kumo-one": seen } }], ["/api/reels/approve", { slugs: ["kumo-two"], words: ["kumo-two"], seen: { "kumo-two": seen } }]]);
  assert.deepEqual(errors, []); await ctx.close();
});

test("no network yet: a yes can be taken back, and where it should go is asked once it was sent", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: NONE(), full: true }); const sent = [];
  await ctx.route((u) => u.pathname === "/api/approve", (r) => { sent.push(r.request().postDataJSON().slug); return r.fulfill({ body: "ok" }); });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  await page.waitForFunction(() => rvWhere() && !rvWhere().ready.length); const first = await page.evaluate(() => revFocus);
  await page.keyboard.press("a"); await page.waitForFunction(() => RR.hold); assert.deepEqual(sent, []); assert.equal(await page.locator(".rv-ask").count(), 0, "not asked before it is sent");
  await page.keyboard.press("u"); await page.waitForFunction((s) => !RR.hold && revFocus === s, first); assert.deepEqual(sent, []);
  await page.waitForTimeout(450); await page.keyboard.press("a"); await page.waitForFunction(() => RR.hold); await page.evaluate(() => rrSend());
  await page.locator(".rv-ask").waitFor(); assert.deepEqual(sent, [`story-${first}`]);
  assert.deepEqual(errors, []); await ctx.close();
});

test("a decision the studio refuses is back in the list, and says why", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: stubs(), full: true });
  await ctx.route((u) => u.pathname === "/api/approve", (r) => r.fulfill({ status: 409, body: "This reel is being made again right now." }));
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  await page.keyboard.press("a"); await page.waitForFunction(() => RR.hold); await page.evaluate(() => rrSend()); await quiet(page);
  assert.equal(await page.evaluate(() => needsReview().length), 3); assert.match(await page.locator("#toast").innerText(), /is back in the list/);
  await ctx.close();
});

test("the wall: a booked video that was made again needs a yes, an approved one without a booking says why, the queue has its order", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: stubs(), full: true });
  await page.goto(`${base}/#/reels?show=review`); await page.locator(".wl-t").first().waitFor({ timeout: 30_000 }); await quiet(page);
  assert.equal(await page.locator(".wl-t").count(), await page.evaluate(() => needsReview().length), "the same number as Review");
  assert.match(await page.locator('[data-wl="kumo-two"] .wl-meta').innerText(), /Needs your yes/);
  await page.locator(".wl-tabs .s-ready").click(); await page.locator('[data-wlsel="kumo-old"]').click();
  await page.locator(".wl-why:not([hidden]) b").waitFor({ timeout: 20_000 }); assert.match(await page.locator(".wl-why").innerText(), /Approved, not booked\. \S/);
  await page.locator(".wl-tabs .s-making").click(); await page.locator('[data-wl="kumo-next"] .wl-meta', { hasText: /1 in line · \d\d:\d\d/ }).waitFor({ timeout: 20_000 });
  await page.evaluate(() => { location.hash = "#/making"; }); await page.locator(".ps-when").first().waitFor(); assert.equal(await page.locator("[data-rrfirst]").count(), 0, "an older studio cannot put one next, so no key says so");
  assert.deepEqual(errors, []); await ctx.close();
});

test("a video made again while the page stands open: the yes is for the version on the page, and the new one is loaded", async (t) => {
  if (!browser) return t.skip(why);
  const s = stubs(); s["/api/overview"].reels = [film("kumo-one")];
  const { ctx, page, errors } = await open({ stubs: s, full: true }); const sent = []; let asked = 0;
  await ctx.route((u) => /^\/api\/(approve|reels\/approve)$/.test(u.pathname), (r) => { sent.push(r.request().postDataJSON().seen); return r.fulfill({ status: 409, json: { error: "it changed", code: "changed" } }); });
  page.on("request", (r) => { if (new URL(r.url()).pathname === "/api/reel") asked += 1; });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  await page.waitForFunction(() => RR.known); await page.locator("#home [data-revplay]").click(); await page.locator("#home video.rvvid").waitFor();
  const old = await page.evaluate(() => { const r = overview.reels[0], was = r.updated; r.updated = "2026-12-02T00:00:00Z"; document.querySelector("#home .rvacts [data-revok]").click(); return was; });  // the list came, the page was not drawn again yet
  await quiet(page);
  assert.equal(JSON.stringify(sent).includes(old), true, JSON.stringify(sent)); assert.equal(JSON.stringify(sent).includes("2026-12-02"), false);
  const before = asked, src = await page.evaluate(() => { overview.reels[0].updated = "2026-12-03T00:00:00Z"; revPlay = "kumo-one"; renderHome(true); return 0; });
  assert.equal(src, 0); await page.waitForFunction(() => document.querySelector("#home video.rvvid")?.getAttribute("src").includes("2026-12-03")); await quiet(page);
  assert.ok(asked > before, "its scenes and words are read again");
  assert.deepEqual(errors, []); await ctx.close();
});

test("a yes before the list of old bookings has come asks for the swap too, and says nothing of one that was not needed", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: stubs(), full: true }); const sent = []; let give = () => {}; const later = new Promise((r) => { give = r; });
  await ctx.route((u) => u.pathname === "/api/posts/unapproved", async (r) => { await later; return r.fulfill({ json: { list: [] } }).catch(() => {}); });
  await ctx.route((u) => /^\/api\/(approve|reels\/approve)$/.test(u.pathname), (r) => { sent.push(new URL(r.request().url()).pathname); return r.fulfill({ json: { approved: ["kumo-one"], refused: [], swaps: [], byHand: [], tooLate: [] } }); });
  await page.goto(`${base}/#/review`); await page.locator(".rr-scenes li").first().waitFor({ timeout: 30_000 }); await quiet(page);
  assert.equal(await page.evaluate(() => RR.known), false);
  await page.keyboard.press("a"); await page.waitForFunction(() => RR.hold); await page.evaluate(() => rrSend()); await quiet(page);
  assert.deepEqual(sent, ["/api/reels/approve"]); assert.equal(await page.locator(".rr-hand").count(), 0);
  give(); await page.evaluate(() => { RR.keptAt = 0; rrBooked(); }); await page.waitForFunction(() => RR.known);
  assert.deepEqual(errors, []); await ctx.close();
});

test("with a studio that orders its line: why a video waits, one put next, and a yes that swaps the booked video", async (t) => {
  if (!browser) return t.skip(why);
  const s = stubs(), job = (slug, position, place) => ({ ...film(slug), job: { slug, kind: "build", status: "queued", position, eta: 600 * position, typical: 200, place } });
  s["/api/overview"] = { ...s["/api/overview"], reels: [...s["/api/overview"].reels.filter((r) => r.slug !== "kumo-next"),
    job("kumo-a", 1, { why: "booked", at: soon, network: "youtube", says: ["Goes out soon on YouTube", "まもなくYouTubeで公開"] }), job("kumo-b", 2, { why: "line", says: ["In the order it was asked for", "頼まれた順"] })] };
  s["/api/jobs"] = { now: Date.now(), queue: ["kumo-a", "kumo-b"], held: "The disk is full.", jobs: [] };
  s["/api/posts/unapproved"] = { list: [{ slug: "kumo-two", days: 4, next: "watch", posts: [{ id: 1, network: "youtube", at: soon, what: "old" }, { id: 2, network: "facebook", at: soon, what: "old" }] }] };
  const { ctx, page, errors } = await open({ stubs: s, full: true }), sent = [];
  await ctx.route((u) => ["/api/job/first", "/api/reels/approve", "/api/approve"].includes(u.pathname), (r) => { sent.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); return r.fulfill({ json: { approved: ["kumo-two"], refused: [], swaps: [{ id: 1, network: "youtube" }], byHand: [{ id: 2, network: "facebook" }] } }); });
  await page.goto(`${base}/#/making`); await page.locator("[data-rrfirst]").waitFor({ timeout: 30_000 }); await quiet(page);
  assert.equal(await page.locator("[data-rrfirst]").count(), 1, "the first in line is next already");
  assert.match(await page.locator("#mkQueue").innerText(), /Goes out soon on YouTube/); await page.locator(".rr-stands").waitFor();
  await page.locator("[data-rrfirst]").click(); await page.waitForFunction(() => /Next:/.test(document.querySelector("#toast").innerText));
  await page.evaluate(() => { location.hash = "#/review/kumo-two"; }); await page.waitForFunction(() => revFocus === "kumo-two"); await page.getByRole("button", { name: "Approve and swap" }).click();
  await page.waitForFunction(() => RR.hold); await page.evaluate(() => rrSend()); await page.locator(".rr-hand").waitFor(); assert.match(await page.locator(".rr-hand").innerText(), /Facebook/);
  assert.deepEqual(sent, [["/api/job/first", { slug: "kumo-b", on: true }], ["/api/reels/approve", { slugs: ["kumo-two"], seen: { "kumo-two": { updated: "2026-12-01T00:00:00Z", status: "rendered" } } }]], "no consent is sent for the person");
  assert.deepEqual(errors, []); await ctx.close();
});
