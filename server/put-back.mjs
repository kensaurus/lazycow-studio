/**
 * FILE: server/put-back.mjs
 * PURPOSE: Putting a backup back with one press. The studio must be closed for it (py/studio/backup.py), so the press leaves a
 *          note and restarts: the new server puts the copy back before it reads anything of the project.
 * OVERVIEW: askPutBack(data, name): leave the note. putBackAtStart(...): when there is a fresh note, run the restore, once.
 *           lastPutBack(data): how the last one went. damaged(data): the catalog and the hand-made files that no longer read.
 * USAGE: server/review.mjs (start, GET /api/backup, Problems); POST /api/backup/restore (server/routes/extras.mjs)
 * NOTES: The note becomes restore-doing.json before the restore begins, so one that fails is not tried again at every start,
 *        and one that was cut short (a power cut, a stopped container) is told at the next start.
 */
import { spawnSync } from "node:child_process";
import { closeSync, existsSync, openSync, readFileSync, readSync, statSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "./recovery.mjs";

const NOTE = "restore-next.json", DOING = "restore-doing.json", LAST = "restore-last.json";
const FRESH_MS = 10 * 60e3;  // a note the restart never reached (a power cut) is not followed the next day
/** Only names this studio gives its own copies: never a path. */
export const COPY_RX = /^(?:lazycow-backup|before-restore)-[a-z0-9-]{1,80}-\d{8}-\d{6}\.zip$/;

const read = (/** @type {string} */ f) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

export function askPutBack(/** @type {string} */ data, /** @type {{ name: string, file: string }} */ copy, now = Date.now()) {
  writeWhole(join(data, NOTE), JSON.stringify({ name: copy.name, file: copy.file, at: new Date(now).toISOString() }));
}
/** @returns {{ ok: boolean, at: string, name: string, made?: string, before?: string, damaged?: string, error?: string } | null} */
export const lastPutBack = (/** @type {string} */ data) => read(join(data, LAST));

const alive = (/** @type {number} */ pid) => { try { process.kill(pid, 0); return true; } catch (e) { return /** @type {any} */ (e).code === "EPERM"; } };
/** One that began and has no end: another start of the studio is at it now (wait for it), or it was cut short (say so). */
function unfinished(/** @type {string} */ data, /** @type {(line: string) => void} */ say) {
  const file = join(data, DOING);
  for (let told = false; existsSync(file); told = true) {
    const was = read(file), fresh = Date.now() - Date.parse(was?.began) < 16 * 60e3;
    if (fresh && was.pid !== process.pid && alive(was.pid)) {
      if (!told) say("Another start of the studio is putting a backup back. Waiting for it.");
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
      continue;
    }
    try { unlinkSync(file); } catch { /* told again at the next start */ }
    try { writeWhole(join(data, LAST), JSON.stringify({ ok: false, at: new Date().toISOString(), name: String(was?.name || ""), error: "It was cut short before it ended. Press the day again." })); } catch { /* the line below still says it */ }
    say("Putting a backup back was cut short. Press the day again in Settings.");
    return;
  }
}

/** @param {{ data: string, py: string, cwd: string, env: NodeJS.ProcessEnv, project: string, run?: typeof spawnSync, now?: number, say?: (line: string) => void }} use */
export function putBackAtStart({ data, py, cwd, env, project, run = spawnSync, now = Date.now(), say = console.log }) {
  unfinished(data, say);
  const note = join(data, NOTE), doing = join(data, DOING);
  if (!existsSync(note)) return null;
  const want = read(note);
  try { unlinkSync(note); } catch { return null; }  // it could not be taken away: following it would repeat at every start
  const age = now - Date.parse(want?.at);
  if (!want || !COPY_RX.test(want.name || "") || typeof want.file !== "string" || !want.file.endsWith(want.name) || !(age >= -60e3 && age < FRESH_MS)) return null;
  try { writeWhole(doing, JSON.stringify({ name: want.name, pid: process.pid, began: new Date().toISOString() })); } catch { return null; }
  say(`Putting back ${want.name}`);
  const r = run(py, ["-m", "studio", "backup", "restore", want.file, "--inside", project, "--at-start"], { cwd, env, encoding: "utf8", windowsHide: true, timeout: 15 * 60e3, maxBuffer: 16e6 });
  const line = String(r.stdout || "").split(/\r?\n/).findLast((l) => l.startsWith("RESULT "));
  let out; try { out = line ? JSON.parse(line.slice(7)) : null; } catch { out = null; }
  out ??= { error: r.error?.message || String(r.stderr || "").trim().split(/\r?\n/).pop()?.slice(0, 300) || "It stopped without an answer." };
  const last = { ok: !out.error, at: new Date().toISOString(), name: want.name, ...(out.error ? { error: out.error } : { made: out.made, before: out.before, ...(out.damaged ? { damaged: out.damaged } : {}) }) };
  try { writeWhole(join(data, LAST), JSON.stringify(last)); } catch { /* the line below still says it */ }
  try { unlinkSync(doing); } catch { /* the next start tells it as cut short */ }
  say(last.ok ? `Put back ${want.name}. What was there before: ${last.before}` : `Not put back: ${last.error}`);
  return last;
}

/* What a person made, one file each. A list that no longer reads looks like an empty one: nothing else would tell. */
const MADE = ["themes.json", "theme-boxes.json", "theme-genres.json", "brand.json", "words.json", "networks.json", "profiles.json", "sources.json", "autopost.json", "workflow.json", "vlog-plan.json", "vlog-trip.json"];
const SQLITE = "SQLite format 3\0";
/** @returns {{ catalog: boolean, files: string[] }} catalog: it is not a database any more (an empty or missing one is a new project) */
export function damaged(/** @type {string} */ data, now = Date.now()) {
  let catalog = false;
  try {
    const f = openSync(join(data, "catalog", "catalog.sqlite"), "r");
    try { const b = Buffer.alloc(16), n = readSync(f, b, 0, 16, 0); catalog = n > 0 && b.toString("latin1") !== SQLITE; } finally { closeSync(f); }
  } catch { /* none yet, or held for a moment */ }
  const files = MADE.filter((name) => {
    try {
      const f = join(data, name), s = statSync(f);
      if (now - s.mtimeMs < 10e3) return false;  // being written
      try { JSON.parse(readFileSync(f, "utf8").replace(/^\ufeff/, "")); return false; } catch (e) { return e instanceof SyntaxError; }
    } catch { return false; }
  });
  return { catalog, files };
}
/** What the last backup tells of the catalog, unless a copy was put back since. An emptied one: backup.py lost(). */
export function fromBackup(/** @type {any} */ last, /** @type {ReturnType<typeof lastPutBack>} */ put) {
  const mended = !!put?.ok && Date.parse(put.at) >= Date.parse(last?.at);
  return { mended, catalog: !mended && last?.ok === false && saysDamaged(last.error) };
}
/** What SQLite says when pages inside the catalog are broken, although its first line is fine. */
export const saysDamaged = (/** @type {unknown} */ err) => /file is not a database|disk image is malformed/i.test(String(/** @type {any} */ (err)?.message || err || ""));
