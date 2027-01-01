#!/usr/bin/env node
/**
 * FILE: scripts/first-install.mjs
 * PURPOSE: One real first install on a clean computer, the way a person does it: the download is unpacked, the start file is opened,
 *          the studio answers, the sample cafe makes one video, and the second start the next day works too.
 * OVERVIEW: Runs on GitHub's Mac, Linux and Windows machines (.github/workflows/first-install.yml), never on your own computer: it
 *          refuses without CI=true, because it installs into the home folder it is given and stops what it started.
 * USAGE: CI=true node scripts/first-install.mjs --zip <Lazycow-Studio.zip> --work <empty folder>
 * NOTES: The folder is called "O'Brien 健二" on purpose: an apostrophe, a space and Japanese are in many real names. The unit tests
 *        cannot see what this sees: a lost "may run" mark after unpacking, a missing system library, a model that does not load.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { accessSync, appendFileSync, constants, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, statSync } from "node:fs";
import { cpus } from "node:os";
import { join, resolve } from "node:path";

const arg = (/** @type {string} */ n) => { const i = process.argv.indexOf(n); return i > 0 ? process.argv[i + 1] : ""; };
if (process.env.CI !== "true") { console.error("This installs the studio for real. It is for GitHub's machines (CI=true)."); process.exit(2); }
const zip = resolve(arg("--zip")), work = resolve(arg("--work")), sys = process.platform;
const home = join(work, "O'Brien 健二"), downloads = join(home, "Downloads");
for (const d of [downloads, join(home, "Desktop"), join(home, "Movies"), join(home, "Videos"), join(home, "AppData", "Local"), join(home, "AppData", "Roaming")]) mkdirSync(d, { recursive: true });

const t0 = Date.now(), rows = /** @type {string[][]} */ ([]);
const note = (/** @type {string} */ what, /** @type {string} */ said) => { const s = `${Math.round((Date.now() - t0) / 1000)} s`; rows.push([s, what, said]); console.log(`${s.padStart(6)}  ${what}: ${said}`); };
const stop = (/** @type {string} */ why) => { note("STOPPED", why); for (const f of logs()) { console.log(`\n--- ${f}`); console.log(readFileSync(f, "utf8").slice(-5000)); } sum(); process.exit(1); };
const sum = () => { if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `| After | Step | Result |\n|--:|:--|:--|\n${rows.map((r) => `| ${r.join(" | ")} |`).join("\n")}\n`); };
const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: join(home, "AppData", "Local"), APPDATA: join(home, "AppData", "Roaming"), XDG_DATA_HOME: "", LAZYCOW_LANG: "" };
for (const k of ["XDG_DATA_HOME", "LAZYCOW_LANG", "CI"]) delete (/** @type {any} */ (env))[k];
if (cpus().length < 4) Object.assign(env, { LAZYCOW_FORCE: "1" });  // GitHub's Macs have 3 threads, and the check rightly says that is too slow
const lc = sys === "win32" ? join(env.LOCALAPPDATA, "Lazycow") : sys === "darwin" ? join(home, "Library", "Application Support", "Lazycow") : join(home, ".local", "share", "Lazycow");
const logs = () => [join(lc, "setup.log"), join(home, ".lazycow", "server.log"), ...(existsSync(join(home, "Lazycow Studio", "renders")) ? readdirSync(join(home, "Lazycow Studio", "renders")).filter((n) => /^job-.*\.log$/.test(n)).map((n) => join(home, "Lazycow Studio", "renders", n)) : [])].filter((f) => existsSync(f));

// 1. Unpack, with what a double-click on the zip uses.
if (sys === "darwin") execFileSync("ditto", ["-x", "-k", zip, downloads]);
else if (sys === "win32") execFileSync("powershell", ["-NoProfile", "-Command", `Expand-Archive -LiteralPath '${zip}' -DestinationPath '${downloads.replaceAll("'", "''")}'`], { env: { ...process.env, PSModulePath: undefined } });
else execFileSync("unzip", ["-q", zip, "-d", downloads]);
let root = join(downloads, readdirSync(downloads).find((n) => n.startsWith("Lazycow Studio")) || "");
note("unpacked", root.slice(work.length + 1));
if (sys !== "win32") {
  const start = join(root, sys === "darwin" ? "Start Lazycow.command" : "Start Lazycow.sh");
  try { accessSync(start, constants.X_OK); } catch { stop("the start file lost its mark \"may run\" (execute bit) in the zip"); }
}

// 2. Open the start file. No terminal is attached, so every question takes its suggestion, as Enter would.
const run = () => sys === "win32"
  ? spawnSync("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(root, "scripts", "bootstrap", "windows.ps1"), "-Yes"], { env: { ...env, PSModulePath: undefined }, encoding: "utf8", cwd: home, timeout: 30 * 60e3, stdio: ["ignore", "inherit", "inherit"] })
  : sys === "darwin" ? spawnSync(join(root, "Start Lazycow.command"), [], { env, encoding: "utf8", cwd: home, timeout: 30 * 60e3, stdio: ["ignore", "inherit", "inherit"] })
    : spawnSync(join(root, "Start Lazycow.sh"), [], { env, encoding: "utf8", cwd: home, timeout: 30 * 60e3, stdio: ["ignore", "inherit", "inherit"] });
const first = run();
if (first.status !== 0) stop(`the setup ended with ${first.status ?? first.signal ?? first.error}`);
note("set up", existsSync(join(lc, "installed.json")) ? "complete" : "no installed.json");

const at = () => { const m = /^STUDIO_PORT=(\d+)$/m.exec(existsSync(join(root, ".env")) ? readFileSync(join(root, ".env"), "utf8") : ""); return `http://127.0.0.1:${m ? m[1] : 4317}`; };
const ask = async (/** @type {string} */ path, /** @type {any} */ body = undefined) => {
  const r = await fetch(at() + path, { ...(body ? { method: "POST", headers: { "content-type": "application/json", origin: at() }, body: JSON.stringify(body) } : {}), signal: AbortSignal.timeout(120e3) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`${path} answered ${r.status}: ${JSON.stringify(j).slice(0, 300)}`);
  return j;
};
const wait = (/** @type {number} */ ms) => new Promise((ok) => setTimeout(ok, ms));
const answers = async (/** @type {number} */ s) => { for (let i = 0; i < s; i++) { try { return await ask("/api/health"); } catch { await wait(1000); } } return null; };

try {
  const up = await answers(90); if (!up) stop("the studio does not answer after the setup");
  note("studio open", `version ${up.version}`);
  const short = sys === "win32" ? join(home, "Desktop", "Lazycow Studio.lnk") : sys === "darwin" ? join(home, "Desktop", "Lazycow Studio") : join(home, ".local", "share", "applications", "lazycow-studio.desktop");
  note("shortcut", existsSync(short) ? "there" : `missing (${short.slice(home.length + 1)})`);  // Windows asks the system for the Desktop, which is the real user's here

  // 3. The sample cafe makes its first video by itself.
  const made = await ask("/api/workspaces/sample", { lang: "en" });
  await ask("/api/workspaces/switch", { id: made.id || made.workspace?.id || made.made?.id || "sample-cafe" });
  // A slow machine is not a stuck one: Windows on ARM was at the last of three sizes when a limit of 20 minutes ended it (1 Jan 2027).
  // So the walk ends when nothing has moved for 12 minutes, or after 40 in all.
  let last = "", film = null, moved = Date.now();
  for (const began = moved; !film && Date.now() - moved < 12 * 60_000 && Date.now() - began < 40 * 60_000;) {
    await wait(6000);
    const jobs = (await ask("/api/jobs").catch(() => ({ jobs: [] }))).jobs, now = jobs.filter((/** @type {any} */ j) => j.status === "running").map((/** @type {any} */ j) => `${j.label || j.kind || j.slug}`).join(", ");
    if (now && now !== last) { last = now; moved = Date.now(); console.log(`        ${now}`.slice(0, 160)); }
    const bad = jobs.find((/** @type {any} */ j) => j.status === "error"); if (bad) stop(`a job failed: ${JSON.stringify({ ...bad, lines: (bad.lines || []).slice(-12) }).slice(0, 3000)}`);
    // The studio's own word for "ready to watch". The files named 1080x1920 only come with Approve, and waiting for them failed on
    // four machines that had made the video in six minutes (1 Jan 2027).
    film = ((await ask("/api/overview").catch(() => ({ reels: [] }))).reels || []).find((/** @type {any} */ r) => !r.house && r.rendered);
  }
  if (!film) stop(`no video, and nothing moved for ${Math.round((Date.now() - moved) / 60_000)} minutes. Last: ${last || "nothing"}`);
  const file = find(home, /\.mp4$/, (f) => f.includes(film.slug)); if (!file) stop(`${film.slug} is called ready, and there is no file`);
  note("first video", `"${film.title || film.slug}", ${film.seconds} s, ${(statSync(String(file)).size / 1e6).toFixed(1)} MB`);

  // 4. The next day: the computer was restarted, and the same file is opened again. This time nothing is installed.
  //    Before that, the person tidied up: the folder went from Downloads to another place.
  await ask("/api/stop", {}); for (let i = 0; i < 40 && await ask("/api/health").then(() => true, () => false); i++) await wait(500);
  note("closed", "with Close Lazycow completely"); await wait(2000);
  const kept = join(home, "My programs"); mkdirSync(kept); renameSync(root, join(kept, "Lazycow")); root = join(kept, "Lazycow");
  const began = Date.now(), node = join(lc, "node", ...(sys === "win32" ? ["node.exe"] : ["bin", "node"]));
  const again = sys !== "win32" ? spawnSync(join(root, sys === "darwin" ? "Start Lazycow.command" : "Start Lazycow.sh"), [], { env, encoding: "utf8", timeout: 180e3, stdio: ["ignore", "pipe", "pipe"] }) : spawnSync(node, [join(root, "scripts", "app.mjs")], { env, encoding: "utf8", timeout: 180e3, stdio: ["ignore", "pipe", "pipe"] });
  if (!await answers(30)) stop(`the second start did not work: ${again.stdout}${again.stderr}`);
  if (JSON.parse(readFileSync(join(lc, "installed.json"), "utf8").replace(/^\uFEFF/, "")).root !== root) stop("the shortcut still points at the folder's old place");
  note("second start, from the folder's new place", `${Math.round((Date.now() - began) / 1000)} s. ${String(again.stdout).trim().split("\n").pop()}`);
  sum(); process.exit(0);
} catch (e) { stop(String(/** @type {any} */ (e)?.stack || e)); }

/** The first file under `dir` that fits, without walking into what the setup installed. */
function find(/** @type {string} */ dir, /** @type {RegExp} */ rx, /** @type {(f: string) => boolean} */ ok) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (/^(node_modules|venv|bin|footage|sample-clips.part|python|uv|uv-cache|node|download|models?|Library|AppData)$/.test(e.name) || e.isSymbolicLink()) continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) { const f = find(p, rx, ok); if (f) return f; } else if (rx.test(e.name) && ok(p) && statSync(p).size > 1e5) return p;
  }
  return null;
}
