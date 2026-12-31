/**
 * FILE: src/trick/Collage.tsx
 * PURPOSE: Paper cut-outs: things cut from their pictures with scissors land on bold sheets of paper, one for each line,
 *          and all of them come back together at the end.
 * OVERVIEW: Every part is a sheet (ground, disc, thing, words) that is pushed in over the one before it with a torn edge.
 *           part.cut is the outline (py/studio/scissors.py), in shares of the square picture; the thing is scaled by its
 *           outline, so a small one fills its place too. How it is made (paper, comic, pixels, a print, folded paper) is a
 *           craft of the film's mix: crafts.tsx draws the edges, the ground and the changes, py/studio/crafts.py the pictures.
 * NOTES: The first words stand whole in the first frame. Drawn the same in a render and in the page's rough (kit.tsx).
 */
import React from "react";
import { CRAFTS, type Craft, type Pose, type Sheet } from "./crafts";
import { Fill, Pic, R, cl, faceOf, fit, leanOf, lines, mix, nowOf, outC, spring, type Part, type SetProps } from "./kit";

const LOOKS: Sheet[][] = [
  [{ bg: "#d3222a", ink: "#fff6e4", disc: "#16120f" }, { bg: "#f1e4c9", ink: "#16120f", disc: "#d3222a" }, { bg: "#16120f", ink: "#f8ecd4", disc: "#d3222a" }],
  [{ bg: "#f3b51d", ink: "#17233f", disc: "#17345f" }, { bg: "#17345f", ink: "#fff3d6", disc: "#f3b51d" }, { bg: "#f6ecd8", ink: "#17233f", disc: "#ec5b2e" }],
  [{ bg: "#0f7257", ink: "#fff4ea", disc: "#f5c9d0" }, { bg: "#f5c9d0", ink: "#1c2b25", disc: "#0f7257" }, { bg: "#fbf3e4", ink: "#1c2b25", disc: "#ef6a3a" }],
];
const SWEEP = 0.26, LAND = 0.3; // a new sheet comes in; the thing lands

/** One thing with its edge, its outline's own middle at x, y, as large as fits w by h. grey: 1 is a newspaper print. */
const Thing: React.FC<{ part: Part; x: number; y: number; w: number; h: number; turn: number; craft: Craft; k: Sheet; pose?: Pose; grey?: number }> = ({ part, x, y, w, h, turn, craft, k, pose, grey = 0 }) => {
  const cut = part.cut?.length ? part.cut : ([[0.04, 0.04], [0.96, 0.04], [0.96, 0.96], [0.04, 0.96]] as [number, number][]);
  const xs = cut.map((c) => c[0]), ys = cut.map((c) => c[1]), l = Math.min(...xs), r = Math.max(...xs), t = Math.min(...ys), b = Math.max(...ys);
  const size = Math.min(w / (r - l), h / (b - t), 2300), mx = ((l + r) / 2) * size, my = ((t + b) / 2) * size;
  const d = `M${cut.map(([a, c]) => `${(a * size).toFixed(1)} ${(c * size).toFixed(1)}`).join("L")}Z`, clip = `polygon(${cut.map(([a, c]) => `${(a * 100).toFixed(2)}% ${(c * 100).toFixed(2)}%`).join(",")})`;
  return (<div style={{ position: "absolute", left: x - mx + (pose?.x || 0), top: y - my + (pose?.y || 0), width: size, height: size, transform: `rotate(${turn + (pose?.turn || 0)}deg)${pose && (pose.wide !== 1 || pose.tall !== 1) ? ` scale(${pose.wide.toFixed(3)},${pose.tall.toFixed(3)})` : ""}`, transformOrigin: `${mx}px ${my}px` }}>
    <svg width={size} height={size} style={{ position: "absolute", overflow: "visible" }}><path d={d} transform={`translate(${craft.shade.x} ${craft.shade.y})`} fill={craft.shade.paint(k)} stroke={craft.shade.paint(k)} strokeWidth={craft.rim.wide} strokeLinejoin={craft.rim.join} /><path d={d} fill={craft.rim.paint(k)} stroke={craft.rim.paint(k)} strokeWidth={craft.rim.wide} strokeLinejoin={craft.rim.join} /></svg>
    <Fill style={{ clipPath: clip, filter: grey > 0 ? `grayscale(${grey}) contrast(${1 + 0.35 * grey})` : undefined }}><Pic part={part} /></Fill>
    {grey > 0 ? <Fill style={{ clipPath: clip, opacity: 0.5 * grey, backgroundImage: "radial-gradient(circle, rgba(0,0,0,.75) 0 26%, transparent 30%)", backgroundSize: "11px 11px", mixBlendMode: "multiply" }} /> : null}
  </div>);
};

/** How big the words of a sheet are and how high they stand with their note. One short word is a shout. */
const NOTE = 56, NOTE_HIGH = 116;
const block = (rows: string[], note: string | undefined, type: string, most: number) => {
  const size = fit(rows, 920, rows.length === 1 ? most * 1.5 : most, type);
  return { size, high: rows.length * size * 1.12 + (note ? NOTE_HIGH : 0) };
};
const TOP = 210, FOOT = 1560; // the networks' own buttons and captions lie outside these

/** The words, one after another; `since` far along: all there. */
const Words: React.FC<{ rows: string[]; note?: string; type: string; k: Sheet; craft: Craft; top: number; since: number; most?: number }> = ({ rows, note, type, k, craft, top, since, most = 230 }) => {
  const { size } = block(rows, note, type, most);
  let n = 0;
  return (<div style={{ position: "absolute", left: 80, right: 80, top, color: k.ink }}>
    {rows.map((row, q) => <div key={q} style={{ font: `${size}px/1.12 ${type}`, ...craft.words(k), letterSpacing: "-.025em", whiteSpace: "nowrap" }}>{row.split(/(?<= )/).map((w, j) => {
      const s = since - 0.09 * n++, on = s >= 0; // a word is there or not: paper does not fade
      return <span key={j} style={{ display: "inline-block", whiteSpace: "pre", opacity: on ? 1 : 0, transform: `scale(${on ? 1 + 0.16 * (1 - outC(s / 0.12)) : 1})`, transformOrigin: "0 80%" }}>{w}</span>;
    })}</div>)}
    {note ? <div style={{ display: "inline-block", marginTop: 20, padding: "12px 20px 15px", background: k.ink, color: k.bg, font: `${fit([note], 860, NOTE, "TKaku")}px/1.15 TKaku`, whiteSpace: "nowrap", opacity: since > 0.25 ? 1 : 0 }}>{note}</div> : null}
  </div>);
};

export const Collage: React.FC<SetProps> = (p) => {
  const sheets = LOOKS[p.look % LOOKS.length], { t, parts } = p, { i } = nowOf(parts, t), closing = !!p.close && t >= p.close.from, type = faceOf(p, "dela"), craft = CRAFTS[p.mix?.craft || ""] || CRAFTS.paper, low = p.mix?.place === "low";
  const first = p.open ? 1 : 0, now = closing ? parts.length + first : i + first, start = closing ? p.close!.from : i < 0 ? 0 : parts[i].from;
  const shake = (seed: number) => (R(Math.floor(t * craft.filmed) * 7 + seed) - 0.5) * craft.shake;
  const held = (s: number) => Math.floor(s * craft.filmed + 1e-6) / craft.filmed;

  /** Sheet n, `s` seconds after it began. */
  const page = (n: number, s: number) => {
    const k = sheets[n % sheets.length], part = parts[n - first], since = n === 0 ? 9 : s - 0.12, grow = n === 0 ? 1 : cl(spring(held(s) - 0.04, 15, 8), 0, 1.1);
    if (part && !(closing && n > parts.length + first - 1)) {
      const rows = lines(part.ja), pose = n === 0 ? undefined : craft.arrive(Math.max(0, held(s - 0.06)), n % 2 ? 1 : -1, low ? -1 : 1), side = n % 2 ? 1 : -1;
      const { high } = block(rows, part.note, type, 230), from = low ? 190 : TOP + high + 50, to = low ? FOOT - high - 50 : FOOT + 60, y = (from + to) / 2, room = to - from, near = 0.95 + 0.05 * cl(held(s) / (part.sec || 2)); // it comes closer for as long as it is up
      return (<Fill style={{ background: k.bg }}>
        {craft.behind(k, 540 + side * 60, y, Math.min(430, room * 0.47) * grow, n, held(s))}
        <Thing part={part} craft={craft} k={k} pose={pose} x={540 - side * 14} y={y} w={920 * near} h={Math.min(900, room) * near} turn={leanOf(p, n, side * -3, 6) * craft.lean + shake(n)} grey={n === 0 || !craft.grey ? 0 : s < LAND + 0.2 ? 1 : 1 - outC((s - LAND - 0.2) / 0.14)} />
        {craft.over?.(k)}
        <Words rows={rows} note={part.note} type={type} k={k} craft={craft} top={low ? FOOT - high : TOP} since={since} />
      </Fill>);
    }
    // the first sheet shows a few of them coming up from below; the last one has them all around its disc
    const all = !!p.close && n > 0, words = lines(all ? p.close!.ja : p.open?.ja), note = all ? p.close!.note : p.open?.note, head = words.length > 1 ? 200 : 250, under = words.length ? head + block(words, note, type, 190).high + 40 : 300, room = FOOT + 90 - under, mid = under + room / 2, few = all ? parts : parts.slice(0, Math.min(3, parts.length - 1));
    const cols = few.length > 4 ? 3 : 2, high = Math.ceil(few.length / cols), cell = all ? [980 / cols, room / Math.max(2, high)] : [430, 520];
    return (<Fill style={{ background: k.bg }}>
      {craft.behind(k, 540, all ? mid : 1420, all ? Math.min(450, room * 0.44) * grow : 520, n, all ? held(s) : 9)}
      {few.map((q, j) => {
        const row = Math.floor(j / cols), inRow = Math.min(cols, few.length - row * cols), up = all ? Math.min(1.01, spring(held(s - 0.05 - j * 0.07), 15, 8)) : spring(held(t) + 0.12 - j * 0.03, 9, 4.2);
        const x = all ? 540 + (j % cols - (inRow - 1) / 2) * cell[0] : 540 + (j - (few.length - 1) / 2) * 340, y2 = all ? mid + (row - (high - 1) / 2) * cell[1] : 1330 + (j === 1 ? -70 : 70);
        return <Thing key={j} part={q} craft={craft} k={k} x={x} y={mix(y2 + (all ? 1100 : 460), y2, up)} w={cell[0] * (all ? 0.9 : 1)} h={cell[1] * (all ? 0.8 : 1)} turn={((j % 2 ? 5 : -6) + leanOf(p, j, 0, 4)) * craft.lean + shake(j + 40)} grey={all || !craft.grey ? 0 : 1} />;
      })}
      {craft.over?.(k)}
      <Words rows={words} note={note} type={type} k={k} craft={craft} top={head} most={190} since={all ? s - 0.12 : 9} />
    </Fill>);
  };

  const s = t - start, k = now === 0 ? 1 : cl(held(s + 1 / craft.filmed) / SWEEP), from = (now * 3 + p.look) % 4;
  return (<Fill style={{ overflow: "hidden", background: sheets[0].bg }}>
    {k < 1 ? page(now - 1, 9) : null}
    {k < 1 ? <Fill style={{ background: craft.trim.paint(sheets[now % sheets.length]), clipPath: craft.front(k, from, now, craft.trim.ahead) }} /> : null}
    <Fill style={{ clipPath: k < 1 ? craft.front(k, from, now, 0) : undefined }}>{page(now, s)}</Fill>
  </Fill>);
};
