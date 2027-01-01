/**
 * FILE: scripts/self-update.mjs
 * PURPOSE: "Update Lazycow" in the studio (Settings › This computer): the same as `npx lazycow@latest update`, for a person who has no
 *          Node and has never opened a terminal. It uses the Node that the setup brought.
 * OVERVIEW: openUpdate() opens a window of its own that runs this file; run as a program it starts npx, which closes the studio,
 *           replaces the program's files, runs the new setup and opens the studio again (packages/lazycow/lib/install.mjs).
 * NOTES: Nothing asks the network for a new version by itself: only the press does.
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lazycowHome } from "./bootstrap/installed.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
/** npx as a file this Node can run: its .cmd and shell wrappers want a PATH that the setup never sets. */
export const npxFile = (node = process.execPath) => [join(dirname(node), "node_modules", "npm", "bin", "npx-cli.js"), join(dirname(node), "..", "lib", "node_modules", "npm", "bin", "npx-cli.js")].find((f) => existsSync(f)) || "";

/** Only a studio the double-click setup installed: a git clone is updated with git, a container with its image. */
export function canUpdate(root = ROOT, home = lazycowHome()) {
  if (existsSync(join(root, ".git"))) return false;
  try { return JSON.parse(readFileSync(join(home, "installed.json"), "utf8").replace(/^\uFEFF/, "")).root === root && Boolean(npxFile(join(home, "node", ...(process.platform === "win32" ? ["node.exe"] : ["bin", "node"])))); } catch { return false; }
}

const sh = (/** @type {string} */ s) => `'${s.replaceAll("'", "'\\''")}'`;
/** What opens the window, for each system. `write` keeps the small file that Terminal opens (made here, so macOS does not stop it). */
export function updateWindow({ platform = process.platform, node = process.execPath, file = fileURLToPath(import.meta.url), home = lazycowHome(), has = (/** @type {string} */ p) => spawnSync("sh", ["-c", `command -v ${p}`]).status === 0, write = (/** @type {string} */ f, /** @type {string} */ text) => { mkdirSync(dirname(f), { recursive: true }); writeFileSync(f, text, { mode: 0o755 }); } } = {}) {
  if (platform === "win32") return { cmd: "cmd.exe", args: ["/d", "/c", "start", "\"Lazycow update\"", `"${node}"`, `"${file}"`], verbatim: true };
  const script = join(home, platform === "darwin" ? "update.command" : "update.sh");
  write(script, `#!/bin/bash\nexec ${sh(node)} ${sh(file)}\n`);
  if (platform === "darwin") return { cmd: "/usr/bin/open", args: ["-a", "Terminal", script], verbatim: false };
  const term = [["gnome-terminal", "--"], ["ptyxis", "--"], ["kgx", "--"], ["konsole", "-e"], ["xfce4-terminal", "-x"], ["x-terminal-emulator", "-e"], ["xterm", "-e"]].find(([p]) => has(p));
  return term ? { cmd: term[0], args: [term[1], "bash", script], verbatim: false } : { cmd: "bash", args: [script], verbatim: false };
}
export function openUpdate() {
  const w = updateWindow();
  const p = spawn(w.cmd, w.args, { detached: true, stdio: "ignore", windowsVerbatimArguments: w.verbatim });
  p.on("error", (e) => console.error(`[update] ${e.message}`)); p.unref();
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const ja = Intl.DateTimeFormat().resolvedOptions().locale.startsWith("ja");
  console.log(ja ? "Lazycow Studio を新しくしています。動画と設定はそのまま残ります。" : "Updating Lazycow Studio. Your videos and settings stay as they are.");
  const r = spawnSync(process.execPath, [npxFile(), "--yes", process.env.LAZYCOW_PACKAGE || "lazycow@latest", "update", "--yes", "--dir", ROOT], { stdio: "inherit", env: { ...process.env, PATH: `${dirname(process.execPath)}${process.platform === "win32" ? ";" : ":"}${process.env.PATH || ""}` } });
  if (r.status !== 0) console.log(ja ? "\n更新できませんでした。上の文章をご確認ください。前の版はそのまま使えます。" : "\nIt was not updated. The lines above say why. The version you have still works.");
  console.log(ja ? "\nこの画面は閉じて大丈夫です。" : "\nYou can close this window.");
  setTimeout(() => process.exit(r.status ?? 1), 20000);  // a window that vanishes cannot be read
}
