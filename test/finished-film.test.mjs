/**
 * FILE: test/finished-film.test.mjs
 * PURPOSE: A film made in another editor on the page (server/ui/js/75-finished.js): cutting its words into parts at the
 *   moment the film stands, joining them again, and the ways in and out of the studio (server/routes/explainers.mjs).
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { explainersRoutes } from "../server/routes/explainers.mjs";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
// eslint-disable-next-line no-new-func
const ff = new Function(`${["exeTimes", "ffCut", "ffDrop"].map(body).join("\n")}\nreturn { ffCut, ffDrop };`)();
const parts = [{ kind: "shown", sec: 5, ja: "one" }, { kind: "shown", sec: 7, ja: "two", src: "lib:4" }];
const total = (s) => Math.round(s.reduce((n, x) => n + x.sec, 0) * 100) / 100;

test("new words from here: the part that runs there is cut, and the film stays as long", () => {
  const got = ff.ffCut(parts, 8.25);
  assert.equal(got.at, 2);
  assert.deepEqual(got.scenes.map((s) => [s.sec, s.ja]), [[5, "one"], [3.25, "two"], [3.75, ""]]);
  assert.equal(got.scenes[1].src, "lib:4"); assert.equal(parts.length, 2, "the script itself is not touched");
  for (const t of [0, 0.1, 5.1, 11.95, 40]) assert.equal(ff.ffCut(parts, t), null, `at ${t} there is nothing to cut`);
});

test("a part taken out leaves its time to its neighbour, and the last one stays", () => {
  assert.deepEqual(ff.ffDrop(parts, 1), [{ kind: "shown", sec: 12, ja: "one" }]);
  assert.deepEqual(ff.ffDrop(parts, 0).map((s) => [s.sec, s.ja]), [[12, "two"]]);
  assert.equal(total(ff.ffDrop(ff.ffCut(parts, 2).scenes, 1)), 12);
  assert.equal(ff.ffDrop([parts[0]], 0).length, 1);
});

async function call(method, path, { json, ask = async () => ({}), room = () => {} } = {}) {
  let sent; const files = [];
  const handle = explainersRoutes({ DATA: "D:/none", ask, jobs: new Map(), startRender() {}, startTask() {}, jobView() {}, body: async () => json || {}, dropUpload: async () => {},
    send: (_, status, data) => { sent = { status, data }; }, sendFile: (_q, _r, p) => files.push(p.replace(/\\/g, "/")), diskGuard: room });
  await handle({ method, headers: {} }, {}, new URL(`http://studio${path}`));
  return { ...sent, files };
}

test("only a film the studio took in is played", async () => {
  assert.deepEqual((await call("GET", "/api/explainers/film?file=0123456789abcdef.mp4")).files, ["D:/none/films/0123456789abcdef.mp4"]);
  for (const bad of ["", "../keys.json", "0123456789abcdef.json", "a/0123456789abcdef.mp4"]) { const r = await call("GET", `/api/explainers/film?file=${encodeURIComponent(bad)}`); assert.equal(r.status, 400, bad); assert.equal(r.files.length, 0); }
});

test("what cannot be taken in is said in words", async () => {
  assert.match((await call("POST", "/api/explainers/film", { json: {} })).data.error, /\{path\}/);
  assert.match((await call("POST", "/api/explainers/film?name=notes.txt")).data.error, /MP4/);
  const full = await call("POST", "/api/explainers/film?name=a.mp4", { room() { throw Object.assign(new Error("Only 1 GB free"), { status: 507 }); } });
  assert.deepEqual([full.status, full.data.error], [507, "Only 1 GB free"]);
  const no = await call("POST", "/api/explainers/film", { json: { path: "C:/a.mp4" }, ask: async () => { throw new Error("ValueError: a.mp4 is not a video this computer can read (finished.py:90)"); } });
  assert.deepEqual([no.status, no.data.error], [400, "a.mp4 is not a video this computer can read"]);
});
