/**
 * FILE: test/browser-posts.test.mjs
 * PURPOSE: The Post page in a real browser: the address of the bookings for a calendar app, and what the post panel says before it books.
 * USAGE: npm test (skipped, with the reason, where no Chrome or Edge is installed). The studio it opens: test/helpers/browser-studio.mjs
 * NOTES: SHOTS=<folder> also saves a picture of each panel, to look at by eye.
 */
import assert from "node:assert/strict";
import { join } from "node:path";
import { test } from "node:test";
import { base, browser, desk, open, quiet, reel, why } from "./helpers/browser-studio.mjs";

const shot = (page, name) => (process.env.SHOTS ? page.screenshot({ path: join(process.env.SHOTS, `${name}.png`) }) : null);

test("In my calendar: one press makes the address, another ends it", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page, errors } = await open({ stubs: { ...desk(), "/api/posts/calendar": { on: false, made: null } } });
  const asked = [];
  await page.route("**/api/posts/calendar", (r) => {
    if (r.request().method() === "GET") return r.fallback();
    const b = r.request().postDataJSON(); asked.push(b);
    return r.fulfill({ json: b.on ? { on: true, made: "2027-01-01T03:00:00.000Z", url: `http://127.0.0.1:4317/calendar/${"k".repeat(43)}.ics` } : { on: false, made: null } });
  });
  await page.goto(`${base}/#/posting`);
  await page.locator("#calOpen").waitFor({ timeout: 30_000 }); await quiet(page);
  await page.locator("#calOpen").click();
  const box = page.getByRole("dialog", { name: "In my calendar" });
  assert.match(await box.locator('a[href*="/api/posts/ics?all=1"]').getAttribute("href"), /lang=en/);
  await shot(page, "cal-1");
  await box.getByRole("button", { name: "Make an address" }).click();
  await box.locator("#calUrl").waitFor();
  assert.match(await box.locator("#calUrl").inputValue(), /\/calendar\/k{43}\.ics$/);
  assert.deepEqual(asked, [{ on: true, lang: "en" }]);
  await shot(page, "cal-2");
  await box.getByRole("button", { name: "End it" }).click();
  await box.getByRole("button", { name: "Make an address" }).waitFor();
  assert.deepEqual(asked.at(-1), { on: false, lang: "en" });
  await page.keyboard.press("Escape");
  assert.equal(await box.count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("Review counts an explainer's scenes, and a reel's clips", async (t) => {
  if (!browser) return t.skip(why);
  const stubs = desk(), reels = [{ ...reel("kumo-why", "rendered"), type: "explainer", clips: 6, seconds: 31 }, { ...reel("kumo-latte", "rendered"), clips: 5 }];
  stubs["/api/overview"] = { ...stubs["/api/overview"], reels };
  const { ctx, page } = await open({ stubs });
  await page.goto(`${base}/#/review`);
  await page.locator("#home").getByText("31 s · 6 scenes").first().waitFor({ state: "attached", timeout: 30_000 });
  await page.locator("#home").getByText("15 s · 5 clips").first().waitFor({ state: "attached" });
  await ctx.close();
});

test("The post panel says what does not fit, and the question names the account and says it again", async (t) => {
  if (!browser) return t.skip(why);
  const ch = (name, post) => ({ name, label: name, dir: `C:/r/kumo-three/${name}`, files: ["a.mp4"], videos: [{ file: "a.mp4", w: 1080, h: 1920, fps: 30, sec: 20, mb: 9 }], post });
  const checks = [{ id: "long", ok: true, n: 20, max: 180, say: "" }, { id: "words", ok: false, n: 320, max: 300, say: "x" }];
  const stubs = { ...desk(), "/api/reel": { slug: "kumo-three", shots: [], channels: [ch("bluesky", "Bread at eight")] },
    "/api/connections": { bluesky: { name: "Bluesky", how: "", fields: [], connected: true, account: "@cafekumo.example", canSchedule: false } },
    "/api/posts/fits": { slug: "kumo-three", network: "bluesky", name: "Bluesky", ok: false, checks, read: "2027-01-01", from: ["https://example.com/limits"] } };
  const { ctx, page, errors } = await open({ stubs, full: true });
  const sent = []; page.on("request", (r) => { if (r.method() === "POST" && r.url().includes("/api/publish")) sent.push(r.postDataJSON()); });
  await page.goto(`${base}/#/posting`); await quiet(page);
  await page.evaluate(() => globalThis.eval('openDrawer("kumo-three", "bluesky")'));
  const fit = page.locator("#dFit");
  await fit.getByText("The text counts 320 letters and Bluesky takes 300. Make it 20 shorter.").waitFor({ timeout: 30_000 });
  await fit.getByText("20/180 s").waitFor();
  assert.match(await fit.getByRole("link", { name: /Where your files go/ }).getAttribute("href"), /docs\/privacy\.md$/);
  await shot(page, "fit-1");
  await page.locator('[data-dpub="now"]').click();
  const ask = page.locator(".ask");
  await ask.waitFor();
  const text = await ask.innerText();
  assert.match(await page.locator('#dFit a[href="https://example.com/limits"]').textContent(), /Bluesky's page, read 2027-01-01/, "where the numbers come from");
  assert.match(text, /Bluesky \(@cafekumo\.example\)/); assert.match(text, /Make it 20 shorter/);
  await shot(page, "fit-2");
  await page.keyboard.press("Escape");
  await ask.waitFor({ state: "detached" });
  assert.deepEqual(sent, [], "No sends nothing");
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("A reel cut from clips has a file for another editor beside its downloads; a drawn video has none", async (t) => {
  if (!browser) return t.skip(why);
  const { ctx, page } = await open({ stubs: desk() });
  await page.goto(`${base}/#/posting`); await quiet(page);
  const html = (/** @type {any} */ shot) => page.evaluate(`(() => { const had = reel; reel = { slug: "kumo-one", durationSec: 9, channels: [], shots: [${JSON.stringify(shot)}] }; try { return renderExports(); } finally { reel = had; } })()`);
  const cut = await html({ sec: 2, timelineStart: 0 });
  assert.match(cut, /href="\/api\/reel\/otio\?slug=kumo-one" download="kumo-one\.otio"/); assert.match(cut, /For another editor \(\.otio\)/);
  assert.doesNotMatch(await html({ sec: 2 }), /otio/);
  await ctx.close();
});
