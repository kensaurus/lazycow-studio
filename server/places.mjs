/**
 * FILE: server/places.mjs
 * PURPOSE: Where everything of this studio lies on this computer, for Settings › Your files (2 Jan 2027, BL-287).
 * OVERVIEW: placesOf() names the folders a person looks for (finished videos, plans and settings, backups, the program) and
 *           every folder there is to delete when they want Lazycow gone, with the real paths: the guide told them to open a
 *           file named .env and read a line of it. openPlace() shows one of them in the computer's own file window.
 * USAGE: server/review.mjs (GET /api/places, POST /api/places/open)
 * NOTES: openPlace takes a path from placesOf only, never one from a request. Nothing here deletes anything.
 */
import { spawn } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import { lazycowHome } from "../scripts/bootstrap/installed.mjs";

/** @param {{root: string, data: string, renders: string, footage: string, store?: boolean, projects?: {name: string, data: string}[], lists?: string, runtimes?: string}} at */
export function placesOf({ root, data, renders, footage, store = false, projects = [], lists = join(homedir(), ".lazycow"), runtimes = lazycowHome() }) {
  // The folder a person picked for the copies (py/studio/backup.py SETTINGS_FILE), else the one beside the data.
  let backups = ""; try { backups = JSON.parse(readFileSync(join(data, "backup.json"), "utf8")).folder || ""; } catch { /* none picked yet */ }
  const row = (/** @type {string} */ id, /** @type {string} */ path) => ({ id, path: resolve(path), there: existsSync(path) });
  const own = [...new Set([data, ...projects.map((p) => p.data)].filter(Boolean).map((p) => resolve(p)))];
  const clone = existsSync(join(root, ".git"));
  return {
    how: store ? "store" : clone ? "clone" : "setup",
    folders: [row("videos", renders), row("data", data), row("backups", backups || join(data, "backups")), row("footage", footage), row("program", root)],
    // What is left after the program is gone is named too, and only what is there.
    remove: [...own, ...(store ? [] : [resolve(root), runtimes]), resolve(lists)].filter((p, i, all) => existsSync(p) && all.indexOf(p) === i),
  };
}

/** @param {string} path a folder from placesOf @param {{platform?: string, run?: typeof spawn}} [use] @returns {Promise<string>} what went wrong, or "" */
export function openPlace(path, { platform = process.platform, run = spawn } = {}) {
  const cmd = platform === "win32" ? "explorer.exe" : platform === "darwin" ? "open" : "xdg-open";
  return new Promise((done) => {
    const child = run(cmd, [path], { detached: true, stdio: "ignore", shell: false });
    child.once("error", (e) => done(e.message));
    child.once("spawn", () => { child.unref(); done(""); });
  });
}
