/**
 * FILE: server/data-age.mjs
 * PURPOSE: An older Lazycow notices that a project was last used with a newer one (1 Jan 2027, BL-286).
 * OVERVIEW: DATA/opened-by.json holds the highest version that ran on this project. An older program does not know what a newer
 *           one added: it opened such a project without a word, and posted and booked from data it half understood. Now it does
 *           nothing by itself (as STUDIO_QUIET) and says so on every page, until the person updates or chooses to go on.
 * USAGE: server/review.mjs (start, /api/health, POST /api/newer-data/use). The file is part of a backup, like every DATA/*.json:
 *        a newer backup put back into an older program is noticed too.
 * NOTES: Only the first two numbers count: a fix (0.75.1) never changes how things are kept. Versions before 0.75 leave no
 *        mark, and do not look for one.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { writeWhole } from "./recovery.mjs";

export const AGE_FILE = "opened-by.json";
const parts = (/** @type {unknown} */ v) => { const m = /^(\d{1,5})\.(\d{1,5})(?:\.(\d{1,5}))?(?:-[\w.]+)?$/.exec(String(v || "")); return m ? [m[1], m[2], m[3] || 0].map(Number) : null; };
const line = (/** @type {number[]} */ p, n = 3) => p.slice(0, n).reduce((a, x) => a * 1e5 + x, 0);

/** What is written there; null when there is nothing, or nothing that can be read. @param {string} data */
function read(data) {
  try { const o = JSON.parse(readFileSync(join(data, AGE_FILE), "utf8")); return o && parts(o.version) ? o : null; } catch { return null; }
}

/** The newer version this project was last used with, or null. @param {string} data @param {string} own */
export function newerData(data, own) {
  const was = read(data), a = parts(was?.version), b = parts(own);
  if (!a || !b || was.accepted === own) return null;
  return line(a, 2) > line(b, 2) ? String(was.version) : null;
}

/** Remember that this version runs on the project. Never lowers the number. @param {string} data @param {string} own */
export function stampData(data, own, now = new Date()) {
  const was = read(data), b = parts(own), a = parts(was?.version);
  // The newer one is back: a yes to an older one, given before, does not cover what it writes from now on.
  const again = a && b && was.accepted && line(b, 2) >= line(a, 2);
  if (!b || (a && line(a) >= line(b) && !again)) return false;
  try { writeWhole(join(data, AGE_FILE), JSON.stringify({ version: a && line(a) > line(b) ? was.version : own, at: now.toISOString() })); return true; } catch { return false; }  // a read-only folder: nothing to remember
}

/** The person goes on with this older version. The newer number stays, so the next other old one asks again. @param {string} data @param {string} own */
export function acceptOlder(data, own, now = new Date()) {
  const was = read(data);
  if (was) writeWhole(join(data, AGE_FILE), JSON.stringify({ version: was.version, at: now.toISOString(), accepted: own }));
}
