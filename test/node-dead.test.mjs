/* What Knip cannot see in the plain JavaScript (server, scripts, shared, tests, the package's own files): a function,
   variable or import nothing in its own file reads, and a script nothing runs or mentions. Knip counts every
   scripts/*.mjs as an entry point, and the project's own type check leaves these files out, so both passed unseen.
   The compiler is asked only for its unused list here; its other messages about untyped files are ignored. */
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { test } from "node:test";
import assert from "node:assert/strict";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const list = (dir, rx) => readdirSync(join(ROOT, dir)).filter((f) => rx.test(f)).map((f) => `${dir}/${f}`);
const files = ["server", "scripts", "shared", "test", "packages/lazycow/bin"].filter((d) => existsSync(join(ROOT, d))).flatMap((d) => list(d, /\.mjs$/));
const unused = (cwd, names) => {
  const tsc = join(ROOT, "node_modules", "typescript", "bin", "tsc");
  const r = spawnSync(process.execPath, [tsc, "--noEmit", "--ignoreConfig", "--allowJs", "--checkJs", "--noUnusedLocals", "--skipLibCheck", "--pretty", "false",
    "--module", "ESNext", "--target", "ES2022", "--moduleResolution", "bundler", ...names], { cwd, encoding: "utf8", maxBuffer: 64e6 });
  assert.ok(!r.error, String(r.error));
  assert.doesNotMatch(r.stdout, /error TS[56]0\d\d|error TS5\d\d\d/, "the compiler took the options and found the files");
  return r.stdout.split(/\r?\n/).filter((l) => /error TS(6133|6192|6196|6198):/.test(l));
};

test("every function, variable and import in the plain JavaScript is read by something", () => {
  assert.ok(files.length > 60, `${files.length} files`);
  // a generated copy (packages/lazycow/lib) is judged by its original
  assert.deepEqual(unused(ROOT, files).filter((l) => !l.startsWith("packages/lazycow/lib/")), []);
});

test("every script is run or named by something other than itself", () => {
  const places = ["package.json", "README.md", "CONTRIBUTING.md", "Dockerfile", ...["docs", "server", "py/studio", "scripts", "test", ".github/workflows", "scripts/bootstrap"]
    .filter((d) => existsSync(join(ROOT, d))).flatMap((d) => list(d, /\.(md|mjs|py|ya?ml|sh|ps1|cmd|json)$/))].filter((f) => existsSync(join(ROOT, f)) && !/^docs\/(BACKLOG|CHANGELOG)/.test(f));
  const text = new Map(places.map((f) => [f, readFileSync(join(ROOT, f), "utf8")]));
  const alone = list("scripts", /\.(mjs|py)$/).filter((s) => ![...text].some(([f, t]) => f !== s && t.includes(s.split("/")[1])));
  assert.deepEqual(alone, []);
});
