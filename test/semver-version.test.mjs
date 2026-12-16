/**
 * FILE: test/semver-version.test.mjs
 * PURPOSE: Remotion's command line and preview server ask for exactly semver 7.5.3, which can hang on crafted version
 *          ranges (GHSA-rfgr-cjwv-66j6); 7.8.6 fixes it, so package.json overrides it. This checks every semver 7 in
 *          the lockfile and the copy Remotion loads: the override names 7.5.3 only, so a Remotion update that asks for
 *          another old version fails here.
 * USAGE: node --test test/semver-version.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));

/** True for a 7.x version with the fix (7.8.6 or newer), and for any later major. */
function fixed(version) {
  const [major, minor, patch] = String(version).split(".").map((n) => Number.parseInt(n, 10));
  return major > 7 || (major === 7 && (minor > 8 || (minor === 8 && patch >= 6)));
}

test("every semver 7 is 7.8.6 or newer, also the one Remotion loads", () => {
  const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8"));
  const sevens = Object.entries(lock.packages).filter(([at, p]) => at.endsWith("node_modules/semver") && !p.version.startsWith("6."));
  assert.ok(sevens.length, "package-lock.json has no semver 7");
  for (const [at, p] of sevens) assert.ok(fixed(p.version), `${at} is ${p.version}, older than 7.8.6`);

  const cli = createRequire(createRequire(join(ROOT, "package.json")).resolve("@remotion/cli/package.json"));
  const version = cli("semver/package.json").version;
  assert.ok(fixed(version), `@remotion/cli loads semver ${version}, older than 7.8.6`);
});
