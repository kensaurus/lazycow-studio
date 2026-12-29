/**
 * FILE: test/browser.test.mjs
 * PURPOSE: The page in a real browser. The other UI tests read the source as text, so nobody saw that the bell opened a
 *          panel the header cut off, that a tip stayed over the page after a click, or that two counts disagreed
 *          (outside audit, 20 Dec 2026).
 * OVERVIEW: Starts the real server on an empty studio (no Python, look-only) and opens it in the Chrome or Edge that is
 *           installed, headless. What Python would answer is stubbed, every write is refused, so nothing is made, booked
 *           or sent.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed)
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { started } from "./helpers/started.mjs";

const SERVER = fileURLToPath(new URL("../server/review.mjs", import.meta.url));
const freePort = () => new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const p = s.address().port; s.close(() => ok(p)); }); });
let child, browser, base, data, home, why = "";

before(async () => {
  for (const channel of ["chrome", "msedge"]) {
    try { browser = await chromium.launch({ channel, headless: true }); break; } catch (e) { why = `no Chrome or Edge to open (${String(e.message).split("\n")[0]})`; }
  }
  if (!browser) return;
  const port = await freePort();
  home = mkdtempSync(join(tmpdir(), "lazycow-home-")); data = mkdtempSync(join(tmpdir(), "lazycow-data-"));
  mkdirSync(join(data, "renders"), { recursive: true });
  const env = {
    PATH: process.env.PATH, SYSTEMROOT: process.env.SYSTEMROOT, TEMP: process.env.TEMP, TMP: process.env.TMP, HOME: home,
    STUDIO_PORT: String(port), STUDIO_HOME: home, STUDIO_DATA: data, STUDIO_SOURCE: join(data, "footage"), STUDIO_PROJECTS: join(data, "projects"),
    STUDIO_PY: join(data, "no-python.exe"), STUDIO_TOOLS: join(data, "bin"), STUDIO_WATCH_MINUTES: "0", STUDIO_AUTO_DRAFTS: "0", STUDIO_QUIET: "1",
    PLAYWRIGHT_MCP_EXTENSION_TOKEN: "", STUDIO_API_TOKEN: "",
  };
  child = spawn(process.execPath, [SERVER], { env, stdio: ["ignore", "pipe", "pipe"] });
  await started(child, port, 30_000);
  base = `http://127.0.0.1:${port}`;
});
after(async () => {
  await browser?.close();
  if (child && child.exitCode === null) { const gone = new Promise((ok) => child.once("exit", ok)); child.kill(); await gone; }
  for (const d of [home, data]) if (d) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

/** Refresh, the way a person does it: ⋯, then Refresh (27 Dec 2026: the bar keeps no button of its own for it while the numbers are fresh). */
const refresh = async (page) => { await page.locator("#moreBtn").click(); await page.locator('#moreMenu [data-moreact="sync"]').click(); };
const reel = (slug, status) => ({ slug, title: slug, hookText: slug, theme: "cafe", house: false, seconds: 15, clips: 5, type: "reel", rendered: true, updated: "2026-12-01T00:00:00Z", status, checks: [], faces: 0, channels: 0, notes: "" });
const problem = (id) => ({ id, level: "red", title: `Cafe Kumo: ${id}`, detail: "It did not finish.", fix: { label: "See the log", href: "#/log" }, dismissable: true, first: new Date().toISOString() });
/** A page on this studio. `stubs`: {"/api/path": answer}, changed by the test as it goes. */
async function open({ width = 1440, height = 900, stubs = {}, seen = true, full = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  if (seen) await ctx.addInitScript(() => localStorage.setItem("lc.wz.seen", "1"));
  if (full) { await ctx.addInitScript(() => localStorage.setItem("lc.ui.level", "full")); stubs = { ...stubs, "/api/ui": { level: "full", usage: {} } }; }
  const page = await ctx.newPage(), errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await ctx.route("**/api/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (r.request().method() !== "GET") return r.fulfill({ status: 403, json: { error: "read only", code: "forbidden" } });
    return path in stubs ? r.fulfill({ json: stubs[path] }) : r.continue();
  });
  return { ctx, page, errors };
}
const empty = () => ({
  "/api/overview": { reels: [], library: { total: 0, videos: 0, photos: 0 }, filmNext: [] }, "/api/posts": [], "/api/youtube": { connected: false }, "/api/connections": {},
  "/api/themes": {}, "/api/problems": { items: [] },
});
const returning = () => ({
  ...empty(),
  "/api/overview": { reels: [reel("kumo-morning", "approved"), reel("kumo-latte", "rendered")], library: { total: 40, videos: 30, photos: 10, here: 40, usable: 30 }, filmNext: [] },
  "/api/posts": [{ id: 1, slug: "kumo-morning", network: "youtube", status: "posted", at: "2026-12-01T19:00:00+09:00", url: "" }],
  "/api/loop": { drafts: { on: false, perDay: 2, today: 0 }, learn: { steer: true, explore: 30, paused: { looks: [] } }, lesson: null },
  "/api/problems": { items: [problem("a"), problem("b")] },
});

test("before setup has run: the page says what is missing and how to fix it", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open();
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText(/Python is not set up yet.*double-click Start Lazycow/).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("first run: an empty studio asks for footage first, with no page error", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText("Choose a folder").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.locator("#home .jp, #home #hmNeeds").count(), 0, "one thing to do, not the whole studio");
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "nothing wider than the window");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("first run: the sample cafe is offered, also when the list of projects answers last", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  let answer = () => {};
  const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/workspaces", async (r) => { await late; await r.fulfill({ json: { active: "main", running: "main", home, canSample: true, list: [{ id: "main", name: "Cafe Kumo", main: true }] } }); });
  await page.goto(`${base}/#/home`);
  await page.locator("#home").getByText("Choose a folder").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.locator("#hmTry").count(), 0);
  answer();
  await page.locator("#hmTry").waitFor({ timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the bell's panel is on the screen, under its button, and Escape gives the keyboard back", async (t) => {
  if (!browser) return t.skip(why);
  for (const width of [1440, 900, 390]) {
    const { ctx, page } = await open({ width, stubs: returning(), full: true });
    await page.goto(`${base}/#/home`); await page.locator("#home .hm-grid").waitFor({ timeout: 30_000 });
    const phone = width <= 960, key = phone ? "moreBtn" : "newsBtn";  // on a phone or a tablet the bell is an item of the ⋯ menu
    if (phone) { await page.click("#moreBtn"); await page.click('#moreMenu [data-moreact="news"]'); } else await page.click("#newsBtn");
    const seen = await page.evaluate(() => { const r = document.querySelector("#newsPanel").getBoundingClientRect(); return { top: !!document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2))?.closest("#newsPanel"), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
    assert.deepEqual(seen, { top: true, inside: true }, `at ${width} px`);
    await page.keyboard.press("Escape");
    assert.deepEqual(await page.evaluate(() => [document.querySelector("#newsPanel").hidden, document.querySelector("#newsBtn").getAttribute("aria-expanded"), document.activeElement.id]), [true, "false", key]);
    await ctx.close();
  }
});

test("a tip does not stay over the page after a click", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: returning() });
  await page.goto(`${base}/#/home`); await page.locator("#home .hm-grid").waitFor({ timeout: 30_000 });
  const gear = page.locator("#setBtn"), box = await gear.boundingBox();
  const shown = () => page.evaluate(() => typeof tipFor !== "undefined" && !!tipFor);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForFunction(() => !!tipFor, null, { timeout: 5000 });  // a real hover still gets its tip
  await page.mouse.down(); await page.mouse.up();
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);  // the hand trembles; the pointer has not left
  await page.waitForTimeout(1200);
  assert.equal(await shown(), false);
  await ctx.close();
});

test("Today: the five steps first (what needs you first on a phone), and one number for what needs you", async (t) => {
  if (!browser) return t.skip(why);
  for (const width of [1440, 390]) {
    const stubs = returning(), { ctx, page, errors } = await open({ width, stubs });
    await page.goto(`${base}/#/home`); await page.locator("#home .jp").waitFor({ timeout: 30_000 });
    const top = (s) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, s);
    assert.equal(await top("#home .jp") < await top("#home .hm-grid"), width > 700, `order at ${width} px`);
    const counts = () => page.evaluate(() => { return { box: Number(document.querySelector("#hmNeeds .td-n")?.textContent), button: Number(document.querySelector("#probBtn").textContent.trim()), list: WN.live(WN.expand(WN.items())).length }; });
    const same = async (when) => { const c = await counts(); assert.deepEqual([c.box, c.button], [c.list, c.list], `${when} at ${width} px: ${JSON.stringify(c)}`); };
    await same("at first");
    stubs["/api/problems"] = { items: [problem("a"), problem("b"), problem("c")] };  // one more arrives while the page is open
    await page.evaluate(() => PROB.load());
    await page.waitForFunction(() => PROB.items.some((x) => x.id === "c"), null, { timeout: 10_000 });
    await same("after one more arrives");
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test("Accounts: the numbers at the top are the lists below, and Settings says the same", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  await page.goto(`${base}/#/accounts`); await page.locator(".accnum").first().waitFor({ timeout: 30_000 });
  const n = (s) => Number(/\d+/.exec(s)?.[0] ?? 0);
  const got = await page.evaluate(() => ({ chips: [...document.querySelectorAll(".accnum")].map((e) => e.innerText.replace(/\s+/g, " ")), lists: [...document.querySelectorAll(".accsec h2")].filter((h) => h.querySelector(".count")).map((h) => h.textContent.replace(/\s+/g, " ").trim()) }));
  for (const name of ["Ready", "Needs one step", "Not used"]) {
    const chip = got.chips.find((x) => x.includes(name)), list = got.lists.find((x) => x.startsWith(name));
    assert.equal(list ? n(list) : 0, chip ? n(chip) : 0, `${name}: ${JSON.stringify(got)}`);
  }
  const used = got.chips.filter((x) => !x.includes("Not used")).reduce((a, x) => a + n(x), 0);
  await page.goto(`${base}/#/keys/general`);
  await page.getByText(`${used} networks in use`).waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Posting shows its bookings while the list of themes is still on its way (BL-192)", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  let answer = () => {};
  const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/themes", async (r) => { await late; await r.fulfill({ json: { cafe: { title: "Cafe", slots: 4 } } }); });
  await page.goto(`${base}/#/posting`);
  await page.waitForFunction(() => postsLoaded && overviewLoaded, null, { timeout: 15_000 });
  assert.equal(await page.evaluate(() => themes), null, "the themes have not come yet");
  answer();
  await page.waitForFunction(() => !!themes?.cafe, null, { timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

const desk = () => ({
  ...returning(),
  "/api/overview": { ...returning()["/api/overview"], reels: ["one", "two", "three", "four", "five"].map((s) => ({ ...reel(`kumo-${s}`, "approved"), hook: `C:/r/kumo-${s}/hook.jpg` })) },
  "/api/posts": [
    { id: 1, slug: "kumo-one", network: "youtube", status: "posted", at: "2026-12-01T19:00:00+09:00", url: "" },
    { id: 2, slug: "kumo-one", network: "instagram-story", status: "posted", at: "2026-12-02T19:00:00+09:00", url: "" },
    { id: 3, slug: "kumo-two", network: "youtube", status: "scheduled", at: new Date(Date.now() + 864e5).toISOString(), url: "" },
  ],
});
test("the wall: a word on any screen finds the video, the stages count what was found, and the address keeps it", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = desk(); stubs["/api/overview"].reels = [{ ...reel("kumo-one", "approved"), words: "コーヒーの香り" }, { ...reel("kumo-two", "rendered"), words: "窓ぎわの席" }, { ...reel("kumo-three", "rendered"), words: "" }]; stubs["/api/posts"] = [];
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs, full: true });
  await page.goto(`${base}/#/reels`); await page.locator(".wl-t").first().waitFor({ timeout: 30_000 });
  const names = () => page.evaluate(() => [...document.querySelectorAll(".wl-t")].map((x) => x.dataset.wl).sort());
  assert.equal((await names()).length, 3);
  assert.equal(await page.evaluate(() => document.scrollingElement.scrollHeight - innerHeight), 0, "the page itself does not scroll");
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("/");
  assert.equal(await page.evaluate(() => !!document.activeElement.matches("[data-wlq]") && !document.querySelector("#palQ")), true, "/ goes to the page's own search box");
  await page.keyboard.type("こーひー"); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 1);
  assert.deepEqual(await names(), ["kumo-one"]);
  assert.equal(await page.locator('.wl-tabs .on .n').innerText(), "1", "the stages count what was found");
  await page.waitForFunction(() => decodeURIComponent(location.hash).includes("q=こーひー"));
  await page.reload(); await page.locator(".wl-t").first().waitFor(); assert.deepEqual(await names(), ["kumo-one"], "a reload finds the same");
  await page.locator("[data-wlq]").fill("nothing like this"); await page.waitForFunction(() => !document.querySelector(".wl-t"));
  assert.ok(await page.locator("#wlWall :is(a, button)").count() >= 1, "nothing found: a way on");
  await page.locator("[data-wlq]").fill(""); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 3);
  await page.locator(".wl-tabs .s-review").click(); await page.waitForFunction(() => document.querySelectorAll(".wl-t").length === 2);
  assert.match(page.url(), /show=review/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the wall: a click plays beside it, the keys move and close it, and a narrow window plays over it", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs: desk(), full: true });
  await page.goto(`${base}/#/reels`); await page.locator(".wl-t").first().waitFor({ timeout: 30_000 });
  const on = () => page.evaluate(() => [...document.querySelectorAll(".wl-t")].findIndex((x) => x.classList.contains("on")));
  await page.locator(".wl-pic").nth(1).click(); await page.locator(".wl-side").waitFor();
  assert.equal(await on(), 1);
  const box = await page.evaluate(() => { const a = document.querySelector(".wl-main").getBoundingClientRect(), b = document.querySelector(".wl-side").getBoundingClientRect(); return { beside: b.left >= a.right - 1, in: b.right <= innerWidth + 1 }; });
  assert.deepEqual(box, { beside: true, in: true });
  await page.keyboard.press("ArrowRight"); assert.equal(await on(), 2);
  await page.keyboard.press("Escape"); assert.equal(await page.locator(".wl-side:visible").count(), 0);
  for (const width of [1100, 800, 390]) {
    await page.setViewportSize({ width, height: 844 }); await page.locator(".wl-pic").first().waitFor();
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${width} px: nothing beside the window`);
    await page.locator(".wl-pic").first().click(); await page.locator(".wl-side").waitFor();
    assert.ok(await page.evaluate(() => { const b = document.querySelector(".wl-side").getBoundingClientRect(); return b.left >= -1 && b.right <= innerWidth + 1; }), `${width} px`);
    await page.keyboard.press("Escape");
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("explainers: Make it queues one as it is, and a new script keeps the name it was saved under", async (t) => {
  if (!browser) return t.skip(why);
  const made = { ...reel("kumo-ex", "draft"), type: "explainer", scenes: 5, seconds: 20 }, script = { slug: "kumo-ex", title: "Kumo", scenes: [{ kind: "cover", ja: "Kumo", sec: 3 }] };
  const stubs = { ...returning(), "/api/overview": { ...returning()["/api/overview"], reels: [made] }, "/api/explainers": { scripts: [{ slug: "kumo-ex", title: "Kumo", seconds: 20, updated: 1 }] },
    "/api/project": { slug: "kumo-ex", kind: "explainer", shots: [], explainer: script } };
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs, full: true });
  const sent = [];
  await page.route("**/api/{render,project,explainers/save,explainers/check}", async (r) => {
    if (r.request().method() !== "POST") return r.fallback();
    const path = new URL(r.request().url()).pathname, body = r.request().postDataJSON(); sent.push([path, body]);
    await r.fulfill({ json: path === "/api/render" ? { slug: body.slug, status: "queued" } : { ok: true, saved: true, slug: body.script?.slug, errors: [], warnings: [], problems: ["length 0s"] } });
  });
  await page.goto(`${base}/#/explainer`); await page.locator('[data-wl="kumo-ex"]').first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => makeDraft("kumo-ex"));
  assert.deepEqual(sent.filter(([p]) => /render|project/.test(p)), [["/api/render", { slug: "kumo-ex" }]], "never checked as a reel with no shots");
  await page.goto(`${base}/#/explainer/new`); await page.waitForFunction(() => EX.sel === "new");
  await page.evaluate((s) => { EX.start = false; exCommit(s); }, script); await page.locator("[data-exsave]").waitFor({ timeout: 10_000 });
  const saves = () => sent.filter(([p]) => p.endsWith("/save")).map(([, b]) => [b.script.slug, b.replace]);
  for (const n of [1, 2]) { await page.waitForFunction(() => !EX.busy); await page.evaluate(() => document.querySelector("[data-exsave]").click()); await page.waitForTimeout(400); assert.equal(saves().length, n); }
  assert.deepEqual(saves(), [["kumo-ex-2", false], ["kumo-ex-2", true]], "the second save goes to the same script, not to the older one");
  assert.deepEqual(errors, []);
  await ctx.close();
});

/** The desk, one video at a time: the third way to look at Videos (the wall is the first). */
const deskView = (page) => page.addInitScript(() => localStorage.setItem("lc.reels.view", "desk"));
test("Reels on a wide window: the list, one reel as tall as the window, its facts; the keys, the sides and the full screen", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  const now = () => page.evaluate(() => ({ at: FW.list.indexOf(FW.sel), n: FW.list.length, tabs: document.querySelectorAll('.fw-row[tabindex="0"]').length, tall: document.querySelector("video.fw-vid").offsetHeight, bar: !!document.querySelector("header").offsetHeight, over: document.querySelector("#home").scrollHeight - document.querySelector("#home").clientHeight }));
  const first = await now();
  assert.deepEqual([first.at, first.n, first.tabs, first.over], [0, 5, 1, 0], "five reels, one tab stop, and the page itself does not scroll");
  assert.ok(first.tall > 700, `the video is ${first.tall} px of 900`);
  await page.keyboard.press("j"); await page.keyboard.press("ArrowDown"); await page.keyboard.press("k");
  assert.equal((await now()).at, 1);
  await page.locator('[data-fwsel="kumo-one"]').click();
  assert.equal(await page.locator(".fw-where li").count(), 2, "every place it went, the Instagram Story too");
  await page.locator("[data-fwstage]").focus(); await page.keyboard.press("f");
  assert.equal(await page.evaluate(() => FW.full), false, "a letter typed in a list of choices is not a command");
  await page.evaluate(() => document.activeElement.blur()); await page.keyboard.press("f");
  await page.waitForFunction((h) => document.querySelector("video.fw-vid").offsetHeight > h, first.tall, { timeout: 5000 });
  assert.equal((await now()).bar, false);
  await page.keyboard.press("f"); await page.waitForFunction(() => !FW.full && !document.fullscreenElement);
  assert.equal((await now()).bar, true);
  await page.click('[data-fwside="list"]'); await page.click('[data-fwside="side"]');
  assert.equal(await page.locator(".fw-list:visible, .fw-side:visible").count(), 0);
  await page.reload(); await page.locator(".fw").waitFor(); assert.equal(await page.locator(".fw-list:visible").count(), 0, "put away stays put away");
  await page.setViewportSize({ width: 1100, height: 800 }); await page.locator(".wl-t").first().waitFor();
  assert.equal(await page.locator(".fw, .fw-tools").count(), 0, "a narrow window has the wall");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the Reels desk: a reel being made shows its progress, a failed one says why, and a redraw keeps the place in the list", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = desk(), many = Array.from({ length: 40 }, (_, i) => ({ ...reel(`kumo-${i}`, "approved"), hook: "C:/r/hook.jpg" }));
  Object.assign(many[1], { rendered: false, job: { slug: "kumo-1", status: "running", stage: 2, stages: 7, pct: 20, label: "Drawing", eta: 90, cancellable: true } });
  Object.assign(many[2], { job: { slug: "kumo-2", status: "error", lines: ["boom"] }, faces: 2 });
  stubs["/api/overview"].reels = many; stubs["/api/posts"] = [];
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs, full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  await page.evaluate(() => fwSelect("kumo-1"));
  assert.match(await page.locator(".fw-stage .ring").innerText(), /Drawing[\s\S]*20%/);
  await page.evaluate(() => paintJob({ slug: "kumo-1", status: "running", stage: 3, stages: 7, pct: 55, label: "Sound", eta: 40, cancellable: true }));
  assert.match(await page.locator(".fw-stage .ring").innerText(), /Sound[\s\S]*55%/, "the progress moves without a redraw");
  await page.evaluate(() => fwSelect("kumo-2"));
  assert.equal(await page.locator(".fw-side .warnline").count(), 1); assert.equal(await page.locator(".fw-side .fw-faces").count(), 1);
  const tops = await page.evaluate(() => { const rows = document.querySelector(".fw-rows"); rows.scrollTop = 900; document.querySelector(".fw-row.on").focus({ preventScroll: true }); renderHome(true); return [document.querySelector(".fw-rows").scrollTop, document.activeElement.dataset.fwsel]; });
  assert.deepEqual(tops, [900, "kumo-2"]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the video being watched goes on when the page redraws itself, and Today opens with the next post", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 1000, stubs: desk(), full: true });
  await page.goto(`${base}/#/home`); await page.locator(".rp-poster .rp-phone").waitFor({ timeout: 30_000 });
  assert.match(await page.locator(".rp-next > a").innerText(), /kumo-two/); assert.equal(await page.locator(".rp-say h2").count(), 1, "one thing to do, said large");
  assert.equal(await page.evaluate(() => { const v = document.querySelector("video.fw-vid"); renderHome(true); return v === document.querySelector("video.fw-vid"); }), true);
  await page.setViewportSize({ width: 1100, height: 900 }); await page.locator(".hm-grid").waitFor();
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, "the poster fits a narrower window");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Versions shows the booked reels it is about, and an empty Comments shows the last answers, with its settings one press away", async (t) => {
  if (!browser) return t.skip(why);
  const answered = { id: "c1", network: "youtube", author: "Mika", text: "Is parking free?", kind: "question", topics: [], state: "answered", at: "2026-12-20T01:00:00Z", reply: { text: "Yes.", at: "2026-12-20T02:00:00Z" } };
  const { ctx, page, errors } = await open({ width: 1600, height: 1000, full: true, stubs: { ...desk(),
    "/api/versions/todo": { ready: [], open: [{ slug: "kumo-1", mismatches: 2, hook: 6 }], kept: [{ slug: "kumo-2", status: "explainer" }, { slug: "kumo-3", status: "discarded" }], booked: 3, inline: 0, making: { status: "none" }, switching: {} },
    "/api/comments": { items: [answered], counts: { open: 0, answered: 1, skipped: 0, quiet: 0 }, networks: {}, settings: {}, answers: { topics: {} }, topics: [] } } });
  await page.goto(`${base}/#/versions`); await page.locator(".ver-tiles").waitFor({ timeout: 30_000 });
  assert.deepEqual(await page.locator(".ver-tiles a").evaluateAll((l) => l.map((a) => a.getAttribute("href"))), ["#/reel/kumo-1", "#/explainer/kumo-2"], "the re-cut that was not better is not a next step");
  await page.goto(`${base}/#/comments`); await page.locator(".cm-quiet").waitFor({ timeout: 30_000 });
  assert.match(await page.locator(".cmlist").innerText(), /Is parking free[\s\S]*Yes\./, "what they said, then your answer");
  assert.equal(await page.locator("#cmSet").count(), 0);
  await page.locator("[data-cmset]").click(); assert.equal(await page.locator("#cmSet [data-cmauto]").count(), 1); await page.locator("[data-cmset]").click();
  const clear = () => page.evaluate(() => document.querySelector(".cm-head").getBoundingClientRect().bottom <= document.querySelector(".cm-quiet").getBoundingClientRect().top);
  assert.equal(await clear(), true);
  await page.setViewportSize({ width: 390, height: 844 }); assert.equal(await clear(), true, "the filters are never under the headline");
  assert.equal(await page.evaluate(() => { const h = document.querySelector("#home"); return h.scrollWidth - h.clientWidth; }), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the three tabs of Comments open what they say, also from the old addresses while the page is open", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ full: true, stubs: { ...desk(), "/api/comments": { items: [], counts: { open: 0, answered: 0, skipped: 0, quiet: 0 }, networks: {}, settings: {}, answers: { topics: {} }, topics: [] } } });
  await page.goto(`${base}/#/comments`); await page.locator(".cm-quiet").waitFor({ timeout: 30_000 });
  const at = () => page.evaluate(() => [location.hash, document.querySelector(".cm-tabs .on")?.getAttribute("href"), !!document.querySelector(".cm-quiet"), document.querySelector(".cm-more h2")?.textContent.trim().slice(0, 12) || ""]);
  await page.locator('.cm-tabs a[href="#/comments/mentions"]').click(); await page.locator(".cm-more").waitFor(); const mentions = await at();
  await page.locator('.cm-tabs a[href="#/comments/find"]').click(); await page.waitForFunction(() => document.querySelector(".cm-tabs .on")?.getAttribute("href") === "#/comments/find"); const find = await at();
  assert.deepEqual(mentions.slice(0, 3), ["#/comments/mentions", "#/comments/mentions", false]); assert.equal(find[2], false);
  assert.ok(mentions[3] && find[3] && mentions[3] !== find[3], "each tab its own list");
  await page.locator('.cm-tabs a[href="#/comments"]').click(); await page.locator(".cm-quiet").waitFor();
  for (const [old, now] of [["mentions", "mentions"], ["bluesky", "find"]]) {
    await page.evaluate((o) => { location.hash = `#/ideas/${o}`; }, old);
    await page.waitForFunction((n) => location.hash === `#/comments/${n}` && document.querySelector(".cm-tabs .on")?.getAttribute("href") === location.hash, now);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a new studio opens on Today: the one box, files already in the folder offered there, the reading counted, and no other page has a box", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: empty() });
  await page.route("**/api/sources?look=1", async (r) => { await new Promise((ok) => setTimeout(ok, 1500)); await r.fulfill({ json: { sources: [], last: { new: 12, sources: [] } } }); });
  let job = null; await page.route("**/api/jobs", (r) => r.fulfill({ json: { jobs: job ? [job] : [] } }));
  await page.goto(`${base}/`); await page.locator("#home .hm-one .addbox, #home .hm-one [data-addpick], #home .hm-one button").first().waitFor({ timeout: 30_000 });
  assert.equal(await page.evaluate(() => document.querySelector("header [data-page].on")?.dataset.page), "home", "nobody is sent to Settings first");
  await page.locator("#home .hm-found [data-srcwatch]").waitFor({ timeout: 15_000 });
  await page.waitForFunction(() => document.querySelector("#setCount").textContent === "3", null, { timeout: 10_000 });  // the project's name, the videos, where they go: the cards that say To do
  const say = (d) => page.waitForFunction((n) => document.querySelector("#home")?.innerText.replace(/\s/g, "").match(new RegExp(`${n}(/|of)12`)), d, { timeout: 12_000 });
  for (const done of [3, 9]) { job = { id: 1, kind: "watch", slug: "watch", status: "running", done, of: 12, lines: [] }; await say(done); }
  job = null; await page.goto(`${base}/#/setup`); await page.locator(".su-say h2").waitFor(); assert.equal(await page.locator("#home .hm-one").count(), 0, "Settings leads to the box, it has none of its own");
  assert.equal(await page.locator(".su-say a").getAttribute("href"), "#/home");
  assert.equal(await page.locator(".su-card h3 em").filter({ hasText: "To do" }).count(), 3, "the number on the gear is the number of these cards");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a job that ends, Refresh, and an unanswered read: nobody is left with an answer from before", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 }); await page.waitForTimeout(500);
  let asked = 0; const dead = [];
  await page.route("**/api/posts", (r) => { asked++; if (asked === 1) { dead.push(r); return; } return r.fulfill({ json: [] }); });  // the first is never answered
  const r = await page.evaluate(async () => {
    const lost = api("/api/posts"); lost.catch(() => {}); const young = api("/api/posts"); young.catch(() => {});
    const events = new BroadcastChannel("lc.events"); events.postMessage({ name: "comments", data: "{}" });  // news from the studio
    await new Promise((go) => setTimeout(go, 200));
    return Promise.race([api("/api/posts").then((v) => v.length), new Promise((go) => setTimeout(() => go("joined the dead read"), 4000))]);
  });
  assert.equal(r, 0); assert.equal(asked, 2, "two at once are one request, one after the news is a new one");
  asked = 0; await page.evaluate(() => { api("/api/posts").catch(() => {}); }); await refresh(page);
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
    await page.goto(`${base}/#/${hash}`); await page.waitForTimeout(1000); for (const k of Object.keys(asked)) delete asked[k];
    await page.waitForTimeout(2500);
    assert.ok(Object.values(asked).every((n) => n <= 5), `${hash} in 2.5 s: ${JSON.stringify(asked)}`);
    // A failed read changed nothing: the page is not drawn again under a key being typed, and Refresh asks at once.
    await page.evaluate(() => { const i = document.createElement("input"); i.id = "typed"; document.querySelector("#home").append(i); i.focus(); });
    await page.keyboard.type("half a key"); await page.waitForTimeout(3000);
    assert.equal(await page.evaluate(() => document.activeElement?.id === "typed" && document.activeElement.value), "half a key", `${hash}: still being typed`);
    if (hash === "workflow") continue;  // it does not show /api/autopost
    await page.waitForFunction(() => apiRests.size); delete asked["/api/autopost"]; await refresh(page); await page.waitForTimeout(500);
    assert.ok(asked["/api/autopost"], `${hash}: Refresh does not wait for the rest`);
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

test("what is drawn does not lie: no broken-script warning while a script opens, no word printed over another", async (t) => {
  if (!browser) return t.skip(why);
  const made = { ...reel("kumo-explained", "rendered"), type: "explainer", scenes: 5, fresh: 100, freshParts: {}, seconds: 32.5 };
  const stubs = { ...returning(), "/api/overview": { ...returning()["/api/overview"], reels: [made] }, "/api/explainers": { scripts: [{ slug: "kumo-explained", title: "Kumo", seconds: 32.5, updated: 1 }] } };
  const { ctx, page, errors } = await open({ width: 1920, height: 1080, stubs, full: true });
  let answer = () => {}; const late = new Promise((ok) => { answer = () => ok(undefined); });
  await page.route("**/api/explainers/script**", async (r) => { await late; await r.fulfill({ json: { script: { slug: "kumo-explained", title: "Kumo", scenes: [{ kind: "cover", ja: "Kumo", t: 3 }] } } }); });
  await page.goto(`${base}/#/explainer/kumo-explained`); await page.locator(".ex-head").waitFor({ timeout: 30_000 });
  assert.equal(await page.locator(".exsum.bad").count(), 0, "a script that has not arrived is not a broken one");
  assert.equal(await page.locator("[data-exsave]").isDisabled(), true, "nothing to save yet");
  answer(); await page.locator("#exFilm").waitFor(); assert.equal(await page.locator("[data-exsave]").isDisabled(), false);
  await page.route("**/api/explainers/script**", (r) => r.fulfill({ status: 500, json: { error: "the disk is away" } }), { times: 1 });
  await page.evaluate(() => { EX.sel = null; renderHome(true); }); await page.locator("[data-exretry]").waitFor();
  assert.match(await page.locator("#home").innerText(), /could not be opened[^]*the disk is away/, "a script that could not be read says so, not Opening");
  await page.locator("[data-exretry]").click(); await page.locator("#exFilm").waitFor();
  await page.route("**/api/explainers/script**", (r) => r.fulfill({ status: 500, json: { error: "the disk is away" } }), { times: 1 });
  await page.evaluate(() => { EX.sel = null; renderHome(true); }); await page.locator("[data-exretry]").waitFor(); await refresh(page); await page.locator("#exFilm").waitFor();  // Refresh too
  await page.goto(`${base}/#/making`); await page.locator(".rcard .rcbar").first().waitFor();
  assert.deepEqual(await page.evaluate(() => {
    const bar = document.querySelector(".rcard .rcbar"), box = bar.getBoundingClientRect(), on = [...bar.children].filter((x) => x.textContent.trim()).map((x) => [x.textContent.trim(), x.getBoundingClientRect(), x.scrollWidth > x.clientWidth + 1]);
    return [...on.filter(([, r, cut]) => cut || r.right > box.right + 1).map(([w]) => `cut: ${w}`), ...on.flatMap(([w, a], i) => on.slice(i + 1).filter(([, b]) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1).map(([v]) => `${w} over ${v}`))];
  }), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the keys of the desk: from the video too, never behind an open window, and the lists keep the keyboard", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1600, height: 900, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  const at = () => page.evaluate(() => FW.list.indexOf(FW.sel));
  await page.evaluate(() => document.querySelector(".fw-vid").focus()); await page.keyboard.press("j"); assert.equal(await at(), 1, "J from the video");
  for (const [opens, shuts] of [["document.querySelector('#moreBtn').click()", "moreClose(false)"], ["newsShow(true)", "newsShow(false)"]]) {
    await page.evaluate(opens); await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("j"); await page.keyboard.press("Enter");
    assert.deepEqual([await at(), await page.evaluate(() => location.hash)], [1, "#/reels"], `behind ${opens}`);
    await page.evaluate(shuts); await page.waitForTimeout(100);
  }
  await page.evaluate(() => document.activeElement?.blur()); await page.keyboard.press("j"); assert.equal(await at(), 2, "and again once it is closed");
  await page.locator('[data-fwstep="1"]').click(); await page.keyboard.press("j"); assert.equal(await at(), 4, "J after a click on the arrow");
  await page.locator('[data-fwside="side"]').click(); await page.keyboard.press("k"); assert.equal(await at(), 3, "K after a click on Details"); await page.locator('[data-fwside="side"]').click();
  await page.locator("[data-fwstage]").selectOption("posted"); await page.locator("[data-fwstage]").focus(); await page.locator("[data-fwstage]").selectOption("all");
  assert.equal(await page.evaluate(() => [document.activeElement.dataset.fwstage, location.hash].join(" ")), "1 #/reels", "the list just used keeps the keyboard");
  await page.locator(".fw-row").nth(1).click({ button: "right" }); assert.ok(await page.locator(".ctxmenu [role=menuitem]").count() >= 4, "right-click has the reel's menu"); await page.keyboard.press("Escape");
  const [chosen, below] = await page.evaluate(() => { fwSelect(FW.list[1]); return [FW.sel, FW.list[2]]; });
  await page.evaluate((s) => { overview.reels = overview.reels.filter((r) => r.slug !== s); renderHome(true); }, chosen);
  assert.equal(await page.evaluate(() => FW.sel), below, "the next reel takes the place of one that left the list");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the arrows beside the reel are drawn, and the page's top row stays one row from 1200 px", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1200, height: 800, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  // A kind that hides its icon left two empty squares (found in a picture for the guide, 23 Dec 2026).
  for (const by of [-1, 1]) assert.ok(await page.locator(`[data-fwstep="${by}"] svg`).isVisible(), `the arrow ${by}`);
  await page.evaluate(() => { foot.h = { clips: 1700, reelsLeft: 0, fresh: 0, more: { low: 7, high: 9, cap: 3 } }; renderHome(true);
  });
  // Also in a font with wide letters: it fitted on Windows only, and wrapped on a Mac and on Linux (the checks of 23 Dec 2026).
  for (const font of ["", "Verdana, 'DejaVu Sans'"]) {
    if (font) await page.addStyleTag({ content: `.pagehead, .pagehead * { font-family: ${font} !important; letter-spacing: .04em !important; }` });
    for (const width of [1200, 1280, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      const r = await page.evaluate(() => ({ high: document.querySelector(".pagehead").getBoundingClientRect().height, right: Math.max(...[...document.querySelectorAll(".pagehead > *")].map((e) => e.getBoundingClientRect().right)), on: document.querySelector(".pagehead .subtabs .on").getBoundingClientRect().right }));
      assert.ok(r.high < 60 && r.right <= width && r.on < width, `${font || "its own font"}, ${width} px: ${JSON.stringify(r)}`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("no key of the top bar leaves the window, in both languages, also with a warning showing", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1500, height: 800, stubs: desk(), full: true });
  await deskView(page); await page.goto(`${base}/#/reels`); await page.locator(".fw").waitFor({ timeout: 30_000 });
  for (const lang of ["en", "ja"]) {
    if (await page.evaluate((l) => document.documentElement.lang !== l, lang)) await page.evaluate(() => document.querySelector("#lang").click());
    await page.waitForFunction((l) => document.documentElement.lang === l, lang);
    const out = [];
    for (let width = 761; width <= 1500; width += 20) {
      await page.setViewportSize({ width, height: 800 });
      out.push(...await page.evaluate(() => {
        const warn = document.querySelector("#probBtn"), name = document.querySelector("#wsBtn .wsname"), n = document.querySelector("#homeCount");
        warn.hidden = false; warn.textContent = "⚠ 12"; name.textContent = "A long project name"; n.hidden = false; n.textContent = "12";
        const foot = document.querySelector("header").getBoundingClientRect().bottom;  // a second line is cut off: the menu was gone at 900 px (27 Dec 2026)
        return [...document.querySelectorAll("header button")].filter((b) => { const r = b.getBoundingClientRect(); return b.getClientRects().length && (r.right > innerWidth + 1 || r.left < -1 || r.bottom > foot + 1 || r.top < -1); }).map((b) => `${innerWidth}: ${b.id || b.textContent}`);
      }));
    }
    assert.deepEqual(out, [], lang);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the same read asked twice is one request, a write in between ends that, and slow reads go three at a time", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: returning() });
  await page.goto(`${base}/#/keys/general`); await page.waitForFunction(() => overviewLoaded, null, { timeout: 30_000 }); await page.waitForTimeout(800);
  let twins = 0, open3 = 0, most = 0;
  await page.route("**/api/twin", async (r) => { twins++; await new Promise((ok) => setTimeout(ok, 150)); await r.fulfill({ json: { list: [1] } }); });
  await page.route("**/api/perf/slow*", async (r) => { most = Math.max(most, ++open3); await new Promise((ok) => setTimeout(ok, 120)); open3--; await r.fulfill({ json: {} }); });
  const own = await page.evaluate(async () => { const [a, b] = await Promise.all([api("/api/twin"), api("/api/twin")]); a.list.push(2); return b.list.length; });
  assert.deepEqual([twins, own], [1, 1], "one request, and each asker has its own copy");
  await page.evaluate(async () => { const a = api("/api/twin"); post("/api/anything", {}).catch(() => {}); const b = api("/api/twin"); await Promise.all([a, b]); });
  assert.equal(twins, 3, "after a write the answer is asked for again");
  await page.evaluate(() => Promise.all(Array.from({ length: 7 }, (_, i) => api(`/api/perf/slow${i}`))));
  assert.ok(most <= 3 && most > 0, `${most} at once`);
  await ctx.close();
});

test("words somebody sent are shown as text, and a script written into the page does not run (review 24 Dec)", async (t) => {
  if (!browser) return t.skip(why);
  const bad = (n) => `"'><img data-pwn="${n}" src=x onerror="window.pwned=${n}">`;
  const line = { id: "a", kind: "line", ja: bad(1), en: bad(2), source: bad(3), why: bad(4), status: bad(5), months: [bad(6)], themes: [bad(7)], topics: [], reels: 0, recent: [], tells: [] };
  const { ctx, page, errors } = await open({ full: true, stubs: { ...returning(), "/api/words": { lines: [line, { ...line, id: "b", status: "suggested" }], counts: {}, kinds: ["hook", "line"] } } });
  try {
    await page.goto(`${base}/#/words/lines`);
    await page.waitForFunction(() => document.querySelector("#home").textContent.includes("data-pwn")).catch((e) => { throw new Error(`the words never came: ${errors.join("; ") || e.message}`); });
    assert.deepEqual(await page.evaluate(() => [window.pwned ?? null, document.querySelectorAll("img[data-pwn]").length]), [null, 0]);
    // Even where a value slips through one day, the page's policy stops it.
    const said = await page.evaluate(() => new Promise((ok) => {
      document.addEventListener("securitypolicyviolation", (e) => ok(e.violatedDirective), { once: true });
      document.body.insertAdjacentHTML("beforeend", '<img src="x" onerror="window.pwned=9">');
      setTimeout(() => ok("nothing was stopped"), 4000);
    }));
    assert.match(said, /^script-src/);
    assert.equal(await page.evaluate(() => window.pwned ?? null), null);
    assert.deepEqual(errors, []);
  } finally { await ctx.close(); }
});

test("a redraw behind the page keeps the keyboard where it is, and never moves it to another reel's Approve", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = returning(); stubs["/api/overview"].reels = ["kumo-1", "kumo-2"].map((s) => reel(s, "rendered"));
  const { ctx, page, errors } = await open({ stubs });
  await page.goto(`${base}/#/review`);
  await page.locator("[data-revok]").first().waitFor();
  const on = await page.evaluate(() => {
    const b = document.querySelector("[data-revok]"), was = b.dataset.revok; b.focus();
    renderHome(true);
    const now = document.activeElement, kept = now !== b && now?.dataset?.revok === was;
    now.dataset.revok = "gone-1"; renderHome(true);
    return { kept, moved: document.activeElement?.dataset?.revok || "" };
  });
  assert.deepEqual(on, { kept: true, moved: "" });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a question holds the page: a held key answers nothing, no shortcut reaches past it, going elsewhere is a no", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = returning();
  stubs["/api/overview"].reels = ["kumo-1", "kumo-2"].map((s) => ({ ...reel(s, "rendered"), faces: 2 }));
  const { ctx, page, errors } = await open({ stubs });
  const sent = [];
  page.on("request", (r) => { if (r.method() !== "GET") sent.push(new URL(r.url()).pathname); });
  await page.goto(`${base}/#/review`);
  const ok = page.locator("[data-revok]").first(); await ok.waitFor();
  const seen = sent.length, box = page.locator("dialog.ask[open]");
  // Enter held down on Approve: the question about the people in it stays open.
  await ok.focus(); await page.keyboard.down("Enter"); await box.waitFor();
  for (let i = 0; i < 4; i++) await page.keyboard.down("Enter");
  await page.keyboard.up("Enter");
  assert.equal(await box.count(), 1, "still asked");
  // The page's own keys: new words, approve, next, another page, search.
  const at = page.url();
  for (const k of ["n", "a", "j", "1", "/"]) await page.keyboard.press(k);
  assert.equal(await page.locator("dialog.ask").count(), 1, "one question"); assert.equal(page.url(), at);
  assert.deepEqual(sent.slice(seen), [], "nothing sent");
  // A press on the box beside its words is not a no; one outside it is.
  const r = await box.boundingBox(); await page.waitForTimeout(350);
  await page.mouse.click(r.x + 8, r.y + r.height / 2); assert.equal(await box.count(), 1);
  await page.mouse.click(r.x - 20, r.y + 10); await box.waitFor({ state: "detached" });
  // Another page in the address answers no; what would be stopped has the focus on Cancel and its own word on the red key.
  const asked = page.evaluate(`askDrop("Stop kumo-1?", tr("ask.stop"))`); await box.waitFor();
  assert.deepEqual(await box.evaluate((d) => [document.activeElement.value, d.querySelector("[value=yes]").textContent, d.dataset.tone]), ["no", "Stop", "drop"]);
  await page.evaluate(() => { location.hash = "#/posting"; }); assert.equal(await asked, false);
  // Leaving the editor with unsaved edits: the question stays until it is answered; no stays, yes leaves, and nothing asks twice.
  await page.evaluate(`reel = { slug: "kumo-1", durationSec: 3, audio: {} }; edit = { slug: "kumo-1", shots: [], beats: [] }; saved = "before"; window.history.replaceState(null, "", "#/reel/kumo-1"); location.hash = "#/results"`);
  await box.waitFor(); await page.waitForTimeout(400); assert.equal(await box.count(), 1, "still asking");
  await page.keyboard.press("Escape"); await box.waitFor({ state: "detached" }); assert.match(page.url(), /#\/reel\/kumo-1$/);
  await page.evaluate(() => { location.hash = "#/results"; }); await box.waitFor(); await page.waitForTimeout(350); await box.locator("[value=yes]").click();
  await page.waitForURL(/#\/results$/); await page.evaluate(() => { location.hash = "#/posting"; }); await page.waitForURL(/#\/posting$/); await page.waitForTimeout(300);
  assert.equal(await box.count(), 0, "asked once"); await page.evaluate("reel = null; edit = null");
  // One asked in the instant after another was closed is asked too.
  const next = page.evaluate(`askYes("First?"); document.querySelector("dialog.ask[open]").close("no"); askYes("Second?")`);
  await box.waitFor(); assert.match(await box.innerText(), /Second/); await page.waitForTimeout(350); await box.locator("[value=yes]").click(); assert.equal(await next, true);
  // A field: Enter sends it, as the browser's box did.
  const said = page.evaluate(`askText("Why?")`); await box.waitFor(); await page.keyboard.type("too dark"); await page.keyboard.press("Enter");
  assert.equal(await said, "too dark");
  assert.deepEqual(sent.slice(seen).filter((p) => /consent|approve|reword/.test(p)), []); assert.deepEqual(errors, []);
  await ctx.close();
});

test("the way: after the numbers were read again every stop, both tip arrows and the box of the cow still answer", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning() });
  await page.goto(`${base}/#/guide`);
  await page.locator(".tr-panel h2").waitFor({ timeout: 30_000 });
  const again = () => page.evaluate(async () => { while (GD.asking) await new Promise((ok) => setTimeout(ok, 50)); await gdLoad(); await gdLoad(); return GD.step; });
  await page.waitForLoadState("networkidle");  // the first answers draw the page anew: a press belongs to a page that stands still
  const steps = await page.locator(".tr-st").evaluateAll((x) => x.map((b) => b.dataset.gdstep));
  assert.equal(steps.length, 5); assert.ok(steps.includes(await again()), "she stands on a stop");
  for (const s of [...steps].reverse()) {
    await page.locator(`[data-gdstep="${s}"]`).click(); assert.equal(await again(), s);
    assert.equal(await page.locator(`.tr-panel.s-${s}`).count(), 1, `the panel of ${s}`); assert.equal(await page.locator(".tr-cow").getAttribute("data-at"), s);
    for (const k of ["1", "-1"]) { const a = page.locator(`[data-gdtippage="${k}"]`); if (!await a.count()) continue; const was = await page.locator(".tr-tip p").innerText(); await a.click(); assert.notEqual(await page.locator(".tr-tip p").innerText(), was, `${s}: another tip`); }
  }
  await page.goto(`${base}/#/reels`); await page.locator("#guide .gd-next").waitFor(); await page.setViewportSize({ width: 390, height: 800 });
  await page.locator(".gd-open").click(); assert.ok(await page.locator("#guide .gd-also:visible").count() >= 1, "a phone has the related pages once the box is open"); assert.ok(await page.locator("[data-gdtip]").isVisible());
  await page.locator("[data-gdoff]").click(); await page.locator("[data-gdon]").click(); assert.equal(await page.locator(".gd-open").getAttribute("aria-expanded"), "false");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the guide leaves the reel editor alone: the player keeps its row, and the cow is back on the next page", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ width: 1440, height: 900, stubs: returning(), full: true });
  await page.goto(`${base}/#/reels`); await page.locator("#guide .gd-say").waitFor({ timeout: 30_000 });
  const look = () => page.evaluate(() => ({ cow: document.querySelector("#guide").offsetHeight, gd: getComputedStyle(document.documentElement).getPropertyValue("--gd").trim(), stage: document.querySelector(".stage").offsetHeight }));
  // What openReel does to the page (00-core.js), without a reel to load.
  await page.evaluate(() => { document.querySelector("#app").classList.remove("at-home"); document.body.classList.add("in-editor"); gdPaint(); });  // a late answer may paint her meanwhile
  const ed = await look();
  assert.deepEqual([ed.cow, ed.gd], [0, "0px"], "no cow over the editor"); assert.ok(ed.stage > 250, `the player is ${ed.stage} px high`);
  await page.evaluate(() => showHome());
  assert.ok((await look()).cow >= 40, "back in the bar at the foot of a page");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Auto on a dark computer is dark all the way, and follows the computer while the page is open", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto(`${base}/#/reels`); await page.locator("#home .pagehead").waitFor({ timeout: 30_000 });
  const look = () => page.evaluate(() => ({ theme: document.documentElement.dataset.theme, panel: getComputedStyle(document.documentElement).getPropertyValue("--panel").trim(), ink: getComputedStyle(document.documentElement).getPropertyValue("--ink").trim() }));
  const auto = await look(); assert.equal(auto.theme, "dark");
  await page.evaluate(() => { themeApply("dark"); }); assert.deepEqual(await look(), auto, "Auto is the same dark as Dark");  // 27 Dec 2026: half the page stayed light
  await page.evaluate(() => { themeApply("auto"); }); await page.emulateMedia({ colorScheme: "light" });
  await page.waitForFunction(() => document.documentElement.dataset.theme === "light"); assert.notEqual((await look()).panel, auto.panel);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("one row of tabs on every page, whole or behind one key, and one bar at the foot", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .pagehead").waitFor({ timeout: 30_000 });
  for (const at of ["posting", "words", "footage/library", "results", "accounts", "comments", "setup"]) for (const width of [1440, 1100, 800]) {
    await page.setViewportSize({ width, height: 900 }); await page.goto(`${base}/#/${at}`); await page.waitForFunction((p) => document.querySelector("header [data-page].on") && location.hash === `#/${p}` && document.querySelector("#home > .pagehead"), at); await page.waitForTimeout(150);
    const r = await page.evaluate(() => { const seen = (e) => e.getClientRects().length > 0; return {
      loose: [...document.querySelectorAll("#home > nav.tabs, #home > .itabs, #home > .footstrip, #home > .jn-bar > nav.tabs:not(.ver-pick)")].filter(seen).length,
      out: [...document.querySelectorAll("#home > .pagehead a, #home > .pagehead button")].filter((e) => seen(e) && !e.closest(".subtabs")).filter((e) => e.getBoundingClientRect().right > innerWidth + 1).map((e) => e.textContent.trim()),
      wide: document.documentElement.scrollWidth - innerWidth, bar: document.querySelector("#bar").offsetHeight }; });
    assert.deepEqual([r.loose, r.out, Math.max(0, r.wide)], [0, [], 0], `${at} at ${width} px`); assert.ok(r.bar > 30 && r.bar < 70, `the bar is ${r.bar} px at ${at}`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Today on a tablet: five whole steps in the first window, no words cut, the key beside the video", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  for (const lang of ["en", "ja"]) {
    if (await page.evaluate((l) => document.documentElement.lang !== l, lang)) await page.evaluate(() => document.querySelector("#lang").click());
    await page.waitForFunction((l) => document.documentElement.lang === l, lang); await page.locator("#home .jp-st").first().waitFor();
    for (const width of [800, 900, 1024, 1180, 1440]) {
      await page.setViewportSize({ width, height: 900 }); await page.waitForTimeout(120);
      const r = await page.evaluate(() => { const box = (e) => e.getBoundingClientRect(), key = document.querySelector("#home .rp-key"), film = document.querySelector("#home .rp-film"), bar = box(document.querySelector("#bar")).top; return {
        cut: [...document.querySelectorAll("#home .jp-st")].filter((e) => e.scrollWidth > e.clientWidth + 1 || [...e.querySelectorAll("*")].some((x) => x.getClientRects().length && box(x).right > box(e).right + 1)).map((e) => e.className),
        low: Math.max(0, Math.round(Math.max(...[...document.querySelectorAll("#home .jp-st")].map((e) => box(e).bottom)) - bar)), over: key && film ? Math.max(0, Math.round(box(key).right - box(film).left)) : 0 }; });
      assert.deepEqual(r, { cut: [], low: 0, over: 0 }, `${lang} at ${width} px`);
    }
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a message of the studio (\"Restart to use it\") covers neither the bar at the foot nor a phone's menu", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => sys.say("test", "warn", "A newer version of the studio is ready. Restart to use it.", ""));
  for (const width of [390, 800, 1440]) {
    await page.setViewportSize({ width, height: 844 }); await page.waitForTimeout(120);
    const over = await page.evaluate(() => { const m = document.querySelector(".sysmsg[data-sys=test]").getBoundingClientRect();
      return [...document.querySelectorAll("#bar, #bar > *, .topnav")].filter((e) => { const r = e.getBoundingClientRect(); return r.height && e.checkVisibility() && r.top < m.bottom && r.bottom > m.top && r.left < m.right && r.right > m.left; }).map((e) => e.id || e.className); });
    assert.deepEqual(over, [], `at ${width} px`);
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

// 28 Dec 2026, found on a new picture for the docs: the bar at the foot and every small progress bar share the class "bar",
// so the spending limits, uploads and long videos had black blocks 56 px tall, and the reel editor had none.
test("a progress bar is a thin line on a page and in the editor; only the bar at the foot is tall", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  for (const width of [390, 1440]) {
    await page.setViewportSize({ width, height: 844 });
    const high = await page.evaluate(() => { const app = document.querySelector(".app"), was = app.className, out = [];
      const add = (to) => { const d = document.createElement("div"); d.className = "bar"; d.innerHTML = "<i></i>"; to.append(d); const h = d.getBoundingClientRect().height; d.remove(); return h; };
      out.push(add(document.querySelector("#home .jp-st"))); app.classList.remove("at-home"); const box = document.createElement("div"); app.append(box); out.push(add(box)); box.remove(); app.className = was;
      return out; });
    assert.ok(high.every((h) => h > 2 && h <= 10), `at ${width} px: ${high}`);
  }
  assert.ok(await page.evaluate(() => document.querySelector("#bar").getBoundingClientRect().height) >= 40);
  assert.deepEqual(errors, []);
  await ctx.close();
});

// 27 Dec 2026, a newcomer's walk by hand: the first changed word gave a black screen, and every picture in the editor's
// library lay under a black box (the guide's page and a picture's corner badge had the same short class).
test("the editor shows the picture as soon as a word is changed, and the library shows its pictures", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/home`); await page.locator("#home .jp-st").first().waitFor({ timeout: 30_000 });
  const r = await page.evaluate(() => {
    reel = { slug: "kumo-latte", durationSec: 4, beats: [] }; edit = { slug: "kumo-latte", beats: [], shots: [{ kind: "video", assetId: 7, sec: 4, start: 0 }] }; mode = "rendered"; t = 1;
    setMode("edit"); const drawn = pv.dataset.src; reel = edit = null;
    document.body.insertAdjacentHTML("beforeend", '<div class="tile" id="probe" style="width:150px;height:190px"><div class="tr"><span>x1</span></div></div>');
    return { drawn, badge: document.querySelector("#probe .tr").getBoundingClientRect().height < 40 };
  });
  assert.deepEqual(r, { drawn: "/proxy?id=7", badge: true });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("the cow's good news never lies on Review: it waits for Today", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/review`); await page.locator("#home .rvacts").first().waitFor({ timeout: 30_000 });
  await page.evaluate(() => { document.querySelector(".gm-cheer")?.remove(); GM.v = { ...(GM.v || {}), goals: [], items: [{ id: "hat", on: "head" }], friends: [], fresh: ["hat"] }; gmCheer(GM.v); });
  assert.equal(await page.locator(".gm-cheer").count(), 0);
  await page.evaluate(() => { location.hash = "#/home"; });
  await page.locator(".gm-cheer").waitFor({ timeout: 10_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Post without a network and without a post asks one thing: where the videos should go", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = { ...returning(), "/api/posts": [], "/api/autopost": { ready: { youtube: false }, networks: ["youtube"], runs: {}, waiting: [], chrome: false, startup: {}, planning: false, checking: false, today: "2026-12-28",
    settings: { plan: { on: true, networks: [], aheadDays: 14, tiktokAheadDays: 9, tiktokPerDay: 1, hour: 9, themeDays: 3, skipStalled: true, rankByScore: true, skipSeen: true }, verify: { on: true, missingAfterH: 6 },
      catchUp: { on: true, graceH: 2 }, tidy: { on: true }, health: { on: true, warnDays: 3 }, drafts: { on: false, perDay: 2, queueDays: 14 }, learn: { steer: true, explore: 15 }, explainers: { approve: false } } } };
  const { ctx, page, errors } = await open({ stubs, full: true });
  await page.goto(`${base}/#/posting`); await page.locator("#home .st .rp-key").waitFor({ timeout: 30_000 });
  assert.deepEqual(await page.evaluate(() => [document.querySelector("#home .st .rp-key").getAttribute("href"), document.querySelectorAll("#home .p30-health, #home .po-foot").length]), ["#/accounts", 0]);
  // Somebody who posts everything by hand has no account to connect: one press opens the week, and it stays.
  await page.locator("[data-pobyhand]").click(); await page.locator("#lnWeek").waitFor();
  await page.reload(); await page.locator("#lnWeek").waitFor({ timeout: 30_000 });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("on a phone the lamp sits in the header, never on the page", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), width: 390, height: 844 });
  await page.goto(`${base}/#/home`); await page.locator("#guide .gd-open").waitFor({ timeout: 30_000 });
  assert.ok(await page.evaluate(() => document.querySelector("#guide .gd-open").getBoundingClientRect().bottom <= document.querySelector(".app > header").getBoundingClientRect().bottom + 1));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("a beginner's walk: Reject is a row of its own, help closes with the page, YouTube without its Google app opens the steps", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: returning(), full: true });
  await page.goto(`${base}/#/review`); await page.locator("#home [data-tdrej]").first().click({ timeout: 30_000 });
  const box = await page.evaluate(() => { const b = document.querySelector(".td-rej").getBoundingClientRect(), k = document.querySelector("[data-tdrej]").getBoundingClientRect(), bar = document.querySelector(".rvacts").getBoundingClientRect(); return { under: b.top >= k.bottom - 1, wide: b.width > bar.width * 0.9, key: k.height < 60 }; });
  assert.deepEqual(box, { under: true, wide: true, key: true });
  await page.evaluate(() => { palOpen("help"); location.hash = "#/accounts"; });
  await page.waitForFunction(() => page === "accounts" && !document.querySelector("#pal .palbox"), null, { timeout: 10_000 });
  await page.evaluate(() => { yt = { app: false, connected: false }; renderHome(true); });
  assert.equal(await page.evaluate(() => [...document.querySelectorAll("#home a[href='/api/youtube/connect']")].filter((a) => a.closest(".acr-row, .acr, li, article")).length), 0);
  assert.equal(await page.evaluate(async () => { await document.fonts.load("800 20px 'Dela Gothic One'", "確認"); return [...document.fonts].find((f) => f.family.includes("Dela")).weight; }), "100 900", "one weight for all: no smeared second one");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("your own words on a picture: the box and its button are whole in a small window", async (t) => {
  if (!browser) return t.skip(why);
  const board = { shots: [1, 2, 3, 4, 5].map((n) => ({ shot: n, sec: 2, lines: [{ ja: `Line ${n}` }], shows: "" })) };
  const { ctx, page, errors } = await open({ stubs: { ...returning(), "/api/reel": { slug: "kumo-latte", beats: [], shots: [1, 2, 3, 4, 5].map((n) => ({ file: `${n}.mov`, sec: 2, thumb: "", faces: 0 })) }, "/api/storyboard": board, "/api/storyboard/others": { others: [] } }, width: 1240, height: 700 });
  await page.goto(`${base}/#/review`); await page.locator("#home .rvacts").first().waitFor({ timeout: 30_000 });
  await page.locator("[data-sbshot='2']").first().click({ timeout: 10_000 });
  const seen = await page.evaluate(() => { const b = document.querySelector(".sbsay button").getBoundingClientRect(), at = document.elementFromPoint(b.x + b.width / 2, b.bottom - 3); return !!at?.closest(".sbsay button"); });
  assert.equal(seen, true, "Use these words can be pressed without scrolling");
  assert.deepEqual(errors, []);
  await ctx.close();
});
