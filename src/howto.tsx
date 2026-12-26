/**
 * FILE: src/howto.tsx
 * PURPOSE: The how-to videos of the guide: the filmed studio with a camera that goes to what is pressed, a large pointer, and
 *          the spoken line under it in the cow's speech box.
 * OVERVIEW: One composition, HowTo. A title card, the film (scripts/howto/record.mjs made screen.mp4 and log.json), an end card.
 * DEPENDENCIES: remotion; scripts/howto-videos.mjs bundles this file with the films' own folder as its public folder
 * NOTES: Not part of the studio's own render bundle (src/index.ts).
 */
import React from "react";
import { AbsoluteFill, Audio, Composition, Easing, OffthreadVideo, Sequence, interpolate, registerRoot, spring, staticFile, useCurrentFrame } from "remotion";

type Box = { x: number; y: number; w: number; h: number };
type Log = { seconds: number; steps: { t: number; i: number }[]; moves: { t: number; s: number; x: number; y: number }[]; presses: { t: number; x: number; y: number }[]; looks: { t: number; box: Box | null }[]; cuts: number[]; view: { width: number; height: number } };
type Props = { dir: string; lang: "en" | "ja"; number: string; title: string; next: string; color: string; lines: string[]; voices: string[]; titleVoice: string; later: string; label: string; log: Log };

const FPS = 30, W = 1280, H = 720, BAR = 100, INTRO = 2.6, OUTRO = 2.6;
const COW = ["k...............h....h..", "k...............hhkkhh..", "kk.kkkkkkkkkkkk.kwwwwk..", ".kkwwkkkwwwwkkwkkwwwwkk.", "..kwwkkkwwwwkkwwkwwwwwk.", "..kwwwkwwwwwwwwwkwkwkwk.", "..kwwwwwwkkwwwwwkwwwwwk.", "..kwkkwwwkkkwwwwkpppppk.", "..kwkkkwwwkwwwwwkpdpdpk.", "..kwwkwwwwwwwwwwkpppppk.", "..kwwwwwwwwwwwwwwkkkkk..", "..kwwkkwwpppwwkwwk......", "..kwk.kwkkkkkwk.kwk.....", "..kwk.kwk...kwk.kwk.....", "..kkk.kkk...kkk.kkk....."];
const INK: Record<string, string> = { k: "#111", w: "#fff", h: "#ffeeb0", p: "#ff9eb8", d: "#b3476a" };
const STEP = "polygon(0 8px, 4px 8px, 4px 4px, 8px 4px, 8px 0, calc(100% - 8px) 0, calc(100% - 8px) 4px, calc(100% - 4px) 4px, calc(100% - 4px) 8px, 100% 8px, 100% calc(100% - 8px), calc(100% - 4px) calc(100% - 8px), calc(100% - 4px) calc(100% - 4px), calc(100% - 8px) calc(100% - 4px), calc(100% - 8px) 100%, 8px 100%, 8px calc(100% - 4px), 4px calc(100% - 4px), 4px calc(100% - 8px), 0 calc(100% - 8px))";
const text = (lang: string): React.CSSProperties => ({ fontFamily: lang === "ja" ? "'BIZ UDPGothic', 'Yu Gothic UI', sans-serif" : "'DM Sans', sans-serif", fontWeight: 700 });
const Fonts = () => <style>{`@font-face{font-family:'DM Sans';src:url(${staticFile("DMSans.ttf")});font-weight:100 1000}@font-face{font-family:'Dela Gothic One';src:url(${staticFile("DelaGothicOne-Regular.ttf")})}`}</style>;

const Cow: React.FC<{ size: number; talk?: boolean; walk?: boolean }> = ({ size, talk, walk }) => {
  const f = useCurrentFrame(), chew = talk && Math.floor(f / 5) % 2 === 1, up = walk && Math.floor(f / 5) % 2 === 1;
  return <svg viewBox="0 0 24 15" width={size} height={size * 15 / 24} shapeRendering="crispEdges" style={{ transform: `translateY(${up ? -size / 40 : 0}px)` }}>{COW.flatMap((row, y) => [...row].map((c, x) => (c === "." ? null : <rect key={`${x}-${y}`} x={x} y={y + (chew && x > 16 && y > 6 && y < 11 ? .4 : 0)} width={1.02} height={1.02} fill={INK[c]} />)))}</svg>;
};
/** Where the camera is: the whole page, or as near as the thing allows. */
const camera = (log: Log, t: number) => {
  const { width: vw, height: vh } = log.view, view = (box: Box | null) => {
    if (!box) return { s: 1, x: vw / 2, y: vh / 2 };
    const s = Math.min(2.1, Math.max(1, Math.min(vw * .74 / box.w, vh * .74 / box.h))), hx = vw / 2 / s, hy = vh / 2 / s;
    return { s, x: Math.min(vw - hx, Math.max(hx, box.x + box.w / 2)), y: Math.min(vh - hy, Math.max(hy, box.y + box.h / 2)) };
  };
  let now = view(null);
  for (const l of log.looks) { if (l.t > t) break; const k = interpolate(t, [l.t, l.t + .8], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) }), to = view(l.box); now = { s: now.s + (to.s - now.s) * k, x: now.x + (to.x - now.x) * k, y: now.y + (to.y - now.y) * k }; }
  return now;
};
const pointer = (log: Log, t: number) => {
  let p = { x: log.view.width * .5, y: log.view.height * .62 };
  for (const m of log.moves) { if (m.t > t) break; const k = interpolate(t, [m.t, m.t + m.s], [0, 1], { extrapolateRight: "clamp", easing: Easing.inOut(Easing.quad) }); p = { x: p.x + (m.x - p.x) * k, y: p.y + (m.y - p.y) * k }; }
  return p;
};
/** Japanese has no spaces: a line may end after a particle or a comma, never inside a word. */
const LAST = /^(?:[、。！？」』）…]|を|に|で|が|は|と|も|の|へ|て|から|まで|より)$/u, NOT_FIRST = /^(?:[、。！？」』）…・ー]|を|に|で|が|は|と|も|の|へ|て|た|だけ?|か|ね|よ|した|ます?|です|ない|から|まで|し)$/u;
const whole = (s: string, lang: string): React.ReactNode => {
  if (lang !== "ja") return s;
  const out: string[] = [""];
  let last = "";
  for (const { segment: w } of new Intl.Segmenter("ja", { granularity: "word" }).segment(s)) { if (last && (LAST.test(last) || /^[「『（]$/u.test(w)) && !NOT_FIRST.test(w) && !/^[「『（]$/u.test(last)) out.push(""); out[out.length - 1] += w; last = w; }
  return <span>{out.map((p, i) => <span key={i} style={{ display: "inline-block" }}>{p}</span>)}</span>;
};
const Film: React.FC<Props> = ({ dir, lang, lines, voices, log, later, color }) => {
  const frame = useCurrentFrame(), t = frame / FPS, c = camera(log, t), p = pointer(log, t), step = [...log.steps].reverse().find((s) => s.t <= t) || log.steps[0]!;
  const X = (x: number) => (x - c.x) * c.s + log.view.width / 2, Y = (y: number) => (y - c.y) * c.s + log.view.height / 2;
  const press = log.presses.find((x) => t >= x.t && t < x.t + .55), down = press ? interpolate(t - press.t, [0, .08, .2], [1, .82, 1], { extrapolateRight: "clamp" }) : 1, first = log.moves[0]?.t ?? 1e9;
  const cut = log.cuts.find((x) => t >= x - .1 && t < x + 1.7), line = lines[step.i] || "", say = spring({ frame: frame - Math.round(step.t * FPS), fps: FPS, config: { damping: 18, stiffness: 170 } });
  return <AbsoluteFill style={{ background: "#111" }}>
    <div style={{ position: "absolute", inset: `0 0 ${BAR}px`, overflow: "hidden" }}>
      <div style={{ width: log.view.width, height: log.view.height, transformOrigin: "0 0", transform: `translate(${log.view.width / 2 - c.x * c.s}px, ${log.view.height / 2 - c.y * c.s}px) scale(${c.s})` }}><OffthreadVideo src={staticFile(`${dir}/screen.mp4`)} style={{ width: "100%", height: "100%" }} muted /></div>
      {press ? <div style={{ position: "absolute", left: X(press.x), top: Y(press.y), width: 0, height: 0 }}><div style={{ position: "absolute", width: 120, height: 120, left: -60, top: -60, boxSizing: "border-box", borderRadius: "50%", border: "9px solid #ffd23f", boxShadow: "0 0 0 3px #111, inset 0 0 0 3px #111", transform: `scale(${interpolate(t - press.t, [0, .5], [.25, 1])})`, opacity: interpolate(t - press.t, [.25, .55], [1, 0], { extrapolateLeft: "clamp" }) }} /></div> : null}
      {t >= first - .3 ? <svg viewBox="0 0 24 24" width={58} height={58} style={{ position: "absolute", left: X(p.x) - 11, top: Y(p.y) - 5, transform: `scale(${down})`, transformOrigin: "20% 10%", filter: "drop-shadow(0 4px 5px rgb(0 0 0 / .35))" }}><path d="M5 2.5 19.5 14l-6.6.9 3.9 7-3.3 1.7-3.8-7.2L5 21z" fill="#fff" stroke="#111" strokeWidth="1.7" strokeLinejoin="round" /></svg> : null}
      {cut != null ? <AbsoluteFill style={{ background: "rgb(17 17 17 / .82)", display: "grid", placeItems: "center", opacity: interpolate(t, [cut - .1, cut + .15, cut + 1.4, cut + 1.7], [0, 1, 1, 0]) }}><div style={{ ...text(lang), background: "#ffd23f", color: "#111", fontSize: 44, padding: "22px 40px", clipPath: STEP, display: "flex", alignItems: "center", gap: 26 }}><Cow size={96} walk />{later}</div></AbsoluteFill> : null}
    </div>
    <div style={{ position: "absolute", inset: `${H - BAR}px 0 0`, background: color, display: "flex", alignItems: "center", gap: 14, padding: "0 16px 0 14px", boxSizing: "border-box" }}>
      <div style={{ flex: "none" }}><Cow size={118} talk={t < step.t + (say < 1 ? 1 : 3)} /></div>
      <div style={{ ...text(lang), flex: 1, background: "#fff", color: "#111", clipPath: STEP, minHeight: 78, boxSizing: "border-box", padding: "9px 22px", display: "flex", alignItems: "center", fontSize: line.length > (lang === "ja" ? 56 : 105) ? 24 : 28, lineHeight: 1.25, textWrap: "balance", transform: `translateY(${(1 - say) * 16}px)` } as React.CSSProperties}>{whole(line, lang)}</div>
    </div>
    {log.steps.map((s) => <Sequence key={s.i} from={Math.round((s.t + .12) * FPS)}><Audio src={staticFile(voices[s.i]!)} /></Sequence>)}
    {log.presses.map((x, i) => <Sequence key={i} from={Math.round(x.t * FPS)} durationInFrames={12}><Audio src={staticFile("press.wav")} volume={.28} /></Sequence>)}
  </AbsoluteFill>;
};
const Card: React.FC<{ lang: string; color: string; big: string; small: string; label?: string; end?: boolean }> = ({ lang, color, big, small, label, end }) => {
  const f = useCurrentFrame(), k = spring({ frame: f, fps: FPS, config: { damping: 15, stiffness: 120 } }), x = interpolate(f, [0, 60], [-260, 70], { easing: Easing.out(Easing.quad), extrapolateRight: "clamp" });
  return <AbsoluteFill style={{ background: color, color: "#111" }}><div style={{ position: "absolute", left: 70, right: 70, top: 120, transform: `translateY(${(1 - k) * 40}px)`, opacity: k }}>
    <div style={{ ...text(lang), fontSize: 32, marginBottom: 22 }}>{small}</div><div style={{ fontFamily: "'Dela Gothic One'", fontSize: big.length > (lang === "ja" ? 13 : 24) ? 70 : 92, lineHeight: 1.12, textWrap: "balance", } as React.CSSProperties}>{whole(big, lang)}</div></div>
    <div style={{ position: "absolute", left: 0, right: 0, bottom: 0, height: 92, background: "#6fdc8c", borderTop: "8px solid #111" }} /><div style={{ position: "absolute", left: end ? 960 : x, bottom: 62 }}><Cow size={230} walk={!end && f < 60} talk={end} /></div>
    {label ? <div style={{ ...text(lang), fontWeight: 500, position: "absolute", left: 70, bottom: 30, fontSize: 21 }}>{label}</div> : null}</AbsoluteFill>;
};
const HowTo: React.FC<Props> = (p) => {
  const film = Math.ceil(p.log.seconds * FPS), a = INTRO * FPS;
  return <AbsoluteFill><Fonts />
    <Sequence durationInFrames={a}><Card lang={p.lang} color={p.color} big={p.title} small={p.number} /><Sequence from={10}><Audio src={staticFile(p.titleVoice)} /></Sequence></Sequence>
    <Sequence from={a} durationInFrames={film}><Film {...p} /></Sequence>
    <Sequence from={a + film}><Card lang={p.lang} color="#ffd23f" big={p.next} small="Lazycow Studio" label={p.label} end /></Sequence>
  </AbsoluteFill>;
};
const blank: Props = { dir: "", lang: "en", number: "", title: "", next: "", color: "#ffd23f", lines: [], voices: [], titleVoice: "", later: "", label: "", log: { seconds: 1, steps: [], moves: [], presses: [], looks: [], cuts: [], view: { width: 1280, height: 620 } } };
const Root = () => <Composition id="HowTo" component={HowTo as unknown as React.FC<Record<string, unknown>>} width={W} height={H} fps={FPS} durationInFrames={FPS} defaultProps={blank as unknown as Record<string, unknown>}
  calculateMetadata={({ props }) => ({ durationInFrames: Math.round(INTRO * FPS) + Math.ceil((props as unknown as Props).log.seconds * FPS) + Math.round(OUTRO * FPS) })} />;
registerRoot(Root);
