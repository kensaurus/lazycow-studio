/**
 * FILE: server/plugins.mjs
 * PURPOSE: The server's side of plugins (docs/plugins.md): which of the plugins a person turned on are still the files they
 *          looked at, and their entries for the channel list.
 * OVERVIEW: py/studio/plugins.py reads, checks and runs plugins and writes <STUDIO_HOME>/plugins.json: {on: {id: {hash, at,
 *           channel}}}. pluginChannels(home) gives the channel of each one whose folder still has that hash; a changed file
 *           takes the network off the page and out of the plan at once, without asking Python.
 * DEPENDENCIES: node:crypto, node:fs, node:path
 * USAGE: usePlugins(pluginChannels(HOME_DIR))  (server/review.mjs channelsView)
 * NOTES: No plugin code runs here. fingerprint() must stay the same as in plugins.py (one sample, checked in both tests).
 */
import { createHash } from "node:crypto";
import { lstatSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { NET_RX } from "./trust.mjs";

const NOT_PART = new Set(["__pycache__", ".DS_Store", "desktop.ini", "Thumbs.db"]);
const MOST_FILES = 200, MOST_BYTES = 2_000_000;

/** {path: Buffer} -> the SHA-256 of all of them: names, lengths and contents, in the order of their names. */
export function fingerprint(/** @type {Record<string, Buffer>} */ files) {
  const h = createHash("sha256");
  for (const name of Object.keys(files).sort()) h.update(`${name}\n${files[name].length}\n`).update(files[name]);
  return h.digest("hex");
}

/** The files of a plugin folder: {path, size, stamp}[]. Throws for a link or a folder that is too big, as plugins.py does. */
function walk(/** @type {string} */ folder, sub = "", out = /** @type {{path: string, size: number, stamp: string}[]} */ ([])) {
  for (const name of readdirSync(join(folder, sub))) {
    if (NOT_PART.has(name)) continue;
    const path = sub ? `${sub}/${name}` : name, s = lstatSync(join(folder, path));
    if (s.isDirectory()) { walk(folder, path, out); continue; }
    if (!s.isFile() || out.length >= MOST_FILES) throw new Error("not a plugin's file");
    out.push({ path, size: s.size, stamp: `${path}:${s.size}:${s.mtimeMs}:${s.ctimeMs}` });
  }
  return out;
}

/** @type {Map<string, {stamp: string, hash: string}>} */
const known = new Map();  // a folder whose files have not moved is not read again on every page
function hashOf(/** @type {string} */ folder) {
  const list = walk(folder), stamp = list.map((f) => f.stamp).join("\n"), had = known.get(folder);
  if (had?.stamp === stamp) return had.hash;
  if (list.reduce((n, f) => n + f.size, 0) > MOST_BYTES) throw new Error("too big");
  const hash = fingerprint(Object.fromEntries(list.map((f) => [f.path, readFileSync(join(folder, f.path))])));
  known.set(folder, { stamp, hash });
  return hash;
}

/** The channel entries of the plugins that are on and unchanged. Anything wrong with one leaves only that one out. */
export function pluginChannels(/** @type {string} */ home) {
  let on;
  try { on = JSON.parse(readFileSync(join(home, "plugins.json"), "utf8")).on; } catch { return []; }
  const out = [];
  for (const [id, yes] of Object.entries(on && typeof on === "object" ? on : {}).sort(([a], [b]) => (a < b ? -1 : 1))) {
    try { if (NET_RX.test(id) && yes.channel?.id === id && hashOf(join(home, "plugins", id)) === yes.hash) out.push({ ...yes.channel, plugin: true }); }
    catch { /* gone, or not readable: off */ }
  }
  return out;
}
