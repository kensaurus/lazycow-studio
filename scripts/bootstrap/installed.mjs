/**
 * FILE: scripts/bootstrap/installed.mjs
 * PURPOSE: Tell whether this folder's files are newer than the setup that was run for them.
 * OVERVIEW: The double-click setup (windows.ps1, mac.sh, linux.sh) writes installed.json: the studio's folder and the
 *           version it set up. New files copied over the folder need the packages of their own version, so scripts/app.mjs
 *           runs the setup again when the two versions differ.
 * NOTES: A git clone, and a folder the double-click setup never saw, are left alone (npm run setup is theirs).
 */
import { existsSync, readFileSync, realpathSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";

const read = (f) => { try { return JSON.parse(readFileSync(f, "utf8").replace(/^\uFEFF/, "")); } catch { return null; } };
const real = (d) => { try { return realpathSync.native(d); } catch { return d; } };

/** The folder the setup keeps its runtimes and installed.json in. */
export const lazycowHome = () => (process.platform === "win32" ? join(process.env.LOCALAPPDATA || "", "Lazycow")
  : process.platform === "darwin" ? join(homedir(), "Library", "Application Support", "Lazycow")
    : join(process.env.XDG_DATA_HOME || join(homedir(), ".local", "share"), "Lazycow"));

/** @param {string} root the studio's folder @param {string} [home] @returns {boolean} */
export function setupIsOld(root, home = lazycowHome()) {
  const was = read(join(home, "installed.json")), now = read(join(root, "package.json"))?.version;
  if (!was?.root || !now || existsSync(join(root, ".git"))) return false;
  // A folder that is not there: 0.44.0 and older wrote "?" for letters outside the PC's code page, or the folder was moved.
  if (existsSync(was.root) ? real(was.root) !== real(root) : !existsSync(join(root, ".env"))) return false;
  return was.version !== now;  // 0.44.0 and older recorded no version: one more setup, then it is known
}
