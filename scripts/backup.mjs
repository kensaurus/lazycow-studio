/**
 * FILE: scripts/backup.mjs
 * PURPOSE: Backups from a terminal, with no Python on the PATH: finds the studio's own Python and runs py/studio/backup.py.
 * USAGE: npm run backup -- status | now | restore "<zip>" [--project <id>]     (docs/handbook.md: Backups)
 * NOTES: Close the studio before a restore. Prints what happened in words; exit code 1 when it did not work.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { ownDir } from "../server/own.mjs";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
/** A setting as the studio reads it: the shell first, then .env (server/review.mjs pick). */
function setting(key) {
  if (process.env[key]) return process.env[key];
  for (const f of [".env", ".env.local"]) {
    if (!existsSync(join(ownDir(ROOT), f))) continue;
    const line = readFileSync(join(ownDir(ROOT), f), "utf8").split(/\r?\n/).find((l) => l.trim().startsWith(`${key}=`));
    const value = line?.slice(line.indexOf("=") + 1).trim().replace(/^(["'])(.*)\1$/, "$2");
    if (value) return value;
  }
  return "";
}
const venv = join(setting("STUDIO_DATA") || join(ROOT, "data"), "venv");
const py = setting("STUDIO_PY") || (process.platform === "win32" ? join(venv, "Scripts", "python.exe") : join(venv, "bin", "python"));
const args = process.argv.slice(2);
// A short path is from the studio's folder: npm starts this there.
if (args[0] === "restore" && args[1] && !args[1].startsWith("--")) args[1] = resolve(args[1]);

const ran = spawnSync(py, ["-m", "studio", "backup", ...(args.length ? args : ["status"])], { cwd: ROOT, encoding: "utf8", env: { ...process.env, PYTHONPATH: join(ROOT, "py"), PYTHONIOENCODING: "utf-8" } });
const line = (ran.stdout || "").split(/\r?\n/).findLast((l) => l.startsWith("RESULT "));
const out = line ? JSON.parse(line.slice(7)) : { error: ran.error?.code === "ENOENT" ? `The studio's Python is not at ${py}. Run "npm run setup" once, or double-click Start Lazycow.` : (ran.stderr || "It stopped without an answer.").trim() };
if (out.error) { console.error(out.error); process.exitCode = 1; }
else if (out.before) console.log(`Restored ${out.restored} files into the project "${out.project}", from the backup of ${out.made}.\nWhat was there before: ${out.before}${out.damaged ? `\nThe damaged catalog: ${out.damaged}` : ""}`);
else if (out.file) console.log(`Backed up: ${out.file}`);
else console.log([`Folder: ${out.folder}${out.sameDisk ? " (the same disk as the originals)" : ""}`, ...out.backups.map((b) => `${b.at}  ${(b.bytes / 1e6).toFixed(1)} MB  ${b.file}`), ...(out.backups.length ? [] : ["No backup yet."])].join("\n"));
