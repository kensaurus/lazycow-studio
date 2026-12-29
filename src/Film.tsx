/**
 * FILE: src/Film.tsx
 * PURPOSE: Draws an app film from its storyboard (py/studio/film.py): close-ups that move over the app's own screens, a big
 *          phone with a piece lifting out of it, pieces on their own, prints thrown on a table, a wall of screens, a word
 *          with a picture inside it, and type that lands on the beat.
 * OVERVIEW: The storyboard is data: shots with a stage, pictures (each with the part to show), camera keys, words, colours
 *           and the cut in. This file knows how to draw each kind and holds no order, colour, font or length of its own.
 *           A shot stays under the next one for as long as that one's cut takes.
 * DEPENDENCIES: remotion (Img, OffthreadVideo, Freeze, staticFile); fonts are loaded by ProductPreview.tsx.
 * USAGE: <Film p={props} film={props.film} /> inside the "ProductPreview" composition.
 * NOTES: A new kind of shot, cut, pattern or word motion needs its drawing here and its entry in shared/film-language.json.
 *        Flashes are few and short (film-language "most"): never more than two in a film.
 */
import React, { useMemo } from "react";
import { AbsoluteFill, Easing, Freeze, Img, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame } from "remotion";
import type { ProductProps } from "./ProductPreview";

type Rect = { x: number; y: number; w: number; h: number };
type Pic = { src: string; w: number; h: number; crop: Rect; clip?: number; start?: number; rate?: number };
type Paint = { bg: string; ink: string; mate: string; wash?: string; onMate: string };
type Key = { at: number; rect: Rect; z: number };
type Shot = {
  id: string; stage: string; from: number; dur: number; paint: Paint; cut: { how: string; frames: number; way: number };
  lines: string[]; how: string; big?: boolean; pics?: Pic[]; cam?: Key[]; pops?: { rect: Rect; at: number; tilt: number; tap?: number }[];
  clip?: number; still?: boolean; hits?: number[]; flips?: string[]; side?: number; tilt?: number; roll?: string[]; ending?: string;
  // a scene of a story (py/studio/film_story.py): the app in use
  sub?: { text: string; at: number; to: number }[]; device?: string; act?: { kind: string; rect: Rect; at: number; len: number }; step?: number; enter?: boolean; prev?: { pic: Pic; rect: Rect; end?: number }; high?: boolean;
  lift?: { rect: Rect; at: number }; was?: { side: number; paint: Paint };  // the part that comes off the screen; where the phone stood before, and on what colour
};
export type FilmProps = {
  bpm: number; beat: number; fps: number; durationInFrames: number; lang: string; seed: number; pattern: string; texture: string; paints: Paint[]; shots: Shot[];
  type: { display: string; weight: number; body: string; track: number; lead: number; upper?: boolean | null };
};

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const SNAP = Easing.bezier(0.16, 1, 0.3, 1), GLIDE = Easing.bezier(0.65, 0, 0.35, 1), BACK = Easing.bezier(0.34, 1.56, 0.64, 1), LEAVE = Easing.bezier(0.5, 0, 0.9, 0.4);
const run = (f: number, a: number, b: number, e = SNAP) => interpolate(f, [a, Math.max(a + 0.01, b)], [0, 1], { ...CLAMP, easing: e });
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const rnd = (seed: number, i: number) => { const x = Math.sin(seed * 0.013 + i * 78.233) * 43758.5453; return x - Math.floor(x); };

type Ctx = { W: number; H: number; u: number; tall: boolean; wide: boolean; film: FilmProps; p: ProductProps };

/* ---------- type that fits: measured, never guessed ---------- */
let ruler: CanvasRenderingContext2D | null = null;
const face = (family: string) => `"${family}", "DM Sans", "Zen Kaku Gothic New", sans-serif`;
const widthOf = (text: string, size: number, family: string, weight: number, track: number) => {
  ruler ??= document.createElement("canvas").getContext("2d");
  if (!ruler) return text.length * size * 0.6;
  ruler.font = `${weight} ${size}px ${face(family)}`;
  return ruler.measureText(text).width + text.length * track * size;
};
const fit = (lines: string[], c: Ctx, w: number, h: number, most: number) => {
  const { display, weight, track, lead } = c.film.type;
  const widest = Math.max(1, ...lines.map((t) => widthOf(t, 100, display, weight, track)));
  return Math.min(most, (w / widest) * 100 * 0.97, h / (lines.length * lead + 0.12));
};
const cased = (lines: string[], c: Ctx) => (c.film.type.upper ? lines.map((t) => t.toUpperCase()) : lines);

/* ---------- words ---------- */
const Words: React.FC<{ c: Ctx; lines: string[]; how: string; asIs?: boolean /* a name keeps its own capitals */; f: number; w: number; h: number; most: number; paint: Paint; align?: "left" | "center"; pace?: number; even?: boolean }> = ({ c, lines: raw, how, f, w, h, most, paint, align = "center", pace, even, asIs }) => {
  const lines = asIs ? raw : cased(raw, c);
  const tabbed = how === "tabs" || how === "mark";
  const size = fit(lines, c, tabbed ? w * 0.93 : w, tabbed ? h * 0.86 : h, most);
  const { display, weight, track, lead } = c.film.type;
  const step = pace ?? c.film.beat;
  const base: React.CSSProperties = { fontFamily: face(display), fontWeight: weight, fontSize: size, letterSpacing: `${track}em`, lineHeight: lead, whiteSpace: "pre", color: paint.ink };
  const sideways = align === "center" ? "center" : "flex-start";
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: sideways, gap: tabbed ? size * 0.1 : 0 }}>
      {lines.map((line, i) => {
        const at = i * step * 0.5 + 1;
        if (how === "slam") {
          const t = run(f, at, at + 7), big = 1 + (1 - t) * 0.7;
          return <div key={i} style={{ ...base, opacity: f >= at ? 1 : 0, transform: `scale(${big}) rotate(${(1 - t) * (i % 2 ? 3 : -3)}deg)`, transformOrigin: align === "center" ? "50% 60%" : "0 60%" }}>{line}</div>;
        }
        if (tabbed) {
          // Words on their own strip of colour: they read over any picture.
          const t = run(f, at, at + 11), word = run(f, at + 4, at + 14);
          const tilt = how === "tabs" ? (rnd(c.film.seed, i + lines.length) - 0.5) * 5 : 0;
          const on = i % 2 && !even ? { bg: paint.ink, ink: paint.bg } : { bg: paint.bg, ink: paint.ink };
          return (
            <div key={i} style={{ ...base, color: on.ink, background: on.bg, padding: `${size * 0.05}px ${size * 0.22}px ${size * 0.09}px`, marginTop: i ? -size * 0.06 : 0,
              clipPath: how === "mark" ? `inset(0 ${((1 - t) * 100).toFixed(2)}% 0 0)` : undefined, opacity: f >= at ? 1 : 0,
              transform: how === "tabs" ? `translateY(${(1 - t) * size * 0.9}px) rotate(${tilt + (1 - t) * 9}deg)` : undefined, boxShadow: how === "tabs" ? `0 ${size * 0.05}px ${size * 0.16}px rgba(0,0,0,0.22)` : undefined }}>
              <span style={{ opacity: how === "mark" ? word : 1 }}>{line}</span>
            </div>
          );
        }
        if (how === "wave") {
          return (
            <div key={i} style={base}>{[...line].map((ch, k) => {
              const t = run(f, at + k * 0.7, at + k * 0.7 + 15, BACK);
              return <span key={k} style={{ display: "inline-block", transform: `translateY(${(1 - t) * size * 0.8}px) rotate(${(1 - t) * (k % 2 ? 24 : -24)}deg)`, opacity: Math.min(1, t * 2) }}>{ch === " " ? "\u00a0" : ch}</span>;
            })}</div>
          );
        }
        if (how === "keys") {
          const n = Math.floor(interpolate(f, [at, at + Math.min(step * 1.4, line.length * 1.3)], [0, line.length], CLAMP));
          const typing = n < line.length && f >= at;
          return <div key={i} style={base}><span>{line.slice(0, n)}</span><span style={{ opacity: typing || (i === lines.length - 1 && f % 20 < 11) ? 1 : 0, color: paint.mate }}>▌</span><span style={{ opacity: 0 }}>{line.slice(n)}</span></div>;
        }
        const t = run(f, at, at + 16);  // rise: out of its own line
        return <div key={i} style={{ ...base, overflow: "hidden", paddingBottom: size * 0.12, marginBottom: -size * 0.12 }}><div style={{ transform: `translateY(${(1 - t) * 112}%) rotate(${(1 - t) * 4}deg)`, transformOrigin: "0 100%" }}>{line}</div></div>;
      })}
    </div>
  );
};

/* ---------- a part of a picture, filling a box ---------- */
const Part: React.FC<{ pic: Pic; w: number; h: number; x?: number; y?: number; k?: number }> = ({ pic, w, h, x = 0, y = 0, k }) => {
  // k: how wide the whole crop is drawn (px); the box shows it from (x, y).
  const f = useCurrentFrame();
  const cw = k ?? Math.max(w, (h * pic.crop.w * pic.w) / (pic.crop.h * pic.h));
  const full = cw / pic.crop.w, tall = (full * pic.h) / pic.w;
  const left = -pic.crop.x * full - x - (k ? 0 : (cw - w) / 2), top = -pic.crop.y * tall - y;
  const style: React.CSSProperties = { position: "absolute", left, top, width: full, height: tall, display: "block", maxWidth: "none" };
  const film = pic.clip ? <OffthreadVideo src={staticFile(pic.src)} muted style={style} startFrom={pic.start || 0} playbackRate={pic.rate || 1} /> : null;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: w, height: h, overflow: "hidden" }}>
      {pic.clip ? (f < pic.clip ? film : <Freeze frame={Math.max(0, pic.clip - 1)}>{film}</Freeze>) : <Img src={staticFile(pic.src)} style={style} />}
    </div>
  );
};

/* The camera over one picture: it lands on each key fast, then keeps drifting, so nothing on screen is ever still. */
const Close: React.FC<{ c: Ctx; pic: Pic; cam: Key[]; f: number; dur: number; anchor: number }> = ({ c, pic, cam, f, dur, anchor }) => {
  const { W, H } = c;
  const aspect = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);
  const cover = Math.max(W, H * aspect);
  const sharp = pic.crop.w * pic.w * 2.1;  // past this a screenshot turns to mush
  const view = (key: Key) => {
    const r = { x: (key.rect.x - pic.crop.x) / pic.crop.w, y: (key.rect.y - pic.crop.y) / pic.crop.h, w: key.rect.w / pic.crop.w, h: key.rect.h / pic.crop.h };
    const k = Math.min(Math.max(cover * 1.02, Math.min((W * 1.06) / r.w, (H * 0.62 * aspect) / r.h) * key.z), Math.max(cover * 1.02, sharp));
    return { k, cx: r.x + r.w / 2, cy: r.y + r.h / 2 };
  };
  let now = view(cam[0]);
  const first = run(f, 0, 16);
  now = { ...now, k: now.k * lerp(1.16, 1, first) };
  let since = 0;
  for (const key of cam.slice(1)) {
    const t = run(f, key.at, key.at + 15, GLIDE), to = view(key);
    now = { k: now.k * Math.pow(to.k / now.k, t), cx: lerp(now.cx, to.cx, t), cy: lerp(now.cy, to.cy, t) };
    if (f >= key.at) since = key.at;
  }
  const k = now.k * (1 + 0.055 * ((f - since) / Math.max(1, dur - since)));
  const tall = k / aspect;
  const x = Math.min(Math.max(now.cx * k - W / 2, 0), Math.max(0, k - W)), y = Math.min(Math.max(now.cy * tall - H * anchor, 0), Math.max(0, tall - H));
  return <Part pic={pic} w={W} h={H} x={x} y={y} k={k} />;
};

/* ---------- grounds and textures ---------- */
const Ground: React.FC<{ c: Ctx; paint: Paint; f: number; at?: { x: number; y: number }; loud?: boolean; under?: boolean /* words lie on it */ }> = ({ c, paint, f, at = { x: 0.5, y: 0.62 }, loud, under }) => {
  const { W, H, u, film } = c;
  // Loud is lively, not harsh: a pattern in full black on white shouts over what stands on it.
  const strong = Math.abs(lumin(loud ? paint.wash || paint.mate : paint.mate) - lumin(paint.bg));
  const ink = loud ? paint.wash || paint.mate : paint.mate, a = loud ? Math.min(0.95, 0.42 / Math.max(0.3, strong)) : 0.16;
  const cx = at.x * W, cy = at.y * H, far = Math.hypot(W, H);
  const grow = run(f, 0, 20);
  let art: React.ReactNode = null;
  if (film.pattern === "rays") {
    const n = 14;
    art = <g transform={`translate(${cx} ${cy}) rotate(${f * 0.35})`}>{Array.from({ length: n }, (_, i) => {
      const t = (i / n) * Math.PI * 2, s = (Math.PI / n) * grow;
      return <path key={i} d={`M0 0L${Math.cos(t) * far} ${Math.sin(t) * far}L${Math.cos(t + s) * far} ${Math.sin(t + s) * far}Z`} fill={ink} opacity={a} />;
    })}</g>;
  } else if (film.pattern === "rings") {
    art = Array.from({ length: 6 }, (_, i) => <circle key={i} cx={cx} cy={cy} r={((i * 170 + f * 2.2) % 1020) * u * grow} fill="none" stroke={ink} strokeWidth={u * (loud ? 34 : 16)} opacity={a * (1 - ((i * 170 + f * 2.2) % 1020) / 1100)} />);
  } else if (film.pattern === "stripes") {
    const s = 96 * u;
    art = <g transform={`rotate(-24 ${W / 2} ${H / 2})`}>{Array.from({ length: Math.ceil((far * 1.4) / (s * 2)) + 2 }, (_, i) => <rect key={i} x={-far * 0.25} y={-far * 0.25 + i * s * 2 + ((f * 1.3 * u) % (s * 2))} width={far * 1.6} height={s * grow} fill={ink} opacity={a} />)}</g>;
  } else if (film.pattern === "dots") {
    const s = 88 * u;
    art = <><defs><pattern id={`dots-${paint.bg.slice(1)}`} width={s} height={s} patternUnits="userSpaceOnUse" patternTransform={`rotate(18) translate(${f * 0.8 * u} 0)`}><circle cx={s / 2} cy={s / 2} r={s * (loud ? 0.26 : 0.15) * grow} fill={ink} /></pattern></defs><rect width={W} height={H} fill={`url(#dots-${paint.bg.slice(1)})`} opacity={loud ? a : 0.3} /></>;
  } else if (film.pattern === "disc") {
    const r = Math.min(W, H) * 0.47;  // beside words, all of it stands clear of their column (zones, wide)
    art = <circle cx={c.wide && at.x > 0.6 ? Math.max(cx, W * 0.545 + r) : cx} cy={cy} r={r * grow} fill={ink} opacity={under ? 0.13 : 0.95} />;
  } else if (film.pattern === "grid") {
    const s = 108 * u;
    art = <><defs><pattern id="grid" width={s} height={s} patternUnits="userSpaceOnUse" patternTransform={`translate(0 ${-f * 1.1 * u})`}><path d={`M${s} 0H0V${s}`} fill="none" stroke={paint.ink} strokeWidth={2 * u} /></pattern></defs><rect width={W} height={H} fill="url(#grid)" opacity={0.2 * grow} /></>;
  }
  return <AbsoluteFill style={{ background: paint.bg }}>{art ? <svg width={W} height={H} style={{ position: "absolute" }}>{art}</svg> : null}</AbsoluteFill>;
};

const Texture: React.FC<{ c: Ctx }> = ({ c }) => {
  const f = useCurrentFrame();
  const { W, H, u, film } = c;
  if (film.texture === "grain") {
    return (
      <svg width={W} height={H} style={{ position: "absolute", mixBlendMode: "overlay", opacity: 0.34 }}>
        <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency={0.8 / u} numOctaves={2} seed={Math.floor(f / 2) % 50} stitchTiles="stitch" /><feColorMatrix type="saturate" values="0" /><feComponentTransfer><feFuncA type="linear" slope="0" intercept="1" /></feComponentTransfer></filter>
        <rect width={W} height={H} filter="url(#grain)" />
      </svg>
    );
  }
  if (film.texture === "halftone") {
    const s = 9 * u;
    return <AbsoluteFill style={{ backgroundImage: `radial-gradient(circle, rgba(0,0,0,0.9) 0 ${s * 0.22}px, transparent ${s * 0.3}px)`, backgroundSize: `${s}px ${s}px`, transform: "rotate(18deg) scale(1.6)", mixBlendMode: "soft-light", opacity: 0.5 }} />;
  }
  if (film.texture === "scan") return <AbsoluteFill style={{ backgroundImage: `repeating-linear-gradient(0deg, rgba(0,0,0,0.5) 0 ${2 * u}px, transparent ${2 * u}px ${6 * u}px)`, mixBlendMode: "soft-light", opacity: 0.55 }} />;
  return null;
};

/* ---------- the phone: plain, big, in the film's own dark ---------- */
const Phone: React.FC<{ c: Ctx; pic: Pic; w: number; ink: string; children?: React.ReactNode; scroll?: number }> = ({ c, pic, w, ink, children, scroll = 0 }) => {
  const pad = w * 0.026, inner = w - pad * 2, soft = pic.crop.w * pic.w > pic.crop.h * pic.h ? 0.045 : 0.115;  // a computer's screen has tighter corners than a phone
  const tall = (inner * pic.crop.h * pic.h) / (pic.crop.w * pic.w);
  const h = Math.min(tall, inner * 2.25);
  return (
    <div style={{ position: "relative", width: w, height: h + pad * 2, borderRadius: w * soft, background: ink, boxShadow: `0 ${w * 0.09}px ${w * 0.2}px rgba(0,0,0,0.36), 0 ${w * 0.015}px ${w * 0.03}px rgba(0,0,0,0.3)` }}>
      <div style={{ position: "absolute", left: pad, top: pad, width: inner, height: h, borderRadius: w * (soft - 0.023), overflow: "hidden" }}>
        <Part pic={pic} w={inner} h={h} k={inner} y={(tall - h) * scroll} />
      </div>
      <div style={{ position: "absolute", left: pad, top: pad }}>{children}</div>
      <div style={{ position: "absolute", inset: 0, borderRadius: w * soft, boxShadow: `inset 0 0 0 ${Math.max(1, c.u * 1.5)}px rgba(255,255,255,0.14)` }} />
    </div>
  );
};

const Cut: React.FC<{ pic: Pic; w: number; round?: number; edge?: string }> = ({ pic, w, round = 0.035, edge }) => {
  const h = (w * pic.crop.h * pic.h) / (pic.crop.w * pic.w);
  return <div style={{ position: "relative", width: w, height: h, borderRadius: w * round, overflow: "hidden", boxShadow: `0 ${w * 0.05}px ${w * 0.13}px rgba(0,0,0,0.38), 0 ${w * 0.01}px ${w * 0.02}px rgba(0,0,0,0.3)${edge ? `, 0 0 0 ${w * 0.018}px ${edge}` : ""}` }}><Part pic={pic} w={w} h={h} k={w} /></div>;
};

/* A finger's press: the dot comes in, presses, and a ring runs out from it. */
const Tap: React.FC<{ f: number; x: number; y: number; r: number; ink: string }> = ({ f, x, y, r, ink }) => {
  if (f < -10 || f > 16) return null;
  const come = run(f, -10, 0), ring = run(f, 3, 16);
  return <>
    <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", background: "rgba(255,255,255,0.82)", border: `${r * 0.09}px solid ${ink}`, opacity: come * (1 - run(f, 10, 16)), transform: `translate(${(1 - come) * r * 3}px, ${(1 - come) * r * 4}px) scale(${f > 1 && f < 7 ? 0.8 : 1})` }} />
    <div style={{ position: "absolute", left: x - r, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%", border: `${r * 0.12}px solid #fff`, opacity: f > 3 ? 1 - ring : 0, transform: `scale(${1 + ring * 1.8})` }} />
  </>;
};

/* Where words and the picture go, per shape. Tall: inside the networks' own safe zone (shared/spec.json 9x16). */
const zones = (c: Ctx) => {
  const { W, H, tall, wide } = c;
  if (wide) return { words: { x: W * 0.055, y: H * 0.1, w: W * 0.47, h: H * 0.8 }, show: { x: W * 0.74, y: H * 0.5, w: W * 0.42, h: H * 0.84 }, align: "left" as const, top: W * 0.1 };
  if (tall) return { words: { x: W * 0.07, y: H * 0.125, w: W * 0.86, h: H * 0.2 }, show: { x: W * 0.5, y: H * 0.6, w: W * 0.88, h: H * 0.42 }, align: "center" as const, top: W * 0.15 };
  return { words: { x: W * 0.07, y: H * 0.06, w: W * 0.86, h: H * 0.24 }, show: { x: W * 0.5, y: H * 0.65, w: W * 0.8, h: H * 0.56 }, align: "center" as const, top: W * 0.115 };
};

const Heading: React.FC<{ c: Ctx; s: Shot; f: number; paint?: Paint /* its own strip on a loud ground */ }> = ({ c, s, f, paint }) => {
  const z = zones(c);
  if (!s.lines.length) return null;
  return <div style={{ position: "absolute", left: z.words.x, top: z.words.y, width: z.words.w, height: z.words.h, display: "flex", alignItems: "center", justifyContent: z.align === "center" ? "center" : "flex-start" }}>
    <Words c={c} lines={s.lines} how={s.how} f={f} w={z.words.w} h={z.words.h} most={z.top} paint={paint || s.paint} align={z.align} even={!!paint} /></div>;
};

/* ---------- the app in use: the pointer goes to a control, presses or types, and the screen changes ---------- */
const HAND = "M9 2.2c-1 0-1.7.8-1.7 1.8v9.2l-1.5-1.4c-.8-.7-2-.6-2.6.2-.6.7-.5 1.6.1 2.3l4.3 5.2c1 1.2 2.4 1.9 4 1.9h1.6c3 0 5.3-2.4 5.3-5.3v-4.3c0-.9-.7-1.6-1.6-1.6-.4 0-.8.1-1.1.4-.2-.7-.8-1.2-1.5-1.2-.5 0-.9.2-1.2.5-.3-.6-.8-1-1.5-1-.3 0-.6.1-.9.2V4c0-1-.7-1.8-1.7-1.8Z";
const ARROW = "M4 2.5v17.2l4.4-4.1 2.8 6.1 2.9-1.3-2.8-6 6-.6L4 2.5Z";

const Demo: React.FC<{ c: Ctx; s: Shot; f: number }> = ({ c, s, f }) => {
  const { W, H, u, tall, wide, film } = c;
  const pics = s.pics || [], pic = pics[0], after = pics[1], act = s.act, paint = s.paint;
  const lying = pic.w > pic.h * 1.1;
  // A nearly square screen in a tall film gets a glass of its own shape: blown up to the usual height, it lost its first letters on the left.
  const flat = Math.min(pic.w / pic.h, after ? after.w / after.h : Infinity), low = lying && flat < 1.6 ? Math.min(H * 0.48, (W * 0.93) / flat) : H * 0.48;
  // The glass: a phone's screen fills it from side to side and the camera goes up and down in it.
  const roomy = wide && !lying, side = s.side || 1, glide = s.was ? run(f, 0, 18, GLIDE) : 1;
  const seat = (to: number) => W * (to > 0 ? 0.585 : 0.055);
  const box = roomy ? { x: lerp(seat(s.was?.side ?? side), seat(side), glide), y: H * 0.07, w: W * 0.36, h: H * 1.02 } : tall ? (lying ? { x: W * 0.035, y: H * 0.29 + (H * 0.48 - low) / 2, w: W * 0.93, h: low } : { x: W * 0.105, y: H * 0.25, w: W * 0.79, h: H * 0.535 })
    : wide ? (lying ? { x: W * 0.335, y: H * 0.09, w: W * 0.635, h: H * 0.8 } : { x: W * 0.565, y: H * 0.055, w: W * 0.33, h: H * 0.89 })
      : lying ? { x: W * 0.04, y: H * 0.27, w: W * 0.92, h: H * 0.58 } : { x: W * 0.2, y: H * 0.245, w: W * 0.6, h: H * 0.615 };
  const edge = Math.max(4, Math.min(W, H) * (lying ? 0.007 : 0.011)), round = Math.min(W, H) * (lying ? 0.018 : 0.045);
  const view = (p: Pic, r: Rect) => {
    const cover = Math.max(box.w, (box.h * p.w) / p.h), a = p.w / p.h;
    // Close enough to read, never so close that the screen turns soft or the rest of it is lost.
    const near = Math.min((box.w * 0.9) / r.w, (box.h * 0.6 * a) / r.h, cover * (lying ? 1.8 : 1.25), Math.max(cover, p.w * 1.7));
    const k = Math.max(cover, roomy || (r.w > 0.98 && r.h > 0.98) ? cover : near), high = k / a;  // beside words the screen keeps its full width: a lifted part does the reading
    return { k, x: r.w > 0.98 ? 0 : Math.min(Math.max((r.x + r.w / 2) * k - box.w / 2, 0), k - box.w), y: Math.min(Math.max((r.y + r.h / 2) * high - box.h * (roomy ? 0.44 : 0.46), 0), Math.max(0, high - box.h)) };
  };
  const cam = s.cam || [], turned = act && after ? act.at + act.len + 4 : Infinity;
  const shown = (p: Pic, at: number) => {
    // A whole screen that does not fit the glass (a computer's, in a tall film) starts where the camera is going, or at
    // its left edge, where an app begins; never in its empty middle.
    let now = view(p, cam[0].rect);
    if (cam[0].rect.w > 0.98) {
      const next = cam.find((key) => key.rect.w <= 0.98)?.rect;
      now = { ...now, x: Math.min(Math.max(next ? (next.x + next.w / 2) * now.k - box.w / 2 : 0, 0), now.k - box.w) };
    }
    for (const key of cam.slice(1)) {
      const t = run(at, key.at, key.at + 22, GLIDE), to = view(p, key.rect);
      now = { k: lerp(now.k, to.k, t), x: lerp(now.x, to.x, t), y: lerp(now.y, to.y, t) };
    }
    return now;
  };
  const v = shown(pic, f), high = (v.k * pic.h) / pic.w;
  const turn = after ? run(f, turned, turned + 9, GLIDE) : 0;
  const first = s.from === 0;  // the first frame is the cover in a feed: the app and its words are there from the start
  const rise = s.enter && !first ? run(f, 0, 20) : 1, slide = s.prev && !s.enter ? run(f, 0, 14, GLIDE) : 1;
  const old = s.prev && slide < 1 ? view(s.prev.pic, s.prev.rect) : null;
  // Where the control is on the frame, now that the camera moved.
  const spot = act ? { x: act.rect.x * v.k - v.x, y: act.rect.y * high - v.y, w: act.rect.w * v.k, h: act.rect.h * high } : null;
  const typed = act?.kind === "type" ? interpolate(f, [act.at + 5, act.at + 5 + act.len], [0, 1], CLAMP) : 0, stepped = Math.floor(typed * 14) / 14;
  const press = act ? Math.max(0, 1 - Math.abs(f - act.at - 2) / 4) : 0;
  const come = act ? run(f, act.at - 22, act.at - 3, GLIDE) : 0, gone = act ? run(f, act.at + act.len + 12, act.at + act.len + 22) : 0;
  const size = Math.min(W, H) * (lying ? 0.052 : 0.1);
  const px = spot ? lerp(box.w * 0.86, spot.x + spot.w * (act?.kind === "type" ? 0.12 : 0.5), come) : 0, py = spot ? lerp(box.h * 1.05, spot.y + spot.h * 0.5, come) : 0;
  const dark = lumin(paint.bg) < 0.05 ? "#4b4957" : "#15131b";
  const flood = s.was ? run(f, 0, 16, GLIDE) : 1;
  // It swings as it crosses, then leans a little toward the words and keeps drifting.
  const turnY = roomy ? lerp((s.was?.side ?? side) * -9, side * -9, glide) + Math.sin(Math.PI * glide) * (s.was ? side * 16 : 0) + side * (4 * f) / Math.max(1, s.dur) + (1 - rise) * side * -24 : 0;
  const off = s.lift && !pic.clip ? run(f, s.lift.at, s.lift.at + 15, BACK) * (1 - run(f, s.dur - 9, s.dur - 1, GLIDE)) : 0;
  const strip = roomy && (s.how === "tabs" || s.how === "mark") ? { ...paint, bg: paint.mate, ink: paint.onMate } : paint;  // a strip in the ground's own colour is no strip
  const z = tall ? { x: W * 0.07, y: H * 0.105, w: W * 0.86, h: H * (lying ? 0.18 : 0.135) } : wide ? (lying ? { x: W * 0.045, y: H * 0.16, w: W * 0.245, h: H * 0.44 } : { x: W * (side > 0 ? 0.06 : 0.475), y: H * 0.1, w: W * 0.465, h: H * 0.52 }) : { x: W * 0.06, y: H * 0.05, w: W * 0.88, h: H * 0.17 };
  const align = wide ? "left" as const : "center" as const, chip = Math.min(W, H) * 0.062;
  return (
    <AbsoluteFill>
      {s.was && glide < 1 ? <Ground c={c} paint={s.was.paint} f={60 + s.from} at={{ x: (box.x + box.w / 2) / W, y: 0.5 }} /> : null}
      {/* The new colour runs out from behind the phone. */}
      <AbsoluteFill style={s.was && flood < 1 ? { clipPath: `circle(${(flood * 120).toFixed(2)}% at ${(((box.x + box.w / 2) / W) * 100).toFixed(2)}% 50%)` } : undefined}>
        <Ground c={c} paint={paint} f={f + (s.enter ? 0 : 60) + s.from} at={{ x: (box.x + box.w / 2) / W, y: roomy ? 0.5 : (box.y + box.h / 2) / H }} />
        <AbsoluteFill style={{ background: paint.bg, opacity: roomy ? 0.25 : 0.45 }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: box.x, top: box.y + (1 - rise) * H * 0.7, width: box.w, height: box.h, ...(turnY ? { transform: `perspective(${W * 1.1}px) rotateY(${turnY.toFixed(3)}deg) rotateZ(${(side * -1.2).toFixed(2)}deg)` } : {}) }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: box.w, height: box.h, borderRadius: round, overflow: "hidden", background: "#fff", boxShadow: `0 0 0 ${edge}px ${dark}, 0 ${edge * 5}px ${edge * 14}px rgba(0,0,0,0.38)` }}>
          {old && s.prev ? <div style={{ position: "absolute", inset: 0, transform: `translateX(${-slide * 34}%)` }}><Freeze frame={s.prev.end || 0 /* a recording stays where it stopped */}><Part pic={s.prev.pic} w={box.w} h={box.h} k={old.k} x={old.x} y={old.y} /></Freeze><div style={{ position: "absolute", inset: 0, background: "#000", opacity: slide * 0.35 }} /></div> : null}
          <div style={{ position: "absolute", inset: 0, transform: slide < 1 ? `translateX(${(1 - slide) * 100}%)` : undefined }}>
            <Part pic={pic} w={box.w} h={box.h} k={v.k} x={v.x} y={v.y} />
            {/* Typing: the next screen's own letters, uncovered from the left. */}
            {after && spot && act?.kind === "type" && f > act.at ? <>
              <div style={{ position: "absolute", inset: 0, clipPath: `polygon(${spot.x}px ${spot.y}px, ${spot.x + spot.w * stepped}px ${spot.y}px, ${spot.x + spot.w * stepped}px ${spot.y + spot.h}px, ${spot.x}px ${spot.y + spot.h}px)` }}><Part pic={after} w={box.w} h={box.h} {...(() => { const q = shown(after, f); return { k: q.k, x: q.x, y: q.y }; })()} /></div>
              {typed < 1 ? <div style={{ position: "absolute", left: spot.x + spot.w * stepped, top: spot.y + spot.h * 0.18, width: Math.max(2, 4 * u), height: spot.h * 0.64, background: paint.mate, opacity: f % 12 < 8 ? 1 : 0.2 }} /> : null}
            </> : null}
            {after && turn > 0 ? (() => { const q = shown(after, f); return <div style={{ position: "absolute", inset: 0, opacity: turn }}><Part pic={after} w={box.w} h={box.h} k={q.k} x={q.x} y={q.y} /></div>; })() : null}
            {spot && act ? <>
              <div style={{ position: "absolute", left: spot.x - 6 * u, top: spot.y - 6 * u, width: spot.w + 12 * u, height: spot.h + 12 * u, borderRadius: 14 * u, boxShadow: `0 0 0 ${5 * u}px ${paint.mate}`, opacity: run(f, act.at - 12, act.at - 4) * (1 - run(f, act.at + act.len + 4, act.at + act.len + 12)), transform: `scale(${1 - press * 0.03})` }} />
              <div style={{ position: "absolute", left: px - size, top: py - size, width: size * 2, height: size * 2, borderRadius: "50%", border: `${5 * u}px solid ${paint.mate}`, opacity: f > act.at + 2 ? 1 - run(f, act.at + 2, act.at + 16) : 0, transform: `scale(${0.3 + run(f, act.at + 2, act.at + 16) * 0.9})` }} />
              <svg viewBox="0 0 24 24" width={size} height={size} style={{ position: "absolute", left: px - size * (lying ? 0.17 : 0.37), top: py - size * (lying ? 0.1 : 0.09), opacity: come > 0.02 ? 1 - gone : 0, transform: `scale(${1 - press * 0.14})`, transformOrigin: "30% 10%", filter: `drop-shadow(0 ${4 * u}px ${7 * u}px rgba(0,0,0,0.4))` }}><path d={lying ? ARROW : HAND} fill="#fff" stroke="#17151d" strokeWidth={1.3} strokeLinejoin="round" /></svg>
            </> : null}
          </div>
        </div>
        {off > 0 && s.lift ? (() => {
          // The part that matters, off the screen and large enough to read on a small phone.
          const from = after || pic, q = shown(from, f), r = s.lift.rect, w = r.w * q.k, h = (r.h * q.k * from.h) / from.w;
          const big = Math.min(1.6, Math.min(box.w * 1.14, W * 0.96) / w, (H * 0.66) / h), cx = r.x * q.k - q.x + w / 2, cy = (r.y * q.k * from.h) / from.w - q.y + h / 2;
          const to = { x: box.w / 2, y: Math.min(Math.max(cy, (h * big) / 2), H * 0.88 - (h * big) / 2) };
          return <div style={{ position: "absolute", left: lerp(cx, to.x, off) - w / 2, top: lerp(cy, to.y, off) - h / 2, width: w, transform: `scale(${lerp(1, big, off)}) rotate(${(side * -1.6 * off).toFixed(2)}deg) translateY(${(Math.sin(f / 15) * 3 * u * off).toFixed(2)}px)` }}>
            <Cut pic={{ ...from, crop: r, clip: undefined }} w={w} edge={paint.mate} /></div>;
        })() : null}
      </div>
      <div style={{ position: "absolute", left: z.x, top: z.y, width: z.w, height: z.h, display: "flex", flexDirection: wide ? "column" : "row", gap: chip * 0.4, alignItems: wide ? "flex-start" : "center", justifyContent: wide ? "flex-end" : "center" }}>
        {s.step ? <div style={{ flex: "none", width: chip * 1.25, height: chip * 1.25, borderRadius: "50%", background: paint.mate, color: paint.onMate, display: "grid", placeItems: "center", fontFamily: face(film.type.body), fontWeight: 800, fontSize: chip * 0.72, transform: `scale(${run(f, 0, 12, BACK)})` }}>{s.step}</div> : null}
        <Words c={c} lines={s.lines} how={s.how === "slam" || s.how === "keys" ? "rise" : s.how} f={first ? f + 40 : s.was ? f - 10 : f /* once the phone has left their place */} w={z.w - (s.step && !wide ? chip * 1.7 : 0)} h={z.h - (s.step && wide ? chip * 1.7 : 0)} most={W * (tall ? 0.088 : wide ? (lying ? 0.042 : 0.078) : 0.075)} paint={strip} align={align} />
      </div>
    </AbsoluteFill>
  );
};

/* What the voice says, small, under the picture: most people watch without sound. */
const Subs: React.FC<{ c: Ctx; s: Shot }> = ({ c, s }) => {
  const f = useCurrentFrame(), { W, H, tall, wide } = c;
  const now = (s.sub || []).find((x) => f >= x.at && f < x.to);
  if (!now) return null;
  const demo = s.stage === "demo", side = demo && wide, narrow = side && (s.pics?.[0].w || 0) > (s.pics?.[0].h || 0) * 1.1;
  const size = W * (tall ? 0.04 : wide ? (narrow ? 0.0165 : side ? 0.0235 : 0.021) : 0.034), at = side && !narrow ? ((s.side || 1) > 0 ? 0.06 : 0.475) : 0.045;
  return (
    <div style={{ position: "absolute", left: side ? W * at : W * 0.05, width: side ? (narrow ? W * 0.265 : W * 0.465) : W * 0.9, ...(side ? { top: H * (narrow ? 0.66 : 0.68) } : { bottom: H * (tall ? 0.165 : 0.045) }), display: "flex", justifyContent: side ? "flex-start" : "center" }}>
      <div lang={c.film.lang} style={{ padding: `${size * 0.32}px ${size * 0.62}px`, borderRadius: size * 0.4, background: "rgba(14,13,18,0.82)", color: "#fff", fontFamily: face(c.film.type.body), fontWeight: 600, fontSize: size, lineHeight: 1.35, textAlign: side ? "left" : "center", textWrap: "balance", wordBreak: "auto-phrase" as "normal", opacity: run(f, Math.max(now.at, s.was ? 13 : 0), Math.max(now.at, s.was ? 13 : 0) + 4) }}>{now.text}</div>
    </div>
  );
};

/* ---------- the stages ---------- */
const Stage: React.FC<{ c: Ctx; s: Shot }> = ({ c, s }) => {
  const f = useCurrentFrame();
  const { W, H, u, tall, wide, film } = c;
  const z = zones(c);
  const pics = s.pics || [];
  const slow = f / Math.max(1, s.dur);
  const dark = film.paints.reduce((a, b) => (lumin(b.bg) < lumin(a) ? b.bg : a), "#16131c");

  if (s.stage === "macro") {
    const has = s.lines.length > 0;
    return (
      <AbsoluteFill style={{ background: s.paint.bg }}>
        <Close c={c} pic={pics[0]} cam={s.cam || []} f={f} dur={s.dur} anchor={has && !s.big ? (tall ? 0.6 : 0.5) : 0.5} />
        {has && s.big ? (
          <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
            <Words c={c} lines={s.lines} how="tabs" f={f + 3} w={W * 0.88} h={H * 0.3} most={W * (tall ? 0.24 : 0.17)} paint={s.paint} />
          </AbsoluteFill>
        ) : has ? (
          <div style={{ position: "absolute", left: W * 0.07, width: W * 0.86, top: tall ? H * 0.135 : s.high ? H * 0.08 : undefined, bottom: tall || s.high ? undefined : H * 0.08, display: "flex", justifyContent: tall ? "center" : "flex-start" }}>
            <Words c={c} lines={s.lines} how={s.how} f={s.from === 0 && s.high ? f + 40 : f /* the cover in a feed has its words */} w={W * (wide ? 0.6 : 0.86)} h={H * (tall ? 0.2 : 0.3)} most={W * (tall ? 0.115 : wide ? 0.062 : 0.09)} paint={s.paint} align={tall ? "center" : "left"} />
          </div>
        ) : null}
      </AbsoluteFill>
    );
  }

  if (s.stage === "demo") return <Demo c={c} s={s} f={f} />;

  if (s.stage === "hero" || s.stage === "compare") {
    const side = s.side || 1;
    const pop = s.pops?.[0], pic = pics[0], flat = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);  // flat > 1: a computer's screen
    const w = flat > 1 ? Math.min(W * (tall ? 0.92 : wide ? 0.47 : 0.84), z.show.h * 1.06 * flat) : tall ? W * 0.8 : wide ? W * 0.31 : W * 0.56;
    const t = run(f, 0, 22), top = flat > 1 && !tall ? z.show.y - w / flat / 2 : tall ? H * 0.375 : wide ? H * 0.12 : H * 0.36;
    const pad = w * 0.026, inner = w - pad * 2;
    const lift = pop ? run(f, pop.at, pop.at + 14, BACK) : 0;
    const wipe = s.stage === "compare" ? run(f, s.dur * 0.36, s.dur * 0.58, GLIDE) : 1;
    let piece: React.ReactNode = null;
    if (pop && f >= pop.at) {
      const r = { x: (pop.rect.x - pic.crop.x) / pic.crop.w, y: (pop.rect.y - pic.crop.y) / pic.crop.h, w: pop.rect.w / pic.crop.w, h: pop.rect.h / pic.crop.h };
      const ph = (inner * pic.crop.h * pic.h) / (pic.crop.w * pic.w);
      const big = Math.min(flat > 1 ? 1.8 : tall ? 1.42 : 1.3, (tall ? W * 0.95 : w * (flat > 1 ? 1.02 : 1.5)) / (r.w * inner));
      // Lifted to where the eye already is: the middle of the picture, never past the foot of the frame.
      const seat = Math.min(r.y * ph, (tall ? H * 0.8 : H * 0.9) - top - r.h * ph * big);
      piece = (
        <div style={{ position: "absolute", left: lerp(r.x * inner, inner / 2 - (r.w * inner) / 2, lift), top: lerp(r.y * ph, Math.max(ph * 0.05, seat), lift), width: r.w * inner, transform: `translateZ(${lift * 90 * u}px) scale(${lerp(1, big, lift)}) rotate(${pop.tilt * lift}deg)` }}>
          <div style={{ transform: `translateY(${Math.sin((f - pop.at) / 13) * 5 * u}px) scale(${pop.tap ? 1 - 0.07 * Math.max(0, 1 - Math.abs(f - pop.tap - 3) / 4) : 1})` }}><Cut pic={{ ...pic, crop: pop.rect }} w={r.w * inner} edge={s.paint.mate} /></div>
          {pop.tap ? <Tap f={f - pop.tap} x={r.w * inner * 0.72} y={(r.w * inner * pop.rect.h * pic.h) / (pop.rect.w * pic.w) / 2} r={w * 0.075} ink={dark} /> : null}
        </div>
      );
    }
    return (
      <AbsoluteFill>
        <Ground c={c} paint={s.paint} f={f} at={{ x: z.show.x / W, y: tall ? 0.66 : 0.55 }} />
        <div style={{ position: "absolute", left: z.show.x - w / 2, top, width: w, perspective: W * 1.6 }}>
          <div style={{ transformStyle: "preserve-3d", transform: `translateY(${(1 - t) * H * 0.55 - slow * 26 * u}px) rotateY(${lerp(side * 34, side * 9, t) - side * slow * 7}deg) rotateX(${lerp(18, 4, t)}deg) rotateZ(${lerp(side * 9, side * -2.5, t)}deg)` }}>
            {s.stage === "compare" && pics[1] ? (
              <div style={{ position: "relative" }}>
                <Phone c={c} pic={pics[1]} w={w} ink={dark} />
                <div style={{ position: "absolute", inset: 0, clipPath: `inset(-10% ${(100 - wipe * 100).toFixed(2)}% -10% -10%)` }}><Phone c={c} pic={pic} w={w} ink={dark} /></div>
                <Label c={c} text={wipe < 0.5 ? c.p.labels.before : c.p.labels.after} paint={s.paint} w={w} />
              </div>
            ) : <Phone c={c} pic={pic} w={w} ink={dark} scroll={pop ? 0 : GLIDE(Math.min(1, slow)) * 0.8}>{piece}</Phone>}
          </div>
        </div>
        <Heading c={c} s={s} f={f} />
      </AbsoluteFill>
    );
  }

  if (s.stage === "piece" || s.stage === "card") {
    const pic = pics[0], a = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);
    // With no words over it the picture has the whole frame. In a quick run of cuts it is simply there: no time to arrive.
    // An upright screen in a wide frame would be a stamp: it comes close and runs past the top and the foot instead.
    const near = wide && a < 0.8;
    const alone = !s.lines.length, w = near ? W * (alone ? 0.44 : 0.36) : alone ? Math.min(W * 0.84, H * 0.8 * a) : Math.min(z.show.w, z.show.h * a), x = alone ? W / 2 : z.show.x, y = near ? H * 0.1 + w / a / 2 - (s.still ? 0 : slow * Math.min(H * 0.3, Math.max(0, w / a - H * 0.86))) : alone ? H / 2 : z.show.y;
    const t = s.still ? 1 : run(f, 0, 15, BACK), turn = s.tilt || -3;
    const beatOn = 1 + 0.035 * Math.max(0, 1 - ((f % film.beat) / film.beat) * 2.4);
    return (
      <AbsoluteFill>
        <Ground c={c} paint={s.paint} f={f + (s.still ? 30 : 0)} loud at={{ x: x / W, y: y / H }} />
        <div style={{ position: "absolute", left: x - w / 2, top: y - w / a / 2, perspective: W * 1.4 }}>
          <div style={{ transform: `scale(${lerp(0.2, 1, t) * (f > 16 ? beatOn : 1)}) rotate(${lerp(turn * 7, turn, t) - slow * turn * 0.9}deg) rotateY(${s.still ? 0 : lerp(50, 0, run(f, 0, 20))}deg)` }}><Cut pic={pic} w={w} edge={s.paint.ink} /></div>
        </div>
        {/* On a loud ground the words get their own strip. */}
        <Heading c={c} s={{ ...s, how: s.how === "tabs" ? "tabs" : "mark" }} f={f} paint={{ ...s.paint, bg: s.paint.ink, ink: s.paint.bg }} />
      </AbsoluteFill>
    );
  }

  if (s.stage === "spread") {
    const n = pics.length;
    return (
      <AbsoluteFill>
        <Ground c={c} paint={s.paint} f={f} at={{ x: z.show.x / W, y: z.show.y / H }} />
        {pics.map((pic, i) => {
          const a = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);
          const w = Math.min(z.show.w * (n > 2 ? 0.74 : 0.86), z.show.h * 0.44 * a), at = s.hits?.[i] || 0;
          const t = run(f, at, at + 16, BACK), col = i % 2 ? 1 : -1, row = n === 1 ? 0 : i / (n - 1) - 0.5;
          const x = z.show.x + col * z.show.w * 0.13, y = z.show.y + row * z.show.h * 0.86;
          return <div key={i} style={{ position: "absolute", left: x - w / 2, top: y - w / a / 2, opacity: f >= at ? 1 : 0, transform: `translate(${(1 - t) * col * W * 0.8}px, ${-slow * (10 + i * 9) * u}px) rotate(${(s.tilt || 3) * col * (0.6 + 0.2 * i) + (1 - t) * col * 28}deg) scale(${lerp(0.7, 1, t)})` }}><Cut pic={pic} w={w} edge={s.paint.ink} /></div>;
        })}
        <Heading c={c} s={s} f={f} />
      </AbsoluteFill>
    );
  }

  if (s.stage === "pile") {
    // Prints thrown on a table, one a beat. The words come last and stay on top.
    const lastHit = s.hits?.[pics.length - 1] || 0;
    const push = 1 + 0.1 * slow;
    return (
      <AbsoluteFill>
        <Ground c={c} paint={s.paint} f={f} at={{ x: 0.5, y: 0.5 }} />
        <AbsoluteFill style={{ transform: `scale(${push}) rotate(${slow * -2.4}deg)` }}>
          {pics.map((pic, i) => {
            const at = s.hits?.[i] || 0, t = run(f, at, at + 9);
            const a = Math.max(0.78, (pic.crop.w * pic.w) / (pic.crop.h * pic.h)), part = a > 1.45;
            const w = Math.min(W * (tall ? (part ? 0.86 : 0.72) : wide ? 0.33 : 0.52), H * (tall ? 0.5 : 0.62) * a), h = w / a;
            const turn = (rnd(film.seed, i * 3 + 1) - 0.5) * 30, px = W * (0.5 + (rnd(film.seed, i * 3 + 2) - 0.5) * (wide ? 0.62 : 0.34)), spot = rnd(film.seed, i * 3 + 3) - 0.5, py = H * (part && !tall ? (i % 2 ? 0.76 : 0.24) + spot * 0.12 : 0.52 + spot * (tall ? 0.46 : 0.3));  // flat parts would hide behind the words
            return (
              <div key={i} style={{ position: "absolute", left: px - w / 2, top: py - h / 2, opacity: f >= at ? 1 : 0, padding: part ? 0 : `${w * 0.045}px ${w * 0.045}px ${w * 0.16}px`, background: part ? undefined : "#fbf8f1",
                transform: `scale(${lerp(1.9, 1, t)}) rotate(${turn + (1 - t) * 26}deg)`, boxShadow: part ? undefined : `0 ${lerp(w * 0.3, w * 0.03, t)}px ${lerp(w * 0.4, w * 0.09, t)}px rgba(0,0,0,${lerp(0.12, 0.36, t)})` }}>
                {part ? <Cut pic={pic} w={w} edge={s.paint.ink} /> : <div style={{ position: "relative", width: w * 0.91, height: h * 0.91, overflow: "hidden" }}><Part pic={pic} w={w * 0.91} h={h * 0.91} /></div>}
              </div>
            );
          })}
        </AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: tall ? "flex-start" : "center", paddingTop: tall ? H * 0.14 : 0 }}>
          <Words c={c} lines={s.lines} how="tabs" f={f + (lastHit > film.beat ? 4 : 0)} w={W * (wide ? 0.62 : 0.88)} h={H * (tall ? 0.24 : 0.4)} most={W * (tall ? 0.15 : wide ? 0.085 : 0.12)} paint={s.paint} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "wall") {
    const cols = tall ? 3 : wide ? 6 : 4, w = (W * (tall ? 1.35 : 1.25)) / cols;
    const t = run(f, 0, 26);
    return (
      <AbsoluteFill style={{ background: s.paint.bg }}>
        <AbsoluteFill style={{ transform: `perspective(${W * 1.8}px) rotateX(${lerp(48, 24, t)}deg) rotateZ(${lerp(-26, -13, t)}deg) scale(${lerp(1.75, 1.22, t) + slow * 0.1})` }}>
          {Array.from({ length: cols }, (_, k) => (
            <div key={k} style={{ position: "absolute", left: (W - cols * w) / 2 + k * w + w * 0.05, top: -H * 0.35 + (k % 2 ? -1 : 1) * (slow - 0.5) * H * 0.4, width: w * 0.9, display: "grid", gap: w * 0.09 }}>
              {Array.from({ length: tall ? 4 : 3 }, (_, r) => {
                const pic = pics[(k * 2 + r * 3 + (k % 2)) % pics.length];
                return <Cut key={r} pic={pic} w={w * 0.9} round={0.09} />;
              })}
            </div>
          ))}
        </AbsoluteFill>
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center" }}>
          <Words c={c} lines={s.lines} how="tabs" f={f} w={W * (wide ? 0.66 : 0.88)} h={H * 0.34} most={W * (tall ? 0.15 : wide ? 0.09 : 0.12)} paint={s.paint} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "storm") {
    // The app's own pieces come at the camera out of the distance, fast and then slower, and pass it on every side of the words.
    const n = pics.length, went = run(f, 0, film.beat * 3.2, Easing.bezier(0.1, 0.7, 0.2, 1)) * 1.25 + slow * 0.22;
    return (
      <AbsoluteFill>
        <Ground c={c} paint={s.paint} f={f} at={{ x: 0.5, y: 0.5 }} />
        {Array.from({ length: n * 2 }, (_, i) => {
          const pic = pics[i % n], a = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);
          const p = (((i * 0.7549) % 1) + went) % 1, near = 0.24 / (1.1 - p), round = i * 2.39996 + rnd(film.seed, 1) * 6;
          const w = Math.min(W * (tall ? 0.7 : wide ? 0.32 : 0.5), H * (wide && a < 0.8 ? 0.62 : 0.34) * a), far = 0.62 + near * 0.5;
          return { p, el: (
            <div key={i} style={{ position: "absolute", left: W / 2 - w / 2, top: H / 2 - w / a / 2, opacity: Math.min(1, p * 5) * run(f, 0, 5),
              transform: `translate(${Math.cos(round) * W * far * near * 1.5}px, ${Math.sin(round) * H * far * near * 1.3}px) scale(${near * 1.9}) rotate(${(rnd(film.seed, i + 5) - 0.5) * 34 + p * 14}deg)` }}><Cut pic={pic} w={w} edge={s.paint.ink} /></div>) };
        }).sort((x, y) => x.p - y.p).map((x) => x.el)}
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + slow * 0.05})` }}>
          <Words c={c} lines={s.lines} how="tabs" f={f - 2} w={W * (wide ? 0.66 : 0.9)} h={H * (tall ? 0.26 : 0.42)} most={W * (tall ? 0.16 : wide ? 0.09 : 0.125)} paint={s.paint} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "roll") {
    // Everything the app does runs past like a fruit machine and stops on the one thing to remember.
    const others = cased(s.roll || [], c), stop = s.hits?.[0] || film.beat * 2;
    const t0 = f < 3 ? stop + 40 : f;  // the first frame is the cover in a feed: the words standing still, then they roll
    const lines = cased(s.lines, c), { display, weight, track, lead } = film.type;
    const size = fit(lines, c, W * 0.88, H * (tall ? 0.36 : 0.52), W * (tall ? 0.17 : wide ? 0.1 : 0.13)), high = lines.length * size * lead + size * 0.5;
    const small = Math.min(size * 0.62, fit(others, c, W * 0.9, H, W)), row = small * Math.max(1.25, lead * 1.2);
    const ends = run(t0, 0, stop, Easing.bezier(0.12, 0.75, 0.25, 1.06)), left = 1 - ends, runs = others.length * (tall ? 4 : 3);
    const blur = Math.min(small * 0.12, Math.abs(run(t0 + 1, 0, stop, Easing.bezier(0.12, 0.75, 0.25, 1.06)) - ends) * runs * row * 0.06);
    const said = run(t0, stop - 2, stop + 5), hit = 1 + 0.12 * Math.max(0, 1 - Math.abs(t0 - stop - 2) / 6);
    const line = (k: number, y: number) => <div key={k} style={{ position: "absolute", left: 0, width: W, top: y - row / 2, height: row, lineHeight: `${row}px`, textAlign: "center", whiteSpace: "pre", fontFamily: face(display), fontWeight: weight, fontSize: small, letterSpacing: `${track}em`, color: s.paint.ink, opacity: lerp(0.95, 0.2, said) }}>{others[((k % others.length) + others.length) % others.length]}</div>;
    return (
      <AbsoluteFill style={{ overflow: "hidden" }}>
        <Ground c={c} paint={s.paint} f={f} at={{ x: 0.5, y: 0.5 }} under />
        <AbsoluteFill style={{ transform: `translateY(${-left * runs * row}px)`, filter: blur > 0.6 ? `blur(${blur}px)` : undefined }}>
          {Array.from({ length: runs + Math.ceil(H / row) }, (_, k) => line(k, H / 2 + high / 2 + (k + 0.5) * row))}
          {Array.from({ length: Math.ceil(H / row / 2) }, (_, k) => line(-k - 1, H / 2 - high / 2 - (k + 0.5) * row))}
          <div style={{ position: "absolute", left: 0, width: W, top: H / 2 - high / 2, height: high, display: "grid", placeItems: "center", transform: `scale(${hit * (1 + slow * 0.04)})` }}>
            <div style={{ textAlign: "center", whiteSpace: "pre", fontFamily: face(display), fontWeight: weight, fontSize: size, letterSpacing: `${track}em`, lineHeight: lead, color: s.paint.ink }}>
              {lines.map((t, i) => <div key={i} style={{ position: "relative" }}>{t}{i === lines.length - 1 ? <span style={{ position: "absolute", left: 0, right: 0, bottom: -size * 0.06, height: size * 0.1, background: s.paint.mate, transform: `scaleX(${run(t0, stop + 2, stop + 12)})`, transformOrigin: "0 50%" }} /> : null}</div>)}
            </div>
          </div>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "window") {
    // The words are a window: the picture is alive behind them, and the camera goes on toward it.
    const lines = cased(s.lines, c);
    const size = fit(lines, c, W * 0.94, H * (tall ? 0.6 : 0.86), H);
    const { display, weight, track, lead } = film.type;
    const open = run(f, s.dur * 0.62, s.dur, Easing.bezier(0.7, 0, 0.84, 0));
    const step = film.beat * 0.5;
    return (
      <AbsoluteFill style={{ background: s.paint.bg, isolation: "isolate" }}>
        <Close c={c} pic={pics[0]} cam={s.cam || []} f={f} dur={s.dur} anchor={0.5} />
        <AbsoluteFill style={{ opacity: 1 - open }}>
          <svg width={W} height={H}>
            <defs><mask id="words"><rect width={W} height={H} fill="#fff" />
              <g transform={`translate(${W / 2} ${H / 2}) scale(${1 + slow * 0.07 + open * 1.2}) translate(${-W / 2} ${-H / 2})`}>
                {lines.map((line, i) => {
                  const t = run(f, i * step, i * step + 12), y = H / 2 + (i - (lines.length - 1) / 2) * size * lead;
                  return <text key={i} x={W / 2} y={y + size * 0.35 + (1 - t) * size * 0.6} textAnchor="middle" fill="#000" fillOpacity={t} fontFamily={face(display)} fontWeight={weight} fontSize={size} letterSpacing={`${track}em`}>{line}</text>;
                })}
              </g></mask></defs>
            <rect width={W} height={H} fill={s.paint.bg} mask="url(#words)" />
          </svg>
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "type") {
    const n = Math.floor(f / film.beat), flip = s.flips?.length && f >= film.beat ? s.flips[(n - 1) % s.flips.length] : null;
    const paint = flip ? film.paints.find((x) => x.bg === flip) || s.paint : s.paint;
    return (
      <AbsoluteFill>
        <Ground c={c} paint={paint} f={f} at={{ x: 0.5, y: 0.5 }} under />
        <AbsoluteFill style={{ alignItems: "center", justifyContent: "center", transform: `scale(${1 + slow * 0.06})` }}>
          <Words c={c} lines={s.lines} how={s.how} f={f + (s.from === 0 ? 40 : s.big ? 1 : 0) /* the cover in a feed has its words */} w={W * (s.big ? 0.92 : 0.84)} h={H * (tall ? 0.5 : 0.74)} most={W * (s.big ? (tall ? 0.3 : 0.17) : tall ? 0.16 : 0.09)} paint={paint} pace={s.big ? film.beat * 2 : undefined} />
        </AbsoluteFill>
      </AbsoluteFill>
    );
  }

  if (s.stage === "banner") return <Banner c={c} s={s} />;

  return <End c={c} s={s} f={f} />;
};

/* ---------- a store's banner (a still): the app's own pieces lean in from both sides, one line of words between them ---------- */
const Banner: React.FC<{ c: Ctx; s: Shot }> = ({ c, s }) => {
  const { W, H } = c, pics = s.pics || [], f = 200;
  // Google cuts the edges off in places, so the words keep to the middle and only the pieces reach the sides.
  return (
    <AbsoluteFill>
      <Ground c={c} paint={s.paint} f={f} loud at={{ x: 0.5, y: 0.5 }} />
      {pics.map((pic, i) => {
        const left = i % 2 === 0, row = Math.floor(i / 2), rows = Math.ceil(pics.length / 2), a = (pic.crop.w * pic.w) / (pic.crop.h * pic.h);
        const w = Math.min(W * 0.3, H * (rows > 1 ? 0.6 : 0.92) * a), h = w / a;
        const x = W * (left ? 0.135 : 0.865) + (rows > 1 ? (row ? 1 : -1) * (left ? 1 : -1) * W * 0.035 : 0), y = H * (rows > 1 ? (row ? 0.76 : 0.27) : 0.5);
        return <div key={i} style={{ position: "absolute", left: x - w / 2, top: y - h / 2, transform: `rotate(${(left ? -1 : 1) * (row ? -6 : 7)}deg)` }}><Cut pic={pic} w={w} edge={s.paint.ink} /></div>;
      })}
      {/* Google lays its play button over the middle, so the words stand above and below it. */}
      {[s.lines.slice(0, -1), s.lines.slice(-1)].map((lines, i) => lines.length ? (
        <div key={i} style={{ position: "absolute", left: W * 0.25, width: W * 0.5, height: H * 0.34, ...(i ? { bottom: H * 0.06, alignItems: "flex-start" } : { top: H * 0.06, alignItems: "flex-end" }), display: "flex", justifyContent: "center" }}>
          <Words c={c} lines={lines} how="tabs" f={f} w={W * 0.49} h={H * 0.3} most={H * 0.2} paint={i ? s.paint : { ...s.paint, bg: s.paint.ink, ink: s.paint.bg }} />
        </div>
      ) : null)}
    </AbsoluteFill>
  );
};

const lumin = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };

const Label: React.FC<{ c: Ctx; text: string; paint: Paint; w: number }> = ({ c, text, paint, w }) => (
  <div style={{ position: "absolute", left: "50%", top: w * 1.5, transform: "translateX(-50%)", padding: `${w * 0.02}px ${w * 0.055}px`, borderRadius: w, background: paint.mate, color: paint.onMate, fontFamily: face(c.film.type.body), fontWeight: 700, fontSize: w * 0.06 }}>{text}</div>
);

/* ---------- the end: the app's icon and name land on the last hit, its own pieces look in from the edges ---------- */
/* The last card, four ways (shared/film-language.json endings): the app's pieces around its name, its icon very large,
   its name running past in rows, or its phone in full. The name, the line under it and the button are always there. */
const End: React.FC<{ c: Ctx; s: Shot; f: number }> = ({ c, s, f }) => {
  const { W, H, u, tall, wide, film, p } = c;
  const b = film.beat, slow = f / Math.max(1, s.dur), paint = s.paint;
  const unit = Math.min(W, H) / 27 * (wide ? 1.2 : !tall && s.ending && s.ending !== "pieces" ? 1 : 1.45);  // a square has the least height to share
  const icon = run(f, 0, 13, BACK), cta = run(f, b * 2, b * 2 + 13, BACK);
  const seats = tall ? [[0.1, 0.13, -14], [0.92, 0.2, 12], [0.06, 0.82, 10], [0.9, 0.86, -11]] : [[0.07, 0.2, -12], [0.94, 0.24, 11], [0.09, 0.84, 9], [0.93, 0.82, -10]];
  const press = 1 - 0.05 * Math.max(0, 1 - Math.abs(f - b * 3.5) / 5);
  const stores = p.app.stores.join("  ·  ") || p.app.host;
  // A type of capitals only would write the name in a way its owner never does.
  const own = film.type.upper ? { ...c, film: { ...film, type: { ...film.type, display: film.type.body, weight: 800, upper: undefined } } } : c;
  const big = s.ending === "icon" && p.logo, rows = s.ending === "name", phone = s.ending === "phone" ? s.pics?.[0] : undefined;
  const beside = wide && !!(big || phone), above = !wide && !!(big || phone);  // the words make room for what is large
  const room = (W * (beside ? 0.375 : 0.78)) / unit - 3;  // the button stays on one line
  const mark = above ? (tall ? 3.6 : 2.6) : 5.4;  // the icon over the name; a square has the least height for it
  const align = beside ? "left" as const : "center" as const;
  const words = (
    <div style={{ display: "grid", justifyItems: beside ? "start" : "center", textAlign: align, gap: unit * 0.55, ...(rows ? { background: paint.bg, padding: `${unit * 1.3}px ${unit * 1.8}px` } : {}) }}>
      {p.logo && !big ? <div style={{ width: unit * mark, height: unit * mark, borderRadius: unit * mark * 0.226, overflow: "hidden", transform: `scale(${lerp(0.1, 1, icon)}) rotate(${(1 - icon) * -50}deg)`, boxShadow: `0 ${unit * 0.5}px ${unit * 1.5}px rgba(0,0,0,0.35)` }}><Img src={staticFile(p.logo)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></div> : null}
      <Words asIs c={own} lines={s.lines} how={s.how === "tabs" || s.how === "mark" ? "wave" : s.how} f={f + 4} w={W * (beside ? 0.375 : wide ? 0.5 : 0.78)} h={unit * 5} most={unit * (above && !tall ? 2.8 : 4.4)} paint={paint} align={align} />
      {p.app.tagline ? <div style={{ fontFamily: face(film.type.body), fontWeight: 600, fontSize: unit * (above && widthOf(p.app.tagline, 1, film.type.body, 600, 0) > 27 ? 0.82 : 1.02), color: paint.ink, opacity: run(f, b, b + 9), transform: `translateY(${(1 - run(f, b, b + 12)) * unit}px)`, maxWidth: W * (beside ? 0.375 : wide ? 0.44 : 0.74), lineHeight: 1.25, textWrap: "balance", wordBreak: "auto-phrase" as "normal" }} lang={film.lang}>{p.app.tagline}</div> : null}
      {p.app.cta ? <div style={{ marginTop: unit * 0.35, padding: `${unit * 0.55}px ${unit * 1.5}px`, borderRadius: 999, background: paint.ink, color: paint.bg, fontFamily: face(film.type.body), fontWeight: 800, fontSize: unit * Math.min(1.05, room / Math.max(1, widthOf(p.app.cta, 1, film.type.body, 800, 0))), whiteSpace: "nowrap", transform: `scale(${cta * press})` }}>{p.app.cta}</div> : null}
      {stores ? <div style={{ fontFamily: face(film.type.body), fontWeight: 600, fontSize: unit * 0.68, color: paint.ink, opacity: run(f, b * 2.5, b * 2.5 + 10) }}>{stores}</div> : null}
    </div>
  );
  const rise = run(f, 2, 20), size = wide ? H * 0.98 : W * 0.94, step = H / 9;
  return (
    <AbsoluteFill>
      <Ground c={c} paint={paint} f={f} at={{ x: beside ? 0.74 : 0.5, y: above ? (tall ? 0.9 : 1.02) : 0.42 }} under={!big && !phone} />
      {big || phone || rows ? null : (s.pics || []).map((pic, i) => {
        const a = (pic.crop.w * pic.w) / (pic.crop.h * pic.h), stand = wide && a < 0.8;  // a wide frame has room for whole phones on both sides
        const w = stand ? H * 0.74 * a : Math.min(W * (tall ? 0.52 : wide ? 0.25 : 0.38), H * (tall ? 0.2 : 0.32) * a);
        const t = run(f, 3 + i * 3, 21 + i * 3), [sx, sy, turn] = (stand ? [[0.035, 0.32, -9], [0.965, 0.32, 9], [0.142, 0.86, -5], [0.858, 0.86, 5]] : seats)[i % 4], out = sx < 0.5 ? -1 : 1;
        return <div key={i} style={{ position: "absolute", left: W * sx - w / 2 + out * (1 - t) * W * 0.5, top: H * sy - w / a / 2 + (sy < 0.5 ? -1 : 1) * slow * 16 * u, transform: `rotate(${turn + (1 - t) * out * 30 - slow * turn * 0.4}deg)` }}><Cut pic={pic} w={w} edge={paint.ink} /></div>;
      })}
      {rows ? Array.from({ length: 9 }, (_, i) => (
        <div key={i} style={{ position: "absolute", top: step * i, left: 0, height: step, display: "flex", alignItems: "center", whiteSpace: "nowrap", fontFamily: face(own.film.type.display), fontWeight: own.film.type.weight, fontSize: step * 0.86, color: paint.mate, opacity: run(f, i, i + 8), transform: `translateX(${(i % 2 ? -1 : 1) * (f * 1.6 * u) - W * 0.4 - (i * 137) % 300}px)` }}>{Array(14).fill(s.lines.join(" ")).join("  ")}</div>
      )) : null}
      {big ? <div style={{ position: "absolute", left: beside ? W * 0.56 : (W - size) / 2, top: beside ? (H - size) / 2 : H * (tall ? 0.53 : 0.57), width: size, height: size, borderRadius: size * 0.225, overflow: "hidden", boxShadow: `0 ${20 * u}px ${70 * u}px rgba(0,0,0,0.35)`,
        transform: `translate(${beside ? (1 - rise) * W * 0.5 : 0}px, ${beside ? 0 : (1 - rise) * H * 0.5}px) rotate(${lerp(16, -5, rise) + slow * 3}deg) scale(${1 + 0.02 * Math.max(0, 1 - Math.abs(f - b * 3.5) / 6)})` }}><Img src={staticFile(p.logo as string)} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} /></div> : null}
      {phone ? (() => {
        const lying = phone.crop.w * phone.w > phone.crop.h * phone.h, w = wide ? (lying ? W * 0.5 : W * 0.27) : lying ? W * 0.9 : W * (tall ? 0.66 : 0.46);
        return <div style={{ position: "absolute", left: beside ? W * 0.74 - w / 2 : (W - w) / 2, top: beside ? (lying ? H * 0.26 : H * 0.12) : H * (lying ? 0.62 : tall ? 0.57 : 0.6), transform: `translateY(${(1 - rise) * H * 0.6 - slow * 14 * u}px) rotate(${lerp(9, beside ? 5 : -3, rise)}deg)` }}><Phone c={c} pic={phone} w={w} ink={lumin(paint.bg) < 0.05 ? "#3a3844" : "#16131c"} /></div>;
      })() : null}
      <AbsoluteFill style={beside ? { left: W * 0.07, width: W * 0.4, justifyContent: "center" } : above ? { alignItems: "center", justifyContent: "center", height: H * (tall ? 0.42 : 0.5), top: H * (tall ? 0.095 : 0.01) } : { alignItems: "center", justifyContent: "center" }}>{words}</AbsoluteFill>
    </AbsoluteFill>
  );
};

/* ---------- the cuts: how a shot comes in, and how the one under it goes ---------- */
const comingIn = (cut: Shot["cut"], f: number, c: Ctx): React.CSSProperties => {
  const { how, frames: n, way } = cut;
  if (!n || f >= n) return {};
  const t = run(f, 0, n, how === "push" ? GLIDE : SNAP);
  if (how === "push") return { transform: `translate${c.tall ? "Y" : "X"}(${(1 - t) * way * 100}%)` };
  if (how === "whip") return { transform: `translateX(${(1 - t) * way * 118}%)`, filter: `url(#whip)` };
  if (how === "zoom") return { transform: `scale(${lerp(0.35, 1, t)})`, opacity: run(f, n * 0.15, n * 0.5), borderRadius: `${(1 - t) * 12}%`, overflow: "hidden" };
  if (how === "shape") return { clipPath: `circle(${(t * 78).toFixed(2)}% at ${way > 0 ? 62 : 38}% 62%)` };
  if (how === "bars") return {};
  if (how === "shutter") return { opacity: f >= n / 2 ? 1 : 0 };
  if (how === "develop") return { opacity: run(f, 0, n * 0.4, GLIDE), filter: `sepia(${(1 - t) * 0.9}) brightness(${lerp(1.9, 1, t)}) contrast(${lerp(0.6, 1, t)})` };
  return {};
};
const goingOut = (cut: Shot["cut"] | undefined, f: number, c: Ctx): React.CSSProperties => {
  if (!cut || !cut.frames || f < 0) return {};
  const { how, frames: n, way } = cut;
  if (how === "push") return { transform: `translate${c.tall ? "Y" : "X"}(${-run(f, 0, n, GLIDE) * way * 100}%)` };
  if (how === "whip") return { transform: `translateX(${-run(f, 0, n) * way * 118}%)`, filter: "url(#whip)" };
  if (how === "zoom") return { transform: `scale(${lerp(1, 2.6, run(f, 0, n, LEAVE))})`, filter: `blur(${run(f, 0, n) * 14}px)` };
  if (how === "shape") return { transform: `scale(${lerp(1, 1.08, run(f, 0, n))})` };
  return {};
};

/* What a cut lays over both shots: bars of the film's colours, a camera's blades, one white flash. */
const Over: React.FC<{ cut: Shot["cut"]; c: Ctx; film: FilmProps }> = ({ cut, c, film }) => {
  const f = useCurrentFrame();
  const { W, H } = c, n = cut.frames;
  if (cut.how === "flash") return <AbsoluteFill style={{ background: "#fffdf6", opacity: interpolate(f, [0, n * 0.7], [0.8, 0], CLAMP) }} />;
  if (cut.how === "bars") {
    const k = 5;
    return <AbsoluteFill>{Array.from({ length: k }, (_, i) => {
      const a = i * n * 0.07, t = interpolate(f, [a - n * 0.36, a + n * 0.62], [-1, 1], { ...CLAMP, easing: GLIDE });
      return <div key={i} style={{ position: "absolute", left: 0, width: W, top: (H / k) * i - 1, height: H / k + 2, background: film.paints[i % film.paints.length].bg, transform: `translateX(${t * cut.way * 100}%)` }} />;
    })}</AbsoluteFill>;
  }
  if (cut.how === "shutter") {
    const t = f < n / 2 ? run(f, 0, n / 2, Easing.in(Easing.quad)) : 1 - run(f, n / 2, n, Easing.out(Easing.quad)), far = Math.hypot(W, H), r = (1 - t) * far * 0.56;
    return <svg width={W} height={H} style={{ position: "absolute" }}><g transform={`translate(${W / 2} ${H / 2}) rotate(${t * 70})`}>{Array.from({ length: 7 }, (_, i) => (
      <g key={i} transform={`rotate(${(i * 360) / 7})`}><path d={`M${-far} ${r}H${far}V${far * 2}H${-far}Z`} fill="#0b0a0d" stroke="rgba(255,255,255,0.12)" strokeWidth={2 * c.u} /></g>))}</g></svg>;
  }
  return null;
};

const Held: React.FC<{ c: Ctx; s: Shot; next?: Shot }> = ({ c, s, next }) => {
  const f = useCurrentFrame();
  const going = goingOut(next?.cut, f - s.dur, c);
  const barsIn = s.cut.how === "bars" && s.cut.frames && f < s.cut.frames * 0.3 ? { opacity: 0 } : {};
  return <AbsoluteFill style={{ ...comingIn(s.cut, f, c), ...going, ...barsIn, overflow: "hidden", willChange: "transform" }}><Stage c={c} s={s} />{s.sub?.length && s.stage !== "end" ? <Subs c={c} s={s} /> : null}</AbsoluteFill>;
};

export const Film: React.FC<{ p: ProductProps; film: FilmProps }> = ({ p, film }) => {
  const { width: W, height: H } = p.preset;
  const c = useMemo<Ctx>(() => ({ W, H, u: Math.min(W, H) / 1080, tall: H > W * 1.2, wide: W > H * 1.2, film, p }), [W, H, film, p]);
  return (
    <AbsoluteFill style={{ background: film.paints[0].bg, overflow: "hidden" }}>
      <svg width={0} height={0} style={{ position: "absolute" }}><filter id="whip" x="-20%" width="140%"><feGaussianBlur stdDeviation={`${46 * c.u} 0`} /></filter></svg>
      {film.shots.map((s, i) => {
        const next = film.shots[i + 1];
        return <Sequence key={s.id} from={s.from} durationInFrames={s.dur + (next?.cut.frames || 0)} name={`${s.stage}: ${s.lines.join(" ")}`}><Held c={c} s={s} next={next} /></Sequence>;
      })}
      {film.shots.map((s) => (["flash", "bars", "shutter"].includes(s.cut.how) && s.cut.frames ? <Sequence key={`${s.id}-over`} from={s.from} durationInFrames={s.cut.frames} name={`cut: ${s.cut.how}`}><Over cut={s.cut} c={c} film={film} /></Sequence> : null))}
      <Texture c={c} />
    </AbsoluteFill>
  );
};
