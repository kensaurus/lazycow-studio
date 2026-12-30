/**
 * FILE: src/lesson.tsx
 * PURPOSE: The scenes that teach and play: a word, one sound in several tones, say it after me, a quiz, a talk, building a
 *          word from its parts, a countdown.
 * OVERVIEW: Lesson({s, accent}) draws one scene. s.beats holds the second each part starts (py/studio/lesson.py beats, in the
 *           order of its pieces()), so what appears is what is being said. Without beats they are spread evenly.
 *           A taught word is large, in its own letters, with how it sounds and what it means beside it. Tones are drawn as
 *           the line the voice makes, from low to high.
 * DEPENDENCIES: remotion, src/letters.ts (fonts for other scripts), shared/tongues.json (tones, writing direction). The page
 *               (Paper, Head, Kicker) comes from src/Explainer.tsx.
 * NOTES: The words stay between 480 and 1500 px: the apps put their own buttons below and at the right.
 */
import React from "react";
import { Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import TONGUES from "../shared/tongues.json";
import { faceOf, isTall, SOUND } from "./letters";
import { fitSize, Head, headWeight, Kicker, Paper, Source, textEm, useSkin, type Skin } from "./Explainer";

type Says = { ja?: string; en?: string };
export type TaughtWord = Says & { t?: string; read?: string; tones?: string[] };
type Common = { sec: number; ja: string; en?: string; kicker?: string; source?: string; src?: string; screenshot?: boolean; beats?: number[] };
export type LessonScene =
  | (Common & { kind: "word"; word: TaughtWord })
  | (Common & { kind: "tones"; words: TaughtWord[] })
  | (Common & { kind: "turn"; word: TaughtWord })
  | (Common & { kind: "quiz"; word?: TaughtWord; options: TaughtWord[]; answer: number })
  | (Common & { kind: "talk"; lines: (TaughtWord & { who: "a" | "b" })[] })
  | (Common & { kind: "build"; parts: TaughtWord[]; whole: TaughtWord })
  | (Common & { kind: "rank"; items: Says[] });
export const LESSONS = ["word", "tones", "turn", "quiz", "talk", "build", "rank"] as const;
export const isLesson = (s: { kind: string }): s is LessonScene => (LESSONS as readonly string[]).includes(s.kind);
export const LearnCtx = React.createContext<string | undefined>(undefined);

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
type Tongue = { tones?: Record<string, number[]>; rtl?: boolean };
const tongueOf = (lang?: string) => ((TONGUES.tongues as unknown as Record<string, Tongue>)[lang || ""] || {}) as Tongue;
/* One colour a tone, the same in every scene of a film: the eye learns them with the ear. */
const TONE_INK = ["#2f80ed", "#8a5cf6", "#e5484d", "#f0a020", "#18a058", "#d6409f"];
/* Answers and places: strong enough for white letters. */
const TILE = ["#1f66c9", "#7443d8", "#c4342f", "#a8480a"];
const toneInk = (lang: string | undefined, tone: string) => TONE_INK[Math.max(0, Object.keys(tongueOf(lang).tones || {}).indexOf(tone)) % TONE_INK.length];

const countOf = (s: LessonScene) => ({ word: 3, tones: s.kind === "tones" ? s.words.length : 0, turn: 4, quiz: 4, talk: s.kind === "talk" ? s.lines.length : 0,
  build: s.kind === "build" ? s.parts.length + 1 : 0, rank: s.kind === "rank" ? s.items.length + 1 : 0 })[s.kind];
const useBeats = (s: LessonScene) => {
  const { fps } = useVideoConfig();
  const n = countOf(s), own = s.beats && s.beats.length === n ? s.beats : Array.from({ length: n }, (_, i) => 0.3 + (i * (s.sec - 0.9)) / Math.max(1, n));
  return own.map((x) => Math.round(x * fps));
};
/* 0 before `at`, then up to 1 with a small overshoot. */
const usePop = () => {
  const frame = useCurrentFrame(), { fps } = useVideoConfig();
  return (at: number, stiff = 170) => (frame < at ? 0 : spring({ frame: frame - at, fps, config: { damping: 14, stiffness: stiff, mass: 0.7 } }));
};
/* The size and the shape of a moment of speech: up at once, down slowly. */
const heard = (frame: number, at: number, len = 16) => (frame < at ? 0 : Math.max(0, 1 - (frame - at) / len));

const Taught: React.FC<{ text: string; size: number; color?: string; style?: React.CSSProperties }> = ({ text, size, color, style }) => {
  const k = useSkin(), lang = React.useContext(LearnCtx);
  return (
    <div dir={tongueOf(lang).rtl ? "rtl" : undefined} lang={lang}
      style={{ fontFamily: faceOf(lang, k.head), fontWeight: 700, fontSize: size, lineHeight: isTall(text) ? 1.62 : 1.2, color: color ?? k.ink, whiteSpace: "nowrap", ...style }}>{text}</div>
  );
};
/* Bold Thai letters are wider than Latin ones: measured on the word for "thank you", 0.7 em each. */
const wide = (text: string) => textEm(text) * (/[\u0e00-\u0e7f]/.test(text) ? 1.3 : 1.06);
const big = (text: string, width: number, max: number, min = 40) => Math.max(min, Math.min(max, Math.floor(width / Math.max(1, wide(text)))));
/* Letters on a coloured sheet: white or black, whichever is easier to read there. */
const light = (hex: string) => { const [r, g, b] = [1, 3, 5].map((i) => { const v = parseInt(hex.slice(i, i + 2), 16) / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/* The same colour as letters on dark paper: half way to white, or blue on blue disappears. */
const onDark = (hex: string, dark?: boolean) => (!dark || !/^#[0-9a-f]{6}$/i.test(hex) ? hex : `#${[1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.5 + 127).toString(16).padStart(2, "0")).join("")}`);
export const inkOn = (color: string) => (!/^#[0-9a-f]{6}$/i.test(color) || 1.05 / (light(color) + 0.05) >= 3.6 ? "#ffffff" : "#14181c");

/* How the voice moves through the tones of a word: five levels, low to high, one curve a syllable. */
const Curves: React.FC<{ tones: string[]; w: number; h: number; at: number; dur?: number; thick?: number; still?: boolean }> = ({ tones, w, h, at, dur = 16, thick = 13, still }) => {
  const k = useSkin(), lang = React.useContext(LearnCtx), frame = useCurrentFrame();
  const shapes = tongueOf(lang).tones || {}, each = w / Math.max(1, tones.length), pad = Math.min(26, each * 0.14);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${w} ${h}`} style={{ display: "block", overflow: "visible" }}>
      {[0, 0.5, 1].map((y) => <line key={y} x1={0} x2={w} y1={10 + y * (h - 20)} y2={10 + y * (h - 20)} stroke={k.ink} strokeOpacity={y === 0.5 ? 0.22 : 0.1} strokeWidth={3} strokeDasharray={y === 0.5 ? "3 12" : undefined} strokeLinecap="round" />)}
      {tones.map((name, i) => {
        const level = shapes[name] || [3, 3], x = (j: number) => i * each + pad + (j / (level.length - 1)) * (each - 2 * pad), y = (v: number) => 10 + ((5 - v) / 4) * (h - 20);
        const pts = level.map((v, j) => [x(j), y(v)]);
        const d = pts.map(([px, py], j) => (j ? `C ${(pts[j - 1][0] + px) / 2} ${pts[j - 1][1]}, ${(pts[j - 1][0] + px) / 2} ${py}, ${px} ${py}` : `M ${px} ${py}`)).join(" ");
        const from = at + (i * dur) / tones.length, t = still ? 1 : interpolate(frame, [from, from + dur / tones.length + 5], [0, 1], { ...CLAMP, easing: Easing.inOut(Easing.quad) });
        const ink = toneInk(lang, name), end = pts[pts.length - 1];
        return (
          <g key={i}>
            <path d={d} fill="none" stroke={ink} strokeOpacity={0.2} strokeWidth={thick} strokeLinecap="round" />
            {t > 0 ? <path d={d} pathLength={1} fill="none" stroke={ink} strokeWidth={thick} strokeLinecap="round" strokeDasharray="1 1.2" strokeDashoffset={1 - t} /> : null}
            {t >= 1 ? <circle cx={end[0]} cy={end[1]} r={thick * 0.95} fill={ink} /> : null}
          </g>
        );
      })}
    </svg>
  );
};

const Card: React.FC<{ k: Skin; children: React.ReactNode; style?: React.CSSProperties; edge?: string }> = ({ k, children, style, edge }) => (
  <div style={{ background: k.panel, color: k.ink, borderRadius: 22, border: `5px solid ${edge ?? k.ink}`, boxShadow: `0 10px 0 ${edge ?? k.ink}`, boxSizing: "border-box", ...style }}>{children}</div>
);
const Means: React.FC<{ w: Says; size?: number; color?: string; room?: number }> = ({ w, size = 58, color, room = 820 }) => {
  const k = useSkin();
  return (
    <>
      <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(w.ja || w.en || "", room, size, 34), lineHeight: isTall(w.ja) ? 1.55 : 1.25, color: color ?? k.ink }}>{String(w.ja || w.en || "").replace(/\*/g, "")}</div>
      {w.ja && w.en ? <div style={{ fontFamily: k.latin, fontSize: fitSize(w.en, room, Math.round(size * 0.52), 26), lineHeight: 1.25, color: color ?? k.soft, opacity: 0.86 }}>{w.en}</div> : null}
    </>
  );
};
/* Rings that leave a word while it is said. */
const Rings: React.FC<{ cy: number; ats: number[]; ink: string }> = ({ cy, ats, ink }) => {
  const frame = useCurrentFrame();
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
      {ats.flatMap((at) => [0, 7, 14].map((late) => {
        const t = (frame - at - late) / 30;
        return t <= 0 || t >= 1 ? null : <circle key={`${at}-${late}`} cx={540} cy={cy} r={230 + t * 330} fill="none" stroke={ink} strokeWidth={14 * (1 - t)} opacity={0.5 * (1 - t)} />;
      }))}
    </svg>
  );
};
const Mic: React.FC<{ size: number; ink: string }> = ({ size, ink }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={ink} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round"><rect x="8.5" y="2.5" width="7" height="12" rx="3.5" fill={ink} /><path d="M5 11.5a7 7 0 0 0 14 0M12 18.5v3M8.5 21.5h7" /></svg>
);

/* ---------- a word: hear it, what it means, hear it again ---------- */
const WordScene: React.FC<{ s: Extract<LessonScene, { kind: "word" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), [first, means, again] = useBeats(s), w = s.word, t = w.t || "";
  const size = big(t, 840, isTall(t) ? 320 : 360, 90), cy = 815;
  const beat = 1 + 0.05 * heard(frame, first) + 0.05 * heard(frame, again), m = pop(means);
  return (
    <>
      <Rings cy={cy} ats={[first, again]} ink={accent} />
      <div style={{ position: "absolute", top: 480, left: 60, width: 960, height: 670, borderRadius: 34, background: accent, color: inkOn(accent), display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 6,
        transform: `rotate(${-1.4 + 1.4 * pop(first)}deg) scale(${(0.9 + 0.1 * pop(2)) * beat})` }}>
        <Taught text={t} size={size} color={inkOn(accent)} />
        {w.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(w.read, 860, 84, 40), lineHeight: 1.2 }}>{w.read}</div> : null}
      </div>
      <div style={{ position: "absolute", top: 1185, left: 60, width: 960, display: "flex", justifyContent: "center", opacity: Math.min(1, m * 2), transform: `translateY(${(1 - m) * 90}px) rotate(${(1 - m) * 4}deg)` }}>
        <Card k={k} style={{ padding: "30px 60px", display: "flex", alignItems: "center", gap: 48, maxWidth: 940 }}>
          <div style={{ textAlign: "center" }}><Means w={w} size={w.tones?.length ? 92 : 104} room={w.tones?.length ? 480 : 800} /></div>
          {w.tones?.length ? <Curves tones={w.tones} w={Math.min(340, 190 + 70 * (w.tones.length - 1))} h={150} at={frame >= again ? again : first} dur={14 * w.tones.length} thick={w.tones.length > 3 ? 10 : 14} /> : null}
        </Card>
      </div>
    </>
  );
};

/* ---------- one sound, several tones ---------- */
const TonesScene: React.FC<{ s: Extract<LessonScene, { kind: "tones" }>; accent: string }> = ({ s }) => {
  const k = useSkin(), lang = React.useContext(LearnCtx), frame = useCurrentFrame(), pop = usePop(), at = useBeats(s), n = s.words.length;
  const gap = 26, h = Math.min(316, (1010 - gap * (n - 1)) / n), top = 500 + (1010 - (h * n + gap * (n - 1))) / 2;
  const now = at.filter((x) => x <= frame).length - 1, curves = s.words.some((w) => w.tones?.length);
  return (
    <>
      {s.words.map((w, i) => {
        const p = pop(2 + i * 3), on = i === now, ink = curves ? toneInk(lang, (w.tones || [])[0] || "") : onDark(TILE[i % 4], k.dark), said = frame >= at[i];
        return (
          <Card key={i} k={k} edge={on ? ink : said ? k.ink : k.track} style={{ position: "absolute", top: top + i * (h + gap), left: 60, width: 960, height: h, display: "flex", alignItems: "center", gap: 26, padding: "0 30px",
            transform: `translateX(${(1 - p) * -120}px) scale(${on ? 1 + 0.035 * Math.min(1, heard(frame, at[i], 26) * 2) : 1})`, opacity: p * (now >= 0 && !said ? 0.62 : 1) }}>
            <div style={{ width: curves ? 330 : 480, flex: "none", display: "flex", flexDirection: "column", alignItems: "center" }}>
              <Taught text={w.t || ""} size={big(w.t || "", curves ? 320 : 470, Math.min(150, h * 0.46))} color={said ? ink : undefined} style={{ lineHeight: isTall(w.t) ? 1.4 : 1.15 }} />
              {w.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: Math.min(52, h * 0.19), lineHeight: 1, color: k.ink }}>{w.read}</div> : null}
            </div>
            {curves ? <div style={{ width: 270, flex: "none" }}><Curves tones={w.tones || []} w={270} h={Math.min(150, h * 0.58)} at={at[i]} dur={15} /></div> : null}
            <div style={{ flex: 1, minWidth: 0, opacity: said ? 1 : 0.25 }}>
              <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(w.ja || w.en || "", curves ? 225 : 370, 74, 28), lineHeight: 1.25 }}>{w.ja || w.en}</div>
              {w.ja && w.en ? <div style={{ fontFamily: k.latin, fontSize: fitSize(w.en, 210, 34, 20), color: k.soft }}>{w.en}</div> : null}
            </div>
          </Card>
        );
      })}
    </>
  );
};

/* ---------- your turn: a ring that empties while the viewer speaks ---------- */
const TurnScene: React.FC<{ s: Extract<LessonScene, { kind: "turn" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), [, hear, mine, check] = useBeats(s), w = s.word, t = w.t || "";
  const speaking = frame >= mine && frame < check, left = interpolate(frame, [mine, Math.max(mine + 1, check)], [1, 0], CLAMP), R = 400, cy = 930;
  const size = big(t, 640, 240, 70), bob = speaking ? Math.sin((frame - mine) / 3) * 8 : 0;
  return (
    <>
      <Rings cy={cy} ats={[hear, check]} ink={accent} />
      <svg width="1080" height="1920" style={{ position: "absolute", inset: 0 }}>
        <circle cx={540} cy={cy} r={R} fill={speaking ? accent : k.panel} stroke={k.track} strokeWidth={30} />
        {frame >= mine ? <circle cx={540} cy={cy} r={R} fill="none" stroke={speaking ? k.ink : accent} strokeWidth={30} strokeLinecap="round" pathLength={1} strokeDasharray="1 1.1" strokeDashoffset={speaking ? 1 - left : 0} transform={`rotate(-90 540 ${cy})`} /> : null}
      </svg>
      <div style={{ position: "absolute", top: cy - R, left: 540 - R, width: 2 * R, height: 2 * R, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `scale(${0.9 + 0.1 * pop(3) + 0.05 * heard(frame, hear) + 0.05 * heard(frame, check)})` }}>
        <Taught text={t} size={size} color={speaking ? inkOn(accent) : undefined} />
        {w.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(w.read, 600, 58, 32), color: speaking ? inkOn(accent) : k.ink }}>{w.read}</div> : null}
        <div style={{ fontFamily: k.head, fontSize: fitSize(w.ja || w.en || "", 560, 42, 26), marginTop: 12, color: speaking ? inkOn(accent) : k.soft }}>{w.ja || w.en}</div>
      </div>
      <div style={{ position: "absolute", top: cy + R - 60, left: 440, width: 200, height: 200, borderRadius: 100, background: k.ink, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${pop(mine, 220) * (frame >= check ? Math.max(0, 1 - (frame - check) / 6) : 1)}) translateY(${bob}px)` }}><Mic size={110} ink={k.dark ? "#14181c" : "#ffffff"} /></div>
    </>
  );
};

/* ---------- a quiz: time to think, then the right one lights up ---------- */
const QuizScene: React.FC<{ s: Extract<LessonScene, { kind: "quiz" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), [, say, think, answer] = useBeats(s), n = s.options.length, right = s.answer - 1;
  const word = s.word?.t || "", size = word ? big(word, 860, 230, 80) : 0, from = word ? 920 : 600, gap = 32, h = Math.min(word ? 190 : 250, (1500 - from - gap * (n - 1)) / n);
  const done = frame >= answer, left = interpolate(frame, [think, Math.max(think + 1, answer)], [1, 0], CLAMP), top = from + (word ? 0 : Math.max(0, (1500 - from - n * h - (n - 1) * gap) / 2));
  return (
    <>
      {word ? <div style={{ position: "absolute", top: 480, left: 40, right: 40, height: 380, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", transform: `scale(${1 + 0.06 * heard(frame, say)})` }}>
        <Taught text={word} size={size} style={{ lineHeight: isTall(word) ? 1.5 : 1.15 }} />
        {s.word?.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: 54, lineHeight: 1.1, color: accent }}>{s.word.read}</div> : null}
      </div> : null}
      <div style={{ position: "absolute", top: top - 40, left: 60, width: 960, height: 14, borderRadius: 7, background: k.track, opacity: done ? 0 : 1 }}><div style={{ width: `${left * 100}%`, height: "100%", borderRadius: 7, background: accent }} /></div>
      {s.options.map((o, i) => {
        const p = pop(4 + i * 4), ok = done && i === right, off = done && i !== right, taught = Boolean(o.t);
        return (
          <div key={i} style={{ position: "absolute", top: top + i * (h + gap), left: 60, width: 960, height: h, boxSizing: "border-box", display: "flex", alignItems: "center", gap: 34, padding: "0 34px", borderRadius: 22,
            background: ok ? "#127a45" : TILE[i % 4], color: "#ffffff", boxShadow: off ? "none" : "0 12px 0 rgba(0,0,0,0.28)", opacity: p * (off ? 0.3 : 1), transform: `translateY(${(1 - p) * 60}px) scale(${ok ? 1 + 0.05 * pop(answer, 240) : off ? 0.97 : 1})` }}>
            <div style={{ width: h * 0.52, height: h * 0.52, flex: "none", borderRadius: "50%", background: "#ffffff", color: TILE[i % 4], display: "flex", alignItems: "center", justifyContent: "center", fontFamily: k.num, fontSize: h * 0.3 }}>
              {ok ? <svg width={h * 0.34} height={h * 0.34} viewBox="0 0 24 24"><path d="M4 13l5 5L20 6" fill="none" stroke="#127a45" strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray="1" strokeDashoffset={1 - Math.min(1, pop(answer))} /></svg> : i + 1}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              {taught ? <>
                <Taught text={o.t || ""} size={big(o.t || "", 720, h * 0.46, 34)} color="#ffffff" style={{ lineHeight: isTall(o.t) ? 1.4 : 1.15 }} />
                {o.ja || o.en ? <div style={{ fontFamily: k.head, fontSize: fitSize(o.ja || o.en || "", 720, 40, 24), lineHeight: 1.2, height: done ? 48 : 0, opacity: done ? 1 : 0, color: "#ffffff" }}>{o.ja || o.en}</div> : null}
              </>
                : <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(o.ja || o.en || "", 720, 82, 32), lineHeight: 1.2, color: "#ffffff" }}>{o.ja || o.en}</div>}
            </div>
            {!taught && o.ja && o.en ? <div style={{ flex: "none", fontFamily: k.latin, fontSize: 38, color: "#ffffff" }}>{o.en}</div> : null}
          </div>
        );
      })}
    </>
  );
};

/* ---------- two people talking: three dots, then the line ---------- */
const TalkScene: React.FC<{ s: Extract<LessonScene, { kind: "talk" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), at = useBeats(s), n = s.lines.length;
  const gap = 26, h = Math.min(330, (1090 - gap * (n - 1)) / n), top = 430 + (1090 - (h * n + gap * (n - 1))) / 2;
  return (
    <>
      {s.lines.map((w, i) => {
        const mine = w.who === "b", soon = i ? at[i] - 13 : 0, p = pop(soon, 230), said = frame >= at[i], q = pop(at[i], 230), bg = mine ? accent : k.panel, ink = mine ? inkOn(accent) : k.ink, text = w.t || "";
        if (frame < soon) return null;
        return (
          <div key={i} style={{ position: "absolute", top: top + i * (h + gap), left: 50, right: 50, height: h, display: "flex", justifyContent: mine ? "flex-end" : "flex-start", alignItems: "center", transform: `translateY(${(1 - p) * 40}px)`, opacity: Math.min(1, p * 2) }}>
            <div style={{ maxWidth: 860, minWidth: 170, background: bg, color: ink, borderRadius: 44, [mine ? "borderBottomRightRadius" : "borderBottomLeftRadius"]: 8, border: `5px solid ${k.ink}`, padding: "18px 40px", boxSizing: "border-box",
              transform: `scale(${said ? 0.94 + 0.06 * q : 0.9})`, transformOrigin: mine ? "right bottom" : "left bottom" }}>
              {!said ? <div style={{ display: "flex", gap: 16, padding: "26px 4px" }}>{[0, 1, 2].map((d) => <span key={d} style={{ width: 22, height: 22, borderRadius: 11, background: ink, opacity: 0.35 + 0.65 * Math.max(0, Math.sin((frame - soon) / 2.4 - d)) }} />)}</div>
                : text ? <>
                  <Taught text={text} size={big(text, 760, Math.min(124, h * 0.38), 36)} color={ink} style={{ lineHeight: isTall(text) ? 1.5 : 1.2 }} />
                  {w.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(w.read, 760, Math.min(48, h * 0.16), 24), lineHeight: 1.15, opacity: 0.9 }}>{w.read}</div> : null}
                  {w.ja || w.en ? <div style={{ fontFamily: k.head, fontSize: fitSize(w.ja || w.en || "", 760, Math.min(52, h * 0.17), 26), lineHeight: 1.3, opacity: 0.92 }}>{w.ja || w.en}</div> : null}
                </> : <Means w={w} size={86} room={720} color={ink} />}
            </div>
          </div>
        );
      })}
    </>
  );
};

/* ---------- parts that click together ---------- */
const BuildScene: React.FC<{ s: Extract<LessonScene, { kind: "build" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), at = useBeats(s), n = s.parts.length, last = at[n], whole = s.whole.t || s.whole.ja || "";
  const gap = 34, w = (940 - gap * (n - 1)) / n, join = pop(last, 130), W = pop(last + 5, 170), size = big(whole, 860, isTall(whole) ? 170 : 200, 70);
  const part = Math.min(...s.parts.map((x) => big(x.t || x.ja || x.en || "", w - 50, 140, 34)));  // one size for all: they weigh the same
  const face = (x: TaughtWord, px: number, color?: string) => (x.t ? <Taught text={x.t} size={px} color={color} style={{ lineHeight: isTall(x.t) ? 1.5 : 1.15 }} />
    : <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: px * 0.9, lineHeight: 1.2, whiteSpace: "nowrap", color: color ?? k.ink }}>{x.ja || x.en}</div>);
  return (
    <>
      {s.parts.map((x, i) => {
        const p = pop(at[i]), centre = 70 + i * (w + gap) + w / 2, to = (540 - centre) * (gap / (w + gap)) * join;
        return (
          <React.Fragment key={i}>
            <Card k={k} edge={onDark(TONE_INK[i % 4], k.dark)} style={{ position: "absolute", top: 520, left: 70 + i * (w + gap), width: w, height: 400, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: Math.min(1, p * 2),
              transform: `translate(${to}px, ${(1 - p) * -160}px) rotate(${(1 - p) * (i % 2 ? 9 : -9)}deg)` }}>
              {face(x, part, onDark(TONE_INK[i % 4], k.dark))}
              {x.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(x.read, w - 40, 48, 20), color: k.ink }}>{x.read}</div> : null}
              {x.t && (x.ja || x.en) ? <div style={{ fontFamily: k.head, fontSize: fitSize(x.ja || x.en || "", w - 40, 54, 22), color: k.ink }}>{x.ja || x.en}</div> : null}
            </Card>
            {i ? <div style={{ position: "absolute", top: 670, left: 70 + i * (w + gap) - gap / 2 - 40, width: 80, height: 80, textAlign: "center", fontFamily: k.num, fontSize: 76, lineHeight: "80px", color: k.ink, opacity: Math.min(1, p) * (1 - Math.min(1, join * 1.6)), zIndex: 2 }}>+</div> : null}
          </React.Fragment>
        );
      })}
      <div style={{ position: "absolute", top: 980, left: 60, right: 60, height: 520, borderRadius: 26, background: accent, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", opacity: Math.min(1, W * 2), transform: `scale(${0.7 + 0.3 * W + 0.03 * heard(frame, last)})` }}>
        {face(s.whole, s.whole.t ? size : Math.min(size, 170), inkOn(accent))}
        {s.whole.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(s.whole.read, 860, 64, 30), color: inkOn(accent) }}>{s.whole.read}</div> : null}
        {s.whole.t ? <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(s.whole.ja || s.whole.en || "", 860, 84, 30), color: inkOn(accent), marginTop: 8 }}>{s.whole.ja || s.whole.en}</div> : null}
      </div>
    </>
  );
};

/* ---------- a countdown: the last place first ---------- */
const RankScene: React.FC<{ s: Extract<LessonScene, { kind: "rank" }>; accent: string }> = ({ s, accent }) => {
  const k = useSkin(), frame = useCurrentFrame(), pop = usePop(), at = useBeats(s), n = s.items.length;
  const gap = 24, first = 340, rest = Math.min(210, (1000 - first - gap * (n - 1)) / Math.max(1, n - 1)), top = 510;
  return (
    <>
      {s.items.map((w, i) => {
        const place = i + 1, on = at[n - i], p = pop(on, place === 1 ? 120 : 190), y = i ? top + first + gap + (i - 1) * (rest + gap) : top, h = i ? rest : first, win = !i;
        return (
          <div key={i} style={{ position: "absolute", top: y, left: 60, width: 960, height: h, boxSizing: "border-box", borderRadius: 22, overflow: "hidden", display: "flex", alignItems: "center", border: `5px ${frame < on ? "dashed" : "solid"} ${frame < on ? k.soft : win ? accent : k.ink}`, background: frame < on ? "transparent" : win ? accent : k.panel, transform: `scale(${1 + 0.05 * heard(frame, on, 12)})` }}>
            <div style={{ width: win ? 250 : 170, flex: "none", textAlign: "center", fontFamily: k.num, fontSize: win ? 210 : Math.min(110, h * 0.68), lineHeight: 1, color: frame < on ? k.soft : win ? inkOn(accent) : accent, opacity: frame < on ? 0.5 : 1 }}>{place}</div>
            <div style={{ flex: 1, minWidth: 0, opacity: Math.min(1, p * 1.5), transform: `translateX(${(1 - p) * 160}px)`, color: win ? inkOn(accent) : k.ink }}>
              <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(w.ja || w.en || "", win ? 650 : 730, win ? 116 : 78, 32), lineHeight: 1.25 }}>{w.ja || w.en}</div>
              {w.ja && w.en ? <div style={{ fontFamily: k.latin, fontSize: win ? 44 : 32, opacity: 0.85 }}>{w.en}</div> : null}
            </div>
          </div>
        );
      })}
    </>
  );
};

/* ---------- the end: what was learned, once more, and the one thing to do ---------- */
/** The words a film leaves behind: the taught ones, the whole, number one, the right answer. */
const keptOf = (scenes: { kind: string }[]): TaughtWord[] => {
  const out: TaughtWord[] = [], add = (w?: TaughtWord) => { if (w && (w.t || w.ja) && !out.some((x) => (x.t || x.ja) === (w.t || w.ja))) out.push(w); };
  for (const s of scenes) {
    if (s.kind === "compare") for (const side of ["left", "right"]) add({ ja: (s as unknown as Record<string, { value?: string }>)[side]?.value });
    if (!isLesson(s)) continue;
    if (s.kind === "word" || s.kind === "turn") add(s.word); else if (s.kind === "tones") s.words.forEach(add); else if (s.kind === "build") add(s.whole);
    else if (s.kind === "rank") add(s.items[0]); else if (s.kind === "quiz" && (!s.word || !s.word.t)) add(s.options[s.answer - 1]);
  }
  return out.slice(0, 5);
};
/** Is the end card drawn from the lesson? With a picture of its own, or nothing to keep, it is the plain one. */
export const keeps = (scenes: { kind: string; src?: string }[]) => scenes.some(isLesson) && !scenes[scenes.length - 1]?.src;
export const LessonEnd: React.FC<{ s: { ja: string; en?: string; lines?: string[] }; scenes: { kind: string }[]; accent: string }> = ({ s, scenes, accent }) => {
  const k = useSkin(), pop = usePop(), frame = useCurrentFrame(), all = keptOf(scenes), n = all.length, gap = 22, room = 860, h = n > 1 ? Math.min(250, (room - gap * (n - 1)) / n) : 560;
  const top = 250 + (room - (h * n + gap * (n - 1))) / 2, ask = pop(8 + n * 4, 150), chat = !n ? scenes.filter(isLesson).flatMap((x) => (x.kind === "talk" ? x.lines : [])).slice(-1)[0] : undefined;
  const rows = n ? all : chat ? [chat] : [];
  return (
    <Paper>
      {rows.map((w, i) => {
        const p = pop(1 + i * 4, 200), one = rows.length === 1, bg = one ? accent : TILE[i % 4], ink = inkOn(bg), text = w.t || w.ja || w.en || "", px = one ? big(text, 800, isTall(text) ? 200 : 240, 60) : big(text, 430, h * 0.5, 34);
        return (
          <div key={i} style={{ position: "absolute", top: one ? 400 : top + i * (h + gap), left: 60, width: 960, height: one ? 560 : h, boxSizing: "border-box", borderRadius: 26, background: bg, color: ink, display: "flex", flexDirection: one ? "column" : "row", alignItems: "center", justifyContent: one ? "center" : "flex-start", gap: one ? 6 : 34, padding: "0 44px",
            opacity: Math.min(1, p * 2), transform: `translateX(${(1 - p) * (i % 2 ? 300 : -300)}px) rotate(${(i % 2 ? 1.1 : -1.1) * p}deg)` }}>
            {w.t ? <Taught text={text} size={px} color={ink} style={{ lineHeight: isTall(text) ? 1.5 : 1.15, ...(one ? {} : { width: 450, flex: "none" }) }} /> : <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(text, 850, one ? 130 : 80, 34), lineHeight: 1.25 }}>{text}</div>}
            {w.t ? <div style={{ textAlign: one ? "center" : "left", minWidth: 0 }}>
              {w.read ? <div style={{ fontFamily: SOUND, fontWeight: 700, fontSize: fitSize(w.read, one ? 840 : 390, one ? 62 : Math.min(52, h * 0.22), 24), lineHeight: 1.2 }}>{w.read}</div> : null}
              <div style={{ fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(w.ja || w.en || "", one ? 840 : 390, one ? 78 : Math.min(78, h * 0.3), 26), lineHeight: 1.3 }}>{w.ja || w.en}</div>
            </div> : null}
          </div>
        );
      })}
      <div style={{ position: "absolute", top: 1170, left: 60, right: 60, opacity: Math.min(1, ask * 2), transform: `translateY(${(1 - ask) * 80 + Math.sin(Math.max(0, frame - 40) / 5) * 5}px)` }}>
        <div style={{ background: k.ink, color: k.dark ? "#14181c" : "#ffffff", borderRadius: 26, padding: "40px 50px", textAlign: "center", fontFamily: k.head, fontWeight: headWeight(k), fontSize: fitSize(s.ja, 840, 86), lineHeight: 1.3, whiteSpace: "pre-line" }}>{s.ja.replace(/\*/g, "")}</div>
        {s.en ? <div style={{ fontFamily: k.latin, fontSize: 40, textAlign: "center", marginTop: 18, color: k.ink }}>{s.en}</div> : null}
        {(s.lines || []).map((l, i) => <div key={i} style={{ fontFamily: k.head, fontSize: fitSize(l, 900, 44, 28), lineHeight: 1.5, textAlign: "center", marginTop: i ? 0 : 24, color: k.ink }}>{l}</div>)}
      </div>
    </Paper>
  );
};

export const Lesson: React.FC<{ s: LessonScene; accent: string }> = ({ s, accent }) => (
  <Paper>
    <Kicker text={s.kicker} accent={accent} />
    <Head w={{ ja: s.ja, en: s.en }} size={s.kind === "talk" ? 66 : 78} />
    {s.kind === "word" ? <WordScene s={s} accent={accent} /> : s.kind === "tones" ? <TonesScene s={s} accent={accent} /> : s.kind === "turn" ? <TurnScene s={s} accent={accent} />
      : s.kind === "quiz" ? <QuizScene s={s} accent={accent} /> : s.kind === "talk" ? <TalkScene s={s} accent={accent} /> : s.kind === "build" ? <BuildScene s={s} accent={accent} /> : <RankScene s={s} accent={accent} />}
    <Source text={s.source} />
  </Paper>
);
