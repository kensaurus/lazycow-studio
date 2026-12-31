/**
 * FILE: src/Explainer.tsx
 * PURPOSE: A short vertical explainer (9:16, 25-45 s) from facts, not only footage: a paper page, hand-drawn lines that
 *          draw themselves and "boil" (redrawn with a little jitter every few frames), a highlighter that wipes behind
 *          the key words, big counting numbers, tally marks, checklists, a "never do this" list, photo cards with a drawn
 *          arrow, a drawn route, a thermometer, two values side by side, a day as a clock, growing bars, a grid of drawn
 *          icons, numbered steps on a dashed path, a hand-lettered quote, and a small drawn mascot sticker. Real footage
 *          stays the picture where it has one (cover, cards, end).
 * OVERVIEW: props.scenes plays one after another; each scene's words are on screen from its first frame (the frame a
 *           feed shows), the drawing finishes within its first second or two, and the source of a number sits under
 *           it. Japanese first, English under it, sound-off friendly. ExplainerSheet draws every scene's settled frame on
 *           one still (the console's preview before a render).
 * DEPENDENCIES: remotion, @remotion/google-fonts (Klee One, Kalam, Dela Gothic One), @remotion/paths (evolvePath for the
 *               clock's arc and the steps' path), @remotion/noise (the mascot's idle wobble)
 * USAGE: <Composition id="Explainer-9x16" component={Explainer} ... /> and "Explainer-Sheet" (src/Root.tsx); props from
 *        py/studio/explainer.py (staged media under public/explainer/<slug>/).
 * NOTES: Made a video type on 27 Nov 2026 from the prototype (owner: "add animation or more graphics"). The script format
 *        and its checks live in py/studio/explainer.py (SCENES); a kind added here is added there too. Techniques:
 *        Vox-style highlighter and kicker, hand-drawn draw-on paths with boil, paper grain from an SVG turbulence filter.
 *        BL-184 (29 Nov 2026): props.skin picks one of seven visual styles from shared/explainer-skins.json (paper,
 *        contour, blueprint, chalk, riso, signboard, cutout: palette, page, type, line weight, boil, how a scene comes in,
 *        the cover's title treatment), read through SkinCtx; seven more scene kinds: capacity, elevation, plan, myth,
 *        type, report, inout, screen.
 */
import React from "react";
import { AbsoluteFill, Audio, continueRender, delayRender, Easing, Freeze, Img, interpolate, OffthreadVideo, random, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { evolvePath } from "@remotion/paths";
import { noise2D } from "@remotion/noise";
import { loadFont as loadKlee } from "@remotion/google-fonts/KleeOne";
import { loadFont as loadKalam } from "@remotion/google-fonts/Kalam";
import { loadFont as loadDela } from "@remotion/google-fonts/DelaGothicOne";
import SKIN_TABLE from "../shared/explainer-skins.json";
import { fitLine } from "../shared/letters.mjs";
import { Drawing, finishOf, type DrawnScene } from "./drawn";
import { keeps, LessonEnd, isLesson, LearnCtx, Lesson, type LessonScene } from "./lesson";
import { isTall, MORE, useLetters } from "./letters";
import { inLines } from "./lines.mjs";

const { fontFamily: KLEE } = loadKlee("normal", { weights: ["600"] });
const { fontFamily: KALAM } = loadKalam("normal", { weights: ["700"] });
const { fontFamily: DELA } = loadDela("normal", { weights: ["400"] });

const INK = "#1d1b18";
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;

type Words = { ja: string; en?: string };
type Item = Words;
export const ICONS = ["tent", "car", "kotatsu", "laptop", "wifi", "shower", "fire", "star", "snowflake", "mountain", "mug", "sun", "moon", "toilet", "dumbbell", "parking"] as const;
export type IconName = (typeof ICONS)[number];
type Mascot = boolean | "tl" | "tr" | "bl" | "br";
export type ExplainerScene =
  | ({ kind: "cover"; sec: number; screenshot?: boolean; src?: string; kicker?: string; big?: string; source?: string; mascot?: Mascot } & Words)
  | ({ kind: "number"; sec: number; screenshot?: boolean; src?: string; value: number; decimals?: number; unit?: string; source?: string; kicker?: string } & Words)
  | ({ kind: "tally"; sec: number; count: number; source?: string; kicker?: string } & Words)
  | ({ kind: "checklist"; sec: number; items: Item[]; note?: string; kicker?: string } & Words)
  | ({ kind: "nogo"; sec: number; items: Item[]; note?: string; kicker?: string } & Words)
  | ({ kind: "card"; sec: number; src: string; label?: Words; kicker?: string } & Words)
  | ({ kind: "route"; sec: number; from: Words; to: Words; via?: string; kicker?: string } & Words)
  | ({ kind: "pair"; sec: number; left: Words & { icon: IconName; src?: string }; right: Words & { icon: IconName; src?: string }; kicker?: string } & Words)
  | ({ kind: "thermo"; sec: number; value: number; unit?: string; label?: Words; compare?: { value: number; label?: Words }; min?: number; max?: number; source?: string; kicker?: string } & Words)
  | ({ kind: "compare"; sec: number; screenshot?: boolean; src?: string; left: Words & { value: string }; right: Words & { value: string }; vs?: string; source?: string; kicker?: string } & Words)
  | ({ kind: "clock"; sec: number; hours: (Words & { at: string })[]; kicker?: string } & Words)
  | ({ kind: "bars"; sec: number; bars: (Words & { value: number; shown?: string })[]; unit?: string; source?: string; kicker?: string } & Words)
  | ({ kind: "icons"; sec: number; items: (Words & { icon: IconName })[]; note?: string; kicker?: string } & Words)
  | ({ kind: "steps"; sec: number; screenshot?: boolean; src?: string; steps: Words[]; kicker?: string } & Words)
  | ({ kind: "quote"; sec: number; screenshot?: boolean; src?: string; by?: string; kicker?: string } & Words)
  | ({ kind: "capacity"; sec: number; value: number; of: number; icon?: IconName; unit?: string; source?: string; kicker?: string } & Words)
  | ({ kind: "elevation"; sec: number; value: number; unit?: string; base?: number; from?: Words; to?: Words; source?: string; kicker?: string } & Words)
  | ({ kind: "plan"; sec: number; pins: (Words & { icon?: IconName; x?: number; y?: number })[]; kicker?: string } & Words)
  | ({ kind: "myth"; sec: number; screenshot?: boolean; src?: string; myth: Words; fact: Words; kicker?: string } & Words)
  | ({ kind: "type"; sec: number; screenshot?: boolean; src?: string; kicker?: string } & Words)
  | ({ kind: "report"; sec: number; src: string; shot?: string; tod?: "morning" | "day" | "dusk" | "night"; stamp?: boolean; plain?: boolean; source?: string; kicker?: string } & Words)
  | ({ kind: "inout"; sec: number; left: Words & { icon: IconName; src?: string; items?: string[] }; right: Words & { icon: IconName; src?: string; items?: string[] }; kicker?: string } & Words)
  | ({ kind: "screen"; sec: number; src: string; kicker?: string } & Words)
  | ({ kind: "draw"; sec: number; source?: string; kicker?: string } & DrawnScene & Words)
  | LessonScene
  | ({ kind: "end"; sec: number; screenshot?: boolean; src?: string; lines: string[]; mascot?: Mascot; ending?: Ending } & Words);
export type ExplainerProps = {
  scenes: ExplainerScene[]; accent?: string; series?: string;
  music?: { src: string; volume?: number; start?: number }; effects?: string; voice?: { src: string; at: number; sec: number }[]; snow?: boolean; pencil?: string;
  /* Spoken lines, a few words at a time, as people read them with the sound off (py/studio/explainer_sound.py subs). */
  subs?: { text: string; at: number; to: number }[];
  /* The visual style (shared/explainer-skins.json); py/studio/explainer.py stage() always names one. */
  skin?: string;
  mix?: Mix;
  /* The language the film teaches, for its lesson scenes (shared/tongues.json). */
  learn?: { lang: string };
};
export type SheetProps = ExplainerProps & { frames?: number[] };

/* Where the spoken words stand, px down. A page of drawings and labels that reaches below it is drawn smaller when it is
   spoken (LiftCtx: how much), so the captions never lie on it. */
const SUBS = 1500;
const LiftCtx = React.createContext(1);
const SnowCtx = React.createContext(false);
/* Whether the film has any Japanese in it: a film written only in English gets no Japanese labels. */
const JaCtx = React.createContext(true);
const hasJa = (scenes: unknown) => /[ぁ-んァ-ヶ一-龠]/.test(JSON.stringify(scenes ?? ""));
const PencilCtx = React.createContext<string | undefined>(undefined);

export const explainerFrames = (p: ExplainerProps, fps: number) => Math.max(1, (p.scenes || []).reduce((t, s) => t + Math.round(s.sec * fps), 0));
/* Where each scene starts and the frame the sheet shows for it: near its end, every drawing finished (before the last
   scene's fade back to the cover). */
export const sceneStarts = (p: ExplainerProps, fps: number) => {
  const out: number[] = [];
  (p.scenes || []).reduce((t, s) => (out.push(t), t + Math.round(s.sec * fps)), 0);
  return out;
};
export const settledFrames = (p: ExplainerProps, fps: number) =>
  sceneStarts(p, fps).map((t, i) => t + Math.max(0, Math.round(p.scenes[i].sec * fps) - 16));
export const SHEET = { cols: 4, cell: 270, cellH: 480, label: 44 };
export const sheetSize = (p: SheetProps) => {
  const n = Math.max(1, (p.frames && p.frames.length ? p.frames : p.scenes || []).length);
  return { width: SHEET.cols * SHEET.cell, height: Math.ceil(n / SHEET.cols) * (SHEET.cellH + SHEET.label) };
};

/* ---------- skins (BL-184): one visual style per explainer, from shared/explainer-skins.json ---------- */
type FontKey = "klee" | "kalam" | "dela" | "zenkaku" | "zenmaru" | "zenold" | "dmsans" | "dot" | "shippori" | "kaisei" | "yuji";
export type SkinTokens = {
  name: { en: string; ja: string }; best: string[]; bg: string; ink: string; soft: string; line: string; mark: string; accent: string | null;
  panel: string; fill: string; track: string; cool: string; no: string; kick: string; fonts: { head: FontKey; latin: FontKey; num: FontKey };
  weight: number; boil: number; texture: string; motion: string; frame: string; cover: string; pencil: boolean; misregister?: number;
};
const SKIN_FILE = SKIN_TABLE as unknown as { default: string; skins: Record<string, SkinTokens> };
/* Faces kept in public/fonts (OFL, licences beside them), loaded only by the skins that use them. */
const LOCAL_FONTS: Partial<Record<FontKey, [string, string, string]>> = {
  zenkaku: ["LC Zen Kaku Gothic New", "ZenKakuGothicNew-Bold.ttf", "700"], zenmaru: ["LC Zen Maru Gothic", "ZenMaruGothic-Bold.ttf", "700"],
  zenold: ["LC Zen Old Mincho", "ZenOldMincho-Bold.ttf", "700"], dmsans: ["LC DM Sans", "DMSans.ttf", "100 1000"], dot: ["LC DotGothic16", "DotGothic16-Regular.ttf", "400"],
  shippori: ["LC Shippori Mincho", "ShipporiMincho-Bold.ttf", "700"], kaisei: ["LC Kaisei Decol", "KaiseiDecol-Bold.ttf", "700"], yuji: ["LC Yuji Syuku", "YujiSyuku-Regular.ttf", "400 700"],
};
const FAMILY: Record<FontKey, string> = {
  klee: `${KLEE}, ${MORE}`, kalam: `${KALAM}, ${MORE}`, dela: DELA, zenkaku: `'LC Zen Kaku Gothic New', ${MORE}, sans-serif`, zenmaru: `'LC Zen Maru Gothic', ${MORE}, sans-serif`,
  zenold: `'LC Zen Old Mincho', ${MORE}, serif`, dmsans: `'LC DM Sans', 'LC Zen Kaku Gothic New', ${MORE}, sans-serif`, dot: "'LC DotGothic16', monospace",
  shippori: `'LC Shippori Mincho', ${MORE}, serif`, kaisei: `'LC Kaisei Decol', ${MORE}, serif`, yuji: `'LC Yuji Syuku', ${MORE}, serif`,
};
export type Skin = Omit<SkinTokens, "accent" | "bg"> & { id: string; accent: string; bg: string; head: string; latin: string; num: string; dark: boolean; mixed?: FontKey };
const rgb = (c: string) => { const m = /^#([0-9a-f]{6})$/i.exec(c || ""); const n = m ? parseInt(m[1], 16) : 0xc8321f; return [n >> 16, (n >> 8) & 255, n & 255]; };
const mix = (a: string, b: string, t: number) => { const x = rgb(a), y = rgb(b); return "#" + x.map((v, i) => Math.round(v * (1 - t) + y[i] * t).toString(16).padStart(2, "0")).join(""); };
/* A skin by name (the paper one for a missing or unknown name), its accent: the skin's own, or the script's where the
   skin has none. "tint" (the collage) is the script's accent, mostly cream: each collage explainer has its own colour. */
export const skinOf = (id: string | undefined, accent = "#c8321f"): Skin => {
  const key = id && SKIN_FILE.skins[id] ? id : SKIN_FILE.default;
  const t = SKIN_FILE.skins[key];
  const bg = t.bg === "tint" ? mix(accent, "#f3ede1", 0.72) : t.bg;
  const [r, g, b] = rgb(bg);
  return { ...t, id: key, accent: t.accent || accent, bg, head: FAMILY[t.fonts.head], latin: FAMILY[t.fonts.latin], num: FAMILY[t.fonts.num], dark: r * 0.3 + g * 0.59 + b * 0.11 < 110 };
};
/* The film's mix (py/studio/mix.py): its typeface, where its words stand and how they come in. Without one, the skin's own way. */
export type SceneMix = { enter?: string; low?: boolean; tilt?: number; cover?: string };
export type Mix = { face?: string; cover?: string; side?: string; words?: string; bar?: string; kicker?: string; size?: string; scenes?: SceneMix[] };
const MixCtx = React.createContext<Mix & SceneMix>({});
/* Small words (what is said, a place's name) in a face that stays open at that size. */
const smallFace = (k: Skin) => (k.fonts.head === "dela" ? FAMILY.zenkaku : k.head);
/** Words under about 60 px: in the heavy face the lines of a letter run together there. */
const small = (k: Skin) => ({ fontFamily: smallFace(k), fontWeight: k.fonts.head === "dela" ? 700 : headWeight(k) });
const faced = (k: Skin, face?: string): Skin => (face && face in FAMILY ? { ...k, fonts: { ...k.fonts, head: face as FontKey }, head: FAMILY[face as FontKey], mixed: face as FontKey } : k);
const SkinCtx = React.createContext<Skin>(skinOf("paper"));
export const useSkin = () => React.useContext(SkinCtx);
/* The footage behind a scene that may have a src (type, quote, number, steps, compare, myth): Paper shows it in place of the
   skin's page. deep: the drawing reaches far down, so the veil does too. screenshot: an app's screen, whose own words would fight with the scene's, so it is out of focus. */
const SOFT = { filter: "blur(16px)", transform: "scale(1.06)" };
const BehindCtx = React.createContext<{ src: string; deep?: boolean; screenshot?: boolean } | undefined>(undefined);
const faces = new Map<string, Promise<unknown>>();
const loadLocal = (key: FontKey) => {
  const f = LOCAL_FONTS[key];
  if (!f || typeof document === "undefined") return Promise.resolve();
  if (!faces.has(key)) {
    faces.set(key, new FontFace(f[0], `url(${staticFile(`fonts/${f[1]}`)})`, { weight: f[2] }).load()
      .then((face) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(face)));
  }
  return faces.get(key)!;
};
/* The render waits for the skin's own faces (a missing one falls back down its stack; the film still renders). */
const useSkinFonts = (k: Skin, extra: FontKey[]) => {
  const keys = [...new Set<FontKey>([k.fonts.head, k.fonts.latin, k.fonts.num, ...(k.fonts.latin === "dmsans" ? ["zenkaku" as FontKey] : []), ...extra])]
    .filter((f) => LOCAL_FONTS[f]);
  const [handle] = React.useState(() => (keys.length ? delayRender(`explainer fonts: ${keys.join(", ")}`) : null));
  React.useEffect(() => {
    if (handle === null) return;
    Promise.all(keys.map(loadLocal)).then(() => continueRender(handle), () => continueRender(handle));
  }, [handle]); // eslint-disable-line react-hooks/exhaustive-deps
};

/* ---------- the hand: paths that draw themselves and boil ---------- */
type Pt = [number, number];
const boil = (pts: Pt[], seed: string, frame: number, amp = 2.2): Pt[] => {
  if (!amp) return pts; // a ruled skin (blueprint, signboard): still lines
  const tick = Math.floor(frame / 4); // a new hand every 4 frames, like redrawn animation
  return pts.map(([x, y], i) => [x + (random(`${seed}-x-${i}-${tick}`) - 0.5) * amp * 2, y + (random(`${seed}-y-${i}-${tick}`) - 0.5) * amp * 2]);
};
const lengthOf = (pts: Pt[]) => pts.slice(1).reduce((t, p, i) => t + Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]), 0);
const dOf = (pts: Pt[]) => pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
const circlePts = (cx: number, cy: number, r: number, n = 28, a0 = 0, a1 = Math.PI * 2, ry = r): Pt[] =>
  Array.from({ length: n + 1 }, (_, i) => { const a = a0 + ((a1 - a0) * i) / n; return [cx + Math.cos(a) * r, cy + Math.sin(a) * ry] as Pt; });

const Stroke: React.FC<{ pts: Pt[]; seed: string; start?: number; dur?: number; width?: number; color?: string; fill?: string }> = ({ pts, seed, start = 0, dur = 12, width = 9, color, fill }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const len = lengthOf(pts);
  const t = interpolate(frame, [start, start + dur], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  if (t <= 0) return null;
  const d = dOf(boil(pts, seed, frame, 2.2 * k.boil));
  return (
    <>
      {fill ? <path d={d + " Z"} fill={fill} opacity={t} stroke="none" /> : null}
      <path d={d} fill="none" stroke={color ?? k.ink} strokeWidth={width * k.weight} strokeLinecap="round" strokeLinejoin="round"
        strokeDasharray={len + 40} strokeDashoffset={(len + 40) * (1 - t)} />
    </>
  );
};

/* A highlighter that wipes in behind a word. `white`: the words are white (on footage or a dark card), so a light marker goes darker, or lets
   more of the picture through (the skins write theirs as rgba), until they read. */
const underWhite = (c: string) => { const a = /^rgba\((.+),\s*([\d.]+)\)$/.exec(c); if (a) return `rgba(${a[1]}, ${Math.min(Number(a[2]), 0.42)})`; let m = c; while (/^#[0-9a-f]{6}$/i.test(m) && 1.05 / (light(m) + 0.05) < 3) m = mix(m, "#000000", 0.08); return m; };
const Marked: React.FC<{ text: string; start?: number; color?: string; white?: boolean }> = ({ text, start = 4, color, white }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const w = interpolate(frame, [start, start + 10], [0, 100], { ...CLAMP, easing: Easing.out(Easing.quad) });
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      <span style={{ position: "absolute", left: -8, right: -8, top: "48%", bottom: "2%", background: color ?? (white ? underWhite(k.mark) : k.mark), transform: "rotate(-1.2deg)",
        clipPath: `inset(0 ${100 - w}% 0 0)`, borderRadius: 6, mixBlendMode: k.texture === "halftone" ? "multiply" : undefined }} />
      <span style={{ position: "relative" }}>{text}</span>
    </span>
  );
};

/* Words with *marked* parts: 「昨冬は*−14.9℃*」. */
/* *Marked* words may run over a line break: each line is marked for itself. As one box, they would stand beside the
   words before them, in the wrong order. */
const Rich: React.FC<{ text: string; start?: number; white?: boolean }> = ({ text, start, white }) => (
  <>{String(text || "").split(/(\*[^*]+\*)/).map((part, i) => (part.startsWith("*") && part.endsWith("*") && part.length > 2
    ? <React.Fragment key={i}>{part.slice(1, -1).split("\n").map((line, j) => <React.Fragment key={j}>{j ? "\n" : null}{line.trim() ? <Marked text={line} start={start} white={white} /> : line}</React.Fragment>)}</React.Fragment>
    : <React.Fragment key={i}>{part}</React.Fragment>))}</>
);

/* How wide a line of text is, in em: full-width (Japanese, Korean, and one-letter units such as ℃) 1, a mark over or under a letter 0, Latin and digits about 0.56. Same measure as
   py/studio/explainer.py text_em, so the checks there and the sizes here agree. */
export const textEm = (s: string) => [...String(s || "").replace(/\*/g, "")].reduce((t, c) => t + (/\p{M}/u.test(c) ? 0 : /[　-鿿＀-￯぀-ヿ℀-⅏가-힣]/.test(c) ? 1 : c === " " ? 0.3 : 0.56), 0);
/* A big number's width in em, in Dela Gothic One (measured from public/fonts/DelaGothicOne-Regular.ttf, 27 Nov 2026:
   digits 0.59-0.92, ":" "," "." 0.27, "+" 0.57, "-" 0.49). textEm's 0.56 a digit fits the handwriting fonts, not this
   one: "18:00" is 3.57 em, so at 150 px it ran off the right edge of a compare scene (ex-if-hurt). The other skins'
   number faces (DM Sans, Zen Kaku Gothic) are narrower, so sizes from this table fit them too. */
const DELA_W: Record<string, number> = { "0": 0.92, "1": 0.59, "2": 0.84, "3": 0.88, "4": 0.93, "5": 0.89, "6": 0.86, "7": 0.78, "8": 0.88, "9": 0.86,
  ":": 0.28, ",": 0.28, ".": 0.28, "+": 0.58, "-": 0.49, "−": 0.57, " ": 0.2 };
export const delaEm = (s: string) => [...String(s || "")].reduce((t, c) => t + (DELA_W[c] ?? (/[　-鿿＀-￯぀-ヿ℃]/.test(c) ? 1 : 0.75)), 0);
/* The largest size (px) at which the longest written line fits `width`, between `min` and `max`. */
export const fitSize = (text: string, width: number, max: number, min = Math.round(max * 0.72)) => {
  const longest = Math.max(1, ...String(text || "").split("\n").map(textEm));
  return Math.max(min, Math.min(max, Math.floor(width / longest)));
};

/** fitSize where a film's mix chose the typeface: each letter as wide as it is in that face (shared/letters.mjs), and small
    enough that a row never leaves the page. The skins' own faces keep the sizes they always had. */
const fitIn = (k: Skin, text: string, width: number, max: number, min?: number, heading = max > 60) =>
  k.mixed ? fitLine(!heading && k.mixed === "dela" ? "zenkaku" : k.mixed, text, width, max, Math.round(Math.min(min ?? max, max * 0.6)), textEm) : fitSize(text, width, max, min);

/* ---------- page furniture ---------- */
/* Torn paper (the collage skin): a cream strip with ragged top and bottom edges and a flat drop shadow. */
const Torn: React.FC<{ x: number; y: number; w: number; h: number; seed: string; rot?: number; color?: string }> = ({ x, y, w, h, seed, rot = -0.8, color }) => {
  const k = useSkin();
  const n = Math.max(8, Math.round(w / 34));
  const edge = (top: boolean) => Array.from({ length: n + 1 }, (_, i) => {
    const px = (i / n) * 100, jag = random(`${seed}-${top ? "t" : "b"}${i}`) * 2.6;
    return `${px.toFixed(1)}% ${top ? jag.toFixed(2) : (100 - jag).toFixed(2)}%`;
  });
  return (
    <div style={{ position: "absolute", left: x, top: y, width: w, height: h, transform: `rotate(${rot}deg)`, filter: "drop-shadow(0 6px 0 rgba(0,0,0,0.13))" }}>
      <div style={{ width: "100%", height: "100%", background: color ?? k.panel, clipPath: `polygon(${[...edge(true), ...edge(false).reverse()].join(", ")})` }} />
    </div>
  );
};

/* What lies under a skin's page: contour lines, a drawing grid, a slate's smudges, halftone dots, a station sign. */
const Backdrop: React.FC = () => {
  const k = useSkin();
  const frame = useCurrentFrame();
  if (k.texture === "contour") {
    const drift = frame * 0.12;
    const loop = (cx: number, cy: number, r: number, lv: number, seed: string): string => dOf(Array.from({ length: 73 }, (_, i) => {
      const a = (i / 72) * Math.PI * 2;
      const rr = r * (1 + 0.22 * noise2D(seed, Math.cos(a) * 0.9 + lv * 0.04, Math.sin(a) * 0.9));
      return [cx + Math.cos(a) * rr * 1.25, cy + Math.sin(a) * rr] as Pt;
    })) + " Z";
    return (
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.6 }}>
        <g transform={`translate(${(drift % 60) - 30} ${-drift * 0.4})`}>
          {Array.from({ length: 12 }, (_, i) => <path key={`a${i}`} d={loop(860, 1560, 90 + i * 70, i, "hill-a")} fill="none" stroke={k.line} strokeWidth={i % 5 === 4 ? 4.5 : 2.5} />)}
          {Array.from({ length: 7 }, (_, i) => <path key={`b${i}`} d={loop(120, 640, 70 + i * 64, i, "hill-b")} fill="none" stroke={k.line} strokeWidth={i % 5 === 4 ? 4.5 : 2.5} />)}
        </g>
      </svg>
    );
  }
  if (k.texture === "grid") {
    return (
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <pattern id="bp-minor" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M54 0H0V54" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth={2} /></pattern>
          <pattern id="bp-major" width="270" height="270" patternUnits="userSpaceOnUse"><path d="M270 0H0V270" fill="none" stroke="rgba(255,255,255,0.16)" strokeWidth={2} /></pattern>
        </defs>
        <rect width="1080" height="1920" fill="url(#bp-minor)" />
        <rect width="1080" height="1920" fill="url(#bp-major)" />
        <rect x={34} y={34} width={1012} height={1852} fill="none" stroke="rgba(255,255,255,0.42)" strokeWidth={3} />
        <rect x={46} y={46} width={988} height={1828} fill="none" stroke="rgba(255,255,255,0.18)" strokeWidth={1.5} />
      </svg>
    );
  }
  if (k.texture === "slate") {
    return (
      <AbsoluteFill style={{ background: "radial-gradient(ellipse 60% 30% at 30% 22%, rgba(255,255,255,0.06), transparent 70%), radial-gradient(ellipse 50% 25% at 75% 70%, rgba(255,255,255,0.05), transparent 70%), radial-gradient(ellipse 80% 60% at 50% 50%, transparent 60%, rgba(0,0,0,0.35) 100%)" }}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          {Array.from({ length: 70 }, (_, i) => <circle key={i} cx={random(`dx${i}`) * 1080} cy={random(`dy${i}`) * 1920} r={1 + random(`dr${i}`) * 2.4} fill="rgba(242,240,230,0.16)" />)}
        </svg>
      </AbsoluteFill>
    );
  }
  if (k.texture === "halftone") {
    return (
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <defs>
          <pattern id="riso-dot" width="20" height="20" patternUnits="userSpaceOnUse" patternTransform="rotate(18)"><circle cx="10" cy="10" r="5.5" fill={k.accent} /></pattern>
          <linearGradient id="riso-fade" x1="0" y1="0" x2="1" y2="1"><stop offset="0.55" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity="1" /></linearGradient>
          <mask id="riso-mask"><rect width="1080" height="1920" fill="url(#riso-fade)" /></mask>
        </defs>
        <rect width="1080" height="1920" fill="url(#riso-dot)" mask="url(#riso-mask)" opacity={0.2} />
        <circle cx={980} cy={140} r={230} fill={k.accent} opacity={0.09} />
      </svg>
    );
  }
  if (k.texture === "panel") {
    return (
      <>
        <div style={{ position: "absolute", left: 36, top: 52, right: 36, bottom: 52, background: k.panel, borderRadius: 26, boxShadow: "0 10px 28px rgba(0,0,0,0.16)" }} />
        <div style={{ position: "absolute", left: 36, right: 36, top: 128, height: 78, background: k.accent }} />
        <div style={{ position: "absolute", left: 36, right: 36, top: 1774, height: 18, background: k.accent }} />
      </>
    );
  }
  return null;
};

/* The chalk skin's rough edge on every stroke and letter. */
const ChalkFilter: React.FC = () => (
  <svg width="0" height="0" style={{ position: "absolute" }}>
    <filter id="lc-chalk"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="7" result="n" /><feDisplacementMap in="SourceGraphic" in2="n" scale="3.2" /></filter>
  </svg>
);

export const Paper: React.FC<{ children?: React.ReactNode }> = ({ children }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [1, 1.035], CLAMP);
  const pencil = React.useContext(PencilCtx);
  const grain = { grain: 0.35, contour: 0.16, halftone: 0.3, torn: 0.28 }[k.texture] ?? 0;
  const behind = React.useContext(BehindCtx), lift = React.useContext(LiftCtx);
  const up = React.useContext(UpCtx);
  /* The page the other way up: its drawing goes to the top and its words stand under it. */
  if (up) {
    const all = React.Children.toArray(children), wordy = (c: React.ReactNode) => React.isValidElement(c) && ([Kicker, Head, Source] as unknown[]).includes(c.type);
    children = <>{all.filter(wordy)}<AbsoluteFill style={{ transform: `translateY(${-up}px)` }}>{all.filter((c) => !wordy(c))}</AbsoluteFill></>;
  }
  if (behind) {
    return (
      <AbsoluteFill style={{ background: "#000" }}>
        <AbsoluteFill style={{ transform: `scale(${1 + (drift - 1) * 2})` }}><Picture src={behind.src} style={behind.screenshot ? SOFT : undefined} /></AbsoluteFill>
        <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,0.44) 0%, rgba(0,0,0,${VEIL}) 34%, rgba(0,0,0,${VEIL}) ${behind.deep ? 86 : 62}%, rgba(0,0,0,0.2) 100%)` }} />
        <AbsoluteFill style={lift === 1 ? undefined : { transform: `scale(${lift})`, transformOrigin: "50% 0" }}>{children}</AbsoluteFill>
        <Snow color="rgba(255,255,255,0.7)" />
      </AbsoluteFill>
    );
  }
  return (
    <AbsoluteFill style={{ background: k.bg }}>
      {pencil && k.pencil ? <Sequence from={4} durationInFrames={27}><Audio src={staticFile(pencil)} volume={0.3} /></Sequence> : null}
      <Backdrop />
      {k.texture === "slate" ? <ChalkFilter /> : null}
      <AbsoluteFill style={{ transform: `scale(${drift * lift})`, transformOrigin: lift === 1 ? "50% 40%" : "50% 0", filter: k.texture === "slate" ? "url(#lc-chalk)" : undefined }}>{children}</AbsoluteFill>
      <Snow color={k.dark ? "rgba(255,255,255,0.6)" : "rgba(120,140,165,0.55)"} />
      {grain ? (
        <svg width="100%" height="100%" style={{ position: "absolute", inset: 0, mixBlendMode: "multiply", opacity: grain, pointerEvents: "none" }}>
          <filter id="grain"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" /><feColorMatrix values="0 0 0 0 0.45  0 0 0 0 0.4  0 0 0 0 0.33  0 0 0 0.55 0" /></filter>
          <rect width="100%" height="100%" filter="url(#grain)" />
        </svg>
      ) : null}
    </AbsoluteFill>
  );
};

/* How far a drawing goes up when the words stand under it, and where they then begin. */
const LowCtx = React.createContext(0), UpCtx = React.createContext(0);
/* Slow, sparse snow: only when the film asks for it. */
const Snow: React.FC<{ color: string }> = ({ color }) => {
  const on = React.useContext(SnowCtx);
  const frame = useCurrentFrame();
  if (!on) return null;
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, pointerEvents: "none" }}>
      {Array.from({ length: 46 }, (_, i) => {
        const sp = 1.2 + random(`sp${i}`) * 2.2, r = 3 + random(`r${i}`) * 6;
        const y = ((random(`y${i}`) * 2100 + frame * sp) % 2100) - 90;
        const x = random(`x${i}`) * 1080 + Math.sin(frame / (22 + (i % 7)) + i) * 18;
        return <circle key={i} cx={x} cy={y} r={r} fill={color} />;
      })}
    </svg>
  );
};

/* A strip of masking tape holding a photo to the page. */
const Tape: React.FC<{ x: number; y: number; rot: number }> = ({ x, y, rot }) => (
  <div style={{ position: "absolute", left: x, top: y, width: 190, height: 58, background: "rgba(236,222,180,0.82)", transform: `rotate(${rot}deg)`,
    boxShadow: "0 2px 6px rgba(60,45,25,0.18)" }} />
);

const FLEX: Record<string, string> = { left: "flex-start", center: "center", right: "flex-end" };
const solid = (c: string) => (/^#[0-9a-f]{6}$/i.test(c) ? c : "#ffffff");
export const Kicker: React.FC<{ text?: string; accent: string }> = ({ text, accent }) => {
  const k = useSkin(), m = React.useContext(MixCtx), low = React.useContext(LowCtx), ink = k.texture === "panel" ? k.kick : accent;
  if (text && m.kicker && m.kicker !== "plain") return (
    <div style={{ position: "absolute", top: (low ? low - 88 : 142), left: 80, right: 80, display: "flex", alignItems: "center", gap: 22, justifyContent: FLEX[m.side || "left"], fontFamily: k.latin, fontWeight: 700, fontSize: 36, lineHeight: "46px", letterSpacing: 1.2, whiteSpace: "nowrap", color: ink }}>
      {m.kicker === "chip" ? <span style={{ background: ink, color: light(solid(ink)) > 0.35 ? "#15130f" : "#ffffff", padding: "6px 20px 8px" }}>{text}</span>
        : <><span>{text}</span><span style={{ width: 170, height: 5, background: ink, opacity: 0.75 }} /></>}
    </div>
  );
  return text ? (
    <div style={{ position: "absolute", top: low ? low - 80 : 150, textAlign: (m.side as "left") || undefined, left: 80, right: 80, fontFamily: k.latin, fontWeight: k.fonts.latin === "dmsans" ? 700 : undefined, fontSize: 40, lineHeight: "50px",
      color: k.texture === "panel" ? k.kick : accent, letterSpacing: 1.5, textTransform: "uppercase", whiteSpace: "nowrap", overflow: "hidden" }}>
      {text}
    </div>
  ) : null;
};

/* A headline's words as the film's mix brings them in: line by line, whole by the tenth frame or so. */
const byLine = (text: string) => { let open = false; return String(text || "").split("\n").map((line) => { const n = (line.match(/\*/g) || []).length, out = `${open ? "*" : ""}${line}`; if (n % 2) open = !open; return open ? `${out}*` : out; }); };
const Coming: React.FC<{ text: string; start?: number }> = ({ text, start }) => {
  const how = React.useContext(MixCtx).words, frame = useCurrentFrame();
  if (!how || how === "still") return <Rich text={text} start={start} />;
  return <>{byLine(text).map((line, i) => {
    const t = interpolate(frame, [1 + i * 3, 9 + i * 3], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) }), body = <Rich text={line} start={(start ?? 4) + 6 + i * 3} />;
    if (how === "mask") return <span key={i} style={{ display: "block", overflow: "hidden", padding: "0 12px", margin: "0 -12px" }}><span style={{ display: "block", transform: `translateY(${(1 - t) * 105}%)` }}>{body}</span></span>;
    return <span key={i} style={{ display: "block", ...(how === "wipe" ? { clipPath: `inset(-10% ${((1 - t) * 104 - 4).toFixed(1)}% -10% -4%)` } : how === "grow" ? { opacity: t, transform: `scale(${0.86 + 0.14 * t})` } : { opacity: t, transform: `translateY(${(1 - t) * 46}px)` }) }}>{body}</span>;
  })}</>;
};

/* The scene's headline: sized so its longest written line fits the page (never larger than `size`). The riso skin
   prints it twice, the second ink a few pixels off; the collage puts it on a strip of torn paper. */
export const Head: React.FC<{ w: Words; top?: number; size?: number; color?: string; start?: number }> = ({ w, top = 230, size = 82, color, start }) => {
  const k = useSkin();
  const m = React.useContext(MixCtx), low = React.useContext(LowCtx);
  if (low && top === 230) top = low;
  const px = fitIn(k, w.ja, 920, size * (Number(m.size) || 1), undefined, true);
  const lines = String(w.ja || "").split("\n").length;
  const en = Math.round(size * 0.46);
  const lead = isTall(w.ja) ? 1.55 : 1.32;
  const tall = lines * px * lead + (w.en ? 18 + en * 1.25 * Math.ceil(textEm(w.en) * en / 920 + 0.01) : 0);
  const face = { fontFamily: k.head, fontWeight: headWeight(k), fontSize: px, lineHeight: lead, whiteSpace: "pre-line" as const };
  return (
    <>
      {k.texture === "torn" ? <Torn x={52} y={top - 30} w={976} h={tall + 64} seed={`head-${w.ja}`} /> : null}
      <div style={{ position: "absolute", top, left: 80, right: 80, textAlign: (m.side as "left") || undefined, color: color ?? k.ink }}>
        {k.misregister ? <div aria-hidden="true" style={{ ...face, position: "absolute", left: k.misregister, top: k.misregister * 0.6, width: "100%", color: k.accent, opacity: 0.85, mixBlendMode: "multiply" }}>{String(w.ja || "").replace(/\*/g, "")}</div> : null}
        <div style={{ ...face, position: "relative", mixBlendMode: k.misregister ? "multiply" : undefined }}><Coming text={w.ja} start={start} /></div>
        {w.en ? <div style={{ fontFamily: k.latin, fontSize: en, lineHeight: 1.25, marginTop: 18, opacity: 0.82 }}>{w.en}</div> : null}
      </div>
    </>
  );
};

export const Source: React.FC<{ text?: string }> = ({ text }) => {
  const k = useSkin();
  const ja = React.useContext(JaCtx), lift = React.useContext(LiftCtx);  // stays under the spoken words, at its own size
  return text ? <div style={{ position: "absolute", ...(lift === 1 ? { bottom: 210 } : { top: 1672 / lift }), left: 80, right: 80, fontFamily: k.head, fontSize: 30 / lift, color: k.soft }}>{ja ? "出典 / " : ""}Source: {text}</div> : null;
};

const Caption: React.FC<{ w?: Words; top: number; left?: number; right?: number; size?: number; align?: "left" | "center" | "right"; start?: number }> = ({ w, top, left = 80, right = 80, size = 54, align = "center", start }) => {
  const k = useSkin();
  return w ? (
    <div style={{ position: "absolute", top, left, right, textAlign: align }}>
      <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitIn(k, w.ja, 1080 - left - right, size), lineHeight: 1.25, color: k.ink, whiteSpace: "pre-line" }}><Rich text={w.ja} start={start} /></div>
      {w.en ? <div style={{ fontFamily: k.latin, fontSize: Math.round(size * 0.56), lineHeight: 1.2, color: k.soft }}>{w.en}</div> : null}
    </div>
  ) : null;
};

const isVideo = (src: string) => /\.(mp4|mov|webm|m4v)$/i.test(src || "");
const Picture: React.FC<{ src: string; style?: React.CSSProperties }> = ({ src, style }) =>
  isVideo(src) ? <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />
    : <Img src={staticFile(src)} style={{ width: "100%", height: "100%", objectFit: "cover", ...style }} />;

/* ---------- the drawn icons (a 200 x 200 box around 0, 0) ---------- */
type Line = { pts: Pt[]; accent?: boolean; w?: number };
const star = (r1: number, r2: number): Pt[] => Array.from({ length: 11 }, (_, i) => {
  const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? r2 : r1;
  return [Math.cos(a) * r, Math.sin(a) * r] as Pt;
});
const flakeArm = (a: number, sg: number): Line => {
  const bx = sg * 58 * Math.cos(a), by = sg * 58 * Math.sin(a), back = a + (sg > 0 ? 0 : Math.PI);
  return { pts: [[bx - 24 * Math.cos(back - 0.8), by - 24 * Math.sin(back - 0.8)], [bx, by], [bx - 24 * Math.cos(back + 0.8), by - 24 * Math.sin(back + 0.8)]], accent: true, w: 7 };
};
const ICON_LINES: Record<IconName, Line[]> = {
  tent: [{ pts: [[-90, 70], [0, -80], [90, 70], [-90, 70]] }, { pts: [[0, -80], [-22, 70]], accent: true }, { pts: [[-110, 76], [110, 72]], w: 7 }],
  car: [{ pts: [[-95, 30], [-95, -2], [-62, -10], [-36, -46], [42, -46], [66, -10], [95, -4], [95, 30], [-95, 30]] },
    { pts: circlePts(-50, 36, 18, 14), accent: true }, { pts: circlePts(50, 36, 18, 14), accent: true }, { pts: [[-30, -40], [-26, -12], [55, -12]], w: 6 }],
  kotatsu: [{ pts: [[-92, -10], [92, -13]] }, { pts: [[-86, -6], [-106, 62], [-62, 52], [-22, 64], [18, 52], [58, 64], [106, 56], [86, -8]], accent: true },
    { pts: [[-42, -16], [-34, -72], [34, -74], [42, -16]], w: 7 }],
  laptop: [{ pts: [[-62, -62], [62, -62], [62, 22], [-62, 22], [-62, -62]] }, { pts: [[-88, 46], [88, 46], [62, 22], [-62, 22], [-88, 46]], accent: true }],
  wifi: [{ pts: circlePts(0, 60, 34, 10, -Math.PI * 0.78, -Math.PI * 0.22) }, { pts: circlePts(0, 60, 70, 14, -Math.PI * 0.78, -Math.PI * 0.22) },
    { pts: circlePts(0, 60, 106, 18, -Math.PI * 0.78, -Math.PI * 0.22) }, { pts: circlePts(0, 60, 7, 8), accent: true, w: 12 }],
  shower: [{ pts: [[-70, 92], [-70, -72], [12, -72], [12, -52]] }, { pts: [[-24, -50], [46, -50]] },
    { pts: [[-12, -28], [-17, -6]], accent: true }, { pts: [[12, -28], [12, -4]], accent: true }, { pts: [[36, -28], [41, -6]], accent: true },
    { pts: [[0, 10], [-4, 32]], accent: true }, { pts: [[24, 10], [28, 32]], accent: true }],
  fire: [{ pts: [[0, -92], [30, -42], [50, 0], [40, 40], [0, 60], [-40, 40], [-50, 0], [-26, -30], [-10, -10], [0, -92]], accent: true },
    { pts: [[0, -20], [16, 12], [0, 42], [-16, 12], [0, -20]] }, { pts: [[-72, 84], [72, 58]] }, { pts: [[-72, 58], [72, 84]] }],
  star: [{ pts: star(92, 38), accent: true }],
  snowflake: [0, 1, 2].flatMap((k): Line[] => {
    const a = (k * Math.PI) / 3;
    return [{ pts: [[-92 * Math.cos(a), -92 * Math.sin(a)], [92 * Math.cos(a), 92 * Math.sin(a)]] }, flakeArm(a, 1), flakeArm(a, -1)];
  }),
  mountain: [{ pts: [[-100, 72], [-42, -36], [-12, 4], [30, -72], [100, 72], [-100, 72]] }, { pts: [[12, -40], [30, -72], [50, -34], [36, -40], [24, -30], [12, -40]], accent: true, w: 7 }],
  mug: [{ pts: [[-52, -48], [-46, 72], [46, 72], [52, -48], [-52, -48]] }, { pts: [[52, -22], [82, -18], [82, 32], [48, 38]] },
    { pts: [[-16, -62], [-6, -80], [-16, -98]], accent: true, w: 7 }, { pts: [[16, -62], [26, -80], [16, -98]], accent: true, w: 7 }],
  sun: [{ pts: circlePts(0, 0, 42, 20), accent: true }, ...Array.from({ length: 8 }, (_, i): Line => {
    const a = (i * Math.PI) / 4;
    return { pts: [[Math.cos(a) * 62, Math.sin(a) * 62], [Math.cos(a) * 92, Math.sin(a) * 92]], w: 8 };
  })],
  moon: [{ pts: [...circlePts(0, 0, 74, 22, Math.PI * 0.32, Math.PI * 1.68), ...circlePts(34, -6, 62, 18, Math.PI * 1.48, Math.PI * 0.55)], accent: true },
    { pts: star(18, 8).map(([x, y]) => [x + 66, y - 62] as Pt), w: 5 }],
  toilet: [{ pts: [[-64, -92], [-12, -92], [-12, -22], [-64, -22], [-64, -92]] }, { pts: [[-64, -22], [74, -22], [62, 18], [22, 40], [32, 92], [-42, 92], [-32, 40], [-64, 18], [-64, -22]], accent: true }],
  dumbbell: [{ pts: [[-58, 0], [58, 0]], w: 12 }, { pts: [[-80, -44], [-58, -44], [-58, 44], [-80, 44], [-80, -44]], accent: true }, { pts: [[58, -44], [80, -44], [80, 44], [58, 44], [58, -44]], accent: true },
    { pts: [[-98, -26], [-80, -26], [-80, 26], [-98, 26]] }, { pts: [[98, -26], [80, -26], [80, 26], [98, 26]] }],
  parking: [{ pts: [[-82, -82], [82, -82], [82, 82], [-82, 82], [-82, -82]] }, { pts: [[-30, 60], [-30, -52], [20, -52], [46, -36], [46, -10], [20, 6], [-30, 6]], accent: true, w: 12 }],
};
/* One icon, drawn on at `start`, `scale` times its 200 px box, centred on (cx, cy). */
const DrawnIcon: React.FC<{ name: IconName; cx: number; cy: number; scale?: number; start?: number; accent: string; seed: string }> = ({ name, cx, cy, scale = 1, start = 0, accent, seed }) => {
  const k = useSkin();
  return (
    <>{(ICON_LINES[name] || ICON_LINES.star).map((l, j) => (
      <Stroke key={j} seed={`${seed}-${j}`} start={start + j * 3} dur={9} width={(l.w ?? 9) * Math.max(0.7, scale)} color={l.accent ? accent : k.ink}
        pts={l.pts.map(([x, y]) => [cx + x * scale, cy + y * scale] as Pt)} />
    ))}</>
  );
};

/* ---------- the mascot: a little drawn cow face on a sticker, with an idle wobble (no words on it) ---------- */
const Cow: React.FC<{ at: Mascot; accent: string }> = ({ at, accent }) => {
  const frame = useCurrentFrame();
  const pos = at === true ? "br" : at;
  const x = pos === "tl" || pos === "bl" ? 90 : 760, y = pos === "tl" || pos === "tr" ? 360 : 1250;
  const rot = noise2D("cow-r", frame / 45, 0) * 6, bob = noise2D("cow-y", 0, frame / 38) * 10;
  const pop = interpolate(frame, [2, 12], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.8)) });
  const blink = frame % 70 > 64 ? 0.15 : 1;
  return (
    <svg width="230" height="230" viewBox="-115 -115 230 230" style={{ position: "absolute", left: x, top: y + bob, transform: `rotate(${rot}deg) scale(${pop})`,
      filter: "drop-shadow(0 8px 14px rgba(0,0,0,0.35))" }}>
      <circle r={108} fill="#fff" />
      <ellipse cx={-70} cy={-46} rx={28} ry={16} fill="#fff" stroke={INK} strokeWidth={6} transform="rotate(-24 -70 -46)" />
      <ellipse cx={70} cy={-46} rx={28} ry={16} fill="#fff" stroke={INK} strokeWidth={6} transform="rotate(24 70 -46)" />
      <path d="M -34 -66 Q -40 -92 -26 -98" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
      <path d="M 34 -66 Q 40 -92 26 -98" fill="none" stroke={INK} strokeWidth={6} strokeLinecap="round" />
      <path d="M -54 -40 C -60 -84 60 -84 54 -40 C 62 0 52 30 0 34 C -52 30 -62 0 -54 -40 Z" fill="#fff" stroke={INK} strokeWidth={6} />
      <path d="M 18 -70 C 40 -72 50 -52 36 -40 C 24 -32 10 -48 18 -70 Z" fill={INK} opacity={0.85} />
      <ellipse cx={-22} cy={-24} rx={7} ry={9 * blink} fill={INK} />
      <ellipse cx={22} cy={-24} rx={7} ry={9 * blink} fill={INK} />
      <ellipse cx={0} cy={30} rx={50} ry={32} fill="#f5b8b0" stroke={INK} strokeWidth={6} />
      <ellipse cx={-17} cy={28} rx={6} ry={8} fill={INK} />
      <ellipse cx={17} cy={28} rx={6} ry={8} fill={INK} />
      <path d="M -14 48 Q 0 56 14 48" fill="none" stroke={INK} strokeWidth={5} strokeLinecap="round" />
      <circle cx={-46} cy={4} r={7} fill={accent} opacity={0.45} />
      <circle cx={46} cy={4} r={7} fill={accent} opacity={0.45} />
    </svg>
  );
};

/* ---------- scenes ---------- */
/* The feed's frame: the title over the picture, treated the skin's way (a shade, contour lines, a blueprint band, a
   slate, a riso panel, a station sign, torn paper), so explainers next to each other in a feed look different. */
const CoverTitle: React.FC<{ s: { ja: string; en?: string; kicker?: string }; accent: string; px: number; start?: number }> = ({ s, accent, px, start = 2 }) => {
  const k = useSkin();
  const lines = String(s.ja || "").split("\n").length;
  const bottom = 230 + lines * px * 1.28 + (s.en ? 20 + 46 * 1.25 * Math.ceil((textEm(s.en) * 46) / 920 + 0.01) : 0);
  const light = ["riso", "sign", "torn"].includes(k.cover);  // dark words on a light panel
  const side = React.useContext(MixCtx).side as "left" | undefined;
  const ink = light ? k.ink : "#fff";
  const face = { fontFamily: k.head, fontWeight: headWeight(k), fontSize: px, lineHeight: 1.28, whiteSpace: "pre-line" as const };
  const panel = (bg: string, extra: React.CSSProperties = {}) => (
    <div style={{ position: "absolute", left: 40, right: 40, top: 110, height: bottom - 70, background: bg, borderRadius: 18, ...extra }} />
  );
  return (
    <>
      {k.cover === "band" ? (
        <>
          {panel("rgba(31, 78, 121, 0.86)", { borderRadius: 0, border: "3px solid rgba(255,255,255,0.5)" })}
          <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
            <defs><pattern id="cv-grid" width="54" height="54" patternUnits="userSpaceOnUse"><path d="M54 0H0V54" fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth={2} /></pattern></defs>
            <rect x={40} y={110} width={1000} height={bottom - 70} fill="url(#cv-grid)" />
          </svg>
        </>
      ) : null}
      {k.cover === "slate" ? panel("rgba(34, 48, 43, 0.9)", { boxShadow: "inset 0 0 0 10px rgba(120, 92, 60, 0.85)" }) : null}
      {k.cover === "riso" ? panel("rgba(247, 243, 234, 0.95)", { borderRadius: 4 }) : null}
      {k.cover === "sign" ? (
        <>
          {panel("#ffffff", { boxShadow: "0 10px 30px rgba(0,0,0,0.35)" })}
          <div style={{ position: "absolute", left: 40, right: 40, top: 128, height: 78, background: k.accent }} />
          <div style={{ position: "absolute", left: 40, right: 40, top: bottom + 22, height: 16, background: k.accent, borderRadius: "0 0 18px 18px" }} />
        </>
      ) : null}
      {k.cover === "torn" ? <><Torn x={44} y={118} w={992} h={bottom - 80} seed="cover-torn" /><Tape x={18} y={86} rot={-14} /><Tape x={872} y={90} rot={12} /></> : null}
      {k.cover === "contour" ? (
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0, opacity: 0.4 }}>
          {Array.from({ length: 9 }, (_, i) => <path key={i} d={dOf(Array.from({ length: 49 }, (_, j) => {
            const a = (j / 48) * Math.PI * 2, r = (120 + i * 75) * (1 + 0.2 * noise2D("cv-hill", Math.cos(a) * 0.9 + i * 0.04, Math.sin(a) * 0.9));
            return [900 + Math.cos(a) * r * 1.3, 260 + Math.sin(a) * r] as Pt;
          })) + " Z"} fill="none" stroke="#fff" strokeWidth={i % 4 === 3 ? 4 : 2.2} />)}
        </svg>
      ) : null}
      <div style={{ position: "absolute", top: 150, left: 80, right: 80, fontFamily: k.latin, fontWeight: k.fonts.latin === "dmsans" ? 700 : undefined, fontSize: 40, lineHeight: "50px",
        color: k.cover === "sign" ? "#fff" : k.cover === "riso" || k.cover === "torn" ? k.accent : k.kick, textTransform: "uppercase", letterSpacing: 1.5, whiteSpace: "nowrap", overflow: "hidden",
        textAlign: side, textShadow: light || k.cover === "sign" ? undefined : "0 2px 12px rgba(0,0,0,0.45)" }}>{s.kicker}</div>
      <div style={{ position: "absolute", top: 230, left: 80, right: 80, textAlign: side, color: ink, textShadow: light ? undefined : "0 4px 24px rgba(0,0,0,0.5)" }}>
        {k.misregister ? <div aria-hidden="true" style={{ ...face, position: "absolute", left: k.misregister, top: k.misregister * 0.6, width: "100%", color: k.accent, opacity: 0.85, mixBlendMode: "multiply" }}>{String(s.ja || "").replace(/\*/g, "")}</div> : null}
        <div style={{ ...face, position: "relative", mixBlendMode: k.misregister ? "multiply" : undefined }}><Rich text={s.ja} start={start} white={!light} /></div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 46, lineHeight: 1.25, marginTop: 20 }}>{s.en}</div> : null}
      </div>
      {["shade", "contour", "slate"].includes(k.cover) && !("big" in s && (s as { big?: string }).big) ? (
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          <Stroke seed="cover-u" start={4} dur={14} width={10} color={accent} pts={[[90, bottom + 40], [380, bottom + 32], [700, bottom + 45], [960, bottom + 30]]} />
        </svg>
      ) : null}
    </>
  );
};

/* What a cover or an end without a picture stands on: the accent, darkened so white words always read. */
const PLAIN = "linear-gradient(170deg, rgba(0,0,0,0.2) 0%, rgba(0,0,0,0.44) 100%)";
const light = (hex: string) => rgb(hex).map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((n, v, i) => n + v * [0.2126, 0.7152, 0.0722][i], 0);
/** The accent as that ground: a pale one goes darker until white words have 4.5:1 where PLAIN shades it least. */
const ground = (accent: string) => {
  let c = accent;
  while (1.05 / (light(mix(c, "#000000", 0.2)) + 0.05) < 4.5) c = mix(c, "#000000", 0.08);
  return c;
};

/* Words on footage: a veil dark enough for white on snow (4.5:1) where the words stand, lighter above and below, and an accent light enough to read on it. */
const VEIL = 0.58;
const onDark = (accent: string) => {
  let c = accent;
  while ((light(c) + 0.05) / (light(mix("#ffffff", "#000000", VEIL)) + 0.05) < 3) c = mix(c, "#ffffff", 0.1);
  return c;
};
const Behind: React.FC<{ s: { src?: string; screenshot?: boolean }; deep?: boolean; accent: string; children: (accent: string) => React.ReactNode }> = ({ s: { src, screenshot }, deep, accent, children }) => {
  const k = useSkin();
  if (!src) return <>{children(accent)}</>;
  const lit: Skin = { ...k, ink: "#ffffff", soft: "rgba(255,255,255,0.88)", line: "#ffffff", mark: mix(ground(accent), "#000000", 0.2), kick: "#ffffff", panel: "#1d1d1d", no: "#ff6b5e", texture: "film", misregister: undefined, dark: true };
  return <SkinCtx.Provider value={lit}><BehindCtx.Provider value={{ src, deep, screenshot }}>{children(onDark(accent))}</BehindCtx.Provider></SkinCtx.Provider>;
};

const Cover: React.FC<{ s: Extract<ExplainerScene, { kind: "cover" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const scale = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.08], CLAMP);
  const m = React.useContext(MixCtx), px = fitIn(k, s.ja, 895, 96 * (Number(m.size) || 1));
  // Where the title stands: at the top, or moved down as one piece; the shade over the picture goes with it.
  const titleH = String(s.ja || "").split("\n").length * px * 1.28 + (s.en ? 80 : 0), down = m.cover === "low" ? Math.max(0, 1330 - 230 - titleH) : m.cover === "middle" ? Math.max(0, 900 - 230 - titleH / 2) : 0;
  // An app's own words under a headline that stands on no panel: the screen is out of focus and darker down to there.
  const under = s.src && s.screenshot && ["shade", "contour"].includes(k.cover) ? 230 + (String(s.ja || "").split("\n").length + (s.en ? 1 : 0)) * px * 1.28 + 40 : 0;
  const fade = `linear-gradient(180deg, #000 ${under}px, transparent ${under + 90}px)`;
  // White words straight on the picture need it darker; words on their own panel do not, and the footage keeps its light.
  const boxed = ["band", "slate", "riso", "sign", "torn"].includes(k.cover) && !s.big;
  const veil = boxed ? `linear-gradient(180deg, transparent 60%, rgba(0,0,0,${(s as { say?: string }).say ? 0.45 : 0}) 100%)` : "linear-gradient(180deg, rgba(0,0,0,0.55) 0%, rgba(0,0,0,0.05) 45%, rgba(0,0,0,0.45) 100%)";
  const mid = (100 * (230 + down + titleH / 2)) / 1920, placed = down && !boxed ? `linear-gradient(180deg, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.12) ${(mid - 24).toFixed(0)}%, rgba(0,0,0,0.58) ${mid.toFixed(0)}%, rgba(0,0,0,0.2) ${(mid + 24).toFixed(0)}%, rgba(0,0,0,0.3) 100%)` : veil;
  return (
    <AbsoluteFill style={{ background: s.src ? "#000" : ground(accent) }}>
      {s.src ? <AbsoluteFill style={{ transform: `scale(${scale})` }}><Picture src={s.src} /></AbsoluteFill> : null}
      {under && s.src ? <AbsoluteFill style={{ maskImage: fade, WebkitMaskImage: fade }}><Picture src={s.src} style={SOFT} /><AbsoluteFill style={{ background: "rgba(0,0,0,0.5)" }} /></AbsoluteFill> : null}
      <AbsoluteFill style={{ background: s.src ? placed : PLAIN }} />
      <AbsoluteFill style={down ? { transform: `translateY(${down}px)` } : undefined}><CoverTitle s={s} accent={accent} px={px} /></AbsoluteFill>
      {s.big ? (
        /* The payoff is on screen from frame 0: the number first, the question after. */
        <div style={{ position: "absolute", top: 780, left: 40, right: 40, textAlign: "center", fontFamily: k.num, fontWeight: k.fonts.num === "dela" ? undefined : 700,
          fontSize: Math.min(190, Math.floor(1500 / Math.max(4, s.big.length))), color: "#fff", letterSpacing: -4, textShadow: "0 8px 40px rgba(0,0,0,0.55)", whiteSpace: "nowrap" }}>{s.big}</div>
      ) : null}
      {s.source ? (
        <div style={{ position: "absolute", top: 1050, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div style={{ background: "rgba(20,18,16,0.62)", borderRadius: 14, padding: "10px 22px", maxWidth: 900, textAlign: "center",
            fontFamily: k.head, fontSize: 30, lineHeight: 1.4, color: "#fff" }}>{s.source}</div>
        </div>
      ) : null}
      <Snow color="rgba(255,255,255,0.85)" />
      {s.mascot ? <Cow at={s.mascot} accent={accent} /> : null}
    </AbsoluteFill>
  );
};

/* What rings a big number, the skin's way: a drawn ring (paper), a spot height on a contour (contour), a dimension
   line (blueprint), a bar under it (station sign). */
const NumberFrame: React.FC<{ accent: string; cy?: number }> = ({ accent, cy = 930 }) => {
  const k = useSkin();
  if (k.frame === "spot") {
    const line: Pt[] = Array.from({ length: 23 }, (_, i) => [100 + i * 40, cy + 150 + Math.sin(i / 3.2) * 18] as Pt);
    return (
      <>
        <Stroke seed="num-spot" start={6} dur={18} width={7} color={k.line} pts={line} />
        <Stroke seed="num-tri" start={18} dur={8} width={6} color={accent} fill={accent} pts={[[150, line[1][1] - 6], [176, line[1][1] - 50], [202, line[1][1] - 6], [150, line[1][1] - 6]]} />
      </>
    );
  }
  if (k.frame === "dimension") {
    const y = cy + 150;
    return (
      <>
        <Stroke seed="dim-l" start={6} dur={6} width={6} pts={[[120, y - 60], [120, y + 30]]} />
        <Stroke seed="dim-r" start={6} dur={6} width={6} pts={[[960, y - 60], [960, y + 30]]} />
        <Stroke seed="dim-m" start={10} dur={14} width={6} color={accent} pts={[[124, y], [956, y]]} />
        <Stroke seed="dim-a1" start={20} dur={5} width={6} color={accent} pts={[[160, y - 22], [124, y], [160, y + 22]]} />
        <Stroke seed="dim-a2" start={20} dur={5} width={6} color={accent} pts={[[920, y - 22], [956, y], [920, y + 22]]} />
      </>
    );
  }
  if (k.frame === "underline") return <rect x={200} y={cy + 140} width={680} height={22} rx={11} fill={accent} />;
  return (
    <Stroke seed="num-ring" start={8} dur={18} width={8} pts={Array.from({ length: 34 }, (_, i) => {
      const a = (i / 32) * Math.PI * 2 - 0.6;
      return [540 + Math.cos(a) * 470, cy + Math.sin(a) * 210] as Pt;
    })} />
  );
};

// As many decimals as the number was written with: 11.5 must never be shown as 12.
const places = (v: number) => Math.min(3, (String(v).split(".")[1] ?? "").length);

const NumberScene: React.FC<{ s: Extract<ExplainerScene, { kind: "number" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const v = interpolate(frame, [0, 22], [0, s.value], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const shown = `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(s.decimals ?? places(s.value))}`;
  const word = /^[A-Za-z]/.test(s.unit || "");  // "40 minutes", but "40分"
  const width = k.fonts.num === "dela" ? delaEm : textEm;
  const final = `${s.value < 0 ? "−" : ""}${Math.abs(s.value).toFixed(s.decimals ?? places(s.value))}`;  // sized once: it must not shrink while it counts up
  const size = Math.min(250, Math.floor((word ? 750 : 820) / Math.max(1, width(final) + width(s.unit || "") * 0.48 + (word ? 0.18 : 0))));
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} />
      <div style={{ position: "absolute", top: 760, left: 0, right: 0, textAlign: "center", fontFamily: k.num, fontWeight: numWeight(k), fontSize: size, color: accent, letterSpacing: -6, whiteSpace: "nowrap" }}>
        {shown}<span style={{ fontSize: Math.round(size * 0.48), marginLeft: word ? Math.round(size * 0.18) : 0, letterSpacing: word ? 0 : undefined }}>{s.unit}</span>
      </div>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}><NumberFrame accent={accent} /></svg>
      <Source text={s.source} />
    </Paper>
  );
};

const Tally: React.FC<{ s: Extract<ExplainerScene, { kind: "tally" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const marks: React.ReactNode[] = [];
  const per = 3; // frames per mark
  for (let i = 0; i < Math.min(45, s.count); i++) {
    const g = Math.floor(i / 5), m = i % 5, gx = 120 + (g % 3) * 300, gy = 900 + Math.floor(g / 3) * 300;
    const pts: Pt[] = m < 4 ? [[gx + m * 50, gy], [gx + m * 50 + 6, gy + 200]] : [[gx - 30, gy + 150], [gx + 200, gy + 40]];
    marks.push(<Stroke key={i} seed={`t${i}`} start={4 + i * per} dur={6} width={12} color={m === 4 ? accent : k.ink} pts={pts} />);
  }
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>{marks}</svg>
      <Source text={s.source} />
    </Paper>
  );
};

const ListScene: React.FC<{ s: Extract<ExplainerScene, { kind: "checklist" | "nogo" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const nogo = s.kind === "nogo";
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      {s.items.map((it, i) => {
        const y = 760 + i * 190, start = 6 + i * 7;
        return (
          <React.Fragment key={i}>
            <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
              <Stroke seed={`box${i}`} start={start - 4} dur={8} width={7} pts={[[90, y], [190, y + 4], [186, y + 104], [92, y + 100], [90, y]]} />
              {nogo ? (
                <>
                  <Stroke seed={`x1${i}`} start={start} dur={6} width={12} color={k.no} pts={[[100, y + 10], [180, y + 94]]} />
                  <Stroke seed={`x2${i}`} start={start + 3} dur={6} width={12} color={k.no} pts={[[180, y + 10], [100, y + 94]]} />
                </>
              ) : (
                <Stroke seed={`tick${i}`} start={start} dur={8} width={13} color={accent} pts={[[100, y + 50], [130, y + 88], [200, y - 16]]} />
              )}
            </svg>
            <div style={{ position: "absolute", top: y - 4, left: 240, right: 60 }}>
              <div style={{ ...small(k), fontSize: fitIn(k, it.ja, 780, 60), color: k.ink, whiteSpace: "nowrap", textDecoration: nogo ? "line-through" : undefined, textDecorationColor: k.no }}>{it.ja}</div>
              {it.en ? <div style={{ fontFamily: k.latin, fontSize: 32, color: k.soft, whiteSpace: "nowrap", overflow: "hidden" }}>{it.en}</div> : null}
            </div>
          </React.Fragment>
        );
      })}
      {s.note ? <div style={{ position: "absolute", bottom: 210, left: 80, right: 80, fontFamily: k.head, fontSize: 36, color: k.soft, whiteSpace: "pre-line" }}>{s.note}</div> : null}
    </Paper>
  );
};

const Card: React.FC<{ s: Extract<ExplainerScene, { kind: "card" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const push = interpolate(frame, [0, Math.max(1, durationInFrames)], [1, 1.07], CLAMP), mt = React.useContext(MixCtx);
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <div style={{ position: "absolute", top: 760, left: 70, width: 940, height: 705, background: "#fff", padding: 18, transform: `rotate(${mt.tilt === undefined ? -1.6 : (mt.tilt * 2.4).toFixed(2)}deg)`,
        boxShadow: "0 18px 40px rgba(60,45,25,0.28)" }}>
        <div style={{ width: "100%", height: "100%", overflow: "hidden" }}>
          <div style={{ width: "100%", height: "100%", transform: `scale(${push})` }}><Picture src={s.src} /></div>
        </div>
      </div>
      <Tape x={40} y={735} rot={-24} />
      <Tape x={860} y={720} rot={18} />
      {s.label ? (
        <>
          <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
            <Stroke seed="arrow" start={8} dur={12} width={9} color={accent} pts={[[300, 1620], [420, 1560], [520, 1420]]} />
            <Stroke seed="arrowhead" start={18} dur={6} width={9} color={accent} pts={[[470, 1440], [520, 1420], [522, 1474]]} />
          </svg>
          <div style={{ position: "absolute", top: 1600, left: 80, right: 80 }}>
            <div style={{ ...small(k), fontSize: fitIn(k, s.label.ja, 920, 54), color: k.ink, whiteSpace: "pre-line" }}>{s.label.ja}</div>
            {s.label.en ? <div style={{ fontFamily: k.latin, fontSize: 32, color: k.soft }}>{s.label.en}</div> : null}
          </div>
        </>
      ) : null}
    </Paper>
  );
};

const Route: React.FC<{ s: Extract<ExplainerScene, { kind: "route" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  // A schematic climb from the city to the mountain: left low, right high, drawn like a sketch on a napkin.
  const pts: Pt[] = [[130, 1450], [260, 1430], [380, 1400], [470, 1330], [560, 1270], [640, 1150], [720, 1060], [800, 960], [880, 900], [950, 860]];
  const t = interpolate(frame, [4, 34], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  const at = Math.min(pts.length - 1, t * (pts.length - 1));
  const a = pts[Math.floor(at)], b = pts[Math.min(pts.length - 1, Math.floor(at) + 1)], f = at - Math.floor(at);
  const car: Pt = [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f];
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="ground" start={0} dur={8} width={5} color={k.line} pts={[[100, 1500], [980, 1500]]} />
        <Stroke seed="route" start={4} dur={30} width={12} color={accent} pts={pts} />
        <circle cx={car[0]} cy={car[1]} r={22} fill={k.ink} />
        <Stroke seed="dot1" start={0} dur={6} width={10} pts={[[124, 1444], [136, 1456]]} />
      </svg>
      <div style={{ position: "absolute", top: 1530, left: 80, ...small(k), fontSize: 52 }}>{s.from.ja}<div style={{ fontFamily: k.latin, fontSize: 32 }}>{s.from.en}</div></div>
      <div style={{ position: "absolute", top: 720, right: 80, textAlign: "right", ...small(k), fontSize: 52 }}>{s.to.ja}<div style={{ fontFamily: k.latin, fontSize: 32 }}>{s.to.en}</div></div>
      {s.via ? <div style={{ position: "absolute", top: 1180, left: 120, fontFamily: k.latin, fontSize: 44, color: accent, transform: "rotate(-14deg)" }}>{s.via}</div> : null}
    </Paper>
  );
};

/* A thermometer whose mercury rises to the value (a second one beside it for a comparison). */
const signed = (v: number, d = 1) => `${v < 0 ? "−" : ""}${Math.abs(v).toFixed(Number.isInteger(v) ? 0 : d)}`;
const Thermo: React.FC<{ s: Extract<ExplainerScene, { kind: "thermo" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const vals = [s.value, ...(s.compare ? [s.compare.value] : [])];
  const lo = s.min ?? Math.floor((Math.min(...vals, 0) - 5) / 5) * 5, hi = s.max ?? Math.ceil((Math.max(...vals, 0) + 5) / 5) * 5;
  const top = 860, bottom = 1400, unit = s.unit ?? "℃";
  const yOf = (v: number) => bottom - ((v - lo) / Math.max(1e-6, hi - lo)) * (bottom - top);
  const step = hi - lo > 30 ? 10 : 5;
  const ticks = Array.from({ length: Math.floor((hi - lo) / step) + 1 }, (_, i) => lo + i * step);
  const solo = !s.compare;
  const one = (cx: number, value: number, label: Words | undefined, j: number, cool: boolean) => {
    const t = interpolate(frame, [6 + j * 10, 34 + j * 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    const v = lo + (value - lo) * t, level = yOf(v), color = cool ? k.cool : accent;
    return (
      <React.Fragment key={j}>
        <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
          <rect x={cx - 22} y={level} width={44} height={bottom + 40 - level} fill={color} opacity={0.9} rx={10} />
          <circle cx={cx} cy={bottom + 70} r={60} fill={color} opacity={0.9} />
          <Stroke seed={`tube${j}`} start={j * 4} dur={12} width={9} pts={[[cx - 38, bottom + 28], [cx - 38, top - 20], ...circlePts(cx, top - 20, 38, 10, Math.PI, Math.PI * 2), [cx + 38, bottom + 28]]} />
          <Stroke seed={`bulb${j}`} start={j * 4 + 6} dur={12} width={9} pts={circlePts(cx, bottom + 70, 76, 26, -Math.PI * 0.32, Math.PI * 1.32)} />
          {ticks.map((tv, i) => (
            <Stroke key={i} seed={`tick${j}-${i}`} start={8 + i} dur={4} width={tv === 0 ? 7 : 5} color={tv === 0 ? k.ink : k.line} pts={[[cx + 40, yOf(tv)], [cx + (tv === 0 ? 80 : 62), yOf(tv)]]} />
          ))}
        </svg>
        {ticks.map((tv, i) => (
          <div key={`l${i}`} style={{ position: "absolute", top: yOf(tv) - 20, left: cx + 88, fontFamily: k.latin, fontSize: 30, color: tv === 0 ? k.ink : k.line }}>{signed(tv)}°</div>
        ))}
        <div style={{ position: "absolute", top: solo ? Math.max(700, Math.min(1260, level - 70)) : 700, left: solo ? cx + 170 : cx - 230, width: solo ? 600 : 460, textAlign: solo ? "left" : "center",
          fontFamily: k.num, fontWeight: numWeight(k), fontSize: solo ? 130 : 96, color, letterSpacing: -3, whiteSpace: "nowrap" }}>{signed(v)}<span style={{ fontSize: solo ? 64 : 48 }}>{unit}</span></div>
        <Caption w={label} top={1590} left={solo ? 80 : cx - 250} right={solo ? 80 : 1080 - cx - 250} size={46} align={solo ? "left" : "center"} start={20 + j * 10} />
      </React.Fragment>
    );
  };
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      {s.compare ? [one(290, s.value, s.label, 0, s.value < s.compare.value), one(760, s.compare.value, s.compare.label, 1, s.compare.value < s.value)] : one(240, s.value, s.label, 0, s.value < 0)}
      <Source text={s.source} />
    </Paper>
  );
};

/* Two big values side by side, each with its label; a drawn line between and a circle round the right one. */
const Compare: React.FC<{ s: Extract<ExplainerScene, { kind: "compare" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const col = (w: Words & { value: string }, cx: number, j: number) => {
    const t = interpolate(frame, [4 + j * 10, 14 + j * 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.6)) });
    const size = Math.min(150, Math.floor(430 / Math.max(1, delaEm(w.value))));  // inside its 480 px column and the ring
    return (
      <React.Fragment key={j}>
        <div style={{ position: "absolute", top: 975 - size * 0.62, left: cx - 240, width: 480, textAlign: "center", fontFamily: k.num, fontWeight: numWeight(k), fontSize: size, letterSpacing: -3,
          color: j ? accent : k.ink, transform: `scale(${0.6 + 0.4 * t})`, opacity: t, whiteSpace: "nowrap" }}>{w.value}</div>
        <Caption w={w} top={1150} left={cx - 230} right={1080 - cx - 230} size={50} start={14 + j * 10} />
      </React.Fragment>
    );
  };
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      {col(s.left, 280, 0)}
      {col(s.right, 800, 1)}
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="cmp-mid" start={2} dur={10} width={6} color={k.line} pts={[[540, 800], [536, 1000], [542, 1200], [538, 1380]]} />
        <Stroke seed="cmp-ring" start={22} dur={14} width={8} color={accent} pts={circlePts(800, 975, 250, 30, -2.4, 3.6, 130)} />
      </svg>
      {s.vs ? <div style={{ position: "absolute", top: 1440, left: 0, right: 0, textAlign: "center", fontFamily: k.latin, fontSize: 44, color: accent, transform: "rotate(-3deg)" }}>{s.vs}</div> : null}
      <Source text={s.source} />
    </Paper>
  );
};

/* A day as a clock face: the hand sweeps through the hours in order, an arc keeps the time gone, each hour's row lights. */
export const hourAngle = (at: string) => {
  const [h, m] = String(at).split(":").map((x) => parseInt(x, 10) || 0);
  return (((h % 12) + m / 60) / 12) * Math.PI * 2 - Math.PI / 2;
};
const Clock: React.FC<{ s: Extract<ExplainerScene, { kind: "clock" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const cx = 540, cy = 990, r = 215, n = s.hours.length;
  // Unwrapped angles: the hand only goes forward, even past twelve.
  const angles: number[] = [];
  s.hours.forEach((h, i) => { let a = hourAngle(h.at); while (i && a <= angles[i - 1]) a += Math.PI * 2; angles.push(a); });
  const span = Math.max(30, Math.min(durationInFrames - 24, 30 * n));
  const at = (i: number) => 8 + (i * span) / Math.max(1, n - 1);
  const t = n > 1 ? interpolate(frame, s.hours.map((_, i) => at(i)), angles, { ...CLAMP, easing: Easing.inOut(Easing.cubic) }) : angles[0];
  const reached = Math.max(0, s.hours.filter((_, i) => frame >= at(i) - 1).length - 1);
  const arc = circlePts(cx, cy, r - 34, 60, angles[0], angles[n - 1]).map(([x, y], i) => `${i ? "L" : "M"} ${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const p = n > 1 ? Math.max(0, Math.min(1, (t - angles[0]) / Math.max(1e-6, angles[n - 1] - angles[0]))) : 1;
  const ev = evolvePath(Math.max(0.001, p), arc);
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="face" start={0} dur={14} width={9} pts={circlePts(cx, cy, r, 40)} />
        {Array.from({ length: 12 }, (_, i) => {
          const a = (i / 12) * Math.PI * 2 - Math.PI / 2, long = i % 3 === 0;
          return <Stroke key={i} seed={`ct${i}`} start={4 + i} dur={4} width={long ? 8 : 5} pts={[[cx + Math.cos(a) * (r - (long ? 30 : 18)), cy + Math.sin(a) * (r - (long ? 30 : 18))], [cx + Math.cos(a) * (r - 6), cy + Math.sin(a) * (r - 6)]]} />;
        })}
        {n > 1 ? <path d={arc} fill="none" stroke={accent} strokeWidth={22} strokeLinecap="round" opacity={0.35} strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} /> : null}
        {s.hours.map((_, i) => (i <= reached ? <circle key={i} cx={cx + Math.cos(angles[i]) * (r - 34)} cy={cy + Math.sin(angles[i]) * (r - 34)} r={13} fill={accent} /> : null))}
        <line x1={cx} y1={cy} x2={cx + Math.cos(t) * (r - 52)} y2={cy + Math.sin(t) * (r - 52)} stroke={k.ink} strokeWidth={13} strokeLinecap="round" />
        <circle cx={cx} cy={cy} r={16} fill={k.ink} />
      </svg>
      {s.hours.map((h, i) => {
        const on = i === reached, done = i < reached, y = 1255 + i * Math.min(72, 430 / Math.max(1, n));
        return (
          <div key={i} style={{ position: "absolute", top: y, left: 110, right: 80, display: "flex", alignItems: "baseline", gap: 26, opacity: on ? 1 : done ? 0.55 : 0.32 }}>
            <span style={{ fontFamily: k.num, fontWeight: numWeight(k), fontSize: 44, color: on ? accent : k.ink, width: 150, flexShrink: 0 }}>{h.at}</span>
            <span style={{ ...small(k), fontSize: fitIn(k, h.ja, 420, 44), color: k.ink, whiteSpace: "nowrap" }}>{on ? <Marked text={h.ja.replace(/\*/g, "")} start={at(i)} /> : h.ja.replace(/\*/g, "")}</span>
            {h.en ? <span style={{ fontFamily: k.latin, fontSize: 28, color: k.soft, whiteSpace: "nowrap", overflow: "hidden" }}>{h.en}</span> : null}
          </div>
        );
      })}
    </Paper>
  );
};

/* 2-5 bars that grow from a drawn baseline, each counting up to its value; the biggest in the accent. */
const Bars: React.FC<{ s: Extract<ExplainerScene, { kind: "bars" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const n = s.bars.length, base = 1440, tall = 560, left = 110, width = 860, gap = 36;
  const bw = (width - gap * (n - 1)) / n, most = Math.max(1e-6, ...s.bars.map((b) => b.value));
  const grow = (i: number) => interpolate(frame, [6 + i * 6, 28 + i * 6], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="base" start={0} dur={8} width={7} pts={[[left - 20, base], [left + width + 20, base + 3]]} />
        {s.bars.map((b, i) => {
          const h = (b.value / most) * tall * grow(i), x = left + i * (bw + gap), hi = b.value === most;
          return (
            <React.Fragment key={i}>
              <rect x={x} y={base - h} width={bw} height={h} fill={hi ? accent : k.fill} opacity={hi ? 0.85 : 1} />
              {h > 8 ? <path d={dOf(boil([[x, base], [x, base - h], [x + bw, base - h], [x + bw, base]], `bar${i}`, frame, 1.6 * k.boil))} fill="none" stroke={k.ink} strokeWidth={6} strokeLinejoin="round" /> : null}
            </React.Fragment>
          );
        })}
      </svg>
      {s.bars.map((b, i) => {
        const t = grow(i), x = left + i * (bw + gap), h = (b.value / most) * tall * t;
        const label = b.shown ?? `${(b.value * t).toFixed(places(b.value))}${s.unit ?? ""}`;
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", top: base - h - 82, left: x - 30, width: bw + 60, textAlign: "center", fontFamily: k.num, fontWeight: numWeight(k), fontSize: Math.min(64, Math.floor((bw + 50) / Math.max(1, delaEm(label)))), color: b.value === most ? accent : k.ink, whiteSpace: "nowrap" }}>{label}</div>
            <div style={{ position: "absolute", top: base + 22, left: x - 22, width: bw + 44, textAlign: "center" }}>
              <div style={{ ...small(k), fontSize: fitIn(k, b.ja, bw + 44, 40, 26), color: k.ink, lineHeight: 1.2, whiteSpace: "pre-line" }}>{b.ja}</div>
              {b.en ? <div style={{ fontFamily: k.latin, fontSize: 26, color: k.soft, lineHeight: 1.15 }}>{b.en}</div> : null}
            </div>
          </React.Fragment>
        );
      })}
      <Source text={s.source} />
    </Paper>
  );
};

/* A grid of 3-6 drawn icons with a caption under each. */
const Icons: React.FC<{ s: Extract<ExplainerScene, { kind: "icons" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const n = s.items.length, cols = n === 4 ? 2 : 3, rows = Math.ceil(n / cols);
  const cw = 920 / cols, ch = rows === 1 ? 520 : 400, y0 = rows === 1 ? 860 : 760;
  const cell = (i: number) => {
    const c = i % cols, r = Math.floor(i / cols);
    const shift = r === rows - 1 && n % cols ? ((cols - (n % cols)) * cw) / 2 : 0;  // a short last row sits in the middle
    return { x: 80 + shift + c * cw, y: y0 + r * ch };
  };
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {s.items.map((it, i) => <DrawnIcon key={i} name={it.icon} cx={cell(i).x + cw / 2} cy={cell(i).y + 110} scale={cols === 2 ? 1.05 : 0.9} start={4 + i * 5} accent={accent} seed={`ic${i}`} />)}
      </svg>
      {s.items.map((it, i) => (
        <div key={i} style={{ position: "absolute", top: cell(i).y + 230, left: cell(i).x + 6, width: cw - 12, textAlign: "center" }}>
          <div style={{ ...small(k), fontSize: fitIn(k, it.ja, cw - 12, 42, 30), color: k.ink, lineHeight: 1.2, whiteSpace: "pre-line" }}><Rich text={it.ja} start={10 + i * 5} /></div>
          {it.en ? <div style={{ fontFamily: k.latin, fontSize: 26, color: k.soft, lineHeight: 1.15 }}>{it.en}</div> : null}
        </div>
      ))}
      {s.note ? <div style={{ position: "absolute", bottom: 210, left: 80, right: 80, fontFamily: k.head, fontSize: 34, color: k.soft, whiteSpace: "pre-line" }}>{s.note}</div> : null}
    </Paper>
  );
};

/* 2-4 numbered steps down the page, a dashed path drawn between them and the reached ones inked in. */
const Steps: React.FC<{ s: Extract<ExplainerScene, { kind: "steps" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const n = s.steps.length, gapY = Math.min(250, 760 / Math.max(1, n - 1)), x = 170, y0 = 820;
  const ys = s.steps.map((_, i) => y0 + i * gapY);
  const d = ys.map((y, i) => (i ? `C ${x + 90} ${ys[i - 1] + gapY * 0.35} ${x - 90} ${y - gapY * 0.35} ${x} ${y}` : `M ${x} ${y}`)).join(" ");
  const p = interpolate(frame, [6, 6 + 16 * n], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.quad) });
  const ev = evolvePath(Math.max(0.001, p), n > 1 ? d : `M ${x} ${y0} L ${x} ${y0 + 1}`);
  const reached = Math.min(n - 1, Math.floor(p * (n - 1) + 0.02));
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <mask id="steps-mask"><path d={d} fill="none" stroke="#fff" strokeWidth={20} strokeDasharray={ev.strokeDasharray} strokeDashoffset={ev.strokeDashoffset} /></mask>
        <path d={d} fill="none" stroke={accent} strokeWidth={8} strokeDasharray="4 22" strokeLinecap="round" mask="url(#steps-mask)" />
        {ys.map((y, i) => <Stroke key={i} seed={`st${i}`} start={4 + i * 16} dur={10} width={8} color={i <= reached ? k.ink : k.line} fill={i <= reached ? k.panel : undefined} pts={circlePts(x, y, 62, 24)} />)}
      </svg>
      {ys.map((y, i) => (
        <React.Fragment key={i}>
          <div style={{ position: "absolute", top: y - 40, left: x - 62, width: 124, textAlign: "center", fontFamily: k.num, fontWeight: numWeight(k), fontSize: 60, color: i <= reached ? accent : k.line, lineHeight: "80px" }}>{i + 1}</div>
          <div style={{ position: "absolute", top: y - 44, left: x + 100, right: 70, opacity: i <= reached ? 1 : 0.45 }}>
            <div style={{ ...small(k), fontSize: fitIn(k, s.steps[i].ja, 740, 54, 38), color: k.ink, lineHeight: 1.22, whiteSpace: "pre-line" }}>{i === reached ? <Rich text={s.steps[i].ja} start={6 + i * 16} /> : s.steps[i].ja.replace(/\*/g, "")}</div>
            {s.steps[i].en ? <div style={{ fontFamily: k.latin, fontSize: 30, color: k.soft, lineHeight: 1.2 }}>{s.steps[i].en}</div> : null}
          </div>
        </React.Fragment>
      ))}
    </Paper>
  );
};

/* A big hand-lettered line between drawn quotation marks, underlined, with a small attribution. */
const Quote: React.FC<{ s: Extract<ExplainerScene, { kind: "quote" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const px = fitIn(k, s.ja, 830, 104, 64);  // 30 px to spare in its 860: handwritten digits are wider than textEm says
  const lines = String(s.ja).split("\n").length;
  const textTop = 720, under = textTop + lines * px * 1.34 + 24;
  const rise = interpolate(frame, [0, 10], [24, 0], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const mark = (x: number, y: number, j: number, flip: boolean) => (
    <React.Fragment key={j}>
      <Stroke seed={`q${j}a`} start={j * 4} dur={8} width={16} color={accent} pts={flip ? [[x + 40, y], [x + 18, y + 50], [x + 4, y + 70]] : [[x, y + 70], [x + 22, y + 20], [x + 40, y]]} />
      <Stroke seed={`q${j}b`} start={j * 4 + 3} dur={8} width={16} color={accent} pts={flip ? [[x + 100, y], [x + 78, y + 50], [x + 64, y + 70]] : [[x + 60, y + 70], [x + 82, y + 20], [x + 100, y]]} />
    </React.Fragment>
  );
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {mark(90, 560, 0, false)}
        {mark(880, under + 30, 1, true)}
        <Stroke seed="q-under" start={14} dur={14} width={10} color={accent} pts={[[110, under], [400, under - 8], [700, under + 6], [960, under - 4]]} />
      </svg>
      <div style={{ position: "absolute", top: textTop + rise, left: 110, right: 110, fontFamily: k.head, fontWeight: headWeight(k), fontSize: px, lineHeight: 1.34, color: k.ink, whiteSpace: "pre-line" }}><Rich text={s.ja} start={8} /></div>
      {s.en ? <div style={{ position: "absolute", top: under + 40, left: 110, right: 220, fontFamily: k.latin, fontSize: 40, lineHeight: 1.25, color: k.soft }}>{s.en}</div> : null}
      {s.by ? <div style={{ position: "absolute", top: under + 190, left: 110, right: 110, textAlign: "right", fontFamily: k.latin, fontSize: 38, color: k.ink }}>— {s.by}</div> : null}
    </Paper>
  );
};

const End: React.FC<{ s: Extract<ExplainerScene, { kind: "end" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const push = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.06], CLAMP);
  const tall = (String(s.ja || "").split("\n").length * fitIn(k, s.ja, 920, 80) * 1.3 + (s.en ? 14 + 52 * Math.ceil((textEm(s.en) * 42) / 920) : 0) + ((s.lines || []).length ? 76 + s.lines.length * 63 : 0)) * (s.src ? 1 : 1.06);
  return (
    <AbsoluteFill style={{ background: s.src ? "#000" : ground(accent) }}>
      {s.src ? <AbsoluteFill style={{ transform: `scale(${push})` }}><Picture src={s.src} style={s.screenshot ? SOFT : undefined} /></AbsoluteFill> : null}
      <Snow color="rgba(255,255,255,0.85)" />
      <AbsoluteFill style={{ background: s.src ? "linear-gradient(180deg, rgba(0,0,0,0.15) 0%, rgba(0,0,0,0.65) 60%, rgba(0,0,0,0.8) 100%)" : PLAIN }} />
      <div style={{ position: "absolute", top: Math.min(s.src ? 980 : 760, (s as { say?: string }).say ? SUBS - 30 - tall : 1920), left: 80, right: 80, color: "#fff", ...(s.src ? {} : { transform: `scale(${push})`, transformOrigin: "0 40%" }) }}>
        <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitIn(k, s.ja, 920, 80), lineHeight: 1.3, whiteSpace: "pre-line" }}><Rich text={s.ja} start={2} white /></div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 42, marginTop: 14 }}>{s.en}</div> : null}
        {(s.lines || []).length ? (
          <div style={{ marginTop: 44, borderTop: `4px solid ${s.src ? accent : "rgba(255,255,255,0.7)"}`, paddingTop: 28 }}>
            {s.lines.map((l, i) => <div key={i} style={{ fontFamily: smallFace(k), fontSize: fitIn(k, l, 920, 42, 30), lineHeight: 1.5, whiteSpace: "nowrap" }}>{l}</div>)}
          </div>
        ) : null}
      </div>
      {s.mascot ? <Cow at={s.mascot === true ? "tr" : s.mascot} accent={accent} /> : null}
    </AbsoluteFill>
  );
};

/* The closing picture, kept bright: it is the answer, and on the dark card nobody saw it (30 Dec 2026). page: the title
   on the film's own panel, as at the start; print: a photo on the film's colour, the words under it; stamp: the words
   stamped onto the picture; split: a block of colour rises under the picture. "shade" is the old dark card (End). */
export type Ending = "shade" | "page" | "print" | "stamp" | "split";
const BrightEnd: React.FC<{ s: Extract<ExplainerScene, { kind: "end" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), { durationInFrames } = useVideoConfig();
  const deep = mix(ground(accent), "#000000", 0.24);  // PLAIN's lightest shade, flat: white reads on it, and it reads on paper
  const push = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.07], CLAMP), how = s.ending;
  const land = interpolate(frame, [0, 12], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.3)) });
  const face: React.CSSProperties = { fontFamily: k.head, fontWeight: headWeight(k), whiteSpace: "pre-line", lineHeight: 1.28 };
  const names = (color: string, size = 42) => (s.lines || []).map((l, i) => <div key={i} style={{ fontFamily: smallFace(k), fontSize: fitIn(k, l, 860, size, 28), lineHeight: 1.45, whiteSpace: "nowrap", color }}>{l}</div>);
  const picture = <AbsoluteFill style={{ transform: `scale(${push})` }}><Picture src={s.src || ""} style={s.screenshot ? SOFT : undefined} /></AbsoluteFill>;
  const chip = (s.lines || []).length ? <div style={{ position: "absolute", top: SUBS - 60 - s.lines.length * 62, left: 60, right: 60, display: "flex", justifyContent: "center" }}><div style={{ background: "rgba(20,18,16,0.66)", borderRadius: 8, padding: "8px 28px", textAlign: "center" }}>{names("#fff", 40)}</div></div> : null;
  const flat = String(s.ja || "").replace(/\*/g, ""), en = s.en ? <div style={{ fontFamily: k.latin, fontSize: 38, lineHeight: 1.25, marginTop: 12 }}>{s.en}</div> : null;
  const cow = s.mascot ? <Cow at={s.mascot === true ? "tr" : s.mascot} accent={accent} /> : null;
  if (how === "print" || how === "split") {
    const print = how === "print", top = print ? 1060 : 1010, rise = interpolate(frame, [0, 11], [1, 0], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    return (
      <AbsoluteFill style={{ background: print ? deep : "#000" }}>
        <div style={{ position: "absolute", overflow: "hidden", ...(print ? { top: 150, left: 90, right: 90, height: 820, border: "22px solid #fffdf8", boxShadow: "0 26px 56px rgba(0,0,0,0.34)", transform: `rotate(${-2.2 * land}deg) scale(${0.88 + 0.12 * land})` } : { top: 0, left: 0, right: 0, height: 1040 }) }}>{picture}</div>
        {print ? null : <div style={{ position: "absolute", inset: `${900 + rise * 1100}px 0 0 0`, background: deep, clipPath: "polygon(0 90px, 100% 0, 100% 100%, 0 100%)" }} />}
        <div style={{ position: "absolute", top, left: 80, right: 80, color: "#fff", textAlign: print ? "center" : "left", opacity: print ? 1 : 1 - rise }}>
          <div style={{ ...face, fontSize: fitIn(k, s.ja, 920, 88) }}><Rich text={s.ja} start={6} white /></div>{en}
          <div style={{ marginTop: 26 }}>{names("rgba(255,255,255,0.92)")}</div>
        </div>
        <Snow color="rgba(255,255,255,0.85)" />{cow}
      </AbsoluteFill>
    );
  }
  if (how === "stamp") {
    const hit = interpolate(frame, [7, 13], [0, 1], { ...CLAMP, easing: Easing.in(Easing.cubic) }), shake = frame >= 13 && frame < 19 ? Math.sin(frame * 2.6) * (19 - frame) : 0;
    return (
      <AbsoluteFill style={{ background: "#000" }}>
        <AbsoluteFill style={{ transform: `translate(${shake}px, ${-shake}px)` }}>{picture}</AbsoluteFill>
        <Snow color="rgba(255,255,255,0.85)" />
        <div style={{ position: "absolute", top: 1010, left: 60, right: 60, display: "flex", justifyContent: "center", opacity: Math.min(1, hit * 3), transform: `rotate(-5deg) scale(${2.1 - 1.1 * hit})` }}>
          <div style={{ background: "rgba(255,253,248,0.95)", border: `10px solid ${deep}`, outline: `4px solid ${deep}`, outlineOffset: 8, borderRadius: 10, padding: "26px 46px 20px", textAlign: "center", color: deep }}>
            <div style={{ ...face, fontSize: fitIn(k, s.ja, 800, 88) }}>{flat}</div>{en}<div style={{ marginTop: 8 }}>{names("#4a443c", 36)}</div>
          </div>
        </div>{cow}
      </AbsoluteFill>
    );
  }
  const boxedTitle = ["band", "slate", "riso", "sign", "torn"].includes(k.cover);
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      {picture}
      <AbsoluteFill style={{ background: boxedTitle ? "none" : "linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0) 40%)" }} />
      <CoverTitle s={{ ja: s.ja, en: s.en }} accent={accent} px={fitIn(k, s.ja, 895, 96)} />
      {chip}<Snow color="rgba(255,255,255,0.85)" />{cow}
    </AbsoluteFill>
  );
};

/* An app's screen, whole, rising under the words. */
const Screen: React.FC<{ s: Extract<ExplainerScene, { kind: "screen" }>; accent: string }> = ({ s, accent }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const t = interpolate(frame, [2, 16], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const drift = interpolate(frame, [14, Math.max(15, durationInFrames - 6)], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.quad) });
  return (
    <>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={s} size={78} />
      {/* As wide as the words above it: a tall screen runs past the bottom edge and moves up while it is read. */}
      <div style={{ position: "absolute", top: 520, left: 0, right: 0, bottom: 0, overflow: "hidden", display: "grid", alignItems: "safe center", padding: "40px 130px 0" }}>
        <div style={{ transform: `translateY(calc(${(1 - t) * 260}px - ${drift} * min(420px, max(0px, 100% - 1240px)))) rotate(${(1 - t) * 3}deg)`, opacity: Math.min(1, t * 1.6) }}>
          <Img src={staticFile(s.src)} style={{ display: "block", width: "100%", borderRadius: 44, boxShadow: "0 24px 70px rgba(0,0,0,0.32)" }} />
        </div>
      </div>
    </>
  );
};

/* A taped photo with a caption under it: the pair scene's photo mode. */
const Snap: React.FC<{ src: string; w: Words; top: number; rot: number; start: number }> = ({ src, w, top, rot, start }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const t = interpolate(frame, [start, start + 9], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.4)) });
  const push = interpolate(frame, [start, start + 180], [1.0, 1.08], CLAMP);
  return (
    <>
      <div style={{ position: "absolute", top, left: 90, width: 900, height: 420, background: "#fff", padding: 14, opacity: t,
        transform: `rotate(${rot}deg) scale(${0.92 + 0.08 * t})`, boxShadow: "0 16px 36px rgba(60,45,25,0.26)" }}>
        <div style={{ width: "100%", height: "100%", overflow: "hidden" }}><Picture src={src} style={{ transform: `scale(${push})` }} /></div>
      </div>
      <div style={{ position: "absolute", top: top + 440, left: 80, right: 80, textAlign: "center", opacity: t }}>
        <span style={{ ...small(k), fontSize: fitIn(k, w.ja, 920, 54), color: k.ink }}><Rich text={w.ja} start={start + 6} /></span>
        {w.en ? <div style={{ fontFamily: k.latin, fontSize: 30, color: k.soft }}>{w.en}</div> : null}
      </div>
    </>
  );
};

const Pair: React.FC<{ s: Extract<ExplainerScene, { kind: "pair" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  return s.left.src && s.right.src ? (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <Snap src={s.left.src} w={s.left} top={540} rot={-1.4} start={3} />
      <Snap src={s.right.src} w={s.right} top={1130} rot={1.2} start={20} />
    </Paper>
  ) : (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <DrawnIcon name={s.left.icon} cx={540} cy={790} scale={1.6} start={4} accent={accent} seed="pl" />
        <Stroke seed="mid" start={18} dur={10} width={5} color={k.line} pts={[[120, 1150], [960, 1146]]} />
        <DrawnIcon name={s.right.icon} cx={540} cy={1330} scale={1.6} start={22} accent={accent} seed="pr" />
      </svg>
      <Caption w={s.left} top={960} size={58} start={10} />
      <Caption w={s.right} top={1500} size={58} start={28} />
    </Paper>
  );
};

/* ---------- BL-184: seven more scene kinds (docs/research/2026-11-29-reel-genres-and-variety.md §4c) ---------- */
const numWeight = (k: Skin) => (k.fonts.num === "dela" ? 400 : 700);
/* Faces drawn in one weight only: asked for bold, the browser thickens them and their holes close. */
export const headWeight = (k: Skin) => (k.fonts.head === "klee" ? 600 : ["dela", "yuji"].includes(k.fonts.head) ? 400 : 700);
/* A rounded box drawn by hand, for a capacity slot. */
const boxPts = (cx: number, cy: number, w: number, h: number): Pt[] => {
  const x0 = cx - w / 2, x1 = cx + w / 2, y0 = cy - h / 2, y1 = cy + h / 2, r = Math.min(w, h) * 0.12;
  return [[x0 + r, y0], [x1 - r, y0], [x1, y0 + r], [x1, y1 - r], [x1 - r, y1], [x0 + r, y1], [x0, y1 - r], [x0, y0 + r], [x0 + r, y0]];
};

/* `of` slots, filled one by one with a drawn icon until `value` of them are full; the count under them. */
const Capacity: React.FC<{ s: Extract<ExplainerScene, { kind: "capacity" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const n = Math.max(1, Math.min(12, Math.round(s.of))), filled = Math.max(0, Math.min(n, Math.round(s.value)));
  const cols = n <= 3 ? n : n === 4 ? 2 : n <= 6 ? 3 : 4, rows = Math.ceil(n / cols);
  const top = 690, cw = 920 / cols, ch = Math.min(620 / rows, cw), box = Math.min(cw, ch) - 34;
  const step = Math.max(5, Math.min(12, 60 / Math.max(1, filled)));
  const at = (i: number) => 10 + i * step;
  const done = Array.from({ length: filled }, (_, i) => i).filter((i) => frame >= at(i) + 3).length;
  const cell = (i: number) => {
    const c = i % cols, r = Math.floor(i / cols);
    const shift = r === rows - 1 && n % cols ? ((cols - (n % cols)) * cw) / 2 : 0;
    return { x: 80 + shift + c * cw + cw / 2, y: top + r * ch + ch / 2 };
  };
  const countTop = top + rows * ch + 20;
  const size = Math.min(180, Math.floor(560 / Math.max(1, delaEm(`${filled}`) + delaEm(s.unit || "") * 0.5)));
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {Array.from({ length: n }, (_, i) => {
          const { x, y } = cell(i), on = i < filled;
          const pop = on ? interpolate(frame, [at(i), at(i) + 6], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.8)) }) : 0;
          return (
            <React.Fragment key={i}>
              <Stroke seed={`cap${i}`} start={2 + i} dur={8} width={on ? 7 : 5} color={on ? k.ink : k.line} pts={boxPts(x, y, box, box)} />
              {on && pop > 0 ? <rect x={x - box / 2 + 8} y={y - box / 2 + 8} width={box - 16} height={box - 16} rx={box * 0.1} fill={accent} opacity={0.14 * pop} /> : null}
              {on ? <DrawnIcon name={s.icon || "tent"} cx={x} cy={y + 4} scale={(box / 230) * (0.8 + 0.2 * pop)} start={at(i)} accent={accent} seed={`capi${i}`} /> : null}
            </React.Fragment>
          );
        })}
      </svg>
      <div style={{ position: "absolute", top: Math.min(1430, countTop), left: 0, right: 0, textAlign: "center", whiteSpace: "nowrap", color: k.ink }}>
        <span style={{ fontFamily: k.num, fontWeight: numWeight(k), fontSize: size, color: accent, letterSpacing: -4 }}>{done}</span>
        {s.unit ? <span style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: Math.round(size * 0.42) }}>{s.unit}</span> : null}
        <span style={{ fontFamily: k.num, fontWeight: numWeight(k), fontSize: Math.round(size * 0.42), color: k.soft }}> / {n}</span>
      </div>
      <Source text={s.source} />
    </Paper>
  );
};

/* A height: a profile line climbs from the start to the value, the number counts up, a flag lands on the top. */
const fmtNum = (v: number, decimals = 0) => v.toLocaleString("en-US", { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
const Elevation: React.FC<{ s: Extract<ExplainerScene, { kind: "elevation" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const unit = s.unit ?? "m", lo = s.base ?? 0, decimals = places(s.value);
  const base = 1520, peak: Pt = [790, 1100], x0 = s.base != null ? 230 : 110, x1 = 980;
  const pts: Pt[] = [];
  for (let i = 0; i <= 26; i++) {
    const f = i / 26, x = x0 + (peak[0] - x0) * f, ease = f * f * (3 - 2 * f);
    pts.push([x, base - (base - peak[1]) * ease + noise2D("elev", f * 4, 0) * 34 * 4 * f * (1 - f)]);
  }
  pts.push([peak[0] + 70, peak[1] + 60], [x1, peak[1] + 140]);
  const t = interpolate(frame, [6, 36], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const climb = pts.slice(0, 27), total = lengthOf(climb);
  let want = total * t, tip: Pt = climb[0];
  for (let i = 1; i < climb.length; i++) {
    const seg = Math.hypot(climb[i][0] - climb[i - 1][0], climb[i][1] - climb[i - 1][1]);
    if (want <= seg) { const f = want / Math.max(1e-6, seg); tip = [climb[i - 1][0] + (climb[i][0] - climb[i - 1][0]) * f, climb[i - 1][1] + (climb[i][1] - climb[i - 1][1]) * f]; break; }
    want -= seg; tip = climb[i];
  }
  const v = lo + (s.value - lo) * t;
  const label = `${fmtNum(s.value, decimals)}${unit}`;
  const size = Math.min(180, Math.floor(880 / Math.max(1, delaEm(label))));
  const flag = interpolate(frame, [34, 42], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(2)) });
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <div style={{ position: "absolute", top: 650, left: 60, right: 60, textAlign: "center", fontFamily: k.num, fontWeight: numWeight(k), fontSize: size, lineHeight: 1.05, color: accent, letterSpacing: -4, whiteSpace: "nowrap" }}>
        {fmtNum(v, decimals)}<span style={{ fontSize: Math.round(size * 0.46) }}>{unit}</span>
      </div>
      {s.to ? <Caption w={s.to} top={665 + size * 1.05} size={46} start={36} /> : null}
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <path d={`${dOf(climb)} L ${peak[0]} ${base} L ${x0} ${base} Z`} fill={accent} opacity={0.12 * t} />
        <Stroke seed="elev-base" start={0} dur={8} width={6} color={k.line} pts={[[x0 - 10, base], [x1, base + 2]]} />
        <Stroke seed="elev-line" start={6} dur={30} width={11} pts={climb} />
        <Stroke seed="elev-down" start={36} dur={8} width={11} pts={pts.slice(26)} />
        {t > 0.02 ? <circle cx={tip[0]} cy={tip[1]} r={14} fill={accent} /> : null}
        {t > 0.9 ? <line x1={x0} y1={peak[1]} x2={peak[0] - 20} y2={peak[1]} stroke={k.line} strokeWidth={4} strokeDasharray="6 14" /> : null}
        {flag > 0 ? (
          <g transform={`translate(${peak[0]} ${peak[1]}) scale(${flag})`}>
            <line x1={0} y1={0} x2={0} y2={-96} stroke={k.ink} strokeWidth={7 * k.weight + 1} strokeLinecap="round" />
            <path d="M 2 -96 L 64 -78 L 2 -58 Z" fill={accent} />
          </g>
        ) : null}
      </svg>
      {s.base != null ? <div style={{ position: "absolute", top: base - 24, left: 40, width: x0 - 56, textAlign: "right", fontFamily: k.num, fontWeight: numWeight(k), fontSize: 34, lineHeight: "44px", color: k.soft, whiteSpace: "nowrap" }}>{fmtNum(s.base)}{unit}</div> : null}
      {s.from ? <Caption w={s.from} top={base + 24} left={80} right={460} size={44} align="left" start={4} /> : null}
      <Source text={s.source} />
    </Paper>
  );
};

/* A site seen from above: a drawn boundary, a road in, trees; numbered pins drop in one by one; the key under it. */
const PLAN_SPOTS: [number, number][] = [[30, 34], [70, 28], [52, 64], [22, 72], [80, 70], [50, 18]];
const Plan: React.FC<{ s: Extract<ExplainerScene, { kind: "plan" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const area = { x: 110, y: 650, w: 860, h: 560 }, n = s.pins.length;
  const blob: Pt[] = Array.from({ length: 41 }, (_, i) => {
    const a = (i / 40) * Math.PI * 2, r = 1 + 0.07 * noise2D("plan-edge", Math.cos(a), Math.sin(a));
    return [area.x + area.w / 2 + Math.cos(a) * (area.w / 2) * r, area.y + area.h / 2 + Math.sin(a) * (area.h / 2) * r] as Pt;
  });
  const at = (p: { x?: number; y?: number }, i: number): Pt => {
    const [px, py] = p.x != null && p.y != null ? [p.x, p.y] : PLAN_SPOTS[i % PLAN_SPOTS.length];
    return [area.x + 60 + ((area.w - 120) * px) / 100, area.y + 50 + ((area.h - 100) * py) / 100];
  };
  const two = n > 3, rowH = two ? 128 : 120, keyTop = 1290;
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="plan-edge" start={0} dur={16} width={8} pts={blob} fill={k.dark ? "rgba(255,255,255,0.05)" : "rgba(255,255,255,0.35)"} />
        <Stroke seed="plan-road1" start={8} dur={10} width={6} color={k.line} pts={[[50, 1236], [200, 1150], [330, 1080]]} />
        <Stroke seed="plan-road2" start={10} dur={10} width={6} color={k.line} pts={[[96, 1262], [250, 1180], [370, 1118]]} />
        {[[240, 770], [880, 770], [900, 1060], [700, 1165], [450, 1180]].map(([x, y], i) => (
          <Stroke key={i} seed={`tree${i}`} start={12 + i * 2} dur={8} width={5} color={k.line} pts={circlePts(x, y, 22, 14)} />
        ))}
        {s.pins.map((p, i) => {
          const [x, y] = at(p, i), st = 14 + i * 7;
          const t = interpolate(frame, [st, st + 8], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.7)) });
          if (t <= 0) return null;
          return (
            <g key={i} transform={`translate(${x} ${y - (1 - t) * 70})`} opacity={Math.min(1, t * 1.5)}>
              <ellipse cx={0} cy={40} rx={22} ry={7} fill="rgba(0,0,0,0.18)" />
              <path d="M 0 40 C -10 20 -40 4 -40 -26 A 40 40 0 1 1 40 -26 C 40 4 10 20 0 40 Z" fill={accent} stroke={k.dark ? "none" : k.ink} strokeWidth={4 * k.weight} />
              <text x={0} y={-12} textAnchor="middle" fontFamily={k.num} fontWeight={numWeight(k)} fontSize={40} fill={k.dark ? k.bg : "#fff"}>{i + 1}</text>
            </g>
          );
        })}
      </svg>
      {s.pins.map((p, i) => {
        const c = two ? Math.floor(i / 3) : 0, r = two ? i % 3 : i, x = two ? 90 + c * 470 : 110, w = two ? 430 : 860;
        const st = 14 + i * 7, on = frame >= st;
        return (
          <div key={i} style={{ position: "absolute", top: keyTop + r * rowH, left: x, width: w, display: "flex", gap: 18, alignItems: "flex-start", opacity: on ? 1 : 0.35 }}>
            <span style={{ flexShrink: 0, width: 58, height: 58, borderRadius: 29, background: accent, color: k.dark ? k.bg : "#fff", textAlign: "center", lineHeight: "58px",
              fontFamily: k.num, fontWeight: numWeight(k), fontSize: 32 }}>{i + 1}</span>
            <div style={{ minWidth: 0 }}>
              <div style={{ ...small(k), fontSize: fitIn(k, p.ja, w - 80, two ? 44 : 52, two ? 32 : 36), lineHeight: 1.2, color: k.ink, whiteSpace: "nowrap" }}><Rich text={p.ja} start={st + 4} /></div>
              {p.en ? <div style={{ fontFamily: k.latin, fontSize: two ? 25 : 30, lineHeight: 1.2, color: k.soft, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{p.en}</div> : null}
            </div>
          </div>
        );
      })}
    </Paper>
  );
};

/* A myth and its fact: the myth in grey, struck through; the fact under a stamp. */
const Myth: React.FC<{ s: Extract<ExplainerScene, { kind: "myth" }>; accent: string }> = ({ s, accent }) => {
  const ja = React.useContext(JaCtx);
  const k = useSkin();
  const frame = useCurrentFrame();
  const mpx = fitIn(k, s.myth.ja, 880, 64, 46), fpx = fitIn(k, s.fact.ja, 900, 70, 50);
  const mLines = String(s.myth.ja || "").split("\n"), mTop = 760;
  const mBottom = mTop + mLines.length * mpx * 1.3 + (s.myth.en ? 16 + 32 * 1.25 * Math.ceil((textEm(s.myth.en) * 32) / 880 + 0.01) : 0);
  const fTop = Math.max(1060, mBottom + 70);
  const stamp = interpolate(frame, [20, 28], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(2.2)) });
  const tag = (text: string, color: string, extra: React.CSSProperties = {}) => (
    <span style={{ display: "inline-block", fontFamily: k.latin, fontWeight: 700, fontSize: 34, letterSpacing: 2, color, ...extra }}>{text}</span>
  );
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      <div style={{ position: "absolute", top: mTop - 66, left: 80 }}>{tag(ja ? "誤解 · MYTH" : "MYTH", k.soft)}</div>
      <div style={{ position: "absolute", top: mTop, left: 80, right: 120, color: k.soft }}>
        <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: mpx, lineHeight: 1.3, whiteSpace: "pre-line" }}>{String(s.myth.ja).replace(/\*/g, "")}</div>
        {s.myth.en ? <div style={{ fontFamily: k.latin, fontSize: 32, lineHeight: 1.25, marginTop: 16 }}>{s.myth.en}</div> : null}
      </div>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {mLines.map((l, i) => {
          const y = mTop + (i + 0.6) * mpx * 1.3, w = Math.min(880, textEm(l.replace(/\*/g, "")) * mpx);
          return <Stroke key={i} seed={`myth${i}`} start={10 + i * 4} dur={8} width={9} color={k.no} pts={[[70, y + 4], [80 + w * 0.5, y - 3], [90 + w, y + 2]]} />;
        })}
      </svg>
      <div style={{ position: "absolute", top: fTop, left: 80, transform: `rotate(-4deg) scale(${0.6 + 0.4 * stamp})`, transformOrigin: "left center", opacity: stamp }}>
        {tag(ja ? "事実 · FACT" : "FACT", accent, { border: `6px solid ${accent}`, borderRadius: 10, padding: "4px 18px" })}
      </div>
      <div style={{ position: "absolute", top: fTop + 96, left: 80, right: 100, color: k.ink, opacity: interpolate(frame, [18, 26], [0, 1], CLAMP) }}>
        <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fpx, lineHeight: 1.3, whiteSpace: "pre-line" }}><Rich text={s.fact.ja} start={28} /></div>
        {s.fact.en ? <div style={{ fontFamily: k.latin, fontSize: 34, lineHeight: 1.25, marginTop: 16, color: k.soft }}>{s.fact.en}</div> : null}
      </div>
    </Paper>
  );
};

/* Kinetic type: one phrase, big, its weight growing in as it is revealed from the top; the marked words after. */
const TypeScene: React.FC<{ s: Extract<ExplainerScene, { kind: "type" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const px = fitIn(k, s.ja, 920, 150, 102);
  const lines = String(s.ja || "").split("\n").length, blockH = lines * px * 1.18;
  const top = Math.max(520, 960 - blockH / 2 - (s.en ? 50 : 0));
  const reveal = interpolate(frame, [2, 6 + lines * 7], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  const side = React.useContext(MixCtx).side as "left" | undefined;
  const weight = interpolate(frame, [4, 22], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const ink = k.ink;
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <div style={{ position: "absolute", top, left: 80, right: 80, clipPath: `inset(0 0 ${((1 - reveal) * 100).toFixed(2)}% 0)` }}>
        <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: px, lineHeight: 1.18, color: ink, whiteSpace: "pre-line", letterSpacing: -1, textAlign: side,
          WebkitTextStroke: `${(weight * px * 0.028).toFixed(2)}px ${ink}`, transform: `scale(${1.06 - 0.06 * weight})`, transformOrigin: `${side || "left"} top` }}>
          <Rich text={s.ja} start={20} />
        </div>
      </div>
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <Stroke seed="type-u" start={18} dur={12} width={12} color={accent} pts={[[84, top + blockH + 26], [420, top + blockH + 18], [760, top + blockH + 30], [990, top + blockH + 20]]} />
      </svg>
      {s.en ? <div style={{ position: "absolute", top: top + blockH + 70, left: 80, right: 80, textAlign: side, fontFamily: k.latin, fontSize: 46, lineHeight: 1.25, color: k.soft, opacity: interpolate(frame, [16, 24], [0, 1], CLAMP) }}>{s.en}</div> : null}
    </Paper>
  );
};

/* A field report: the footage full screen, a camcorder date stamp of when it was shot, and the time of day it was.
 * plain: a drawing or an animation full screen, without the camcorder marks (it was never filmed). */
const TOD_MARK: [string, string, string][] = [["morning", "朝", "MORNING"], ["day", "昼", "DAY"], ["dusk", "夕", "DUSK"], ["night", "夜", "NIGHT"]];
const Report: React.FC<{ s: Extract<ExplainerScene, { kind: "report" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const push = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.0, 1.06], CLAMP);
  const px = fitIn(k, s.ja, 920, 82);
  const corner = (x: number, y: number, sx: number, sy: number, i: number) => <path key={i} d={`M ${x} ${y + sy * 70} L ${x} ${y} L ${x + sx * 70} ${y}`} fill="none" stroke="rgba(255,255,255,0.85)" strokeWidth={6} />;
  const blink = Math.floor(frame / 15) % 2 === 0;
  return (
    <AbsoluteFill style={{ background: "#000" }}>
      <AbsoluteFill style={{ transform: `scale(${push})` }}><Picture src={s.src} /></AbsoluteFill>
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.6) 0%, rgba(0,0,0,0.08) 40%, rgba(0,0,0,0.1) 70%, rgba(0,0,0,0.55) 100%)" }} />
      {s.plain ? null : <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        {[corner(56, 118, 1, 1, 0), corner(1024, 118, -1, 1, 1), corner(56, 1830, 1, -1, 2), corner(1024, 1830, -1, -1, 3)]}
        {blink ? <circle cx={968} cy={170} r={13} fill="#ff3b30" /> : null}
      </svg>}
      {s.kicker ? <div style={{ position: "absolute", top: 136, left: 90, right: 160, fontFamily: k.latin, fontWeight: k.fonts.latin === "dmsans" ? 700 : undefined, fontSize: 40, lineHeight: "50px", color: k.kick,
        textTransform: "uppercase", letterSpacing: 1.5, whiteSpace: "nowrap", overflow: "hidden", textShadow: "0 2px 12px rgba(0,0,0,0.45)" }}>{s.kicker}</div> : null}
      <div style={{ position: "absolute", top: 230, left: 80, right: 80, color: "#fff", textShadow: "0 4px 24px rgba(0,0,0,0.55)" }}>
        <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: px, lineHeight: 1.3, whiteSpace: "pre-line" }}><Rich text={s.ja} start={2} white /></div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 40, lineHeight: 1.25, marginTop: 16 }}>{s.en}</div> : null}
      </div>
      {s.tod && !s.plain ? (
        <div style={{ position: "absolute", top: 1440, left: 90, display: "flex", gap: 14 }}>
          {TOD_MARK.map(([id, ja, en]) => {
            const on = id === s.tod;
            return (
              <div key={id} style={{ textAlign: "center", width: 92 }}>
                <div style={{ width: 84, height: 84, margin: "0 auto", borderRadius: 42, border: `4px solid ${on ? accent : "rgba(255,255,255,0.55)"}`, background: on ? accent : "rgba(0,0,0,0.25)",
                  color: "#fff", fontFamily: k.head, fontWeight: headWeight(k), fontSize: 44, lineHeight: "76px" }}>{ja}</div>
                {on ? <div style={{ fontFamily: k.latin, fontWeight: 700, fontSize: 22, color: "#fff", marginTop: 8, letterSpacing: 1.5, textShadow: "0 2px 8px rgba(0,0,0,0.6)" }}>{en}</div> : null}
              </div>
            );
          })}
        </div>
      ) : null}
      {s.shot && s.stamp !== false && !s.plain ? (
        <div style={{ position: "absolute", top: 1458, right: 96, fontFamily: FAMILY.dot, fontSize: 60, color: "#ffb347", letterSpacing: 2,
          textShadow: "0 0 10px rgba(255,150,40,0.85), 0 2px 4px rgba(0,0,0,0.6)" }}>{s.shot}</div>
      ) : null}
      {s.source ? (
        <div style={{ position: "absolute", top: 1590, left: 0, right: 0, display: "flex", justifyContent: "center" }}>
          <div style={{ background: "rgba(20,18,16,0.62)", borderRadius: 14, padding: "10px 22px", maxWidth: 900, textAlign: "center", fontFamily: k.head, fontSize: 30, lineHeight: 1.4, color: "#fff" }}>{s.source}</div>
        </div>
      ) : null}
      <Snow color="rgba(255,255,255,0.85)" />
    </AbsoluteFill>
  );
};

/* A moving drawing fills the screen, its few words on top (src/drawn.tsx). */
/* A title over a drawing: bare letters, a paper card, a strip of tape, or a slab of the film's own colour. */
const DRAWN_TITLE = (kind: string, accent: string): React.CSSProperties => kind === "plain" ? {} : {
  display: "inline-block", padding: "18px 38px",
  ...(kind === "card" ? { background: "#fffaf0", color: "#2b2622", boxShadow: "0 10px 30px rgba(0,0,0,.22)" }
    : kind === "tape" ? { background: "#ffd84d", color: "#26203a", transform: "rotate(-2.5deg)", boxShadow: "0 8px 0 rgba(0,0,0,.18)" }
    : { background: accent, color: "#fff" }),
};
/* The title's size and lines inside its card, tape or slab: 76 px of a box are its own edge. Measured without them, 「日の出の
   あとも、冷える」 was broken by the browser, in the middle of a phrase, and the box stayed as wide as the page. */
const boxed = (text: string, kind: string, width: number, most: number) => { const room = (kind === "plain" ? width : width - 76) * 0.985, size = fitSize(text, room, most); return { size, text: inLines(text, room / size, textEm) }; };
const Drawn: React.FC<{ s: Extract<ExplainerScene, { kind: "draw" }> }> = ({ s }) => {
  const k = useSkin();
  const light = ["day", "cold", "dawn", "sun"].includes(s.sky || "day"), finish = finishOf(k.id, k.accent), title = finish.title || "plain", head = boxed(s.ja, title, 940, 92);
  return (
    <AbsoluteFill>
      <Drawing scene={s} font={k.head} weight={headWeight(k)} finish={finish} />
      {title === "plain" ? <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(8,14,34,${light ? 0.5 : 0.4}) 0%, rgba(8,14,34,0) 34%)` }} /> : null}
      <div style={{ position: "absolute", top: title === "slab" ? 190 : 210, left: 70, right: 70, color: "#fff", textAlign: title === "slab" ? "left" : "center", ...(title === "plain" ? { textShadow: "0 4px 22px rgba(0,0,0,0.5)" } : {}) }}>
        <div style={{ display: "inline-block", ...DRAWN_TITLE(title, k.accent), fontFamily: k.head, fontWeight: headWeight(k), fontSize: head.size, lineHeight: 1.28, whiteSpace: "pre-line" }}><Rich text={head.text} start={2} /></div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 38, lineHeight: 1.25, marginTop: 14 }}>{s.en}</div> : null}
      </div>
      {s.source ? <div style={{ position: "absolute", top: 1700, left: 60, right: 60, textAlign: "center", fontFamily: k.head, fontSize: 28, lineHeight: 1.35, color: "#fff", textShadow: "0 2px 8px rgba(0,0,0,0.7)" }}>{s.source}</div> : null}
    </AbsoluteFill>
  );
};

/* The last picture of a drawn film: the real place, bright, held in the film's own style (a print on paper, a band of
   colour, a chalked title), so the film does not leave its look for a dark card at the end. */
const DrawnEnd: React.FC<{ s: Extract<ExplainerScene, { kind: "end" }> }> = ({ s }) => {
  const k = useSkin(), frame = useCurrentFrame(), { durationInFrames } = useVideoConfig();
  const title = finishOf(k.id, k.accent).title || "plain", print = title === "card" || title === "tape", tape = title === "tape";
  const push = interpolate(frame, [0, Math.max(1, durationInFrames)], [1.02, 1.1], CLAMP);
  const land = interpolate(frame, [0, 12], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.4)) });
  const name = (s.lines || []).map((l, i) => <div key={i} style={{ fontSize: fitSize(l, 900, 46, 30), lineHeight: 1.4, whiteSpace: "nowrap" }}>{l}</div>);
  const head = boxed(s.ja, title, 940, 84), rows = Math.max(1, (s.lines || []).length);
  // The picture takes what is left between the title and the lines under it, and those end above the spoken words.
  const top = Math.max(470, 180 + 36 + head.text.split("\n").length * head.size * 1.28 + (s.en ? 14 + 48 * Math.ceil((textEm(s.en) * 38) / 940) : 0) + 30), under = SUBS - 42 - rows * 66;
  const at: React.CSSProperties = print ? { top, left: 90, right: 90, height: under - 62 - top, border: "20px solid #fffdf8", boxShadow: "0 24px 50px rgba(0,0,0,.32)", transform: `rotate(${(tape ? 2.2 : -1.6) * land}deg) scale(${0.9 + 0.1 * land})` } : { inset: title === "slab" ? "0 0 330px 0" : 0 };
  return (
    <AbsoluteFill style={{ background: tape ? k.accent : title === "slab" ? k.accent : k.bg }}>
      <div style={{ position: "absolute", overflow: "hidden", ...at }}>{s.src ? <AbsoluteFill style={{ transform: `scale(${push})` }}><Picture src={s.src} style={s.screenshot ? SOFT : undefined} /></AbsoluteFill> : null}</div>
      {title === "plain" ? <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(8,14,34,.62) 0%, rgba(8,14,34,0) 36%, rgba(8,14,34,0) 66%, rgba(8,14,34,.66) 100%)" }} /> : null}
      <div style={{ position: "absolute", top: title === "slab" ? 190 : 180, left: 70, right: 70, color: "#fff", textAlign: title === "slab" ? "left" : "center", ...(title === "plain" ? { textShadow: "0 4px 22px rgba(0,0,0,0.6)" } : {}) }}>
        <div style={{ display: "inline-block", ...DRAWN_TITLE(title, k.accent), fontFamily: k.head, fontWeight: headWeight(k), fontSize: head.size, lineHeight: 1.28, whiteSpace: "pre-line" }}><Rich text={head.text} start={2} /></div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 38, lineHeight: 1.25, marginTop: 14, color: print && !tape && !k.dark ? "#2b2622" : "#fff" }}>{s.en}</div> : null}
      </div>
      <div style={{ position: "absolute", top: print ? under : 1680, left: 70, right: 70, textAlign: "center", fontFamily: k.head, fontWeight: headWeight(k), color: print && !tape && !k.dark ? "#2b2622" : "#fff", ...(title === "plain" ? { textShadow: "0 2px 12px rgba(0,0,0,.7)" } : {}) }}>{name}</div>
      {s.mascot ? <Cow at={s.mascot === true ? "tr" : s.mascot} accent={k.accent} /> : null}
    </AbsoluteFill>
  );
};

/* Outside | inside: two columns, a photo or a drawn icon each, up to three short lines under each. */
const InOut: React.FC<{ s: Extract<ExplainerScene, { kind: "inout" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  const side = (w: Words & { icon: IconName; src?: string; items?: string[] }, j: number) => {
    const x = j ? 560 : 60, cx = x + 230, st = 4 + j * 10;
    const t = interpolate(frame, [st, st + 9], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    const lpx = fitSize(w.ja, 420, 54);
    return (
      <React.Fragment key={j}>
        <div style={{ position: "absolute", left: x, top: 640, width: 460, height: 1040, borderRadius: 24, opacity: t,
          background: j ? `${accent}24` : k.dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)", transform: `translateX(${(1 - t) * (j ? 50 : -50)}px)` }} />
        <div style={{ position: "absolute", left: x + 20, top: 668, width: 420, textAlign: "center", opacity: t }}>
          <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: lpx, lineHeight: 1.22, color: j ? accent : k.ink, whiteSpace: "pre-line" }}><Rich text={w.ja} start={st + 4} /></div>
          {w.en ? <div style={{ fontFamily: k.latin, fontSize: 28, lineHeight: 1.2, color: k.soft, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>{w.en}</div> : null}
        </div>
        {w.src ? (
          <div style={{ position: "absolute", left: x + 20, top: 860, width: 420, height: 520, background: "#fff", padding: 10, opacity: t,
            transform: `rotate(${j ? 1.2 : -1.2}deg)`, boxShadow: "0 12px 28px rgba(0,0,0,0.22)" }}>
            <div style={{ width: "100%", height: "100%", overflow: "hidden" }}><Picture src={w.src} /></div>
          </div>
        ) : (
          <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
            <DrawnIcon name={w.icon} cx={cx} cy={1110} scale={1.35} start={st + 2} accent={accent} seed={`io${j}`} />
          </svg>
        )}
        {(w.items || []).slice(0, 3).map((l, i) => (
          <div key={i} style={{ position: "absolute", left: x + 20, top: 1420 + i * 76, width: 420, textAlign: "center", opacity: interpolate(frame, [st + 8 + i * 4, st + 14 + i * 4], [0, 1], CLAMP),
            ...small(k), fontSize: fitIn(k, l, 430, 52, 28), lineHeight: 1.3, color: k.ink, whiteSpace: "nowrap" }}><Rich text={l} start={st + 12 + i * 4} /></div>
        ))}
      </React.Fragment>
    );
  };
  return (
    <Paper>
      <Kicker text={s.kicker} accent={accent} />
      <Head w={{ ja: s.ja, en: s.en }} size={74} />
      {side(s.left, 0)}
      {side(s.right, 1)}
    </Paper>
  );
};

const LoopTail: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ opacity: interpolate(frame, [0, 10], [0, 1], CLAMP) }}>{children}</AbsoluteFill>;
};

/* Each scene after the first comes in the skin's way: paper rises like a new page, contour and chalk fade, the
   blueprint wipes across, riso stamps down, the station sign slides in like a train, the collage drops onto the table. */
const HOLD = 11;  // frames the page before stays underneath, so a cut never flashes an empty page
const Enter: React.FC<{ children: React.ReactNode; first: boolean }> = ({ children, first }) => {
  const k = useSkin();
  const frame = useCurrentFrame();
  if (first) return <>{children}</>;
  const t = interpolate(frame, [0, (React.useContext(MixCtx).enter || k.motion) === "wipe" ? HOLD : 8], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
  const how = React.useContext(MixCtx).enter || k.motion, long = interpolate(frame, [0, HOLD], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  const style: React.CSSProperties = how === "push" ? { transform: `translateY(${((1 - long) * 100).toFixed(2)}%)` }
    : how === "zoom" ? { opacity: Math.min(1, t * 1.5), transform: `scale(${1.16 - 0.16 * t})` }
    : how === "iris" ? { clipPath: `circle(${(long * 112).toFixed(1)}% at 50% 45%)` }
    : how === "tilt" ? { opacity: Math.min(1, t * 1.6), transform: `translateX(${-(1 - t) * 120}px) rotate(${(1 - t) * -4}deg)` }
    : how === "fade" ? { opacity: t }
      : how === "wipe" ? { clipPath: `inset(0 ${(100 - t * 100).toFixed(2)}% 0 0)` }
        : how === "stamp" ? { opacity: Math.min(1, t * 1.6), transform: `scale(${1.07 - 0.07 * t})` }
          : how === "slide" ? { opacity: Math.min(1, t * 1.4), transform: `translateX(${(1 - t) * 160}px)` }
            : how === "drop" ? { opacity: Math.min(1, t * 1.5), transform: `translateY(${-(1 - interpolate(frame, [0, 10], [0, 1], { ...CLAMP, easing: Easing.out(Easing.back(1.5)) })) * 90}px) rotate(${(1 - t) * -2.4}deg)` }
              : { opacity: t, transform: `translateY(${(1 - t) * 70}px) rotate(${(1 - t) * 0.8}deg)` };
  return <AbsoluteFill style={{ background: k.bg, ...style }}>{children}</AbsoluteFill>;
};

/* How far down a page's drawings and labels reach, by kind; the ones left out end above the spoken words. */
const lowest = (s: ExplainerScene): number => {
  switch (s.kind) {
    case "checklist": case "nogo": return s.note ? 1790 : 870 + 190 * (s.items.length - 1);
    case "card": return s.label ? 1700 + 72 * s.label.ja.split("\n").length : 1500;
    case "route": case "pair": return 1720;
    case "thermo": return s.label || s.compare?.label ? 1690 : 1550;
    case "clock": return 1365 + (s.hours.length - 1) * Math.min(72, 430 / s.hours.length);
    case "bars": return 1590;
    case "icons": return s.note ? 1790 : s.items.length === 3 ? 1250 : 1540;
    case "steps": return 920 + (s.steps.length - 1) * Math.min(250, 760 / Math.max(1, s.steps.length - 1));
    case "capacity": case "elevation": return 1640;
    case "plan": return 1290 + Math.min(3, s.pins.length) * 124;
    case "inout": return 1690;
    default: return 0;
  }
};
/* For a page the other way up: how far its drawing moves, and where its words begin. The two stand together, a little over the middle. */
const upside = (s: ExplainerScene): [number, number] => {
  const from = s.kind === "tally" ? 880 : s.kind === "number" ? 700 : s.kind === "icons" && s.items.length !== 4 && s.items.length <= 3 ? 860 : 740, to = s.kind === "number" ? 1150 : s.kind === "tally" ? 1110 + 300 * (Math.ceil(Math.min(45, s.count) / 15) - 1) : lowest(s);
  const top = Math.max(190, Math.round((1840 - (to - from) - 430) / 2));  // drawing, gap and words as one block, just above the middle
  return [from - top, top + to - from + 130];
};
const sceneBody = (s: ExplainerScene, accent: string): React.ReactNode => {
  switch (s.kind) {
    case "cover": return <Cover s={s} accent={accent} />;
    case "number": return <Behind s={s} accent={accent}>{(a) => <NumberScene s={s} accent={a} />}</Behind>;
    case "tally": return <Tally s={s} accent={accent} />;
    case "checklist": case "nogo": return <ListScene s={s} accent={accent} />;
    case "card": return <Card s={s} accent={accent} />;
    case "route": return <Route s={s} accent={accent} />;
    case "pair": return <Pair s={s} accent={accent} />;
    case "thermo": return <Thermo s={s} accent={accent} />;
    case "compare": return <Behind s={s} deep accent={accent}>{(a) => <Compare s={s} accent={a} />}</Behind>;
    case "clock": return <Clock s={s} accent={accent} />;
    case "bars": return <Bars s={s} accent={accent} />;
    case "icons": return <Icons s={s} accent={accent} />;
    case "steps": return <Behind s={s} deep accent={accent}>{(a) => <Steps s={s} accent={a} />}</Behind>;
    case "quote": return <Behind s={s} accent={accent}>{(a) => <Quote s={s} accent={a} />}</Behind>;
    case "capacity": return <Capacity s={s} accent={accent} />;
    case "elevation": return <Elevation s={s} accent={accent} />;
    case "plan": return <Plan s={s} accent={accent} />;
    case "myth": return <Behind s={s} deep accent={accent}>{(a) => <Myth s={s} accent={a} />}</Behind>;
    case "type": return <Behind s={s} accent={accent}>{(a) => <TypeScene s={s} accent={a} />}</Behind>;
    case "draw": return <Drawn s={s} />;
    case "report": return <Report s={s} accent={accent} />;
    case "inout": return <InOut s={s} accent={accent} />;
    case "screen": return <Screen s={s} accent={accent} />;
    case "end": return <End s={s} accent={accent} />;
    default: return isLesson(s) ? <Behind s={s} deep accent={accent}>{(a) => <Lesson s={s} accent={a} />}</Behind> : null;
  }
};

/* How far the film is, said another way than in bars along the top: dots, a count, a line down the edge, or not at all. */
const Way: React.FC<{ how: string; n: number; at: number; part: number; accent: string; track: string; ink: string; font: string; side?: string; dark: boolean }> = ({ how, n, at, part, accent, track, ink, font, side, dark }) => {
  const line = dark ? "rgba(255,255,255,0.4)" : track, words = dark ? "#ffffff" : ink;
  if (how === "edge") return <div style={{ position: "absolute", left: 0, top: 0, bottom: 0, width: 16, background: line }}><div style={{ width: "100%", height: `${((100 * (at + part)) / Math.max(1, n)).toFixed(1)}%`, background: accent }} /></div>;
  if (how === "dots") return <div style={{ position: "absolute", top: 86, left: 80, right: 80, display: "flex", gap: 18, justifyContent: FLEX[side || "left"] }}>{Array.from({ length: n }, (_, i) => <div key={i} style={{ width: i === at ? 46 : 18, height: 18, borderRadius: 9, background: i <= at ? accent : line }} />)}</div>;
  if (how === "count") return <div style={{ position: "absolute", top: 72, left: 80, right: 80, textAlign: (side as "left") || "left", fontFamily: font, fontWeight: 700, fontSize: 38, lineHeight: "44px", color: words, opacity: 0.72 }}>{at + 1} / {n}</div>;
  return null;
};

/* The music steps back while someone speaks, and comes up again in the pauses. */
const under = (voice: ExplainerProps["voice"], t: number) => {
  const near = Math.min(1, ...(voice || []).map((v) => Math.max(0, v.at - 0.15 - t, t - v.at - v.sec) / 0.35));
  return 0.26 + 0.74 * near;
};

export const Explainer: React.FC<ExplainerProps> = ({ scenes, accent: scriptAccent = "#c8321f", series, music, effects, voice, subs, snow = false, pencil, skin: skinName, learn, mix: mixed }) => {
  const skin = React.useMemo(() => faced(skinOf(skinName, scriptAccent), mixed?.face), [skinName, scriptAccent, mixed?.face]);
  const accent = skin.accent;
  useSkinFonts(skin, (scenes || []).some((s) => s.kind === "report") ? ["dot"] : []);
  useLetters(scenes, learn?.lang);
  const { fps } = useVideoConfig();
  const frame = useCurrentFrame();
  // The film's own length (not the composition's): the preview sheet draws it inside a one-frame still.
  const total = explainerFrames({ scenes }, fps);
  const starts = sceneStarts({ scenes }, fps);
  const now = starts.filter((t) => t <= frame).length - 1;
  const chapters = scenes.map((s, i) => ({ s, i })).filter(({ s }) => s.kind !== "cover" && s.kind !== "end");
  const onPaper = !!scenes[now] && scenes[now].kind !== "cover" && scenes[now].kind !== "end";
  return (
    <SkinCtx.Provider value={skin}>
    <JaCtx.Provider value={hasJa(scenes)}>
    <SnowCtx.Provider value={snow}>
    <PencilCtx.Provider value={pencil}>
    <LearnCtx.Provider value={learn?.lang}>
    {/* A line that still has to wrap breaks between phrases, into even lines: never one letter alone. */}
    <AbsoluteFill lang={hasJa(scenes) ? "ja" : "en"} style={{ background: skin.bg, wordBreak: "auto-phrase", lineBreak: "strict", textWrap: "balance" } as React.CSSProperties}>
      {music ? (
        <Audio src={staticFile(music.src)} startFrom={Math.round((music.start ?? 0) * fps)}
          volume={(f) => (music.volume ?? 0.5) * under(voice, f / fps) * Math.min(interpolate(f, [0, 12], [0, 1], CLAMP), interpolate(f, [total - 40, total - 2], [1, 0], CLAMP))} />
      ) : null}
      {effects ? <Audio src={staticFile(effects)} volume={0.45} /> : null}
      {(voice || []).map((v, i) => <Sequence key={`v${i}`} from={Math.round(v.at * fps)} durationInFrames={Math.ceil(v.sec * fps) + 6}><Audio src={staticFile(v.src)} volume={1.5} /></Sequence>)}
      {scenes.map((s, i) => {
        const frames = Math.max(1, Math.round(s.sec * fps));
        return (
          <Sequence key={i} from={starts[i]} durationInFrames={frames + (i < scenes.length - 1 ? HOLD : 0)}>
            <Freeze frame={frames - 1} active={(f) => f >= frames}>
              <Sequence durationInFrames={frames}><MixCtx.Provider value={{ ...mixed, ...mixed?.scenes?.[i] }}><UpCtx.Provider value={mixed?.scenes?.[i]?.low ? upside(s)[0] : 0}><LowCtx.Provider value={mixed?.scenes?.[i]?.low ? upside(s)[1] : 0}><Enter first={i === 0}>{s.kind === "end" && s.src && s.ending && s.ending !== "shade" ? <BrightEnd s={s} accent={accent} /> : s.kind === "end" && s.src && scenes.some((x) => x.kind === "draw") ? <DrawnEnd s={s} /> : s.kind === "end" && keeps(scenes) ? <LessonEnd s={s} scenes={scenes} accent={accent} /> : <LiftCtx.Provider value={(s as { say?: string }).say?.replace(/\*/g, "").trim() ? Math.min(1, (SUBS - 24) / Math.max(1, lowest(s))) : 1}>{sceneBody(s, accent)}</LiftCtx.Provider>}</Enter></LowCtx.Provider></UpCtx.Provider></MixCtx.Provider></Sequence>
            </Freeze>
          </Sequence>
        );
      })}
      {(subs || []).filter((x) => frame >= Math.round(x.at * fps) && frame < Math.round(x.to * fps)).slice(-1).map((x) => (
        <div key={x.at} style={{ position: "absolute", top: SUBS, left: 60, right: 60, display: "flex", justifyContent: "center" }}>
          <div style={{ background: "rgba(10,12,24,0.78)", color: "#fff", borderRadius: 18, padding: "14px 30px", fontFamily: smallFace(skin), fontWeight: skin.fonts.head === "dela" ? 700 : headWeight(skin), fontSize: 52, lineHeight: 1.3, textAlign: "center", whiteSpace: "pre-line" }}>{inLines(x.text, 16.6, textEm)}</div>
        </div>
      ))}
      {/* Seamless loop: the last 12 frames fade into the very first frame, so the replay starts where the film ends. */}
      {scenes[0] && scenes[0].kind === "cover" && total > 24 ? (
        <Sequence from={total - 12} durationInFrames={12}>
          <LoopTail><Freeze frame={0}><MixCtx.Provider value={mixed || {}}><Cover s={scenes[0]} accent={accent} /></MixCtx.Provider></Freeze></LoopTail>
        </Sequence>
      ) : null}
      {onPaper && mixed?.bar && mixed.bar !== "parts" ? <Way how={mixed.bar} n={chapters.length} at={chapters.findIndex((c) => c.i === now)} part={(frame - starts[now]) / Math.max(1, (starts[now + 1] ?? total) - starts[now])} accent={accent} track={skin.track} ink={skin.ink} font={skin.latin} side={mixed.side} dark={!!(scenes[now] as { src?: string }).src && !["card", "screen"].includes(scenes[now].kind)} /> : onPaper ? (
        <div style={{ position: "absolute", top: 92, left: 80, right: 80, display: "flex", gap: 14 }}>
          {chapters.map(({ i }) => {
            const end = starts[i + 1] ?? total;
            const fill = i < now ? 1 : i > now ? 0 : (frame - starts[i]) / Math.max(1, end - starts[i]);
            return (
              <div key={i} style={{ flex: 1, height: 10, borderRadius: 5, background: skin.track, overflow: "hidden" }}>
                <div style={{ width: `${Math.round(fill * 100)}%`, height: "100%", background: accent, borderRadius: 5 }} />
              </div>
            );
          })}
        </div>
      ) : null}
      {series ? <div style={{ position: "absolute", bottom: 120, right: 80, fontFamily: skin.latin, fontSize: 30, color: "rgba(0,0,0,0.0)" }}>{series}</div> : null}
    </AbsoluteFill>
    </LearnCtx.Provider>
    </PencilCtx.Provider>
    </SnowCtx.Provider>
    </JaCtx.Provider>
    </SkinCtx.Provider>
  );
};

/* The preview before a render: each scene's settled frame, four to a row, numbered with its kind. One still. */
export const ExplainerSheet: React.FC<SheetProps> = (p) => {
  const { fps } = useVideoConfig();
  const frames = p.frames && p.frames.length ? p.frames : settledFrames(p, fps);
  const starts = sceneStarts(p, fps);
  const k = SHEET.cell / 1080;
  return (
    <AbsoluteFill style={{ background: "#2a2622" }}>
      {frames.map((f, i) => {
        const scene = Math.max(0, starts.filter((t) => t <= f).length - 1);
        return (
          <div key={i} style={{ position: "absolute", left: (i % SHEET.cols) * SHEET.cell, top: Math.floor(i / SHEET.cols) * (SHEET.cellH + SHEET.label), width: SHEET.cell, height: SHEET.cellH + SHEET.label }}>
            <div style={{ width: SHEET.cell, height: SHEET.cellH, overflow: "hidden", position: "relative" }}>
              <div style={{ width: 1080, height: 1920, transform: `scale(${k})`, transformOrigin: "0 0", position: "absolute" }}>
                <Freeze frame={f}><Explainer {...p} music={undefined} effects={undefined} voice={undefined} pencil={undefined} /></Freeze>
              </div>
            </div>
            <div style={{ height: SHEET.label, color: "#f3ede1", fontFamily: KALAM, fontSize: 22, lineHeight: `${SHEET.label}px`, paddingLeft: 10 }}>
              {scene + 1}. {p.scenes[scene]?.kind} · {(f / fps).toFixed(1)}s{i === 0 && p.skin ? ` · ${p.skin}` : ""}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
