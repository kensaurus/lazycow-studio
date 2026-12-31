/**
 * FILE: server/bring-home.mjs
 * PURPOSE: Put the first project's own files where they belong, once, for an install made before 0.70.
 * OVERVIEW: `.env.example` leaves STUDIO_PROJECTS, STUDIO_DRAFTS and STUDIO_READY empty. Until 0.70 the Python side read an
 *           empty one as the folder the program runs in, so reel files, the word bank, drafts and approved films were written
 *           beside the code, and listing the reels stopped at package.json. Now empty means the usual folder in the data
 *           folder, and bringHome() moves what lies in the old place there, when the studio starts.
 *           Only what is surely the studio's moves: a reel file named after the slug inside it; a draft folder of a known
 *           reel that holds nothing but folders of networks; an approved folder (<date>_<slug>). Nothing is ever overwritten.
 *           The files are the first project's. So bringHomeAtStart() moves them only when this studio opens that project's own data
 *           folder (the one .env names, else ./data): a second studio, a test or a container with another folder leaves them.
 * DEPENDENCIES: ./shelf.mjs (is it the main project's folder?)
 * USAGE: bringHomeAtStart(ROOT, SHELL_ENV, FILE_ENV_BASE) -> { data, moved: ["my-first.json", ...] }
 * NOTES: A folder that is set in .env is given as "": it always worked, and there is nothing to bring. Moving, not copying:
 *        a copy would bring a deleted reel back at the next start.
 */
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { shelfPrefix } from "./shelf.mjs";

const SLUG = /^[a-z0-9][a-z0-9-]*$/;

/** One file or folder to its new place; false when something is there already or it cannot move now (the next start tries again).
 *  @param {string} from @param {string} to */
function move(from, to) {
  if (existsSync(to) || resolve(from) === resolve(to)) return false;
  mkdirSync(dirname(to), { recursive: true });
  try { renameSync(from, to); return true; } catch (e) {
    if (/** @type {NodeJS.ErrnoException} */ (e).code !== "EXDEV") return false;
  }
  // Another disk: copy beside the new place, then name it, then take the old one away. A copy that stops half way is never taken for the whole.
  const half = `${to}.part`;
  try {
    rmSync(half, { recursive: true, force: true });
    cpSync(from, half, { recursive: true, preserveTimestamps: true });
    renameSync(half, to);
  } catch { rmSync(half, { recursive: true, force: true }); return false; }
  rmSync(from, { recursive: true, force: true });
  return true;
}

/**
 * @param {string} root the program's folder
 * @param {{projects: string, drafts: string, ready: string, words: string, renders: string, networks: string[]}} to "" = set by the person: leave it
 * @returns {string[]} what moved
 */
export function bringHome(root, to) {
  /** @type {string[]} */ const moved = [];
  /** @type {import("node:fs").Dirent[]} */ let here;
  try { here = readdirSync(root, { withFileTypes: true }); } catch { return moved; }
  const take = (/** @type {string} */ name, /** @type {string} */ dest) => { if (move(join(root, name), dest)) moved.push(name); };
  if (to.projects) {
    for (const f of here) {
      const slug = f.isFile() && f.name.endsWith(".json") ? f.name.slice(0, -5) : "";
      if (!SLUG.test(slug)) continue;
      try { if (JSON.parse(readFileSync(join(root, f.name), "utf8"))?.slug !== slug) continue; } catch { continue; }
      take(f.name, join(to.projects, f.name));
    }
  }
  if (to.words && here.some((f) => f.isFile() && f.name === "words.json")) take("words.json", to.words);
  const known = (/** @type {string} */ slug) => existsSync(join(to.renders, `story-${slug}`)) || (to.projects !== "" && existsSync(join(to.projects, `${slug}.json`)));
  for (const d of here) {
    if (!d.isDirectory()) continue;
    if (to.ready && /^\d{8}_[a-z0-9][a-z0-9-]*$/.test(d.name)) { take(d.name, join(to.ready, d.name)); continue; }
    if (!to.drafts || !SLUG.test(d.name) || !known(d.name)) continue;
    const inside = readdirSync(join(root, d.name), { withFileTypes: true });
    if (inside.length && inside.every((x) => x.isDirectory() && to.networks.includes(x.name))) take(d.name, join(to.drafts, d.name));
  }
  return moved;
}

/**
 * @param {string} root the program's folder
 * @param {Record<string, string | undefined>} shell the environment the studio was started with
 * @param {Record<string, string | undefined>} file .env as written, before a project changes it
 * @returns {{data: string, moved: string[]}}
 */
export function bringHomeAtStart(root, shell, file) {
  const data = file.STUDIO_DATA || join(root, "data");
  if (shell.STUDIO_DATA && shelfPrefix(resolve(shell.STUDIO_DATA), resolve(data))) return { data, moved: [] };
  const set = (/** @type {string} */ k) => shell[k] || file[k] || "", usual = (/** @type {string} */ k, /** @type {string} */ name) => (set(k) ? "" : join(data, name));
  /** @type {{channels: {id: string}[]}} */ const { channels } = JSON.parse(readFileSync(join(root, "shared", "channels.json"), "utf8"));
  return { data, moved: bringHome(root, {
    projects: usual("STUDIO_PROJECTS", "projects"), drafts: usual("STUDIO_DRAFTS", "drafts"), ready: usual("STUDIO_READY", "ready"),
    words: set("STUDIO_WORDS") ? "" : usual("STUDIO_PROJECTS", "words.json"), renders: join(data, "renders"), networks: channels.map((c) => c.id),
  }) };
}
