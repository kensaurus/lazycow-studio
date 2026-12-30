/**
 * FILE: src/letters.ts
 * PURPOSE: Letters a look's own fonts do not have: Thai, Arabic, Hindi, Cyrillic, Vietnamese, Korean, Chinese.
 * OVERVIEW: MORE is appended to every look's font stack, so a word in another script never falls back to a thin system face.
 *           useLetters(text, lang) loads only the faces the film needs and holds the render until they are there.
 * DEPENDENCIES: remotion, @remotion/google-fonts (each face is its own file, loaded on demand).
 * NOTES: Thai uses a face with loops (หัว): a learner reads those; the loopless ones are for shop signs. Korean and Chinese
 *        come from the computer: their web faces are a hundred files each.
 */
import React from "react";
import { continueRender, delayRender } from "remotion";

type Face = { loadFont: (style: "normal", options: { weights: ["700"]; subsets: never[] }) => { waitUntilDone: () => Promise<unknown> } };
const FACES: { letters: RegExp; lang?: string; subset: string; get: () => Promise<unknown> }[] = [
  { letters: /[\u0e00-\u0e7f]/, subset: "thai", get: () => import("@remotion/google-fonts/NotoSansThaiLooped") },
  { letters: /[\u0600-\u06ff]/, subset: "arabic", get: () => import("@remotion/google-fonts/Cairo") },
  { letters: /[\u0900-\u097f]/, subset: "devanagari", get: () => import("@remotion/google-fonts/Baloo2") },
  { letters: /[\u0400-\u04ff]/, subset: "cyrillic", get: () => import("@remotion/google-fonts/Rubik") },
  // How a word sounds, "mǎa" or "ʃiːp": tone marks and phonetic signs blur in a handwriting or a print face.
  { letters: /"read":"[^"]/, subset: "latin", get: () => import("@remotion/google-fonts/NotoSans") },
  { letters: /"read":"[^"]*[\u0100-\u02ff\u1e00-\u1eff]/, subset: "latin-ext", get: () => import("@remotion/google-fonts/NotoSans") },
  { letters: /[\u00c0-\u1ef9]/, lang: "vi", subset: "vietnamese", get: () => import("@remotion/google-fonts/BeVietnamPro") },
];
export const MORE = "'Noto Sans Thai Looped', 'Cairo', 'Baloo 2', 'Rubik', 'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR'";
/** The face a word's sound is written in, in every look. */
export const SOUND = "'Noto Sans', 'Segoe UI', sans-serif";
const OWN: Record<string, string> = {
  th: "'Noto Sans Thai Looped'", ar: "'Cairo'", hi: "'Baloo 2'", ru: "'Rubik'", vi: "'Be Vietnam Pro'", ko: "'Malgun Gothic', 'Apple SD Gothic Neo', 'Noto Sans KR'",
  zh: "'Microsoft YaHei', 'PingFang SC', 'Noto Sans SC'",
};
/** The font stack a word of the taught language is written in; the look's own for one written in Latin letters. */
export const faceOf = (lang: string | undefined, own: string) => (lang && OWN[lang] ? `${OWN[lang]}, ${own}` : own);
/** Vowels and tone marks stand above and below the letters: such a line needs more room. */
export const isTall = (text: unknown) => /[\u0e00-\u0e7f\u0600-\u06ff\u0900-\u097f]/.test(String(text ?? ""));

export const useLetters = (film: unknown, lang?: string) => {
  const [handle] = React.useState(() => {
    const text = JSON.stringify(film ?? "");
    const need = FACES.filter((f) => f.letters.test(text) && (!f.lang || f.lang === lang));
    if (!need.length || typeof document === "undefined") return null;
    const hold = delayRender(`letters: ${need.map((f) => f.subset).join(", ")}`), go = () => continueRender(hold);
    Promise.all(need.map((f) => f.get().then((m) => (m as Face).loadFont("normal", { weights: ["700"], subsets: [f.subset] as never[] }).waitUntilDone()))).then(go, go);
    return hold;
  });
  return handle;
};
