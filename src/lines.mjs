/**
 * FILE: src/lines.mjs
 * PURPOSE: Where a line of on-screen words may end: between phrases, in Japanese and in languages with spaces.
 * USAGE: inLines(text, max, em) in src/Explainer.tsx, phrasesOf(text) in src/howto.tsx
 * NOTES: No browser and no measuring, so it is the same in the preview, in a single picture and in the film.
 */
/** Japanese has no spaces: a line may end after a particle or a comma, never inside a word. */
const LAST = /^(?:[、。！？」』）…]|を|に|で|が|は|と|も|の|へ|て|から|まで|より)$/u, NOT_FIRST = /^(?:[、。！？」』）…・ー]|を|に|で|が|は|と|も|の|へ|て|た|だけ?|か|ね|よ|した|ます?|です|ない|から|まで|し)$/u;
/** Small Thai words that hang on the one before: "this", "that", the polite endings, the repeat mark. */
const HANGS = /^(?:นี้|นั้น|ค่ะ|คะ|ครับ|นะ|ไหม|มั้ย|ๆ|ฯ|[\s,.!?…]+)$/u;
/** The pieces a line may be broken between: words with their space, and in Japanese a word with what hangs on it.
 * @param {string} s @returns {string[]} */
export const phrasesOf = (s) => {
  if (/[\u0e00-\u0eff\u1000-\u109f\u1780-\u17ff]/.test(s)) return [...new Intl.Segmenter("th", { granularity: "word" }).segment(s)].reduce((/** @type {string[]} */ out, { segment: w }) => { if (out.length && HANGS.test(w)) out[out.length - 1] += w; else out.push(w); return out; }, []);  // Thai, Lao, Burmese and Khmer have no spaces either
  if (!/[\u3040-\u30ff\u4e00-\u9fff]/.test(s)) return s.match(/\s*\S+/g) || [s];
  const out = [""];
  let last = "";
  for (const { segment: w } of new Intl.Segmenter("ja", { granularity: "word" }).segment(s)) { if (last && (LAST.test(last) || /^[「『（]$/u.test(w)) && !NOT_FIRST.test(w) && !/^[「『（]$/u.test(last)) out.push(""); out[out.length - 1] += w; last = w; }
  return out;
};

/* The same text with its line ends written in, so that a box is as wide as its words. A browser keeps a box at the full width
   once a line wraps, and measuring it broke words 「ゆで／てください」 whenever the letters came late (30 Dec 2026).
   Lines end between phrases and are about even; a line that fits stays as it was written.
   `max` and `em`: how wide a line may be, and how wide a text is, in letters. */
export const inLines = (/** @type {string} */ text, /** @type {number} */ max, /** @type {(s: string) => number} */ em) => String(text || "").split("\n").map((line) => {
  const bare = line.replace(/\*/g, ""), all = em(bare);
  if (all <= max) return line;
  const ends = /** @type {Set<number>} */ (new Set()); let left = Math.ceil(all / max), rest = all, now = 0, at = 0;
  for (const bit of phrasesOf(bare)) {
    const w = em(bit);
    if (now && (now + w > max || (left > 1 && now + w / 2 > rest / left))) { ends.add(at); rest -= now; left--; now = 0; }
    now += w; at += bit.length;
  }
  let i = 0;  // the marks (*) are not counted
  return [...line].map((c) => { const br = c !== "*" && ends.has(i) ? "\n" : ""; if (c !== "*") i += c.length; return br + (br && c === " " ? "" : c); }).join("");
}).join("\n");
