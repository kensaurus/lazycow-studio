/**
 * FILE: test/i18n.test.mjs
 * PURPOSE: The studio's two languages stay in step: every English label has a Japanese one, and back.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));
const block = (name) => {
  const start = html.indexOf(`  ${name}: {`, html.indexOf("const I18N = {"));
  const end = html.indexOf("\n  },", start);
  assert.ok(start > 0 && end > start, `no ${name} block`);
  // Labels kept beside their feature (Object.assign(I18N.en, {...}) in a page part) count too.
  const beside = [...html.matchAll(new RegExp(`Object\\.assign\\(I18N\\.${name}, \\{[\\s\\S]*?\\n\\}\\);`, "g"))].map((m) => m[0]);
  return new Set([html.slice(start, end), ...beside].flatMap((x) => [...x.matchAll(/"([a-z]+(?:_[a-z]+)?\.[a-zA-Z0-9.]+)":/g)].map((m) => m[1])));
};

test("every label exists in English and Japanese", () => {
  const en = block("en"), ja = block("ja");
  assert.ok(en.size > 60, `only ${en.size} English labels`);
  assert.deepEqual([...en].filter((k) => !ja.has(k)), [], "missing in Japanese");
  assert.deepEqual([...ja].filter((k) => !en.has(k)), [], "missing in English");
});

test("every label the page asks for is defined", () => {
  const en = block("en");
  const used = new Set([...html.matchAll(/\btr\("([a-z]+(?:_[a-z]+)?\.[a-zA-Z0-9.]+)"/g)].map((m) => m[1]));
  for (const m of html.matchAll(/data-t="([a-z]+\.[a-zA-Z.]+)"/g)) used.add(m[1]);
  // Both labels of a choice, tr(on ? "a.b" : "c.d"): four swap labels had gone missing inside one (one even showed the
  // status bar's sentence instead).
  for (const m of html.matchAll(/\btr\([^()"]{1,60}\?\s*"([a-z]+\.[a-zA-Z.]+)"\s*:\s*"([a-z]+\.[a-zA-Z.]+)"/g)) { used.add(m[1]); used.add(m[2]); }
  // tr("a.b." + kind): some label starts that way.
  assert.deepEqual([...used].filter((k) => (k.endsWith(".") ? ![...en].some((x) => x.startsWith(k)) : !en.has(k))), []);
});

test("no label is defined twice (a later copy would silently replace the first wording)", () => {
  for (const name of ["en", "ja"]) {
    const start = html.indexOf(`  ${name}: {`, html.indexOf("const I18N = {"));
    const end = html.indexOf("\n  },", start);
    const seen = new Map();
    for (const m of html.slice(start, end).matchAll(/"([a-z]+\.[a-zA-Z.]+)":/g)) seen.set(m[1], (seen.get(m[1]) || 0) + 1);
    assert.deepEqual([...seen].filter(([, n]) => n > 1).map(([k]) => k), [], `${name}: defined twice`);
  }
});

test("no part gives a label new words that another part still uses", () => {
  // "rp.done" was "the new version is booked at the same time" in one part and "Made" in another: a swap answered "Made" (30 Dec 2026).
  const seen = new Map(), dir = new URL("../server/ui/js/", import.meta.url);
  for (const f of readdirSync(dir)) for (const m of readFileSync(new URL(f, dir), "utf8").matchAll(/(?:^|[{,]\s*)"([a-z0-9]+(?:_[a-z0-9]+)?\.[a-zA-Z0-9_.]+)": ?["`]/gm)) seen.set(m[1], [...(seen.get(m[1]) || []), f]);
  assert.deepEqual([...seen].filter(([, l]) => l.length > 2), [], "once in English and once in Japanese");
});

test("a label handed on by its name exists too", () => {
  // key("#/review", "eye", "rp.review") never says tr(...), so a renamed label showed other words there (30 Dec 2026). "plan.*" are settings.
  const dir = new URL("../server/ui/js/", import.meta.url), src = readdirSync(dir).map((f) => readFileSync(new URL(f, dir), "utf8")).join("\n");
  const has = new Set([...src.matchAll(/(?:^|[{,]\s*)"([a-z0-9]+(?:_[a-z0-9]+)?\.[a-zA-Z0-9_.]+)": ?["`]/gm)].map((m) => m[1])), families = new Set([...has].map((k) => k.split(".")[0]));
  const used = new Set([...src.matchAll(/(?<=[(,?:=[ ])"([a-z]{2,4}(?:_[a-z0-9]+)?\.[a-z][a-zA-Z0-9]*)"(?!:)/g)].map((m) => m[1]));
  assert.deepEqual([...used].filter((k) => families.has(k.split(".")[0]) && !has.has(k) && !k.startsWith("plan.") && k !== "rv.notnow"), []);  // rv.notnow: a name in the browser's store
});
