/**
 * FILE: src/drawn.tsx
 * PURPOSE: A moving drawing that shows an idea words cannot: a hare hopping past its own tracks, a moth circling a lamp,
 *          heat leaving a hand. The script names what stands where and what it does; nothing here is a finished film.
 * OVERVIEW: Drawing({scene}) paints a sky, a ground, weather and up to 24 things on one canvas, in the order they are
 *           listed; the words on them (bubble, label) are page text above it. x and y are per cent of the frame, y down.
 *           A thing stands on its foot (tent, person, tree) or hangs on its middle (sun, cloud, brain). `at` and `until`
 *           are seconds of the scene, `to` moves it, `do` is what it does meanwhile.
 * DEPENDENCIES: remotion; shared/drawings.json names every sky, ground, weather, thing and motion (py/studio/drawn.py checks a
 *               script against it, test/drawn.test.mjs that both know the same names).
 * NOTES: Every frame is drawn from its time alone, so a render and a preview are the same picture.
 */
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";

type To = { x?: number; y?: number; size?: number; turn?: number; from?: number; by?: number };
export type Thing = {
  is: string; x: number; y: number; size?: number; tint?: string; flip?: boolean; turn?: number; at?: number; until?: number; to?: To;
  do?: string; mood?: string; pose?: string; lit?: boolean; bare?: boolean; text?: string; of?: string; n?: number; bend?: number; stop?: number;
  over?: number; around?: { x: number; y: number }; wide?: number; tall?: number; every?: number; value?: number; face?: boolean; back?: boolean; fade?: number;
};
export type DrawnScene = { sky?: string; ground?: string; horizon?: number; weather?: string; look?: { x: number; y: number; zoom: number; from?: number; by?: number }; things: Thing[] };
type C = CanvasRenderingContext2D;
type Draw = (c: C, t: number, o: Thing) => void;

const W = 1080, H = 1920, PI = Math.PI;
const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const ease = (t: number) => { const u = cl(t); return u * u * (3 - 2 * u); };
const pop = (t: number) => { const u = cl(t), s = 1.9; return 1 + (s + 1) * (u - 1) ** 3 + s * (u - 1) ** 2; };
const R = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const fill = (c: C, col: string | CanvasGradient, f: () => void) => { c.fillStyle = col; c.beginPath(); f(); c.fill(); };
const line = (c: C, col: string, w: number, f: () => void) => { c.strokeStyle = col; c.lineWidth = w; c.lineCap = c.lineJoin = "round"; c.beginPath(); f(); c.stroke(); };
const circ = (c: C, x: number, y: number, r: number, col: string) => fill(c, col, () => c.arc(x, y, Math.max(0, r), 0, 7));
const oval = (c: C, x: number, y: number, rx: number, ry: number, col: string, turn = 0) => fill(c, col, () => c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), turn, 0, 7));
const box = (c: C, x: number, y: number, w: number, h: number, r: number, col: string) => fill(c, col, () => c.roundRect(x, y, w, h, r));
const poly = (c: C, col: string, ...p: number[][]) => fill(c, col, () => { p.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); });
const glow = (c: C, x: number, y: number, r: number, rgb: string, a: number) => {
  const g = c.createRadialGradient(x, y, r * 0.04, x, y, r); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(1, `rgba(${rgb},0)`);
  c.fillStyle = g; c.fillRect(x - r, y - r, 2 * r, 2 * r);
};
const down = (c: C, ...s: [number, string][]) => { const g = c.createLinearGradient(0, 0, 0, H); s.forEach(([o, k]) => g.addColorStop(o, k)); return g; };

/* ---------- faces ---------- */
/** Eyes and a mouth. mood: happy, sad, surprised, asleep, cold, thinking, talking, flat. */
const face = (c: C, x: number, y: number, s: number, mood = "happy", t = 0, ink = "#2a2024") => {
  c.save(); c.translate(x, y); c.scale(s, s);
  const blink = mood !== "surprised" && t > 0.8 && (t * 0.37 + R(x)) % 1 > 0.965;
  if (mood === "asleep" || blink) [-16, 16].forEach((d) => line(c, ink, 5, () => c.arc(d, -3, 8, 0.15 * PI, 0.85 * PI)));
  else [-16, 16].forEach((d) => { circ(c, d, 0, mood === "surprised" ? 8 : 6, ink); circ(c, d + 2, -2, 2, "#fff"); });
  if (mood === "surprised") oval(c, 0, 24, 8, 11, "#a8323a");
  else if (mood === "talking") oval(c, 0, 20, 10, 3 + 9 * Math.abs(Math.sin(t * 9)), "#a8323a");
  else if (mood === "sad") line(c, ink, 5, () => c.arc(0, 32, 12, 1.2 * PI, 1.8 * PI));
  else if (mood === "cold") line(c, ink, 5, () => { for (let i = 0; i <= 6; i++) { const px = -14 + i * 4.7; i ? c.lineTo(px, 20 + (i % 2 ? -4 : 4)) : c.moveTo(px, 24); } });
  else if (mood === "thinking" || mood === "flat") line(c, ink, 5, () => { c.moveTo(-9, 21); c.lineTo(9, mood === "flat" ? 21 : 17); });
  else if (mood === "asleep") oval(c, 0, 20, 6, 4 + 2 * Math.sin(t * 2), "#a8323a");
  else line(c, ink, 5, () => c.arc(0, 12, 12, 0.15 * PI, 0.85 * PI));
  if (mood !== "cold" && mood !== "sad") [-30, 30].forEach((d) => oval(c, d, 14, 8, 5, "rgba(240,110,100,.35)"));
  c.restore();
};

/* ---------- things that stand on their foot ---------- */
const shade = "rgba(10,14,30,.22)";
const foot = (c: C, w: number) => oval(c, 0, 4, w, w * 0.09, shade);

const person: Draw = (c, t, o) => {
  const coat = o.tint || "#d8573c", mood = o.mood || "happy", skin = "#ffd9b8", sit = o.pose === "sit", shiver = mood === "cold" ? 3 * Math.sin(t * 60) : 0;
  c.save(); c.translate(shiver, 0); foot(c, 78);
  const walk = o.do === "walk" ? Math.sin(t * 9) * 20 : 0;
  if (sit) { box(c, -52, -16, 104, 18, 8, "#7a4a2b"); line(c, "#34405e", 30, () => { c.moveTo(-18, -36); c.lineTo(44, -34); c.lineTo(48, 0); }); }
  else [-20, 20].forEach((d, i) => line(c, "#34405e", 30, () => { c.moveTo(d * 0.8, -80); c.lineTo(d + (i ? -walk : walk), -8); }));
  const base = sit ? -26 : -72;
  box(c, -52, base - 118, 104, 126, 40, coat);
  box(c, -52, base - 118, 34, 126, 30, "rgba(255,255,255,.12)");
  const arm = (d: number, hx: number, hy: number) => { line(c, coat, 26, () => { c.moveTo(d * 44, base - 92); c.quadraticCurveTo(d * 78, base - 52, hx, hy); }); circ(c, hx, hy, 15, skin); };
  if (o.pose === "point") { arm(-1, -58, base - 18); line(c, coat, 26, () => { c.moveTo(42, base - 92); c.lineTo(112, base - 128); }); circ(c, 118, base - 131, 15, skin); }
  else if (o.pose === "reach") { [-1, 1].forEach((d) => { line(c, coat, 26, () => { c.moveTo(d * 40, base - 90); c.lineTo(78 + d * 10, base - 62 + d * 6); }); circ(c, 88 + d * 10, base - 60 + d * 6, 15, skin); }); }
  else if (o.pose === "up") [-1, 1].forEach((d) => { line(c, coat, 26, () => { c.moveTo(d * 42, base - 92); c.lineTo(d * 84, base - 178 + 8 * Math.sin(t * 8)); }); circ(c, d * 86, base - 186 + 8 * Math.sin(t * 8), 15, skin); });
  else if (mood === "cold") [-1, 1].forEach((d) => arm(d, -d * 22, base - 58));
  else [-1, 1].forEach((d) => arm(d, d * 58, base - 16));
  const hy = base - 172 + (mood === "asleep" ? 10 + 3 * Math.sin(t * 2) : 0);
  circ(c, 0, hy, 62, skin);
  fill(c, "#5a3226", () => { c.arc(0, hy - 8, 65, PI * 0.98, PI * 0.02); c.quadraticCurveTo(22, hy - 26, -20, hy - 30); c.quadraticCurveTo(-52, hy - 24, -65, hy - 6); });
  if (o.bare !== true && mood === "cold") { box(c, -56, hy + 44, 112, 32, 16, "#f3c23c"); }
  face(c, 4, hy + 8, 1.05, mood, t);
  c.restore();
};
const sleeper: Draw = (c, t, o) => {
  const col = o.tint || "#3f7fbf", b = 4 * Math.sin(t * 2);
  foot(c, 210); fill(c, col, () => { c.moveTo(-90, 0); c.quadraticCurveTo(-110, -86 - b, -20, -92 - b); c.lineTo(170, -64 - b); c.quadraticCurveTo(214, -30, 190, 0); });
  for (let i = 0; i < 4; i++) line(c, "rgba(255,255,255,.28)", 6, () => { c.moveTo(-30 + i * 52, -6); c.lineTo(-24 + i * 52, -84 + i * 5 - b); });
  oval(c, -128, -28, 74, 30, "#f4efe4"); circ(c, -122, -62, 54, "#ffd9b8");
  fill(c, "#5a3226", () => { c.arc(-122, -68, 57, PI * 0.98, PI * 0.02); c.quadraticCurveTo(-110, -90, -178, -66); });
  face(c, -118, -54, 0.92, o.mood || "asleep", t);
};
const tent: Draw = (c, _t, o) => {
  const col = o.tint || "#e8a13a", lit = o.lit !== false;
  if (lit) glow(c, 0, -70, 400, "255,205,110", 0.42);
  oval(c, 0, 4, 218, 17, shade); poly(c, col, [-200, 0], [0, -248], [200, 0]); poly(c, "rgba(0,0,0,.18)", [0, -248], [200, 0], [70, 0]);
  poly(c, lit ? "#fff0bd" : "#3a2a3c", [-62, 0], [0, -178], [62, 0]); poly(c, "rgba(255,255,255,.35)", [-62, 0], [0, -178], [-20, 0]);
  line(c, "rgba(255,255,255,.5)", 4, () => { c.moveTo(-200, 0); c.lineTo(-250, 8); c.moveTo(200, 0); c.lineTo(250, 8); });
};
const flames = (c: C, t: number, s: number, seed = 0, cold = false) => {
  c.save(); c.scale(s, s);
  (cold ? [["#2f6fd8", 1], ["#6fb2ff", 0.7], ["#d5ecff", 0.36]] : [["#d8432b", 1], ["#f08a2c", 0.72], ["#ffd75e", 0.42]]).forEach(([col, k], i) => {
    const q = k as number, w = 80 * q, h = (190 + 22 * Math.sin(t * 11 + i * 2 + seed)) * q, sw = 16 * Math.sin(t * 7 + i + seed);
    fill(c, col as string, () => { c.moveTo(-w, 0); c.bezierCurveTo(-w * 1.15, -h * 0.45, -w * 0.2, -h * 0.5, sw, -h); c.bezierCurveTo(w * 0.3, -h * 0.55, w * 1.15, -h * 0.4, w, 0); c.quadraticCurveTo(0, 40 * q, -w, 0); });
  });
  c.restore();
};
const campfire: Draw = (c, t, o) => {
  glow(c, 0, -90, 460, "255,150,60", 0.4 + 0.06 * Math.sin(t * 9));
  oval(c, 0, 6, 150, 20, shade); [[-1, 1], [1, 1]].forEach(([d]) => { c.save(); c.rotate(d * 0.24); box(c, -128, -28, 256, 40, 18, "#6b3f25"); circ(c, d * 118, -8, 19, "#d8a56b"); c.restore(); });
  c.save(); c.translate(0, -26); flames(c, t, o.value ?? 1.15); c.restore();
  for (let i = 0; i < 9; i++) { const q = (t * 0.6 + R(i)) % 1; circ(c, (R(i + 4) - 0.5) * 150 + 20 * Math.sin(t * 3 + i), -60 - q * 340, 5 * (1 - q), "#ffcf6a"); }
};
const candle: Draw = (c, t, o) => {
  glow(c, 0, -190, 300, o.bare ? "130,180,255" : "255,190,90", 0.4); foot(c, 60); box(c, -34, -150, 68, 152, 12, "#f6efe0"); box(c, -34, -150, 22, 152, 12, "rgba(0,0,0,.07)");
  line(c, "#3a2a20", 5, () => { c.moveTo(0, -150); c.lineTo(0, -170); });
  c.save(); c.translate(0, -166); if (o.bare) { circ(c, 0, -28, 46 + 2 * Math.sin(t * 3), "#4f8df0"); circ(c, 0, -26, 30, "#9cc8ff"); } else flames(c, t, 0.62); c.restore();
};
const log: Draw = (c, t, o) => {
  foot(c, 170); box(c, -170, -104, 320, 104, 50, "#6b4128"); for (let i = 0; i < 5; i++) line(c, "rgba(0,0,0,.2)", 5, () => { c.moveTo(-140 + i * 56, -88 + (i % 2) * 40); c.lineTo(-104 + i * 56, -88 + (i % 2) * 40); });
  oval(c, 146, -52, 34, 52, "#e2b277"); [0.7, 0.4].forEach((k) => line(c, "rgba(150,92,48,.6)", 4, () => c.ellipse(146, -52, 34 * k, 52 * k, 0, 0, 7)));
  if (o.lit) { c.save(); c.translate(-30, -92); flames(c, t, 0.8); c.restore(); }
};
const hare: Draw = (c, t, o) => {
  const col = o.tint || "#f7f3ee", air = o.do === "hop"; foot(c, 90);
  c.save(); if (air) c.rotate(-0.1); oval(c, -6, -66, 88, 58, col); circ(c, -92, -78, 24, "#fff"); oval(c, -44, -26, 48, 22, col, air ? 0.5 : 0); oval(c, 56, -16, 20, 14, col, air ? -0.6 : 0);
  [[56, -0.18], [84, 0.1]].forEach(([x, a]) => { oval(c, x, -190, 17, 58, col, a); oval(c, x, -186, 8, 42, "#f3b9b4", a); }); circ(c, 74, -112, 46, col);
  face(c, 86, -112, 0.72, o.mood || "happy", t); c.restore();
};
const canid = (body: string, belly: string, mask: string, slim: boolean): Draw => (c, t, o) => {
  const step = o.do === "walk" || o.to ? Math.sin(t * 10) * 14 : 0, h = slim ? 0 : 8; foot(c, 120);
  [-62, -34, 40, 66].forEach((x, i) => line(c, mask, slim ? 15 : 20, () => { c.moveTo(x, -58); c.lineTo(x + (i % 2 ? step : -step), -4); }));
  fill(c, body, () => { c.moveTo(-86, -92); c.quadraticCurveTo(-190, -150 + 12 * Math.sin(t * 4), -206, -76); c.quadraticCurveTo(-168, -52, -80, -66); }); circ(c, -196, -86, 20, slim ? "#fff" : mask);
  oval(c, -6, -88, 98, 42 + h, body); oval(c, 10, -66, 70, 20 + h, belly);
  [[70, 1], [118, 1]].forEach(([x]) => poly(c, body, [x - 20, -164], [x + 2, slim ? -222 : -196], [x + 22, -160])); circ(c, 94, -132, 48, body);
  if (slim) poly(c, "#fff", [94, -112], [152, -112], [112, -90]); else [76, 116].forEach((x) => oval(c, x, -132, 19, 16, mask, 0.3));
  face(c, 100, -132, 0.7, o.mood || "happy", t, slim ? "#2a2024" : "#17110f"); circ(c, slim ? 152 : 140, -112, 8, "#221b1a");
};
const bird: Draw = (c, t, o) => {
  const col = o.tint || "#8a6a4f", puff = o.value ?? 1; foot(c, 50); line(c, "#c98a3a", 6, () => { c.moveTo(-12, -22); c.lineTo(-12, 0); c.moveTo(14, -22); c.lineTo(14, 0); });
  poly(c, col, [-50, -70], [-128, -92], [-60, -40]); circ(c, 0, -76, 62 * puff, col); oval(c, 10, -56, 44 * puff, 40 * puff, "#f3e6d2"); oval(c, -26, -72, 32, 22, "rgba(0,0,0,.16)", 0.3);
  poly(c, "#f0a63a", [56 * puff, -96], [86 * puff, o.mood === "talking" ? -102 - 6 * Math.abs(Math.sin(t * 9)) : -88], [56 * puff, -80]); circ(c, 30 * puff, -100, 7, "#221b1a"); circ(c, 32 * puff, -102, 2, "#fff");
};
const pine = (col: string): Draw => (c, _t, o) => { foot(c, 80); box(c, -15, -80, 30, 80, 6, "#5b3a26"); [0, 1, 2].forEach((i) => poly(c, o.tint || col, [-118 + i * 24, -60 - i * 92], [0, -230 - i * 92], [118 - i * 24, -60 - i * 92])); poly(c, "rgba(0,0,0,.12)", [0, -414], [118, -60], [0, -60]); if (o.value) [0, 1, 2].forEach((i) => poly(c, "#fff", [-54 + i * 10, -146 - i * 92], [0, -230 - i * 92], [54 - i * 10, -146 - i * 92])); };
const larch: Draw = (c, t, o) => {
  const col = o.tint || "#e3a02c"; foot(c, 70); line(c, "#6a4a35", 20, () => { c.moveTo(0, 0); c.lineTo(0, -470); });
  for (let i = 0; i < 7; i++) {
    const y = -96 - i * 56, w = 122 - i * 15;
    if (!o.bare) [-1, 1].forEach((d) => (d < 0 ? [col, "rgba(255,255,255,.18)"] : [col]).forEach((k) => fill(c, k, () => { c.moveTo(0, y - 66); c.quadraticCurveTo(d * w * 0.7, y - 18, d * w, y + 40); c.quadraticCurveTo(d * w * 0.5, y + 14, 0, y + 26); })));
    else line(c, "#6a4a35", 8 - i * 0.7, () => { c.moveTo(-w, y + 26); c.quadraticCurveTo(-w * 0.4, y + 14, 0, y - 6); c.quadraticCurveTo(w * 0.4, y + 14, w, y + 26); });
  }
  if (o.value) for (let i = 0; i < 14; i++) { const q = (t * 0.3 + R(i)) % 1; oval(c, (R(i + 5) - 0.5) * 340 + 30 * Math.sin(t * 2 + i), -420 + q * 420, 10, 4, "#f0c04c", t * 2 + i); }
};
const birch: Draw = (c) => { foot(c, 50); box(c, -26, -460, 52, 462, 14, "#f6f3ec"); box(c, 8, -460, 18, 462, 10, "rgba(120,120,130,.16)"); for (let i = 0; i < 9; i++) box(c, i % 2 ? -26 : 2, -430 + i * 48, 24, 8, 4, "#3a3533"); };
const lamp: Draw = (c, t) => { foot(c, 60); box(c, -9, -430, 18, 430, 8, "#3d4256"); glow(c, 0, -470, 440, "255,225,140", 0.62 + 0.05 * Math.sin(t * 5)); box(c, -40, -520, 80, 96, 18, "#fff3c4"); poly(c, "#3d4256", [-56, -516], [0, -560], [56, -516]); };
const house: Draw = (c, _t, o) => { oval(c, 0, 4, 230, 17, shade); box(c, -200, -210, 400, 212, 8, o.tint || "#e9d8bd"); poly(c, "#8d4b3a", [-246, -200], [0, -360], [246, -200]); if (o.value) poly(c, "#fff", [-250, -196], [0, -372], [250, -196], [196, -214], [0, -322], [-196, -214]); box(c, -40, -120, 80, 122, 6, "#7a4a2b"); [-140, 84].forEach((x) => box(c, x, -160, 62, 62, 6, o.lit ? "#ffe59a" : "#9cc6e0")); };
/** A low heated table with its quilt, oranges on top. People sit behind it: list them before it. */
const kotatsu: Draw = (c, t, o) => {
  const col = o.tint || "#b8452f"; glow(c, 0, -30, 460, "255,176,96", 0.3); oval(c, 0, 4, 345, 20, shade);
  const quilt = () => { c.moveTo(-225, -160); c.bezierCurveTo(-250, -90, -320, -50, -335, 0); for (let i = 0; i < 6; i++) { const x = -335 + i * 111.7; c.quadraticCurveTo(x + 56, 26, x + 111.7, 0); } c.bezierCurveTo(320, -50, 250, -90, 225, -160); };
  fill(c, col, quilt); c.save(); c.beginPath(); quilt(); c.clip();
  for (let i = -4; i <= 4; i++) line(c, "rgba(255,244,224,.3)", 9, () => { c.moveTo(i * 50, -160); c.quadraticCurveTo(i * 60, -80, i * 82, 30); });
  for (const y of [-112, -62, -14]) line(c, "rgba(255,244,224,.3)", 9, () => { c.moveTo(-345, y + 14); c.quadraticCurveTo(0, y + 30, 345, y + 14); });
  c.restore(); box(c, -248, -186, 496, 34, 12, "#8a5a36"); box(c, -248, -186, 496, 12, 6, "#b57c4e");
  for (const [x, y] of [[-32, -204], [30, -204], [0, -238]]) { oval(c, x, y, 31, 26, "#f39a2b"); oval(c, x - 9, y - 9, 8, 6, "rgba(255,255,255,.45)"); oval(c, x, y - 22, 6, 4, "#3f7a3a"); }
  if (o.face) face(c, 0, -74, 1, o.mood, t);
};
const mug: Draw = (c, t, o) => { foot(c, 80); line(c, o.tint || "#f4f0e6", 18, () => c.arc(78, -74, 34, -PI / 2, PI / 2)); box(c, -74, -140, 150, 142, 26, o.tint || "#f4f0e6"); oval(c, 1, -138, 75, 18, "#5b3420"); if (o.face) face(c, 0, -70, 1, o.mood, t); for (let i = 0; i < 3; i++) line(c, "rgba(255,255,255,.55)", 10, () => { for (let k = 0; k <= 8; k++) c[k ? "lineTo" : "moveTo"](-36 + i * 36 + 12 * Math.sin(k * 0.9 + t * 4 + i), -170 - k * 13); }); };
const pot: Draw = (c, t, o) => { foot(c, 130); box(c, -130, -150, 260, 152, 34, o.tint || "#41485c"); box(c, -170, -126, 340, 24, 12, "#2c3242"); oval(c, 0, -148, 130, 26, "#8fd0ee"); for (let i = 0; i < 8; i++) { const q = (t * 1.3 + R(i)) % 1; circ(c, (R(i + 3) - 0.5) * 190, -148 - 8 * q, 13 * (1 - q), "rgba(255,255,255,.8)"); } };
const egg: Draw = (c, t, o) => { foot(c, 44); fill(c, o.tint || "#fbf3e2", () => { c.moveTo(0, -140); c.bezierCurveTo(52, -140, 66, 0, 0, 0); c.bezierCurveTo(-66, 0, -52, -140, 0, -140); }); face(c, 0, -62, 0.8, o.mood || "happy", t); };
const snowman: Draw = (c, t, o) => { foot(c, 90); circ(c, 0, -74, 80, "#fff"); circ(c, 0, -190, 58, "#fff"); box(c, -46, -144, 92, 22, 11, "#d8573c"); face(c, 4, -194, 0.9, o.mood, t); poly(c, "#f08a2c", [4, -186], [48, -178], [4, -172]); };
const stool: Draw = (c, _t, o) => { foot(c, 90); [-54, 54].forEach((x) => line(c, o.tint || "#9a6b42", 16, () => { c.moveTo(x * 0.8, -110); c.lineTo(x, 0); })); box(c, -84, -128, 168, 28, 12, o.tint || "#b9834f"); };
const bag: Draw = (c, t, o) => { const p = o.value ?? 0.3, w = 92 + 46 * p; foot(c, 90); fill(c, o.tint || "#e24f3b", () => { c.moveTo(-84, 0); c.quadraticCurveTo(-w, -120, -84, -240); c.lineTo(84, -240); c.quadraticCurveTo(w, -120, 84, 0); }); [-240, -14].forEach((y) => box(c, -88, y, 176, 18, 3, "rgba(255,255,255,.4)")); face(c, 0, -120, 1.1 + 0.3 * p, o.mood || (p > 0.7 ? "surprised" : "flat"), t, "#fff"); };
/** Ice that grows from its foot: value 0 to 1, the oldest ice (marked) goes up. */
const frost: Draw = (c, _t, o) => { const g = o.value ?? 1; for (let i = 0; i < 13; i++) { const x = -190 + i * 31, h = (170 + 60 * R(i)) * g; box(c, x, -h, 24, h, 5, "#dff3ff"); box(c, x + 3, -h, 6, h, 3, "#fff"); box(c, x, -h, 24, Math.min(h, 34), 4, o.tint || "#8cc4ee"); circ(c, x + 4, -h - 2, 9 + 8 * R(i + 20), "#5d3f2c"); circ(c, x + 19, -h + 1, 8 + 9 * R(i + 40), "#75523c"); } };
const icicles: Draw = (c, t, o) => { const g = o.value ?? 1; for (let i = 0; i < 9; i++) { const x = -190 + i * 47, h = (120 + 120 * R(i + 2)) * g; poly(c, "#cfeaff", [x - 19, 0], [x, h], [x + 19, 0]); poly(c, "#fff", [x - 10, 0], [x - 3, h * 0.7], [x, 0]); const q = (t * 0.8 + R(i)) % 1; if (g > 0.6) oval(c, x, h + q * 160, 5, 8, "#9ed6ff"); } };
const car: Draw = (c, _t, o) => { oval(c, 0, 4, 210, 16, shade); fill(c, o.tint || "#4f9ea6", () => { c.moveTo(-200, -40); c.lineTo(-196, -112); c.lineTo(-120, -124); c.lineTo(-70, -196); c.lineTo(96, -196); c.lineTo(146, -120); c.lineTo(202, -104); c.lineTo(204, -40); }); poly(c, "#d5edf5", [-96, -124], [-60, -178], [6, -178], [6, -124]); poly(c, "#d5edf5", [22, -124], [22, -178], [86, -178], [122, -124]); [-116, 120].forEach((x) => { circ(c, x, -36, 40, "#252a38"); circ(c, x, -36, 18, "#aab2c4"); }); };
const mountain: Draw = (c, _t, o) => { poly(c, o.tint || "#4c6b8f", [-560, 0], [-90, -560], [60, -520], [560, 0]); poly(c, "rgba(0,0,0,.14)", [60, -520], [560, 0], [120, 0]); poly(c, "#fff", [-90, -560], [60, -520], [150, -424], [70, -450], [10, -404], [-60, -452], [-160, -404], [-190, -441]); };
const block = (col: string, top: string): Draw => (c, t, o) => { foot(c, 120); box(c, -120, -170, 240, 172, 16, o.tint || col); box(c, -120, -170, 240, 38, 16, top); if (o.face) face(c, 0, -76, 1.2, o.mood, t); };
const potato: Draw = (c, t, o) => { foot(c, 80); oval(c, 0, -56, 116, 56, o.tint || "#a5476b", -0.08); oval(c, -30, -76, 50, 14, "rgba(255,255,255,.16)", -0.1); if (o.lit) { oval(c, 84, -62, 34, 48, "#ffd25e"); } face(c, -10, -56, 0.9, o.mood, t); };
const thermo: Draw = (c, _t, o) => { const v = cl(o.value ?? 0.5); box(c, -34, -430, 68, 380, 34, "#fff"); circ(c, 0, -46, 62, "#fff"); circ(c, 0, -46, 44, o.tint || "#e2452f"); box(c, -14, -70 - 330 * v, 28, 330 * v + 40, 14, o.tint || "#e2452f"); for (let i = 0; i < 8; i++) line(c, "#8b93a8", 5, () => { c.moveTo(38, -110 - i * 40); c.lineTo(i % 2 ? 52 : 66, -110 - i * 40); }); };

/* ---------- things that hang on their middle ---------- */
const sun: Draw = (c, t, o) => { glow(c, 0, 0, 420, "255,214,110", 0.5); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6 + t * 0.25; line(c, o.tint || "#ffc53a", 15, () => { c.moveTo(Math.cos(a) * 132, Math.sin(a) * 132); c.lineTo(Math.cos(a) * (164 + 8 * Math.sin(t * 4 + i)), Math.sin(a) * (164 + 8 * Math.sin(t * 4 + i))); }); } circ(c, 0, 0, 108, o.tint || "#ffc53a"); if (o.face !== false) face(c, 0, 0, 1.5, o.mood, t); };
const moon: Draw = (c, t, o) => { glow(c, 0, 0, 330, "255,243,207", 0.34); circ(c, 0, 0, 104, o.tint || "#fff0c2"); [[-36, -30, 18], [30, 22, 24], [38, -42, 11], [-26, 40, 12]].forEach(([x, y, r]) => circ(c, x, y, r, "rgba(210,180,120,.35)")); if (o.face) face(c, 0, 4, 1.3, o.mood, t); };
const cloud: Draw = (c, t, o) => { const col = o.tint || "#fff"; fill(c, col, () => { [[0, 0, 84], [-104, 26, 62], [104, 22, 66], [-52, -36, 66], [58, -34, 60], [0, 44, 70], [-70, 48, 50], [74, 48, 50]].forEach(([x, y, r]) => { c.moveTo(x + r, y); c.arc(x, y, r, 0, 7); }); }); oval(c, 0, 80, 150, 14, "rgba(90,120,160,.16)"); if (o.face) face(c, 0, 8, 1.5, o.mood, t); };
const starShape: Draw = (c, t, o) => { const r = 40 + 5 * Math.sin(t * 6); glow(c, 0, 0, 150, "255,240,180", 0.5); fill(c, o.tint || "#ffe27a", () => { for (let i = 0; i < 10; i++) { const a = (i * PI) / 5 - PI / 2, q = i % 2 ? r * 0.44 : r; c[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } c.closePath(); }); };
const shooting: Draw = (c) => { const g = c.createLinearGradient(0, 0, 380, -190); g.addColorStop(0, "rgba(255,245,200,.95)"); g.addColorStop(1, "rgba(255,245,200,0)"); c.strokeStyle = g; c.lineWidth = 14; c.lineCap = "round"; c.beginPath(); c.moveTo(0, 0); c.lineTo(380, -190); c.stroke(); circ(c, 0, 0, 17, "#fffbe6"); };
const earth: Draw = (c, _t, o) => { c.save(); c.rotate(0.41); circ(c, 0, 0, 74, "#3f8fd8"); c.save(); c.beginPath(); c.arc(0, 0, 74, 0, 7); c.clip(); [[-24, -26, 34, 22], [30, 14, 26, 34], [-34, 40, 24, 16]].forEach(([x, y, a, b]) => oval(c, x, y, a, b, "#5fb56b", 0.4)); oval(c, 0, -70, 44, 15, "#fff"); c.restore(); if (o.value !== 0) line(c, "rgba(255,255,255,.85)", 6, () => { c.moveTo(0, -112); c.lineTo(0, 112); }); c.restore(); };
const coin: Draw = (c) => { c.fillStyle = "#d9a93c"; c.beginPath(); c.arc(0, 0, 96, 0, 7); c.moveTo(23, 0); c.arc(0, 0, 23, 0, 7, true); c.fill("evenodd"); line(c, "#a87d22", 7, () => c.arc(0, 0, 80, 0, 7)); line(c, "#a87d22", 6, () => c.arc(0, 0, 26, 0, 7)); for (let i = 0; i < 6; i++) line(c, "rgba(130,92,20,.6)", 6, () => { const a = (i * PI) / 3; c.moveTo(Math.cos(a) * 44, Math.sin(a) * 44); c.lineTo(Math.cos(a) * 62, Math.sin(a) * 62); }); };
/** Two halves seen from above: the left one stays awake when mood is "watch". */
const brain: Draw = (c, t, o) => { [-1, 1].forEach((d) => { const awake = d < 0 && o.mood === "watch", col = awake ? "#ff9a5c" : o.mood === "watch" ? "#8b9bd6" : "#f2a0a8"; if (awake) glow(c, -90, 0, 280, "255,170,90", 0.5 + 0.12 * Math.sin(t * 6)); c.save(); c.scale(d, 1); fill(c, col, () => { c.moveTo(8, -140); c.bezierCurveTo(120, -176, 206, -90, 186, 0); c.bezierCurveTo(206, 96, 110, 170, 8, 136); }); [[60, -80], [120, -30], [64, 20], [122, 60]].forEach(([x, y], i) => line(c, "rgba(90,30,60,.28)", 9, () => c.arc(x, y, 32, i, i + 3.6))); c.restore(); }); if (o.mood === "watch") { face(c, -96, -10, 1.35, "surprised", t); face(c, 96, -10, 1.35, "asleep", t); } else if (o.face) face(c, 0, 0, 1.6, o.mood, t); };
const hand: Draw = (c, _t, o) => { const s = o.tint || "#ffd9b8"; box(c, -190, -44, 130, 88, 20, "#d8573c"); box(c, -80, -62, 130, 124, 44, s); [-46, -16, 14, 44].forEach((y, i) => box(c, 20, y - 14, 128 - Math.abs(i - 1.4) * 14, 27, 14, s)); c.save(); c.translate(-10, -54); c.rotate(-0.7); box(c, 0, -16, 92, 30, 15, s); c.restore(); [-31, -1, 29].forEach((y) => line(c, "rgba(190,110,80,.4)", 4, () => { c.moveTo(34, y); c.lineTo(126, y); })); };
const footShape: Draw = (c, _t, o) => { const s = o.tint || "#ffd9b8"; box(c, -110, -200, 92, 210, 40, s); fill(c, s, () => { c.moveTo(-110, -20); c.lineTo(-112, 60); c.quadraticCurveTo(20, 84, 150, 62); c.quadraticCurveTo(176, 20, 110, 6); c.quadraticCurveTo(10, -10, -20, -60); }); [150, 124, 100].forEach((x, i) => circ(c, x, 40 - i * 2, 20 - i * 2, s)); };
const eye: Draw = (c, t, o) => { const shut = o.mood === "asleep" || (o.do === "blink" && (t * 1.4) % 1 > 0.8); if (shut) { line(c, "#2a2024", 14, () => c.arc(0, -40, 130, 0.2 * PI, 0.8 * PI)); return; } fill(c, "#fff", () => { c.moveTo(-160, 0); c.quadraticCurveTo(0, -140, 160, 0); c.quadraticCurveTo(0, 140, -160, 0); }); circ(c, 14 * Math.sin(t * 1.7), 0, 58, o.tint || "#5a8f5f"); circ(c, 14 * Math.sin(t * 1.7), 0, 28, "#1c1620"); circ(c, 14 * Math.sin(t * 1.7) + 14, -14, 11, "#fff"); };
const clock: Draw = (c, t, o) => { const m = (o.value ?? 0) * 60; circ(c, 0, 0, 150, "#fff"); line(c, o.tint || "#34405e", 16, () => c.arc(0, 0, 146, 0, 7)); for (let i = 0; i < 12; i++) { const a = (i * PI) / 6; line(c, "#8b93a8", i % 3 ? 5 : 10, () => { c.moveTo(Math.cos(a) * 116, Math.sin(a) * 116); c.lineTo(Math.cos(a) * 128, Math.sin(a) * 128); }); } const at = (a: number, l: number, w: number) => line(c, "#2a2f42", w, () => { c.moveTo(0, 0); c.lineTo(Math.sin(a) * l, -Math.cos(a) * l); }); at((m / 720) * 2 * PI, 68, 15); at((m / 60) * 2 * PI, 104, 10); circ(c, 0, 0, 12, "#e2452f"); if (o.do === "ring") for (const d of [-1, 1]) line(c, "#ffc53a", 12, () => c.arc(0, 0, 184 + 8 * Math.sin(t * 40), d > 0 ? -0.7 : PI - 0.7 + 0.35, d > 0 ? -0.35 : PI + 0.7)); };
const moth: Draw = (c, t, o) => { const w = 0.45 + 0.55 * Math.abs(Math.sin(t * 24)); [-1, 1].forEach((d) => { oval(c, d * 44 * w, -12, 48 * w, 34, o.tint || "#c9b79a", d * 0.5); oval(c, d * 32 * w, 22, 30 * w, 22, "#a8957a", -d * 0.4); }); oval(c, 0, 0, 12, 38, "#6b5641"); circ(c, 0, -36, 14, "#6b5641"); [-1, 1].forEach((d) => line(c, "#6b5641", 4, () => { c.moveTo(0, -46); c.quadraticCurveTo(d * 10, -66, d * 24, -68); }));
  if (o.face) { circ(c, 0, -38, 25, "#6b5641"); [-1, 1].forEach((d) => { circ(c, d * 10, -40, 8.5, "#fff"); circ(c, d * 10 + 1.5 * Math.sin(t * 1.9), -39, 4.6, "#221b1a"); }); line(c, "#f3e6d2", 3, () => c.arc(0, -29, 5, 0.15 * PI, 0.85 * PI)); } };
const drop: Draw = (c, t, o) => { fill(c, o.tint || "#4aa8ea", () => { c.moveTo(0, -84); c.bezierCurveTo(56, -8, 60, 60, 0, 60); c.bezierCurveTo(-60, 60, -56, -8, 0, -84); }); circ(c, -16, 20, 10, "rgba(255,255,255,.7)"); if (o.face) face(c, 0, 10, 0.8, o.mood, t); };
const flake: Draw = (c, _t, o) => line(c, o.tint || "#fff", 9, () => { for (let i = 0; i < 6; i++) { const u = (i * PI) / 3, p = (d: number, q: number): [number, number] => [Math.cos(u) * d - Math.sin(u) * q, Math.sin(u) * d + Math.cos(u) * q]; c.moveTo(0, 0); c.lineTo(...p(86, 0)); for (const k of [38, 60]) { c.moveTo(...p(k, 0)); c.lineTo(...p(k + 17, 17)); c.moveTo(...p(k, 0)); c.lineTo(...p(k + 17, -17)); } } });
const scale: Draw = (c, t, o) => { foot(c, 200); box(c, -200, -66, 400, 68, 18, o.tint || "#34405e"); box(c, -230, -96, 460, 30, 14, "#aab2c4"); box(c, -80, -54, 160, 44, 10, "#f7fff0"); void t; };
const phone: Draw = (c, t, o) => { box(c, -84, -160, 168, 320, 28, "#20242f"); box(c, -72, -142, 144, 284, 16, o.tint || "#7ec4ea"); if (o.face) face(c, 0, 0, 1.4, o.mood, t); };
const book: Draw = (c) => { poly(c, "#f7f1e1", [0, -70], [-170, -100], [-170, 80], [0, 110]); poly(c, "#efe6cf", [0, -70], [170, -100], [170, 80], [0, 110]); for (let i = 0; i < 4; i++) [-1, 1].forEach((d) => line(c, "#b8ac92", 6, () => { c.moveTo(d * 26, -40 + i * 32); c.lineTo(d * 144, -62 + i * 32); })); };

/** What a drawing's bits look like while they travel (stream) or fall. */
const BIT: Record<string, (c: C, i: number, t: number, col?: string) => void> = {
  dot: (c, _i, _t, col) => circ(c, 0, 0, 15, col || "#fff"),
  heat: (c, i, t, col) => line(c, col || "#ff7a45", 13, () => { for (let k = 0; k <= 6; k++) c[k ? "lineTo" : "moveTo"](-36 + k * 12, 11 * Math.sin(k * 1.1 + t * 8 + i)); }),
  note: (c, i, _t, col) => { const k = col || (i % 2 ? "#ffe27a" : "#fff"); oval(c, -12, 28, 18, 13, k, -0.4); line(c, k, 8, () => { c.moveTo(4, 26); c.lineTo(4, -34); c.quadraticCurveTo(34, -24, 30, 0); }); },
  smoke: (c, i, _t, col) => circ(c, 0, 0, 34 + 22 * R(i), col || "rgba(225,225,232,.5)"),
  drop: (c, _i, _t, col) => { c.scale(0.4, 0.4); drop(c, 0, { is: "drop", x: 0, y: 0, tint: col }); },
  bean: (c, i, _t, col) => { oval(c, 0, 0, 24, 16, col || "#6b3f25", i); line(c, "#3a2014", 4, () => { c.moveTo(-14, -4); c.quadraticCurveTo(0, 6, 14, 2); }); },
  zed: (c, i, _t, col) => line(c, col || "#dfe6ff", 9, () => { const s = 14 + (i % 3) * 5; c.moveTo(-s, -s); c.lineTo(s, -s); c.lineTo(-s, s); c.lineTo(s, s); }),
  leaf: (c, i, t, col) => oval(c, 0, 0, 22, 9, col || "#e6a92f", t * 3 + i),
  air: (c, _i, _t, col) => line(c, col || "rgba(190,230,255,.9)", 10, () => { c.moveTo(-40, 0); c.lineTo(34, 0); c.moveTo(14, -16); c.lineTo(36, 0); c.lineTo(14, 16); }),
};
const PRINT: Record<string, (c: C, i: number) => void> = {
  hare: (c) => { [-1, 1].forEach((d) => { oval(c, 52, d * 30, 40, 15, "#7d96b8"); }); oval(c, -40, -8, 15, 11, "#7d96b8"); oval(c, -72, 8, 15, 11, "#7d96b8"); },
  fox: (c) => { oval(c, 0, 0, 20, 14, "#7d96b8"); [-9, 9].forEach((d) => circ(c, 24, d, 6, "#7d96b8")); },
  tanuki: (c, i) => { c.translate(0, i % 2 ? 46 : -46); oval(c, 0, 0, 20, 17, "#7d96b8"); [-14, 0, 14].forEach((d) => circ(c, 26, d, 6, "#7d96b8")); },
  person: (c, i) => { c.translate(0, i % 2 ? 24 : -24); box(c, -26, -13, 56, 26, 13, "#7d96b8"); },
};
/** Where a bent way from a to b is at q (0..1). bend: how far it bows upward, in per cent of the height. */
const way = (o: Thing, q: number): [number, number] => {
  const bx = o.to?.x ?? o.x, by = o.to?.y ?? o.y;
  return [(mix(o.x, bx, q) / 100) * W, ((mix(o.y, by, q) - Math.sin(q * PI) * (o.bend || 0)) / 100) * H];
};
const stream: Draw = (c, t, o) => {
  const n = o.n ?? 7, over = o.over ?? 2.2, bit = BIT[o.of || "dot"] || BIT.dot;
  for (let i = 0; i < n; i++) {
    const q = t / over - i / n; if (q < 0) continue;
    const u = q % 1, stopped = o.stop !== undefined && u > o.stop, [x, y] = way(o, stopped ? o.stop! : u);
    c.save(); c.translate(x, y); c.scale(o.size ?? 1, o.size ?? 1);
    if (stopped) { const k = (u - o.stop!) / (1 - o.stop!), a = R(i * 7 + Math.floor(q)) * 7; c.translate(Math.cos(a) * 330 * k, Math.sin(a) * 330 * k); c.globalAlpha *= 1 - k; }
    else c.globalAlpha *= Math.min(1, u * 8, (1 - u) * 8);
    if (o.of === "air" || o.of === "heat") { const [x2, y2] = way(o, Math.min(1, u + 0.02)); c.rotate(Math.atan2(y2 - y, x2 - x)); } else if (o.of === "note") c.rotate(0.25 * Math.sin(t * 6 + i));
    bit(c, i, t, o.tint); c.restore();
  }
};
const trail: Draw = (c, t, o) => {
  const n = o.n ?? 6, seen = (t / (o.over ?? 2)) * n, [x0, y0] = way(o, 0), [x1, y1] = way(o, 1), a = Math.atan2(y1 - y0, x1 - x0);
  for (let i = 0; i < n && i < seen; i++) { const [x, y] = way(o, n > 1 ? i / (n - 1) : 0); c.save(); c.translate(x, y); c.rotate(a); const s = (o.size ?? 1) * pop((seen - i) * 1.5); c.scale(s, s); (PRINT[o.of || "person"] || PRINT.person)(c, i); c.restore(); }
};
const arrow: Draw = (c, t, o) => {
  const g = ease(t / (o.over ?? 0.6)), col = o.tint || "#ffd23f", w = 18 * (o.size ?? 1);
  line(c, col, w, () => { for (let q = 0; q <= g + 0.001; q += 0.02) { const p = way(o, q); q ? c.lineTo(...p) : c.moveTo(...p); } });
  if (g > 0.15) { const [x, y] = way(o, g), [px, py] = way(o, g - 0.05), a = Math.atan2(y - py, x - px); line(c, col, w, () => { c.moveTo(x - Math.cos(a - 0.6) * w * 2.8, y - Math.sin(a - 0.6) * w * 2.8); c.lineTo(x, y); c.lineTo(x - Math.cos(a + 0.6) * w * 2.8, y - Math.sin(a + 0.6) * w * 2.8); }); }
};
const band: Draw = (c, t, o) => {
  const y = (o.y / 100) * H, h = 150 * (o.size ?? 1), cols = o.of === "cold" ? ["#8fd0f5", "#b9e4fb", "#dff4ff"] : o.of === "air" ? ["#cfe3f2", "#dcecf7", "#eaf5fb"] : ["#e8743b", "#f0974a", "#f6ba62"];
  c.globalAlpha *= 0.85; cols.forEach((col, k) => fill(c, o.tint || col, () => { const at = y - h / 2 + (k * h) / 3, wave = (x: number, d: number) => 14 * Math.sin(x * 0.008 + t * 1.3 + k + d); c.moveTo(-60, at); for (let x = -60; x <= W + 60; x += 20) c.lineTo(x, at + wave(x, 0)); for (let x = W + 60; x >= -60; x -= 20) c.lineTo(x, at + h / 3 + 4 + wave(x, 0.6)); }));
};
const ring: Draw = (c, t, o) => { c.save(); c.rotate(-0.06); line(c, o.tint || "#ff5a3c", 14, () => c.ellipse(0, 0, 150, 150 * (o.tall ? o.tall / 100 : 0.8), 0, -1.2, -1.2 + 2 * PI * ease(t / 0.5) * 1.04)); c.restore(); };

/** Everything a script can put in a drawing. Whole-frame ones place themselves. */
export const THINGS: Record<string, Draw> = {
  person, sleeper, tent, campfire, candle, log, hare, fox: canid("#e8873a", "#fff3e0", "#5b3324", true), tanuki: canid("#8c7560", "#d9c7ac", "#40322b", false), dog: canid("#d9a566", "#fff3e0", "#a87440", true),
  bird, pine: pine("#2f6b4c"), larch, birch, lamp, house, kotatsu, mug, pot, egg, snowman, stool, bag, frost, icicles, car, mountain, steel: block("#8d97a8", "#b9c2d0"), wood: block("#b9834f", "#d9a873"), potato, thermometer: thermo,
  sun, moon, cloud, star: starShape, shooting, earth, coin, brain, hand, foot: footShape, eye, clock, moth, drop, flake, scale, phone, book,
  stream, trail, arrow, band, ring, bubble: () => undefined, label: () => undefined,
};
export const WHOLE = ["stream", "trail", "arrow", "band"];
export const BITS = Object.keys(BIT);
export const PRINTS = Object.keys(PRINT);

/* ---------- the stage ---------- */
const SKY: Record<string, [number, string][]> = {
  night: [[0, "#0d1230"], [0.5, "#27265c"], [0.76, "#3a3a78"], [1, "#1a2143"]], dawn: [[0, "#27406f"], [0.45, "#c9717a"], [0.75, "#ffb870"], [1, "#ffe0a3"]], day: [[0, "#2f86cc"], [0.6, "#8fcdf0"], [1, "#e4f4fb"]],
  dusk: [[0, "#372a5e"], [0.45, "#a5476b"], [0.75, "#ef8a4c"], [1, "#ffcf7a"]], cold: [[0, "#3f74ab"], [0.6, "#9cc6e6"], [1, "#e8f3fa"]], fire: [[0, "#1c1020"], [0.55, "#40182a"], [1, "#7a2a22"]],
  space: [[0, "#05060f"], [1, "#141735"]], room: [[0, "#2b4a52"], [0.78, "#45707a"], [1, "#2b4a52"]], inside: [[0, "#7a3f1c"], [0.7, "#d98a35"], [1, "#8a4a20"]], berry: [[0, "#5a1f49"], [1, "#b8406a"]], mint: [[0, "#0f5b57"], [1, "#3fae93"]], sun: [[0, "#f2a21f"], [1, "#ffd768"]],
};
const DARK = ["night", "space", "fire", "dusk", "berry"];
export const SKIES = Object.keys(SKY);
export const GROUNDS = ["none", "grass", "snow", "sand", "floor", "soil"];
export const WEATHERS = ["none", "stars", "snow", "rain", "embers", "leaves", "fog"];

const stage = (c: C, t: number, s: DrawnScene) => {
  const sky = s.sky && SKY[s.sky] ? s.sky : "day", dark = DARK.includes(sky), y = ((s.horizon ?? 76) / 100) * H;
  c.fillStyle = down(c, ...SKY[sky]); c.fillRect(-W, -H, 3 * W, 3 * H);
  if (sky === "inside") { poly(c, "rgba(255,220,150,.16)", [540, 90], [-420, y], [540, y]); line(c, "rgba(60,25,5,.35)", 12, () => { c.moveTo(540, 60); c.lineTo(540, y); c.moveTo(540, 60); c.lineTo(-420, y); c.moveTo(540, 60); c.lineTo(1500, y); }); }
  if (s.weather === "stars" || ((sky === "night" || sky === "space") && s.weather !== "none")) for (let i = 0; i < 80; i++) circ(c, R(i) * W, R(i + 99) * y, 1.5 + R(i + 7) * 3.2, `rgba(255,255,240,${0.35 + 0.5 * Math.abs(Math.sin(t * 1.5 + i))})`);
  const g = s.ground || "grass"; if (g === "none") return;
  const hills = (a: string, b: string) => { [[a, -34, 30, 0.005, 1], [b, 14, 18, 0.008, 0]].forEach(([col, d, h, f, p]) => fill(c, col as string, () => { c.moveTo(-W, 2 * H); for (let x = -W; x <= 2 * W; x += 20) c.lineTo(x, y + (d as number) + (h as number) * Math.sin(x * (f as number) + (p as number))); c.lineTo(2 * W, 2 * H); })); };
  if (g === "grass") dark ? hills("#232b55", "#18203f") : hills("#6fa06a", "#4f8558");
  else if (g === "snow") dark ? hills("#7f8fc4", "#a9b6e2") : hills("#dbe9f5", "#f8fbff");
  else if (g === "sand") hills("#d9b98a", "#ecd3a8");
  else if (g === "floor") { c.fillStyle = sky === "inside" ? "#5b3a26" : "#c79a68"; c.fillRect(-W, y, 3 * W, 2 * H); for (let i = 0; i < 6; i++) line(c, "rgba(60,30,10,.18)", 5, () => { c.moveTo(-W, y + 40 + i * i * 16); c.lineTo(2 * W, y + 40 + i * i * 16); }); }
  else { c.fillStyle = "#5d3f2c"; c.fillRect(-W, y, 3 * W, 2 * H); for (let i = 0; i < 60; i++) oval(c, R(i) * W, y + 30 + R(i + 20) * 600, 8 + 18 * R(i + 3), 6 + 10 * R(i + 5), i % 2 ? "rgba(0,0,0,.14)" : "rgba(255,220,180,.12)"); c.fillStyle = "#6f4c35"; c.fillRect(-W, y, 3 * W, 16); }
};
const weather = (c: C, t: number, s: DrawnScene) => {
  if (s.weather === "snow") for (let i = 0; i < 46; i++) { const q = (t * (0.09 + 0.09 * R(i)) + R(i + 50)) % 1; circ(c, ((R(i + 71) * 1.1 + 0.03 * Math.sin(t * 1.4 + i)) % 1.1) * W, q * H * 1.05, 5 + 9 * R(i + 2), "rgba(255,255,255,.9)"); }
  if (s.weather === "rain") for (let i = 0; i < 46; i++) { const q = (t * 1.7 + R(i)) % 1; line(c, "rgba(190,225,255,.7)", 6, () => { c.moveTo(R(i + 31) * W, q * H); c.lineTo(R(i + 31) * W - 10, q * H + 70); }); }
  if (s.weather === "embers") for (let i = 0; i < 34; i++) { const q = (t * 0.3 + R(i)) % 1; circ(c, R(i + 9) * W + 30 * Math.sin(t * 2 + i), H - q * 1700, 3 + 5 * R(i + 4), `rgba(255,${150 + Math.round(80 * R(i))},70,${(1 - q) * 0.9})`); }
  if (s.weather === "leaves") for (let i = 0; i < 24; i++) { const q = (t * 0.14 + R(i)) % 1; oval(c, R(i + 5) * W + 90 * Math.sin(t + i), q * H, 17, 7, i % 3 ? "#e6a92f" : "#f3c65a", t * 2 + i); }
  if (s.weather === "fog") for (let i = 0; i < 7; i++) oval(c, ((R(i) + t * 0.02) % 1.3) * W, H * (0.52 + 0.06 * i), 520, 80, "rgba(255,255,255,.42)");
};

/** Where a thing is, how big and how turned at t seconds of its own time. */
export const placed = (o: Thing, t: number) => {
  const m = o.to, from = m?.from ?? 0.3, q = m ? ease((t - (o.at ?? 0) - from) / Math.max(0.05, m.by ?? 1.4)) : 0, own = t - (o.at ?? 0);
  let x = mix(o.x, m?.x ?? o.x, q), y = mix(o.y, m?.y ?? o.y, q), size = mix(o.size ?? 1, m?.size ?? o.size ?? 1, q), turn = mix(o.turn ?? 0, m?.turn ?? o.turn ?? 0, q);
  const going = q > 0 && q < 1;
  if (o.do === "hop" && (going || !m)) y -= Math.abs(Math.sin(own * 5.2)) * 6 * (o.size ?? 1);
  if (o.do === "walk" && going) y -= Math.abs(Math.sin(own * 9)) * 0.5;
  if (o.do === "bob") y += 0.9 * Math.sin(own * 2.4);
  if (o.do === "sway") turn += 5 * Math.sin(own * 2.2);
  if (o.do === "shake") x += 0.5 * Math.sin(own * 46);
  if (o.do === "spin") turn += own * 60;
  if (o.do === "pulse") size *= 1 + 0.06 * Math.sin(own * 6);
  if (o.do === "orbit" && o.around) { const a = (own / (o.every ?? 3)) * 2 * PI + ((o.turn ?? 0) * PI) / 180; x = o.around.x + Math.cos(a) * (o.wide ?? 25); y = o.around.y + Math.sin(a) * (o.tall ?? 10); turn = o.bare ? 0 : 14 * Math.sin(a); }
  // An insect flies with its back to the brightest thing: its top points at what it goes round, more and more as it comes near.
  if (o.back && o.around) turn = mix(turn, (Math.atan2((o.around.x - x) * W, (y - o.around.y) * H) * 180) / PI, m ? q : 1);
  return { x, y, size, turn, own };
};
/** The same figure goes on in another pose (b starts where and when a ends): a cut, for a fade out and in was a blink (30 Dec 2026). */
export const goesOn = (a: Thing, b: Thing) => {
  if (a === b || a.is !== b.is || a.until === undefined || b.at === undefined || Math.abs(b.at - a.until) > 0.12) return false;
  const p = placed(a, a.until), n = placed(b, b.at);
  return Math.abs(p.x - n.x) < 3 && Math.abs(p.y - n.y) < 3 && Math.abs(p.size - n.size) < 0.25 * p.size;
};
/** 0 to 1 while a value grows (do: "grow"): ice, a filling bag, a thermometer. */
const grown = (o: Thing, own: number) => (o.do === "grow" ? { ...o, value: (o.value ?? 1) * ease(own / (o.over ?? 2)) } : o.do === "tick" ? { ...o, value: mix(o.value ?? 0, o.stop ?? (o.value ?? 0) + 1, ease(own / (o.over ?? 2))) } : o);

export const paint = (c: C, t: number, s: DrawnScene, dur: number) => {
  c.setTransform(1, 0, 0, 1, 0, 0); c.globalAlpha = 1; c.clearRect(0, 0, W, H);
  const l = s.look, q = l ? ease((t - (l.from ?? 0.2)) / (l.by ?? 1.6)) : 0, z = l ? mix(1, l.zoom, q) : 1 + 0.045 * (t / Math.max(0.1, dur));
  const cx = l ? (l.x / 100) * W : W / 2, cy = l ? (l.y / 100) * H : H * 0.62;
  c.translate(cx, cy); c.scale(z, z); c.translate(-cx, -cy);
  stage(c, t, s);
  for (const o of s.things) {
    const p = placed(o, t), draw = THINGS[o.is]; if (!draw || p.own < 0) continue;
    const next = s.things.find((b) => goesOn(o, b)), left = next ? (t < (next.at ?? 0) ? 1 : 0) : o.until !== undefined ? cl((o.until - t) / 0.25) : 1; if (left <= 0) continue;
    c.save(); c.globalAlpha = left * (o.fade ?? 1);
    if (WHOLE.includes(o.is)) { c.globalAlpha *= cl(p.own / 0.25 + (o.at ? 0 : 1)); draw(c, p.own, o); }
    else { const k = (o.at && !s.things.some((a) => goesOn(a, o)) ? pop(p.own / 0.35) : 1) * p.size; c.translate((p.x / 100) * W, (p.y / 100) * H); c.rotate((p.turn * PI) / 180); c.scale(o.flip ? -k : k, k); draw(c, p.own, grown(o, p.own)); }
    c.restore();
  }
  weather(c, t, s);
};

/** How light a colour is, 0 to 1 (WCAG); white for one that is not written as #rrggbb. */
const light = (hex?: string) => { const m = /^#([0-9a-f]{6})$/i.exec(hex || ""); return m ? [16, 8, 0].map((n) => ((parseInt(m[1], 16) >> n) & 255) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0) : 1; };
/** A dark label has a light edge and a light one a dark edge, so its own colour reads on every sky and band. */
export const edgeOf = (tint?: string) => (light(tint) < 0.16 ? "rgba(255,255,255,.94)" : "rgba(18,20,40,.82)");
/** The colour of the words in a bubble: a pale one is hardly there on white. */
const onWhite = (tint?: string) => (tint && 1.05 / (light(tint) + 0.05) >= 3 ? tint : "#2a2150");

/** The canvas, and the words that stand on it. */
/** How a drawing is finished in each page style, so two drawn films do not look like one: `on` = pictures a second (cut paper
    moves in steps), then the canvas filter, the layers over it, and how the title stands. */
export type Finish = { on?: number; filter?: string; over?: React.CSSProperties[]; title?: "plain" | "card" | "tape" | "slab" };
const NOISE = `url("data:image/svg+xml,${encodeURIComponent("<svg xmlns='http://www.w3.org/2000/svg' width='320' height='320'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.8' numOctaves='2' seed='4'/><feColorMatrix values='0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  .9 .9 0 0 -.62'/></filter><rect width='320' height='320' filter='url(#n)'/></svg>")}")`;
export const finishOf = (id: string, accent: string): Finish => ({
  paper: { on: 12, filter: "saturate(.72) contrast(.94) brightness(1.06)", title: "card", over: [{ background: NOISE, opacity: 0.35, mixBlendMode: "multiply" as const }, { background: "#f3dfb8", opacity: 0.34, mixBlendMode: "multiply" as const }] },
  cutout: { on: 10, filter: "saturate(1.2) contrast(1.04)", title: "tape", over: [{ background: NOISE, opacity: 0.16, mixBlendMode: "multiply" as const }] },
  riso: { on: 15, filter: "saturate(.9) contrast(1.12)", title: "slab", over: [{ background: accent, opacity: 0.3, mixBlendMode: "hard-light" as const }, { background: "radial-gradient(circle, rgba(20,10,60,.55) 0 24%, transparent 27%)", backgroundSize: "11px 11px", opacity: 0.32, mixBlendMode: "multiply" as const }] },
  blueprint: { filter: "contrast(1.1)", title: "plain", over: [{ background: "#1f55b8", opacity: 0.6, mixBlendMode: "color" as const }, { backgroundImage: "linear-gradient(rgba(255,255,255,.16) 2px, transparent 2px), linear-gradient(90deg, rgba(255,255,255,.16) 2px, transparent 2px)", backgroundSize: "90px 90px" }] },
  chalk: { on: 12, filter: "saturate(.95) contrast(1.08) brightness(.97)", title: "plain", over: [{ background: NOISE, opacity: 0.45, mixBlendMode: "multiply" as const }, { background: "#24443a", opacity: 0.12, mixBlendMode: "color" as const }] },
  signboard: { filter: "saturate(1.35) contrast(1.08)", title: "slab", over: [{ boxShadow: `inset 0 0 0 26px ${accent}` }] },
  contour: { filter: "saturate(.8)", title: "card", over: [{ background: "repeating-radial-gradient(ellipse 90% 60% at 70% 24%, transparent 0 52px, rgba(255,255,255,.2) 52px 55px)" }] },
} as Record<string, Finish>)[id] || { title: "plain" };

export const Drawing: React.FC<{ scene: DrawnScene; font: string; weight?: number; finish?: Finish }> = ({ scene, font, weight = 700, finish = {} }) => {
  const ref = React.useRef<HTMLCanvasElement>(null), frame = useCurrentFrame(), { fps, durationInFrames } = useVideoConfig(), t = finish.on ? Math.floor((frame / fps) * finish.on) / finish.on : frame / fps;
  React.useLayoutEffect(() => { const c = ref.current?.getContext("2d"); if (c) paint(c, t, scene, durationInFrames / fps); }, [t, scene, durationInFrames, fps]);
  return (
    <AbsoluteFill>
      <canvas ref={ref} width={W} height={H} style={{ width: W, height: H, filter: finish.filter }} />
      {(finish.over || []).map((style, i) => <AbsoluteFill key={`over${i}`} style={style} />)}
      {scene.things.filter((o) => (o.is === "bubble" || o.is === "label") && o.text).map((o, i) => {
        const p = placed(o, t); if (p.own < 0 || (o.until !== undefined && t > o.until)) return null;
        const k = o.at ? pop(p.own / 0.3) : 1, bubble = o.is === "bubble", px = 58 * (o.size ?? 1);
        return (
          <div key={i} style={{ position: "absolute", left: `${p.x}%`, top: `${p.y}%`, transform: `translate(-50%, -50%) scale(${k}) rotate(${p.turn}deg)`, whiteSpace: "pre", textAlign: "center", fontFamily: font, fontWeight: weight, fontSize: px, lineHeight: 1.25,
            ...(bubble ? { background: "#fff", color: onWhite(o.tint), borderRadius: px * 0.7, padding: `${px * 0.3}px ${px * 0.62}px` } : { color: o.tint || "#fff", WebkitTextStroke: `${px * 0.2}px ${edgeOf(o.tint)}`, paintOrder: "stroke fill" as const }) }}>
            {o.text}
            {bubble ? <div style={{ position: "absolute", left: o.flip ? "26%" : "66%", bottom: -px * 0.42, width: 0, height: 0, borderLeft: `${px * 0.3}px solid transparent`, borderRight: `${px * 0.3}px solid transparent`, borderTop: `${px * 0.52}px solid #fff` }} /> : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
