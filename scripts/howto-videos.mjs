#!/usr/bin/env node
/**
 * FILE: scripts/howto-videos.mjs
 * PURPOSE: Make the how-to videos of the guide: a real browser presses the studio's real buttons, a local voice says what is
 *          being done, and src/howto.tsx lays the pointer, the zoom and the words over it. Run it again after the pages change.
 * USAGE:   node scripts/howto-videos.mjs --out <dir> [--lang en,ja] [--only add,make] [--url http://127.0.0.1:4811] [--redraw]
 *          The films in scripts/howto/steps.mjs follow one another: "add" needs a brand-new studio with no footage, "make" the
 *          clips it added, "watch" the video made from them, and so on. They press Make, Approve and Send, so give them a
 *          studio of its own (its own STUDIO_HOME, STUDIO_DATA and port), never the one you work in: an address without
 *          HOWTO_STUDIO=yes in the environment is refused. HOWTO_CLIPS: the folder that plays "Videos". --redraw: only lay out
 *          and speak again what was filmed before.
 * OUTPUT:  <dir>/<lang>/<id>.mp4 (1280x720), .webp (its first picture) and .vtt (subtitles).
 * DEPENDENCIES: Google Chrome, ffmpeg (STUDIO_TOOLS or PATH), the studio's Python with a local voice, Remotion
 */
import { execFileSync, spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { FILMS, MORE } from "./howto/steps.mjs";
import { record } from "./howto/record.mjs";

const arg = (/** @type {string} */ k, /** @type {string} */ d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] ?? d : d; };
const ROOT = fileURLToPath(new URL("..", import.meta.url)), OUT = resolve(arg("out", "howto")), BASE = arg("url", ""), REDRAW = process.argv.includes("--redraw");
const LANGS = /** @type {("en" | "ja")[]} */ (arg("lang", "en,ja").split(",")), ONLY = arg("only", "").split(",").filter(Boolean);
const tool = (/** @type {string} */ n) => [`${n}.exe`, n].map((x) => join(process.env.STUDIO_TOOLS || "", x)).find((x) => process.env.STUDIO_TOOLS && existsSync(x)) || n;
const FFMPEG = tool("ffmpeg"), FFPROBE = tool("ffprobe"), PY = process.env.STUDIO_PY || "python";
const VOICE = { en: process.env.HOWTO_VOICE_EN || "natural:F1", ja: process.env.HOWTO_VOICE_JA || "aivis:888753763" };
const SAID = { en: { part: (/** @type {number} */ n) => (n ? `Step ${n}` : "Lazycow in a minute"), later: "A few minutes later", label: "The voice is made by a computer ({v}). {who}", who: "Kumo Lodge is a made-up inn.", drawn: "The voice is made by a computer ({v}). These windows are drawings: yours look a little different." },
  ja: { part: (/** @type {number} */ n) => (n ? `その${n}` : "1分でわかるLazycow"), later: "数分後", label: "声はコンピューターが作っています（{v}）。{who}", who: "Kumo Lodgeは架空の宿です。", drawn: "声はコンピューターが作っています（{v}）。画面は絵なので、実際とは少し違います。" } };
const STEP = { idea: 0, "install-windows": 1, "install-mac": 1, add: 2, make: 3, watch: 4, post: 5, week: 6 };
const run = (/** @type {string} */ bin, /** @type {string[]} */ args) => execFileSync(bin, args, { stdio: ["ignore", "pipe", "inherit"], encoding: "utf8" });
const secondsOf = (/** @type {string} */ f) => Number(run(FFPROBE, ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", f]));

const films = [...FILMS, ...MORE.filter((f) => ONLY.includes(f.id))].filter((f) => !ONLY.length || ONLY.includes(f.id)), work = join(OUT, "work");
if (!REDRAW && films.some((f) => f.start("http://x", "en").startsWith("http")) && (!BASE || process.env.HOWTO_STUDIO !== "yes")) {
  console.error("These films press Make, Approve and Send. Give them a studio of its own: HOWTO_STUDIO=yes node scripts/howto-videos.mjs --url http://127.0.0.1:<its port>");
  process.exit(2);
}
mkdirSync(work, { recursive: true });
for (const f of ["DMSans.ttf", "DelaGothicOne-Regular.ttf"]) copyFileSync(join(ROOT, "public/fonts", f), join(work, f));
run(FFMPEG, ["-v", "error", "-nostdin", "-y", "-f", "lavfi", "-i", "aevalsrc='0.5*sin(2*PI*(720-2600*t)*t)*exp(-45*t)':d=0.12:s=44100", join(work, "press.wav")]);

/** @type {{ props: any, dest: string }[]} */ const drawn = [];
for (const lang of LANGS) for (const film of films) {
  const dir = join(work, lang, film.id); mkdirSync(join(dir, "voice"), { recursive: true });
  const words = [film.title, ...film.steps.map((s) => ({ ...s, ...(s.say || {}) }))].map((s) => /** @type {any} */ (s)[lang]);
  const files = words.map((_, i) => join(dir, "voice", `${i}.wav`)), spoken = join(dir, "voice/said.json"), key = JSON.stringify([VOICE[lang], words]);
  let was = null; try { was = JSON.parse(readFileSync(spoken, "utf8")); } catch { /* not yet spoken */ }
  if (was?.key !== key) {
    const r = spawnSync(PY, [join(ROOT, "scripts/howto/voice.py")], { input: JSON.stringify({ lang, voice: VOICE[lang], lines: words.map((w, i) => [w, files[i]]) }), encoding: "utf8", env: { ...process.env, PYTHONUTF8: "1" }, stdio: ["pipe", "pipe", "inherit"] });
    const said = JSON.parse(String(r.stdout).trim().split("\n").at(-1) || "{}");
    if (r.status !== 0 || said.gone?.length) throw new Error(`No voice for: ${said.gone || r.status}`);
    was = { key, voice: said.voice }; writeFileSync(spoken, JSON.stringify(was));
  }
  const seconds = files.map(secondsOf), log = join(dir, "log.json");
  if (!REDRAW) {
    const v = await record({ film, lang, base: BASE, out: dir, seconds: seconds.slice(1), ffmpeg: FFMPEG });
    console.log(`${lang} ${film.id}: ${v.seconds.toFixed(1)} s, ${v.frames} pictures${v.errors.length ? `, page errors: ${v.errors.join(" | ")}` : ""}`);
  }
  const path = `${lang}/${film.id}`;
  drawn.push({ dest: join(OUT, lang, film.id), props: { dir: path, lang, number: SAID[lang].part(/** @type {any} */ (STEP)[film.id]), title: film.title[lang], next: film.next[lang], color: film.color, lines: film.steps.map((s) => s[lang]),
    voices: files.slice(1).map((_, i) => `${path}/voice/${i + 1}.wav`), titleVoice: `${path}/voice/0.wav`, later: /** @type {any} */ (film).later?.[lang] || SAID[lang].later, label: SAID[lang][film.start("", lang).startsWith("file") ? "drawn" : "label"].replace("{v}", was.voice).replace("{who}", /** @type {any} */ (film).who?.[lang] || SAID[lang].who), log: JSON.parse(readFileSync(log, "utf8")), seconds: seconds.slice(1) } });
}

const { bundle } = await import("@remotion/bundler"), { renderMedia, renderStill, selectComposition } = await import("@remotion/renderer");
const serveUrl = await bundle({ entryPoint: join(ROOT, "src/howto.tsx"), publicDir: work });
const clock = (/** @type {number} */ s) => new Date(s * 1000).toISOString().slice(11, 23);
for (const { props, dest } of drawn) {
  mkdirSync(join(dest, ".."), { recursive: true });
  const composition = await selectComposition({ serveUrl, id: "HowTo", inputProps: props });
  await renderMedia({ serveUrl, composition, inputProps: props, codec: "h264", crf: 16, outputLocation: join(work, props.dir, "raw.mp4"), concurrency: 4, logLevel: "error" });
  await renderStill({ serveUrl, composition, inputProps: props, frame: 60, output: join(work, props.dir, "poster.png"), logLevel: "error" });
  run(FFMPEG, ["-v", "error", "-nostdin", "-y", "-i", join(work, props.dir, "raw.mp4"), "-af", "loudnorm=I=-16:TP=-1.5:LRA=11", "-c:v", "libx264", "-preset", "slow", "-crf", "27", "-pix_fmt", "yuv420p", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "96k", "-ar", "44100", "-movflags", "+faststart", `${dest}.mp4`]);
  run(FFMPEG, ["-v", "error", "-nostdin", "-y", "-i", join(work, props.dir, "poster.png"), "-c:v", "libwebp", "-quality", "82", `${dest}.webp`]);
  const cues = props.log.steps.map((/** @type {any} */ s, /** @type {number} */ i) => { const a = 2.6 + s.t, end = props.log.steps[i + 1]?.t ?? props.log.seconds; return `${clock(a)} --> ${clock(Math.min(2.6 + end, a + props.seconds[i] + 1.2))}\n${props.lines[i]}`; });
  writeFileSync(`${dest}.vtt`, `WEBVTT\n\n${cues.join("\n\n")}\n`);
  console.log(`${dest}.mp4 ${(statSync(`${dest}.mp4`).size / 1e6).toFixed(1)} MB, ${secondsOf(`${dest}.mp4`).toFixed(0)} s`);
}
