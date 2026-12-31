/**
 * FILE: scripts/store/build.mjs
 * PURPOSE: Build the Microsoft Store package (.msix) with one command. docs/store.md is the owner's list around it.
 * OVERVIEW: 1. the public files (scripts/public-export.mjs: only what is committed, checked for private words; in a public clone, HEAD);
 *           2. everything the studio needs, at the versions the double-click setup uses (scripts/bootstrap/versions.json, the lock
 *              files), each download checked against its SHA-256: Node, its packages, the drawing browser, Python with its packages,
 *              ffmpeg, the picture models;
 *           3. the program Windows starts (Launcher.cs), the pictures (server/brand), the licences, the manifest;
 *           4. makeappx pack, which refuses a manifest that is not valid.
 *           The package is not signed: the Store signs it. Nothing is uploaded or installed.
 * DEPENDENCIES: git; the Windows SDK (makeappx, makepri); the C# compiler in Windows; the internet, the first time
 * USAGE: node scripts/store/build.mjs [--out <folder outside this repository>]     (default: ../store-out)
 * NOTES: About 5 GB of disk. Downloads and finished parts stay in <out>/cache and <out>/stage, so a second run is short. Delete the
 *        folder to start again. Windows only.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, createReadStream, createWriteStream, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, isAbsolute, join, relative, resolve } from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
import { DESCRIPTION, EXE, identityProblems, LOGOS, manifestXml, partsText, SIGN_IN_EXE, staged, storeVersion, YELLOW } from "./manifest.mjs";

const HERE = dirname(fileURLToPath(import.meta.url)), ROOT = resolve(HERE, "..", "..");
const at = process.argv.indexOf("--out"), OUT = resolve(at > 0 ? process.argv[at + 1] || "" : join(ROOT, "..", "store-out"));
const STAGE = join(OUT, "stage"), CACHE = join(OUT, "cache"), APP = join(STAGE, "app"), PYDIR = join(STAGE, "python");
const read = (/** @type {string} */ p) => readFileSync(p, "utf8"), json = (/** @type {string} */ p) => JSON.parse(read(p));
const LONGEST_PATH = 160;
const HF = "https://huggingface.co/timm/vit_base_patch32_clip_224.openai/resolve/a6f597a30f7b82c51704746581f9a4e41421e878/open_clip_model.safetensors";

const MODELS = [
  { file: "clip-vit-b-32.safetensors", url: HF, sha256: "e6d1bd7789aa45192b3bf90570a789b478bae1b74ebcce7eddd908e83a2b7c31", cached: () => hfCache("models--timm--vit_base_patch32_clip_224.openai", "open_clip_model.safetensors") },
  { file: "sa_0_4_vit_b_32_linear.pth", url: "https://github.com/LAION-AI/aesthetic-predictor/raw/814214009feff106add4bb983807704ccdd5a0db/sa_0_4_vit_b_32_linear.pth", sha256: "c7b14cead230694acc7b9447974d3cad78003c72da032e402a303b6c2429e85f" },
  { file: "face_detection_yunet_2023mar.onnx", url: "https://github.com/opencv/opencv_zoo/raw/f12e12798e8314f7c074a6656816c048dcc95b7a/models/face_detection_yunet/face_detection_yunet_2023mar.onnx", sha256: "8f2383e4dd3cfbb4553ea8718107fc0423210dc964f9f4280604804ed2552fa4" },
];
/** The same file in this computer's Hugging Face folder, when the studio already fetched it here. */
function hfCache(/** @type {string} */ repo, /** @type {string} */ file) {
  const dir = join(process.env.HF_HOME || join(homedir(), ".cache", "huggingface"), "hub", repo, "snapshots");
  return existsSync(dir) ? readdirSync(dir).map((d) => join(dir, d, file)).find((p) => existsSync(p)) || "" : "";
}

const say = (/** @type {string} */ s) => console.log(s);
/** @param {string} exe @param {string[]} args @param {{cwd?: string, env?: Record<string, string | undefined>, quiet?: boolean}} [o] */
function run(exe, args, { cwd = OUT, env = {}, quiet = false } = {}) {
  const r = spawnSync(exe, args, { cwd, env: { ...process.env, ...env }, encoding: "utf8", windowsHide: true, maxBuffer: 1 << 28, stdio: quiet ? "pipe" : ["ignore", "inherit", "inherit"] });
  if (r.status !== 0) throw new Error(`${basename(exe)} ${args.slice(0, 3).join(" ")} failed (${r.error?.message || r.status}). ${(r.stdout || "").slice(-1500)}${(r.stderr || "").slice(-1500)}`);
  return r.stdout || "";
}
async function sha(/** @type {string} */ file) { const h = createHash("sha256"); await pipeline(createReadStream(file), h); return h.digest("hex"); }

/** A download, checked and kept in <out>/cache. */
async function fetched(/** @type {string} */ url, /** @type {string} */ want, /** @type {string} */ name, /** @type {string} */ have = "") {
  const file = join(CACHE, name);
  if (existsSync(file) && (await sha(file)) === want) return file;
  if (have && (await sha(have)) === want) { cpSync(have, file, { dereference: true }); return file; }
  say(`  downloading ${name}`);
  for (let left = 3; ; left--) {  // a site that answers late or stops halfway is asked again
    try {
      const r = await fetch(url, { redirect: "follow" });
      if (!r.ok || !r.body) throw new Error(String(r.status));
      await pipeline(Readable.fromWeb(/** @type {any} */ (r.body)), createWriteStream(`${file}.part`));
      break;
    } catch (e) { if (left === 1) throw new Error(`${url}: ${e.message} ${e.cause?.message || ""}`); }
  }
  const got = await sha(`${file}.part`);
  if (got !== want) { rmSync(`${file}.part`); throw new Error(`${name}: its SHA-256 is ${got}, not ${want}. Not used.`); }
  renameSync(`${file}.part`, file);
  return file;
}
/** A .zip unpacked once into <out>/cache (Windows' own tar reads zip). */
function unzipped(/** @type {string} */ zip) {
  const dir = zip.replace(/\.zip$/, "");
  if (!existsSync(dir)) { rmSync(`${dir}.new`, { recursive: true, force: true }); mkdirSync(`${dir}.new`); run(join(process.env.SystemRoot || "C:\\Windows", "System32", "tar.exe"), ["-xf", zip, "-C", `${dir}.new`]); renameSync(`${dir}.new`, dir); }
  return dir;
}
/** Do `work` unless this part was finished from the same inputs. */
function once(/** @type {string} */ part, /** @type {string} */ inputs, /** @type {() => void} */ work) {
  const mark = join(CACHE, `${part}.done`), id = createHash("sha256").update(inputs).digest("hex");
  if (existsSync(mark) && read(mark) === id) return say(`  ${part}: as before`);
  rmSync(mark, { force: true });
  work();
  writeFileSync(mark, id);
}
const size = (/** @type {string} */ p) => { let n = 0, files = 0, longest = ""; for (const e of readdirSync(p, { recursive: true, withFileTypes: true })) if (e.isFile()) { const f = join(e.parentPath, e.name); n += statSync(f).size; files++; if (f.length > longest.length) longest = f; } return { mb: Math.round(n / 1e6), files, longest: relative(STAGE, longest) }; };
function sdk(/** @type {string} */ name) {
  const kits = join(process.env["ProgramFiles(x86)"] || "C:\\Program Files (x86)", "Windows Kits", "10", "bin");
  const found = existsSync(kits) ? readdirSync(kits).filter((v) => /^10\./.test(v)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true })).map((v) => join(kits, v, "x64", name)).find((p) => existsSync(p)) : "";
  if (!found) throw new Error(`${name} is not here. Install the Windows SDK (winget install Microsoft.WindowsSDK), then run this again.`);
  return found;
}

/* 1. The public files. */
function exportApp() {
  const from = join(OUT, "export");
  rmSync(from, { recursive: true, force: true });
  const script = join(ROOT, "scripts", "public-export.mjs");
  // The export's other check, against the public repository, guards a release; nothing is pushed from here.
  if (existsSync(script)) run(process.execPath, [script, "--out", from, "--overwrite-public"], { cwd: ROOT });
  else run("git", ["checkout-index", "-a", `--prefix=${from.replace(/\\/g, "/")}/`], { cwd: ROOT });
  mkdirSync(APP, { recursive: true });
  for (const name of readdirSync(APP)) if (name !== "node_modules") rmSync(join(APP, name), { recursive: true, force: true });
  let n = 0;
  for (const e of readdirSync(from, { recursive: true, withFileTypes: true })) {
    if (!e.isFile()) continue;
    const path = relative(from, join(e.parentPath, e.name));
    if (!staged(path.replace(/\\/g, "/"))) continue;
    mkdirSync(dirname(join(APP, path)), { recursive: true });
    cpSync(join(from, path), join(APP, path));
    n++;
  }
  say(`  ${n} files`);
}

/* 2. The parts. */
async function parts() {
  const V = json(join(ROOT, "scripts", "bootstrap", "versions.json")), win = "win-x64";
  const nodeHome = join(unzipped(await fetched(V.node[win].url, V.node[win].sha256, `node-${V.node.version}.zip`)), V.node[win].dir);
  mkdirSync(join(STAGE, "node"), { recursive: true });
  for (const f of ["node.exe", "LICENSE"]) cpSync(join(nodeHome, f), join(STAGE, "node", f));
  const node = join(STAGE, "node", "node.exe"), PATH = `${nodeHome};${process.env.PATH}`;

  once("node_modules", read(join(APP, "package-lock.json")) + V.node.version, () => {
    rmSync(join(APP, "node_modules"), { recursive: true, force: true });
    run(node, [join(nodeHome, "node_modules", "npm", "bin", "npm-cli.js"), "ci", "--omit=dev", "--no-audit", "--no-fund", "--loglevel=error"], { cwd: APP, env: { PATH } });
    run(node, [join(APP, "node_modules", "@remotion", "cli", "remotion-cli.js"), "browser", "ensure"], { cwd: APP, env: { PATH } });
  });

  const lock = join(APP, "py", "requirements-win.lock");
  const uv = join(unzipped(await fetched(V.uv[win].url, V.uv[win].sha256, `uv-${V.uv.version}.zip`)), "uv.exe");
  once("python", read(lock) + V.python + V.uv.version, () => {
    const env = { UV_PYTHON_INSTALL_DIR: join(CACHE, "python"), UV_NO_MODIFY_PATH: "1", UV_LINK_MODE: "copy", UV_PYTHON_PREFERENCE: "only-managed", VIRTUAL_ENV: undefined };
    run(uv, ["python", "install", V.python, "--no-bin", "--no-registry"], { env });
    const found = run(uv, ["python", "find", V.python, "--no-project"], { env, quiet: true }).trim();
    if (!found.startsWith(join(CACHE, "python"))) throw new Error(`uv found another Python: ${found}`);
    rmSync(PYDIR, { recursive: true, force: true });
    cpSync(dirname(found), PYDIR, { recursive: true, dereference: true });
    rmSync(join(PYDIR, "Lib", "EXTERNALLY-MANAGED"), { force: true });
    run(uv, ["pip", "sync", "--python", join(PYDIR, "python.exe"), "--torch-backend", "cpu", "--require-hashes", lock], { env });
    // What a program that only runs never reads: building tools, tests, the window toolkit, the installers.
    for (const p of ["include", "libs", "Scripts", "tcl", "Lib/test", "Lib/idlelib", "Lib/tkinter", "Lib/turtledemo", "Lib/ensurepip", "Lib/site-packages/pip", "Lib/site-packages/torch/include", "Lib/site-packages/torch/share"]) rmSync(join(PYDIR, p), { recursive: true, force: true });
    for (const e of readdirSync(join(PYDIR, "Lib", "site-packages", "torch"), { recursive: true, withFileTypes: true })) if (e.isFile() && e.name.endsWith(".lib")) rmSync(join(e.parentPath, e.name));
  });
  // Compiled beside the code while it can still be written to: nothing can be, once installed. By content, not by date.
  run(join(PYDIR, "python.exe"), ["-m", "compileall", "-q", "-j", "4", "--invalidation-mode", "unchecked-hash", join(APP, "py")], { env: { PYTHONDONTWRITEBYTECODE: undefined } });
  once("pyc", read(join(CACHE, "python.done")), () => {
    // A package may carry a file for another Python that does not compile: that is no fault of ours, so the exit code is not asked.
    spawnSync(join(PYDIR, "python.exe"), ["-m", "compileall", "-q", "-j", "4", "--invalidation-mode", "unchecked-hash", join(PYDIR, "Lib")], { stdio: "ignore", windowsHide: true });
  });

  const ff = join(unzipped(await fetched(V.ffmpeg[win].url, V.ffmpeg[win].sha256, `ffmpeg-${V.ffmpeg.version}.zip`)), V.ffmpeg[win].dir);
  mkdirSync(join(STAGE, "ffmpeg"), { recursive: true });
  for (const f of ["bin/ffmpeg.exe", "bin/ffprobe.exe", "LICENSE", "README.txt"]) cpSync(join(ff, f), join(STAGE, "ffmpeg", basename(f)));
  writeFileSync(join(STAGE, "ffmpeg", "SOURCE.txt"), [`FFmpeg ${V.ffmpeg.version}, built by gyan.dev, unchanged. Licence: GPL version 3 (LICENSE beside this file).`,
    `The program:     ${V.ffmpeg[win].url}`, `FFmpeg's source: https://ffmpeg.org/releases/ffmpeg-${V.ffmpeg.version}.tar.xz`,
    "The libraries in it, with their versions: README.txt beside this file. How it is built and where each source is: https://www.gyan.dev/ffmpeg/builds/",
    "You may have the complete source of this version from us as well: write to the support contact on the app's Store page.", ""].join("\r\n"));

  mkdirSync(join(STAGE, "models"), { recursive: true });
  for (const m of MODELS) cpSync(await fetched(m.url, m.sha256, m.file, m.cached?.() || ""), join(STAGE, "models", m.file));
}

/* 3. The program, the pictures, the licences, the manifest. */
function launcher() {
  const csc = join(process.env.SystemRoot || "C:\\Windows", "Microsoft.NET", "Framework64", "v4.0.30319", "csc.exe");
  for (const exe of [EXE, SIGN_IN_EXE]) run(csc, ["/nologo", "/target:winexe", "/platform:x64", "/optimize+", `/out:${join(STAGE, exe)}`, `/win32icon:${join(ROOT, "server", "brand", "favicon.ico")}`, "/reference:System.Windows.Forms.dll", "/reference:System.Drawing.dll", join(HERE, "Launcher.cs")]);
}
async function pictures(/** @type {string} */ dir) {
  const { chromium } = await import("playwright-core");
  const shell = readdirSync(join(APP, "node_modules", ".remotion"), { recursive: true, encoding: "utf8" }).find((f) => f.endsWith("chrome-headless-shell.exe"));
  const browser = await chromium.launch({ executablePath: join(APP, "node_modules", ".remotion", shell || "") });
  const page = await browser.newPage(), svg = readFileSync(join(ROOT, "server", "brand", "lazycow-mark.svg")).toString("base64");
  const draw = async (/** @type {string} */ to, /** @type {number} */ w, /** @type {number} */ h, /** @type {number} */ mark, back = "transparent") => {
    const n = Math.round(Math.min(w, h) * mark);
    await page.setViewportSize({ width: w, height: h });
    await page.setContent(`<body style="margin:0;width:${w}px;height:${h}px;display:grid;place-items:center;background:${back}"><img src="data:image/svg+xml;base64,${svg}" width="${n}" height="${n}"></body>`);
    await page.screenshot({ path: to, omitBackground: back === "transparent", type: "png" });
  };
  for (const l of LOGOS) await draw(join(dir, l.file), l.w, l.h, l.mark);
  mkdirSync(join(OUT, "listing"), { recursive: true });  // for Partner Center's own form, not for the package
  await draw(join(OUT, "listing", "store-logo-300x300.png"), 300, 300, 0.8, YELLOW);
  await draw(join(OUT, "listing", "poster-1080x1080.png"), 1080, 1080, 0.7, YELLOW);
  await browser.close();
}
async function dress(/** @type {any} */ id, /** @type {string} */ version) {
  launcher();
  mkdirSync(join(STAGE, "licences"), { recursive: true });
  writeFileSync(join(STAGE, "licences", "PARTS.txt"), partsText());
  for (const f of ["LICENSE", "NOTICE", "docs/THIRD_PARTY_NOTICES.md"]) cpSync(join(APP, f), join(STAGE, "licences", basename(f)));
  // The resource index is made in a folder of its own: it would list every file of the package.
  const dir = join(OUT, "resources");
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(join(dir, "Assets"), { recursive: true });
  await pictures(join(dir, "Assets"));
  for (const [lang, text] of Object.entries(DESCRIPTION)) {
    mkdirSync(join(dir, "Strings", lang), { recursive: true });
    writeFileSync(join(dir, "Strings", lang, "Resources.resw"), `<?xml version="1.0" encoding="utf-8"?>\n<root>\n  <resheader name="resmimetype"><value>text/microsoft-resx</value></resheader>\n  <resheader name="version"><value>2.0</value></resheader>\n  <data name="Description" xml:space="preserve"><value>${text}</value></data>\n</root>\n`);
  }
  for (const to of [dir, STAGE]) writeFileSync(join(to, "AppxManifest.xml"), manifestXml(id, version));
  const makepri = sdk("makepri.exe"), config = join(OUT, "priconfig.xml");
  run(makepri, ["createconfig", "/cf", config, "/dq", "en-US", "/pv", "10.0.0", "/o"], { quiet: true });
  const text = readFileSync(config), xml = text[0] === 0xff ? text.toString("utf16le").slice(1) : text.toString("utf8");
  writeFileSync(config, xml.replace(/<packaging>[\s\S]*?<\/packaging>/, "").replace(/encoding="[^"]*"/, 'encoding="UTF-8"'));  // one index: no separate language packs
  run(makepri, ["new", "/pr", dir, "/cf", config, "/mn", join(dir, "AppxManifest.xml"), "/of", join(STAGE, "resources.pri"), "/o"], { quiet: true });
  rmSync(join(STAGE, "Assets"), { recursive: true, force: true });
  cpSync(join(dir, "Assets"), join(STAGE, "Assets"), { recursive: true });
}

async function main() {
  if (process.platform !== "win32") throw new Error("The Store package is built on Windows.");
  const rel = relative(ROOT, OUT);
  if (at > 0 && !process.argv[at + 1] || !rel || (!rel.startsWith("..") && !isAbsolute(rel))) throw new Error("--out: a folder outside this repository");
  const id = json(join(HERE, "identity.json")), version = json(join(ROOT, "package.json")).version, wrong = identityProblems(id);
  if (wrong.some((w) => !/placeholder/.test(w))) throw new Error(`scripts/store/identity.json\n  ${wrong.join("\n  ")}`);
  sdk("makeappx.exe");
  mkdirSync(CACHE, { recursive: true });
  if (existsSync(join(ROOT, ".git")) && execFileSync("git", ["status", "--porcelain", "-uno"], { cwd: ROOT, encoding: "utf8" }).trim()) say("Note: changes that are not committed are not in the package.");
  say(`Lazycow Studio ${version} -> Store version ${storeVersion(version)}, in ${OUT}`);
  say("1/4 the public files"); exportApp();
  say("2/4 the parts"); await parts();
  say("3/4 the program, pictures, licences and manifest"); await dress(id, version);
  const inside = Object.fromEntries(readdirSync(STAGE, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => [e.name, size(join(STAGE, e.name))]));
  // Windows puts about 95 letters in front of each (C:\Program Files\WindowsApps\<name>_<version>_x64__<publisher>\), and many programs stop at 260.
  const long = Object.values(inside).map((x) => x.longest).find((p) => p.length > LONGEST_PATH);
  if (long) throw new Error(`This path is too long for an installed app (${long.length} letters, ${LONGEST_PATH} at most): ${long}`);
  say("4/4 packing (some minutes)");
  const msix = join(OUT, `LazycowStudio_${storeVersion(version)}_x64.msix`);
  run(sdk("makeappx.exe"), ["pack", "/o", "/h", "SHA256", "/d", STAGE, "/p", msix], { quiet: true });
  const report = { package: msix, megabytes: Math.round(statSync(msix).size / 1e6), sha256: await sha(msix), inside };
  writeFileSync(join(OUT, "report.json"), JSON.stringify(report, null, 2));
  say(JSON.stringify(report, null, 2));
  if (wrong.length) say(`\nFor testing only: the Store refuses it until scripts/store/identity.json has the owner's values.\n  ${wrong.join("\n  ")}`);
}
main().catch((e) => { console.error(e.message); process.exit(1); });
