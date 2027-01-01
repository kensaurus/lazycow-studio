/**
 * FILE: test/otio-route.test.mjs
 * PURPOSE: GET /api/reel/otio sends a finished reel as a file named after it, for another editor (py/studio/otio.py makes it).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { reelsRoutes } from "../server/routes/reels.mjs";

test("the reel comes as a .otio file, and a name that is none is refused before Python is asked", async () => {
  const asked = [], sent = [];
  const routes = reelsRoutes({ ask: async (/** @type {any} */ q) => { asked.push(q); return { OTIO_SCHEMA: "Timeline.1", name: "朝のパン" }; }, send: (/** @type {any} */ _r, /** @type {number} */ code, /** @type {any} */ b) => sent.push([code, b.code]) });
  const res = { head: /** @type {any} */ (null), text: "", writeHead(/** @type {number} */ code, /** @type {any} */ h) { this.head = { code, ...h }; }, end(/** @type {string} */ t) { this.text = t; } };
  assert.equal(await routes({ method: "GET" }, res, new URL("http://x/api/reel/otio?slug=bread-1230")), true);
  assert.deepEqual(asked, [{ cmd: "otio", slug: "bread-1230" }]);
  assert.equal(res.head.code, 200); assert.equal(res.head["content-disposition"], 'attachment; filename="bread-1230.otio"');
  assert.equal(JSON.parse(res.text).name, "朝のパン");
  await routes({ method: "GET" }, res, new URL("http://x/api/reel/otio?slug=../a%22b"));
  assert.deepEqual(sent, [[400, "bad_input"]]); assert.equal(asked.length, 1);
});
