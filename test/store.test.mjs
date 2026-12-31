/**
 * FILE: test/store.test.mjs
 * PURPOSE: The Microsoft Store package's rules (scripts/store): its version number, a manifest Windows and the Store accept, what of
 *          the studio goes inside, and a start that keeps nothing in the program's own folder.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createServer } from "node:http";
import test from "node:test";
import { fileURLToPath, pathToFileURL } from "node:url";
import { DESCRIPTION, EXE, identityProblems, LOGOS, manifestXml, PARTS, partsText, SIGN_IN_EXE, staged, storeVersion } from "../scripts/store/manifest.mjs";
import { firstEnv, place, whoAnswers } from "../scripts/store/start.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url)), read = (/** @type {string} */ f) => readFileSync(join(ROOT, f), "utf8");
const ID = { name: "12345Someone.LazycowStudio", publisher: "CN=ABCD-1234", publisherDisplayName: "Some One & Co", displayName: "Lazycow Studio" };

test("the Store's version: four numbers, the first never 0, the last always 0, always going up", () => {
  assert.equal(storeVersion("0.69.0"), "1.69.0.0");
  assert.equal(storeVersion("0.69.12"), "1.69.12.0");
  assert.equal(storeVersion("1.0.0"), "2.0.0.0");
  const order = ["0.69.0", "0.69.1", "0.70.0", "1.0.0", "1.2.3"].map(storeVersion);
  assert.deepEqual([...order].sort((a, b) => a.localeCompare(b, undefined, { numeric: true })), order);
  for (const bad of ["0.69", "0.69.0-beta.1", "v0.69.0", "0.70000.0"]) assert.throws(() => storeVersion(bad));
  assert.match(storeVersion(JSON.parse(read("package.json")).version), /^[1-9]\d*\.\d+\.\d+\.0$/);
});

test("the manifest: this app, no more rights than it needs, off at sign-in until the person wants it", () => {
  const m = manifestXml(ID, "0.69.0");
  assert.match(m, /<Identity Name="12345Someone\.LazycowStudio" Publisher="CN=ABCD-1234" Version="1\.69\.0\.0" ProcessorArchitecture="x64" \/>/);
  assert.match(m, /<PublisherDisplayName>Some One &amp; Co<\/PublisherDisplayName>/);
  assert.deepEqual([...m.matchAll(/<(?:\w+:)?Capability Name="([^"]+)"/g)].map((x) => x[1]), ["runFullTrust"]);
  assert.match(m, new RegExp(`Executable="${EXE}" uap10:RuntimeBehavior="packagedClassicApp" uap10:TrustLevel="mediumIL"`));
  assert.match(m, new RegExp(`windows\\.startupTask" Executable="${SIGN_IN_EXE}"[\\s\\S]*Enabled="false"`));
  assert.deepEqual([...m.matchAll(/<Resource Language="([^"]+)"/g)].map((x) => x[1]), Object.keys(DESCRIPTION));
  for (const [, file] of m.matchAll(/Assets\\(\w+)\.png/g)) assert.ok(LOGOS.some((l) => l.file === `${file}.scale-100.png`), `no picture for ${file}`);
});

test("identity.json is the only place the owner fills in, and says what is missing", () => {
  assert.deepEqual(identityProblems(ID), []);
  assert.ok(identityProblems({ ...ID, publisher: "Someone" })[0].startsWith("publisher"));
  const now = JSON.parse(read("scripts/store/identity.json"));
  assert.deepEqual(identityProblems(now).filter((w) => !/placeholder/.test(w)), [], "well formed, with or without the owner's values");
});

test("what goes into the package: the studio, not its tests, its makers' tools or anyone's keys", () => {
  for (const f of ["server/review.mjs", "server/own.mjs", "scripts/launch.mjs", "scripts/post-stills.mjs", "scripts/film-web.mjs", "scripts/store/start.mjs", "py/studio/reels.py", "py/spare.py", "py/requirements-win.lock",
    "src/index.ts", "shared/looks.json", "public/fonts/x.ttf", "examples/sample-cafe/brand.json", "docs/openapi.yaml", "docs/THIRD_PARTY_NOTICES.md", ".env.example", "package.json", "package-lock.json", "tsconfig.json", "LICENSE", "NOTICE", "a-new-folder/new.mjs"]) assert.ok(staged(f), f);
  for (const f of [".env", ".env.local", "py/.env", ".github/workflows/ci.yml", ".gitignore", "test/store.test.mjs", "py/tests/test_ai.py", "docs/img/approve.gif", "packages/lazycow/lib/env.mjs", "scripts/bootstrap/windows.ps1", "scripts/setup.mjs",
    "scripts/store/build.mjs", "scripts/store/identity.json", "scripts/release.mjs", "Start Lazycow.cmd", "Dockerfile", "py/studio/__pycache__/x.pyc", "node_modules/x/y.js"]) assert.ok(!staged(f), f);
});

test("nothing the installed studio starts or serves was left out", () => {
  const code = ["server/review.mjs", "server/mcp.mjs", "scripts/launch.mjs", "scripts/autostart.mjs", "scripts/store/start.mjs"].map(read).join("\n");
  for (const [, f] of code.matchAll(/join\(ROOT, "scripts", "([\w-]+\.mjs)"/g)) assert.ok(staged(`scripts/${f}`), f);
  for (const [, f] of read("server/review.mjs").matchAll(/"(docs\/[\w./-]+)"/g)) if (existsSync(join(ROOT, f))) assert.ok(staged(f), f);
});

test("everything kept goes into one folder of the person's; the programs are named anew at every start", () => {
  const at = place(join("P", "pkg"), join("U", "Lazycow")), home = join("U", "Lazycow");
  for (const k of ["STUDIO_OWN_DIR", "STUDIO_HOME", "STUDIO_TOOLS", "NUMBA_CACHE_DIR", "MPLCONFIGDIR", "HF_HOME"]) assert.ok(at.env[k].startsWith(home), k);
  for (const k of ["STUDIO_PY", "STUDIO_FFMPEG", "STUDIO_FFPROBE", "STUDIO_CLIP_WEIGHTS"]) assert.ok(at.env[k].startsWith(join("P", "pkg")), k);
  const env = firstEnv(read(".env.example"), at);
  assert.match(env, new RegExp(`^STUDIO_DATA=${at.data.replace(/[\\.]/g, "\\$&")}\r?$`, "m"));
  assert.match(env, /^# STUDIO_PY=\r?$/m);
  assert.doesNotMatch(env, /^[A-Z0-9_]+=\r?$/m, "an empty folder would be the program's own");
  assert.doesNotMatch(env, /pkg/, "an update installs the programs somewhere else, so no path of theirs is saved");
  assert.equal(at.env.STUDIO_STORE, "1");
});

test("own folder: settings and cut clips follow STUDIO_OWN_DIR, and stay beside the code without it", () => {
  const ask = (/** @type {Record<string, string>} */ env) => spawnSync(process.execPath, ["--input-type=module", "-e",
    `import { ownDir, STORE } from ${JSON.stringify(pathToFileURL(join(ROOT, "server", "own.mjs")).href)}; import { startupState, setStartup } from ${JSON.stringify(pathToFileURL(join(ROOT, "scripts", "autostart.mjs")).href)};
     let no = ""; if (STORE) try { setStartup(true, "nowhere"); } catch (e) { no = e.message; } console.log(JSON.stringify([ownDir("code"), STORE, STORE ? startupState("x") : null, no]));`],
  { encoding: "utf8", env: { ...process.env, STUDIO_OWN_DIR: "", STUDIO_STORE: "", ...env } });
  assert.deepEqual(JSON.parse(ask({}).stdout), ["code", false, null, ""]);
  const [dir, store, startup, no] = JSON.parse(ask({ STUDIO_OWN_DIR: "kept", STUDIO_STORE: "1" }).stdout);
  assert.deepEqual([dir, store, startup.supported, startup.store], ["kept", true, false, true]);
  assert.match(no, /Windows holds this switch/);
});

test("every part has a licence and a source, and the list says so", () => {
  for (const p of PARTS) assert.ok(p.licence && p.source && p.folder, p.name);
  for (const word of ["Remotion", "GPL-3.0", "LGPL", "Apache-2.0"]) assert.ok(partsText().includes(word), word);
});

test("the launcher is C# 5, which is what Windows itself can compile", { skip: process.platform !== "win32" }, () => {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-store-")), csc = join(process.env.SystemRoot || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  if (!existsSync(csc)) return;
  try {
    mkdirSync(dir, { recursive: true });
    const r = spawnSync(csc, ["/nologo", "/target:winexe", "/warnaserror+", `/out:${join(dir, "x.exe")}`, "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll", join(ROOT, "scripts", "store", "Launcher.cs")], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stdout);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("another program on the studio's port is not taken for the studio", async () => {
  /** @param {string} text */
  const asked = async (text) => {
    const s = createServer((_, res) => res.end(text));
    await new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(null)));
    const { port } = /** @type {import("node:net").AddressInfo} */ (s.address()), who = await whoAnswers(port);
    s.closeAllConnections(); await new Promise((ok) => s.close(ok));
    return { who, port };
  };
  assert.equal((await asked("hello")).who, "other");
  assert.equal((await asked('{"ok":true}')).who, "other");
  const ours = await asked('{"ok":true,"version":"0.69.0","project":"main"}');
  assert.equal(ours.who, "studio");
  assert.equal(await whoAnswers(ours.port), "", "nobody there any more");
});

test("a studio with an API token is known by it, not taken for another program", async () => {
  const full = '{"ok":true,"version":"0.69.0","project":"main"}';
  const s = createServer((q, r) => r.end(q.headers.authorization === "Bearer only-for-this-test" ? full : '{"ok":true}'));
  await new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(null)));
  const { port } = /** @type {import("node:net").AddressInfo} */ (s.address());
  try {
    assert.equal(await whoAnswers(port, "only-for-this-test"), "studio");
    assert.equal(await whoAnswers(port), "other");
  } finally { s.closeAllConnections(); await new Promise((ok) => s.close(ok)); }
});
