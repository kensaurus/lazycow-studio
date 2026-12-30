/**
 * FILE: server/manifests.mjs
 * PURPOSE: The record of each finished video (renders/story-<slug>/manifest.json), read again only when it changed. Opening
 *          one video read and parsed all of them: 485 files, 14 MB, 0.3 s in which the studio answered nobody (30 Dec 2026).
 * OVERVIEW: manifestReader(dir, first) -> { all(), one(slug) }. A file counts as changed by its time and size. A damaged
 *           record is left out: it never stops the others. After ten quiet minutes the records leave the memory.
 * NOTES: all() hands out the kept records themselves: read them, never write into them. one() gives a copy of its own.
 * USAGE: const records = manifestReader(RENDERS, HOUSE); records.one("latte-1207")
 */
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { isSlug, ownFiles } from "./trust.mjs";

/** @param {string} dir the renders folder @param {string[]} [first] the slugs that stand first in the list */
export function manifestReader(dir, first = [], { idleMs = 10 * 60_000 } = {}) {
  /** @type {Map<string, {stamp: string, m: any}>} */
  const kept = new Map();
  /** @type {any} */
  let idle = null;
  function read(/** @type {string} */ name) {
    clearTimeout(idle); idle = setTimeout(() => kept.clear(), idleMs); idle.unref?.();
    const folder = join(dir, name), file = join(folder, "manifest.json");
    try {
      const st = statSync(file), stamp = `${st.size}-${st.mtimeMs}`;
      let hit = kept.get(name);
      if (hit?.stamp !== stamp) { hit = { stamp, m: JSON.parse(readFileSync(file, "utf8")) }; kept.set(name, hit); }
      return typeof hit?.m?.slug === "string" ? ownFiles(hit.m, folder) : null;  // asked each time: its own files may have moved
    } catch { kept.delete(name); return null; }
  }
  const place = (/** @type {any} */ m) => { const i = first.indexOf(m.slug); return i < 0 ? 99 : i; };
  function all() {
    let names;
    try { names = readdirSync(dir).filter((d) => d.startsWith("story-")); } catch { return []; }
    const here = new Set(names);
    for (const k of kept.keys()) if (!here.has(k)) kept.delete(k);
    return names.map(read).filter(Boolean).sort((a, b) => place(a) - place(b) || a.slug.localeCompare(b.slug));
  }
  function one(/** @type {any} */ slug) {
    if (typeof slug !== "string" || !slug) return null;
    const own = isSlug(slug) ? read(`story-${slug}`) : null;
    const m = own?.slug === slug ? own : all().find((x) => x.slug === slug);  // a folder with another name than its reel
    return m ? structuredClone(m) : null;
  }
  return { all, one };
}
