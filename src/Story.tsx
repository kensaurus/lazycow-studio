/**
 * FILE: src/Story.tsx
 * PURPOSE: The house reel: graded shots, a reversal hook, proof lines, an end card.
 * OVERVIEW: Shots cross-dissolve over 8 frames and push in a little. Words come
 *           from the website's SSOT lines (reversal-lines.ts, place-line.ts).
 *           Japanese hook is vertical Shippori Mincho on tall canvases, with the
 *           English in Cormorant italic. No boxes behind text, a soft shadow and
 *           a low gradient carry legibility.
 * DEPENDENCIES: remotion, shared/story-layout.mjs, public/fonts
 * USAGE: compositions Story-9x16, Story-4x5, Story-16x9; props from py/studio/reels.py
 * NOTES: Positions come from storyLayout so test/story.test.mjs can check the safe zone.
 *        `look` (film, punch, split, ember) and `recipe` (countdown, timeline, pov, altitude, report, myth, packing, route,
 *        quiz) come from src/looks.tsx; without them this is the house reel, unchanged. The myth's strike-through is
 *        drawn here, in the headline's own letters (Hook `strike`), so it lies on the words wherever the layout puts them.
 *        `typeKit`, `palette` and `motion` (src/typekit.ts, shared/type-kits.json) dress the words: type pairing,
 *        colours, how they arrive. Missing: Shippori Mincho and Cormorant on paper, typed in, as before.
 *        Words from frame 0 (27 Nov 2026): a headline that starts at 0.0 s (every render since: py/studio/reels.py
 *        open_on_words) stands whole on the first frame, with its English and kicker; `motion` still dresses the lines'
 *        kit and an older reel's typed-in headline. With `loop`, it comes back over the loop ending so the last frame
 *        matches the first (shared/looks.mjs opensShown, headlineAlpha).
 */
import React from "react";
import {
  AbsoluteFill,
  Audio,
  Easing,
  OffthreadVideo,
  Sequence,
  continueRender,
  delayRender,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { lineBox, rowFont, seriesBox, storyLayout, uprightUnits } from "../shared/story-layout.mjs";
import { endingOf, enFont, kitOf, motionOf, paletteOf, useKitFonts, type Ending, type Kit, type Motion, type Palette } from "./typekit";
import { spokenStates } from "../shared/spoken.mjs";
import {
  EmberOverlay, FADE, FilmOverlay, HoldShot, ImpactShot, JumpShot, KickerLine, LettersOpen, LoopTail, Meter, MirrorShot, MonoShot, MoveShot, Numeral, OVERLAP, PrintShot, PulseShot, StepShot, PunchFlash, PunchShot, Rail, SplitShots, TypedHook, Weave,
  Checklist, DateStamp, QuizMarks, RouteLine,
  LoopTailCtx, cutFrames, isMoveLook, parseMeter, strikeAt, type Kicker, type Look, type Recipe,
} from "./looks";
import { LOOP_FRAMES, headlineAlpha } from "../shared/looks.mjs";
import { Unit, type Place } from "./upright";

/* Word-by-word captions: the word being said is warm amber, words still to come are dimmed, said words are paper. */
const SAYING = "#f4c66b";
const sayStyle = (state: string | undefined, accent = SAYING): React.CSSProperties =>
  state === "now" ? { color: accent } : state === "next" ? { opacity: 0.58 } : {};
/* A reel's type pairing, colours and word motion (src/typekit.ts, shared/type-kits.json); the house ones by default. */
type Dress = { k: Kit; p: Palette; m: Motion; natural?: boolean };
const DressCtx = React.createContext<Dress>({ k: kitOf(), p: paletteOf(), m: motionOf() });
const useDress = () => React.useContext(DressCtx);
/** A line's text with each character styled by whether the voice has said it (plain text when not spoken). */
const SpokenText: React.FC<{ text: string; spoken?: { from: number; to: number } }> = ({ text, spoken }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { p } = useDress();
  const states = spokenStates(text, spoken, frame / fps);
  if (!states) return <>{text}</>;
  return <>{[...text].map((ch, k) => (ch === "\n" ? "\n" : <span key={k} style={sayStyle(states[k], p.accent)}>{ch}</span>))}</>;
};
/* Myth: the strike-through's red, drawn across the headline as a transform (scale) only. */
const STRIKE = "#e0483e";
const SHADOW = "0 2px 22px rgba(0,0,0,0.55), 0 1px 3px rgba(0,0,0,0.5)";

const fontHandle = delayRender("fonts");
Promise.all([
  new FontFace("Shippori Mincho", `url(${staticFile("fonts/ShipporiMincho-Bold.ttf")})`, { weight: "700" }).load(),
  new FontFace("Shippori Mincho", `url(${staticFile("fonts/ShipporiMincho-Medium.ttf")})`, { weight: "500" }).load(),
  new FontFace("Cormorant", `url(${staticFile("fonts/CormorantGaramond-Italic.ttf")})`, { style: "italic", weight: "300 700" }).load(),
])
  .then((faces) => {
    // FontFaceSet.add is in every browser Remotion renders with; the "dom" types in use here leave it out.
    faces.forEach((f) => (document.fonts as unknown as { add(face: FontFace): void }).add(f));
    continueRender(fontHandle);
  })
  .catch(() => continueRender(fontHandle));

export type StoryShot = {
  src: string;
  durationSec: number;
  push?: number;
  /** Left without a push-in, and what it is (py/studio/reels.py few_pushes). */
  plain?: "video" | "photo";
  /** A time-of-day or season mark read from the clip's capture data (朝 昼 夕 夜 / 春 夏 秋 冬). */
  label?: string;
  labelEn?: string;
  /** The source was shot upright (split look picks the grade that is not blur-filled). */
  portrait?: boolean;
  /** Opening shot only: a transparent cut-out of its subject, drawn over the headline (Behind). */
  fg?: string;
};
/** A second picture track (V2, py/studio/layers.py): a B-roll cutaway over a running shot, or a paper-print inset. */
export type StoryLayer = {
  src: string;
  atSec: number;
  durationSec: number;
  kind: "cutaway" | "inset";
  /** Inset only: where it sits, as fractions of the frame, and its tilt in degrees. */
  rect?: { x: number; y: number; w: number; h: number };
  tilt?: number;
};
export type StoryBeat = {
  kind: "hook" | "line" | "end";
  ja: string;
  en: string;
  startSec: number;
  endSec: number;
  /** Which side a line sits on: the build picks the side of the shot where the picture is quiet. */
  side?: "left" | "right";
  /** Countdown recipe: this line's number (3, 2, 1). */
  n?: number;
  /** Read aloud by the reel's voice from..to (seconds): the words light up as they are said (shared/spoken.mjs). */
  spoken?: { from: number; to: number };
};
export type TextStyle = "column" | "centre" | "lower" | "split";
export type StoryProps = {
  shots9x16: StoryShot[];
  shots16x9: StoryShot[];
  /** V2 layers per size (empty or missing: one picture track, as before). */
  layers9x16?: StoryLayer[];
  layers16x9?: StoryLayer[];
  beats: StoryBeat[];
  handle: string;
  /** Where the headline and lines live (shared/story-layout.mjs). */
  style?: TextStyle;
  /** Real ambience from a ranch clip, under every shot so the cuts do not drop the sound. */
  bed?: { src: string; volume: number } | null;
  /** Picture look and word recipe (src/looks.tsx, shared/looks.json). */
  look?: Look | null;
  recipe?: Recipe | null;
  /** A short framing label shown with the headline; guard-checked by the assembler. */
  kicker?: Kicker | null;
  /** End on the opening frame so a replay has no seam. */
  loop?: boolean;
  /** Type pairing, colours and how the words arrive (shared/type-kits.json); missing = the house ones. */
  typeKit?: string | null;
  palette?: string | null;
  motion?: string | null;
  /** How the name closes the reel (shared/type-kits.json endings); missing = in the middle. */
  ending?: string | null;
  /** The grade "As it was filmed": no shade over the lower half, and a sky that darkens softly behind the headline. */
  natural?: boolean;
  /** How the words sit on screen (py/studio/premise.py TEXTS): captions (the headline, then lines replacing each
   *  other), single (the headline held, no lines), stack (lines stay and build a list), topline (one plain line at the
   *  top, like a phone's text tool). Missing = captions. */
  textMode?: TextMode | null;
  /** Ask, then answer (py/studio/asking.py): the question this reel ends on, and the answer to an earlier one. */
  series?: StorySeries | null;
};

export type StorySeries = {
  ask?: { ja: string; en: string; seriesJa: string; seriesEn: string; nextJa: string; nextEn: string };
  /** The question stands from `from`, its answer comes at `at` over the shot that shows it, both leave at `to` (seconds). */
  answer?: { ja: string; en: string; seriesJa: string; seriesEn: string; answerJa: string; answerEn: string; from: number; at: number; to: number };
};

export type TextMode = "captions" | "single" | "stack" | "topline";

const ShotLayer: React.FC<{ shot: StoryShot; frames: number; first: boolean; look?: Look | null; index: number; len: number; last: boolean; start: number }> = ({ shot, frames, first, look, index, len, last, start }) => {
  const frame = useCurrentFrame();
  if (look === "punch") return <PunchShot shot={shot} frames={frames} index={index} />;
  if (look && isMoveLook(look)) return <MoveShot shot={shot} len={len} index={index} look={look} first={first} last={last} />;
  if (look === "jump") return <JumpShot shot={shot} frames={frames} index={index} />;
  if (look === "pulse") return <PulseShot shot={shot} frames={frames} start={start} />;
  if (look === "mono") return <MonoShot shot={shot} frames={frames} first={first} fade={FADE} />;
  if (look === "print") return <PrintShot shot={shot} len={len} index={index} first={first} />;
  if (look === "steps") return <StepShot shot={shot} frames={frames} />;
  if (look === "hold") return <HoldShot shot={shot} frames={frames} />;
  if (look === "mirror") return <MirrorShot shot={shot} frames={frames} index={index} first={first} fade={FADE} />;
  if (look === "impact") return <ImpactShot shot={shot} frames={frames} index={index} />;
  const opacity = first ? 1 : interpolate(frame, [0, FADE], [0, 1], { extrapolateRight: "clamp" });
  const push = shot.push ?? 0.05;
  const scale = interpolate(frame, [0, frames], [1, 1 + push], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ opacity }}>
      <OffthreadVideo
        src={staticFile(shot.src)}
        volume={0.7}
        style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})` }}
      />
    </AbsoluteFill>
  );
};

/* V2. A cutaway comes in almost as a hard cut (3 frames) and leaves the same way; it is silent, so the base shot's
   own sound runs under it and the cut back reads as an L-cut. An inset is a tilted paper print that settles in. */
const LayerClip: React.FC<{ layer: StoryLayer; frames: number }> = ({ layer, frames }) => {
  const frame = useCurrentFrame();
  const { width, height, fps } = useVideoConfig();
  if (layer.kind === "cutaway") {
    const a = Math.min(interpolate(frame, [0, 3], [0, 1], CLAMP_BOTH), interpolate(frame, [frames - 3, frames], [1, 0], CLAMP_BOTH));
    const scale = interpolate(frame, [0, frames], [1.06, 1.0], CLAMP_BOTH);
    return (
      <AbsoluteFill style={{ opacity: a }}>
        <OffthreadVideo src={staticFile(layer.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})` }} />
      </AbsoluteFill>
    );
  }
  const r = layer.rect ?? { x: 0.06, y: 0.13, w: 0.46, h: 0.3 };
  const pad = Math.round(Math.min(width, height) * 0.014);
  const settle = spring({ frame, fps, config: { damping: 14, stiffness: 140 } });
  const out = interpolate(frame, [frames - 6, frames], [1, 0], CLAMP_BOTH);
  const tilt = (layer.tilt ?? 0) + interpolate(settle, [0, 1], [(layer.tilt ?? 0) >= 0 ? 6 : -6, 0]);
  const w = r.w * width, h = Math.min(r.h * height, w * 1.25);
  return (
    <div
      style={{
        position: "absolute", left: r.x * width, top: r.y * height, width: w, height: h + pad * 3,
        background: "#f7f4ec", padding: pad, paddingBottom: pad * 4, boxSizing: "border-box",
        boxShadow: "0 18px 40px rgba(0,0,0,0.45), 0 2px 6px rgba(0,0,0,0.35)",
        transform: `rotate(${tilt.toFixed(2)}deg) scale(${interpolate(settle, [0, 1], [0.86, 1]).toFixed(3)})`,
        opacity: Math.min(interpolate(frame, [0, 5], [0, 1], CLAMP_BOTH), out),
      }}
    >
      <OffthreadVideo src={staticFile(layer.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
    </div>
  );
};
const CLAMP_BOTH = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const LayerTrack: React.FC<{ layers: StoryLayer[] }> = ({ layers }) => {
  const { fps } = useVideoConfig();
  return (
    <>
      {layers.map((l, i) => {
        const frames = Math.max(1, Math.round(l.durationSec * fps));
        return (
          <Sequence key={i} from={Math.round(l.atSec * fps)} durationInFrames={frames}>
            <LayerClip layer={l} frames={frames} />
          </Sequence>
        );
      })}
    </>
  );
};

/**
 * A soft dark pool behind words, so they hold on snow and sky. Not a box: it fades to nothing.
 * wide: behind one upright column in a film shown as it was filmed. The usual pool is as narrow as the column and stands far
 * out above it, which is a grey streak on a bright sky (31 Dec 2026).
 */
const Scrim: React.FC<{ x: number; y: number; w: number; h: number; alpha: number; strength?: number; wide?: boolean }> = ({ x, y, w, h, alpha, strength = 0.5, wide = false }) => (
  <div
    style={{
      position: "absolute",
      left: x - w * (wide ? 2.5 : 0.25),
      top: y - h * (wide ? 0.2 : 0.35),
      width: w * (wide ? 6 : 1.5),
      height: h * (wide ? 1.4 : 1.7),
      background: `radial-gradient(ellipse at 50% 50%, rgba(10,12,8,${strength}) 0%, rgba(10,12,8,${strength * 0.6}) 38%, rgba(10,12,8,0) 70%)`,
      opacity: alpha,
      pointerEvents: "none",
    }}
  />
);

function useBeatProgress(beat: StoryBeat) {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const t = frame / fps;
  const inT = interpolate(t, [beat.startSec, beat.startSec + 0.5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const outT = interpolate(t, [beat.endSec - 0.35, beat.endSec], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return { t, alpha: Math.min(inT, outT), live: t >= beat.startSec && t < beat.endSec };
}

/* How one letter of the headline arrives (motion): typed (the house: one after another, rising a little), lines that
   rise together, letters that pop, letters that come into focus, or a wipe across each line (wipeClip). */
const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
function letterIn(m: Motion, frame: number, start: number, index: number, line: number): { opacity: number; transform?: string; filter?: string } {
  if (m === "wipe") return { opacity: 1 };
  if (m === "rise") {
    const a = interpolate(frame, [start + line * 7, start + line * 7 + 14], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) });
    return { opacity: a, transform: `translateY(${(1 - a) * 48}px)` };
  }
  if (m === "pop") {
    const a = interpolate(frame, [start + index * 1.6, start + index * 1.6 + 9], [0, 1], CLAMP);
    return { opacity: Math.min(1, a * 2), transform: `scale(${interpolate(a, [0, 0.7, 1], [0.3, 1.12, 1])})` };
  }
  if (m === "blur") {
    const a = interpolate(frame, [start + index * 1.2, start + index * 1.2 + 14], [0, 1], CLAMP);
    return { opacity: a, filter: a < 1 ? `blur(${(1 - a) * 14}px)` : undefined };
  }
  const a = interpolate(frame, [start + index * 2.2, start + index * 2.2 + 10], [0, 1], CLAMP);
  return { opacity: a, transform: `translateY(${interpolate(a, [0, 1], [14, 0])}px)` };
}
const wipeClip = (frame: number, from: number, vertical: boolean) => {
  const w = interpolate(frame, [from, from + 16], [0, 100], { ...CLAMP, easing: Easing.inOut(Easing.cubic) });
  return vertical ? `inset(0 -20% ${100 - w}% -20%)` : `inset(-20% ${100 - w}% -20% 0)`;
};

/** Myth: one bar across a column (vertical) or row (horizontal) of the headline, drawn from its start by scale only. */
const strikeBar = (vertical: boolean, p: number): React.CSSProperties => ({
  position: "absolute",
  background: STRIKE,
  boxShadow: "0 2px 10px rgba(0,0,0,0.45)",
  borderRadius: "0.05em",
  pointerEvents: "none",
  ...(vertical
    ? { left: "50%", top: "-4%", width: "0.1em", height: "108%", marginLeft: "-0.05em", transformOrigin: "50% 0", transform: `rotate(1.5deg) scaleY(${p})` }
    : { top: "58%", left: "-4%", height: "0.1em", width: "108%", marginTop: "-0.05em", transformOrigin: "0 50%", transform: `rotate(-1.5deg) scaleX(${p})` }),
});

/** Behind words on a picture that stays as it was filmed: darkest at the words, less towards the edge they stand
 *  near (a blue sky stays blue), and gone just past them. Only for words up there or down there: from the middle it would darken half the picture (then: Scrim). */
const nearEdge = (from: number, to: number, height: number) => to < height * 0.46 || from > height * 0.6;
const Fall: React.FC<{ from: number; to: number; height: number; alpha: number }> = ({ from, to, height, alpha }) => {
  const top = to < height * 0.46, at = (y: number) => Math.round((100 * (top ? y : height - y)) / height);
  const mid = at((from + to) / 2), end = Math.min(100, at(top ? to : from) + 14);
  return <AbsoluteFill style={{ opacity: alpha, background: `linear-gradient(${top ? 180 : 0}deg, rgba(10,12,8,0.12) 0%, rgba(10,12,8,0.32) ${mid}%, rgba(10,12,8,0) ${end}%)` }} />;
};

const Hook: React.FC<{ beat: StoryBeat; style: TextStyle; strike?: boolean }> = ({ beat, style, strike = false }) => {
  const { width, height, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  // Whole from frame 0 when it starts there (no fade, no letters arriving), and back over the loop ending.
  const { alpha, live, shown } = headlineAlpha(beat, frame, fps, { tail: React.useContext(LoopTailCtx) });
  const { k, p, m, natural } = useDress();
  if (!live) return null;
  const columns = beat.ja.split("\n");
  const L = storyLayout(width, height, columns, style);
  const textAlign = L.vertical ? undefined : (L.hookAlign as "left" | "right" | "center");
  const enAlign = L.vertical ? (L.hookEn.x > L.safe.x + 40 ? "right" : "left") : textAlign;
  const startFrame = beat.startSec * fps;
  const said = spokenStates(beat.ja, beat.spoken, frame / fps);
  // Myth: a bar strikes through each column or row in turn at strikeAt (shared/looks.mjs; the sound's soft hit too).
  const struck = (c: number) => (strike ? interpolate(frame, [strikeAt(beat) * fps + c * 4, strikeAt(beat) * fps + c * 4 + 8], [0, 1], { ...CLAMP, easing: Easing.out(Easing.cubic) }) : 0);
  const dim = strike ? 1 - 0.25 * struck(columns.length - 1) : 1;
  let index = 0;
  let at = 0;  // code point index in beat.ja (line breaks count), for the spoken state
  return (
    <>
      {natural && nearEdge(L.hook.y, L.hook.y + L.hook.h, height) ? <Fall from={L.hook.y} to={L.hook.y + L.hook.h} height={height} alpha={alpha} />
        : <Scrim x={L.hook.x} y={L.hook.y} w={L.hook.w} h={L.hook.h} alpha={alpha} strength={0.42} wide={natural && L.vertical} />}
      {beat.en ? <Scrim x={L.hookEn.x} y={L.hookEn.y} w={L.hookEn.w} h={L.hookEn.h * 0.7} alpha={alpha} strength={0.5} /> : null}
      <div
        style={{
          position: "absolute",
          left: L.hook.x,
          top: L.hook.y,
          width: L.hook.w,
          height: L.hook.h,
          writingMode: L.vertical ? "vertical-rl" : "horizontal-tb",
          fontFamily: k.jaFamily,
          fontWeight: k.hookWeight,
          fontSize: L.hook.font,
          lineHeight: L.vertical ? 1.32 : 1.3,
          letterSpacing: L.vertical ? "0.08em" : "0.04em",
          textAlign,
          color: p.text,
          textShadow: SHADOW,
          opacity: interpolate(alpha, [0, 1], [0, 1]),
        }}
      >
        {columns.map((col, c) => (
          <div key={c} style={m === "wipe" && !shown ? { clipPath: wipeClip(frame, startFrame + 4 + c * 7, L.vertical) } : undefined}>
            <span style={{ position: "relative", display: "inline-block" }}>
            {uprightUnits(col, L.vertical).map((ch: Place, j: number, units: Place[]) => {
              const state = said?.[at];
              at += [...ch.t].length + (j === units.length - 1 ? 1 : 0);
              const arrive = letterIn(m, frame, startFrame + 4, index++, c);
              const { opacity, transform, filter } = shown ? { opacity: 1, transform: undefined, filter: undefined } : arrive;
              return (
                <span
                  key={index}
                  style={{
                    display: "inline-block",
                    whiteSpace: "pre",  // a space in a box of its own has no width: "Coffee,madeslowly."
                    opacity: opacity * (state === "next" ? 0.58 : 1) * dim,
                    color: state === "now" ? p.accent : undefined,
                    transform,
                    filter,
                  }}
                >
                  <Unit u={ch} />
                </span>
              );
            })}
            {strike && struck(c) > 0 ? <span style={strikeBar(L.vertical, struck(c))} /> : null}
            </span>
          </div>
        ))}
      </div>
      <div
        style={{
          position: "absolute",
          left: L.hookEn.x,
          top: L.hookEn.y,
          width: L.hookEn.w,
          ...enFont(k),
          fontSize: L.hookEn.font * k.enScale,
          lineHeight: 1.15,
          textAlign: enAlign,
          color: p.enColor,
          textShadow: SHADOW,
          opacity: (shown ? 1 : interpolate(frame, [startFrame + 14, startFrame + 28], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" })) * alpha,
        }}
      >
        {beat.en}
      </div>
    </>
  );
};

/* A proof line arrives the reel's way: rising (the house), popping a little, coming into focus, or wiped on. */
function lineIn(m: Motion, alpha: number, rise: number, align: string): React.CSSProperties {
  if (m === "pop") return { transform: `scale(${interpolate(alpha, [0, 1], [0.9, 1])})`, transformOrigin: align === "right" ? "right bottom" : align === "center" ? "center" : "left bottom" };
  if (m === "blur") return { filter: alpha < 1 ? `blur(${(1 - alpha) * 10}px)` : undefined };
  if (m === "wipe") return { clipPath: align === "right" ? `inset(-10% -10% -10% ${(1 - alpha) * 100}%)` : `inset(-10% ${(1 - alpha) * 100}% -10% -10%)` };
  return { transform: `translateY(${rise}px)` };
}

const Line: React.FC<{ beat: StoryBeat; style: TextStyle }> = ({ beat, style }) => {
  const { width, height } = useVideoConfig();
  const { alpha, live } = useBeatProgress(beat);
  const { k, p, m } = useDress();
  if (!live) return null;
  const L = storyLayout(width, height, undefined, style);
  const B = lineBox(L, beat.side);
  const top = B.y < L.safe.y + (L.safe.bottom - L.safe.y) / 3;
  const rise = interpolate(alpha, [0, 1], [top ? -18 : 18, 0]);
  const items = B.align === "right" ? "flex-end" : B.align === "center" ? "center" : "flex-start";
  return (
    <>
    <Scrim x={B.x + (B.align === "right" ? B.w * 0.2 : 0)} y={B.y + (top ? 0 : B.h * 0.25)} w={B.w * 0.8} h={B.h * 0.75} alpha={alpha} strength={0.55} />
    <div
      style={{
        position: "absolute",
        left: B.x,
        top: B.y,
        width: B.w,
        height: B.h,
        display: "flex",
        flexDirection: "column",
        justifyContent: top ? "flex-start" : "flex-end",
        alignItems: items,
        textAlign: B.align as "left" | "right" | "center",
        opacity: alpha,
        ...lineIn(m, alpha, rise, B.align),
      }}
    >
      <div style={{ width: 56, height: 3, background: p.bar, opacity: 0.85, marginBottom: 18, boxShadow: SHADOW }} />
      {/* lang="ja" + auto-phrase: a long line breaks between phrases, never inside コンクリート (24 Dec) */}
      <div
        lang="ja"
        style={{
          fontFamily: k.jaFamily,
          fontWeight: k.lineWeight,
          fontSize: L.line.font,
          lineHeight: 1.4,
          color: p.text,
          textShadow: SHADOW,
          letterSpacing: "0.04em",
          whiteSpace: "pre-line",
          wordBreak: "auto-phrase" as "normal",
          lineBreak: "strict",
          textWrap: "balance",
        }}
      >
        <SpokenText text={beat.ja} spoken={beat.spoken} />
      </div>
      <div
        style={{
          ...enFont(k),
          fontSize: L.line.enFont * k.enScale,
          lineHeight: 1.35,
          color: p.enColor,
          opacity: 0.92,
          textShadow: SHADOW,
          marginTop: 4,
        }}
      >
        {beat.en}
      </div>
    </div>
    </>
  );
};

const End: React.FC<{ beat: StoryBeat; handle: string; ending: Ending }> = ({ beat, handle, ending }) => {
  const { width, height } = useVideoConfig();
  const { alpha, live } = useBeatProgress(beat);
  const { k, p, natural } = useDress();
  if (!live || !(beat.ja || beat.en || handle)) return null;  // no name to close with: the picture stays as it is
  const L = storyLayout(width, height);
  const big = (L.vertical ? 132 : 112) * k.enScale;
  // A registered name written as kanji then a Latin "A&B" part (the ranch's) sets the two parts on two lines.
  const split = /^([^\x00-\x7F]+)([A-Za-z]+&[A-Za-z]+)$/.exec(beat.ja);
  const [kanji, latin] = split ? [split[1], split[2].replace("&", " & ")] : [beat.ja, beat.en];
  const ja = (size: number, spacing = "0.5em"): React.CSSProperties => ({ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: size, letterSpacing: spacing });
  const en = (size: number): React.CSSProperties => ({ ...enFont(k), fontSize: size, lineHeight: 1.05 });
  const at = (size: number): React.CSSProperties => ({ ...enFont(k), textTransform: undefined, fontSize: size * Math.min(1, k.enScale), letterSpacing: "0.06em" });
  // Every ending stays inside the text area; only the middle card darkens the whole picture.
  const shade = alpha * (natural ? 0.55 : 1);  // as it was filmed: the last picture is what the film was about
  const box: React.CSSProperties = { position: "absolute", left: L.end.x, width: L.end.w, display: "flex", flexDirection: "column", color: p.text, textShadow: SHADOW, opacity: alpha };
  const low = height - (L.safe.bottom ?? L.end.y + L.end.h) + 8;
  if (ending === "sign") return (
    <>
      <AbsoluteFill style={{ background: "linear-gradient(to top, rgba(20,22,18,0.62) 0%, rgba(20,22,18,0.38) 34%, rgba(20,22,18,0) 58%)", opacity: shade }} />
      <div style={{ ...box, bottom: low, alignItems: "flex-start" }}>
        <div style={{ width: 64, height: 3, background: p.bar, marginBottom: 18 }} />
        <div style={en(big * 0.8)}>{latin || kanji}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 22, marginTop: 12 }}>
          {latin ? <span style={ja(36, "0.18em")}>{kanji}</span> : null}{handle ? <span style={at(38)}>{handle}</span> : null}
        </div>
      </div>
    </>
  );
  if (ending === "big") return (
    <>
      <AbsoluteFill style={{ background: "linear-gradient(to right, rgba(20,22,18,0.6), rgba(20,22,18,0.12))", opacity: shade }} />
      <div style={{ ...box, top: L.end.y - (L.vertical ? 60 : 0), alignItems: "flex-start" }}>
        {(latin || kanji).split(/ (?=& )|(?<=&) /).map((w, i) => <div key={i} style={{ ...en(big * 1.42), lineHeight: 0.98 }}>{w}</div>)}
        <div style={{ display: "flex", alignItems: "baseline", gap: 24, marginTop: 26 }}>
          {latin ? <span style={ja(34, "0.2em")}>{kanji}</span> : null}{handle ? <span style={at(32)}>{handle}</span> : null}
        </div>
      </div>
    </>
  );
  if (ending === "strip") return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, bottom: low, height: 168, background: "rgba(20,22,18,0.72)", borderTop: `3px solid ${p.bar}`, opacity: alpha }} />
      <div style={{ ...box, bottom: low, height: 168, flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: 24 }}>
        <span style={en(big * 0.6)}>{latin || kanji}</span>
        <span style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 8 }}>
          {latin ? <span style={{ ...ja(34, "0.2em"), marginRight: "-0.2em" }}>{kanji}</span> : null}{handle ? <span style={at(34)}>{handle}</span> : null}
        </span>
      </div>
    </>
  );
  return (
    <>
      <AbsoluteFill style={{ background: "rgba(20,22,18,0.38)", opacity: alpha }} />
      <div style={{ ...box, top: L.end.y, height: L.end.h, alignItems: "center", justifyContent: "center" }}>
        <div style={{ ...ja(40), marginRight: "-0.5em" }}>{kanji}</div>
        <div style={{ ...en(big), marginTop: 6 }}>{latin}</div>
        {handle ? (
          <>
            <div style={{ width: 64, height: 2, background: p.rule, margin: "22px 0 18px", boxShadow: "0 0 0 1px rgba(250,248,241,0.6)" }} />
            <div style={at(38)}>{handle}</div>
          </>
        ) : null}
      </div>
    </>
  );
};

/* The card a reel that asks ends on: the series, the question, "the answer is in the next one", then whose reel it is. A
   project in one language has no second one under it. */
const Ask: React.FC<{ beat: StoryBeat; handle: string; ask: NonNullable<StorySeries["ask"]> }> = ({ beat, handle, ask }) => {
  const { width, height } = useVideoConfig();
  const { alpha, live } = useBeatProgress(beat);
  const { k, p } = useDress();
  if (!live) return null;
  const L = storyLayout(width, height), s = L.safe, w = s.right - s.x - 20;
  const rows = ask.ja.split("\n"), own = /[\u3040-\u30ff\u3400-\u9fff]/.test(ask.ja), tall = height / width > 1.5;
  const size = rowFont(rows, w, tall ? 104 : 92), small = tall ? 40 : 34;
  const name = [ask.seriesJa, ask.en && ask.seriesEn !== ask.seriesJa ? ask.seriesEn : ""].filter(Boolean).join("  ");
  return (
    <>
      <AbsoluteFill style={{ background: "rgba(20,22,18,0.56)", opacity: alpha }} />
      <div style={{ position: "absolute", left: s.x + 10, top: s.y, width: w, height: s.bottom - s.y, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", textAlign: "center", color: p.text, textShadow: SHADOW, opacity: alpha }}>
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: small, letterSpacing: "0.08em" }}>{name}</div>
        <div style={{ width: 64, height: 3, background: p.bar, margin: "22px 0 26px" }} />
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.hookWeight, fontSize: size, lineHeight: 1.3, whiteSpace: "pre" }}>{ask.ja}</div>
        {ask.en ? <div style={{ ...enFont(k), fontSize: Math.round(L.line.enFont * 1.15 * k.enScale), lineHeight: 1.3, marginTop: 14 }}>{ask.en}</div> : null}
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: small, marginTop: 44 }}>{own ? ask.nextJa : ask.nextEn}</div>
        {own && ask.en ? <div style={{ ...enFont(k), fontSize: Math.round(small * k.enScale), marginTop: 4 }}>{ask.nextEn}</div> : null}
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: Math.round(small * 0.8), marginTop: 48, opacity: 0.9 }}>{[beat.ja, handle].filter(Boolean).join("  ")}</div>
      </div>
    </>
  );
};

/* The answer to the question an earlier reel asked: the question once more, then its one word over the shot that shows it. */
const Answer: React.FC<{ answer: NonNullable<StorySeries["answer"]>; style: TextStyle }> = ({ answer: a, style }) => {
  const { width, height, fps } = useVideoConfig();
  const t = useCurrentFrame() / fps;
  const { k, p } = useDress();
  if (t < a.from || t >= a.to) return null;
  const B = seriesBox(storyLayout(width, height, undefined, style));
  const alpha = Math.min(interpolate(t, [a.from, a.from + 0.3], [0, 1], CLAMP), interpolate(t, [a.to - 0.25, a.to], [1, 0], CLAMP));
  const word = interpolate(t, [a.at, a.at + 0.2], [0, 1], CLAMP), q = a.ja.replace(/\n/g, "");
  return (
    <>
      <AbsoluteFill style={{ opacity: alpha, background: `linear-gradient(${B.low ? 0 : 180}deg, rgba(20,22,18,0.62) 0%, rgba(20,22,18,0.4) 24%, rgba(20,22,18,0) 42%)` }} />
      <div style={{ position: "absolute", left: B.x, top: B.y, width: B.w, height: B.h, display: "flex", flexDirection: "column", justifyContent: B.low ? "flex-end" : "flex-start", color: p.text, textShadow: SHADOW, opacity: alpha }}>
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: B.name, letterSpacing: "0.06em", opacity: 0.92 }}>{a.seriesJa}</div>
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.lineWeight, fontSize: rowFont([q], B.w, B.font * 1.2), lineHeight: 1.35, whiteSpace: "nowrap" }}>{q}</div>
        <div style={{ display: "flex", alignItems: "baseline", gap: 26, opacity: word, transform: `scale(${0.9 + 0.1 * word})`, transformOrigin: "0 60%" }}>
          <span style={{ fontFamily: k.jaFamily, fontWeight: k.hookWeight, fontSize: rowFont([a.answerJa], B.w * 0.7, B.word), lineHeight: 1.25 }}>{a.answerJa}</span>
          {a.answerEn && a.answerEn !== a.answerJa ? <span style={{ ...enFont(k), fontSize: Math.round(B.font * 1.3 * k.enScale) }}>{a.answerEn}</span> : null}
        </div>
      </div>
    </>
  );
};

/* The headline behind the subject: the opening shot's own subject (a transparent cut-out, py/studio/ai.py behind) is
   drawn again over the words, moving exactly as ShotLayer moves that shot (same push), so the words sit behind it. */
const Behind: React.FC<{ shot: StoryShot; frames: number }> = ({ shot, frames }) => {
  const frame = useCurrentFrame();
  const push = shot.push ?? 0.05;
  const scale = interpolate(frame, [0, frames], [1, 1 + push], { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <OffthreadVideo src={staticFile(shot.fg!)} muted transparent style={{ width: "100%", height: "100%", objectFit: "cover", transform: `scale(${scale})` }} />
    </AbsoluteFill>
  );
};

/**
 * One plain line at the top, the way people type over a video on their phone: dark words in a white box with round
 * corners, the reel's own Japanese face, the English small under it. Held from its start to its end (the whole reel
 * but the end card, py/studio/assemble.py held_headline). textMode "topline".
 */
const TopLine: React.FC<{ beat: StoryBeat }> = ({ beat }) => {
  const { width, height, fps } = useVideoConfig();
  const frame = useCurrentFrame();
  const { alpha, live } = headlineAlpha(beat, frame, fps, { tail: React.useContext(LoopTailCtx) });
  const { k } = useDress();
  if (!live) return null;
  const NL = String.fromCharCode(10);
  const L = storyLayout(width, height, beat.ja.split(NL), "centre");
  const safeW = L.safe.right - L.safe.x;
  const text = beat.ja.split(NL).join("");
  const chars = [...text].length;
  const font = Math.round(Math.max(40, Math.min(64, (safeW * 0.86) / Math.max(8, Math.min(chars, 16)) / 1.06)));
  const pop = interpolate(frame - beat.startSec * fps, [0, 6], [0.92, 1], CLAMP);
  return (
    <div style={{ position: "absolute", left: L.safe.x, top: L.safe.y + Math.round((L.safe.bottom - L.safe.y) * 0.04), width: safeW,
      display: "flex", justifyContent: "center", opacity: alpha }}>
      <div style={{ maxWidth: Math.round(safeW * 0.9), background: "rgba(255,255,255,0.96)", color: "#111", borderRadius: Math.round(font * 0.42),
        padding: `${Math.round(font * 0.32)}px ${Math.round(font * 0.5)}px`, boxShadow: "0 4px 18px rgba(0,0,0,0.25)", transform: `scale(${pop})`,
        textAlign: "center", boxSizing: "border-box" }}>
        <div style={{ fontFamily: k.jaFamily, fontWeight: k.hookWeight, fontSize: font, lineHeight: 1.28, letterSpacing: "0.02em",
          whiteSpace: chars > 16 ? "pre-line" : "nowrap" }}>{chars > 16 ? beat.ja : text}</div>
        {beat.en ? <div style={{ ...enFont(k), fontSize: Math.round(font * 0.5), lineHeight: 1.25, opacity: 0.75,
          marginTop: Math.round(font * 0.12) }}>{beat.en}</div> : null}
      </div>
    </div>
  );
};

export const Story: React.FC<StoryProps> = ({ shots9x16, shots16x9, layers9x16 = [], layers16x9 = [], beats, handle, bed, style = "column", look = null, recipe = null, kicker = null, loop = false, typeKit = null, palette = null, motion = null, ending = null, natural = false, textMode = null, series = null }) => {
  const { fps, width, height } = useVideoConfig();
  const dress = React.useMemo(() => ({ k: kitOf(typeKit), p: paletteOf(palette), m: motionOf(motion), natural }), [typeKit, palette, motion, natural]);
  useKitFonts(dress.k);
  const shots = width > height ? shots16x9 : shots9x16;
  const other = width > height ? shots9x16 : shots16x9;
  const fade = (look ? OVERLAP[look] : undefined) ?? FADE; // punch, jump and pulse cut hard; the others overlap by their own length
  let from = 0;
  const layers =
    look === "split" ? (
      <SplitShots shots={shots} other={other} fade={fade} beats={beats} style={style} recipe={recipe} stacked={recipe === "packing" || textMode === "stack"} />
    ) : (
      shots.map((shot, i) => {
        const frames = Math.round(shot.durationSec * fps);
        const start = i === 0 ? 0 : from - fade;
        const node = (
          <Sequence key={i} from={start} durationInFrames={frames + (i === 0 ? 0 : fade)}>
            <ShotLayer shot={shot} frames={frames + fade} first={i === 0} look={look} index={i} len={frames + (i === 0 ? 0 : fade)} last={i === shots.length - 1} start={start} />
          </Sequence>
        );
        from = start + frames + (i === 0 ? 0 : fade);
        return node;
      })
    );
  const total = shots.reduce((a, s) => a + Math.round(s.durationSec * fps), 0);
  const counted = beats.filter((b) => b.kind === "line" && b.n).length;
  const looped = loop && look !== "split" && shots.length > 1;
  const tail = React.useMemo(() => (looped ? { from: Math.max(0, total - LOOP_FRAMES), to: total } : null), [looped, total]);
  return (
    <DressCtx.Provider value={dress}>
    <LoopTailCtx.Provider value={tail}>
    <AbsoluteFill style={{ background: "#14160f" }}>
      {bed ? <Audio src={staticFile(bed.src)} volume={bed.volume} /> : null}
      {look === "film" ? <Weave>{layers}</Weave> : layers}
      {(width > height ? layers16x9 : layers9x16).length ? <LayerTrack layers={width > height ? layers16x9 : layers9x16} /> : null}
      {looped ? <LoopTail first={shots[0]} total={total} /> : null}
      {look === "film" ? <FilmOverlay cuts={cutFrames(shots, fps)} /> : null}
      {look === "ember" ? <EmberOverlay /> : null}
      {look === "punch" ? <PunchFlash beats={beats} /> : null}
      {natural ? null : <AbsoluteFill
        style={{
          background:
            "linear-gradient(180deg, rgba(0,0,0,0.22) 0%, rgba(0,0,0,0) 24%, rgba(0,0,0,0) 44%, rgba(0,0,0,0.5) 72%, rgba(0,0,0,0.55) 100%)",
        }}
      />}
      {recipe === "timeline" ? <Rail shots={shots} beats={beats} style={style} /> : null}
      {recipe === "route" ? <RouteLine shots={shots} beats={beats} style={style} /> : null}
      {recipe === "report" ? <DateStamp shots={shots} beats={beats} style={style} /> : null}
      {recipe === "quiz" ? <QuizMarks shots={shots} beats={beats} look={look} fade={fade} /> : null}
      {recipe === "packing" ? <Checklist beats={beats} style={style} /> : null}
      {textMode === "stack" && recipe !== "packing" ? <Checklist beats={beats} style={style} ticks={false} /> : null}
      {beats.map((beat, i) => {
        if (beat.kind === "hook") {
          if (textMode === "topline" && recipe !== "pov") return <TopLine key={i} beat={beat} />;
          if (recipe === "pov") return <TypedHook key={i} beat={beat} kicker={kicker} style={style} />;
          if ((recipe === "altitude" || recipe === "route") && parseMeter(beat.ja)) return <Meter key={i} beat={beat} />;
          // A field report's stamp is its kicker (src/looks.tsx DateStamp): the theme's own kicker would sit in its place.
          const stamped = recipe === "report" && shots.some((s) => s.label);
          return (
            <React.Fragment key={i}>
              {kicker && !stamped ? <KickerLine kicker={kicker} beat={beat} style={style} /> : null}
              <Hook beat={beat} style={style} strike={recipe === "myth"} />
            </React.Fragment>
          );
        }
        if (beat.kind === "line") {
          if (recipe === "packing" || textMode === "stack") return null;  // the lines are the checklist or the stack (src/looks.tsx Checklist)
          return (
            <React.Fragment key={i}>
              {recipe === "countdown" && beat.n ? <Numeral beat={beat} style={style} of={counted} /> : null}
              <Line beat={beat} style={style} />
            </React.Fragment>
          );
        }
        if (series?.ask) return <Ask key={i} beat={beat} handle={handle} ask={series.ask} />;
        return <End key={i} beat={beat} handle={handle} ending={endingOf(ending)} />;
      })}
      {series?.answer ? <Answer answer={series.answer} style={style} /> : null}
      {shots[0]?.fg && width <= height && (look === null || look === "ember") ? (
        <Sequence from={0} durationInFrames={Math.round(shots[0].durationSec * fps)}>
          <Behind shot={shots[0]} frames={Math.round(shots[0].durationSec * fps) + fade} />
        </Sequence>
      ) : null}
      {look === "letters" && beats.find((b) => b.kind === "hook") ? <LettersOpen text={beats.find((b) => b.kind === "hook")!.ja} /> : null}
    </AbsoluteFill>
    </LoopTailCtx.Provider>
    </DressCtx.Provider>
  );
};

export function storyFrames(props: StoryProps, fps: number, landscape: boolean): number {
  const shots = landscape ? props.shots16x9 : props.shots9x16;
  const total = shots.reduce((sum, s) => sum + Math.round(s.durationSec * fps), 0);
  return Math.max(fps, total);
}
