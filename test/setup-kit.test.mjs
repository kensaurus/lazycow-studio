// The double-click setup (README.TXT, Start Lazycow, scripts/bootstrap) and the 90s pop-up tour: what a person who has
// never opened a terminal relies on. A real install is tested by hand (scripts/bootstrap/README.md); these keep the
// pieces honest between releases.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";

// the page is its shell plus the parts in server/ui (server/ui.mjs): "server/editor.html" reads the whole page
const read = (p) => (p === "server/editor.html" ? assemblePage(fileURLToPath(new URL("..", import.meta.url))) : readFileSync(new URL(`../${p}`, import.meta.url), "utf8"));
const has = (p) => existsSync(new URL(`../${p}`, import.meta.url));
const V = JSON.parse(read("scripts/bootstrap/versions.json"));

test("every download is pinned to an official https URL and a SHA-256", () => {
  const items = [V.node["win-x64"], V.node["darwin-arm64"], V.uv["win-x64"], V.uv["darwin-arm64"], V.ffmpeg["win-x64"], V.ffmpeg["darwin-arm64"].ffmpeg, V.ffmpeg["darwin-arm64"].ffprobe,
    ...["linux-x64", "linux-arm64"].flatMap((a) => [V.node[a], V.uv[a], V.ffmpeg[a].ffmpeg, V.ffmpeg[a].ffprobe])];
  for (const it of items) {
    assert.match(it.url, /^https:\/\/(nodejs\.org\/dist\/|github\.com\/(astral-sh\/uv|GyanD\/codexffmpeg)\/releases\/download\/|ffmpeg\.martin-riedl\.de\/download\/)/, it.url);
    assert.match(it.sha256, /^[0-9a-f]{64}$/, it.url);
  }
  assert.ok(V.node["win-x64"].url.includes(`v${V.node.version}/`) && V.uv["win-x64"].url.includes(`/${V.uv.version}/`) && V.ffmpeg["win-x64"].url.includes(`/${V.ffmpeg.version}/`), "the version and the URL agree");
});

test("the Python packages are locked with hashes for Windows and Linux (CPU torch) and Mac", () => {
  for (const f of ["py/requirements-win.lock", "py/requirements-mac.lock", "py/requirements-linux.lock", "py/requirements-linux-arm64.lock"]) {
    const lock = read(f);
    assert.match(lock, /^torch==2\.\d+\.\d+/m, f);
    assert.match(lock, /^open-clip-torch==/m, f);
    assert.ok((lock.match(/--hash=sha256:[0-9a-f]{64}/g) || []).length > 50, `${f} carries hashes`);
  }
  for (const f of ["py/requirements-win.lock", "py/requirements-linux.lock", "py/requirements-linux-arm64.lock"]) {
    assert.match(read(f), /^torch==[\d.]+\+cpu/m, `${f}: the CPU build, not a 2 GB CUDA one`);
    assert.doesNotMatch(read(f), /^nvidia-/m, f);
  }
});

test("the Linux installer checks every download, picks the lock for its processor and needs no sudo", () => {
  const sh = read("scripts/bootstrap/linux.sh");
  assert.match(sh, /rm -f "\$out"; fail/, "a file with the wrong hash is deleted");
  assert.match(sh, /--torch-backend cpu --require-hashes "\$ROOT\/py\/\$LOCK"/);
  assert.match(sh, /LOCK=requirements-linux\.lock/); assert.match(sh, /LOCK=requirements-linux-arm64\.lock/);
  const code = sh.split("\n").filter((l) => !l.trimStart().startsWith("#")).join("\n");
  assert.doesNotMatch(code, /\bsudo\b|apt-get|\/etc\/profile|\.bashrc/, "nothing system-wide");
});

test("README.TXT walks through the steps and the files it names exist", () => {
  const txt = read("scripts/bootstrap/disc/README.TXT");
  for (const n of [1, 2, 3, 4, 5, 6, 7]) assert.match(txt, new RegExp(`STEP ${n}\\.`), `STEP ${n}`);
  assert.match(txt, /There is no step 7/);
  assert.match(txt, /No crack\. It is free\./);
  for (const f of ["Start Lazycow.cmd", "Start Lazycow.command", "scripts/bootstrap/window.ps1", "scripts/bootstrap/windows.ps1", "scripts/bootstrap/mac.sh", "scripts/bootstrap/versions.json", "docs/SUPPORTING.md", "scripts/bootstrap/disc/AUTORUN.INF"]) assert.ok(has(f), f);
});

test("Start Lazycow runs the installer the first time and the app after that", () => {
  const cmd = read("Start Lazycow.cmd");
  assert.match(cmd, /-STA -WindowStyle Hidden -ExecutionPolicy Bypass -File "%~dp0scripts\\bootstrap\\window\.ps1"/);
  assert.match(cmd, /if not exist "%~dp0scripts\\bootstrap\\window\.ps1"[\s\S]*Unpack the folder first/, "opened inside the zip");
  assert.match(cmd, /%LOCALAPPDATA%\\Lazycow\\node\\node\.exe.*scripts\\app\.mjs/s);
  const mac = read("Start Lazycow.command");
  assert.match(mac, /bash scripts\/bootstrap\/mac\.sh/);
  const attrs = read(".gitattributes");
  assert.match(attrs, /\*\.cmd text eol=crlf/); assert.match(attrs, /\*\.ps1 text eol=crlf/); assert.match(attrs, /\*\.sh text eol=lf/); assert.match(attrs, /\*\.command text eol=lf/);
});

test("the Windows installer checks every download and never lets a native program's stderr stop it", () => {
  const ps = read("scripts/bootstrap/windows.ps1");
  assert.match(ps, /Get-FileHash \$out -Algorithm SHA256/);
  assert.match(ps, /Remove-Item \$out -Force/, "a file with the wrong hash is deleted");
  // Windows PowerShell 5.1 + "Stop" + `2>&1` on a native program = the first progress line on stderr ends setup (13 Nov).
  assert.doesNotMatch(ps, /&\s*\$\w+[^\n]*2>&1\s*\|\s*Tee-Object/, "native calls go through Run, which sets Continue");
  assert.match(ps, /function Run\(/);
  assert.doesNotMatch(ps, /\bAdd-MpPreference|Set-ExecutionPolicy|\[Environment\]::SetEnvironmentVariable\("PATH"/, "nothing system-wide");
});

test("the server started from a shortcut finds npx: launch puts its own Node first on PATH", () => {
  const launch = read("scripts/launch.mjs");
  assert.match(launch, /dirname\(process\.execPath\)/);
});

test("the 90s pop-up tour is opt-in, capped, and closes with Esc", () => {
  const html = read("server/editor.html");
  assert.match(html, /add\("help", "a:pop"[^\n]*POP\.ask\(\)/, "asked for from the search, never by itself");
  assert.match(html, /MAX_OPEN: (\d+), MAX_ALL: (\d+)/);
  const [, open, all] = /MAX_OPEN: (\d+), MAX_ALL: (\d+)/.exec(html).map(Number);
  assert.ok(open <= 12 && all <= 50, "capped, so it stays fun");
  assert.match(html, /e\.key === "Escape" && \(POP\.on/);
  assert.match(html, /just close the browser lol/);
  const tour = html.slice(html.indexOf("const POP = {"), html.indexOf("document.addEventListener(\"keydown\", (e) => { if (e.key === \"Escape\" && (POP.on"));
  assert.doesNotMatch(tour, /window\.open\(/, "never real tabs or windows");
});

test("the Windows setup speaks Japanese on a Japanese Windows, from ja.json, and stays plain ASCII itself", () => {
  const ps = read("scripts/bootstrap/windows.ps1"), said = ps + read("scripts/bootstrap/doctor.ps1") + read("scripts/setup.mjs");
  assert.ok([...ps].every((c) => c.charCodeAt(0) < 128), "Windows PowerShell 5.1 reads a script without a BOM as ANSI");
  const lines = JSON.parse(read("scripts/bootstrap/ja.json")).lines;
  for (const [en, ja] of lines) {
    for (const piece of en.split(/\{\d\}|(?<=[.:]) /).map((x) => x.trim()).filter((x) => x.length > 3)) assert.ok(said.includes(piece), `no longer said: ${piece}`);
    assert.deepEqual([...ja.matchAll(/\{\d\}/g)].map(String).filter((h) => !en.includes(h)), [], `${en}: a place the English has not`);
  }
  // Every question and every step title has its Japanese.
  const has = (text) => lines.some(([en]) => en === text);
  for (const [, q] of ps.matchAll(/= Ask "([^"]+)"/g)) assert.ok(has(q), `not translated: ${q}`);
  for (const [, s] of ps.matchAll(/^\s*Step \d "([^"]+)"/gm)) assert.ok(has(s), `not translated: ${s}`);
});

test("Windows PowerShell 5.1 finds the Japanese for a line, a line with values in it, and leaves the rest", { skip: process.platform !== "win32" }, () => {
  const ps = read("scripts/bootstrap/windows.ps1");
  const part = ps.slice(ps.indexOf("$Ja = @()"), ps.indexOf("# The log keeps the English"));
  const run = part.replace(/\$PSScriptRoot/g, `'${fileURLToPath(new URL("../scripts/bootstrap", import.meta.url))}'`)
    + `\n[Console]::OutputEncoding = [Text.Encoding]::UTF8\nT '   Choosing folders'\nT 'Could not download node.zip.'\nT '      What to do: Update Windows, then try again.'\nT 'node v24.1.0'`;
  const ask = (/** @type {string} */ l) => execFileSync("powershell.exe", ["-NoProfile", "-EncodedCommand", Buffer.from(run, "utf16le").toString("base64")], { encoding: "utf8", env: { ...process.env, LAZYCOW_LANG: l } }).trimEnd().split(/\r?\n/);
  assert.deepEqual(ask("ja"), ["   フォルダを決めます", "node.zip をダウンロードできませんでした。", "      直し方: Windowsを更新してから、もう一度お試しください。", "node v24.1.0"]);
  assert.equal(ask("en")[0], "   Choosing folders");
});

test("pictures inside packages stay pictures: git never changes their line ends", () => {
  const icon = readFileSync(new URL("../packages/plugin/.claude-plugin/icon.png", import.meta.url));
  assert.deepEqual([...icon.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], "a whole PNG header (0D 0A is the part a text rule breaks)");
  const attrs = read(".gitattributes").split(/\r?\n/);
  assert.ok(attrs.indexOf("packages/**/*.png binary") > attrs.indexOf("packages/** text eol=lf"), "the later line wins");
});
