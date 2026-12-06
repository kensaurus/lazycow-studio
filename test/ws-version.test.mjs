/**
 * FILE: test/ws-version.test.mjs
 * PURPOSE: The studio installs ws through @remotion/renderer. 8.21.0 answers every ping with a pong and
 *          never bounds that work (GHSA-37g9-w4hg-h9qr). 8.23.0 stops that. This checks the lockfile and
 *          the copy npm actually installed.
 * USAGE: node --test test/ws-version.test.mjs
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const MIN = [8, 23, 0];

/** True when `version` (major.minor.patch) is at least `min`. */
function atLeast(version, min) {
  const parts = String(version).split(".").map((n) => Number.parseInt(n, 10));
  for (let i = 0; i < min.length; i++) {
    const got = Number.isFinite(parts[i]) ? parts[i] : 0;
    if (got > min[i]) return true;
    if (got < min[i]) return false;
  }
  return true;
}

test("installed ws is 8.23.0 or newer", () => {
  const lock = JSON.parse(readFileSync(join(ROOT, "package-lock.json"), "utf8"));
  const locked = lock.packages?.["node_modules/ws"];
  assert.ok(locked, "package-lock.json has no node_modules/ws entry");
  assert.ok(atLeast(locked.version, MIN), `lockfile ws ${locked.version} is older than 8.23.0`);

  const installed = JSON.parse(readFileSync(join(ROOT, "node_modules", "ws", "package.json"), "utf8"));
  assert.equal(installed.name, "ws");
  assert.equal(installed.version, locked.version, "node_modules/ws does not match the lockfile");
  assert.ok(atLeast(installed.version, MIN), `installed ws ${installed.version} is older than 8.23.0`);
});
