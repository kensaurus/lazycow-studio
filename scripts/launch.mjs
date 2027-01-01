/**
 * FILE: scripts/launch.mjs
 * PURPOSE: Start the studio in the background if it is not running yet, and return at once. Used at sign-in
 *          (Post › Schedule › Runs by itself › Start with Windows, scripts/autostart.mjs) and by `npm run app`.
 * OVERVIEW: Asks /api/health first, so a second start does nothing. The server runs detached with its output
 *           appended to server.log in the studio's home folder (STUDIO_HOME, else ~/.lazycow), through a file
 *           handle it shares, so the in-app restart can keep writing there (the same way server/review.mjs
 *           restartSelf starts the next server). A shell redirect (`>> server.log`) is not used: it held the
 *           old server's output open and blocked its own restart.
 * USAGE: node scripts/launch.mjs   (exit 0 when it is running, 1 when it did not answer within a minute)
 */
import { spawn } from "node:child_process";
import { appendFileSync, mkdirSync, openSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { delimiter, dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { ownDir } from "../server/own.mjs";

const ROOT = join(fileURLToPath(new URL(".", import.meta.url)), "..");

/** One value from the studio's .env (no quotes), or "". */
function fromEnvFile(key) {
  try {
    const line = readFileSync(join(ownDir(ROOT), ".env"), "utf8").split(/\r?\n/).find((l) => l.startsWith(`${key}=`));
    return line ? line.slice(key.length + 1).trim().replace(/^["']|["']$/g, "") : "";
  } catch { return ""; }
}
export const PORT = Number(process.env.STUDIO_PORT || fromEnvFile("STUDIO_PORT") || 4317);
/** The API token, when the person set one: without it /api/health says only that somebody is there. */
export const TOKEN = process.env.STUDIO_API_TOKEN || fromEnvFile("STUDIO_API_TOKEN");
export const HOME = process.env.STUDIO_HOME || fromEnvFile("STUDIO_HOME") || join(homedir(), ".lazycow");

export async function up(port = PORT) {
  try { return (await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2000) })).ok; } catch { return false; }
}

/**
 * Who answers on this port: "studio", "nobody", "other" (a program that is surely not the studio) or "silent" (it took the call and
 * says nothing: it may be a studio hard at work, so it is never taken for somebody else).
 * @returns {Promise<"studio" | "nobody" | "other" | "silent">}
 */
export async function holder(port = PORT, wait = 3000) {
  try {
    const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(wait) });
    const j = await r.json().catch(() => null);
    return j && typeof j.ok === "boolean" ? "studio" : "other";
  } catch (e) {
    const err = /** @type {any} */ (e);
    if (err?.name === "TimeoutError" || err?.name === "AbortError") return "silent";
    return err?.cause?.code === "ECONNREFUSED" ? "nobody" : "other";
  }
}

/** Asks the studio on this port to close. True when nobody answers there any more; false when it is at work, or too old to know how. */
export async function stopStudio(port = PORT) {
  const at = `http://127.0.0.1:${port}`;
  try {
    const r = await fetch(`${at}/api/stop`, { method: "POST", headers: { "content-type": "application/json", origin: at, ...(TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}) }, body: '{"by":"start"}', signal: AbortSignal.timeout(5000) });
    if (!r.ok) return false;
  } catch { return (await holder(port)) === "nobody"; }
  for (let i = 0; i < 40; i++) { if ((await holder(port, 1000)) === "nobody") return true; await new Promise((ok) => setTimeout(ok, 250)); }
  return false;
}

/** The version of the studio on this port, or "" (none, or it tells it only to its own people). */
export async function versionAt(port = PORT) {
  try { return (await (await fetch(`http://127.0.0.1:${port}/api/health`, { headers: TOKEN ? { authorization: `Bearer ${TOKEN}` } : {}, signal: AbortSignal.timeout(3000) })).json()).version || ""; } catch { return ""; }
}

/** The next port nobody uses, written into .env so that the studio, its shortcuts and the AI apps find it there next time. */
export async function movePort(from = PORT, file = join(ownDir(ROOT), ".env")) {
  let port = from;
  do port += 10; while (port < from + 200 && (await holder(port)) !== "nobody");
  let text = "";
  try { text = readFileSync(file, "utf8"); } catch { /* no settings yet */ }
  const line = `STUDIO_PORT=${port}`;
  writeFileSync(file, /^STUDIO_PORT=.*$/m.test(text) ? text.replace(/^STUDIO_PORT=.*$/m, line) : `${text}${text && !text.endsWith("\n") ? "\n" : ""}${line}\n`);
  process.env.STUDIO_PORT = String(port);
  return port;
}

/** Start the server detached; its output goes to <home>/server.log. Returns the log's path. */
export function startStudio(why = "started") {
  mkdirSync(HOME, { recursive: true });
  const log = join(HOME, "server.log");
  appendFileSync(log, `\n--- ${why} ${new Date().toISOString()} by scripts/launch.mjs ---\n`);
  const fd = openSync(log, "a");
  // The server reads .env itself; a project's own folders never come from the shell that started this (server/review.mjs
  // PROJECT_OWN). Everything else, such as STUDIO_PORT or STUDIO_HOME, passes through.
  const OWN = new Set(["STUDIO_DATA", "STUDIO_SOURCE", "STUDIO_DRAFTS", "STUDIO_READY", "STUDIO_PROJECTS", "STUDIO_WORKSPACE"]);
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !OWN.has(k)));
  // The Node running this goes first on the server's PATH: the double-click setup keeps its own Node out of the
  // system PATH, and the engine finds `npx` (Remotion renders) through PATH.
  const pathKey = Object.keys(env).find((k) => k.toUpperCase() === "PATH") || "PATH";
  env[pathKey] = [dirname(process.execPath), env[pathKey]].filter(Boolean).join(delimiter);
  spawn(process.execPath, [join(ROOT, "server", "review.mjs")], { cwd: ROOT, env, detached: true, stdio: ["ignore", fd, fd], windowsHide: true }).unref();
  return log;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  if (await up()) { console.log(`Lazycow Studio is already running: http://127.0.0.1:${PORT}/`); process.exit(0); }
  const log = startStudio(process.argv.includes("--at-signin") ? "started at sign-in" : "started");
  for (let i = 0; i < 60; i++) {
    if (await up()) { console.log(`Lazycow Studio is running: http://127.0.0.1:${PORT}/`); process.exit(0); }
    await new Promise((r) => setTimeout(r, 1000));
  }
  console.error(`Lazycow Studio did not answer within a minute; see ${log}`);
  process.exit(1);
}
