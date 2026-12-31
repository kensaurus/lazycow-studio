/**
 * FILE: src/trick/Board.tsx
 * PURPOSE: A roadside board with turning columns: the same view on every face, each turn another day.
 * OVERVIEW: N columns, each a strip of the picture. At a change they turn one after the other, as such boards do; between
 *           changes the picture stands whole. The film opens and closes with the days mixed, column by column.
 */
import React from "react";
import { Fill, H, Pic, W, cl, faceOf, fit, io, lines, nowOf, range, spring, type Part, type SetProps } from "./kit";

type Look = { rail: string; ink: string; mark: string; back: string };
export const LOOKS: Look[] = [{ rail: "#14171c", ink: "#ffffff", mark: "#ffcf33", back: "#0b0d10" }, { rail: "#efe9dc", ink: "#ffffff", mark: "#ff5b3a", back: "#cfc7b6" }, { rail: "#8b3a22", ink: "#fff6e8", mark: "#ffd9a0", back: "#4e1f12" }];
const N = 6, CW = W / N, TURN = 0.42, LAG = 0.055;

/** One column: the strip of `now` turning away while the strip of `next` turns in. */
const Column: React.FC<{ c: number; now: Part; next: Part | null; k: number }> = ({ c, now, next, k }) => {
  const e = io(k), face = (part: Part, deg: number, light: number) => (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", transform: `translateZ(${-CW / 2}px) rotateY(${deg}deg) translateZ(${CW / 2}px)`, backfaceVisibility: "hidden", background: "#111" }}>
      <div style={{ position: "absolute", left: -c * CW, top: 0, width: W, height: H }}><Pic part={part} /></div>
      <Fill style={{ background: `linear-gradient(90deg, rgba(255,255,255,.10), transparent 12%, transparent 88%, rgba(0,0,0,.34))` }} /><Fill style={{ background: `rgba(0,0,0,${light})` }} />
    </div>);
  return (<div style={{ position: "absolute", left: c * CW, top: 0, width: CW, height: H, perspective: 1500 }}><div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d" }}>{e < 1 || !next ? face(now, -90 * e, 0.7 * e) : null}{next && e > 0 ? face(next, 90 - 90 * e, 0.7 * (1 - e)) : null}</div></div>);
};

export const Board: React.FC<SetProps> = (p) => {
  const k = LOOKS[p.look % LOOKS.length], { t, parts } = p, n = parts.length, { i, u } = nowOf(parts, t), closing = !!p.close && t >= p.close.from, since = closing ? t - p.close!.from : u;
  const mixed = (c: number, step: number) => (((c + step) % n) + n) % n;
  /* which picture column c showed before, and which it turns to now */
  const col = (c: number) => {
    if (closing) { const b = Math.floor(since / (p.beat * 2)), s = since - b * p.beat * 2; return { from: b === 0 ? n - 1 : mixed(c, b - 1), to: mixed(c, b), k: cl((s - c * LAG * 0.5) / TURN) }; }
    if (i < 0) { const b = Math.floor(t / p.beat), s = t - b * p.beat; return b === 0 ? { from: mixed(c, 0), to: mixed(c, 0), k: 0 } : { from: mixed(c, b - 1), to: mixed(c, b), k: cl((s - ((c * 5) % N) * 0.02) / 0.34) }; }
    const was = i > 0 ? i - 1 : p.open ? mixed(c, Math.floor((p.open.sec - 0.001) / p.beat)) : 0;
    return { from: was, to: i, k: i === 0 && !p.open ? 1 : cl((u - c * LAG) / TURN) };
  };
  const words = i < 0 ? lines(p.open?.ja) : closing ? lines(p.close?.ja) : lines(parts[i].ja), big = i < 0 || closing, note = big ? (closing ? p.close?.note : p.open?.note) : parts[i].note;
  const size = fit(words, 940, big ? 200 : 210, faceOf(p, "kaku")), wait = i < 0 ? 0 : 0.3, up = i < 0 ? 1 : spring(since - wait, 12, 9), gone = !big && i >= 0 ? cl((0.12 - (parts[i].sec - u)) / 0.12) : 0;
  const place = p.mix?.place, spot: React.CSSProperties = big ? { top: 720 } : place === "high" ? { top: 250 } : place === "middle" ? { top: 800 } : { bottom: 470 };
  return (<Fill style={{ background: k.back, overflow: "hidden" }}>
    {range(N).map((c) => { const q = col(c), same = q.from === q.to; return <Column key={c} c={c} now={parts[same ? q.to : q.from]} next={same ? null : parts[q.to]} k={same ? 0 : q.k} />; })}
    {/* the seams, always there, and the rails that hold the columns */}
    <svg width={W} height={H} style={{ position: "absolute" }}>{range(N + 1).map((c) => <path key={c} d={`M${c * CW} 0V${H}`} stroke={k.back} strokeWidth="7" />)}<rect x="0" y="0" width={W} height="34" fill={k.rail} /><rect x="0" y={H - 34} width={W} height="34" fill={k.rail} />{range(N).map((c) => <g key={c}><circle cx={(c + 0.5) * CW} cy="17" r="8" fill={k.back} /><circle cx={(c + 0.5) * CW} cy={H - 17} r="8" fill={k.back} /></g>)}</svg>
    <Fill style={{ background: big || place === "middle" ? "linear-gradient(180deg, rgba(0,0,0,.18), rgba(0,0,0,.46) 38%, rgba(0,0,0,.46) 62%, rgba(0,0,0,.12))" : place === "high" ? "linear-gradient(180deg, rgba(0,0,0,.3), rgba(0,0,0,.5) 24%, transparent 46%)" : "linear-gradient(180deg, transparent 50%, rgba(0,0,0,.5) 74%, rgba(0,0,0,.18))" }} />
    <div style={{ position: "absolute", left: 66, right: 66, ...spot, color: k.ink, overflow: "hidden", paddingBottom: 14 }}>
      {note ? <div style={{ display: "inline-block", font: "54px/1 TBarlow, TKaku", letterSpacing: ".04em", background: k.mark, color: "#14110d", padding: "12px 20px 14px", marginBottom: 20, opacity: up > 0.4 ? 1 - gone : 0 }}>{note}</div> : null}
      {words.map((w, q) => <div key={q} style={{ overflow: "hidden", height: size * 1.24 }}><div style={{ font: `${size}px/1.2 ${faceOf(p, "kaku")}`, letterSpacing: "-.03em", whiteSpace: "nowrap", transform: `translateY(${(1 - Math.min(1.02, up)) * 120 + gone * 120}%)`, textShadow: "0 4px 26px rgba(0,0,0,.5)" }}>{w}</div></div>)}
    </div>
  </Fill>);
};
