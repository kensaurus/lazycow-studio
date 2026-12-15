/**
 * FILE: test/ui-dead.test.mjs
 * PURPOSE: Nothing unused is left in the console's page: every text label, style class and top-level name in server/ui
 *          is used somewhere in it. Knip cannot see these (the parts are joined into one page, not imported).
 * OVERVIEW: Reads the sources as text. A label also counts as used when the page builds its name: `th.${x}`, "nav." + id,
 *           key + ".why". A class counts when its name stands anywhere in the page or the server.
 * USAGE: npm test. When it fails, delete the label, rule or function it names; if the page does use it, through data,
 *        add it to FROM_DATA with where it comes from.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import test from "node:test";

const ROOT = new URL("../", import.meta.url);
const read = (p) => readFileSync(new URL(p, ROOT), "utf8").replace(/\r\n/g, "\n");
const dir = (p, end) => readdirSync(new URL(p, ROOT)).filter((f) => f.endsWith(end)).map((f) => [f, read(p + f)]);
const parts = dir("server/ui/js/", ".js");
const js = parts.map(([, t]) => t).join("\n"), html = read("server/editor.html");
const server = dir("server/", ".mjs").map(([, t]) => t).join("\n");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/* Class names the page takes from data: the product video's screen (shared/product-presets.json). */
const FROM_DATA = new Set(["portrait", "tablet"]);

test("every label is shown somewhere", () => {
  const DEF = /"([a-z][\w-]*(?:\.[\w-]+)+)":\s*["`]/g;  // no space before the colon: in `a ? "x.y" : "x.z"` the labels are uses
  const table = js.replace(/^const SYS_JA = \{[\s\S]*?^\};/m, "");  // the machine checks' Japanese, by check id and level (server/health.mjs)
  const defined = new Set([...table.matchAll(DEF)].map((m) => m[1]));
  assert.ok(defined.size > 3000, `found ${defined.size} labels: has the table moved?`);
  const rest = table.replace(DEF, "") + html;
  const named = new Set([...rest.matchAll(/["'`=]([a-z][\w-]*(?:\.[\w-]+)+)["'`]/g)].map((m) => m[1]));
  const built = [...new Set([...rest.matchAll(/`([\w.-]*(?:\$\{[^}`]*\}[\w.-]*)+)`/g)].map((m) => m[1]))]
    .filter((s) => /[\w-]{2,}\.|\.[\w-]{2,}/.test(s.replace(/\$\{[^}]*\}/g, " "))).map((s) => new RegExp(`^${s.split(/\$\{[^}]*\}/).map(esc).join("[\\w.-]*")}$`));
  const prefixes = [...new Set([...rest.matchAll(/["'`]([a-z][\w-]*\.(?:[\w-]+\.?)*)["'`]\s*\+/g)].map((m) => m[1]))];
  const suffixes = [...new Set([...rest.matchAll(/[\w)\]]\s*\+\s*"([.\w]+)"/g)].map((m) => m[1]))];
  // 23-explainer.js copies sk.k.* and sk.f.* to the editor's exe.k.* and exe.f.* when the page loads.
  const alias = (k) => k.replace(/^sk\.([kf])\./, "exe.$1.");
  const used = (k) => named.has(k) || built.some((r) => r.test(k)) || prefixes.some((p) => k.startsWith(p))
    || suffixes.some((s) => k.endsWith(s) && defined.has(k.slice(0, -s.length)));
  assert.deepEqual([...defined].filter((k) => !used(k) && !used(alias(k))), [], "labels nothing shows");
});

test("every style class is on something", () => {
  const words = new Set((html + js + server).match(/[A-Za-z_][\w-]*/g));
  const starts = [...new Set([...(html + js).matchAll(/([A-Za-z][\w-]*-)(?:\$\{|["'`]\s*\+)/g)].map((m) => m[1]))];
  const dead = new Set();
  for (const [file, text] of dir("server/ui/css/", ".css")) {
    const bare = text.replace(/\/\*[\s\S]*?\*\//g, "").replace(/url\([^)]*\)|"[^"]*"/g, "").replace(/\{[^{}]*\}/g, "{}").replace(/:not\([^()]*\)/g, "");  // selectors only; a :not() also sets a rule's weight
    for (const [, c] of bare.matchAll(/\.([A-Za-z_][\w-]*)/g)) if (!words.has(c) && !FROM_DATA.has(c) && !starts.some((s) => c.startsWith(s))) dead.add(`${file} .${c}`);
  }
  assert.deepEqual([...dead], [], "styles for classes nothing has");
});

test("every top-level name in the page's script is used", () => {
  const count = new Map();
  for (const w of (js + html).match(/[A-Za-z_$][\w$]*/g)) count.set(w, (count.get(w) || 0) + 1);
  const dead = parts.flatMap(([file, text]) => [...text.matchAll(/^(?:async function\*?|function\*?|const|let|class) ([A-Za-z_$][\w$]*)/gm)].filter((m) => count.get(m[1]) < 2).map((m) => `${file} ${m[1]}`));
  assert.deepEqual(dead, [], "names nothing reads");
});
