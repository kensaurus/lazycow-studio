/**
 * FILE: src/trick/Capsule.tsx
 * PURPOSE: A toy capsule machine: the crank turns, a capsule falls out, flies up and opens, and a picture is the prize.
 * OVERVIEW: Every part has three beats of its own: crank (0 to CRANK s), fall (to OPEN s), prize (to the end). The film
 *           opens and closes on the machine, so it runs round. The last picture is the rare one: gold, rays, more paper.
 */
import React from "react";
import tricks from "../../shared/tricks.json";
import { Fill, H, Pic, R, W, at, cl, faceOf, fit, inC, io, leanOf, lines, mix, nowOf, outC, range, spring, type SetProps } from "./kit";

type Look = { wall: string; floor: string; body: string; dark: string; light: string; cream: string; ink: string; balls: string[] };
export const LOOKS: Look[] = [
  { wall: "#ffd23f", floor: "#f2a71b", body: "#e4352b", dark: "#a81d18", light: "#ff6a55", cream: "#fff5dc", ink: "#2a1210", balls: ["#e4352b", "#2f7de1", "#1fa67a", "#ff8a1f", "#f25c9a", "#ffd23f"] },
  { wall: "#a7dbe8", floor: "#72b7cb", body: "#1c4fc4", dark: "#123482", light: "#4d7df0", cream: "#fdfaf0", ink: "#0d1d3f", balls: ["#ff5a3c", "#ffc928", "#1c4fc4", "#17a589", "#ffffff", "#f27ab0"] },
  { wall: "#f6b9c6", floor: "#e58fa3", body: "#0f7a5a", dark: "#084a37", light: "#34a883", cream: "#fff4e2", ink: "#12281f", balls: ["#ff6b4a", "#ffd447", "#0f7a5a", "#3f8cff", "#ffffff", "#b06be0"] },
];
export const CRANK = tricks.sets.capsule.cues[1][0] as number, OPEN = tricks.sets.capsule.cues[2][0] as number, COIN = tricks.sets.capsule.coin; // the sounds are made at the same moments
const DIAL = { x: 540, y: 1258 }, MOUTH = { x: 540, y: 1662 };

/** One closed capsule: a coloured half over a clear one, with the light of the room on it. */
const Ball: React.FC<{ r: number; col: string; turn?: number }> = ({ r, col, turn = 0 }) => (
  <g transform={`rotate(${turn})`}>
    <circle r={r} fill="#f7fbff" />
    <circle r={r} fill="rgba(120,160,190,.28)" />
    <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0Z`} fill={col} />
    <path d={`M${-r} 0A${r} ${r} 0 0 1 ${r} 0L${r} ${r * 0.1}L${-r} ${r * 0.1}Z`} fill={col} />
    <rect x={-r * 1.02} y={-r * 0.02} width={r * 2.04} height={r * 0.13} rx={r * 0.06} fill="rgba(0,0,0,.18)" />
    <path d={`M${-r * 0.68} ${-r * 0.3}A${r * 0.76} ${r * 0.76} 0 0 1 ${-r * 0.12} ${-r * 0.74}`} fill="none" stroke="rgba(255,255,255,.75)" strokeWidth={r * 0.12} strokeLinecap="round" />
    <circle r={r * 0.985} fill="none" stroke="rgba(0,0,0,.14)" strokeWidth={r * 0.04} />
  </g>
);

/** The heap in the window: the same places in every frame, shaken by the crank. */
const HEAP = (() => { const out: { x: number; y: number; r: number; c: number; a: number }[] = []; let n = 0;
  for (let row = 0; row < 6; row++) for (let k = 0; k < 6; k++) { const r = 74; out.push({ x: 176 + k * 146 + (row % 2) * 66 + (R(n) - 0.5) * 22, y: 1010 - row * 118 + (R(n + 50) - 0.5) * 20, r, c: n, a: R(n + 9) * 360 }); n++; }
  return out; })();

const Machine: React.FC<{ k: Look; turn: number; shake: number; t: number; card: React.ReactNode; left: number }> = ({ k, turn, shake, t, card, left }) => (
  <Fill>
    <Fill style={{ background: k.wall }} />
    {/* a tiled wall, very quiet */}
    <Fill style={{ opacity: 0.35, backgroundImage: `linear-gradient(${k.floor} 3px, transparent 3px), linear-gradient(90deg, ${k.floor} 3px, transparent 3px)`, backgroundSize: "180px 180px", backgroundPosition: "0 40px" }} />
    <div style={{ position: "absolute", left: 0, right: 0, top: 1780, bottom: 0, background: k.floor }} />
    <div style={{ position: "absolute", left: 30, top: 1752, width: 1020, height: 74, borderRadius: "50%", background: "rgba(0,0,0,.24)", filter: "blur(14px)" }} />
    <Fill style={{ transform: `translate(${shake * 9 * Math.sin(t * 71)}px, ${shake * 5 * Math.sin(t * 93)}px) rotate(${shake * 0.5 * Math.sin(t * 60)}deg)`, transformOrigin: "540px 1790px" }}>
      <svg width={W} height={H} style={{ position: "absolute" }}>
        <defs>
          <linearGradient id="cb" x1="0" x2="1"><stop offset="0" stopColor={k.light} /><stop offset=".12" stopColor={k.body} /><stop offset=".82" stopColor={k.body} /><stop offset="1" stopColor={k.dark} /></linearGradient>
          <linearGradient id="cg" x1="0" x2="1" y1="0" y2="1"><stop offset="0" stopColor="rgba(255,255,255,.55)" /><stop offset=".22" stopColor="rgba(255,255,255,.05)" /><stop offset=".6" stopColor="rgba(255,255,255,0)" /><stop offset="1" stopColor="rgba(255,255,255,.22)" /></linearGradient>
          <radialGradient id="cm" cx=".36" cy=".3"><stop offset="0" stopColor="#fff" /><stop offset=".5" stopColor="#cfd4da" /><stop offset="1" stopColor="#7b828c" /></radialGradient>
          <clipPath id="cw"><rect x="118" y="300" width="844" height="770" rx="30" /></clipPath>
        </defs>
        {/* lid, body, foot */}
        <path d="M150 236Q540 96 930 236Z" fill={k.dark} /><path d="M150 236Q540 110 930 236L930 250L150 250Z" fill={k.body} />
        <rect x="70" y="236" width="940" height="1540" rx="46" fill="url(#cb)" />
        <rect x="70" y="236" width="940" height="26" rx="13" fill={k.light} opacity=".7" />
        <rect x="96" y="278" width="888" height="814" rx="44" fill={k.dark} />
        <rect x="118" y="300" width="844" height="770" rx="30" fill={k.cream} />
        <g clipPath="url(#cw)">
          <rect x="118" y="300" width="844" height="770" fill="rgba(40,30,30,.16)" />
          {HEAP.filter((_, i) => i < 36 - left).map((b, i) => <g key={i} transform={`translate(${b.x + shake * 13 * Math.sin(t * 50 + b.c * 2)} ${b.y - shake * 22 * Math.abs(Math.sin(t * 31 + b.c))})`}><Ball r={b.r} col={k.balls[b.c % k.balls.length]} turn={b.a + shake * 50 * Math.sin(t * 24 + b.c)} /></g>)}
          <rect x="118" y="300" width="844" height="120" fill="rgba(0,0,0,.12)" />
        </g>
        <rect x="118" y="300" width="844" height="770" rx="30" fill="url(#cg)" />
        {/* the crank */}
        <circle cx={DIAL.x} cy={DIAL.y + 8} r="146" fill="rgba(0,0,0,.28)" /><circle cx={DIAL.x} cy={DIAL.y} r="144" fill={k.cream} /><circle cx={DIAL.x} cy={DIAL.y} r="144" fill="none" stroke={k.dark} strokeWidth="6" />
        {range(12).map((i) => <path key={i} d="M0 -132L0 -118" stroke={k.ink} strokeWidth="5" opacity=".5" transform={`translate(${DIAL.x} ${DIAL.y}) rotate(${i * 30})`} />)}
        <g transform={`translate(${DIAL.x} ${DIAL.y}) rotate(${turn})`}><circle r="96" fill="url(#cm)" /><circle r="96" fill="none" stroke="#5d646e" strokeWidth="3" /><rect x="-118" y="-31" width="236" height="62" rx="31" fill="url(#cm)" stroke="#5d646e" strokeWidth="4" /><rect x="-96" y="-10" width="192" height="7" rx="3" fill="rgba(255,255,255,.8)" /></g>
        {/* the coin slot, the notice, the mouth */}
        <g transform="translate(806 1216)"><rect x="-74" y="-62" width="148" height="132" rx="16" fill={k.dark} /><rect x="-60" y="-48" width="120" height="104" rx="10" fill="url(#cm)" /><rect x="-6" y="-30" width="12" height="66" rx="6" fill="#1b1d21" /></g>
        <g transform="translate(272 1232)"><path d="M-84 0L20 -44L20 -20L78 -20L78 20L20 20L20 44Z" fill={k.cream} opacity=".95" transform="rotate(0)" /></g>
        <rect x="300" y="1476" width="480" height="256" rx="40" fill={k.dark} /><rect x="322" y="1498" width="436" height="222" rx="28" fill="#1a1012" /><path d="M322 1560Q540 1500 758 1560L758 1526Q758 1498 730 1498L350 1498Q322 1498 322 1526Z" fill="rgba(255,255,255,.14)" />
        <rect x="110" y="1770" width="150" height="34" rx="8" fill={k.dark} /><rect x="820" y="1770" width="150" height="34" rx="8" fill={k.dark} />
      </svg>
      {card}
    </Fill>
  </Fill>
);

/** The paper card in the window: the name of the series, as on a real machine. */
const Card: React.FC<{ type: string; k: Look; rows: string[]; foot: string; tilt?: number; dy?: number; shut?: boolean }> = ({ type, k, rows, foot, tilt = -2.2, dy = 0, shut }) => {
  const size = fit(rows, 640, 168, type);
  return (<div style={{ ...at(540, 636 + dy, 744, Math.max(430, rows.length * size * 1.16 + 260)), transform: `rotate(${tilt}deg)`, background: shut ? k.ink : k.cream, color: shut ? k.cream : k.ink, borderRadius: 16, boxShadow: "0 16px 30px rgba(0,0,0,.35)", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", paddingBottom: foot ? 56 : 0, overflow: "hidden" }}>
    <div style={{ position: "absolute", left: 0, right: 0, top: 0, height: 26, background: `repeating-linear-gradient(90deg, ${k.body} 0 46px, ${k.wall} 46px 92px)` }} />
    {rows.map((r, i) => <div key={i} style={{ font: `${size}px/1.14 ${type}`, letterSpacing: "-.02em", whiteSpace: "nowrap" }}>{r}</div>)}
    {foot ? <div style={{ position: "absolute", bottom: 34, font: `${fit([foot], 680, 54, "TMaru")}px/1.1 TMaru`, whiteSpace: "nowrap" }}>{foot}</div> : null}
  </div>);
};

const Paper: React.FC<{ n: number; s: number; cols: string[]; seed: number }> = ({ n, s, cols, seed }) => (
  <svg width={W} height={H} style={{ position: "absolute" }}>{range(n).map((i) => {
    const a = R(i + seed) * 6.283, v = 620 + 900 * R(i + seed + 40), e = 1 - Math.exp(-s * 3.4), x = 540 + Math.cos(a) * v * e, y = 900 + Math.sin(a) * v * 0.9 * e + 420 * s * s, w = 16 + 24 * R(i + 7);
    return <rect key={i} x={-w / 2} y={-w / 3} width={w} height={w * 0.62} rx={3} fill={cols[i % cols.length]} transform={`translate(${x} ${y}) rotate(${a * 60 + s * 500 * (R(i) - 0.5)}) scale(1 ${Math.cos(s * 9 + i)})`} />;
  })}</svg>
);

export const Capsule: React.FC<SetProps> = (p) => {
  const k = LOOKS[p.look % LOOKS.length], { t, parts } = p, { i, u } = nowOf(parts, t), closing = !!p.close && t >= p.close.from, part = i >= 0 ? parts[i] : null;
  const quick = part ? cl(part.sec / 2.1, 0.62, 1) : 1, crank = CRANK * quick, open = OPEN * quick; // a short part turns faster
  const atMachine = !part || closing || u < open, rare = !!part?.last && !closing;
  const turning = part && !closing ? cl(u / crank) : 0, paid = part || closing ? -1 : t - COIN, nudge = paid > 0 ? Math.abs(Math.sin(paid * 17)) * Math.exp(-paid * 3.2) : 0, shake = part && !closing && u < crank ? Math.sin(Math.PI * turning) : nudge;
  const col = rare ? "#e9b93a" : k.balls[(i * 2 + 1 + p.look) % k.balls.length] === "#ffffff" ? k.body : k.balls[(i * 2 + 1 + p.look) % k.balls.length];
  // the eye goes to the crank, then down to the mouth, and the capsule comes at it
  const near = part && !closing ? io(u / (crank * 0.7)) : closing ? 1 - outC((t - p.close!.from) / 0.35) : 0, fall = part ? cl((u - crank) / (open - crank)) : 0;
  const zoom = mix(1, 1.34, near), fy = mix(960, mix(DIAL.y - 60, 1186, io(fall * 1.3)), near);
  const s = u - open, land = spring(s, 13, 8), words = part ? lines(part.ja) : [], type = faceOf(p, "dela"), size = fit(words, 900, 190, type), out = part ? inC((u - part.sec + 0.13) / 0.13) : 0;
  const total = parts.length, note = part?.note || (p.lang === "ja" ? `${total}種のうち ${i + 1}` : `${i + 1} of ${total}`);
  const left = p.mix?.place === "left";
  const openRows = lines(p.open?.ja), closeRows = lines(p.close?.ja);
  return (<Fill style={{ background: k.wall, overflow: "hidden" }}>
    {atMachine && <Fill style={{ transform: `translate(540px, 960px) scale(${zoom}) translate(-540px, ${-fy}px)`, transformOrigin: "0 0" }}>
      <Machine k={k} t={t} turn={-30 + 26 * nudge + 360 * io(turning)} shake={shake} left={Math.max(0, i)} card={closing
        ? <Card type={type} k={k} rows={closeRows} foot={p.close?.note || ""} tilt={3 - 3 * spring(t - p.close!.from - 0.1, 11, 6)} dy={-900 * (1 - outC((t - p.close!.from) / 0.28))} shut />
        : <Card type={type} tilt={leanOf(p, parts.length, -2.2)} k={k} rows={openRows.length ? openRows : ["?"]} foot={p.open?.note || (p.lang === "ja" ? `全${total}種` : `${total} to collect`)} />} />
      {/* a coin goes in: the film moves from its first picture */}
      {!part && !closing && t < COIN + 0.12 && (() => { const q = cl(t / COIN), e = q * q * (3 - 2 * q), w = Math.abs(Math.cos(q * 10)), s = mix(1.5, 0.3, e); return <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}><g transform={`translate(${mix(640, 806, e)} ${mix(1560, 1218, e) - 330 * Math.sin(q * Math.PI)}) rotate(${mix(-24, 0, e)}) scale(${s * Math.max(0.12, mix(w, 0.12, cl((q - 0.75) / 0.25)))} ${s})`} opacity={t > COIN ? 0 : 1}><circle r="150" cy="10" fill="#a9740f" /><circle r="150" fill="#f3c445" /><circle r="118" fill="none" stroke="#b9841a" strokeWidth="12" /><path d="M-60 -70A92 92 0 0 1 20 -90" fill="none" stroke="#fff4c4" strokeWidth="16" strokeLinecap="round" /><path d="M0 -58L17 -20L58 -16L27 12L36 52L0 31L-36 52L-27 12L-58 -16L-17 -20Z" fill="#b9841a" /></g></svg>; })()}
      {fall > 0 && <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}><g transform={`translate(${540 + 30 * Math.sin(fall * 5)} ${MOUTH.y - 70 + 60 * outC(fall * 2)})`}><Ball r={70 * outC(fall * 3)} col={col} turn={fall * 200} /></g></svg>}
    </Fill>}
    {part && !closing && fall > 0.55 && <Fill style={{ clipPath: `circle(${mix(60, 1500, io((fall - 0.55) / 0.45))}px at 540px ${mix(1440, 900, fall)}px)`, transform: out ? `translateY(${-H * out}px)` : undefined }}>
      <Fill style={{ background: rare ? "#e9b93a" : col }} />
      {/* rays: quiet for a usual prize, turning gold for the rare one */}
      <svg width={W} height={H} style={{ position: "absolute" }}><g transform={`translate(540 760) rotate(${(rare ? 40 : 7) * t})`}>{range(rare ? 18 : 12).map((q) => { const n = rare ? 18 : 12, a = (q / n) * 6.283, b = a + 3.1416 / n; return <path key={q} d={`M0 0L${Math.cos(a) * 1700} ${Math.sin(a) * 1700}L${Math.cos(b) * 1700} ${Math.sin(b) * 1700}Z`} fill={rare ? "#fff3b8" : "#fff"} opacity={rare ? 0.62 : 0.13} />; })}</g></svg>
      {s < 0 ? <svg width={W} height={H} style={{ position: "absolute" }}><g transform={`translate(540 ${mix(1440, 760, outC((fall - 0.55) / 0.45))})`}><Ball r={mix(110, 470, io((fall - 0.55) / 0.45))} col={col} turn={mix(-70, 0, fall)} /></g></svg> : <>
        <div style={{ ...at(540, 760, 940, 940), borderRadius: "50%", overflow: "hidden", transform: `scale(${mix(0.72, 1, land) + 0.014 * s}) rotate(${(1 - land) * -9}deg)`, boxShadow: `0 0 0 20px ${k.cream}, 0 34px 60px rgba(0,0,0,.42)` }}>
          <Pic part={part} style={{ transform: `scale(${1.04 + 0.03 * s})` }} />
          <Fill style={{ background: "radial-gradient(420px 260px at 30% 14%, rgba(255,255,255,.34), transparent 70%)" }} />
        </div>
        {/* the two halves go their ways */}
        {s < 0.7 && <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}>
          <g transform={`translate(${540 - 520 * outC(s * 1.7)} ${760 - 1250 * outC(s * 1.6)}) rotate(${-120 * s * 2})`}><path d="M-470 0A470 470 0 0 1 470 0L470 46L-470 46Z" fill={rare ? "#f7d264" : col} stroke="rgba(0,0,0,.2)" strokeWidth="8" /><path d="M-320 -140A360 360 0 0 1 -56 -348" fill="none" stroke="rgba(255,255,255,.75)" strokeWidth="50" strokeLinecap="round" /></g>
          <g transform={`translate(${540 + 480 * outC(s * 1.7)} ${760 + 1300 * outC(s * 1.6)}) rotate(${110 * s * 2})`}><path d="M-470 0A470 470 0 0 0 470 0Z" fill="rgba(240,248,255,.72)" stroke="rgba(0,0,0,.16)" strokeWidth="8" /></g></svg>}
        {s < 1.6 && <Paper n={rare ? 90 : 26} s={s} cols={rare ? ["#fff", "#e4352b", "#fff3b8", "#ff8a1f"] : [k.cream, k.wall, k.body]} seed={i * 31} />}
        {/* the name of the prize on a strip of card, its number on a round sticker */}
        <div style={{ position: "absolute", left: 0, right: 0, top: 1196 - (words.length - 1) * 20, display: "grid", justifyItems: "center", transform: `translateY(${(1 - spring(s - 0.06, 14, 9)) * 460}px) rotate(${leanOf(p, i, -2)}deg)` }}>
          <div style={{ background: k.cream, color: k.ink, padding: "22px 48px 28px", borderRadius: 14, boxShadow: "0 16px 28px rgba(0,0,0,.35)", textAlign: "center" }}>
            {words.map((w, q) => <div key={q} style={{ font: `${size}px/1.12 ${type}`, letterSpacing: "-.02em", whiteSpace: "nowrap" }}>{w}</div>)}</div>
          <div style={{ marginTop: -18, marginLeft: left ? -420 : 420, background: rare ? "#e4352b" : k.ink, color: "#fff", font: `${fit([note], 540, 58, "TMaru")}px/1 TMaru`, padding: "18px 34px 22px", borderRadius: 60, transform: `rotate(${left ? -5 : 5}deg) scale(${spring(s - 0.2, 16, 8)})`, whiteSpace: "nowrap" }}>{note}</div>
        </div></>}
    </Fill>}
  </Fill>);
};
