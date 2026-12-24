// Every name the server uses exists. `node --check` reads only the grammar and the type check leaves server/ out, so a
// missing import showed up when somebody opened that page (24 Dec 2026: previews of footage, found before release).
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const files = ["server", "server/routes", "scripts", "packages/lazycow", "packages/lazycow/lib"].flatMap((d) => readdirSync(join(ROOT, d)).filter((f) => f.endsWith(".mjs")).map((f) => `${d}/${f}`));

test("no undefined name in the server, the scripts and the package", { timeout: 120_000 }, () => {
  const r = spawnSync(process.execPath, [join(ROOT, "node_modules", "typescript", "bin", "tsc"), "--ignoreConfig", "--noEmit", "--allowJs", "--checkJs", "--skipLibCheck", "--strict", "false",
    "--target", "ES2022", "--module", "ES2022", "--moduleResolution", "bundler", "--types", "node", ...files], { cwd: ROOT, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 26 });
  assert.equal(r.error, undefined);
  assert.ok(files.includes("server/review.mjs"));
  assert.doesNotMatch(r.stdout, /TS5\d{3}|TS18003/, "the check itself ran");
  assert.deepEqual(r.stdout.split("\n").filter((l) => /TS(2304|2552|18004|2305|2307)\b/.test(l)), []);
});
