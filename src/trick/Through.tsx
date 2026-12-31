/**
 * FILE: src/trick/Through.tsx
 * PURPOSE: Printed pictures lie one behind the other. Each tears open at a spot of its own and the eye falls through the
 *          hole into the next; or the other way round, from the smallest thing out to the widest view.
 * OVERVIEW: depth(t) says where the eye is: a whole number is a picture seen straight on, a fraction is on the way through its
 *           hole. The hole is ragged paper: a white torn rim, its shadow on the picture behind, scraps in the air.
 * NOTES: Shapes are worked out in the frame's own pixels, never by scaling an element, so a rim is sharp at any depth.
 *        Every picture is drawn SPAN times as large as the frame, so it still fills it while the hole's rim leaves.
 */
import React from "react";
import { Fill, H, Pic, R, W, cl, faceOf, fit, inC, io, leanOf, lines, mix, nowOf, range, spring, type SetProps } from "./kit";

type Look = { tape: string; ink: string; rim: string };
export const LOOKS: Look[] = [{ tape: "#f2c230", ink: "#1d1710", rim: "#fffaf0" }, { tape: "#28407e", ink: "#ffffff", rim: "#f7f8fb" }, { tape: "#c4452c", ink: "#fff8ef", rim: "#fff6ea" }];
const S = 0.17, SPAN = 1.24, HOLE = 1.1; // the next picture's size inside this one; how far pictures reach past the frame; the hole round it
export const TEAR = 0.62; // seconds before the change in which it tears and is flown through

/** A ragged closed line round (cx, cy): half sizes w and h, `rough` as a share of them. The same seed is the same tear. */
const torn = (cx: number, cy: number, w: number, h: number, seed: number, rough: number, grow = 1) => {
  const n = 92, pts = range(n).map((i) => {
    const a = (i / n) * 6.2832, c = Math.cos(a), s = Math.sin(a), q = 1 / Math.max(Math.abs(c) ** 5 + Math.abs(s) ** 5, 0.0001) ** 0.2; // nearly a rectangle, with round corners
    const j = 1 + rough * (R(i + seed * 97) - 0.35) + rough * 1.6 * (R(Math.floor(i / 7) + seed * 13) - 0.4);
    return [cx + c * q * w * j * grow, cy + s * q * h * j * grow];
  });
  return `M${pts.map((p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join("L")}Z`;
};

export const Through: React.FC<SetProps> = (p) => {
  const k = LOOKS[p.look % LOOKS.length], { t, parts } = p, n = parts.length, back = p.way === "out", { i: ii, u } = nowOf(parts, t), i = Math.max(0, ii), part = parts[i], left = part.sec - u;
  const more = i < n - 1, go = more ? cl(1 - left / TEAR) : 0;
  // in: this picture is on top and the next lies behind it. out: this one lies behind the next, which has the hole.
  const top = back ? i + 1 : i, under = back ? i : i + 1, f = back ? 1 - io(go) : go < 0.3 ? 0 : inC((go - 0.3) / 0.7) * 0.35 + io((go - 0.3) / 0.7) * 0.65;
  const drift = 1 + 0.035 * cl(u / part.sec) * (back ? -1 : 1) + (back ? 0.05 : 0), moving = go > 0;
  const spot = parts[back ? Math.min(n - 1, top) : i]?.spot || [0.5, 0.45], cx = mix(W * 0.18, W * 0.82, spot[0]), cy = mix(H * 0.16, H * 0.8, spot[1]);
  // the point that stays still while the eye goes from the whole of `top` to the whole of `under`
  const fx = (cx - (S * W) / 2) / (1 - S), fy = (cy - (S * H) / 2) / (1 - S), z = (1 / S) ** f;
  const box = (scale: number, ox: number, oy: number): React.CSSProperties => ({ position: "absolute", left: ox - (W * SPAN * scale) / 2, top: oy - (H * SPAN * scale) / 2, width: W * SPAN * scale, height: H * SPAN * scale });
  const pt = (x: number, y: number) => [fx + (x - fx) * z, fy + (y - fy) * z];
  const [tx, ty] = pt(W / 2, H / 2), [hx, hy] = pt(cx, cy), rip = back ? 1 - cl((go - 0.86) / 0.14) : spring(go * TEAR * 1.6, 17, 11), hw = (S * W * HOLE * z) / 2 * rip, hh = (S * H * HOLE * z) / 2 * rip;
  const one = !moving && !back ? i : back && !moving ? i : null, blur = moving ? 7 * Math.sin(Math.PI * cl(f)) : 0;
  const words = lines(part.ja), size = fit(words, 820 - Math.max(0, words.length - 1) * 46, 132, faceOf(p, "kaku")), say = i === 0 && u < 0.4 && !p.open ? 1 : spring(u - 0.05, 13, 9), off = more ? cl((0.72 - left) / 0.12) : 0;
  // where the strips are stuck: low, high, or low against the right edge (clear of the buttons an app lays there)
  const type = faceOf(p, "kaku"), place = p.mix?.place, right = place === "lowright";
  const seed = top * 7 + p.look, hole = torn(hx, hy, hw, hh, seed, 0.055), rim = torn(hx, hy, hw, hh, seed + 3, 0.075, 1.055 + 0.05 / Math.max(1, z * 0.6));
  return (<Fill style={{ background: "#0c0b0a", overflow: "hidden" }}>
    {one !== null ? <Fill style={{ transform: `scale(${drift})` }}><div style={box(1, W / 2, H / 2)}><Pic part={parts[one]} /></div></Fill> : <>
      <div style={{ ...box(S * z, hx, hy) }}><Pic part={parts[under]} style={{ transform: back ? `scale(${drift})` : undefined }} /></div>
      {/* the shadow of the torn picture on the one behind it */}
      <svg width={W} height={H} style={{ position: "absolute", filter: `blur(${Math.min(34, 6 * z)}px)` }}><path d={`M-400 -400H1480V2320H-400Z${hole}`} fillRule="evenodd" fill="rgba(0,0,0,.62)" transform={`translate(${5 * Math.min(4, z)} ${8 * Math.min(4, z)})`} /></svg>
      <Fill style={{ clipPath: `path(evenodd, "M0 0H${W}V${H}H0Z${rim}")`, filter: blur > 0.4 ? `blur(${blur}px)` : undefined }}><div style={{ ...box(z, tx, ty) }}><Pic part={parts[top]} style={{ transform: back ? undefined : `scale(${drift})` }} /></div></Fill>
      <svg width={W} height={H} style={{ position: "absolute" }}><path d={`${rim}${hole}`} fillRule="evenodd" fill={k.rim} /><path d={hole} fill="none" stroke="rgba(120,100,80,.35)" strokeWidth={Math.min(5, 1 + z * 0.5)} /></svg>
      {!back && go > 0.02 ? <svg width={W} height={H} style={{ position: "absolute" }}>{range(16).map((q) => { const a = R(q + seed) * 6.283, s = go * TEAR, d = (90 + 900 * R(q + 5)) * s * 2.4, r = 9 + 26 * R(q + 8); return <path key={q} d={`M${-r} ${-r * 0.5}L${r * 0.7} ${-r * 0.8}L${r} ${r * 0.4}L${-r * 0.3} ${r * 0.7}Z`} fill={k.rim} transform={`translate(${hx + Math.cos(a) * (hw + d)} ${hy + Math.sin(a) * (hh + d) + 500 * s * s}) rotate(${a * 57 + s * 700})`} />; })}</svg> : null}
    </>}
    {/* the words on strips of tape, put on by hand */}
    {words.length ? <div style={{ position: "absolute", ...(right ? { right: 140, display: "grid", justifyItems: "end" } : { left: 70 }), top: place === "high" ? 330 : 1290 - words.length * size * 0.62, transform: `translateX(${((1 - say) * -1100 - off * 1200) * (right ? -1 : 1)}px) rotate(${leanOf(p, i, -2.6, 3.2)}deg)`, transformOrigin: right ? "100% 50%" : "0 50%" }}>
      {part.note ? <div style={{ display: "inline-block", background: k.ink, color: k.tape === "#28407e" ? "#28407e" : "#fff", ...(k.ink === "#ffffff" || k.ink === "#fff8ef" ? { background: "#17130f", color: "#fff" } : {}), font: "46px/1 TKaku", padding: "14px 24px 17px", marginBottom: 10 }}>{part.note}</div> : null}
      {words.map((w, q) => <div key={q} style={{ width: "max-content", background: k.tape, color: k.ink, font: `${size}px/1.06 ${type}`, padding: "14px 34px 22px", marginTop: q ? 8 : 0, [right ? "marginRight" : "marginLeft"]: q * 46, letterSpacing: "-.01em", whiteSpace: "nowrap", clipPath: "polygon(0 6%, 1.2% 0, 99% 3%, 100% 34%, 98.8% 62%, 100% 97%, 1% 100%, 0 70%, 1.1% 40%)", boxShadow: "0 10px 20px rgba(0,0,0,.3)" }}>{w}</div>)}</div> : null}
  </Fill>);
};
