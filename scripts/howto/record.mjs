/**
 * FILE: scripts/howto/record.mjs
 * PURPOSE: Film one how-to: press the studio's real buttons in a browser and keep every picture with its time.
 * OVERVIEW: record() plays the steps of scripts/howto/steps.mjs. A step waits for its spoken line, so picture and voice stay
 *           together. The pointer is not filmed: its way, the presses and what the camera looks at are written down, and
 *           src/howto.tsx draws them. cut() leaves out the time the computer needs.
 * DEPENDENCIES: playwright-core with the Chrome of this computer; ffmpeg
 * USAGE: scripts/howto-videos.mjs calls it
 */
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, rmSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright-core";
import qrcode from "qrcode-generator";

export const VIEW = { width: 1280, height: 620 }, SCALE = 1.5;
/** Windows holds a file it has just scanned for a moment: try again before a ten-minute film is lost. */
function keep(/** @type {string} */ file, /** @type {Buffer} */ data) {
  for (let k = 0; ; k++) try { return writeFileSync(file, data); } catch (e) { if (k > 20 || !["EBUSY", "EPERM"].includes(/** @type {any} */ (e).code)) throw e; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 25); }
}
const sleep = (/** @type {number} */ ms) => new Promise((r) => setTimeout(r, ms));

/** @param {{ film: any, lang: "en" | "ja", base: string, out: string, seconds: number[], ffmpeg: string }} o */
export async function record({ film, lang, base, out, seconds, ffmpeg }) {
  const shots = join(out, "shots"); rmSync(shots, { recursive: true, force: true }); mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  const ctx = await browser.newContext({ viewport: VIEW, deviceScaleFactor: SCALE, locale: lang === "ja" ? "ja-JP" : "en-GB", ...(process.env.TZ ? { timezoneId: process.env.TZ } : {}) });
  await ctx.addInitScript((l) => { try { localStorage.setItem("studio.lang", l); localStorage.setItem("studio.theme", "light"); localStorage.setItem("lc.guide", "off"); } catch { /* a drawn page */ }
    // The film has a cow of its own under the picture: the small one would stand on a button now and then.
    addEventListener("DOMContentLoaded", () => { const s = document.createElement("style"); s.textContent = "#guide { display: none; }"; document.head.append(s); }); }, lang);
  // The folder box shows the folders everybody has, and not this computer's own drives.
  await ctx.route("**/api/fs/roots", async (r) => { const v = await (await r.fetch()).json(); await r.fulfill({ json: film.roots ? film.roots(v, lang) : v }); });
  // The address of this computer in its own network is nobody's business: the film shows one of a home network.
  await ctx.route(/\/api\/(intake|intake\/drop|pickup)$/, async (r) => { const a = await r.fetch(); await r.fulfill({ response: a, body: (await a.text()).replace(/http:\/\/[\d.]+:\d+/g, "http://192.168.1.20:4319") }); });
  // Someone will point a phone at the square in the film: it opens the product page.
  await ctx.route("**/api/intake/qr*", async (r) => { const q = qrcode(0, "M"); q.addData("https://kensaur.us/lazycow/"); q.make(); await r.fulfill({ contentType: "image/svg+xml", body: q.createSvgTag({ cellSize: 8, margin: 16, scalable: true }) }); });
  const page = await ctx.newPage(), cdp = await ctx.newCDPSession(page);
  /** @type {{t: number, n: number}[]} */ const frames = [];
  const log = /** @type {any} */ ({ steps: [], moves: [], presses: [], looks: [] }), cuts = /** @type {number[][]} */ ([]);
  const t0 = performance.now(), wall = Date.now() / 1000, now = () => (performance.now() - t0) / 1000;
  let n = 0, cutting = false, at = { x: VIEW.width * .5, y: VIEW.height * .62 };
  await page.goto(film.start(base, lang)); await page.waitForTimeout(film.settle ?? 1800);
  const h = {
    page, lang, base, wait: (/** @type {number} */ s) => sleep(s * 1000),
    at: (/** @type {string} */ sel) => page.locator(sel).locator("visible=true").first(),
    async rect(/** @type {any} */ sel) { const l = typeof sel === "string" ? h.at(sel) : sel; for (let k = 0; ; k++) { await l.waitFor({ timeout: 15_000 }); try { await l.scrollIntoViewIfNeeded(); const r = await l.boundingBox(); if (r) return r; } catch (e) { if (k > 4) throw e; } if (k > 4) throw new Error("It is not on the page: " + sel); await sleep(200); } },  // drawn again while we scrolled: look again
    /** The camera goes to these things (null: the whole page). */
    async look(/** @type {any[]} */ ...sels) {
      if (sels[0] == null) { log.looks.push({ t: now(), box: null }); return; }
      const b = []; for (const s of sels) b.push(await h.rect(s));
      const x = Math.min(...b.map((r) => r.x)), y = Math.min(...b.map((r) => r.y));
      log.looks.push({ t: now(), box: { x, y, w: Math.max(...b.map((r) => r.x + r.width)) - x, h: Math.max(...b.map((r) => r.y + r.height)) - y } });
    },
    async point(/** @type {any} */ sel, fx = .5, fy = .5) {
      const r = await h.rect(sel), to = { x: r.x + r.width * fx, y: r.y + r.height * fy }, s = Math.min(1.1, .35 + Math.hypot(to.x - at.x, to.y - at.y) / 900);
      log.moves.push({ t: now(), s, ...to }); at = to; await page.mouse.move(to.x, to.y, { steps: 8 }); await sleep(s * 1000 + 120);
    },
    async press(/** @type {any} */ sel, fx, fy) { await h.point(sel, fx, fy); log.presses.push({ t: now() + .05, ...at }); await sleep(180); await page.mouse.click(at.x, at.y); await sleep(450); },
    async type(/** @type {any} */ sel, /** @type {string} */ text) { await h.press(sel); for (const c of text) { await page.keyboard.type(c); await sleep(70); } },
    /** Wait until the studio has nothing left to do, and this is true of its overview. */
    async idle(/** @type {(o: any) => boolean} */ ok = () => true) {
      const get = async (/** @type {string} */ p) => (await fetch(base + p)).json();
      for (let calm = 0, i = 0; calm < 3; i++) {
        if (i > 900) throw new Error("The studio did not finish.");
        await sleep(1500);
        const busy = (await get("/api/jobs")).jobs.some((/** @type {any} */ j) => ["queued", "running"].includes(j.status));
        calm = !busy && ok(await get("/api/overview")) ? calm + 1 : 0;
      }
    },
    /** What the computer needs its time for: not in the film. */
    async cut(/** @type {() => Promise<any>} */ fn) { const a = now(); cutting = true; await fn(); cutting = false; cuts.push([a, now()]); },
  };
  cdp.on("Page.screencastFrame", (f) => { if (cutting && frames.length) frames.pop(); else n++; frames.push({ t: f.metadata.timestamp ? f.metadata.timestamp - wall : now(), n }); keep(join(shots, `${String(n).padStart(5, "0")}.jpg`), Buffer.from(f.data, "base64")); cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {}); });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: VIEW.width * SCALE, maxHeight: VIEW.height * SCALE, everyNthFrame: 1 });
  const errors = /** @type {string[]} */ ([]); page.on("pageerror", (e) => errors.push(e.message));
  await sleep(500);
  for (const [i, step] of film.steps.entries()) {
    const begin = now(), before = cuts.reduce((a, [x, y]) => a + y - x, 0);
    log.steps.push({ t: begin, i });
    await step.do?.(h);
    const spent = now() - begin - (cuts.reduce((a, [x, y]) => a + y - x, 0) - before);
    await sleep(Math.max(.3, seconds[i] + .55 - spent) * 1000);
  }
  const end = now(); await cdp.send("Page.stopScreencast"); await browser.close();
  // Times without what was cut out.
  const out0 = log.steps[0].t, real = (/** @type {number} */ t) => t - cuts.reduce((a, [x, y]) => a + (t >= y ? y - x : t > x ? t - x : 0), 0), film0 = (/** @type {number} */ t) => Math.max(0, real(t) - real(out0));
  // Chrome sends a picture when something changes: every thirtieth of a second gets the newest one there was by then.
  const enc = spawn(ffmpeg, ["-v", "error", "-y", "-f", "image2pipe", "-framerate", "30", "-c:v", "mjpeg", "-i", "-", "-vf", `scale=${VIEW.width * SCALE}:${VIEW.height * SCALE},format=yuv420p`, "-c:v", "libx264", "-preset", "veryfast", "-crf", "14", "-g", "15", join(out, "screen.mp4")], { stdio: ["pipe", "inherit", "inherit"] });
  const shown = frames.map((f) => ({ n: f.n, t: film0(f.t) })), total = Math.ceil(film0(end) * 30) + 15;
  let i = 0, at1 = -1, jpg = Buffer.alloc(0);
  for (let k = 0; k < total; k++) {
    while (i + 1 < shown.length && shown[i + 1].t <= k / 30 + .001) i++;
    if (i !== at1) { jpg = readFileSync(join(shots, `${String(shown[i].n).padStart(5, "0")}.jpg`)); at1 = i; }
    if (!enc.stdin.write(jpg)) await once(enc.stdin, "drain");
  }
  enc.stdin.end();
  const [code] = await once(enc, "close"); if (code) throw new Error(`ffmpeg stopped (${code})`);
  const T = (/** @type {any[]} */ a) => a.map((x) => ({ ...x, t: film0(x.t) }));
  const data = { seconds: film0(end), steps: T(log.steps), moves: T(log.moves), presses: T(log.presses), looks: T(log.looks), cuts: cuts.map(([a]) => film0(a)), view: VIEW };
  writeFileSync(join(out, "log.json"), JSON.stringify(data));
  return { ...data, errors, frames: frames.length };
}
