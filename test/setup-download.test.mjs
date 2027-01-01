/**
 * FILE: test/setup-download.test.mjs
 * PURPOSE: The setup's downloads carry on where they stopped (BL-279), and only a finished file with the right SHA-256 is used.
 * OVERVIEW: Takes the download function out of each setup script, runs it for real (curl, Windows PowerShell or bash) against a small
 *           server here that hangs up half way, changes the file, refuses the rest, or has no such thing as a part.
 * USAGE: npm test. windows.ps1 runs on Windows only; mac.sh and linux.sh in any bash (on Windows: Git Bash), not on a real Mac.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

const script = (f) => readFileSync(new URL(`../scripts/bootstrap/${f}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const file = randomBytes(3_000_000), sha = createHash("sha256").update(file).digest("hex"), part = `tool.zip.${sha.slice(0, 12)}.part`;

/** A server whose answers are `plan`, one after the other (the last one stays): cut = hang up after that many bytes. */
async function serve(plan) {
  const asked = [];
  const web = createServer((q, r) => {
    const range = /^bytes=(\d+)-$/.exec(q.headers.range || ""), from = range ? +range[1] : 0;
    const now = plan[Math.min(asked.length, plan.length - 1)]; asked.push(from);
    if (now.status) { r.writeHead(now.status); return r.end(); }
    if (from && from >= file.length) { r.writeHead(416, { "content-range": `bytes */${file.length}` }); return r.end(); }
    const partly = from && !now.whole, body = partly ? file.subarray(from) : file;
    r.writeHead(partly ? 206 : 200, { "content-length": body.length, ...(partly ? { "content-range": `bytes ${from}-${file.length - 1}/${file.length}` } : {}) });
    if (now.cut) r.write(body.subarray(0, now.cut), () => setTimeout(() => r.destroy(), 100)); else r.end(body);
  });
  await new Promise((ok) => web.listen(0, "127.0.0.1", () => ok(null)));
  return { asked, url: `http://127.0.0.1:${/** @type {any} */ (web.address()).port}/tool.zip`, stop: () => { web.closeAllConnections(); web.close(); } };
}
const gitBash = join(process.env.ProgramFiles || "C:/Program Files", "Git", "bin", "bash.exe");
const bash = process.platform === "win32" ? (existsSync(gitBash) ? gitBash : "") : "bash";
const cutOut = (text, from) => { const i = text.indexOf(from); assert.ok(i > 0, from); return text.slice(i, text.indexOf("\n}\n", i) + 3); };
/** Every script that Windows' own PowerShell runs begins with this line, and the download runs with it in the worst case: started from
 *  PowerShell 7 through Node, as with npx, where its modules come first (1 Jan 2027: "Get-FileHash is not recognized", and no setup). */
const OWN_MODULES = '$env:PSModulePath = (Join-Path $PSHOME "Modules") + ";" + $env:PSModulePath\n';
/** Every Mac has shasum. Git's bash started from Windows (GitHub's machines) has only sha256sum, which says the same. */
const NO_SHASUM = 'command -v shasum >/dev/null || shasum() { for f; do :; done; sha256sum "$f"; }';
const shells = {
  "windows.ps1": { skip: process.platform !== "win32" && "Windows only", run(dir, url) {
    const ps = `$ErrorActionPreference = "Stop"\n${OWN_MODULES}$LC = '${dir}'\nfunction Say($t) { Write-Host $t }\nfunction Ok($t) { Write-Host "OK $t" }\nfunction Fail($t) { Write-Host "FAIL $t"; exit 1 }\n${cutOut(script("windows.ps1"), "function Size(")}$got = Fetch '${url}' '${sha}' 'tool.zip'\nif ($got -isnot [string]) { exit 3 }  # the script uses the answer as a path\n`;
    writeFileSync(join(dir, "t.ps1"), ps);
    return ["powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dir, "t.ps1")]];
  } },
  ...Object.fromEntries(["linux.sh", "mac.sh"].map((f) => [f, { skip: !bash && "no bash here", run(dir, url) {
    const text = script(f), hash = f === "linux.sh" ? text.split("\n").find((l) => l.startsWith("sha() ")) : NO_SHASUM;
    writeFileSync(join(dir, "t.sh"), `set -u\nLC="$1"; say() { echo "$1"; }; ok() { echo "OK $1"; }; t() { printf '%s' "$1"; }; fail() { echo "FAIL $1"; exit 1; }\n${hash}\n${cutOut(text, "size() {").split("\n}\n")[0]}\n}\nfetch '${url}' '${sha}' tool.zip\n`);
    return [bash, [join(dir, "t.sh").replaceAll("\\", "/"), dir.replaceAll("\\", "/")]];
  } }])),
};

/** A module folder as PowerShell 7 has it: Windows' own loads this file with its own library, and is left without Get-FileHash. */
function seven(dir) {
  const at = join(dir, "seven", "Microsoft.PowerShell.Utility"); mkdirSync(at, { recursive: true });
  writeFileSync(join(at, "Microsoft.PowerShell.Utility.psd1"), "@{ GUID = '1DA87E53-152B-403E-98DC-74D7B4D63D59'; ModuleVersion = '7.0.0.0'; CompatiblePSEditions = @('Core'); PowerShellVersion = '3.0'; FunctionsToExport = @(); CmdletsToExport = @('Get-FileHash', 'Add-Type', 'Write-Host', 'New-Object', 'Start-Sleep', 'Write-Output'); NestedModules = @('Microsoft.PowerShell.Commands.Utility.dll') }");
  return join(dir, "seven");
}
test("every script for Windows' own PowerShell looks for its own modules first", () => {
  for (const f of ["../scripts/bootstrap/windows.ps1", "../scripts/bootstrap/window.ps1", "../scripts/bootstrap/doctor.ps1", "../py/studio/win/ocr.ps1", "../py/studio/win/say.ps1"])
    assert.ok(readFileSync(new URL(f, import.meta.url), "utf8").replace(/\r\n/g, "\n").includes(`\n${OWN_MODULES}`), f);
});

for (const [name, shell] of Object.entries(shells)) {
  const go = async (plan, before = null) => {
    const dir = mkdtempSync(join(tmpdir(), "lazycow-get-")), down = join(dir, "download"); mkdirSync(down);
    if (before) writeFileSync(join(down, part), before);
    const web = await serve(plan), [exe, args] = shell.run(dir, web.url);
    try {
      let said = "";
      const code = await new Promise((ok, no) => { const p = spawn(exe, args, { stdio: ["ignore", "pipe", "pipe"], env: { ...process.env, PSModulePath: [seven(dir), process.env.PSModulePath].join(";") } }); p.stdout.on("data", (d) => { said += d; }); p.stderr.resume(); p.on("error", no); p.on("close", ok); });
      const done = join(down, "tool.zip");
      return { code, said, asked: web.asked, right: existsSync(done) && readFileSync(done).equals(file), left: readdirSync(down) };
    } finally { web.stop(); rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
  };
  test(`${name}: a download that is cut off goes on from there, in the same run`, { skip: shell.skip, timeout: 90_000 }, async () => {
    const r = await go([{ cut: 1_000_000 }, { cut: 500_000 }, {}]);
    assert.ok(r.right && r.code === 0, r.said); assert.match(r.said, /OK tool\.zip \(fingerprint checked\)/); assert.match(r.said, /continuing tool\.zip from/);
    assert.equal(r.asked.length, 3); assert.equal(r.asked[0], 0); assert.ok(r.asked[1] > 0 && r.asked[2] > r.asked[1], String(r.asked));
    assert.deepEqual(r.left, ["tool.zip"], "no piece is left behind");
  });
  test(`${name}: a second start goes on with the piece of the first, and takes one that was already whole`, { skip: shell.skip, timeout: 90_000 }, async () => {
    const r = await go([{}], file.subarray(0, 2_000_000)); assert.ok(r.right, r.said); assert.deepEqual(r.asked, [2_000_000]);
    const whole = await go([{}], file); assert.ok(whole.right, whole.said); assert.deepEqual(whole.asked, [file.length]);
  });
  test(`${name}: a piece of another file, or one the server will not add to, starts again from nothing`, { skip: shell.skip, timeout: 90_000 }, async () => {
    const other = await go([{}], randomBytes(1_000_000)); assert.ok(other.right && other.code === 0, other.said); assert.deepEqual(other.asked, [1_000_000, 0]);
    const whole = await go([{ whole: true }], file.subarray(0, 1_000_000)); assert.ok(whole.right, whole.said); assert.deepEqual(whole.asked, [1_000_000, 0]);
  });
  test(`${name}: a wrong file is never used, and a lost connection keeps the piece for next time`, { skip: shell.skip, timeout: 90_000 }, async () => {
    const right = Buffer.from(file); file[5] ^= 1;  // what the server sends now is not what the fingerprint was made of
    try { const r = await go([{}]); assert.equal(r.code, 1); assert.match(r.said, /FAIL .*did not match its fingerprint/); assert.deepEqual(r.left, []); assert.equal(r.asked.length, 1); } finally { right.copy(file); }
    const gone = await go([{ cut: 1_000_000 }, { status: 503 }]); assert.equal(gone.code, 1); assert.match(gone.said, /FAIL Could not download/); assert.deepEqual(gone.left, [part]);
  });
}
