/**
 * FILE: src/upright.tsx
 * PURPOSE: One place of a line set top to bottom: a character as it is, a short number (21日) standing upright.
 * OVERVIEW: The number is laid in the middle of one full character's room by hand. The browser's own way
 *           (text-combine-upright) drew it to the right of the line, 7 to 20 px at 60 px, another distance in each font.
 * USAGE: uprightUnits(line, vertical).map((u) => <Unit u={u} />). u.up is the splitter's word (shared/story-layout.mjs): a "4" alone does
 *        not tell whether it belongs to 1,444.
 */
import React from "react";

export type Place = { t: string; up: boolean };

export const Unit: React.FC<{ u: Place }> = ({ u }) =>
  u.up ? (
    <span style={{ display: "inline-block", position: "relative" }}>
      {"\u3000"}
      <span style={{ position: "absolute", inset: 0, writingMode: "horizontal-tb", display: "flex", alignItems: "center", justifyContent: "center", lineHeight: 1, letterSpacing: "-0.03em", paddingBottom: "0.08em" }}>{u.t}</span>
    </span>
  ) : <>{u.t}</>;
