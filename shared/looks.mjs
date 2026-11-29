/**
 * FILE: shared/looks.mjs
 * PURPOSE: The look and recipe names (shared/looks.json) and the pure helpers src/looks.tsx uses,
 *          so node tests can check them without a renderer.
 * OVERVIEW: parseMeter splits the altitude line into label, number and unit; splitGroups pairs shots
 *           for the split look; opensShown and headlineAlpha say how the headline stands on the first frame
 *           and comes back under the loop ending. strikeAt, quizReveal, checklistAt, routePoints and routePath time
 *           and draw the genre recipes (myth, quiz, packing, route).
 * DEPENDENCIES: shared/looks.json
 * USAGE: import { LOOKS, RECIPES, parseMeter, splitGroups } from "../shared/looks.mjs"
 * NOTES: py/studio/staging.py reads the same JSON.
 */
import spec from "./looks.json" with { type: "json" };

export const LOOKS = Object.keys(spec.looks);
export const RECIPES = Object.keys(spec.recipes);

/** "標高1,444m。" → { label: "標高", value: 1444, unit: "m" }; null when the line has no number. */
export function parseMeter(ja) {
  const m = String(ja).replace(/\n/g, "").match(/^(.*?)(\d{1,3}(?:,\d{3})+|\d+)\s*(m|ｍ|km)/);
  if (!m) return null;
  return { label: m[1].replace(/[、。\s]+$/, ""), value: Number(m[2].replace(/,/g, "")), unit: m[3] === "ｍ" ? "m" : m[3] };
}

/** Pairs for the split look: (0,1), (2,3)… and the last shot alone under the end card. */
export function splitGroups(n) {
  const groups = [];
  let i = 0;
  while (i < n - 1) {
    if (i + 1 < n - 1) {
      groups.push([i, i + 1]);
      i += 2;
    } else {
      groups.push([i]);
      i += 1;
    }
  }
  if (n > 0) groups.push([n - 1]);
  return groups;
}

/**
 * Words from frame 0 (27 Nov 2026: 83 % of Shorts viewers swipe away, and a headline typed in from 0.1 s left the first
 * frame the feed shows without words). A hook that starts within one frame of the start is drawn whole at once: no fade,
 * no letters arriving, the kicker and the English with it. Every recipe keeps its look, already arrived (pov: typed,
 * caret blinking; altitude: the counter at its number, the ruler still running). A hook that starts later (an older
 * project's props) keeps its arrival. py/studio/reels.py open_on_words moves every hook to 0.0 before a render.
 */
export const OPEN_SEC = 1 / 30;
export const opensShown = (beat) => !!beat && beat.kind === "hook" && Number(beat.startSec) < OPEN_SEC;

/** Frames of the loop ending (src/looks.tsx LoopTail): the opening shot dissolves in under the reel's last frames. */
export const LOOP_FRAMES = 12;

/**
 * How visible the headline is at `frame`: 0..1, and whether it is drawn at all.
 * inSec / outSec: the fade in and out the component uses (Story 0.5 / 0.35, the looks 0.4 / 0.3).
 * tail: { from, to } frames of the loop ending, or null. A headline shown from frame 0 comes back over the tail, so the
 * last frame matches the first and a replay has no seam (the opening shot dissolves in beneath it at the same time).
 * @param {{ kind: string, startSec: number, endSec: number }} beat
 * @param {number} frame
 * @param {number} fps
 * @param {{ inSec?: number, outSec?: number, tail?: { from: number, to: number } | null }} [opts]
 * @returns {{ alpha: number, live: boolean, shown: boolean }}
 */
export function headlineAlpha(beat, frame, fps, { inSec = 0.5, outSec = 0.35, tail = null } = {}) {
  const t = frame / fps;
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const shown = opensShown(beat);
  const live = t >= (shown ? 0 : beat.startSec) && t < beat.endSec;
  const inT = shown ? 1 : clamp((t - beat.startSec) / inSec);
  const outT = clamp((beat.endSec - t) / outSec);
  let alpha = live ? Math.min(inT, outT) : 0;
  if (shown && tail && tail.to - 1 > tail.from && frame >= tail.from) alpha = Math.max(alpha, clamp((frame - tail.from) / (tail.to - 1 - tail.from)));
  return { alpha, live: live || alpha > 0, shown };
}

/* ---------- the genre recipes of 29 Nov 2026 (report, myth, packing, route, quiz) ---------- */

/** Myth: seconds after the headline starts that the line strikes through it (shared/looks.json recipes.myth). */
export const STRIKE_SEC = Number(spec.recipes.myth?.strikeSec ?? 2.5);
/** Which one?: the reveal's length at the end of the pairs (shared/looks.json recipes.quiz). */
export const REVEAL_SEC = Number(spec.recipes.quiz?.revealSec ?? 2);

/**
 * When the myth's line strikes through the headline, in reel seconds: STRIKE_SEC after it starts, but always 0.8 s
 * before it leaves, so the struck headline is seen. Same rule as py/studio/staging.py strike_at (the sound plan's
 * soft hit lands on it).
 * @param {{ startSec: number, endSec: number }} hook
 */
export function strikeAt(hook) {
  const start = Number(hook.startSec) || 0;
  const end = Number(hook.endSec) || 0;
  return Math.round((start + Math.max(0, Math.min(STRIKE_SEC, end - start - 0.8))) * 100) / 100;
}

/**
 * Which one?: the reveal's seconds, { from, to }: the REVEAL_SEC before the end card (the last pair is on screen then),
 * or the reel's last REVEAL_SEC without one.
 * @param {{ kind: string, startSec: number }[]} beats
 * @param {number} totalSec
 */
export function quizReveal(beats, totalSec) {
  const end = beats.find((b) => b.kind === "end");
  const to = end ? Number(end.startSec) : totalSec;
  return { from: Math.max(0, to - REVEAL_SEC), to };
}

/**
 * Packing list: the lines already on the checklist at `t` seconds (each stays once it arrives), until the end card.
 * @param {{ kind: string, startSec: number }[]} beats
 * @param {number} t
 */
export function checklistAt(beats, t) {
  const end = beats.find((b) => b.kind === "end");
  if (end && t >= Number(end.startSec)) return [];
  return beats.filter((b) => b.kind === "line" && t >= Number(b.startSec));
}

/** A small seeded random (mulberry32) from a string: the same reel draws the same route. */
function seeded(text) {
  let h = 1779033703 ^ String(text).length;
  for (const ch of String(text)) h = Math.imul(h ^ ch.charCodeAt(0), 3432918353), (h = (h << 13) | (h >>> 19));
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Route in: the route line's points, from the bottom of its band up to the top, winding left and right and narrowing as
 * it climbs, like a road seen into the distance. A drawing, not a map: it claims no distance or time.
 * band: where it may go (shared/story-layout.mjs routeBand: the part of the safe zone the lines leave free).
 * @param {{ x: number, right: number, top: number, bottom: number }} band
 * @param {string} seed  e.g. the first shot's file, so a reel keeps its route across renders
 * @returns {{ x: number, y: number }[]}
 */
export function routePoints(band, seed = "") {
  const r = seeded(seed);
  const w = band.right - band.x;
  const h = band.bottom - band.top;
  const n = 5;
  const mid = band.x + w * (0.45 + r() * 0.1);
  const out = [];
  for (let k = 0; k < n; k++) {
    const f = k / (n - 1);
    const swing = (k % 2 === 0 ? -1 : 1) * w * 0.3 * (1 - 0.55 * f) * (0.85 + r() * 0.3);
    const x = Math.max(band.x, Math.min(band.right, mid + swing));
    const y = band.bottom - h * f;
    out.push({ x: Math.round(x), y: Math.round(y) });
  }
  return out;
}

/** The SVG path through the points, smoothed (Catmull-Rom as cubic Béziers). */
export function routePath(points) {
  if (!points.length) return "";
  const p = points;
  let d = `M ${p[0].x} ${p[0].y}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] || p[i];
    const b = p[i];
    const c = p[i + 1];
    const e = p[i + 2] || c;
    const c1 = { x: b.x + (c.x - a.x) / 6, y: b.y + (c.y - a.y) / 6 };
    const c2 = { x: c.x - (e.x - b.x) / 6, y: c.y - (e.y - b.y) / 6 };
    d += ` C ${c1.x.toFixed(1)} ${c1.y.toFixed(1)} ${c2.x.toFixed(1)} ${c2.y.toFixed(1)} ${c.x} ${c.y}`;
  }
  return d;
}
