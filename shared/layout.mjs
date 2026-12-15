/**
 * FILE: shared/layout.mjs
 * PURPOSE: Safe-zone math shared by Remotion and the unit tests.
 * OVERVIEW: 9:16 numbers are Meta's ads guide. Other aspects are in spec.json.
 * DEPENDENCIES: shared/spec.json
 * USAGE: import { formatOf, safeOf } from "./layout.mjs"
 * NOTES: shared/story-layout.mjs places the words inside the box.
 */
import spec from "./spec.json" with { type: "json" };

export function formatOf(w, h) {
  if (w === 1080 && h === 1920) return "9x16";
  if (w === 1080 && h === 1350) return "4x5";
  if (w === 1920 && h === 1080) return "16x9";
  throw new Error(`unknown canvas ${w}x${h}`);
}

export function safeOf(w, h) {
  return spec.formats[formatOf(w, h)].safe;
}
