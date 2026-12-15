/**
 * FILE: test/recipes-api.test.mjs
 * PURPOSE: An agent can name every word recipe the composition draws: the MCP tool make_reels' list (server/mcp.mjs and
 *          the npm package's copy), docs/openapi.yaml and docs/perf-api.md match shared/looks.json.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const RECIPES = Object.keys(JSON.parse(readFileSync(new URL("../shared/looks.json", import.meta.url), "utf8")).recipes);

test("agents can name every recipe: the MCP tool's list (both copies) and docs/openapi.yaml match shared/looks.json", () => {
  const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  for (const file of ["server/mcp.mjs", "packages/lazycow/lib/mcp.mjs"]) {
    const inline = /const REEL_RECIPES = \[([^\]]+)\]/.exec(read(file))?.[1];
    assert.ok(inline, `${file} has no REEL_RECIPES`);
    assert.deepEqual([...inline.matchAll(/"([a-z-]+)"/g)].map((m) => m[1]), RECIPES, file);
  }
  const spec = /recipe: \{ type: string, enum: \[([^\]]+)\] \}/.exec(read("docs/openapi.yaml"))?.[1];
  assert.deepEqual(spec.split(",").map((s) => s.trim()), [...RECIPES, "none"]);
  for (const r of RECIPES) assert.match(read("docs/perf-api.md"), new RegExp("`" + r + "`"), `docs/perf-api.md names ${r}`);
});
