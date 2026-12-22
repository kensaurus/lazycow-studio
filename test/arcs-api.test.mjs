/**
 * FILE: test/arcs-api.test.mjs
 * PURPOSE: 7 Dec 2026 (studio.arcs): an agent or a script can ask for a reel's mood, story shape and shot treatments.
 *          The names in the MCP tool make_reels, POST /api/autopilot's check, docs/openapi.yaml and py/studio/arcs.py
 *          are the same, so none of them can ask for a mood another refuses.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { serverSource } from "./fixtures/server-source.mjs";

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
const words = (s) => [...s.matchAll(/"?([a-z]+)"?/g)].map((m) => m[1]);

test("mood and arc names match across the MCP tool, the route, the API docs and the Python module", () => {
  const py = read("py/studio/arcs.py");
  const moods = [...(/^MOODS[^{]*\{([\s\S]*?)^\}/m.exec(py)?.[1] || "").matchAll(/^ {4}"([a-z]+)":/gm)].map((m) => m[1]);
  const arcs = words(/^ARCS = \(([^)]*)\)/m.exec(py)?.[1] || "");
  assert.deepEqual(moods, ["calm", "steady", "lively"]);
  assert.deepEqual(arcs, ["build", "settle", "pulse", "even"]);
  const mcp = read("server/mcp.mjs");
  assert.deepEqual(words(/mood: \{ type: "string", enum: \[([^\]]+)\]/.exec(mcp)[1]), moods);
  assert.deepEqual(words(/arc: \{ type: "string", enum: \[([^\]]+)\]/.exec(mcp)[1]), arcs);
  const route = serverSource();
  assert.deepEqual(words(/\["mood", \[([^\]]+)\]\]/.exec(route)[1]), moods);
  assert.deepEqual(words(/\["arc", \[([^\]]+)\]\]/.exec(route)[1]), arcs);
  const spec = read("docs/openapi.yaml");
  assert.deepEqual(/mood: \{ type: string, enum: \[([^\]]+)\]/.exec(spec)[1].split(",").map((s) => s.trim()), moods);
  assert.deepEqual(/arc: \{ type: string, enum: \[([^\]]+)\]/.exec(spec)[1].split(",").map((s) => s.trim()), arcs);
  assert.match(spec, /treatments: \{ type: boolean, default: true/);
});

test("the MCP tool passes mood, arc and treatments on to POST /api/autopilot", () => {
  const mcp = read("server/mcp.mjs");
  assert.match(mcp, /const shape = \{ \.\.\.\(a\.mood \? \{ mood: a\.mood \} : \{\}\), \.\.\.\(a\.arc \? \{ arc: a\.arc \} : \{\}\), \.\.\.\(a\.treatments === false \? \{ treatments: false \} : \{\}\) \};/);
  assert.match(mcp, /"\/api\/autopilot", \{[^}]*\.\.\.preset, \.\.\.shape, \.\.\.kind \}/);  // kind: format, sound, text (7 Dec 2026)
});
