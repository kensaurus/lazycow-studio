/**
 * FILE: server/lessons.mjs
 * PURPOSE: The newest change the loop applied, from <data>/lessons.jsonl (studio.learn.note_lesson; server/review.mjs
 *          writes the test-hour lines), for Home's one sentence.
 * USAGE: import { newestLesson } from "./lessons.mjs"; newestLesson(readFileSync(file, "utf8"))
 * NOTES: 30 Nov 2026: an outside review found "N lessons applied this week" counted reels made at random as lessons, on
 *        findings from 1-4 posts. Home now names one change and why (server/ui/js/24-pace.js paceLessonHtml) instead.
 */
const KINDS = ["reel", "test-hour", "retired"];

/** The newest well-formed line of a lessons.jsonl text ({at, kind, ...}), or null. A reel line counts only when the
    reel followed a choice (learned or from Results): an explore turn tries something on purpose and changes nothing. */
export function newestLesson(text) {
  const lines = String(text || "").split(/\r?\n/);
  for (let i = lines.length - 1; i >= 0; i--) {
    if (!lines[i].trim()) continue;
    let r;
    try { r = JSON.parse(lines[i]); } catch { continue; }
    if (!r || typeof r !== "object" || !KINDS.includes(r.kind) || !r.at || Number.isNaN(Date.parse(r.at))) continue;
    if (r.kind === "reel" && !["learned", "results"].includes(r.mode)) continue;
    const pick = (...keys) => Object.fromEntries(keys.filter((k) => r[k] != null).map((k) => [k, r[k]]));
    return { at: r.at, kind: r.kind, ...pick("slug", "mode", "why", "whyJa", "picks", "network", "when", "usual", "ja") };
  }
  return null;
}
