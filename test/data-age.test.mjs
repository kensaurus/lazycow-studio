/* An older Lazycow on a project that a newer one used last (server/data-age.mjs): it notices, never lowers the number, and
   goes on only for the version the person chose. */
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { acceptOlder, AGE_FILE, newerData, stampData } from "../server/data-age.mjs";

function folder(t) { const d = mkdtempSync(join(tmpdir(), "age-")); t.after(() => rmSync(d, { recursive: true, force: true })); return d; }
const kept = (d) => JSON.parse(readFileSync(join(d, AGE_FILE), "utf8"));

test("a project with no mark, or a damaged one, opens as before", (t) => {
  const d = folder(t);
  assert.equal(newerData(d, "0.75.0"), null);
  writeFileSync(join(d, AGE_FILE), "{ half a fi");
  assert.equal(newerData(d, "0.75.0"), null);
  assert.equal(stampData(d, "0.75.0"), true, "a damaged mark is written again");
  assert.equal(newerData(join(d, "not-there"), "0.75.0"), null);
});

test("an older version notices a newer one; a fix release does not count", (t) => {
  const d = folder(t);
  stampData(d, "0.80.2");
  assert.equal(newerData(d, "0.75.0"), "0.80.2");
  assert.equal(newerData(d, "0.80.0"), null, "0.80.2 keeps things as 0.80.0 does");
  assert.equal(newerData(d, "0.100.0"), null, "0.100 is newer than 0.80, not older");
  assert.equal(newerData(d, "1.0.0"), null);
  assert.equal(newerData(d, ""), null, "a version that cannot be read stops nothing");
});

test("the mark is never lowered, and an update raises it", (t) => {
  const d = folder(t);
  stampData(d, "0.80.2");
  assert.equal(stampData(d, "0.80.0"), false);
  assert.equal(kept(d).version, "0.80.2");
  assert.equal(stampData(d, "0.81.0"), true);
  assert.equal(kept(d).version, "0.81.0");
});

test("a choice for the older version ends when the newer one was used again: what it added since is as unknown as before", (t) => {
  const d = folder(t);
  stampData(d, "0.80.0");
  acceptOlder(d, "0.75.0");
  assert.equal(stampData(d, "0.75.0"), false);
  assert.equal(newerData(d, "0.75.0"), null, "its own next start does not ask again");
  assert.equal(stampData(d, "0.80.0"), true);
  assert.equal(newerData(d, "0.75.0"), "0.80.0");
  acceptOlder(d, "0.75.0");
  stampData(d, "0.79.0");
  assert.equal(newerData(d, "0.75.0"), null, "another older one changes nothing");
  stampData(d, "0.80.1");
  assert.equal(newerData(d, "0.75.0"), "0.80.1");
});

test("going on with the older version holds for that version only", (t) => {
  const d = folder(t);
  stampData(d, "0.90.0");
  acceptOlder(d, "0.80.0");
  assert.equal(newerData(d, "0.80.0"), null);
  assert.equal(newerData(d, "0.75.0"), "0.90.0", "another old one asks again");
  assert.equal(stampData(d, "0.90.1"), true, "updating clears the choice");
  assert.equal(newerData(d, "0.80.0"), "0.90.1");
});
