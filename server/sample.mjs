/**
 * FILE: server/sample.mjs
 * PURPOSE: The sample cafe: a project with footage in it, so somebody new can watch the studio make a reel before they
 *          have read in a folder of their own (outside audit, 20 Dec 2026: an hour to the first result is too long).
 * OVERVIEW: sampleClips() turns the ten public-domain photos of examples/sample-cafe into ten slow-moving clips with the
 *           studio's own ffmpeg (a reel is at most 30% photos, and ten real clips would add 14 MB to the download).
 *           sampleFiles() writes what makes it this cafe: name, three themes, every network off, one draft a day.
 *           sampleMaker() puts them together: the project is on the list only when all of it is there.
 * DEPENDENCIES: node:child_process, node:fs, node:path, examples/sample-cafe, shared/channels.json
 * USAGE: POST /api/workspaces/sample (server/review.mjs). The project is like any other: the Projects window takes it off
 *        the list, and its files stay in its folder until a person deletes them.
 * NOTES: Every network starts off in it, and it has no account: nothing goes out unless a person sets that up there.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { freeName } from "./opening.mjs";

const SECONDS = 6, FPS = 30;
/** One slow move per clip, in turn, so no two neighbours move alike. `on` is the frame number, d the last one. */
const MOVES = [
  { z: "1+0.10*on/d", x: "iw/2-iw/zoom/2", y: "ih/2-ih/zoom/2" },        // closer
  { z: "1.12", x: "(iw-iw/zoom)*on/d", y: "ih/2-ih/zoom/2" },            // to the right
  { z: "1.10-0.10*on/d", x: "iw/2-iw/zoom/2", y: "ih/2-ih/zoom/2" },     // further away
  { z: "1.12", x: "iw/2-iw/zoom/2", y: "(ih-ih/zoom)*(1-on/d)" },        // up
];

/** ffmpeg's arguments for one photo. @param {string} photo @param {string} to @param {number} i */
export function clipArgs(photo, to, i) {
  const frames = SECONDS * FPS, m = MOVES[i % MOVES.length], at = (/** @type {string} */ s) => s.replaceAll("on/d", `on/${frames - 1}`);
  const move = `zoompan=z='${at(m.z)}':x='${at(m.x)}':y='${at(m.y)}':d=${frames}:s=1440x1920:fps=${FPS}`;
  return ["-v", "error", "-nostdin", "-y", "-loop", "1", "-i", photo, "-vf", `scale=2880:3840,${move},format=yuv420p`, "-frames:v", String(frames),
    "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-movflags", "+faststart", to];
}
/** @param {string} ffmpeg @param {string[]} args @returns {Promise<void>} */
function run(ffmpeg, args) {
  return new Promise((ok, fail) => {
    const p = spawn(ffmpeg, args, { windowsHide: true, stdio: ["ignore", "ignore", "pipe"] });
    let said = "";
    p.stderr.on("data", (b) => { said = (said + b).slice(-400); });
    p.on("error", (e) => fail(new Error(`The video tool (ffmpeg) did not start: ${e.message}`)));
    p.on("close", (code) => (code === 0 ? ok() : fail(new Error(`The sample's clips could not be made: ${said.trim() || `ffmpeg ended with ${code}`}`))));
  });
}
/** The sample's clips in `to`, one after another (about half a minute in all). Returns how many. */
export async function sampleClips({ root, ffmpeg, to }) {
  const from = join(root, "examples", "sample-cafe", "photos"), photos = readdirSync(from).filter((f) => f.endsWith(".jpg")).sort();
  mkdirSync(to, { recursive: true });
  for (const [i, f] of photos.entries()) await run(ffmpeg, clipArgs(join(from, f), join(to, f.replace(/\.jpg$/, ".mp4")), i));
  return photos.length;
}
/** The theme in the page's language, as a starter story is (server/ui/js/21-make.js mkStoryTheme): `ja` is the line a reel
 *  shows large, whatever its language, and a Japanese reel has the English under it. @param {any} file @param {string} lang */
export function inLanguage(file, lang) {
  if (lang === "ja") return file;
  const one = (/** @type {{en: string}} */ x) => ({ ja: x.en, en: "" });
  return { ...file, themes: Object.fromEntries(Object.entries(file.themes).map(([k, t]) => [k, { ...t, hook: one(t.hook), lines: t.lines.map(one) }])) };
}
/** What makes the project this cafe, written into its data folder. */
export function sampleFiles({ root, data, lang = "en" }) {
  const all = JSON.parse(readFileSync(join(root, "shared", "channels.json"), "utf8")).channels.map((/** @type {{id: string}} */ c) => c.id);
  const put = (/** @type {string} */ name, /** @type {unknown} */ v) => writeFileSync(join(data, name), JSON.stringify(v, null, 2) + "\n");
  const read = (/** @type {string} */ name) => JSON.parse(readFileSync(join(root, "examples", "sample-cafe", name), "utf8"));
  for (const name of ["brand.json", "profiles.json"]) put(name, read(name));
  put("themes.json", inLanguage(read("themes.json"), lang));
  put("networks.json", { on: [], off: all, accounts: {}, chrome: [] });
  put("autopost.json", { drafts: { on: true, perDay: 1 } });
}

/** @typedef {{id: string, name: string, sample?: boolean, env?: Record<string, string>}} Project */
// Anything in the folder counts: a person may have put their own videos in.
const hasClips = (/** @type {Project} */ w) => { try { return readdirSync(w.env?.STUDIO_SOURCE || "").length > 0; } catch { return false; } };
/**
 * The function that makes the sample, or finds the one there is. Two presses at once share one run; a failed run is forgotten.
 * @param {{root: string, ffmpeg: string, home: string, projects: () => Project[], clips?: typeof sampleClips,
 *   create: (b: object, fill: (data: string, source: string) => object) => Project}} o
 * @returns {(lang?: string) => Promise<{made: string, name: string, fresh: boolean, clips?: number}>}
 */
export function sampleMaker({ root, ffmpeg, home, projects, create, clips = sampleClips }) {
  /** @type {Promise<{made: string, name: string, fresh: boolean, clips?: number}>|null} */
  let run = null;
  const make = async (/** @type {string} */ lang) => {
    const have = projects().find((w) => w.sample && existsSync(w.env?.STUDIO_DATA || ""));
    if (have && hasClips(have)) return { made: have.id, name: have.name, fresh: false };
    const tmp = join(home, "sample-clips.part"), tidy = () => { try { rmSync(tmp, { recursive: true, force: true }); } catch { /* held by another program: the next run writes over it */ } };
    const into = (/** @type {string} */ dir) => { mkdirSync(dir, { recursive: true }); for (const f of readdirSync(tmp)) if (f.endsWith(".mp4")) renameSync(join(tmp, f), join(dir, f)); };
    try {
      tidy();
      const n = await clips({ root, ffmpeg, to: tmp });
      if (have) { into(have.env?.STUDIO_SOURCE || ""); return { made: have.id, name: have.name, fresh: false, clips: n }; }  // its clips were deleted
      const made = create({ name: freeName(projects(), "Sample Cafe"), color: "#a16207" }, (data, source) => { into(source); sampleFiles({ root, data, lang }); return { sample: true }; });
      return { made: made.id, name: made.name, fresh: true, clips: n };
    } finally { tidy(); }
  };
  return (lang = "en") => {
    if (!run) { run = make(lang); const done = () => { run = null; }; run.then(done, done); }
    return run;
  };
}
