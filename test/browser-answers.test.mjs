/**
 * FILE: test/browser-answers.test.mjs
 * PURPOSE: The page in a real browser: answers that come late, fail or get old.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed). The studio they open: test/helpers/browser-studio.mjs
 */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { base, browser, desk, deskView, empty, open, quiet, reel, refresh, returning, why } from "./helpers/browser-studio.mjs";
import { createSetup, SETTINGS } from "../server/setup.mjs";
import { createSetupChat } from "../server/setup-chat.mjs";

test("a job that ends, Refresh, and an unanswered read: nobody is left with an answer from before", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 }); await quiet(page);
  let asked = 0, own = true; const dead = [];
  // The test asks at an address of its own: on a slow computer the page's own late read of its posts was counted too.
  await page.route(/\/api\/posts(\?by=test)?$/, (r) => { if (own && !r.request().url().endsWith("?by=test")) return r.fulfill({ json: [] }); asked++; if (asked === 1) { dead.push(r); return; } return r.fulfill({ json: [] }); });  // the first is never answered
  const r = await page.evaluate(async () => {
    const lost = api("/api/posts?by=test"); lost.catch(() => {}); const young = api("/api/posts?by=test"); young.catch(() => {});
    const events = new BroadcastChannel("lc.events"); events.postMessage({ name: "comments", data: "{}" });  // news from the studio
    for (let i = 0; i < 200 && apiOpen.has("/api/posts?by=test"); i++) await new Promise((go) => setTimeout(go, 50));  // until the page has heard it
    return Promise.race([api("/api/posts?by=test").then((v) => v.length), new Promise((go) => setTimeout(() => go("joined the dead read"), 20_000))]);
  });
  assert.equal(r, 0); assert.equal(asked, 2, "two at once are one request, one after the news is a new one");
  own = false; asked = 0; await page.evaluate(() => { api("/api/posts").catch(() => {}); }); await refresh(page);
  await page.waitForFunction(() => !document.querySelector("#syncBtn").disabled, null, { timeout: 15_000 });
  assert.ok(asked >= 2, "Refresh asks again");
  for (const d of dead) await d.abort().catch(() => {});
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("what somebody typed stays when the window gets narrow, and To review keeps its decisions readable without the details", async (t) => {
  if (!browser) return t.skip(why);
  const s = desk(); s["/api/overview"] = { ...s["/api/overview"], reels: ["one", "two", "three", "four", "five"].map((k) => ({ ...reel(`kumo-${k}`, "rendered"), faces: 2, hook: `C:/r/kumo-${k}/hook.jpg` })) };
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: s, full: true });
  for (const hash of ["explainer/new", "home"]) {
    await page.goto(`${base}/#/${hash}`); await page.waitForFunction((h) => location.hash === `#/${h}` && document.querySelector("#home")?.children.length, hash);
    // Only the redraw that follows the window is counted (the page's own late reads redraw it too, whenever they come).
    await page.evaluate(() => { window.realHome ??= renderHome; window.followed = 0; renderHome = () => { if (new Error().stack.includes("fwRedraw")) window.followed++; };
      const i = document.createElement("textarea"); i.id = "typed"; document.querySelector("#home").append(i); i.focus(); });
    await page.keyboard.type("half a reply"); await page.evaluate(() => document.activeElement.blur());
    await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForFunction(() => fwLate);
    assert.equal(await page.evaluate(() => window.followed), 0, `${hash}: not over the words`);
    await page.evaluate(() => { const i = document.querySelector("#typed"); i.focus(); i.value = ""; i.blur(); }); await page.waitForFunction(() => window.followed === 1);  // and once they are sent
    await page.evaluate(() => { document.querySelector("#typed").remove(); renderHome = window.realHome; }); await page.setViewportSize({ width: 1600, height: 900 });
  }
  await page.goto(`${base}/#/review`); await page.locator(".rvfocus").waitFor({ timeout: 30_000 });
  await page.evaluate(() => { localStorage.setItem("lc.fw.noside", "1"); fwSides(); });
  const b = await page.evaluate(() => [...document.querySelectorAll(".rvfocus .rvacts > :is(button, a)")].map((e) => Math.round(e.getBoundingClientRect().height)));
  assert.ok(b.length >= 3 && b.every((h) => h <= 60), `button heights ${b}`);
  assert.notEqual(await page.evaluate(() => getComputedStyle(document.querySelector(".rvfocus .rvacts")).backgroundColor), "rgba(0, 0, 0, 0)", "its words stand on the page, not on the dark stage");
  assert.ok(await page.locator(".rvfocus .t-unsure").first().isVisible(), "faces that need consent are still named before Approve");
  const tools = () => page.locator(".fw-tools button").count();
  await page.setViewportSize({ width: 1000, height: 900 }); await page.waitForFunction(() => !document.querySelector(".fw-tools [data-fwside]")); await page.setViewportSize({ width: 1600, height: 900 }); await page.waitForFunction(() => document.querySelector(".fw-tools [data-fwside]"));
  assert.equal(await tools(), 3, "the window's buttons come and go with its size, without a redraw");
  for (const q of ["#fullBtn", ".fw-tools [data-fwside]"]) assert.ok(await page.evaluate((q) => { document.querySelector(q).focus(); fwSides(); fwBtn(); return document.activeElement.matches(q); }, q), `${q} keeps the keyboard when the window changed its size`);
  await page.evaluate(() => { document.querySelector("#fullBtn").focus(); renderHome(true); }); await page.keyboard.press("Enter");  // also after the page refreshed itself
  assert.deepEqual([await page.evaluate(() => FW.full), await page.evaluate(() => location.hash)], [true, "#/review"], "Enter on Full screen is Full screen, not the editor");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a page whose reads fail asks a few times, not without end", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true }), asked = {};
  await page.route(/\/api\/(autopost|levels|workflow|brand|helper|posts\/stale)/, (r) => { const p = new URL(r.request().url()).pathname; asked[p] = (asked[p] || 0) + 1; return r.fulfill({ status: 500, json: { error: "not set up" } }); });
  for (const hash of ["review", "posting", "workflow", "keys"]) {
    await page.goto(`${base}/#/${hash}`); await quiet(page); for (const k of Object.keys(asked)) delete asked[k];
    await page.waitForTimeout(2500);
    assert.ok(Object.values(asked).every((n) => n <= 5), `${hash} in 2.5 s: ${JSON.stringify(asked)}`);
    // A failed read changed nothing: the page is not drawn again under a key being typed, and Refresh asks at once.
    await quiet(page);
    await page.evaluate(() => { const i = document.createElement("input"); i.id = "typed"; document.querySelector("#home").append(i); i.focus(); });
    await page.keyboard.type("half a key"); await page.waitForTimeout(3000);
    assert.equal(await page.evaluate(() => document.activeElement?.id === "typed" && document.activeElement.value), "half a key", `${hash}: still being typed`);
    if (hash === "workflow") continue;  // it does not show /api/autopost
    // No clock here: the reads that rest are let go in the same moment Refresh is pressed, however slow the computer is. A rest may end between two calls from here, so the page itself waits for one and presses.
    await page.locator("#moreBtn").click(); delete asked["/api/autopost"];
    const left = await page.evaluate(async () => { for (let i = 0; i < 1200 && !apiRests.size; i++) await new Promise((go) => setTimeout(go, 25)); const held = [...apiRests]; document.querySelector('#moreMenu [data-moreact="sync"]').click(); await new Promise((go) => setTimeout(go, 0)); return held.length ? held.filter((go) => apiRests.has(go)).length : "none was resting"; });
    assert.equal(left, 0, `${hash}: Refresh lets the resting reads go at once`);
    for (let i = 0; i < 200 && !asked["/api/autopost"]; i++) await page.waitForTimeout(50);
    assert.ok(asked["/api/autopost"], `${hash}: Refresh asks again`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a page whose read failed comes back by itself once the studio answers", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  const caps = "voice music sfx upscale slowmo img2video bg-cut llm vision".split(" "), view = { order: caps, template: null, perReel: 0, reelSeconds: 15, templates: [], undo: { can: false }, ownLlm: null, reviewBasis: "video", units: [], rejected: [],
    capabilities: Object.fromEntries(caps.map((c) => [c, { on: false, capability: c, what: "", choices: [], perReel: null }])), spend: { month: "2026-12", total: 0, calls: 0, byCapability: [], byProvider: [] } };
  for (const hash of ["workflow", "keys/blocks"]) {
    let away = true, asked = 0; await page.route("**/api/workflow", (r) => (asked++, away) ? r.fulfill({ status: 500, json: { error: "the disk is away" } }) : r.fulfill({ json: view }));
    await page.evaluate(() => { wfView = null; }); await page.goto(`${base}/#/${hash}`); await page.evaluate(() => renderHome(true)); await page.getByText("the disk is away").first().waitFor();
    asked = 0; const end = Date.now() + 9000; while (asked < 3 && Date.now() < end) await page.waitForTimeout(100);
    assert.ok(asked >= 3, `${hash}: asked again ${asked} times while nobody touched the page`); away = false; await page.getByText("the disk is away").first().waitFor({ state: "detached", timeout: 8000 });
    assert.equal(await page.evaluate(() => !!wfView.capabilities), true, hash); await page.unroute("**/api/workflow");
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

/** What the studio's own chat answers about a project: the real rules, the page gets their words. */
async function chatOf(/** @type {any} */ now, used = false, more = {}) {
  const dir = mkdtempSync(join(tmpdir(), "chat-page-")), kinds = JSON.parse(readFileSync(new URL("../shared/video-kinds.json", import.meta.url), "utf8")).kinds;
  const facts = async () => ({ now: structuredClone(now), used, fixed: [], networks: [{ id: "tiktok", name: "TikTok" }], presets: [], themes: {}, folders: [], kinds, others: [], ...more });
  const setup = createSetup({ file: join(dir, "setup.json"), facts, write: async () => {}, remove: async () => {}, changed: () => {}, check: async (_s, t) => t });
  const chat = createSetupChat({ setup, launch: () => { throw new Error("no Claude here"); } }), help = { plain: null, asked: null };
  for (const k of ["plain", "asked"]) { await chat.open("en", k === "asked"); help[k] = { ...(await setup.options()), chat: structuredClone(chat.state()) }; }
  rmSync(dir, { recursive: true, force: true }); return help;
}

test("the setup chat: a project with videos is never asked how to begin, a new one is, and an old tab opens nothing", async (t) => {
  if (!browser) return t.skip(why);
  // As the owner of a studio with 500 videos saw it (30 Dec 2026): nobody ever wrote what the project is, and the page began at question one.
  const bare = { "project.name": "Cafe Kumo", "project.about": "", networks: ["tiktok"], "drafts.kinds": [], "project.timezone": "Asia/Tokyo" }, old = await chatOf(bare, true), fresh = await chatOf(bare);
  const title = (/** @type {any} */ page) => page.locator("dialog[open] #cvT").innerText(), beginner = /Let us build your studio/;
  const today = (/** @type {any} */ page) => page.waitForFunction(() => (document.querySelector("#home")?.innerText.length || 0) > 150, null, { timeout: 30_000 });
  for (const [mark, opens] of [["", false], ["1", false], [`1:${Date.now() - 2 * 864e5}`, false], [`1:${Date.now()}`, true]]) {
    const stubs = { ...desk(), "/api/setup": old.plain }, { ctx, page, errors } = await open({ stubs, full: true });
    await page.route("**/api/setup", (/** @type {any} */ r) => r.fulfill({ json: stubs["/api/setup"] }));  // opening the chat is a POST, which this harness refuses
    await page.addInitScript((/** @type {string} */ m) => { if (m && !sessionStorage.getItem("once")) { sessionStorage.setItem("once", "1"); sessionStorage.setItem("lc.cv.open", m); } }, mark);
    await page.goto(`${base}/#/home`); await today(page); await page.waitForTimeout(1500);
    assert.equal(await page.locator("dialog[open]").count(), opens ? 1 : 0, `the tab remembers "${mark}"`);
    if (opens) { assert.doesNotMatch(await title(page), beginner); assert.equal(await page.locator(".cv-steps:visible").count(), 0, "no seven steps"); }
    else {
      stubs["/api/setup"] = old.asked; await page.locator("#helpBtn").click(); await page.locator("dialog[open] .cv-card").getByText("What can I do for you?").waitFor();
      assert.doesNotMatch(await title(page), beginner); assert.equal(await page.locator("dialog[open]").getByText("What kind of videos").count(), 0);
    }
    assert.deepEqual(errors, []); await ctx.close();
  }
  { // The studio does not answer: the words are right all the same.
    const { ctx, page } = await open({ stubs: desk(), full: true }); await page.route("**/api/setup", (/** @type {any} */ r) => r.fulfill({ status: 503, json: { error: "The studio is starting." } }));
    await page.goto(`${base}/#/home`); await today(page); await page.evaluate(() => { cvOpen(); });
    await page.locator("dialog[open]").getByText("The studio is starting.").waitFor(); assert.doesNotMatch(await title(page), beginner); await ctx.close();
  }
  { // A second studio for looking only answers questions, and offers no change.
    const look = await chatOf(bare, true, { viewOnly: true, fixed: Object.keys(SETTINGS) }), { ctx, page, errors } = await open({ stubs: { ...desk(), "/api/setup": look.asked }, full: true }); await page.route("**/api/setup", (/** @type {any} */ r) => r.fulfill({ json: look.asked }));
    await page.goto(`${base}/#/home`); await today(page); await page.locator("#helpBtn").click(); const card = page.locator("dialog[open] .cv-card"); await card.getByText("What should I do now?").waitFor();
    assert.match(await card.innerText(), /Settings are changed in the main studio/); assert.doesNotMatch(await card.innerText(), /Choose for me|Skip this|How many a week/); assert.deepEqual(errors, []); await ctx.close();
  }
  { // Somebody new still gets the seven questions.
    const { ctx, page, errors } = await open({ stubs: { ...empty(), "/api/setup": fresh.plain } }); await page.route("**/api/setup", (/** @type {any} */ r) => r.fulfill({ json: fresh.plain })); await page.goto(`${base}/#/home`);
    await page.locator("dialog[open] .cv-card").getByText("What kind of videos").waitFor({ timeout: 30_000 }); assert.match(await title(page), beginner); assert.equal(await page.locator(".cv-steps:visible").count(), 1); // …also when the settings, read again, call it a studio in use by now: the chat's word counts.
    await page.evaluate((/** @type {any} */ has) => { sp.has = has; spPaint(); cvPaint(); }, old.plain.has); assert.match(await title(page), beginner); assert.equal(await page.locator(".cv-steps:visible").count(), 1);
    assert.deepEqual(errors, []); await ctx.close();
  }
});

test("ideas from your own footage come without a key, and a photo post says why it got its look (BL-012, BL-096)", async (t) => {
  if (!browser) return t.skip(why);
  const own = { summary: "2 ideas.", items: [], hashtags: [], keywords: [], sources: [], angles: [
    { from: "own", kind: "last-year", title: "This week last year: 30 Dec 2025", titleJa: "1年前の今週：2025年12月30日", why: "No post has shown it yet. Footage from then: snow.mp4", whyJa: "まだどの投稿にも出ていません。そのときの素材：snow.mp4", sources: [], guard: [], footage: [{ id: 1, file: "snow.mp4", day: "2025-12-30", thumb: "C:/t/1.jpg" }] },
    { from: "own", kind: "never", title: "Never posted", titleJa: "まだ投稿していない素材", why: "Good footage no post from this studio has shown: oven.jpg, garden.jpg", whyJa: "このスタジオの投稿にまだ出ていない、きれいな素材：oven.jpg, garden.jpg", sources: [], guard: [], footage: [{ id: 2, file: "oven.jpg", day: null, thumb: "C:/t/2.jpg" }, { id: 3, file: "garden.jpg", day: null, thumb: "C:/t/3.jpg" }] }] };
  const set = { id: "0101-090000-1", themeJa: "朝のカフェ", theme: "cafe", style: "plain", slides: ["1.jpg"], story: "story.jpg", captions: {}, photos: [], created: "2027-01-01T09:00:00+09:00",
    lookWhy: { en: "This look: 4 Stories, about 120 people each.", ja: "この見た目：ストーリーズ4件、平均120人に届きました。" } };
  const { ctx, page, errors } = await open({ width: 1440, height: 900, full: true, stubs: { ...returning(), "/api/research": { ready: false, summary: "No Firecrawl key yet." }, "/api/stills": { sets: [set], looks: [], themes: [], styles: [] } } });
  const asked = [];
  await page.route("**/api/research/**", (r) => { asked.push([new URL(r.request().url()).pathname, r.request().postDataJSON()]); return r.fulfill({ json: own }); });
  await page.route(/\/(file|api\/stills\/file)\?/, (r) => r.fulfill({ contentType: "image/svg+xml", body: '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="#7a9"/></svg>' }));
  await page.goto(`${base}/#/ideas/ideas`); await page.locator('[data-idea="own"]').waitFor({ timeout: 30_000 }); await quiet(page);
  assert.ok(await page.locator('[data-idea="ideas"]').isDisabled(), "a web search needs the key");
  await page.locator('[data-idea="own"]').click(); await page.locator("#tool-own .icard").first().waitFor();
  assert.deepEqual(asked, [["/api/research/ideas", { own: true }]]);
  const text = await page.locator("#tool-own").innerText();
  for (const w of ["This week last year", "snow.mp4", "Never posted", "oven.jpg, garden.jpg"]) assert.ok(text.includes(w), w);
  assert.equal(await page.locator("#tool-own .sn-pic img").count(), 3);
  await page.evaluate(() => { lang = "ja"; renderHome(true); });
  assert.match(await page.locator("#tool-own").innerText(), /1年前の今週/);
  await page.goto(`${base}/#/photos`); await page.locator('[data-phtab="story"]').click({ timeout: 30_000 });
  await page.locator(".ph-side", { hasText: "ストーリーズ4件、平均120人に届きました" }).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});
