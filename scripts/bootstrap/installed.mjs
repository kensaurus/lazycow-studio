/**
 * FILE: scripts/bootstrap/installed.mjs
 * PURPOSE: Tell whether this folder's files are newer than the setup that was run for them.
 * OVERVIEW: The double-click setup (windows.ps1, mac.sh, linux.sh) writes installed.json: the studio's folder and the
 *           version it set up. New files copied over the folder need the packages of their own version, so scripts/app.mjs
 *           runs the setup again when the two versions differ.
 * NOTES: A git clone, and a folder the double-click setup never saw, are left alone (npm run setup is theirs).
 */
import { spawnSync } from "node:child_process";
import { existsSync, lstatSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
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

/**
 * The folder was moved after the setup (tidying Downloads is enough): the shortcut still points at the old place, and a press on it did
 * nothing at all. Opened once from the new place, the studio writes its shortcut and installed.json again. Returns true when it did.
 * @param {string} root the folder this studio runs from
 */
export function followMove(root, { home = lazycowHome(), platform = process.platform, user = homedir(), env = process.env, run = spawnSync } = {}) {
  const file = join(home, "installed.json"), was = read(file);
  if (!was?.root || existsSync(was.root) || existsSync(join(root, ".git"))) return false;
  try {
    if (platform === "win32") {
      run("powershell", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-File", join(root, "scripts", "bootstrap", "shortcuts.ps1"), "-Node", join(home, "node", "node.exe"), "-Root", root], { stdio: "ignore", windowsHide: true });
    } else if (platform === "darwin") {
      const link = join(user, "Desktop", "Lazycow Studio");
      let mine = false; try { mine = lstatSync(link).isSymbolicLink(); } catch { /* none there */ }
      if (mine) { rmSync(link); symlinkSync(join(root, "Start Lazycow.command"), link); }  // only the link the setup made; a folder of that name is the person's
    } else {
      const entry = join(env.XDG_DATA_HOME || join(user, ".local", "share"), "applications", "lazycow-studio.desktop");
      if (existsSync(entry)) writeFileSync(entry, readFileSync(entry, "utf8").replaceAll(was.root, root));
    }
    writeFileSync(file, JSON.stringify({ ...was, root }));
    return true;
  } catch { return false; }  // the studio opens all the same
}
