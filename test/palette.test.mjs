/**
 * FILE: test/palette.test.mjs
 * PURPOSE: The find-anything palette, help and tooltips keep their accessible structure, and every help
 *          article and plain-language rule stays bilingual.
 * USAGE: npm test
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { assemblePage } from "../server/ui.mjs";
import { fileURLToPath } from "node:url";

const html = assemblePage(fileURLToPath(new URL("..", import.meta.url)));

test("the palette follows the WAI-ARIA combobox pattern", () => {
  for (const s of ['role="combobox"', 'aria-controls="palList"', 'aria-autocomplete="list"', 'role="listbox"', 'role="option"', "aria-activedescendant", 'aria-modal="true"']) {
    assert.ok(html.includes(s), `palette is missing ${s}`);
  }
  assert.match(html, /e\.ctrlKey \|\| e\.metaKey\) && e\.key\.toLowerCase\(\) === "k"/, "Ctrl/Cmd+K opens it");
});

test("tooltips are real tooltips that Esc can hide (WCAG 1.4.13)", () => {
  assert.ok(html.includes('tipEl.setAttribute("role", "tooltip")'));
  assert.ok(html.includes('setAttribute("aria-describedby", "tip")'));
  assert.match(html, /e\.key === "Escape" && !tipEl\.hidden/);
});

test("every help article has English and Japanese", () => {
  // The articles are the answers of the chat: one text for both (shared/answers.json, 30 Dec 2026).
  const { answers } = JSON.parse(readFileSync(new URL("../shared/answers.json", import.meta.url), "utf8"));
  assert.ok(answers.length >= 30, `only ${answers.length} help articles`);
  for (const a of answers) for (const l of ["en", "ja"]) assert.ok(a[l].q && a[l].a, `${a.id} lacks ${l}`);
  assert.match(html, /const helps = \(\) => \(GD\.v\?\.answers/); assert.match(html, /id: "ask"[^\n]*cvOpen\(q, null, true\)/, "what the list cannot answer goes to the chat");
});
