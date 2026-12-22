/**
 * FILE: test/premise-api.test.mjs
 * PURPOSE: 7 Dec 2026 (py/studio/premise.py): what kind of reel each one is (format, sound, text, and cut "auto") can
 *          be asked for by an agent, a script or the Make reels panel. The names in the MCP tool make_reels, the route's
 *          check (PREMISE_PARTS), docs/openapi.yaml and the Python module are the same; the daily drafts draw all four.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { serverSource } from "./fixtures/server-source.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const names = (s) => [...s.matchAll(/"([a-z]+)"/g)].map((m) => m[1]);

test("format, sound and text names match across the Python module, the route, the MCP tool and the API docs", () => {
  const py = read("py/studio/premise.py");
  const part = (name) => names(new RegExp(String.raw`^${name} = \(([^)]*)\)`, "m").exec(py)[1]);
  const want = { format: part("FORMATS"), sound: part("SOUNDS"), text: part("TEXTS") };
  assert.deepEqual(want.format, ["none", "countdown", "timeline", "pov", "report"]);
  const route = serverSource();
  const parts = JSON.parse(/export const PREMISE_PARTS = (\{.*\});/.exec(route)[1].replace(/(\w+):/g, '"$1":'));
  assert.deepEqual(parts, want);
  const mcp = read("server/mcp.mjs");
  const spec = read("docs/openapi.yaml");
  for (const [k, values] of Object.entries(want)) {
    assert.deepEqual(names(new RegExp(String.raw`${k}: \{ type: "string", enum: \[([^\]]+)\]`).exec(mcp)[1]), ["auto", ...values], `MCP ${k}`);
    assert.deepEqual(new RegExp(String.raw`${k}: \{ type: string, enum: \[([^\]]+)\]`).exec(spec)[1].split(",").map((s) => s.trim()), ["auto", ...values], `openapi ${k}`);
  }
  // an unknown value is refused, not ignored
  assert.match(route, /if \(b\[k\] !== "auto" && !known\.includes\(b\[k\]\)\) return send\(res, 400/);
});

test("the daily drafts draw every part of each reel; the MCP tool defaults to auto and a named recipe wins", () => {
  const route = serverSource();
  assert.match(route, /cmd: "autopilot", themes: pickThemes, since, faces: true, cut: "auto", vary: true, by: "auto", format: "auto", sound: "auto", text: "auto"/);
  const mcp = read("server/mcp.mjs");
  assert.match(mcp, /const kind = \{ format: preset\.preset \? undefined : a\.format \|\| "auto", sound: a\.sound \|\| "auto", text: a\.text \|\| "auto" \};/);
  // the Make reels panel mixes by default, and says so in both languages
  assert.match(read("server/ui/js/00-core.js"), /autoCut = "auto", autoVary = true, autoMix = true;/);
  const i18n = read("server/ui/js/01-i18n.js");
  for (const key of ["make.mix", "make.mixtip", "make.cutauto", "make.cutautohint", "fh.kinds"]) assert.equal(i18n.split(`"${key}":`).length - 1, 2, `${key} in English and Japanese`);
});

test("Story renders the text modes: a stack without ticks, one plain top line, and textMode reaches the props", () => {
  const story = read("src/Story.tsx");
  assert.match(story, /textMode === "stack" && recipe !== "packing" \? <Checklist beats=\{beats\} style=\{style\} ticks=\{false\} \/>/);
  assert.match(story, /if \(textMode === "topline" && recipe !== "pov"\) return <TopLine key=\{i\} beat=\{beat\} \/>;/);
  assert.match(read("py/studio/reels.py"), /\{"textMode": reel\["textMode"\]\} if reel\.get\("textMode"\) in \("single", "stack", "topline"\)/);
});
