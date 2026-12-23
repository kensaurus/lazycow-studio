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
  let log = "";
  child = spawn(process.execPath, [SERVER], { env, stdio: ["ignore", "pipe", "pipe"] });
  await new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error(`review.mjs did not start: ${log}`)), 30_000);
    child.stdout.on("data", (c) => { log += c; if (log.includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(); } });
    child.stderr.on("data", (c) => { log += c; });
    child.on("exit", (code) => { clearTimeout(t); fail(new Error(`review.mjs exited ${code}: ${log}`)); });
  });
  base = `http://127.0.0.1:${port}`;
});
after(async () => {
  await browser?.close();
  if (child && child.exitCode === null) { const gone = new Promise((ok) => child.once("exit", ok)); child.kill(); await gone; }
  for (const d of [home, data]) if (d) rmSync(d, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
});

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
  assert.equal(await page.locator("#home .lpa, #home #hmNeeds").count(), 0, "one thing to do, not the whole studio");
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
    await page.click("#newsBtn");
    const seen = await page.evaluate(() => { const r = document.querySelector("#newsPanel").getBoundingClientRect(); return { top: !!document.elementFromPoint(r.left + r.width / 2, r.top + Math.min(40, r.height / 2))?.closest("#newsPanel"), inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 }; });
    assert.deepEqual(seen, { top: true, inside: true }, `at ${width} px`);
    await page.keyboard.press("Escape");
    assert.deepEqual(await page.evaluate(() => [document.querySelector("#newsPanel").hidden, document.querySelector("#newsBtn").getAttribute("aria-expanded"), document.activeElement.id]), [true, "false", "newsBtn"]);
    await ctx.close();
  }
});

test("a tip does not stay over the page after a click", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: returning() });
  await page.goto(`${base}/#/home`); await page.locator("#home .hm-grid").waitFor({ timeout: 30_000 });
  const gear = page.locator(".topnav [data-page=accounts], .topnav [data-page=keys]").first(), box = await gear.boundingBox();
  const shown = () => page.evaluate(() => typeof tipFor !== "undefined" && !!tipFor);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 4 });
  await page.waitForFunction(() => !!tipFor, null, { timeout: 5000 });  // a real hover still gets its tip
  await page.mouse.down(); await page.mouse.up();
  await page.mouse.move(box.x + box.width / 2 + 1, box.y + box.height / 2);  // the hand trembles; the pointer has not left
  await page.waitForTimeout(1200);
  assert.equal(await shown(), false);
  await ctx.close();
});

test("Today: the loop first (what needs you first on a phone), and one number for what needs you", async (t) => {
  if (!browser) return t.skip(why);
  for (const width of [1440, 390]) {
    const stubs = returning(), { ctx, page, errors } = await open({ width, stubs });
    await page.goto(`${base}/#/home`); await page.locator("#home .lpa").waitFor({ timeout: 30_000 });
    const top = (s) => page.evaluate((q) => document.querySelector(q).getBoundingClientRect().top, s);
    assert.equal(await top("#home .lpa") < await top("#home .hm-grid"), width > 700, `order at ${width} px`);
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
