/**
 * FILE: src/ProductPreview.tsx
 * PURPOSE: An app's video from its release kit (docs/product-kit.md). A film (py/studio/film.py) is drawn by Film.tsx; an App
 *          Store preview is drawn here: the app's own screens and recordings full screen, slow pans and push-ins, captions
 *          from the changelog over them, and the app's name and button over the last one.
 * OVERVIEW: Every number comes from the timeline py/studio/product.py plans (props): scene frames, sizes, captions,
 *           colours. This file only draws, and loads the fonts for both.
 * DEPENDENCIES: remotion (Img, OffthreadVideo, Freeze, staticFile, delayRender), public/fonts (OFL), the kit's files
 *               under product-kits/<name>/files (a link py/studio/product.py makes in the Remotion public folder)
 * USAGE: composition "ProductPreview" (src/Root.tsx); size, fps and length come from props.preset and
 *        props.durationInFrames, and py/studio/product.py checks the rendered file against shared/product-presets.json.
 * NOTES: App Store presets (frame "none") show the app itself full screen with text over it, as App Review Guideline
 *        2.3.4 asks: no drawn device, no store artwork, no card of its own. Nothing from a kit is run: its pictures and
 *        recordings are shown, its font file is loaded under the name "KitBrand", its colours were checked by Python.
 */
import React, { useEffect, useState } from "react";
import { Film, type FilmProps } from "./Film";
import { AbsoluteFill, Easing, Freeze, Img, OffthreadVideo, Sequence, cancelRender, continueRender, delayRender, interpolate, staticFile, useCurrentFrame } from "remotion";

export type PvScene = {
  kind: "screen" | "recording"; id: string; surface: string; src: string; w: number; h: number; focus: { x: number; y: number };
  caption: string; from: number; dur: number; clipFrames?: number;
};
export type PvFace = { family: string; src: string; weight: string; style: string };
export type ProductProps = {
  preset: { id: string; label: string; width: number; height: number; fps: number; frame: "none" | "device"; orientation: "portrait" | "landscape" | "square"; store: string };
  durationInFrames: number; seconds: number; overlap: number;
  app: { name: string; tagline: string; host: string; version: string; cta: string; stores: string[] };
  brand: { background: string; text: string; primary: string; accent: string; onAccent: string; family: string };
  fonts: PvFace[]; logo: string | null;
  labels: { before: string; after: string; news: string };
  scenes: PvScene[];  // an App Store preview's screens; a film is drawn from film.shots
  end: { from: number; dur: number; kind: "card" | "overlay" };
  warnings?: string[];
  film?: FilmProps | null;  // the storyboard of a film (py/studio/film.py); without one, the plain walk through the screens (App Store)
};

export const emptyProduct: ProductProps = {
  preset: { id: "social-9x16", label: "Social 9:16", width: 1080, height: 1920, fps: 30, frame: "device", orientation: "portrait", store: "social" },
  durationInFrames: 90, seconds: 3, overlap: 15,
  app: { name: "Your app", tagline: "", host: "", version: "", cta: "Get it", stores: [] },
  brand: { background: "#0d0f14", text: "#f5f6f8", primary: "#7c9cff", accent: "#7c9cff", onAccent: "#111111", family: "DM Sans" },
  fonts: [], logo: null, labels: { before: "Before", after: "Now", news: "What's new" },
  scenes: [], end: { from: 0, dur: 90, kind: "overlay" },
};

const CLAMP = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EASE = Easing.bezier(0.22, 1, 0.36, 1);       // arrivals: fast in, long settle
const ease = (f: number, a: number, b: number, from = 0, to = 1, e = EASE) => interpolate(f, [a, b], [from, to], { ...CLAMP, easing: e });

/* ---------- colour helpers: everything is mixed from the kit's four colours ---------- */
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, t: number) => {
  const [x, y] = [rgb(a), rgb(b)];
  return `rgb(${x.map((v, i) => Math.round(v + (y[i] - v) * t)).join(",")})`;
};
const alpha = (hex: string, a: number) => `rgba(${rgb(hex).join(",")},${a})`;
const lum = (hex: string) => { const [r, g, b] = rgb(hex); return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255; };

/* ---------- fonts: the kit's own (as "KitBrand") or a bundled face, with DM Sans and Zen Kaku Gothic New behind it ---------- */
const loaded = new Map<string, Promise<void>>();
const useFaces = (faces: PvFace[]) => {
  const [handle] = useState(() => delayRender("product fonts"));
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = (f: PvFace) => {
      const key = `${f.family}|${f.src}|${f.weight}`;
      if (!loaded.has(key)) {
        const face = new FontFace(f.family, `url(${staticFile(f.src)})`, { weight: f.weight, style: f.style });
        // A kit's font that will not load falls back to the bundled faces: the render goes on.
        loaded.set(key, face.load().then((x) => { (document.fonts as unknown as { add: (y: FontFace) => void }).add(x); }, (err) => { console.warn(`font ${f.family}: ${err}`); }));
      }
      return loaded.get(key)!;
    };
    Promise.all(faces.map(load)).then(() => { setReady(true); continueRender(handle); }).catch((err) => cancelRender(err));
  }, [handle, faces]);
  return ready;
};

/* ---------- the screen's contents: a still that pans to its focus and pushes in, or a recording ---------- */
const Still: React.FC<{ src: string; w: number; h: number; sw: number; sh: number; focus: { x: number; y: number }; f: number; dur: number }> = ({ src, w, h, sw, sh, focus, f, dur }) => {
  // Cover the screen; a picture taller than the screen (a long page) scrolls from its top toward the focus.
  const k = Math.max(sw / w, sh / h);
  const cw = w * k, ch = h * k;
  const t = ease(f, 0, dur, 0, 1, Easing.inOut(Easing.cubic));
  const overY = Math.max(0, ch - sh), overX = Math.max(0, cw - sw);
  const tall = overY > sh * 0.25;
  const y = tall ? -overY * Math.min(1, focus.y * 1.1) * t : -overY * focus.y;
  const x = -overX * focus.x;
  const push = 1 + 0.045 * t;
  const ox = (focus.x * sw).toFixed(1), oy = (tall ? sh * 0.5 : focus.y * sh).toFixed(1);
  return (
    <div style={{ position: "absolute", inset: 0, transform: `scale(${push})`, transformOrigin: `${ox}px ${oy}px` }}>
      <Img src={staticFile(src)} style={{ position: "absolute", left: x, top: y, width: cw, height: ch, display: "block" }} />
    </div>
  );
};

const Clip: React.FC<{ src: string; clipFrames: number; f: number; dur: number }> = ({ src, clipFrames, f, dur }) => {
  const push = 1 + 0.025 * ease(f, 0, dur, 0, 1, Easing.inOut(Easing.cubic));
  const video = <OffthreadVideo src={staticFile(src)} muted style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />;
  return (
    <div style={{ position: "absolute", inset: 0, transform: `scale(${push})` }}>
      {f < clipFrames ? video : <Freeze frame={Math.max(0, clipFrames - 1)}>{video}</Freeze>}
    </div>
  );
};

/* ---------- words: each word rises into place, a short beat after the one before ---------- */
const Words: React.FC<{ text: string; f: number; delay: number; size: number; color: string; family: string }> = ({ text, f, delay, size, color, family }) => {
  const words = /\s/.test(text) ? text.split(/(\s+)/) : [...text];  // a line with no spaces (Japanese) arrives a character at a time
  let n = 0;
  return (
    <div style={{ fontFamily: `"${family}", "DM Sans", "Zen Kaku Gothic New", sans-serif`, fontSize: size, fontWeight: 720, lineHeight: 1.12, color,
      letterSpacing: "-0.02em", textAlign: "center", textWrap: "balance" } as React.CSSProperties}>
      {words.map((w, i) => {
        if (/^\s+$/.test(w)) return <span key={i}>{w}</span>;
        const k = n++;
        const t = ease(f, delay + k * 2.2, delay + k * 2.2 + 16);
        return <span key={i} style={{ display: "inline-block", opacity: t, transform: `translateY(${(1 - t) * size * 0.42}px)`, filter: `blur(${(1 - t) * 6}px)` }}>{w}</span>;
      })}
    </div>
  );
};

/* The words on a soft dark glass over the app's own top, so they read on any screen. */
const Caption: React.FC<{ sc: PvScene; p: ProductProps; f: number; out: number }> = ({ sc, p, f, out }) => {
  if (!sc.caption && !sc.surface) return null;
  const { width: W, height: H } = p.preset, s = W * 0.054;
  return (
    <div style={{ position: "absolute", left: W * 0.07, top: H * 0.06, width: W * 0.86, display: "flex", flexDirection: "column", justifyContent: "center", alignItems: "center", minHeight: 0, opacity: out }}>
      <div style={{ padding: `${s * 0.5}px ${s * 0.62}px`, borderRadius: s * 0.55, background: "rgba(8,9,12,0.8)", backdropFilter: "blur(18px) saturate(1.2)",
        boxShadow: "0 10px 40px rgba(0,0,0,0.28)", opacity: ease(f, 0, 10), maxWidth: W * 0.86 }}>
        <div style={{ display: "grid", gap: s * 0.32, justifyItems: "center" }}>
          {sc.surface ? (
            <div style={{ fontFamily: `"${p.brand.family}", "DM Sans", sans-serif`, fontSize: s * 0.34, fontWeight: 700, letterSpacing: "0.16em", textTransform: "uppercase",
              color: "#ffffff", opacity: ease(f, 4, 16) * 0.92 }}>{sc.surface}</div>
          ) : null}
          {sc.caption ? <Words text={sc.caption} f={f} delay={8} size={s} color="#ffffff" family={p.brand.family} /> : null}
        </div>
      </div>
    </div>
  );
};

/* ---------- one scene: the app full screen with its words ---------- */
const Scene: React.FC<{ sc: PvScene; p: ProductProps }> = ({ sc, p }) => {
  const f = useCurrentFrame();
  const ov = p.overlap;
  return (
    <AbsoluteFill style={{ opacity: ease(f, 0, ov + 6) }}>
      {sc.kind === "recording" ? <Clip src={sc.src} clipFrames={sc.clipFrames || sc.dur} f={f} dur={sc.dur} />
        : <Still src={sc.src} w={sc.w} h={sc.h} sw={p.preset.width} sh={p.preset.height} focus={sc.focus} f={f} dur={sc.dur} />}
      <AbsoluteFill style={{ background: "linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 26%)" }} />
      <Caption sc={sc} p={p} f={f} out={1 - ease(f, sc.dur - ov - 4, sc.dur - 2)} />
    </AbsoluteFill>
  );
};

/* ---------- the background: the brand colour with two slow glows, the same under every scene ---------- */
const Backdrop: React.FC<{ p: ProductProps }> = ({ p }) => {
  const f = useCurrentFrame();
  const { width: W, height: H } = p.preset;
  const t = f / Math.max(1, p.durationInFrames);
  const b = p.brand;
  const a = { x: 22 + 10 * Math.sin(t * Math.PI * 2), y: 12 + 6 * Math.cos(t * Math.PI * 2) };
  const c = { x: 80 - 8 * Math.sin(t * Math.PI * 2 + 1), y: 88 - 6 * Math.cos(t * Math.PI * 2 + 1) };
  const dark = lum(b.background) < 0.5;
  return (
    <AbsoluteFill style={{ background: b.background }}>
      <AbsoluteFill style={{ background: `radial-gradient(${Math.max(W, H) * 0.62}px circle at ${a.x}% ${a.y}%, ${alpha(b.accent, dark ? 0.34 : 0.22)} 0%, transparent 70%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(${Math.max(W, H) * 0.7}px circle at ${c.x}% ${c.y}%, ${alpha(b.primary, dark ? 0.24 : 0.16)} 0%, transparent 72%)` }} />
      <AbsoluteFill style={{ background: `radial-gradient(130% 90% at 50% 45%, transparent 55%, ${mix(b.background, "#000000", dark ? 0.55 : 0.12)} 100%)`, opacity: 0.7 }} />
    </AbsoluteFill>
  );
};

/* ---------- the end: the last screen stays, with the app's name and call to action over its lower part ---------- */
const EndOverlay: React.FC<{ p: ProductProps; last: PvScene | undefined; unit: number }> = ({ p, last, unit }) => {
  const f = useCurrentFrame();
  const t = ease(f, p.overlap, p.overlap + 18);
  const { width: W, height: H } = p.preset;
  const fam = p.brand.family;
  return (
    <AbsoluteFill>
      {last ? (last.kind === "recording"
        ? <Freeze frame={Math.max(0, Math.min(last.clipFrames || last.dur, last.dur) - 1)}><OffthreadVideo src={staticFile(last.src)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></Freeze>
        : <Still src={last.src} w={last.w} h={last.h} sw={W} sh={H} focus={last.focus} f={last.dur} dur={last.dur} />) : null}
      <AbsoluteFill style={{ background: `linear-gradient(180deg, rgba(0,0,0,0) 48%, rgba(0,0,0,${0.66 * t}) 100%)` }} />
      <div style={{ position: "absolute", left: W * 0.08, right: W * 0.08, bottom: H * 0.075, display: "grid", justifyItems: "center", gap: unit * 0.5, opacity: t,
        transform: `translateY(${(1 - t) * unit}px)` }}>
        <div style={{ fontFamily: `"${fam}", "DM Sans", sans-serif`, fontSize: unit * 1.5, fontWeight: 760, color: "#fff", letterSpacing: "-0.02em", textAlign: "center" }}>{p.app.name}</div>
        {p.app.cta ? <div style={{ padding: `${unit * 0.36}px ${unit}px`, borderRadius: 999, background: p.brand.accent, color: p.brand.onAccent, fontFamily: `"${fam}", "DM Sans", sans-serif`,
          fontSize: unit * 0.66, fontWeight: 700 }}>{p.app.cta}</div> : null}
      </div>
    </AbsoluteFill>
  );
};

export const ProductPreview: React.FC<ProductProps> = (props) => {
  const p = { ...emptyProduct, ...props };
  const ready = useFaces(p.fonts);
  const unit = Math.min(p.preset.width, p.preset.height) / 27;  // the end's type and spacing unit
  const last = p.scenes[p.scenes.length - 1];
  // A film measures its words to fit them, so it waits for its fonts.
  if (p.film) return ready ? <Film p={p} film={p.film} /> : null;
  return (
    <AbsoluteFill style={{ background: p.brand.background, overflow: "hidden" }}>
      <Backdrop p={p} />
      {p.scenes.map((sc, i) => (
        <Sequence key={sc.id + i} from={sc.from} durationInFrames={sc.dur} name={`${sc.kind} ${sc.id}`}>
          <Scene sc={sc} p={p} />
        </Sequence>
      ))}
      <Sequence from={p.end.from} durationInFrames={p.end.dur} name="End">
        <EndOverlay p={p} last={last} unit={unit} />
      </Sequence>
    </AbsoluteFill>
  );
};
