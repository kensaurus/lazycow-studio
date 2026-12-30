/* A drawn scene (src/drawn.tsx): the drawing, the checks and the page know the same names, or a scene that passes the check
   would be an empty picture. */
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const names = JSON.parse(read("shared/drawings.json")), src = read("src/drawn.tsx"), words = read("server/ui/js/01-i18n.js");
const keysOf = (name) => {
  const body = new RegExp(`export const ${name}[^=]*= (\\{[\\s\\S]*?\\n\\}|\\{[^\\n]*\\}|\\[[^\\]]*\\])`).exec(src)?.[1];
  assert.ok(body, `src/drawn.tsx has no ${name}`);
  return body;
};

const skies = /const SKY\b[\s\S]*?\n\};/.exec(src)?.[0] || "";

test("every thing, sky and ground on the list has a drawing", () => {
  for (const [list, code] of [[Object.keys(names.things), keysOf("THINGS")], [names.skies, skies], [names.grounds, keysOf("GROUNDS")], [names.weathers, keysOf("WEATHERS")]])
    for (const n of list) assert.match(code, new RegExp(`\\b${n}\\b`), n);
});

test("every name a person picks from has words in both languages", () => {
  for (const [id, w] of Object.entries(names.things)) assert.ok(w.en && w.ja, id);
  for (const n of [...names.skies, ...names.grounds, ...names.weathers, ...names.motions].filter((x) => x !== "none"))
    assert.equal(words.match(new RegExp(`"exe\\.d\\.${n}":`, "g"))?.length, 2, `exe.d.${n}`);
});

test("the preview draws with the film's own code, and an old preview still is not shown for a changed script", async () => {
  const { drawingScript, sheetIsOld } = await import("../server/routes/explainers.mjs");
  const js = await drawingScript(), kit = new Function(`${js}; return LazycowDrawn;`)();
  assert.deepEqual(Object.keys(kit.THINGS).sort(), Object.keys(names.things).sort());
  assert.equal(kit.placed({ is: "mug", x: 10, y: 50, to: { x: 90, y: 50, by: 1, from: 0 } }, 1).x, 90);
  const who = { is: "person", x: 50, y: 76, size: 1.5 };
  assert.equal(kit.goesOn({ ...who, until: 2.2 }, { ...who, pose: "point", at: 2.2 }), true, "another pose on the same spot is a cut, never a blink");
  for (const b of [{ ...who, x: 20, at: 2.2 }, { ...who, at: 3 }, { ...who, is: "tree", at: 2.2 }]) assert.equal(kit.goesOn({ ...who, until: 2.2 }, b), false);
  const dir = mkdtempSync(join(tmpdir(), "sheet-"));
  for (const d of ["scripts", "tmp"]) mkdirSync(join(dir, d));
  const put = (d, ja) => writeFileSync(join(dir, d, "kumo-1.json"), JSON.stringify({ slug: "kumo-1", scenes: [{ kind: "draw", ja }] }));
  assert.equal(sheetIsOld(dir, "kumo-1"), false, "a script not saved yet");
  put("tmp", "a"); put("scripts", "a"); assert.equal(sheetIsOld(dir, "kumo-1"), false);
  put("scripts", "b"); assert.equal(sheetIsOld(dir, "kumo-1"), true);
  rmSync(dir, { recursive: true, force: true });
});

test("the outlines the check measures with are the drawings' own", async () => {
  const { drawingScript } = await import("../server/routes/explainers.mjs"), { shapesOf } = await import("../scripts/drawing-shapes.mjs");
  const kit = new Function(`${await drawingScript()}; return LazycowDrawn;`)();
  const now = shapesOf(kit);
  assert.deepEqual(names.shapes, now, "a thing was added or redrawn: run node scripts/drawing-shapes.mjs");
  for (const is of ["person", "fox", "egg", "sun", "bird"]) assert.equal(now[is].face?.length, 3, `${is} has a face to keep free`);
  for (const [is, s] of Object.entries(now)) assert.ok(s.edge.length >= 3, `${is} has an outline`);
});
