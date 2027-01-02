/* Every icon a page asks for by name is drawn in editor.html: a missing one left an empty space, and nothing said so (three of them, 2 Jan 2027). */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

test("every icon the console names is in the page", () => {
  const dir = new URL("../server/ui/js/", import.meta.url), page = readFileSync(new URL("../server/editor.html", import.meta.url), "utf8");
  const drawn = new Set([...page.matchAll(/id="i-([a-z0-9-]+)"/g)].map((m) => m[1])), missing = [];
  for (const f of readdirSync(dir)) for (const [, name] of readFileSync(new URL(f, dir), "utf8").matchAll(/\bico\("([a-z0-9-]+)"/g)) if (!drawn.has(name)) missing.push(`${f}: ${name}`);
  assert.ok(drawn.size > 30);
  assert.deepEqual(missing, []);
});
