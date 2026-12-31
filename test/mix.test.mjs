/**
 * FILE: test/mix.test.mjs
 * PURPOSE: The film's mix and its wording on the page: the two routes ask the right helper and save nothing, every choice in
 *   shared/mix.json has a name in both languages, and a line changed by hand is never overwritten.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitLine, lineEm } from "../shared/letters.mjs";
import { explainersRoutes } from "../server/routes/explainers.mjs";

const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const table = JSON.parse(read("../shared/mix.json")), words = read("../server/ui/js/01-i18n.js"), part = read("../server/ui/js/77-mix.js");

async function call(path, json, answer = async () => ({ ok: true })) {
  let sent = null; const asked = [];
  const handle = explainersRoutes({ ask: (q) => { asked.push(q); return answer(q); }, askWorker: (q) => { asked.push({ ...q, second: true }); return answer(q); }, body: async () => json, send: (_, status, data) => { sent = { status, data }; return true; } });
  await handle({ method: "POST", headers: {} }, {}, new URL(`http://studio${path}`));
  return { asked, ...sent };
}

test("a row in any typeface of a mix fits its place", () => {
  const wide = (c) => (/[\u3000-\u9fff]/.test(c) ? 1 : 0.56);
  for (const face of Object.keys(table.axes.face.values)) for (const [text, width, max] of [["Two warm meals from the menu", 780, 60], ["Swimming in the warm stream", 780, 60], ["A roofed deck, 2 benches", 420, 44], ["WHY MAMMOTHS", 895, 108]]) {
    const px = fitLine(face, text, width, max, Math.round(max * 0.6), wide);
    assert.ok(px * lineEm(face, text, wide) <= width, `${face}: ${text}`);
  }
  assert.equal(fitLine("dela", "雪", 900, 96, 58, wide), 96);
});

test("the mix is asked at once, the wording from the second helper, and neither saves", async () => {
  const script = { slug: "a" };
  assert.deepEqual((await call("/api/explainers/mix", { script })).asked, [{ cmd: "explainer_mix", script }]);
  assert.deepEqual((await call("/api/explainers/humanize", { script })).asked, [{ cmd: "explainer_humanize", script, second: true }], "writing takes a while: other pages do not wait");
  for (const bad of [{}, { script: [1] }, { script: "x" }]) { const r = await call("/api/explainers/mix", bad); assert.deepEqual([r.status, r.asked.length], [400, 0]); }
  const no = await call("/api/explainers/humanize", { script }, async () => { throw new Error("ValueError: connect an AI first (tells.py:200)"); });
  assert.deepEqual([no.status, no.data.error], [400, "connect an AI first"]);
});

test("the lists show what was chosen, also before the studio has answered", () => {
  const row = new Function("document", "tr", "esc", "ico", "why", `${part}; return (doc, got) => { MX.open = true; MX.got = got; return mxInner(doc); };`)({ addEventListener() {} }, (k) => k, String, () => "", () => "");
  const old = { mix: { craft: "pixel", face: "dela" }, own: { craft: "pixel" }, axes: { craft: ["paper", "pixel", "print"], face: ["dela", "maru"] } };
  const chosen = (mix) => [...row({ trick: "collage", mix }, old).matchAll(/<option value="(\w+)" selected>/g)].map((m) => m[1]);
  assert.deepEqual(chosen({ craft: "print" }), ["print"]);
  assert.deepEqual(chosen({ turn: 1, face: "maru" }), ["maru"]);
  assert.deepEqual([chosen(undefined), chosen("off")], [[], []]);
});

test("every choice has a name in both languages", () => {
  const twice = (key) => assert.equal(words.split(`"${key}": `).length - 1, 2, key);
  for (const [axis, a] of Object.entries(table.axes)) { twice(`mx.a.${axis}`); for (const v of Object.keys(a.values)) twice(`mx.${axis}.${v}`); }
  for (const t of Object.values(table.tricks)) for (const [axis, vs] of Object.entries(t)) { twice(`mx.a.${axis}`); for (const v of Array.isArray(vs) ? vs : Object.keys(vs)) twice(`mx.${axis}.${v}`); }
  for (const m of part.matchAll(/(?:tr|why)\("((?:mx|hz)\.[\w.]+)"/g)) twice(m[1]);
});

test("a new line is only put where the old one still stands", () => {
  const { exGet, exSetPath } = new Function(`${read("../server/ui/js/23-explainer.js").match(/function exGet[\s\S]*?\r?\n}\r?\n/)[0]} return { exGet, exSetPath };`)();
  const end = { scenes: [{ lines: ["a", "b"] }] }; exSetPath(end, "scenes.0.lines.1", "c");
  assert.deepEqual([end, exGet(end, "scenes.0.lines.1")], [{ scenes: [{ lines: ["a", "c"] }] }, "c"], "a plain line in a list is written back");
  assert.match(read("../server/ui/js/76-tricks.js"), /tkKey = .*doc\.mix/, "the rough plays the new mix too");
  assert.match(part, /if \(exGet\(doc, x\.path\.join\("\."\)\) === x\.before\) exSetPath/);
});
