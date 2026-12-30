/**
 * FILE: scripts/drawing-shapes.mjs
 * PURPOSE: The outline of every thing src/drawn.tsx can draw, and where its face is, so that py/studio/drawn.py can say before
 *          a render that a word stands on a face or on a thermometer. Written into shared/drawings.json ("shapes").
 * OVERVIEW: shapesOf(kit) draws each thing once on a canvas that only notes where the pen goes, and keeps the outer edge of
 *           it (a convex outline, in the drawing's own pixels at size 1, y down from the point the thing stands on).
 * USAGE: node scripts/drawing-shapes.mjs   (after a thing is added or redrawn; test/drawn.test.mjs says when it is needed)
 * NOTES: Shadows, glows, steam and sparks are left out: a word may stand on them.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const BLUSH = "rgba(240,110,100,.35)";  // the cheeks: only a face has them
const OWN = { bird: { face: [34, -98, 26] }, moth: { face: [0, -38, 26], asked: true } };  // faces drawn their own way, without cheeks
const alpha = (c) => { const m = /^rgba\(.*,\s*([\d.]+)\)$/.exec(String(c)); return m ? Number(m[1]) : 1; };

/** A canvas that draws nothing and remembers where the pen went. */
const pen = () => {
  let m = [1, 0, 0, 1, 0, 0], path = [], cut = false;
  const kept = [], ink = [], cheeks = [];
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const mul = (a, b, c, d, e, f) => { const [A, B, C, D, E, F] = m; m = [A * a + C * b, B * a + D * b, A * c + C * d, B * c + D * d, A * e + C * f + E, B * e + D * f + F]; };
  const go = (x, y) => path.push(at(x, y));
  const round = (x, y, rx, ry, turn = 0, a0 = 0, a1 = 7) => { for (let i = 0; i <= 24; i++) { const a = a0 + ((a1 - a0) * i) / 24, u = Math.cos(a) * rx, v = Math.sin(a) * ry; go(x + u * Math.cos(turn) - v * Math.sin(turn), y + u * Math.sin(turn) + v * Math.cos(turn)); } };
  const span = () => Math.max(...[0, 1].map((k) => Math.max(...path.map((p) => p[k])) - Math.min(...path.map((p) => p[k]))));
  const use = (colour, pad) => { if (!path.length || cut || alpha(colour) < 0.6 || span() < 12) return; for (const [x, y] of path) for (const [a, b] of pad ? [[-pad, 0], [pad, 0], [0, -pad], [0, pad]] : [[0, 0]]) ink.push([x + a, y + b]); };
  const c = {
    fillStyle: "#000", strokeStyle: "#000", lineWidth: 1, globalAlpha: 1,
    save: () => kept.push([m, cut]), restore: () => { [m, cut] = kept.pop(); }, translate: (x, y) => mul(1, 0, 0, 1, x, y), scale: (x, y) => mul(x, 0, 0, y, 0, 0),
    rotate: (a) => mul(Math.cos(a), Math.sin(a), -Math.sin(a), Math.cos(a), 0, 0), clip: () => { cut = true; },
    beginPath: () => { path = []; }, closePath: () => {}, moveTo: go, lineTo: go,
    quadraticCurveTo: (x1, y1, x, y) => { go((x1 + x) / 2, (y1 + y) / 2); go(x, y); },
    bezierCurveTo: (x1, y1, x2, y2, x, y) => { go((x1 + x2) / 2, (y1 + y2) / 2); go((x1 + 3 * x2 + 2 * x) / 6, (y1 + 3 * y2 + 2 * y) / 6); go(x, y); },
    arc: (x, y, r, a0, a1) => round(x, y, r, r, 0, a0, a1), ellipse: (x, y, rx, ry, turn, a0, a1) => { if (c.fillStyle === BLUSH) cheeks.push([at(x, y), at(0, 0), Math.hypot(m[0], m[1])]); round(x, y, rx, ry, turn, a0, a1); },
    roundRect: (x, y, w, h) => { go(x, y); go(x + w, y); go(x + w, y + h); go(x, y + h); },
    fill: () => use(c.fillStyle, 0), stroke: () => use(c.strokeStyle, c.lineWidth / 2), fillRect: () => {}, clearRect: () => {},
    createRadialGradient: () => ({ addColorStop() {} }), createLinearGradient: () => ({ addColorStop() {}, toString: () => "gradient" }),
  };
  return { c, ink, cheeks };
};

/** The outer edge of a cloud of points. */
const hull = (points) => {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]), turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (rows) => rows.reduce((out, q) => { while (out.length > 1 && turn(out.at(-2), out.at(-1), q) <= 0) out.pop(); out.push(q); return out; }, []);
  return [...half(p).slice(0, -1), ...half(p.reverse()).slice(0, -1)];
};
/** Few points are enough: one that lies within 6 px of the line between its neighbours goes. */
const plain = (shape) => {
  const out = shape.map((p) => p.map((v) => Math.round(v) + 0));
  for (let i = 0; i < out.length && out.length > 4;) {
    const a = out.at(i - 1), b = out[(i + 1) % out.length], p = out[i], len = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    if (Math.abs((b[0] - a[0]) * (a[1] - p[1]) - (a[0] - p[0]) * (b[1] - a[1])) / len < 6) out.splice(i, 1); else i++;
  }
  return out;
};

export const shapesOf = (kit) => Object.fromEntries(Object.entries(kit.THINGS).filter(([is]) => !kit.WHOLE.includes(is) && is !== "bubble" && is !== "label").map(([is, draw]) => {
  const see = (more) => { const s = pen(); draw(s.c, 1, { is, x: 0, y: 0, ...more }); return s; };
  const plainly = see({}), smiling = see({ face: true, mood: "happy" });
  const [cheek] = smiling.cheeks, always = plainly.cheeks.length > 0;
  return [is, { edge: plain(hull(plainly.ink)), ...(cheek ? { face: [Math.round(cheek[1][0]), Math.round(cheek[1][1] + 6 * cheek[2]), Math.round(36 * cheek[2])], ...(always ? {} : { asked: true }) } : {}), ...OWN[is] }];
}));

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { drawingScript } = await import("../server/routes/explainers.mjs");
  const file = new URL("../shared/drawings.json", import.meta.url), names = JSON.parse(readFileSync(file, "utf8")), kit = new Function(`${await drawingScript()}; return LazycowDrawn;`)();
  delete names.shapes;
  const rows = Object.entries(shapesOf(kit)).map(([k, v]) => `  ${JSON.stringify(k)}: ${JSON.stringify(v)}`).join(",\n");
  writeFileSync(file, `${JSON.stringify(names, null, 1).replace(/\n\}$/, "")},\n "shapes": {\n${rows}\n }\n}\n`);
  console.log(`${Object.keys(shapesOf(kit)).length} shapes written to shared/drawings.json`);
}
