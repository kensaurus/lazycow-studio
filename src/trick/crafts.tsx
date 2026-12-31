/**
 * FILE: src/trick/crafts.tsx
 * PURPOSE: The art styles a film of cut-outs can have: paper, comic, pixel, print (a woodblock print) and fold (folded paper).
 * OVERVIEW: Collage.tsx says what is on a sheet and where; a Craft says how it is made: how many pictures a second it is
 *           filmed at, the edge round a thing, the shape behind it, how a thing arrives and how the next sheet comes in.
 *           The pictures themselves are made in py/studio/crafts.py, under the same names.
 * NOTES: Every style uses the colours of the film's look, so the swatches on the page are true for all of them.
 */
import React from "react";
import { Fill, H, R, W, cl, mix, outC, range, spring } from "./kit";

export type Sheet = { bg: string; ink: string; disc: string };
export type Pose = { x: number; y: number; turn: number; wide: number; tall: number }; // away from its place: 0, 0, 0, 1, 1
export type Craft = {
  filmed: number; // pictures a second: paper and pixels move in steps
  lean: number; // how much of its lean a thing keeps
  shake: number; // degrees a thing trembles by, as if moved by hand
  shade: { x: number; y: number; paint: (k: Sheet) => string };
  rim: { wide: number; paint: (k: Sheet) => string; join: "round" | "miter" };
  grey: boolean; // a thing lands as a newspaper print and then gets its colour
  words: (k: Sheet) => React.CSSProperties;
  behind: (k: Sheet, x: number, y: number, r: number, n: number, s: number) => React.ReactNode;
  over?: (k: Sheet) => React.ReactNode;
  /** s seconds in. side: 1 or -1, by turns; away: -1 comes from above, 1 from below, always the side without words. */
  arrive: (s: number, side: number, away: number) => Pose;
  /** The part of the new sheet that is in, k of the way (0 to 1), and `ahead` px further on. */
  front: (k: number, from: number, n: number, ahead: number) => string;
  trim: { ahead: number; paint: (k: Sheet) => string };
};

const xy = (pts: readonly (readonly [number, number])[]) => pts.map(([x, y]) => `${x.toFixed(0)} ${y.toFixed(0)}`).join("L");
const area = (pts: readonly (readonly [number, number])[]) => `polygon(${pts.map(([x, y]) => `${x.toFixed(0)}px ${y.toFixed(0)}px`).join(",")})`;
const round = (x: number, y: number, r: number, many: number, at: (q: number) => number) => range(many).map((q) => { const a = (q / many) * 6.2832; return [x + Math.cos(a) * r * at(q), y + Math.sin(a) * r * at(q)] as const; });
/** A front that comes in from one side: `edge` gives how far each point of it is ahead. from: 0 left, 1 bottom, 2 right, 3 top. */
const side4 = (from: number, k: number, ahead: number, edge: (long: number, at: number) => (readonly [number, number])[]) => {
  const long = from % 2 ? W : H, deep = from % 2 ? H : W, put = ([a, d]: readonly [number, number]) => (from === 0 ? [d, a] : from === 2 ? [W - d, a] : from === 1 ? [a, H - d] : [a, d]) as [number, number];
  return area([[0, -80] as const, ...edge(long, k * (deep + 160) + ahead), [long, -80] as const].map(put));
};
const Back: React.FC<{ children: React.ReactNode }> = ({ children }) => <svg width={W} height={H} style={{ position: "absolute" }}>{children}</svg>;
const still = (s: number, side: number, wide = 1, tall = 1): Pose => ({ x: 0, y: 0, turn: 0 * s * side, wide, tall });

const light = (hex: string) => [1, 3, 5].reduce((sum, at, q) => { const v = parseInt(hex.slice(at, at + 2), 16) / 255; return sum + [0.2126, 0.7152, 0.0722][q] * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); }, 0);
const apart = (a: string, b: string) => { const [x, y] = [light(a), light(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
/** The colour behind the letters: the sheet's own, or black or white where that one is too near the letters to read them. */
const drop = (k: Sheet) => [k.disc, "#120d10", "#fffdf6"].find((c) => apart(c, k.ink) >= 3)!;

export const CRAFTS: Record<string, Craft> = {
  paper: {
    filmed: 12, lean: 1, shake: 1.1, grey: true, words: () => ({}),
    shade: { x: 10, y: 16, paint: () => "rgba(0,0,0,.34)" }, rim: { wide: 30, paint: () => "#fffdf6", join: "round" },
    behind: (k, x, y, r, n) => <Back><path d={`M${xy(round(x, y, r, 30, (q) => 0.985 + 0.03 * R(q + n * 13)))}Z`} fill={k.disc} /></Back>,
    arrive: (s, side) => { const u = 1 - spring(s, 14, 8); return { x: u * side * 900, y: u * 260, turn: u * side * 38, wide: 1, tall: 1 }; },
    front: (k, from, n, ahead) => side4(from, k, ahead, (long, at) => range(25).map((q) => [(q / 24) * long, at - 100 + 46 * R(q + n) + 26 * Math.sin(q * 0.7 + n)] as const)),
    trim: { ahead: 26, paint: () => "#fffdf6" },
  },
  comic: {
    filmed: 15, lean: 1.2, shake: 0.7, grey: false, words: (k) => ({ textShadow: `.05em .05em 0 ${drop(k)}` }),
    shade: { x: 20, y: 22, paint: () => "#120d10" }, rim: { wide: 24, paint: () => "#120d10", join: "round" },
    behind: (k, x, y, r, n, s) => <Back>
      <defs><pattern id={`cd${n}${k.disc.slice(1)}`} width="34" height="34" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><circle cx="17" cy="17" r="9" fill={k.disc} /></pattern><linearGradient id={`cg${n}`} x1="0" y1="0" x2="0" y2="1"><stop offset=".45" stopColor="#000" /><stop offset="1" stopColor="#fff" /></linearGradient><mask id={`cm${n}`}><rect width={W} height={H} fill={`url(#cg${n})`} /></mask></defs>
      <rect width={W} height={H} fill={`url(#cd${n}${k.disc.slice(1)})`} mask={`url(#cm${n})`} opacity=".5" />
      <path d={`M${xy(round(x, y, r * 1.12 * (0.7 + 0.3 * cl(spring(s, 16, 8), 0, 1.1)), 32, (q) => (q % 2 ? 0.76 : 0.96 + 0.1 * R(q + n * 7))))}Z`} fill={k.disc} stroke="#120d10" strokeWidth="13" strokeLinejoin="round" />
    </Back>,
    arrive: (s, side) => { const u = spring(s, 20, 11), big = mix(2.1, 1, u); return { x: 0, y: 0, turn: (1 - u) * side * -14, wide: big, tall: big }; },
    front: (k, from, _n, ahead) => side4(from, k, ahead, (long, at) => [[0, at - 230], [long, at]]),
    trim: { ahead: 30, paint: () => "#120d10" },
  },
  pixel: {
    filmed: 8, lean: 0, shake: 0, grey: false, words: (k) => ({ textShadow: `.06em .06em 0 ${drop(k)}` }),
    shade: { x: 30, y: 30, paint: () => "rgba(0,0,0,.4)" }, rim: { wide: 34, paint: () => "#141018", join: "miter" },
    behind: (k, x, y, r, n, s) => { const c = 36, m = Math.floor(r / c); return <Back>
      {range(22).map((q) => <rect key={`s${q}`} x={Math.floor(R(q + n * 5) * 30) * c} y={Math.floor(R(q + 60 + n * 5) * 53) * c} width={c / 2} height={c / 2} fill={k.ink} opacity={(Math.floor(s * 4) + q) % 3 ? 0.16 : 0.5} />)}
      <path shapeRendering="crispEdges" fill={k.disc} d={range(2 * m + 1).map((q) => { const dy = q - m, half = Math.floor(Math.sqrt(Math.max(0, (m + 0.4) ** 2 - dy * dy))); return `M${Math.round(x - (half + 0.5) * c)} ${Math.round(y + (dy - 0.5) * c)}h${(2 * half + 1) * c}v${c}h${-(2 * half + 1) * c}z`; }).join("")} />
    </Back>; },
    arrive: (s, _side, away) => { const fall = cl(s / 0.32), hop = s > 0.32 ? Math.max(0, Math.sin((s - 0.32) * 11)) * Math.exp(-(s - 0.32) * 6) : 0; return { x: 0, y: away * Math.round(((1 - fall * fall) * 1500 + hop * 130) / 18) * 18, turn: 0, wide: 1, tall: 1 }; },
    front: (k, from, n, ahead) => side4(from, k, ahead, (long, at) => { const c = 108; return range(Math.ceil(long / c)).flatMap((q) => { const d = Math.floor((at - 60 - 260 * R(q + n * 3) * (1 - k)) / 54) * 54; return [[q * c, d], [Math.min(long, (q + 1) * c), d]] as [number, number][]; }); }),
    trim: { ahead: 54, paint: (k) => k.disc },
  },
  print: {
    filmed: 12, lean: 0.35, shake: 0.25, grey: false, words: () => ({}),
    shade: { x: -14, y: 12, paint: (k) => k.ink }, rim: { wide: 9, paint: (k) => k.ink, join: "round" },
    behind: (k, x, y, r, n, s) => <Back>
      <defs><linearGradient id={`pb${n}${k.disc.slice(1)}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={k.disc} stopOpacity=".62" /><stop offset=".16" stopColor={k.disc} stopOpacity="0" /><stop offset=".86" stopColor={k.disc} stopOpacity="0" /><stop offset="1" stopColor={k.disc} stopOpacity=".62" /></linearGradient></defs>
      <rect width={W} height={H} fill={`url(#pb${n}${k.disc.slice(1)})`} />
      <circle cx={x} cy={y + 90 * (1 - outC(s / 0.7))} r={r} fill={k.disc} />
      {range(3).map((row) => <path key={row} d={`M${range(9).map((q) => `${-80 + q * 160 + row * 50} ${y + r * 0.72 + row * 62}q40 -46 80 0t80 0`).join("M")}`} fill="none" stroke={k.ink} strokeWidth="7" opacity=".55" />)}
    </Back>,
    over: (k) => <><Fill style={{ inset: 34, border: `7px solid ${k.ink}`, opacity: 0.8 }} /><Fill style={{ opacity: 0.09, mixBlendMode: "multiply", backgroundImage: "repeating-linear-gradient(1.2deg, #000 0 2px, transparent 2px 7px, #000 7px 8px, transparent 8px 17px)" }} /></>,
    arrive: (s, _side, away) => ({ x: 0, y: away * (1 - outC(s / 0.45)) * 1300, turn: 0, wide: 1, tall: 1 }),
    front: (k, _from, _n, ahead) => side4(1, k, ahead, (long, at) => [[0, at - 80], [long, at - 80]]),
    trim: { ahead: 16, paint: (k) => k.ink },
  },
  fold: {
    filmed: 24, lean: 0.8, shake: 0, grey: false, words: () => ({}),
    shade: { x: 24, y: 34, paint: () => "rgba(0,0,0,.26)" }, rim: { wide: 5, paint: () => "rgba(255,255,255,.55)", join: "miter" },
    behind: (k, x, y, r, n, s) => { const p = round(x, y, r * 1.04, 7, (q) => 0.94 + 0.12 * R(q + n * 9)), open = cl(outC(s / 0.55)), c = [x, y] as const; return <Back>
      {range(6).map((q) => { const a = [R(q + n) * W, R(q + 9 + n) * H], b = [a[0] + 500 * (R(q + 20) - 0.2), a[1] + 700 * (R(q + 30 + n) - 0.4)], d = [a[0] - 420 * R(q + 40), a[1] + 620 * R(q + 50)]; return <path key={q} d={`M${xy([a, b, d] as [number, number][])}Z`} fill={q % 2 ? "#fff" : "#000"} opacity=".05" />; })}
      {p.map((a, q) => { const b = p[(q + 1) % p.length], up = cl(open * 7 - q); return up > 0 ? <g key={q}><path d={`M${xy([c, a, [mix(a[0], b[0], up), mix(a[1], b[1], up)]])}Z`} fill={k.disc} /><path d={`M${xy([c, a, [mix(a[0], b[0], up), mix(a[1], b[1], up)]])}Z`} fill={q % 2 ? "#fff" : "#000"} opacity={0.05 + 0.09 * R(q + n)} /></g> : null; })}
    </Back>; },
    arrive: (s, side) => { const a = cl(outC(s / 0.3)), b = cl(outC((s - 0.16) / 0.34)); return { ...still(s, side, Math.max(0.03, a), 0.16 + 0.84 * b), turn: (1 - b) * side * 9 }; },
    front: (k, from, _n, ahead) => { const d = k * (W + H + 200) + ahead, q: [number, number][] = [[0, 0], [d, 0], [0, d]], fx = from % 2 === 1, fy = from > 1; return area(q.map(([a, b]) => [fx ? W - a : a, fy ? H - b : b] as const)); },
    trim: { ahead: 60, paint: () => "rgba(255,255,255,.85)" },
  },
};
