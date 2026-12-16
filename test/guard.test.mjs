/**
 * FILE: test/guard.test.mjs
 * PURPOSE: The fact guard holds.
 * DEPENDENCIES: shared/guard.mjs
 * USAGE: npm test
 * NOTES: The owner's brand rules (a bare ranch word, the registered name) are in test/ranch-layout.test.mjs, with the
 *        overlay. Safe zones are checked on the layout the reels use (test/story.test.mjs).
 */
import assert from "node:assert/strict";
import test from "node:test";
import { copyProblems } from "../shared/guard.mjs";

test("fact guard rejects a price, with or without a brand", () => {
  assert.deepEqual(copyProblems("デッキに、夕方。"), []);
  assert.ok(copyProblems("大人 ¥2600").includes("price"));
  for (const t of ["大人1人500円", "1,200円から", "５００円"]) assert.ok(copyProblems(t).includes("price"), t);  // BL-161: yen in words passed
  for (const t of ["円い月が出ました。", "楕円の湖"]) assert.ok(!copyProblems(t).includes("price"), t);
  assert.deepEqual(copyProblems("Cafe Kumo"), []);
});
