/**
 * FILE: server/previous.mjs
 * PURPOSE: One old copy of an approved video that is made again, so Review can show the old one beside the new one.
 * OVERVIEW: keepPrevious() copies the upright video and its picture to <data>/previous/<slug>/ while the new render begins;
 *           previousOf() gives them once the reel's own file is a newer one. The render itself writes over the old file.
 * USAGE: keepPrevious(DATA, slug, isApproved) when a render starts; previousOf(DATA, slug) for GET /api/reel
 * NOTES: Disk use is bounded: one copy a reel (the next approved one takes its place) and KEEP reels, the oldest go first;
 *        about 20 MB each. A copy that fails, or that the render overtook, is dropped: a render never waits for it.
 */
import { existsSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { copyFile, mkdir, rename } from "node:fs/promises";
import { join } from "node:path";

export const KEEP = 40;
const stampOf = (/** @type {string} */ f) => { try { const s = statSync(f); return `${s.size}-${Math.round(s.mtimeMs)}`; } catch { return ""; } };
const liveOf = (/** @type {string} */ data, /** @type {string} */ slug) => join(data, "renders", `story-${slug}`, `${slug}_9x16.mp4`);

/** @param {string} data @param {string} slug @param {() => Promise<boolean>} isApproved @param {number} [keep]
 *  @returns {Promise<boolean>} is there a new old copy? */
export async function keepPrevious(data, slug, isApproved, keep = KEEP) {
  const live = liveOf(data, slug), was = stampOf(live), home = join(data, "previous"), dir = join(home, slug), part = join(dir, "part.mp4");
  if (!was || !(await isApproved())) return false;
  await mkdir(dir, { recursive: true });
  await copyFile(live, part);
  if (stampOf(live) !== was) { rmSync(part, { force: true }); return false; }  // the new video came first
  const hook = join(data, "renders", `story-${slug}`, "hook.jpg");
  if (existsSync(hook)) await copyFile(hook, join(dir, "hook.jpg"));
  await rename(part, join(dir, "9x16.mp4"));
  writeFileSync(join(dir, "previous.json"), JSON.stringify({ stamp: was, made: new Date(Number(was.split("-")[1])).toISOString(), kept: Date.now() }));
  const age = (/** @type {string} */ s) => { try { return JSON.parse(readFileSync(join(home, s, "previous.json"), "utf8")).kept || 0; } catch { return 0; } };
  const all = readdirSync(home).filter((s) => s !== slug).sort((a, b) => age(b) - age(a));
  for (const s of all.slice(Math.max(0, keep - 1))) rmSync(join(home, s), { recursive: true, force: true });
  return true;
}

/** The approved video before the one there is now: {path, hook, made}, or null (none kept, or nothing newer is made yet).
 *  @param {string} data @param {string} slug */
export function previousOf(data, slug) {
  const dir = join(data, "previous", slug), path = join(dir, "9x16.mp4"), hook = join(dir, "hook.jpg");
  try {
    const { stamp, made } = JSON.parse(readFileSync(join(dir, "previous.json"), "utf8")), now = stampOf(liveOf(data, slug));
    return now && now !== stamp && existsSync(path) ? { path, hook: existsSync(hook) ? hook : null, made } : null;
  } catch { return null; }
}
