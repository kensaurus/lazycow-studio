/**
 * FILE: test/gphotos-port.test.mjs
 * PURPOSE: The Google Photos sign-in of a studio on another port comes back to that studio (server/routes/footage.mjs; BL-001).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { footageRoutes } from "../server/routes/footage.mjs";

test("the sign-in is asked for with the studio's own port", async () => {
  const asked = [], sent = [];
  const handle = footageRoutes({ PORT: 4321, pyResult: async (args) => { asked.push(args); return { url: "https://accounts.google.com/x" }; } });
  const done = await handle({ method: "GET" }, { writeHead: (...a) => sent.push(a), end() {} }, new URL("http://127.0.0.1:4321/api/gphotos/connect"));
  assert.equal(done, true);
  assert.deepEqual(asked, [["gphotos", "auth-url", "--port", "4321"]]);
  assert.deepEqual(sent, [[302, { location: "https://accounts.google.com/x" }]]);
});
