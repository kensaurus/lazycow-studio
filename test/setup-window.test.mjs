/**
 * FILE: test/setup-window.test.mjs
 * PURPOSE: The one-button setup window on Windows (scripts/bootstrap/window.ps1): its words are also there in Japanese, it draws
 *          each of its states, and the engine tells it how far it is without asking anything.
 * USAGE: npm test. The pictures and the events are made on Windows only.
 */
import test from "node:test";
import assert from "node:assert/strict";
import { execFile, execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";

const DIR = fileURLToPath(new URL("../scripts/bootstrap", import.meta.url)), read = (/** @type {string} */ f) => readFileSync(join(DIR, f), "utf8");
const win = { skip: process.platform !== "win32" && "Windows only" };

test("every word of the setup window is there in Japanese, and the script stays plain ASCII", () => {
  const ps = read("window.ps1"), ja = new Map(JSON.parse(read("ja.json")).window);
  assert.ok([...ps].every((c) => c.charCodeAt(0) < 128), "Windows PowerShell 5.1 reads a script without a BOM as ANSI");
  const said = new Set([...ps.matchAll(/\bW "([^"]+)"/g)].map((m) => m[1]));
  assert.ok(said.size > 25, String(said.size));
  for (const w of said) { assert.ok(ja.has(w), `not translated: ${w}`); assert.deepEqual(String(ja.get(w)).match(/\{\d\}/g), w.match(/\{\d\}/g), w); }
  const engine = read("windows.ps1");  // its "double-click Start Lazycow again" becomes "press Try again" in the window (Fail)
  for (const w of ja.keys()) assert.ok(said.has(w) || (ps + engine + engine.replaceAll("double-click Start Lazycow again", "press Try again")).includes(w), `no longer said: ${w}`);
});

test("the window runs the engine without questions, and stops only what it started", () => {
  const ps = read("window.ps1"), engine = read("windows.ps1");
  assert.match(ps, /-Status/); assert.match(ps, /taskkill\.exe \/PID \$S\.proc\.Id \/T/);
  assert.match(engine, /\[string\]\$Status/);
  const fail = engine.slice(engine.indexOf("function Fail("), engine.indexOf("function Fail(") + 1400);
  assert.match(fail, /Tell/, "a failure reaches the window");
  assert.match(engine, /\ntrap \{[\s\S]*?if \(-not \$Status\) \{ break \}[\s\S]*?Tell @\{ fail/, "and so does an error nobody foresaw");
  const ja = new Map(JSON.parse(read("ja.json")).window), blocked = engine.slice(engine.indexOf("function Blocked"), engine.indexOf("# 1. This PC"));
  const why = [...blocked.matchAll(/(?:fail|fix) = "([^"]+)"/g)].map((m) => m[1]);
  assert.equal(why.length, 10); for (const w of why) assert.ok(ja.has(w), `not translated: ${w}`);
  assert.match(ps, /Threading\.Mutex/, "one setup at a time");
  for (const line of [...engine.split("\n"), ...ps.split("\n")]) if (/(Resolve-Path|Get-Content|Test-Path|Select-String|Push-Location)\b.*(\$PSScriptRoot|\$Root|\$envFile)/i.test(line)) assert.match(line, /-LiteralPath/, `a folder named "zip [1]" breaks: ${line.trim()}`);
});

test("the window draws each of its four states, in both languages", win, async () => {
  const size = (/** @type {Buffer} */ b) => [b.readUInt32BE(16), b.readUInt32BE(20)];
  await Promise.all(["en", "ja"].map(async (l) => {
    const dir = mkdtempSync(join(tmpdir(), "lazycow-window-"));
    try {
      const { stdout } = await promisify(execFile)("powershell.exe", ["-NoProfile", "-STA", "-ExecutionPolicy", "Bypass", "-File", join(DIR, "window.ps1"), "-Shot", dir], { env: { ...process.env, LAZYCOW_LANG: l } });
      assert.match(stdout, /^ok/m);
      for (const n of ["ask", "work", "oops", "ready"]) { const b = readFileSync(join(dir, `${n}.png`)); assert.deepEqual(size(b), [744, 391], n); assert.ok(b.length > 8000, `${n}: ${b.length}`); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }));
});

test("the engine writes its steps and its end for the window, one JSON line each", win, () => {
  const ps = read("windows.ps1"), at = ps.indexOf("function Tell"), fn = ps.slice(at, ps.indexOf("\n}", at) + 2), dir = mkdtempSync(join(tmpdir(), "lazycow-status-"));
  try {
    const f = join(dir, "s.jsonl"), file = join(dir, "t.ps1");
    writeFileSync(file, `$Status = '${f}'\n${fn}\nTell @{ step = 1 }\nTell @{ fail = 'No "net".'; fix = 'C:\\a' }\nTell @{ done = $true }`);
    execFileSync("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", file]);
    assert.deepEqual(readFileSync(f, "utf8").replace(/^\uFEFF/, "").trim().split(/\r?\n/).map((l) => JSON.parse(l)), [{ step: 1 }, { fail: 'No "net".', fix: "C:\\a" }, { done: true }]);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("two presses start one setup, and a worker that a crashed window left is stopped first", () => {
  const ps = read("window.ps1"), start = ps.slice(ps.indexOf("function Start-Setup"), ps.indexOf("function Stop-Setup"));
  const guard = start.indexOf("-not $S.proc.HasExited) { return }"), kill = start.indexOf("taskkill.exe"), go = start.indexOf("[System.Diagnostics.Process]::Start");
  assert.ok(guard > 0 && guard < kill && kill < go, "first the guard, then the clean-up, then the start");
  assert.match(start, /Go\.IsEnabled = \$false/); assert.match(ps.slice(ps.indexOf("function Fail-Setup")), /Again\.IsEnabled = \$true/, "Try again can be pressed after a stop");
});

test("the worker uses Windows' own curl, and a tool is moved into place only when it is whole", () => {
  const ps = read("windows.ps1");
  assert.match(ps, /System32\\curl\.exe/); assert.doesNotMatch(ps, /& curl\.exe/);
  assert.match(ps, /Move-Item \$tmp \$uvDir/); assert.match(ps, /Move-Item -LiteralPath "\$ff\.new" -Destination \$ff/);
  assert.match(ps, /is not connected\. Your videos are kept there/);
});
