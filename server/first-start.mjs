/**
 * FILE: server/first-start.mjs
 * PURPOSE: Whether a studio reads its footage folders as soon as it starts (BL-144). A new project whose folder already
 *          holds footage said "Drop your videos here" until the watcher's first look, 90 s after start (and never in a
 *          look-only studio). A project that was never read (no <data>/sources_state.json yet, the file every read
 *          writes) is read a few seconds after start instead.
 *          Also the free music a new install left for later: it is fetched while the person answers the first questions.
 * USAGE: import { firstStartRead, musicLater } from "./first-start.mjs" (server/review.mjs, scripts/setup.mjs).
 * NOTES: A look-only studio (STUDIO_QUIET=1) starts nothing by itself, and may share another studio's data folder:
 *        Home offers it a "Read these N files now" button instead (GET /api/sources?look=1). STUDIO_WATCH_MINUTES=0
 *        turns the watcher off, and with it this read.
 */
import { copyFileSync, existsSync, linkSync, mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** The note an installer leaves (setup.mjs --music-later): "the music is still to come". It goes once a track is there. */
export function musicLater(data) {
  const file = join(data, "audio", "music-later.txt");
  return { file, due: () => existsSync(file), done: () => rmSync(file, { force: true }),
    leave: () => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, "The studio fetches its free music when it opens.\n"); } };
}
/**
 * The free music of one project for a new one, which had none: its reels, the sample cafe's first one too, were silent (1 Jan 2027).
 * Only what the studio fetched itself (ov_*, free for everybody), never the person's own music. Nothing there yet: the new project
 * gets the note, and fetches its own. Returns how many files it has now.
 */
export function shareMusic(from, to) {
  const a = join(from, "audio", "music"), b = join(to, "audio", "music");
  const all = existsSync(a) ? readdirSync(a) : [], files = all.filter((f) => /^ov_[^.]+\.\w+$/.test(f) && all.includes(`${f}.json`));
  if (!files.length) { musicLater(to).leave(); return 0; }
  mkdirSync(b, { recursive: true });
  for (const f of files.flatMap((x) => [x, `${x}.json`])) {
    if (existsSync(join(b, f))) continue;
    try { linkSync(join(a, f), join(b, f)); } catch { copyFileSync(join(a, f), join(b, f)); }  // the same file twice on one disk takes no room
  }
  return files.length;
}
/** Whether a render waits: its music is on its way, for at most `most` ms (a slow host must not hold the line). */
export const waitsForMusic = (job, now = Date.now(), most = 5 * 60_000) => job?.status === "running" && now - job.started < most;

/** { read: boolean, why: string } for a studio about to start. */
export function firstStartRead({ quiet, watchMinutes, data, exists = existsSync }) {
  if (quiet) return { read: false, why: "look-only studio: a person reads the folder from Home" };
  if (!(watchMinutes > 0)) return { read: false, why: "the footage watcher is off" };
  if (exists(join(data, "sources_state.json"))) return { read: false, why: "read before: the watcher keeps it up to date" };
  return { read: true, why: "first start" };
}
