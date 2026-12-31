/**
 * FILE: src/trick/preview.tsx
 * PURPOSE: A rough of a trick film that plays in the console at once: the film's own sets, with stills for pictures.
 * OVERVIEW: play(box, props, {fonts, still, from}) draws into an element, scaled to its width, and loops. It returns
 *           {stop, seek, update, now}. Bundled by server/routes/tricks.mjs as window.LazycowTrick.
 */
import React from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { FACES, H, MediaCtx, W, type Asked, type TrickProps } from "./kit";
import { SETS } from "./sets";

/** A still in the place of the picture the film cuts out: box says which piece of it is seen. */
const Still: React.FC<Asked> = ({ part, style }) => {
  const [l, t, w, h] = part.box || [0, 0, 1, 1];
  return <div style={{ position: "absolute", inset: 0, overflow: "hidden", background: "#8a8f98", ...style }}>{part.src ? <img src={part.src} alt="" style={{ position: "absolute", width: `${100 / w}%`, height: `${100 / h}%`, left: `${(-100 * l) / w}%`, top: `${(-100 * t) / h}%`, maxWidth: "none", ...(part.box ? {} : { objectFit: "cover" }) }} /> : null}</div>;
};
let faces: Promise<unknown> | null = null;
const load = (fonts: string) => (faces ??= Promise.all(FACES.map(([n, f]) => new FontFace(n, `url(${fonts}${f})`).load().then((x) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(x), () => null))));

export function play(box: HTMLElement, first: TrickProps, { fonts = "/fonts/", still = null as number | null, playing = true } = {}) {
  let props = first, t = still ?? 0, last = 0, raf = 0, on = playing && still === null, gone = false, seen = true;
  const inner = document.createElement("div");
  Object.assign(inner.style, { position: "absolute", left: "0", top: "0", width: `${W}px`, height: `${H}px`, transformOrigin: "0 0", overflow: "hidden", pointerEvents: "none" });
  box.replaceChildren(inner);
  const root = createRoot(inner), size = () => { inner.style.transform = `scale(${box.clientWidth / W})`; };
  const draw = () => { if (gone) return; const Set = SETS[props.is]; if (Set && props.parts.length) flushSync(() => root.render(<MediaCtx.Provider value={(q) => <Still {...q} />}><Set {...props} t={t} /></MediaCtx.Provider>)); };
  const step = (now: number) => { if (gone) return; if (on && seen && now - last > 38) { t = (t + Math.min(0.1, last ? (now - last) / 1000 : 0)) % props.seconds; last = now; draw(); } else if (!on || !seen) last = now; raf = requestAnimationFrame(step); };
  const wide = new ResizeObserver(size), eye = new IntersectionObserver((e) => { seen = e.at(-1)?.isIntersecting ?? true; });
  wide.observe(box); eye.observe(box); size(); draw(); load(fonts).then(() => { if (!gone) draw(); });
  if (still === null) raf = requestAnimationFrame(step);
  return {
    stop() { gone = true; cancelAnimationFrame(raf); wide.disconnect(); eye.disconnect(); root.unmount(); },
    seek(s: number) { t = Math.max(0, Math.min(props.seconds - 0.04, s)); draw(); },
    run(yes: boolean) { on = yes; last = 0; },
    update(next: TrickProps) { props = next; t %= Math.max(0.1, props.seconds); draw(); },
    now: () => t, running: () => on,
  };
}
