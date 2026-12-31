/**
 * FILE: test/explainer-skins.test.mjs
 * PURPOSE: BL-184 in the explainer editor (server/ui/js/23-explainer.js): the look row offers the seven skins of
 *   shared/explainer-skins.json (and Auto), every scene kind py/studio/explainer.py SCENES knows has its colour, fields
 *   and new-scene template, the newer kinds' rooms are explainer.py's, and their labels exist in both languages.
 * USAGE: npm test
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
const tables = script.slice(script.indexOf("var EXE_KIND = {"), script.indexOf("/* The 16 drawn icons"));
// eslint-disable-next-line no-new-func
const ed = new Function(`${tables}\n${body("exeRoom")}\nreturn { EXE_KIND, EXE_ROOM, EXE_FIELDS, EXE_LIST, EXE_NEW, EXE_SKINS, exeRoom };`)();
const skins = JSON.parse(readFileSync(new URL("../shared/explainer-skins.json", import.meta.url), "utf8"));
const python = readFileSync(new URL("../py/studio/explainer.py", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const scenes = python.slice(python.indexOf("SCENES: dict[str, dict] = {"), python.indexOf("\n}\n", python.indexOf("SCENES: dict[str, dict] = {")));
const KINDS = [...scenes.matchAll(/^ {4}"([a-z]+)": \{/gm)].map((m) => m[1]);
const block = (lang) => { const start = html.indexOf(`  ${lang}: {`, html.indexOf("const I18N = {")); return html.slice(start, html.indexOf("\n  },", start)); };

test("the look row offers the seven skins of the table, each swatch in the skin's own page and ink", () => {
  assert.deepEqual(ed.EXE_SKINS.map((x) => x[0]), Object.keys(skins.skins));
  for (const [id, bg, ink] of ed.EXE_SKINS) {
    assert.equal(bg, skins.skins[id].bg, id);
    assert.equal(ink, skins.skins[id].ink, id);
  }
  const row = body("exSkinHtml");
  assert.match(row, /chip\("", drawn \? tr\("sk\.autoNow"/, "Auto first, naming the skin a made draft drew");
  assert.match(body("exBoardHtml"), /\$\{exSkinHtml\(doc\)\}\$\{mxHtml\(doc\)\}\$\{exSoundHtml\(doc\)\}\$\{exFilmHtml\(doc\)\}/);
  assert.match(script, /if \(d\.exskin != null\) \{ if \(d\.exskin\) doc\.skin = d\.exskin; else delete doc\.skin; exCommit\(doc\); return; \}/, "Auto removes the script's skin");
  assert.match(script, /\[data-exsumopen\],\[data-exskin\]"\)/);
});

test("every scene kind explainer.py knows has a colour, its fields and a new-scene template in the editor", () => {
  assert.ok(KINDS.length >= 23 && KINDS.includes("capacity") && KINDS.includes("inout"), KINDS.join(","));
  for (const k of KINDS) {
    assert.ok(ed.EXE_KIND[k], `EXE_KIND ${k}`);
    assert.ok(ed.EXE_FIELDS[k], `EXE_FIELDS ${k}`);
    assert.equal(ed.EXE_NEW[k] ? "ok" : "missing", "ok", `EXE_NEW ${k}`);
  }
  for (const [k, need] of [["capacity", ["value", "of"]], ["elevation", ["value"]], ["plan", ["pins"]], ["myth", ["myth", "fact"]], ["report", ["src"]], ["inout", ["left", "right"]]])
    for (const f of need) assert.ok(f in ed.EXE_NEW[k] && ed.EXE_FIELDS[k].includes(f), `${k}.${f}`);
  assert.match(scenes, /"plan": \{"need": \("pins",\), "list": \("pins", 1, 6\)/);
  assert.deepEqual(ed.EXE_LIST.pins, { lo: 1, hi: 6 });
});

test("the newer kinds' rooms are explainer.py's", () => {
  for (const k of ["elevation", "myth", "type"]) {
    const [, per, lines] = new RegExp(`"${k}": \\{[^\\n]*"room": \\(([\\d.]+), (\\d)\\)`).exec(scenes);
    assert.deepEqual(ed.exeRoom(k, "ja"), [Number(per), Number(lines)], k);
  }
  assert.deepEqual(ed.exeRoom("capacity", "ja"), [17.3, 2]);
  assert.deepEqual(ed.exeRoom("plan", "pins.0.ja", { pins: [{}, {}, {}] }), [15, 1]);
  assert.deepEqual(ed.exeRoom("plan", "pins.0.ja", { pins: [{}, {}, {}, {}] }), [9.5, 1]);
  assert.equal(ed.exeRoom("plan", "pins.0.en", { pins: [{}] }), null);
  assert.deepEqual(ed.exeRoom("myth", "fact.ja"), [17, 2]);
  assert.deepEqual(ed.exeRoom("elevation", "from.ja"), [12, 1]);
  assert.deepEqual(ed.exeRoom("elevation", "to.ja"), [14, 1]);
  assert.deepEqual(ed.exeRoom("route", "from.ja"), [9, 1], "the route's ends are unchanged");
  assert.deepEqual(ed.exeRoom("inout", "left.ja"), [10, 2]);
  assert.deepEqual(ed.exeRoom("inout", "right.items.1"), [14, 1]);
  for (const [code] of [['room = 15.0 if len(pins) <= 3 else 9.5'], ['_room(f"{at} {k}", v["ja"], 17.0, 2, errors)'], ['(("from", 12.0), ("to", 14.0))'],
    ['_room(f"{at} {k}", v["ja"], 10.0, 2, errors)'], ['_room(f"{at} {k}.items[{j + 1}]", line, 14.0, 1, errors)']])
    assert.ok(python.includes(code), code);
});

test("the look and the newer kinds are labelled in English and Japanese, under sk.*", () => {
  const en = block("en"), ja = block("ja");
  const keys = [...Object.keys(skins.skins).map((s) => `sk.n.${s}`), ...["capacity", "elevation", "plan", "myth", "type", "report", "inout"].map((k) => `sk.k.${k}`),
    "sk.skin", "sk.auto", "sk.autoNow", "sk.tip", "sk.f.of", "sk.f.base", "sk.f.tod", "sk.f.stamp", "sk.f.myth", "sk.f.fact", "sk.f.pins", "sk.f.items"];
  for (const k of keys) {
    assert.ok(en.includes(`"${k}":`), `en ${k}`);
    assert.ok(ja.includes(`"${k}":`), `ja ${k}`);
  }
  assert.match(script, /const m = \/\^sk\\\.\(\[kf\]\)\\\.\(\.\+\)\$\/\.exec\(k\); if \(m && I18N\[L\]\[`exe\.\$\{m\[1\]\}\.\$\{m\[2\]\}`\] == null\)/, "sk.k.* and sk.f.* read as the editor's exe.k.* and exe.f.*");
});

test("a big number is drawn with the decimals it was written with: 11.5 is never shown as 12", () => {
  const src = readFileSync(new URL("../src/Explainer.tsx", import.meta.url), "utf8");
  const line = src.match(/^const places = \(v: number\) => (.+);\r?$/m);
  assert.ok(line, "places() decides the decimals");
  // eslint-disable-next-line no-new-func
  const places = new Function("v", `return ${line[1]};`);
  assert.deepEqual([12, 11.5, -2.25, 0.1, 1290].map((v) => Math.abs(v).toFixed(places(v))), ["12", "11.5", "2.25", "0.1", "1290"]);
  assert.doesNotMatch(src, /toFixed\(s\.decimals \?\? 0\)|\.value\) \? 0 : 1/, "no drawn value is rounded behind the writer's back");
});

test("the scene before stays underneath while the next one comes in, so a cut never shows an empty page", () => {
  const src = readFileSync(new URL("../src/Explainer.tsx", import.meta.url), "utf8");
  const hold = Number(src.match(/^const HOLD = (\d+);/m)?.[1]);
  const longest = Math.max(...[...src.slice(src.indexOf("const Enter:"), src.indexOf("const sceneBody")).matchAll(/interpolate\(frame, \[0, (?:[^\]]*: )?(\d+)\]/g)].map((m) => Number(m[1])));
  assert.ok(longest > 0 && hold >= longest, `held ${hold} frames, the slowest entrance takes ${longest}`);
  assert.match(src, /durationInFrames=\{frames \+ \(i < scenes\.length - 1 \? HOLD : 0\)\}/);
  assert.match(src, /<Freeze frame=\{frames - 1\} active=\{\(f\) => f >= frames\}>/);
});
