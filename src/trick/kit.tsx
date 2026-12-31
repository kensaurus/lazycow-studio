/**
 * FILE: src/trick/kit.tsx
 * PURPOSE: What the sets of a trick film share: the shape of its props, time helpers, words that fit their place, and
 *          pictures that a render and the page's live rough both can show.
 * OVERVIEW: A set is a component of its props and `t`, the second of the film. It uses no hook of Remotion, so the console
 *           draws the very same set in the page (preview.tsx). A picture is asked for with <Pic>; who draws it is said once,
 *           around the film (MediaCtx): Remotion's frame-exact video in a render, a plain <img> in the page.
 * NOTES: Nothing here may depend on the clock or Math.random: a frame is drawn from its time alone.
 */
import React from "react";
import { lineEm } from "../../shared/letters.mjs";

export type Part = { src: string; video?: boolean; ja: string; note?: string; from: number; sec: number; spot?: [number, number]; last?: boolean; box?: [number, number, number, number]; cut?: [number, number][] };
/** The film's own type and places, drawn with a seed (py/studio/mix.py); without one, the set's usual ones. */
export type Mixed = { face?: string; place?: string; frame?: string; craft?: string; tilts?: number[] };
const TYPE: Record<string, string> = { dela: "TDela, TMaru", maru: "TMaru", kaku: "TKaku", min: "TMin", old: "TOld", kaisei: "TKaisei", klee: "TKlee" };
export const faceOf = (p: { mix?: Mixed }, usual: string) => TYPE[p.mix?.face || ""] || TYPE[usual];
/** How far part i leans, in degrees: up to `most` either way, or `usual` without a mix. */
export const leanOf = (p: { mix?: Mixed }, i: number, usual: number, most = 3) => { const s = p.mix?.tilts; return s?.length ? +(s[Math.max(0, i) % s.length] * most).toFixed(2) : usual; };

export type TrickProps = {
  is: string; look: number; lang?: string; way?: "in" | "out"; beat: number; seconds: number;
  open?: { ja: string; note?: string; sec: number } | null; close?: { ja: string; note?: string; from: number; sec: number } | null;
  mix?: Mixed; parts: Part[]; music?: { src: string; volume: number; start: number } | null; effects?: string | null;
};
export type SetProps = TrickProps & { t: number };

export const W = 1080, H = 1920;
export const cl = (x: number, a = 0, b = 1) => Math.max(a, Math.min(b, x));
export const mix = (a: number, b: number, k: number) => a + (b - a) * k;
export const io = (x: number) => { const u = cl(x); return u < 0.5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2; };
export const outC = (x: number) => 1 - (1 - cl(x)) ** 3;
export const inC = (x: number) => cl(x) ** 3;
/** 0 to 1 with one swing past the end, as a thing that lands. s: seconds since it began. */
export const spring = (s: number, stiff = 15, damp = 7) => (s <= 0 ? 0 : 1 - Math.exp(-damp * s) * (Math.cos(stiff * s) + (damp / stiff) * Math.sin(stiff * s)));
export const R = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
export const range = (n: number) => Array.from({ length: n }, (_, i) => i);

export const FACES: [string, string, string?][] = [["TDela", "DelaGothicOne-Regular.ttf"], ["TMaru", "ZenMaruGothic-Bold.ttf"], ["TKaku", "ZenKakuGothicNew-Bold.ttf"], ["TMin", "ShipporiMincho-Bold.ttf"],
  ["TMinM", "ShipporiMincho-Medium.ttf"], ["TKlee", "KleeOne-SemiBold.ttf"], ["TBarlow", "BarlowCondensed-SemiBold.ttf"], ["TPlex", "IBMPlexMono-Medium.ttf"], ["TOld", "ZenOldMincho-Bold.ttf"], ["TKaisei", "KaiseiDecol-Bold.ttf"]];

export type Asked = { part: Part; style?: React.CSSProperties };
export const MediaCtx = React.createContext<(p: Asked) => React.ReactNode>(() => null);
/** The picture of a part, filling its box. */
export const Pic: React.FC<Asked> = (p) => <>{React.useContext(MediaCtx)(p)}</>;

/* The measured widths of a typeface (shared/letters.mjs); the lighter mincho is as wide as its bold to two hundredths. */
const WIDE: Record<string, string> = { TDela: "dela", TMaru: "zenmaru", TKaku: "zenkaku", TMin: "shippori", TMinM: "shippori", TOld: "zenold", TKaisei: "kaisei", TKlee: "klee" };
/** How wide a line is in ems when it is set in `type`: a kana or kanji is one, a Latin letter as wide as it is in that face. */
export const ems = (s: string, type: string) => lineEm(WIDE[type.split(",")[0]], s, (c) => (/[、。，．・「」（）]/.test(c) ? 0.8 : 1));
export const lines = (s?: string) => String(s || "").replace(/\*/g, "").split("\n").map((x) => x.trim()).filter(Boolean);
/** The size at which every line stands on one row of `wide` pixels in the typeface it is set in, never over `most`. */
export const fit = (rows: string[], wide: number, most: number, type: string) => Math.min(most, Math.floor(wide / Math.max(1, ...rows.map((r) => ems(r, type)))));

/** The part that runs at t: its number and the seconds since it began; -1 before the first. */
export const nowOf = (parts: Part[], t: number) => { let i = -1; parts.forEach((p, k) => { if (t + 1e-4 >= p.from) i = k; }); return { i, u: i < 0 ? t : t - parts[i].from }; };
export const Fill: React.FC<{ style?: React.CSSProperties; children?: React.ReactNode }> = ({ style, children }) => <div style={{ position: "absolute", inset: 0, ...style }}>{children}</div>;
/** A box by its middle. */
export const at = (x: number, y: number, w: number, h: number): React.CSSProperties => ({ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h });
