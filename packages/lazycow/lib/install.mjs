/**
 * FILE: packages/lazycow/lib/install.mjs
 * PURPOSE: `lazycow install`: download this version's release zip, check it against the SHA-256 baked into this
 *          package, unpack it, and start the double-click setup. `lazycow update`: the same zip over the studio that is there.
 * OVERVIEW: The zip and its hash come from the same release as this package (lib/release.json, written by
 *           scripts/build-packages.mjs), so a changed or swapped download is refused. Nothing runs before the hash
 *           matches. The setup itself (scripts/bootstrap in the zip) pins and checks its own downloads.
 *           Nothing at the chosen place is ever deleted: it must be new or an empty folder. The zip is unpacked beside
 *           it, on the same drive, and moved in when it is whole.
 *           An update replaces the program's own files and no others: settings (.env), the data folder and the reels are
 *           not in a release. Each file it replaces is kept in before-update-<old version>, and put back if it fails.
 * DEPENDENCIES: node:crypto, node:fs, node:os, node:path, node:child_process, global fetch
 * Part of Lazycow Studio by kensaurus (https://kensaur.us). Apache-2.0.
 */
import { createHash } from "node:crypto";
import { copyFileSync, createReadStream, createWriteStream, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, renameSync, rmSync, statSync } from "node:fs";
import { cp } from "node:fs/promises";
import { homedir, tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { spawn, spawnSync } from "node:child_process";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { studioDir, studioTarget } from "./env.mjs";

const RELEASE = JSON.parse(readFileSync(new URL("./release.json", import.meta.url), "utf8"));

export function defaultDir() {
  return join(homedir(), "Lazycow Studio");
}

export async function sha256File(file) {
  const h = createHash("sha256");
  await pipeline(createReadStream(file), h);
  return h.digest("hex");
}

function say(msg) { process.stderr.write(msg + "\n"); }

async function download(url, file) {
  const res = await fetch(url, { redirect: "follow", signal: AbortSignal.timeout(15 * 60_000) });
  if (res.status === 404) {
    throw new Error(`Lazycow Studio ${RELEASE.version} is not on GitHub Releases yet (${url} answers 404). ` +
      "Try again once it is out: https://github.com/kensaurus/lazycow-studio/releases. The MCP server (npx -y lazycow mcp) and the API client work with a studio you already have.");
  }
  if (!res.ok || !res.body) throw new Error(`Download failed: HTTP ${res.status} from ${url}`);
  const total = Number(res.headers.get("content-length")) || 0;
  let got = 0, shown = -1;
  const counted = Readable.fromWeb(res.body).on("data", (c) => {
    got += c.length;
    const pct = total ? Math.floor((got / total) * 10) : -1;
    if (pct !== shown && pct >= 0) { shown = pct; process.stderr.write(`\r  ${pct * 10}% of ${(total / 1e6).toFixed(0)} MB`); }
  });
  await pipeline(counted, createWriteStream(file));
  if (total) process.stderr.write("\n");
}

function unzip(zip, into) {
  mkdirSync(into, { recursive: true });
  // Windows: its own bsdtar by full path (a "tar" earlier on PATH, such as Git's GNU tar, reads "C:" as a host),
  // then PowerShell's Expand-Archive.
  const sys = join(process.env.SystemRoot || "C:\\Windows", "System32");
  const tries = process.platform === "win32" ? [[join(sys, "tar.exe"), ["-xf", zip, "-C", into]],
    [join(sys, "WindowsPowerShell", "v1.0", "powershell.exe"), ["-NoProfile", "-Command", "Expand-Archive", "-LiteralPath", zip, "-DestinationPath", into, "-Force"]]]
    : process.platform === "darwin" ? [["ditto", ["-x", "-k", zip, into]], ["unzip", ["-q", zip, "-d", into]]]
    : [["unzip", ["-q", zip, "-d", into]], ["bsdtar", ["-xf", zip, "-C", into]]];
  for (const [cmd, args] of tries) {
    const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...process.env, PSModulePath: undefined } });  // PowerShell 7's modules do not load in Windows' own
    if (r.status === 0) return;
  }
  throw new Error(`Could not unpack ${zip}${process.platform === "linux" ? " (it needs unzip: sudo apt install unzip, or bsdtar)" : ""}.`);
}

const pause = (ms) => new Promise((r) => setTimeout(r, ms));
/** One file or folder to its place. A virus scanner holds new files for a moment on Windows, so a refusal is tried again;
 *  another drive (the chosen folder is a link or a mounted volume) is copied to. */
async function move(from, to, over = false) {
  for (let i = 0; ; i++) {
    try { return renameSync(from, to); } catch (e) {
      if (e.code === "EXDEV") return cp(from, to, { recursive: true, force: over, errorOnExist: !over });
      if (!["EPERM", "EACCES", "EBUSY"].includes(e.code) || i >= 9) throw e;
    }
    await pause(300);
  }
}

/** The unpacked studio to the chosen folder: a new name, or into the empty folder that is there. */
export async function place(from, dir) {
  if (!existsSync(dir)) return move(from, dir);
  if (!statSync(dir).isDirectory() || readdirSync(dir).length) throw new Error(`${dir} is no longer an empty folder, so nothing was put there.`);
  for (const name of readdirSync(from)) await move(join(from, name), join(dir, name));
}

/**
 * What can be refused at once, before the machine check and before any download: Lazycow already in the folder, a
 * folder that is not empty, a file where the folder should go, a local --zip that is not this release. (17 Nov: on a small CI Mac the doctor answered
 * BLOCKED first, so a wrong zip was reported as a slow machine.)
 * @param {{ dir?: string, zip?: string }} opts
 */
export async function precheck(opts = {}) {
  const dir = resolve(opts.dir || defaultDir());
  if (existsSync(join(dir, "package.json"))) {
    let name = "";
    try { name = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")).name; } catch { /* not ours */ }
    if (name === "lazycow-studio") throw new Error(`Lazycow Studio is already in ${dir}. Open it with: npx lazycow open (or double-click "Start Lazycow" there).`);
  }
  if (existsSync(dir) && !statSync(dir).isDirectory()) {
    throw new Error(`${dir} is a file. Choose an empty or new folder: npx lazycow install --dir "<folder>"`);
  }
  if (existsSync(dir) && readdirSync(dir).length) {
    throw new Error(`${dir} is not empty. Choose an empty or new folder: npx lazycow install --dir "<folder>"`);
  }
  if (opts.zip) await checkZip(resolve(opts.zip));
  return dir;
}

async function checkZip(zip) {
  const got = await sha256File(zip);
  if (got !== RELEASE.sha256) {
    throw new Error(`The download does not match this release (SHA-256 ${got}, expected ${RELEASE.sha256}). Nothing was installed.`);
  }
  return got;
}

/** The setup in this terminal, for a computer that has no window to hand it to, or when no question may be asked. */
function setupHere(dir, script, opts) {
  const args = [join(dir, "scripts", "bootstrap", script), ...(opts.yes ? ["--yes"] : []), ...(opts.force ? ["--force"] : [])];
  say("Setting up in this terminal. It installs Node, Python and ffmpeg for Lazycow only (about 10 minutes).");
  if (spawnSync("bash", args, { stdio: "inherit" }).status === 0) return true;
  say(`The setup stopped. Run it again (it carries on where it stopped): bash "${args[0]}"`);
  return false;
}

/** This release, downloaded (or opts.zip), checked, unpacked beside `dir` and handed to `put(folder)`. @returns its SHA-256 */
async function withRelease(dir, opts, what, put) {
  const work = mkdtempSync(join(tmpdir(), `lazycow-${RELEASE.version}-`));
  const zip = opts.zip ? resolve(opts.zip) : join(work, RELEASE.zip);
  let got = "", beside = "";
  try {
    if (!opts.zip) {
      const url = opts.url || RELEASE.url;
      say(`Downloading Lazycow Studio ${RELEASE.version} from ${url}`);
      await download(url, zip);
    }
    got = await checkZip(zip);
    say(`SHA-256 ok: ${got}`);

    mkdirSync(dirname(dir), { recursive: true });
    beside = mkdtempSync(join(dirname(dir), ".lazycow-unpacking-"));
    const unpacked = join(beside, "studio");
    unzip(zip, unpacked);
    const top = readdirSync(unpacked);
    const inner = top.length === 1 && statSync(join(unpacked, top[0])).isDirectory() ? join(unpacked, top[0]) : unpacked;
    if (!existsSync(join(inner, "README.TXT"))) throw new Error("The zip does not look like a Lazycow Studio release (no README.TXT).");
    await put(inner);
  } catch (e) {
    if (beside) rmSync(beside, { recursive: true, force: true });
    if (opts.zip || !got) { rmSync(work, { recursive: true, force: true }); throw e; }
    // The download is good and only putting it in place failed: it stays, so the next try does not fetch it again.
    throw new Error(`${e.message}\nThe download is kept. Try again with: npx lazycow ${what} --zip "${zip}" --dir "${dir}"`
      + (what === "install" ? `\nOr unzip it yourself and double-click "Start Lazycow" in the folder.` : ""), { cause: e });
  }
  rmSync(beside, { recursive: true, force: true });
  rmSync(work, { recursive: true, force: true });
  return got;
}

/**
 * @param {{ dir?: string, zip?: string, yes?: boolean, force?: boolean, noStart?: boolean, url?: string }} opts
 * @returns {Promise<{ dir: string, sha256: string, started: boolean, failed?: boolean }>} failed: the setup ran here and stopped
 */
export async function install(opts = {}) {
  const dir = await precheck({ dir: opts.dir });
  const got = await withRelease(dir, opts, "install", (from) => place(from, dir));
  say(`Unpacked to ${dir}`);
  say(`Read README.TXT there first. It is 1997 in there.`);
  return startSetup(dir, got, opts);
}

const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => String(v || "").split(/[.-]/).map((n) => Number.parseInt(n, 10) || 0));
  for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0);
  return false;
};

/** Which studio an update is for, and whether it can be updated. Refuses before anything is downloaded.
 *  @returns {Promise<{ dir: string, from: string, current: boolean }>} */
export async function updateCheck(opts = {}) {
  const dir = resolve(opts.dir || studioDir() || defaultDir());
  let pkg = {};
  try { pkg = JSON.parse(readFileSync(join(dir, "package.json"), "utf8")); } catch { /* said below */ }
  if (pkg.name !== "lazycow-studio") throw new Error(`There is no Lazycow Studio in ${dir}. Say where it is: npx lazycow update --dir "<folder>"`);
  if (existsSync(join(dir, ".git"))) throw new Error(`${dir} is a git clone. Update it with: git pull && npm ci && npm run setup`);
  if (newer(pkg.version, RELEASE.version)) throw new Error(`The studio in ${dir} is ${pkg.version}, newer than this command (${RELEASE.version}). Run: npx lazycow@latest update`);
  if (opts.zip) await checkZip(resolve(opts.zip));
  const current = pkg.version === RELEASE.version && !opts.force;
  if (!current) {
    await mustBeClosed(dir, opts);
  }
  return { dir, from: pkg.version, current };
}

/** Throws while a studio runs from this folder's port. Only a refused connection says it is closed: a busy studio can be slow to answer. */
async function mustBeClosed(dir, opts) {
  const { base, token } = studioTarget({ dir });
  const ask = opts.fetch || fetch;
  const closed = () => ask(`${base}/api/health`, { signal: AbortSignal.timeout(4000) }).then(() => false, (/** @type {any} */ e) => e?.cause?.code === "ECONNREFUSED");
  if (await closed()) return;
  // The studio has no window to close: since 0.72 it can be asked to. Work that must not be cut off, and an older one, say no.
  const said = await ask(`${base}/api/stop`, { method: "POST", headers: { "content-type": "application/json", origin: base, ...(token ? { authorization: `Bearer ${token}` } : {}) }, body: "{}", signal: AbortSignal.timeout(6000) }).then(async (r) => (r.ok ? "" : (await r.json?.().catch(() => null))?.error || "old"), () => "old");
  if (!said) for (let i = 0; i < 40; i++) { if (await closed()) return; await new Promise((ok) => setTimeout(ok, 250)); }
  throw new Error(said && said !== "old" ? `${said} Nothing was changed.`
    : `Close the studio first (it answers at ${base}): restart this computer and do not open Lazycow, then run this again. Nothing was changed.`);
}

/** package.json last: it says which version this is, so an update that was cut off is not "up to date" the next time. */
export const versionLast = (files) => [...files.filter((f) => f !== "package.json"), ...files.filter((f) => f === "package.json")];

/** Every file of `from` over its namesake in `dir`. What was there is copied to `kept` first; any failure puts it back. */
export async function replaceFiles(from, dir, kept) {
  // e.path: Node before 20.12 has no parentPath.
  const files = versionLast(readdirSync(from, { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => relative(from, join(e.parentPath ?? e.path, e.name))));
  const old = files.filter((f) => existsSync(join(dir, f))), added = [];
  try {
    for (const f of old) { mkdirSync(dirname(join(kept, f)), { recursive: true }); copyFileSync(join(dir, f), join(kept, f)); }
  } catch (e) {  // nothing is replaced yet; the system's own words differ on Windows, Mac and Linux, so say that here
    try { rmSync(kept, { recursive: true, force: true }); } catch { /* a spare copy */ }
    throw new Error(`${e.message}\nThe studio is as it was before.`, { cause: e });
  }
  try {
    for (const f of files) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      if (!existsSync(join(dir, f))) added.push(f);
      await move(join(from, f), join(dir, f), true);
    }
  } catch (e) {
    const stuck = [];
    for (const f of old) { try { copyFileSync(join(kept, f), join(dir, f)); } catch { stuck.push(f); } }
    for (const f of added) { try { rmSync(join(dir, f), { force: true }); } catch { /* a new file nothing asks for */ } }
    throw new Error(`${e.message}\n${stuck.length ? `These files could not be put back; copy them from ${kept}: ${stuck.join(", ")}` : "The studio is as it was before."}`, { cause: e });
  }
  return { files: files.length, kept: old.length };
}

/**
 * @param {{ dir?: string, zip?: string, yes?: boolean, force?: boolean, noStart?: boolean, url?: string }} opts force: also when it is this version already (a repair)
 * @returns {Promise<{ dir: string, from: string, sha256?: string, kept?: string, started: boolean, failed?: boolean, current?: boolean }>}
 */
export async function update(opts = {}) {
  const { dir, from, current } = await updateCheck(opts);
  if (current) {
    say(`Lazycow Studio ${from} in ${dir} is up to date. To put its program files back as they were released: npx lazycow update --force`);
    return { dir, from, started: false, current: true };
  }
  let kept = join(dir, `before-update-${from}`);
  for (let i = 2; existsSync(kept); i++) kept = join(dir, `before-update-${from}-${i}`);
  const got = await withRelease(dir, opts, "update", async (files) => {
    await mustBeClosed(dir, opts);  // it may have been opened during the download
    return replaceFiles(files, dir, kept);
  });
  say(`Updated ${dir} from ${from} to ${RELEASE.version}. Your reels, settings and footage were not touched.`);
  say(`The files it replaced are in ${kept}. Delete that folder once the studio opens and works.`);
  return { from, kept, ...startSetup(dir, got, { ...opts, here: true }) };
}

/** The setup, which installs what this version needs; on Windows and macOS in a window of its own. */
function startSetup(dir, got, opts) {
  if (opts.noStart) return { dir, sha256: got, started: false };
  if (process.platform === "win32") {
    const ps = ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(dir, "scripts", "bootstrap", "windows.ps1")];
    if (opts.yes) ps.push("-Yes");
    spawn("cmd.exe", ["/c", "start", "\"Lazycow Studio setup\"", "powershell", ...ps.map((a) => (/\s/.test(a) ? `"${a}"` : a))],
      { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).unref();
    say("The setup opened in a new window. It installs Node, Python and ffmpeg for Lazycow only (about 10 minutes).");
    return { dir, sha256: got, started: true };
  }
  // A Terminal window that macOS opens gets neither --yes nor --force, and "Start Lazycow" only opens a studio that is set
  // up already, so with either, and after an update (here), the setup runs in this terminal.
  if (process.platform === "darwin" && !opts.yes && !opts.force && !opts.here) {
    spawn("open", [join(dir, "Start Lazycow.command")], { detached: true, stdio: "ignore" }).unref();
    say("The setup opened in Terminal. It installs Node, Python and ffmpeg for Lazycow only.");
    return { dir, sha256: got, started: true };
  }
  if (process.platform === "darwin" || process.platform === "linux") {
    const ok = setupHere(dir, process.platform === "darwin" ? "mac.sh" : "linux.sh", opts);
    return { dir, sha256: got, started: ok, failed: !ok };
  }
  say(`On this system, run it from that folder: npm ci && npm run setup && npm run review (see README.md).`);
  return { dir, sha256: got, started: false };
}
