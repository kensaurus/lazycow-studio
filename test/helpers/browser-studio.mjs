/**
 * FILE: test/helpers/browser-studio.mjs
 * PURPOSE: The real server on an empty studio (no Python, look-only) and a headless Chrome or Edge, for the browser tests.
 * OVERVIEW: Importing it starts both before the file's tests and stops them after. `browser`, `base`, `home` and `why` are live:
 *           read them inside a test. What Python would answer is stubbed, every write is refused, so nothing is made,
 *           booked or sent.
 * NOTES: Three files use it (browser, browser-answers, browser-keys), each with a studio of its own on a free port, so
 *        they run side by side: in one file they were the slowest part of every check (29 Dec 2026).
 */
import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before } from "node:test";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";
import { freePort } from "./free-port.mjs";
import { started } from "./started.mjs";

const SERVER = fileURLToPath(new URL("../../server/review.mjs", import.meta.url));
let child, data;
export let browser, base, home, why = "";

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
export const refresh = async (page) => { await page.locator("#moreBtn").click(); await page.locator('#moreMenu [data-moreact="sync"]').click(); };
export const reel = (slug, status) => ({ slug, title: slug, hookText: slug, theme: "cafe", house: false, seconds: 15, clips: 5, type: "reel", rendered: true, updated: "2026-12-01T00:00:00Z", status, checks: [], faces: 0, channels: 0, notes: "" });
export const problem = (id) => ({ id, level: "red", title: `Cafe Kumo: ${id}`, detail: "It did not finish.", fix: { label: "See the log", href: "#/log" }, dismissable: true, first: new Date().toISOString() });
/** A page on this studio. `stubs`: {"/api/path": answer}, changed by the test as it goes. */
const asking = new WeakMap();
/** The page has what it asked for: nothing under way for `ms`. On a busy computer that takes longer than any fixed wait, and what comes
 *  late draws the page once more, under the test's hands. */
export async function quiet(/** @type {any} */ page, ms = 800, most = 25_000) {
  const end = Date.now() + most; let since = Date.now();
  while (Date.now() < end && Date.now() - since < ms) {
    if (asking.get(page)?.size) since = Date.now();
    // An answer that arrived is not yet drawn on a slow computer: a page still busy with it is not quiet.
    const busy = Date.now(); await page.evaluate(() => new Promise((ok) => requestIdleCallback(ok, { timeout: 5000 })));
    if (Date.now() - busy > 250) since = Date.now(); else await page.waitForTimeout(50);
  }
}
export async function open({ width = 1440, height = 900, stubs = {}, seen = true, full = false } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, reducedMotion: "reduce" });
  if (seen) await ctx.addInitScript(() => localStorage.setItem("lc.wz.seen", "1"));
  if (full) { await ctx.addInitScript(() => localStorage.setItem("lc.ui.level", "full")); stubs = { ...stubs, "/api/ui": { level: "full", usage: {} } }; }
  const page = await ctx.newPage(), errors = [];
  // STUDIO_TEST_SLOW=4: a browser four times slower, to find a test that only passes on a fast computer.
  if (Number(process.env.STUDIO_TEST_SLOW) > 1) await (await ctx.newCDPSession(page)).send("Emulation.setCPUThrottlingRate", { rate: Number(process.env.STUDIO_TEST_SLOW) });
  page.on("pageerror", (e) => errors.push(e.message));
  const out = new Set(); asking.set(page, out);
  page.on("request", (r) => { const p = new URL(r.url()).pathname; if (p.startsWith("/api/") && p !== "/api/events") out.add(r); });
  for (const over of /** @type {("requestfinished" | "requestfailed")[]} */ (["requestfinished", "requestfailed"])) page.on(over, (r) => out.delete(r));
  await ctx.route("**/api/**", (r) => {
    const path = new URL(r.request().url()).pathname;
    if (r.request().method() !== "GET") return r.fulfill({ status: 403, json: { error: "read only", code: "forbidden" } });
    return path in stubs ? r.fulfill({ json: stubs[path] }) : r.continue();
  });
  return { ctx, page, errors };
}
export const empty = () => ({
  "/api/overview": { reels: [], library: { total: 0, videos: 0, photos: 0 }, filmNext: [] }, "/api/posts": [], "/api/youtube": { connected: false }, "/api/connections": {},
  "/api/themes": {}, "/api/problems": { items: [] },
});
export const returning = () => ({
  ...empty(),
  "/api/overview": { reels: [reel("kumo-morning", "approved"), reel("kumo-latte", "rendered")], library: { total: 40, videos: 30, photos: 10, here: 40, usable: 30 }, filmNext: [] },
  "/api/posts": [{ id: 1, slug: "kumo-morning", network: "youtube", status: "posted", at: "2026-12-01T19:00:00+09:00", url: "" }],
  "/api/loop": { drafts: { on: false, perDay: 2, today: 0 }, learn: { steer: true, explore: 30, paused: { looks: [] } }, lesson: null },
  "/api/problems": { items: [problem("a"), problem("b")] },
});

export const desk = () => ({
  ...returning(),
  "/api/overview": { ...returning()["/api/overview"], reels: ["one", "two", "three", "four", "five"].map((s) => ({ ...reel(`kumo-${s}`, "approved"), hook: `C:/r/kumo-${s}/hook.jpg` })) },
  "/api/posts": [
    { id: 1, slug: "kumo-one", network: "youtube", status: "posted", at: "2026-12-01T19:00:00+09:00", url: "" },
    { id: 2, slug: "kumo-one", network: "instagram-story", status: "posted", at: "2026-12-02T19:00:00+09:00", url: "" },
    { id: 3, slug: "kumo-two", network: "youtube", status: "scheduled", at: new Date(Date.now() + 864e5).toISOString(), url: "" },
  ],
});

/** The desk, one video at a time: the third way to look at Videos (the wall is the first). */
export const deskView = (page) => page.addInitScript(() => localStorage.setItem("lc.reels.view", "desk"));
