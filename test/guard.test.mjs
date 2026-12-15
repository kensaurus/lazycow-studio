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
  assert.deepEqual(copyProblems("Cafe Kumo"), []);
});
