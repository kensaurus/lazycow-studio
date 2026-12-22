/**
 * FILE: test/few-words.test.mjs
 * PURPOSE: The page explains itself with pictures, numbers and short labels; a longer explanation sits behind the small
 *   "?" (why() in server/ui/js/00-core.js). This holds the number of long fixed paragraphs down, so they do not creep back.
 *   What stays in view on purpose: warnings, errors, and the steps a person has to follow.
 * USAGE: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";

const DIR = new URL("../server/ui/js/", import.meta.url);
const parts = readdirSync(DIR).filter((f) => f.endsWith(".js")).sort().map((f) => [f, readFileSync(new URL(f, DIR), "utf8")]);
const english = new Map();
for (const [, s] of parts) for (const m of s.matchAll(/"([\w.]+)": "((?:[^"\\]|\\.)*)"/g)) if (!english.has(m[1])) english.set(m[1], m[2]);

const LONG = 14, MOST = 47;  // words; lower MOST when one goes, never raise it for a plain explanation

test("long explanations sit behind the ?, not on the page", () => {
  const long = [];
  for (const [f, s] of parts) for (const m of s.matchAll(/<p class="(?:meta|note)[^"]*">(?:\$\{ico\([^)]*\)\} ?)?\$\{(?:esc\()?tr\("([\w.]+)"/g)) {
    const n = (english.get(m[1]) || "").split(/\s+/).length;
    if (n >= LONG) long.push(`${f} ${m[1]} (${n} words)`);
  }
  assert.ok(long.length > 0, "the search still finds paragraphs");
  assert.ok(long.length <= MOST, `${long.length} long paragraphs, at most ${MOST}. Use why("key") for an explanation:\n${long.join("\n")}`);
});
