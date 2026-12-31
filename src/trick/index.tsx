/**
 * FILE: src/trick/index.tsx
 * PURPOSE: The trick films as one composition: the set by its name, its pictures frame-exact, its music and its sounds.
 * DEPENDENCIES: remotion; the sets in this folder; props from py/studio/trick.py stage()
 * NOTES: test/trick.test.mjs keeps SETS here and shared/tricks.json the same.
 */
import React from "react";
import { Audio, continueRender, delayRender, Freeze, Img, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import { FACES, MediaCtx, type Part, type TrickProps } from "./kit";
import { SETS } from "./sets";

const useFaces = () => {
  const [handle] = React.useState(() => delayRender("trick fonts"));
  React.useEffect(() => {
    const add = (f: FontFace) => (document.fonts as unknown as { add: (x: FontFace) => void }).add(f), done = () => continueRender(handle);
    Promise.all(FACES.map(([name, file]) => new FontFace(name, `url(${staticFile(`fonts/${file}`)})`).load().then(add))).then(done, done);
  }, [handle]);
};

const FILL: React.CSSProperties = { position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover" };
/** A clip runs from the moment its part begins; before that its first frame stands still, so a coming picture never plays early. */
const Shown: React.FC<{ part: Part; style?: React.CSSProperties }> = ({ part, style }) => {
  const f = useCurrentFrame(), { fps } = useVideoConfig(), from = Math.round(part.from * fps);
  if (!part.video) return <Img src={staticFile(part.src)} style={{ ...FILL, ...style }} />;
  const clip = <OffthreadVideo src={staticFile(part.src)} muted style={{ ...FILL, ...style }} />;
  return f < from ? <Freeze frame={0}>{clip}</Freeze> : <Sequence from={from} layout="none">{clip}</Sequence>;
};

export const trickFrames = (p: TrickProps, fps: number) => Math.max(1, Math.round((p.seconds || 1) * fps));
export const emptyTrick: TrickProps = { is: "capsule", look: 0, beat: 0.5, seconds: 1, parts: [] };

export const Trick: React.FC<TrickProps> = (p) => {
  useFaces();
  const t = useCurrentFrame() / useVideoConfig().fps, { fps, durationInFrames } = useVideoConfig(), Set = SETS[p.is];
  if (!Set || !p.parts.length) return null;
  return (<MediaCtx.Provider value={(q) => <Shown part={q.part} style={q.style} />}>
    <Set {...p} t={t} />
    {p.music ? <Audio src={staticFile(p.music.src)} startFrom={Math.round(p.music.start * fps)} volume={(f) => p.music!.volume * Math.min(1, (durationInFrames - f) / (fps * 0.35))} /> : null}
    {p.effects ? <Audio src={staticFile(p.effects)} volume={0.9} /> : null}
  </MediaCtx.Provider>);
};
