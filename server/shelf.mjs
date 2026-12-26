/*
 * FILE: server/shelf.mjs
 * PURPOSE: The name of a reel's folder in public/mezz, which every project of this program shares.
 * OVERVIEW: The main project's folders carry the reel's name alone; any other project's start with a short mark made of
 *           its data folder, so two projects with a reel of the same name never cut their clips over each other's.
 *           py/studio/config.py shelf_prefix writes the folders; test/shelf.test.mjs holds the two together.
 * USAGE: shelfPrefix(DATA, mainData) -> "" or "p1a2b3c-"; shelveOld(...) once at start
 */
import { createHash } from "node:crypto";
import { existsSync, readdirSync, renameSync } from "node:fs";
import { join, normalize } from "node:path";

/** @param {string} data @param {string} main */
export function shelfPrefix(data, main) {
  const [a, b] = [data, main].map((p) => normalize(p).replaceAll("\\", "/").replace(/\/+$/, "").toLowerCase());
  return a === b ? "" : `p${createHash("sha1").update(a, "utf8").digest("hex").slice(0, 6)}-`;
}

/**
 * The cut clips a project made before its folders had a mark move under it, so the editor's preview and the moment chosen
 * in each clip stay. A name another project has a video of, too, is left alone: nobody can tell whose clips those are.
 * @param {string} root @param {string} data @param {string} main @param {string[]} [others] the data folders of the other projects
 * @returns {number} how many moved
 */
export function shelveOld(root, data, main, others = []) {
  const mark = shelfPrefix(data, main), mezz = join(root, "public", "mezz");
  if (!mark || !existsSync(join(data, "renders"))) return 0;
  const rest = [main, ...others].filter((d) => shelfPrefix(d, main) !== mark);
  let moved = 0;
  for (const name of readdirSync(join(data, "renders"))) {
    const slug = name.startsWith("story-") ? name.slice(6) : "";
    if (!slug || !existsSync(join(mezz, slug)) || existsSync(join(mezz, mark + slug)) || rest.some((d) => existsSync(join(d, "renders", name)))) continue;
    try { renameSync(join(mezz, slug), join(mezz, mark + slug)); moved++; } catch { /* in use: the next start moves it, or the next render cuts new ones */ }
  }
  return moved;
}
