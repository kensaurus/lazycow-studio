/**
 * FILE: test/happenings-keep.test.mjs
 * PURPOSE: What the addresses for a reel about one event and for cameras that delete their films let through, and what
 *          they turn away before Python is asked. (The work itself: py/tests/test_happening.py, test_keep.py.)
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { editorRoutes } from "../server/routes/editor.mjs";
import { footageRoutes } from "../server/routes/footage.mjs";

/** One request to a set of routes: what they answered, and what they asked of the rest of the studio. */
async function call(routes, method, path, sent, more = {}) {
  const did = [], out = {};
  const use = {
    send: (_, status, data) => { Object.assign(out, { status, data }); return true; }, body: async () => sent, diskGuard: () => did.push("disk"),
    startRender: (slug) => { did.push(`render ${slug}`); return { slug, status: "queued" }; }, jobView: (j) => j,
    askWorker: async (q) => { did.push(q); return q.cmd === "happening_make" ? { slug: "day-1" } : { happenings: [] }; },
    pyResult: async (args) => { did.push(args); return { ok: true }; }, startWatch: () => did.push("watch"), ...more,
  };
  const handler = routes(use), url = new URL(path, "http://127.0.0.1");
  await (typeof handler === "function" ? handler : handler.answer)({ method, headers: {} }, {}, url);
  return { ...out, did };
}

test("a reel about one event is planned from what was sent, and rendered unless told not to", async () => {
  const reel = { slug: "day-1", title: { en: "One burned." }, clips: [{ id: 1 }] };
  const a = await call(editorRoutes, "POST", "/api/happenings", reel);
  assert.deepEqual(a.did, ["disk", { cmd: "happening_make", reel }, "render day-1"]);
  const b = await call(editorRoutes, "POST", "/api/happenings", { ...reel, render: false });
  assert.deepEqual(b.did, [{ cmd: "happening_make", reel }]);
  assert.equal(b.data.job, null);
  assert.equal((await call(editorRoutes, "POST", "/api/happenings", { ...reel, slug: "../../x" })).status, 400);
});

test("the days are asked for within limits", async () => {
  const r = await call(editorRoutes, "GET", "/api/happenings?where=2026-10-31&limit=1&each=400&people=1");
  assert.deepEqual(r.did, [{ cmd: "happenings", limit: 1, each: 400, people: true, where: "2026-10-31" }]);
  for (const q of ["limit=0", "limit=9999", "each=x"]) assert.equal((await call(editorRoutes, "GET", `/api/happenings?${q}`)).status, 400, q);
});

test("a camera to copy from: the folder never reads as an option, and the first look starts at once", async () => {
  const ok = await call(footageRoutes, "POST", "/api/sources/keep", { from: " me@pi:~/films ", label: "Sky\ncamera", match: "*.mp4", skipStart: 6 });
  assert.deepEqual(ok.did, [["keep", "add", "me@pi:~/films", "--label=Sky camera", "--match=*.mp4", "--skip-start=6"], "watch"]);
  const agent = await call(footageRoutes, "POST", "/api/sources/keep", { from: "D:/films", local: true });
  assert.deepEqual(agent.did[0], ["keep", "add", "D:/films", "--local"]);
  for (const from of ["", "-oProxyCommand=calc", "x".repeat(601), 5, undefined, "\\\\server\\share", "\\??\\UNC\\server\\share", " //server/share"]) {
    const no = await call(footageRoutes, "POST", "/api/sources/keep", { from });
    assert.equal(no.status, 400, String(from)); assert.deepEqual(no.did, []);
  }
  const refused = await call(footageRoutes, "POST", "/api/sources/keep", { from: "me@pi:~/x" }, { pyResult: async () => { throw new Error("That computer is not known yet."); } });
  assert.deepEqual([refused.status, refused.data.error, refused.did], [400, "That computer is not known yet.", []]);
});

test("copying stops by the place's id only", async () => {
  assert.deepEqual((await call(footageRoutes, "POST", "/api/sources/keep/remove", { id: "sky-camera" })).did, [["keep", "remove", "sky-camera"]]);
  assert.equal((await call(footageRoutes, "POST", "/api/sources/keep/remove", { id: "--all" })).status, 400);
});

test("a day's folder reads as the day and its own words, and an odd name stays readable", () => {
  const src = readFileSync(new URL("../server/ui/js/48-happened.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const at = src.indexOf("const hapWhen = "), when = new Function("lang", `${src.slice(at, src.indexOf("\n};", at) + 3)}\nreturn hapWhen;`);
  assert.equal(when("en")("20260815-lake-trip"), "15 Aug 2026 · lake trip");
  assert.equal(when("en")("2026-11-08"), "8 Nov 2026");
  assert.match(when("ja")("20261108"), /2026年11月8日/);
  assert.equal(when("en")("sky-camera"), "sky camera");
  assert.equal(when("en")("202610- phone"), "202610 phone");
  assert.equal(when("en")("20261999"), "20261999");
});
