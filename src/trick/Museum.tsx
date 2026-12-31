/**
 * FILE: src/trick/Museum.tsx
 * PURPOSE: A small museum: each picture hangs in a frame under its own lamp, with a card that explains it in earnest, and
 *          visitors look at it from behind.
 * OVERVIEW: One long wall. The eye walks from picture to picture (WALK seconds) and stands still to read. More people come
 *           to each picture; at the last one all hold up a phone.
 */
import React from "react";
import { Fill, H, Pic, R, W, at, cl, faceOf, fit, io, lines, mix, nowOf, outC, range, spring, type Part, type SetProps } from "./kit";

type Look = { wall: string; low: string; rail: string; floor: [string, string]; ink: string; frame: "gilt" | "black" | "oak" };
export const LOOKS: Look[] = [
  { wall: "#1f4d3f", low: "#123329", rail: "#d8bf86", floor: ["#8a5a36", "#5c3820"], ink: "#f4ead2", frame: "gilt" },
  { wall: "#7c2524", low: "#541615", rail: "#e0b872", floor: ["#6d4a35", "#3f281b"], ink: "#fbeadb", frame: "gilt" },
  { wall: "#e9e4da", low: "#cfc8bb", rail: "#a39c8e", floor: ["#c9ad86", "#9c7f58"], ink: "#23211e", frame: "black" },
];
export const WALK = 0.72, SNAP = 1.9; // the walk to a picture; when the last one brings out the phones (its card is read first)
const STEP = 1180, Y = 700, PW = 760, PH = 870;

const FRAMES: Record<Look["frame"], React.CSSProperties> = {
  gilt: { border: "46px solid", borderImage: "linear-gradient(135deg,#f6df9a,#a9772a 28%,#fff0bd 46%,#8f5f1d 70%,#e8c670) 1" },
  black: { border: "26px solid #1c1a19", boxShadow: "inset 0 0 0 58px #fbf8f1" },
  oak: { border: "34px solid #a8733f" },
};

/** Somebody seen from behind. kind picks hair and coat; phone: they hold one up and it shows the picture, `low` further down. */
const Back: React.FC<{ x: number; big: number; kind: number; t: number; part: Part | null; phone: boolean; low?: number; seed: number }> = ({ x, big, kind, t, part, phone, low = 0, seed }) => {
  const coat = ["#2a2f3d", "#5b3a2c", "#3c4a3a", "#6b2f3a", "#454045"][kind % 5], hair = ["#17120f", "#2b1a12", "#4a3a30", "#0f0f12"][kind % 4], lean = 3.4 * Math.sin(t * 0.9 + seed * 2.1), up = phone ? 1 : 0;
  return (<g transform={`translate(${x} ${H + 60}) scale(${big})`}>
    <g transform={`rotate(${lean * 0.4})`}>
      <path d="M-190 0C-196 -210 -150 -300 -62 -322L62 -322C150 -300 196 -210 190 0Z" fill={coat} />
      <path d="M-190 0C-196 -210 -150 -300 -62 -322L-20 -322C-120 -280 -150 -160 -140 0Z" fill="rgba(255,255,255,.07)" />
      {up && low < 90 ? <path d="M120 -250C190 -300 214 -380 196 -450" stroke={coat} strokeWidth="78" strokeLinecap="round" fill="none" /> : null}
      <g transform={`translate(0 -330) rotate(${lean})`}>
        <rect x="-34" y="-30" width="68" height="70" rx="26" fill="#c99a7a" />
        {kind % 5 === 1 ? <><circle cy="-128" r="104" fill={hair} /><circle cy="-246" r="46" fill={hair} /></>
          : kind % 5 === 2 ? <><circle cy="-120" r="98" fill={hair} /><path d="M-128 -150Q0 -190 128 -150L118 -176Q100 -262 0 -262Q-100 -262 -118 -176Z" fill="#c8552d" /><rect x="-128" y="-172" width="256" height="30" rx="15" fill="#a94322" /></>
          : kind % 5 === 3 ? <path d="M-108 40C-128 -60 -120 -232 0 -232C120 -232 128 -60 108 40Q0 62 -108 40Z" fill={hair} />
          : <><circle cy="-122" r="102" fill={hair} /><ellipse cx="-100" cy="-108" rx="16" ry="26" fill="#c99a7a" /><ellipse cx="100" cy="-108" rx="16" ry="26" fill="#c99a7a" /></>}
      </g>
      {up && part ? <g transform={`translate(196 ${low - 560}) rotate(${-4 + lean * 0.5})`}><rect x="-84" y="-150" width="168" height="296" rx="22" fill="#111" /><foreignObject x="-74" y="-138" width="148" height="272"><div style={{ position: "relative", width: 148, height: 272, borderRadius: 12, overflow: "hidden", background: "#222" }}><Pic part={part} /></div></foreignObject><circle cx="-30" cy="150" r="24" fill="#c99a7a" /><circle cx="22" cy="152" r="22" fill="#c99a7a" /></g> : null}
    </g></g>);
};

type Side = "left" | "center" | "right";
const Work: React.FC<{ k: Look; part: Part; n: number; x: number; near: number; lang?: string; since: number; type: string; side: Side }> = ({ k, part, n, x, near, lang, since, type, side }) => {
  const title = lines(part.ja), size = fit(title, 700, 96, type), note = lines(part.note), say = spring(since - 0.12, 12, 9);
  return (<div style={{ position: "absolute", left: x, top: 0, width: W, height: H }}>
    {/* the lamp: a cone on the wall, brighter when somebody stands there */}
    <Fill style={{ background: `radial-gradient(640px 820px at 50% ${Y - 60}px, rgba(255,240,200,${0.16 + 0.3 * near}), transparent 72%)` }} />
    <svg width={W} height={300} style={{ position: "absolute", overflow: "visible" }}><path d="M540 96L300 360L780 360Z" fill="rgba(255,240,200,.10)" opacity={near} /><rect x="506" y="26" width="68" height="70" rx="12" fill="#191716" /><rect x="0" y="16" width={W} height="12" fill="#191716" /></svg>
    <div style={{ ...at(540, Y, PW, PH), ...FRAMES[k.frame], boxSizing: "border-box", boxShadow: `0 40px 50px rgba(0,0,0,.45)${k.frame === "black" ? "" : ", inset 0 0 0 6px rgba(0,0,0,.4)"}`, background: k.frame === "black" ? "#fbf8f1" : "#111" }}>
      <div style={{ position: "absolute", inset: k.frame === "black" ? 48 : 0, overflow: "hidden" }}><Pic part={part} style={{ transform: `scale(${1.03 + 0.012 * since})` }} /><Fill style={{ boxShadow: "inset 0 10px 34px rgba(0,0,0,.5)" }} /></div>
    </div>
    {/* the card: small capitals for the number, a big name, and the earnest line */}
    <div style={{ position: "absolute", left: 540 - 400, width: 800, top: 1206, background: "#fbf7ee", color: "#1f1c18", boxShadow: "0 12px 22px rgba(0,0,0,.32)", padding: "26px 44px 32px", textAlign: side, boxSizing: "border-box", transform: `translateY(${(1 - Math.min(1, say)) * 26}px)`, opacity: cl(near * 1.6) }}>
      <div style={{ font: "30px/1 TBarlow", letterSpacing: ".12em", opacity: 0.6, marginBottom: 12 }}>{`No. ${String(n + 1).padStart(2, "0")}`}</div>
      {title.map((w, i) => <div key={i} style={{ font: `${size}px/1.16 ${type}`, whiteSpace: "nowrap" }}>{w}</div>)}
      {note.map((w, i) => <div key={i} style={{ font: `${fit(note, 696, 44, "TMinM")}px/1.42 TMinM`, marginTop: i ? 0 : 12, opacity: 0.82, whiteSpace: "nowrap" }}>{w}</div>)}
    </div>
    <span hidden>{lang}</span>
  </div>);
};

export const Museum: React.FC<SetProps> = (p) => {
  const own = LOOKS[p.look % LOOKS.length], k = { ...own, frame: (p.mix?.frame as Look["frame"]) || own.frame }, type = faceOf(p, "min"), side = (p.mix?.place as Side) || "left", { t, parts } = p, { i, u } = nowOf(parts, t), closing = !!p.close && t >= p.close.from, first = p.open ? 1 : 0;
  // places along the wall: the title (when there is one), the works, the way out
  const goal = closing ? parts.length + first : i + first, since = closing ? t - p.close!.from : u, go = goal <= 0 ? 1 : io(since / WALK), pos = goal <= 0 ? 0 : goal - 1 + go, x = -pos * STEP;
  const still = goal <= 0 ? t : Math.max(0, since - WALK), walk = goal > 0 && since < WALK ? Math.sin(Math.PI * cl(since / WALK)) : 0;
  const zoom = 1 + Math.min(0.05, 0.014 * still) - 0.03 * walk, open = lines(p.open?.ja), close = lines(p.close?.ja);
  const wall = `linear-gradient(180deg, rgba(0,0,0,.42), transparent 24%), ${k.wall}`, place = (n: number) => (n + first) * STEP;
  const crowd = closing ? 0 : Math.min(4, Math.max(1, i + 1)), last = !!parts[i]?.last && !closing;
  const spots = [[230, 1, 0], [866, 1.04, 1], [548, 0.94, 2], [20, 1.08, 3]].slice(0, last ? 4 : Math.max(0, crowd));
  return (<Fill style={{ background: k.wall, overflow: "hidden" }}>
    <Fill style={{ transform: `translateY(${Math.abs(Math.sin(since * 13)) * -9 * walk}px) scale(${zoom})`, transformOrigin: "540px 760px" }}>
      <div style={{ position: "absolute", inset: -80, background: wall }} />
      <div style={{ position: "absolute", left: -60, right: -60, top: 1470, height: 160, background: k.low, borderTop: `14px solid ${k.rail}` }} />
      <div style={{ position: "absolute", left: -60, right: -60, top: 1630, bottom: -60, background: `linear-gradient(180deg, ${k.floor[1]}, ${k.floor[0]})` }} />
      <svg width={W} height={H} style={{ position: "absolute" }}>{range(17).map((q) => { const a = ((q - 8) * 210 + (x % 210)); return <path key={q} d={`M${540 + a * 0.62} 1630L${540 + a * 1.5} 1980`} stroke="rgba(0,0,0,.18)" strokeWidth="5" />; })}{[1666, 1720, 1800].map((y) => <path key={y} d={`M0 ${y}H1080`} stroke="rgba(0,0,0,.12)" strokeWidth="4" />)}</svg>
      <div style={{ position: "absolute", left: x, top: 0, width: 1, height: H }}>
        {p.open ? <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, color: k.ink }}>
          <Fill style={{ background: `radial-gradient(800px 700px at 44% 720px, rgba(255,240,200,.24), transparent 74%)` }} />
          <div style={{ position: "absolute", left: 84, right: 84, textAlign: side, top: 420, font: "48px/1.3 TBarlow", letterSpacing: ".16em", color: k.rail }}>{p.open.note || (p.lang === "ja" ? "本日の展示" : "ON SHOW TODAY")}</div>
          <div style={{ position: "absolute", left: side === "left" ? 84 : side === "center" ? 435 : 786, top: 536, height: 6, width: 210, background: k.rail }} />
          <div style={{ position: "absolute", left: 78, right: 78, textAlign: side, top: 584 }}>{open.map((w, q) => <div key={q} style={{ font: `${fit(open, 920, 250, type)}px/1.2 ${type}`, letterSpacing: "-.02em", whiteSpace: "nowrap" }}>{w}</div>)}</div>
        </div> : null}
        {parts.map((q, n) => (Math.abs(n + first - pos) < 1.3 ? <Work key={n} type={type} side={side} k={k} part={q} n={n} x={place(n)} lang={p.lang} near={n === i && !closing ? cl(since / WALK) : 0.25} since={n === i ? Math.max(0, u - WALK * 0.6) : 9} /> : null))}
        {p.close ? <div style={{ position: "absolute", left: place(parts.length), top: 0, width: W, height: H, color: k.ink }}>
          <div style={{ ...at(540, 610, 780, 300), background: "#0d8a4f", borderRadius: 18, boxShadow: "0 0 90px rgba(60,230,150,.45), 0 20px 34px rgba(0,0,0,.4)", color: "#f3fff8", display: "flex", alignItems: "center", justifyContent: "center", gap: 44 }}>
            <svg width="170" height="190" viewBox="0 0 170 190"><g fill="#f3fff8"><circle cx="104" cy="24" r="21" /><path d="M96 50L58 62L38 96" stroke="#f3fff8" strokeWidth="19" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M96 54L112 92L148 100" stroke="#f3fff8" strokeWidth="17" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M88 58L80 112L44 128L18 170" stroke="#f3fff8" strokeWidth="23" fill="none" strokeLinecap="round" strokeLinejoin="round" /><path d="M82 110L116 134L118 176" stroke="#f3fff8" strokeWidth="23" fill="none" strokeLinecap="round" strokeLinejoin="round" /></g></svg>
            <div style={{ font: "150px/1 TKaku" }}>{p.lang === "ja" ? "出口" : "EXIT"}</div></div>
          <div style={{ position: "absolute", left: 0, right: 0, top: 850, textAlign: "center" }}>{close.map((w, q) => <div key={q} style={{ font: `${fit(close, 900, 150, type)}px/1.24 ${type}`, whiteSpace: "nowrap" }}>{w}</div>)}{p.close.note ? <div style={{ font: "44px/1.5 TMinM", padding: "0 84px", marginTop: 26, opacity: 0.85 }}>{p.close.note}</div> : null}</div>
        </div> : null}
      </div>
    </Fill>
    {/* the visitors: nearer than the wall, so they pass faster */}
    <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}>{!closing ? spots.map(([sx, big, kind], q) => <Back key={q} x={mix(sx + (q % 2 ? 900 : 1250) * (q >= crowd - 1 || last ? 1 : 0), sx, i < 0 ? outC((t + 0.55) / 1.5) : i === 0 ? 1 : io((u - 0.12 - q * 0.05) / (WALK + 0.1)))} big={big * 0.86} kind={kind + p.look} t={t} part={i < 0 ? null : parts[i]} phone={last && u > SNAP + q * 0.16} low={i < 0 ? 0 : (lines(parts[i].ja).length - 1) * 125} seed={q + R(q)} />) : null}
      {closing ? spots.length === 0 && <Back x={mix(900, -400, cl(since / 2.2))} big={0.86} kind={2 + p.look} t={t} part={null} phone={false} seed={3} /> : null}</svg>
  </Fill>);
};
