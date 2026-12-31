/**
 * FILE: src/trick/Record.tsx
 * PURPOSE: Round things on a record player: each lands on the beat, turns with its own label, and slides off for the next.
 * OVERVIEW: The deck takes another colour with every record. The last one is the wreck: too fast, shaking, then it stops.
 */
import React from "react";
import { Fill, H, Pic, R, W, at, cl, ems, faceOf, fit, inC, io, lines, mix, nowOf, outC, range, spring, type SetProps } from "./kit";

type Tone = { deck: string; ink: string; paper: string; type: string };
export const LOOKS: Tone[][] = [
  [{ deck: "#e8482f", ink: "#fff3df", paper: "#ffd84a", type: "#1b1410" }, { deck: "#2458c9", ink: "#eaf2ff", paper: "#ff7a45", type: "#1b1410" }, { deck: "#f2b61f", ink: "#241a08", paper: "#d9372a", type: "#fff6e2" }, { deck: "#17785c", ink: "#e9fff4", paper: "#f7e9c8", type: "#17342b" }],
  [{ deck: "#f4a7b9", ink: "#4a1526", paper: "#7a1f3c", type: "#ffe9ee" }, { deck: "#9fd6c4", ink: "#123c31", paper: "#ff7f5c", type: "#2d120a" }, { deck: "#f7dc8c", ink: "#4a3408", paper: "#3f6fd1", type: "#f2f7ff" }, { deck: "#b9a6e8", ink: "#271650", paper: "#ffe27a", type: "#271650" }],
  [{ deck: "#6b7432", ink: "#f6f2d8", paper: "#e0a02d", type: "#221a07" }, { deck: "#a8492a", ink: "#fff0e2", paper: "#efe2c2", type: "#33190e" }, { deck: "#d8c69a", ink: "#352a12", paper: "#6b7432", type: "#f6f2d8" }, { deck: "#2f4a4e", ink: "#e6f3f2", paper: "#e98a55", type: "#241109" }],
];
const C = { x: 540, y: 1040 }, D = 1010, ARM = { x: 966, y: 560 };
const shadeOf = (hex: string, k: number, to = "black") => `color-mix(in oklab, ${hex} ${Math.round((1 - k) * 100)}%, ${to})`;

const Deck: React.FC<{ d: Tone; turn: number; pulse: number }> = ({ d, turn, pulse }) => (
  <Fill style={{ background: `radial-gradient(1300px 1100px at 22% 12%, ${shadeOf(d.deck, 0.2, "white")}, ${d.deck} 55%, ${shadeOf(d.deck, 0.24)})` }}>
    <Fill style={{ opacity: 0.09, backgroundImage: "repeating-linear-gradient(90deg, #fff 0 1px, transparent 1px 4px)" }} />
    <div style={{ ...at(C.x, C.y, 1130, 1130), borderRadius: "50%", background: shadeOf(d.deck, 0.36), boxShadow: `inset 0 18px 40px ${shadeOf(d.deck, 0.65)}` }} />
    <div style={{ ...at(C.x, C.y, 1092, 1092), borderRadius: "50%", background: "conic-gradient(from 20deg,#8d9096,#f2f3f5,#8d9096,#5e6167,#eceef0,#8d9096,#f4f5f6,#6b6e74,#8d9096)" }} />
    <svg width={W} height={H} style={{ position: "absolute" }}><g transform={`rotate(${turn} ${C.x} ${C.y})`}>{range(90).map((i) => <circle key={i} cx={C.x} cy={C.y - 530} r="5" fill="#2b2d31" transform={`rotate(${i * 4} ${C.x} ${C.y})`} />)}</g><circle cx={C.x} cy={C.y} r="516" fill="#17181b" /></svg>
    {/* start and stop, the speeds, the lamp that beats */}
    <div style={{ position: "absolute", left: 54, top: 1690, width: 150, height: 150, borderRadius: 14, background: shadeOf(d.deck, 0.1, "white"), boxShadow: `inset 0 3px 2px ${shadeOf(d.deck, 0.45, "white")}, inset 0 -6px 10px ${shadeOf(d.deck, 0.3)}, 0 10px 18px rgba(0,0,0,.35)`, transform: `translateY(${pulse * 5}px)`, color: d.ink, display: "grid", placeItems: "center", font: "24px/1.2 TPlex", textAlign: "center" }}>START<br />STOP</div>
    <div style={{ position: "absolute", left: 244, top: 1800, width: 26, height: 26, borderRadius: "50%", background: pulse > 0.3 ? "#ff4b2b" : "#5a1d12", boxShadow: pulse > 0.3 ? "0 0 26px #ff4b2b" : "none" }} />
    <div style={{ position: "absolute", left: 286, top: 1800, color: d.ink, font: "24px/1.1 TPlex", opacity: 0.85 }}>33 / 45</div>
  </Fill>
);

export const Record: React.FC<SetProps> = (p) => {
  const tones = LOOKS[p.look % LOOKS.length], { t, parts } = p, { i: ii, u } = nowOf(parts, t), i = Math.max(0, ii), part = parts[i], closing = !!p.close && t >= p.close.from, d = tones[i % tones.length], was = tones[(i + tones.length - 1) % tones.length];
  const wreck = !!part.last, end = p.close ? p.close.from : p.seconds, beatAt = (t % p.beat) / p.beat, stopped = closing, pulse = stopped ? 0 : (1 - beatAt) ** 3;
  const rpm = wreck ? 320 : 200, slow = 0.9, left = end - t; // the last one runs down before the closing words
  const turn = wreck ? (left > slow ? u * rpm : (end - part.from - slow) * rpm + rpm * slow * (() => { const q = cl(1 - left / slow); return q - (q * q) / 2; })()) : u * rpm;
  const hit = i > 0 && !closing ? Math.exp(-u * 11) : 0, rage = wreck && !closing ? cl(left / slow) : 0, jit = (n: number) => (R(Math.floor(t * 30) + n * 77) - 0.5) * (rage * (10 + 20 * pulse) + hit * 26);
  const drop = i === 0 ? 1 : outC(u / 0.12), out = i < parts.length - 1 ? inC((u - part.sec + 0.17) / 0.17) : 0, off = closing ? inC((p.seconds - t < 0.22 ? 0.22 - (p.seconds - t) : 0) / 0.22) : 0, flood = i === 0 ? 1 : outC(u / 0.26);
  const lift = closing ? io((t - end - 0.1) / 0.4) : Math.max(out, i > 0 ? 1 - io((u - 0.06) / 0.3) : 1 - outC((t + 0.12) / 0.3)), arm = mix(9 + (u / part.sec) * 7 + Math.sin(turn / 57.3) * 0.35 + jit(9) * 0.04, -10, lift);
  const words = closing ? lines(p.close!.ja) : lines(part.ja), size = fit(words, 800, Math.min(230, Math.floor(318 / (1.16 * words.length))), faceOf(p, "dela")), roll = i === 0 && !closing ? 1 : spring(closing ? t - end : u, 15, 9);
  const small = faceOf(p, "dela") === faceOf({}, "dela") ? faceOf({}, "kaku") : faceOf(p, "dela"), label = lines(part.ja).join("").slice(0, 8), side = `SIDE ${wreck ? "B" : "A"}-${wreck ? 1 : i + 1}`;
  return (<Fill style={{ background: "#111", overflow: "hidden" }}>
    <Fill style={{ transform: `translate(${jit(1)}px, ${jit(2) + hit * 14}px) scale(${1.02 + hit * 0.035 + rage * (0.03 + 0.03 * pulse)}) rotate(${jit(3) * 0.03}deg)` }}>
      <Deck d={i > 0 ? was : d} turn={turn} pulse={pulse} />
      {i > 0 ? <Fill style={{ clipPath: `circle(${flood * 1900}px at ${C.x}px ${C.y}px)` }}><Deck d={d} turn={turn} pulse={pulse} /></Fill> : null}
      <div style={{ position: "absolute", left: 56, top: 128, width: 850, color: d.ink }}>
        <div style={{ font: "32px/1 TPlex", marginBottom: 18 }}>{closing ? p.close?.note || "END OF SIDE B" : `${side}${part.note ? `  ${part.note}` : ""}`}</div>
        {words.map((w, q) => <div key={q} style={{ overflow: "hidden", height: size * 1.16 }}><div style={{ font: `${size}px/1.12 ${faceOf(p, "dela")}`, letterSpacing: "-.035em", whiteSpace: "nowrap", transform: `translateY(${(1 - Math.min(1.03, roll)) * 110}%)` }}>{w}</div></div>)}
      </div>
      {/* the record: the picture itself, cut round, with grooves and a label */}
      <div style={{ ...at(C.x, C.y, D, D), transform: `translate(${-(out + off) * 1250}px, ${-(out + off) * 120 - (1 - drop) * 420}px) scale(${1.75 - 0.75 * drop})`, filter: out > 0.02 ? `blur(${out * 9}px)` : undefined }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", boxShadow: `${10 + (1 - drop) * 80}px ${16 + (1 - drop) * 130}px ${20 + (1 - drop) * 50}px rgba(0,0,0,.6)` }} />
        <div style={{ position: "absolute", inset: 0, borderRadius: "50%", overflow: "hidden", transform: `rotate(${turn}deg)` }}><Pic part={part} />
          <Fill style={{ background: "repeating-radial-gradient(circle, rgba(0,0,0,0) 0 5px, rgba(0,0,0,.18) 6px 7px)" }} />
          <div style={{ ...at(D / 2, D / 2, 284, 284), borderRadius: "50%", background: d.paper, color: d.type, boxShadow: "0 3px 10px rgba(0,0,0,.5), inset 0 0 0 9px rgba(255,255,255,.14)", textAlign: "center" }}>
            <div style={{ marginTop: 42, font: `${Math.min(62, Math.floor(220 / Math.max(1, ems(label, small))))}px/1.1 ${small}`, whiteSpace: "nowrap" }}>{label}</div>
            <div style={{ position: "absolute", top: 176, width: "100%", font: "20px/1.35 TPlex" }}>{side}<br />{wreck ? "45" : "33⅓"} RPM</div>
            <div style={{ ...at(142, 142, 30, 30), borderRadius: "50%", background: "radial-gradient(circle at 35% 30%, #fff, #a9adb4 45%, #5b5e64)", boxShadow: "0 0 0 5px rgba(0,0,0,.3)" }} />
          </div></div>
        {/* the light on the grooves stays where the lamp is */}
        <div style={{ position: "absolute", inset: 8, borderRadius: "50%", mixBlendMode: "screen", opacity: 0.5, background: "conic-gradient(from 300deg, transparent 0deg, rgba(255,255,255,.5) 16deg, rgba(255,255,255,.08) 26deg, rgba(255,255,255,.32) 34deg, transparent 56deg, transparent 180deg, rgba(255,255,255,.34) 198deg, transparent 224deg)" }} />
      </div>
      {hit > 0.02 ? <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}>{range(26).map((q) => { const a = R(q + i * 9) * 6.283, v = 480 + (300 + 620 * R(q + 40)) * (1 - Math.exp(-u * 5)), r = 5 + 13 * R(q + 3); return <circle key={q} cx={C.x + Math.cos(a) * v} cy={C.y + Math.sin(a) * v} r={r * hit ** 0.4} fill={d.paper} />; })}</svg> : null}
      {/* the arm, over everything */}
      <svg width={W} height={H} style={{ position: "absolute", overflow: "visible" }}><circle cx={ARM.x} cy={ARM.y + 10} r="92" fill="rgba(0,0,0,.3)" /><circle cx={ARM.x} cy={ARM.y} r="88" fill="#c9cdd3" /><circle cx={ARM.x} cy={ARM.y} r="58" fill="#8e949d" />
        <g transform={`rotate(${arm} ${ARM.x} ${ARM.y}) translate(${lift * 6} ${-lift * 14})`}><path d={`M${ARM.x} ${ARM.y - 130}V${ARM.y + 470}L${ARM.x - 74} ${ARM.y + 640}`} stroke="rgba(0,0,0,.28)" strokeWidth="24" fill="none" strokeLinejoin="round" transform={`translate(${12 + lift * 26} ${14 + lift * 30})`} /><rect x={ARM.x - 34} y={ARM.y - 190} width="68" height="92" rx="12" fill="#3a3d43" /><path d={`M${ARM.x} ${ARM.y - 130}V${ARM.y + 470}L${ARM.x - 74} ${ARM.y + 640}`} stroke="#dfe3e8" strokeWidth="21" fill="none" strokeLinejoin="round" /><path d={`M${ARM.x - 5} ${ARM.y - 120}V${ARM.y + 468}`} stroke="#fff" strokeWidth="5" fill="none" /><g transform={`translate(${ARM.x - 78} ${ARM.y + 650}) rotate(24)`}><rect x="-31" y="-26" width="62" height="118" rx="9" fill="#202227" /><rect x="-20" y="40" width="40" height="42" rx="4" fill={d.paper} /></g></g></svg>
    </Fill>
  </Fill>);
};
