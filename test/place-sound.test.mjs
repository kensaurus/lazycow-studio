/**
 * FILE: test/place-sound.test.mjs
 * PURPOSE: The quiet sound of the place under a reel's cuts (BL-010, py/studio/sound.py ambience) can be switched on the
 *          page's sound panel, over the API and by the MCP tool; switching it is a change of sound, not of the picture.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url))).replace(/\r\n/g, "\n");
const grab = (rx, what) => { const m = rx.exec(html); assert.ok(m, what); return m[0]; };

test("a switch of the place's sound keeps the rendered picture and wakes Apply", () => {
  const code = [grab(/const isDirty = .*;/, "isDirty"), grab(/const pictureDirty = \(\) => \{[\s\S]*?\n\};/, "pictureDirty"),
    grab(/const soundKey = .*;/, "soundKey"), grab(/function soundDirty\(\) .*\}/, "soundDirty")].join("\n");
  const page = new Function("edit", "saved", `${code}\nreturn { picture: pictureDirty(), sound: soundDirty() };`);
  const reel = { slug: "a", music: "auto", sfx: true, keep: { seed: 1 }, shots: [{ src: "a.mp4", sec: 2 }] };
  const was = JSON.stringify(reel);
  assert.deepEqual(page({ ...reel, keep: { seed: 1, ambience: true } }, was), { picture: false, sound: true });
  assert.deepEqual(page({ ...reel, keep: { seed: 1, ambience: false } }, was), { picture: false, sound: false }, "on and off again: nothing to apply");
  assert.deepEqual(page({ ...reel, keep: { seed: 2 } }, was), { picture: true, sound: false });
});

test("the panel has the switch in English and Japanese, and a save keeps it", () => {
  assert.match(html, /id="placeSound"/);
  assert.match(html, /"stabilize", "ambience"\]\.filter\(\(k\) => k in spec\)/, "the editor carries it");
  for (const key of ["et.ambon", "et.amboff", "et.amb.d"]) assert.equal([...html.matchAll(new RegExp(`"${key.replace(/\./g, "\\.")}": "`, "g"))].length, 2, key);
});

test("POST /api/remix takes ambience, checks it, and changes the reel before the sound is made again", () => {
  const route = serverSource().split('url.pathname === "/api/remix"')[1].slice(0, 900);
  assert.match(route, /typeof b\.ambience !== "boolean"\) return send\(res, 400/);
  assert.match(route, /if \(b\.ambience !== undefined\) await ask\(\{ cmd: "place_sound", slug: b\.slug, on: b\.ambience \}\);\s*return send\(res, 200, jobView\(startRender\(b\.slug, "remix"\)\)\);/);
  const spec = readFileSync(new URL("../docs/openapi.yaml", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  assert.match(spec.split("  /api/remix:\n")[1].slice(0, 900), /ambience: \{ type: boolean/);
});
