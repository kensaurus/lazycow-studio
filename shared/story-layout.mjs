/**
 * FILE: shared/story-layout.mjs
 * PURPOSE: Where the Story composition puts its words, for every canvas and text style.
 * OVERVIEW: hook = the reversal headline, line = a proof sentence, end = the
 *           brand's end card (a registered name set on two lines). Four styles so reels do not all look alike:
 *             column  vertical Mincho top-right (tall canvases), lines low
 *             centre  horizontal headline centred in the upper third, lines centred low
 *             lower   horizontal headline in the lower third, lines high
 *             split   vertical Mincho top-left (tall canvases), lines low
 *           Vertical is for Japanese: a headline in Latin letters is set in rows, top left or right.
 *           Lines also take a side ("left" / "right"): the build puts each line on
 *           the side of its shot where the picture is quiet, so words do not cover
 *           the subject. Every box stays inside the safe zone (test/story.test.mjs).
 *           seriesBox is where a reel answers the question an earlier one asked.
 * DEPENDENCIES: shared/layout.mjs (safe zones from spec.json)
 * USAGE: storyLayout(w, h, hookColumns, style) and lineBox(L, side) from Story.tsx and the tests
 * NOTES: Japanese sizes leave 12% line spacing. Change a size here, not in TSX.
 */
import { safeOf } from "./layout.mjs";

export const STYLES = ["column", "centre", "lower", "split"];

/* Kana, kanji, hangul or full-width letters: the scripts that are set top to bottom. */
const UPRIGHT = /[\u3000-\u30ff\u3400-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/;

/**
 * How wide a row of words is, in ems. A Japanese character is one em; a Latin letter is about half, so counted as whole
 * ones an English headline was drawn at half its size (22 Dec 2026). The Latin widths are the widest of the ten headline
 * fonts (Dela Gothic One) plus the letter spacing, so the words stay inside their box in every type pairing.
 */
export function emWidth(row) {
  if (UPRIGHT.test(row)) return [...row].length;
  return [...row].reduce((n, c) => n + 0.04 + (/[MWmw@%]/.test(c) ? 1.06 : /[A-Z0-9&]/.test(c) ? 0.9 : /[ .,'’!:;iljtfrI|()-]/.test(c) ? 0.46 : 0.68), 0);
}

/**
 * The places of a line, one after the other: {t: what stands there, up: a short number standing upright}. In a line set top
 * to bottom a number of one or two digits takes one place and stands upright, as in Japanese print (21日, 14:45;
 * src/upright.tsx). A longer one (1,444), one with a point (14.9) and one that belongs to Latin letters (5km) stay as they are.
 */
export function uprightUnits(row, vertical) {
  if (!vertical) return [...row].map((t) => ({ t, up: false }));
  return [...row.matchAll(/((?<![0-9A-Za-z]|[0-9][.,])[0-9]{1,2}(?![0-9A-Za-z%]|[.,][0-9]))|[^]/gu)].map((m) => ({ t: m[0], up: m[1] !== undefined }));
}

export function storyLayout(w, h, hookColumns = ["不便だからこそ、", "景色がいい。"], style = "column") {
  const s = safeOf(w, h);
  const safeW = s.right - s.x;
  const safeH = s.bottom - s.y;
  const tall = h / w > 1.5;
  const st = STYLES.includes(style) ? style : "column";
  // A headline with no Japanese in it is never set top to bottom: turned letters are hard to read, and small.
  const latin = !hookColumns.some((c) => UPRIGHT.test(c));
  const vertical = tall && (st === "column" || st === "split") && !latin;
  const longest = Math.max(1, ...hookColumns.map((c) => (vertical ? uprightUnits(c, true).length : emWidth(c))));
  const hookFont = vertical
    ? Math.floor(Math.min(104, (safeH - 230) / (longest * 1.08)))
    : Math.floor(Math.min(latin ? (tall ? 128 : 108) : tall ? 92 : 84, (safeW - 20) / (longest * 1.04)));  // Latin letters look smaller at one size
  const hookW = vertical ? Math.ceil(hookColumns.length * hookFont * 1.32) : Math.ceil(longest * hookFont * 1.04);
  const hookH = vertical ? Math.ceil(longest * hookFont * 1.08) : Math.ceil(hookColumns.length * hookFont * 1.3);
  const enFont = tall ? 54 : 46;
  const lineFont = tall ? 58 : 46;
  const enLine = tall ? 46 : 38;
  const lineH = Math.ceil(2 * lineFont * 1.4 + 2 * enLine * 1.35 + 30);
  const enH = tall ? 170 : 120;

  let hook, hookEn, lineY, align;
  if (vertical) {
    const right = st === "column";
    hook = { x: right ? s.right - hookW - 10 : s.x + 10, y: s.y + 20, w: hookW, h: hookH, font: hookFont };
    const enW = Math.min(620, safeW - hookW - 40);
    hookEn = { x: right ? s.x + 10 : s.right - enW - 10, y: s.bottom - enH - 10, w: enW, h: enH, font: enFont };
    lineY = s.bottom - lineH - 8;
    align = right ? "left" : "right";
  } else if (st === "centre") {
    const y = Math.round(s.y + safeH * (tall ? 0.2 : 0.14));
    hook = { x: Math.round(s.x + (safeW - hookW) / 2), y, w: hookW, h: hookH, font: hookFont };
    hookEn = { x: s.x + 10, y: y + hookH + 16, w: safeW - 20, h: enH, font: enFont };
    lineY = s.bottom - lineH - 8;
    align = "center";
  } else if (st === "lower") {
    const y = Math.round(s.bottom - hookH - enH - 40);
    hook = { x: s.x + 10, y, w: hookW, h: hookH, font: hookFont };
    hookEn = { x: s.x + 10, y: y + hookH + 16, w: Math.min(1100, safeW - 20), h: enH, font: enFont };
    lineY = s.y + 20;
    align = "left";
  } else {
    const right = st === "split";
    hook = { x: right ? s.right - hookW - 10 : s.x + 10, y: s.y + 30, w: hookW, h: hookH, font: hookFont };
    hookEn = { x: s.x + 10, y: hook.y + hookH + 16, w: safeW - 20, h: enH, font: enFont };
    lineY = s.bottom - lineH - 8;
    align = right ? "right" : "left";
  }
  const line = { x: s.x + 10, y: lineY, w: safeW - 20, h: lineH, font: lineFont, enFont: enLine };
  const endH = tall ? 330 : 280;
  const end = { x: s.x, y: Math.round(s.y + (safeH - endH) / 2), w: safeW, h: endH };
  return { safe: s, hook, hookEn, line, end, vertical, style: st, hookAlign: st === "centre" ? "center" : vertical ? "start" : hook.x > s.x + safeW / 3 ? "right" : "left", lineAlign: align };
}

/** The line box for one caption. side: "left" | "right" | undefined (the style's default). */
export function lineBox(L, side) {
  const align = L.style === "centre" && !side ? "center" : side || L.lineAlign;
  const w = Math.round((L.line.w) * (align === "center" ? 1 : 0.86));
  const x = align === "right" ? L.line.x + L.line.w - w : align === "center" ? L.line.x : L.line.x;
  return { ...L.line, x, w, align };
}

/**
 * Ask, then answer (py/studio/asking.py). series: the series' name, the question asked before and its answer, across the
 * part of the picture the lines leave free (over them, or under them where the style sets the lines high). ask: the whole
 * text area, for the question a reel ends on.
 */
export function seriesBox(L) {
  const s = L.safe, tall = L.line.font > 50, h = tall ? 330 : 250;
  const low = L.style === "lower";
  return { x: s.x + 10, y: low ? s.bottom - h - 10 : s.y + 20, w: s.right - s.x - 20, h, font: tall ? 40 : 34, name: tall ? 32 : 28, word: tall ? 128 : 100, low };
}
/** The largest size, up to `most`, at which the widest of `rows` fits `w`. */
export const rowFont = (rows, w, most) => Math.floor(Math.min(most, w / (Math.max(1, ...rows.map(emWidth)) * 1.06)));

export function inside(box, s) {
  return box.x >= s.x && box.y >= s.y && box.x + box.w <= s.right && box.y + box.h <= s.bottom;
}

export function overlaps(a, b) {
  return a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
}

/* ---------- looks and recipes (src/looks.tsx, shared/looks.json) ---------- */

const tallSafe = (s) => s.bottom - s.y > (s.right - s.x) * 0.9;

/**
 * The kicker: a short framing label ("POV:", "3つの理由") shown with the headline. It goes above the
 * headline when there is room, else just above the English (vertical styles) or under it, never on the words.
 */
export function kickerBox(L) {
  const s = L.safe;
  const tall = tallSafe(s);
  const font = tall ? 44 : 38;
  const enFont = tall ? 34 : 30;
  const h = Math.ceil(font * 1.35 + enFont * 1.3 + 6);
  const w = Math.min(tall ? 760 : 900, s.right - s.x - 20);
  const hookX = L.hookAlign === "right" ? L.hook.x + L.hook.w - w : L.hookAlign === "center" ? Math.round(L.hook.x + (L.hook.w - w) / 2) : L.hook.x;
  const clampX = (x) => Math.max(s.x + 10, Math.min(s.right - 10 - w, x));
  // A vertical headline leaves the other top corner empty: the kicker goes there, beside it.
  const right = L.hook.x > s.x + (s.right - s.x) / 2;
  const besideX = right ? s.x + 10 : L.hook.x + L.hook.w + 24;
  const besideW = right ? L.hook.x - s.x - 34 : s.right - 10 - besideX;
  const beside = L.vertical && besideW >= 420 ? [{ x: besideX, y: L.hook.y, w: Math.min(w, besideW) }] : [];
  const candidates = [
    ...beside,
    { x: clampX(hookX), y: L.hook.y - h - 14 },
    { x: clampX(L.hookEn.x), y: L.hookEn.y - h - 12 },
    { x: clampX(L.hookEn.x), y: L.hookEn.y + L.hookEn.h + 8 },
    { x: s.x + 10, y: s.bottom - h - 4 },
  ].map((c) => ({ w, ...c, h, font, enFont }));
  const free = (b) => inside(b, s) && !overlaps(b, L.hook) && !overlaps(b, L.hookEn);
  return candidates.find(free) || candidates.find((b) => inside(b, s)) || candidates[candidates.length - 1];
}

/** The countdown's giant number for one line: beside the line box, on its side, never on the words. */
export function numeralBox(L, side) {
  const B = lineBox(L, side);
  const s = L.safe;
  const tall = tallSafe(s);
  const font = tall ? 300 : 230;
  const w = Math.round(font * 1.25);
  const h = Math.round(font * 1.02);
  const x = B.align === "right" ? s.right - w - 10 : B.align === "center" ? Math.round(s.x + (s.right - s.x - w) / 2) : s.x + 10;
  const linesHigh = B.y < s.y + (s.bottom - s.y) / 3;
  const y = linesHigh ? B.y + B.h + 6 : B.y - h - 6;
  return { x, y, w, h, font, align: B.align };
}

/**
 * The timeline rail (朝 昼 夕 夜). It shows after the headline, so it only has to keep off the lines:
 * the top of the safe zone, or the bottom when a style puts the lines high.
 */
export function railBox(L) {
  const s = L.safe;
  const tall = tallSafe(s);
  const h = tall ? 136 : 110;
  const linesHigh = L.line.y < s.y + (s.bottom - s.y) / 3;
  const y = linesHigh ? s.bottom - h - 6 : s.y + 6;
  return { x: s.x + 40, y, w: s.right - s.x - 80, h, font: tall ? 46 : 38, enFont: tall ? 30 : 26 };
}

/** The altitude counter that stands in for the headline: label, climbing number, English. */
export function meterBox(L) {
  const s = L.safe;
  const safeH = s.bottom - s.y;
  const tall = tallSafe(s);
  const label = tall ? 60 : 50;
  const num = tall ? 230 : 190;
  const en = tall ? 52 : 44;
  const h = Math.ceil(label * 1.3 + num * 1.02 + en * 1.3 + 24);
  const y = tall ? Math.round(s.y + safeH * 0.14) : Math.round(s.y + (safeH - h) / 2);
  return { x: s.x + 10, y, w: s.right - s.x - 20, h, label, num, en };
}

/** Season (or time) chips for the split look: one per half, beside the divider, right-aligned. */
export function chipBoxes(L, w, h) {
  const s = L.safe;
  const cw = 200;
  if (h > w) {
    const ch = 104;
    const mid = Math.round(h / 2);
    return [
      { x: s.right - cw - 10, y: Math.max(s.y, mid - ch - 18), w: cw, h: ch },
      { x: s.right - cw - 10, y: Math.min(s.bottom - ch, mid + 18), w: cw, h: ch },
    ];
  }
  const ch = 92;
  const mid = Math.round(w / 2);
  return [
    { x: Math.max(s.x, mid - cw - 24), y: s.y + 10, w: cw, h: ch },
    { x: Math.min(s.right - cw, mid + 24), y: s.y + 10, w: cw, h: ch },
  ];
}

/**
 * When the split look may show its chips: { show, afterHook }. Not beside a field report's own stamp (the same date twice,
 * 16 Dec 2026), and not on rows of words that stay (`rows`: the checklist's or the stack's lines); `afterHook` when they
 * would sit on the headline, so they wait until it has left.
 */
export function splitChips(L, w, h, { recipe = "", rows = /** @type {string[]} */ ([]) } = {}) {
  const chips = chipBoxes(L, w, h), on = (box) => chips.some((c) => overlaps(c, box));
  return { show: recipe !== "report" && !(rows.length && on(checklistBox(L, rows))), afterHook: on(L.hook) };
}

/* ---------- the genre recipes of 29 Nov 2026 (report, packing, quiz) ---------- */

/**
 * Field report: the capture stamp ("撮影 11/29 朝" over its English), the reel's kicker: it shows on every shot. The
 * headline and the lines are never on screen together, so it needs a place free of each while it shows: one place
 * free of both when the canvas has one (tall canvases), else the kicker's place with the headline (it never covers
 * the headline or its English) and a corner free of every line box after it.
 * Returns { hook, lines }: the box while the headline shows, and after.
 */
export function stampBoxes(L) {
  const s = L.safe;
  const K = kickerBox(L);
  const w = Math.min(K.w, 560);
  const lines = [lineBox(L), lineBox(L, "left"), lineBox(L, "right")];
  const candidates = [
    { x: L.hookAlign === "right" ? K.x + K.w - w : K.x, y: K.y },
    { x: s.x + 10, y: s.y + 6 },
    { x: s.right - w - 10, y: s.y + 6 },
    { x: s.x + 10, y: L.line.y + L.line.h + 10 },
    { x: s.x + 10, y: L.line.y - K.h - 10 },
    { x: s.x + 10, y: s.bottom - K.h - 4 },
  ].map((c) => ({ ...c, w, h: K.h, font: K.font, enFont: K.enFont }));
  const clear = (b, of) => inside(b, s) && !of.some((o) => overlaps(b, o));
  const both = candidates.find((b) => clear(b, [L.hook, L.hookEn, ...lines]));
  if (both) return { hook: both, lines: both };
  const hook = candidates.find((b) => clear(b, [L.hook, L.hookEn])) || candidates[0];
  return { hook, lines: candidates.find((b) => clear(b, lines)) || hook };
}

/**
 * Packing list: every line stays on screen as a checklist row (tick, the line, its English). Where the lines live, as
 * high as the rows need, in about half the safe zone. A line goes on one row when it fits (a list reads across), else
 * keeps its own row breaks; the type shrinks to fit, to 34 px with the English, then to 30 px without it.
 * texts: the lines' Japanese, with their row breaks. Returns the box, font sizes, `flat` (per line: one row) and `en`.
 */
export function checklistBox(L, texts) {
  const s = L.safe;
  const tall = tallSafe(s);
  const w = L.line.w;
  const room = Math.round((s.bottom - s.y) * (tall ? 0.52 : 0.66));
  const measure = (f, en) => {
    const tick = Math.round(f * 1.05);
    const across = w - tick - Math.round(f * 0.5) - 10;
    const fits = (row) => [...row].length * f * 1.04 <= across;
    const rows = texts.map((t) => {
      const parts = String(t).split("\n");
      if (fits(parts.join(""))) return { n: 1, flat: true, ok: true };
      return { n: parts.length, flat: false, ok: parts.every(fits) };
    });
    const h = rows.reduce((a, r) => a + r.n * f * 1.32 + (en ? Math.round(f * 0.62) * 1.3 : 0) + f * 0.42, 0);
    return { ok: rows.every((r) => r.ok) && h <= room, h: Math.ceil(h), flat: rows.map((r) => r.flat), tick };
  };
  let pick = null;
  for (const [en, least] of [[true, 34], [false, 30]]) {
    for (let f = L.line.font; f >= least && !pick; f -= 2) {
      const m = measure(f, en);
      if (m.ok) pick = { ...m, font: f, en };
    }
    if (pick) break;
  }
  pick = pick || { ...measure(30, false), font: 30, en: false };
  const linesHigh = L.line.y < s.y + (s.bottom - s.y) / 3;
  const y = linesHigh ? s.y + 20 : Math.max(s.y, s.bottom - pick.h - 8);
  return { x: L.line.x, y, w, h: Math.min(pick.h, s.bottom - y), font: pick.font, enFont: Math.round(pick.font * 0.62), tick: pick.tick, flat: pick.flat, en: pick.en };
}

/** Which one?: the A and B badges, one per half, on the other side of the divider from the season chips. */
export function abBoxes(L, w, h) {
  const s = L.safe;
  if (h > w) {
    const size = 104;
    const mid = Math.round(h / 2);
    return [
      { x: s.x + 10, y: Math.max(s.y, mid - size - 18), w: size, h: size },
      { x: s.x + 10, y: Math.min(s.bottom - size, mid + 18), w: size, h: size },
    ];
  }
  const size = 92;
  return [
    { x: s.x + 10, y: s.y + 10, w: size, h: size },
    { x: s.right - size - 10, y: s.y + 10, w: size, h: size },
  ];
}

/** Which one?: the reveal medallion ("A ＆ B", both ticked) on the divider, in the middle of the frame. */
export function revealBox(L, w, h) {
  const bw = h > w ? 420 : 380;
  const bh = h > w ? 190 : 170;
  return { x: Math.round((w - bw) / 2), y: Math.round((h - bh) / 2), w: bw, h: bh };
}

/**
 * Route in: the band the route line draws in: the part of the safe zone the lines leave free (above them when they sit
 * low, below them when they sit high). The altitude counter is the headline: gone before the line climbs that high.
 */
export function routeBand(L) {
  const s = L.safe;
  const h = s.bottom - s.y;
  const lines = [lineBox(L), lineBox(L, "left"), lineBox(L, "right")];
  const top = Math.min(...lines.map((b) => b.y));
  const bottom = Math.max(...lines.map((b) => b.y + b.h));
  const pad = Math.round(h * 0.04);
  const linesHigh = L.line.y < s.y + h / 3;
  return linesHigh
    ? { x: s.x + 40, right: s.right - 40, top: bottom + pad, bottom: s.bottom - pad }
    : { x: s.x + 40, right: s.right - 40, top: s.y + pad, bottom: top - pad };
}
