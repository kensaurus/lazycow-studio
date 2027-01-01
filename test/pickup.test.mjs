/**
 * FILE: test/pickup.test.mjs
 * PURPOSE: Send a reel to your phone (server/pickup.mjs, BL-239): one file under a secret link, private network only,
 *          the words and the file on the page, closed on demand.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:net";

// Never the studio's own pickup port, and one that is free now: another program may hold any fixed one.
const PORT = await new Promise((ok) => { const s = createServer().listen(0, "127.0.0.1", () => { const { port } = /** @type {import("node:net").AddressInfo} */ (s.address()); s.close(() => ok(port)); }); });
process.env.STUDIO_PICKUP_PORT = String(PORT);
const { openPickup, closePickup, pickupState, pickupPage } = await import("../server/pickup.mjs");

test("a reel handed to a phone is served under its secret link only, with its words, until it is closed", async () => {
  const dir = mkdtempSync(join(tmpdir(), "pickup-"));
  const file = join(dir, "reel_tiktok.mp4");
  writeFileSync(file, Buffer.from("not really a video"));
  const st = await openPickup({ file, title: "夜は暗い", text: "星が見える。 #星空", network: "TikTok", host: "127.0.0.1" });
  try {
    assert.equal(st.open, true);
    assert.match(st.url, new RegExp(`^http://127\\.0\\.0\\.1:${PORT}/p/[A-Za-z0-9_-]{16}/$`));
    const page = await (await fetch(st.url)).text();
    assert.match(page, /星が見える。 #星空/);
    assert.match(page, /TikTok/);
    assert.match(page, /execCommand\("copy"\)/, "copying works on a page without https");
    assert.doesNotMatch(page, /clipboard\.writeText/);
    assert.match(page, /press Share, then Save Video/);
    const got = await fetch(st.url + "file");
    assert.equal(got.status, 200);
    assert.match(got.headers.get("content-disposition"), /reel_tiktok\.mp4/);
    assert.equal(await got.text(), "not really a video");
    assert.equal((await fetch(st.url.replace(/\/p\/[^/]+\//, "/p/wrongwrongwrong1/"))).status, 404);
  } finally { closePickup(); }
  assert.equal(pickupState().open, false);
  await assert.rejects(fetch(st.url), "closed");
  assert.match(pickupPage({ text: "<script>x</script>" }), /&lt;script&gt;/, "the words are escaped");
});
