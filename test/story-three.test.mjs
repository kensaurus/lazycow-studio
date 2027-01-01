/**
 * FILE: test/story-three.test.mjs
 * PURPOSE: A reel's Story in three parts (BL-051, py/studio/story_three.py): a tick beside the Story's booking, off until a
 *          person sets it, and the route passes the choice on for an Instagram Story only.
 * OVERVIEW: The route is run with made-up helpers; the panel in a real browser on an empty studio. Nothing is booked or sent.
 * USAGE: npm test (the browser part is skipped, with the reason, where no Chrome or Edge is installed)
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { postsRoutes } from "../server/routes/posts.mjs";
import { base, browser, open, quiet, reel, returning, why } from "./helpers/browser-studio.mjs";

test("the route passes the choice on, for an Instagram Story only", async () => {
  const ran = [];
  const handle = postsRoutes({ body: async (r) => r.body, reviewRows: async () => [{ slug: "story-cup", status: "approved" }], jobView: (j) => j,
    startTask: (slug, kind, args) => { ran.push(args); return {}; }, send: (res, code, out) => { res.code = code; res.out = out; } });
  const post = async (body) => { const res = {}; await handle({ method: "POST", body }, res, new URL("http://x/api/publish")); return res.code; };
  assert.equal(await post({ slug: "cup", network: "instagram-story", three: true }), 200);
  assert.equal(await post({ slug: "cup", network: "instagram-story", three: false }), 200);
  assert.equal(await post({ slug: "cup", network: "instagram-story" }), 200);
  assert.equal(await post({ slug: "cup", network: "bluesky" }), 200);
  assert.deepEqual(ran.map((a) => a.slice(3)), [["--three", "on"], ["--three", "off"], [], []]);
  assert.equal(await post({ slug: "cup", network: "bluesky", three: true }), 400);
});

const channels = (sec) => ({ slug: "cup", channels: [{ name: "instagram", dir: "C:\\d", post: "A cup.", files: [], videos: [{ file: "cup.mp4", w: 1080, h: 1920, fps: 30, sec, mb: 9 }] }] });
for (const [sec, can] of [[20, true], [58, false]]) {
  test(`the Story's panel has the tick, off at first${can ? ", and sends what was chosen" : "; a reel of 58 seconds cannot have it, and it says why"}`, async (t) => {
    if (!browser) return t.skip(why);
    const stubs = { ...returning(), "/api/reel": channels(sec), "/api/connections": { "instagram-story": { name: "Instagram Stories", connected: true, account: "@cafe", canSchedule: false } },
      "/api/channels": { channels: [{ id: "instagram", name: "Instagram", files: [{ aspect: "9x16" }], maxSec: 180 }] } };
    stubs["/api/overview"] = { ...stubs["/api/overview"], reels: [reel("cup", "approved")] };
    const { ctx, page, errors } = await open({ stubs, full: true }), sent = [];
    await ctx.route("**/api/publish", (r) => { sent.push(r.request().postDataJSON()); return r.fulfill({ json: { slug: "post-cup-instagram-story", status: "running" } }); });
    await page.goto(`${base}/#/posting`); await quiet(page);
    await page.evaluate(() => openDrawer("cup", "instagram-story"));
    const tick = page.locator("#dThree"); await tick.waitFor({ timeout: 20_000 });
    assert.equal(await tick.isChecked(), false);
    assert.equal(await tick.isDisabled(), !can);
    assert.match(await page.locator(".dpub .why").getAttribute("aria-label"), can ? /go out together/ : /54 seconds at most/);
    const go = async () => { await page.locator('[data-dpub="at"]').click(); await page.locator('dialog.ask button[value="yes"]').press("Enter"); await page.waitForFunction(() => !document.querySelector("dialog.ask"), null, { timeout: 10_000 }); };
    if (can) { await tick.check(); await page.evaluate(() => paintDrawer()); assert.equal(await tick.isChecked(), true, "a redraw keeps it"); }
    await go();
    assert.equal(sent[0]?.three, can);
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}
