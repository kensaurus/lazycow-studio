/* ---------- The explainer editor: a storyboard, the JSON one tab away (GAP 6, owner 27 Nov 2026: "is there a better
   uiux? script for example should have a human readable tab or line … honestly make effort in the uiux design") ----------
   #/explainer is the wall (69-wall.js). #/explainer/<slug>: the scripts on the left (search, status, topic, sort), one script on the right. Its head
   says the state, the length against the 15-60 s band, scenes, topic and facts, with Check, Preview frames, Save &
   render and Review. Five tabs: Storyboard (a filmstrip, width by seconds, coloured by kind, then the chosen scene's
   frame beside a form for its kind: words with a fit meter, a mark button, the length, a picture picker from the
   library, the kind's own fields, fact chips), Read (the film as a shooting script, to approve the wording), Captions
   (YouTube and Instagram as they will post), Facts & sources, and Code (the JSON with line numbers, colour and the
   check's marks; edits flow back to the other tabs). One script text (EX.text) is the truth: every tab reads it and
   writes it. The checker (POST /api/explainers/check, py/studio/explainer.py check and studio.facts lint) runs a moment
   after each change; its messages land on the scene and field they name. One screen on a desktop: each pane scrolls
   inside itself. ←/→ step through scenes, Alt+←/→ moves one, Ctrl+S saves and renders. ---------- */
var EXE = {
  tab: (() => { try { return localStorage.getItem("lc.ex.tab") || "board"; } catch { return "board"; } })(),
  scene: 0, doc: null, docFor: null, jsonErr: null, loaded: "", view: "", facts: null, factsAsked: false, factQ: "",
  q: "", status: "all", topic: "", sort: "updated", sheets: {}, assets: {}, pick: null, kindPick: false, drag: null, checkT: null, checking: false,
};
var EX_TABS = [["board", "exe.t.board", "film"], ["read", "exe.t.read", "list"], ["captions", "exe.t.captions", "chat"], ["facts", "exe.t.facts", "shield"], ["code", "exe.t.code", "layers"]];
var EXE_KIND = {
  cover: ["image", "#2f4858"], number: ["info", "#b5452a"], tally: ["list", "#8a5a00"], checklist: ["check", "#2e7d32"], nogo: ["x", "#c62828"],
  card: ["camera", "#1d5fc2"], route: ["pin", "#00695c"], pair: ["layers", "#5b4bb5"], thermo: ["snow", "#0277bd"], compare: ["flow", "#6a1b9a"],
  clock: ["clock", "#5d4037"], bars: ["wave", "#ad1457"], icons: ["grid", "#37474f"], steps: ["chev-r", "#7a7a10"], quote: ["chat", "#6d4c41"], end: ["film", "#263238"],
  capacity: ["users", "#00838f"], elevation: ["chev-u", "#33691e"], plan: ["globe", "#4e6e2e"], myth: ["alert", "#bf360c"], type: ["type", "#283593"],
  report: ["clapper", "#455a64"], inout: ["home", "#8d6e63"], screen: ["phone", "#1f6f8b"], draw: ["sparkle", "#c2185b"], shown: ["film", "#455a64"],
  word: ["type", "#0b7285"], tones: ["wave", "#6741d9"], turn: ["mic", "#d6336c"], quiz: ["check", "#138a4d"], talk: ["chat", "#1864ab"], build: ["layers", "#b35c00"], rank: ["list", "#9c36b5"],
};
/* Where a scene's words sit: [em per line, most lines] at the smallest size (py/studio/explainer.py SCENES room). */
var EXE_ROOM = { cover: [13.3, 3], number: [15.6, 2], tally: [15.6, 2], quote: [13.4, 4], screen: [15.6, 2], draw: [13, 2], end: [16.0, 2], elevation: [15.6, 2], myth: [17.3, 3], type: [9.0, 3] };
/* The kind's own fields, in the order the form shows them (the words, ja and en, and the length come first). */
var EXE_FIELDS = {
  cover: ["src", "kicker", "big", "source", "mascot"], number: ["value", "unit", "decimals", "src", "kicker", "source"], tally: ["count", "kicker", "source"],
  checklist: ["items", "note", "kicker"], nogo: ["items", "note", "kicker"], card: ["src", "label", "kicker"], route: ["from", "to", "via", "kicker"],
  pair: ["left", "right", "kicker"], thermo: ["value", "unit", "label", "compare", "min", "max", "kicker", "source"], compare: ["left", "right", "vs", "src", "kicker", "source"],
  clock: ["hours", "kicker"], bars: ["bars", "unit", "kicker", "source"], icons: ["items", "note", "kicker"], steps: ["steps", "src", "kicker"], quote: ["src", "by"], end: ["src", "ending", "lines", "mascot"],
  capacity: ["value", "of", "icon", "unit", "kicker", "source"], elevation: ["value", "unit", "base", "from", "to", "kicker", "source"], plan: ["pins", "kicker"],
  myth: ["myth", "fact", "src", "kicker"], type: ["src", "kicker"], report: ["src", "tod", "stamp", "kicker", "source"], inout: ["left", "right", "kicker"], screen: ["src", "kicker"], draw: ["sky", "ground", "weather", "things", "source"],
  word: ["word", "src", "kicker"], tones: ["words", "kicker"], turn: ["word", "src", "kicker"], quiz: ["word", "options", "answer", "src", "kicker"], talk: ["lines", "src", "kicker"], build: ["parts", "whole", "kicker"], rank: ["items", "src", "kicker"],
};
var EXE_LIST = { items: { lo: 1, hi: 5 }, steps: { lo: 2, hi: 4 }, hours: { lo: 3, hi: 6 }, bars: { lo: 2, hi: 5 }, lines: { lo: 0, hi: 3 }, pins: { lo: 1, hi: 6 }, words: { lo: 2, hi: 5 }, options: { lo: 2, hi: 4 }, parts: { lo: 2, hi: 4 }, talk: { lo: 2, hi: 5 } };
var EXE_NEW = {
  cover: { sec: 4, src: "", kicker: "", ja: "", en: "" }, number: { sec: 5, value: 0, unit: "", ja: "", en: "" }, tally: { sec: 5, count: 5, ja: "", en: "" },
  checklist: { sec: 5, items: [{ ja: "", en: "" }], ja: "", en: "" }, nogo: { sec: 5, items: [{ ja: "", en: "" }], ja: "", en: "" }, card: { sec: 4.5, src: "", ja: "", en: "" },
  route: { sec: 5, from: { ja: "", en: "" }, to: { ja: "", en: "" }, ja: "", en: "" }, pair: { sec: 5, left: { icon: "tent", ja: "", en: "" }, right: { icon: "car", ja: "", en: "" }, ja: "", en: "" },
  thermo: { sec: 5, value: 0, unit: "°C", ja: "", en: "" }, compare: { sec: 5, left: { value: "", ja: "", en: "" }, right: { value: "", ja: "", en: "" }, ja: "", en: "" },
  clock: { sec: 6, hours: [{ at: "07:00", ja: "", en: "" }, { at: "12:00", ja: "", en: "" }, { at: "21:00", ja: "", en: "" }], ja: "", en: "" },
  bars: { sec: 5.5, bars: [{ value: 1, ja: "", en: "" }, { value: 2, ja: "", en: "" }], ja: "", en: "" },
  icons: { sec: 5.5, items: [{ icon: "tent", ja: "", en: "" }, { icon: "wifi", ja: "", en: "" }, { icon: "fire", ja: "", en: "" }], ja: "", en: "" },
  steps: { sec: 5.5, steps: [{ ja: "", en: "" }, { ja: "", en: "" }], ja: "", en: "" }, quote: { sec: 5, ja: "", en: "", by: "" }, end: { sec: 4.5, src: "", ja: "", en: "", lines: [] },
  capacity: { sec: 5, value: 5, of: 5, icon: "tent", unit: "", ja: "", en: "" }, elevation: { sec: 5, value: 0, unit: "m", ja: "", en: "" },
  plan: { sec: 5.5, pins: [{ ja: "", en: "" }, { ja: "", en: "" }], ja: "", en: "" }, myth: { sec: 6, myth: { ja: "", en: "" }, fact: { ja: "", en: "" }, ja: "", en: "" },
  type: { sec: 4, ja: "", en: "" }, screen: { sec: 4.5, src: "", ja: "", en: "" }, report: { sec: 4.5, src: "", ja: "", en: "" },
  draw: { sec: 5, sky: "night", ground: "grass", things: [{ is: "campfire", x: 40, y: 74 }, { is: "person", x: 74, y: 75, do: "sway", mood: "happy" }], ja: "", en: "", say: "" },
  word: { sec: 5, word: { t: "", read: "", ja: "", en: "" }, ja: "", en: "" }, turn: { sec: 7, word: { t: "", read: "", ja: "", en: "" }, ja: "", en: "" },
  tones: { sec: 6, words: [{ t: "", read: "", ja: "", en: "", tones: [] }, { t: "", read: "", ja: "", en: "", tones: [] }], ja: "", en: "" },
  quiz: { sec: 7, options: [{ ja: "", en: "" }, { ja: "", en: "" }, { ja: "", en: "" }], answer: 1, ja: "", en: "" },
  talk: { sec: 7, lines: [{ who: "a", t: "", read: "", ja: "", en: "" }, { who: "b", t: "", read: "", ja: "", en: "" }], ja: "", en: "" },
  build: { sec: 6, parts: [{ t: "", read: "", ja: "", en: "" }, { t: "", read: "", ja: "", en: "" }], whole: { t: "", read: "", ja: "", en: "" }, ja: "", en: "" },
  rank: { sec: 8, items: [{ ja: "", en: "" }, { ja: "", en: "" }, { ja: "", en: "" }], ja: "", en: "" },
  inout: { sec: 5.5, left: { icon: "star", ja: "", en: "", items: [] }, right: { icon: "kotatsu", ja: "", en: "", items: [] }, ja: "", en: "" },
};
/* BL-184: the explainer's look (shared/explainer-skins.json): id, page, ink, accent for each swatch ("tint": the script's accent on cream). */
var EXE_SKINS = [["paper", "#f3ede1", "#1d1b18", "#c8321f"], ["contour", "#eef1ea", "#2f4a3a", "#c8553d"], ["blueprint", "#1f4e79", "#ffffff", "#ffd166"],
  ["chalk", "#22302b", "#f2f0e6", "#f4c66b"], ["riso", "#f7f3ea", "#0078bf", "#ff48b0"], ["signboard", "#e7e4dc", "#1c1a14", "#4d6b52"], ["cutout", "tint", "#1f1c18", "#faf8f1"]];
/* The 16 drawn icons (src/Explainer.tsx), as small line pictures for the picker. */
var EXE_ICON = {
  tent: "M3 20 12 4l9 16H3zM12 4v16M9 20l3-6 3 6", car: "M3 15l2-5h14l2 5v3H3zM6 18v2M18 18v2M6.5 13.5h2M15.5 13.5h2",
  kotatsu: "M3 10h18M6 10l-1 9M18 10l1 9M4 10c3 3 13 3 16 0M9 7c0-1.5 1-2.5 2-2.5M13 7c0-1.5 1-2.5 2-2.5", laptop: "M5 6h14v9H5zM3 18h18",
  wifi: "M2 9a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 19.5v.01", shower: "M5 21V8a3 3 0 0 1 6 0M8 8h7l-3.5 4M10 15v1M13 15v1M16 15v1M10 18v1M13 18v1M16 18v1",
  fire: "M12 21c-3.5 0-6-2.6-6-6 0-4 4-6 4-11 2 2 3.5 4 3.5 6.5 1-1 1.8-2 1.8-3.5 2 2 2.7 4.5 2.7 8 0 3.4-2.5 6-6 6z", star: "M12 3l2.6 5.6 6 .7-4.5 4.1 1.2 6-5.3-3-5.3 3 1.2-6L3.4 9.3l6-.7z",
  snowflake: "M12 2v20M3.3 7l17.4 10M3.3 17 20.7 7M9 3.5l3 2 3-2M9 20.5l3-2 3 2", mountain: "M2 20l7-12 4 6 3-4 6 10z",
  mug: "M5 8h11v8a4 4 0 0 1-4 4H9a4 4 0 0 1-4-4zM16 10h2a2 2 0 0 1 0 4h-2M8 3v3M12 3v3", sun: "M12 7a5 5 0 1 0 .01 0M12 1v3M12 20v3M1 12h3M20 12h3M4.2 4.2l2.1 2.1M17.7 17.7l2.1 2.1M4.2 19.8l2.1-2.1M17.7 6.3l2.1-2.1",
  moon: "M20 14A8 8 0 0 1 10 4a8 8 0 1 0 10 10z", toilet: "M6 3h5v7H6zM4 10h14a6 6 0 0 1-6 6H9l1 5H6l1-5", dumbbell: "M3 9v6M6 7v10M18 7v10M21 9v6M6 12h12",
  parking: "M5 3h14v18H5zM10 17V7h3a3 3 0 0 1 0 6h-3",
};
const exeSvg = (name, size = 22) => `<svg class="exico" viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${EXE_ICON[name] || ""}"/></svg>`;

/* ---------- the pure parts (test/explainer-editor.test.mjs) ---------- */
/** One written line's width in em: Japanese 1, a space 0.3, anything else 0.56 (py/studio/explainer.py text_em). */
function exeEm(s) {
  let w = 0;
  for (const c of String(s || "").replace(/\*/g, "")) { const o = c.codePointAt(0); w += o > 0x2ff && /\p{M}/u.test(c) ? 0 : (o >= 0xac00 && o <= 0xd7a3) || (o >= 0x3000 && o <= 0x9fff) || (o >= 0xff00 && o <= 0xffef) || (o >= 0x2100 && o <= 0x214f) ? 1 : c === " " ? 0.3 : 0.56; }
  return w;
}
/** How the words fit their place: each line's width against the room, and whether there are too many lines. */
function exeFit(text, room) {
  const [per, most] = room || [17.3, 2], rows = String(text || "").split("\n");
  const lines = rows.map((r) => ({ w: Math.round(exeEm(r) * 10) / 10, over: exeEm(r) > per + 1e-6 }));
  return { per, most, lines, tooMany: rows.length > most, ok: rows.length <= most && !lines.some((l) => l.over), widest: Math.max(0, ...lines.map((l) => l.w)) };
}
/** The room a field's words have (the same numbers explainer.py _check_kind uses), or null for a field with no limit. */
function exeRoom(kind, path, sc = {}) {
  const f = path.split(".");
  if (f.length === 1 && f[0] === "ja") return EXE_ROOM[kind] || [17.3, 2];
  const [list, , leaf] = f, n = (sc?.[list] || []).length;
  if (kind === "plan" && list === "pins") return leaf === "ja" ? [n <= 3 ? 15 : 9.5, 1] : null;
  if (kind === "myth" && f[1] === "ja") return [17, 2];
  if (kind === "elevation" && f[1] === "ja") return [f[0] === "from" ? 12 : 14, 1];
  if (kind === "draw" && list === "things") return null;
  if (kind === "inout") return f[1] === "ja" ? [10, 2] : f[1] === "items" && f.length === 3 ? [14, 1] : null;
  if (leaf && leaf !== "ja") return null;
  if (list === "lines") return [30, 1];
  if (list === "items") return kind === "icons" ? [n === 4 ? 15 : 9.8, 2] : [18, 1];
  if (list === "steps") return [19, 2];
  if (list === "hours") return [13, 1];
  if (list === "bars") return [{ 2: 13, 3: 10, 4: 8.4, 5: 7.2 }[n] || 7.2, 2];
  if (f[0] === "label" && f[1] === "ja") return kind === "thermo" ? [sc.compare ? 12 : 26, 2] : [23, 2];
  if (f[0] === "compare" && f[1] === "label") return [12, 2];
  if ((f[0] === "from" || f[0] === "to") && f[1] === "ja") return [f[0] === "from" ? 9 : 14, 1];
  if ((f[0] === "left" || f[0] === "right") && f[1] === "ja") return kind === "pair" ? [22, 1] : [12.5, 2];
  return null;
}
/** The checker's sentences, each with the scene and field it names ("scene 3 (number) ja: …" → scene 2, field "ja"). */
function exeMsgs(res) {
  const one = (lv) => (t) => {
    const m = /^scene (\d+)(?: \(([a-z]+)\))?([^:]*):\s*([\s\S]*)$/.exec(String(t));
    if (m) return { lv, scene: +m[1] - 1, field: m[3].trim(), text: m[4], raw: t };
    return { lv, scene: null, field: (/^([a-z]+)/.exec(String(t)) || [])[1] || "", text: String(t), raw: t };
  };
  return [...(res?.errors || []).map(one("err")), ...((lang === "ja" && res?.warningsJa) || res?.warnings || []).map(one("warn"))];
}
/** Each scene's start and end in seconds. */
function exeTimes(scenes) {
  let t = 0;
  return (scenes || []).map((s) => { const a = t, d = Number(s?.sec) || 0; t += d; return { a, b: t, d }; });
}
const exeClock = (s) => { const m = Math.floor(s / 60), r = Math.round((s - m * 60) * 10) / 10; return `${m}:${r < 10 ? "0" : ""}${r}`; };
/** A library reference ("lib:1711@90+8") in parts; null when it is not one. */
function exeLib(ref) {
  const m = /^lib:(\d+)(?:@(\d+(?:\.\d+)?)\+(\d+(?:\.\d+)?))?$/.exec(String(ref || ""));
  if (/^app:[a-z0-9-]+\/[a-z0-9-]+$/.test(String(ref || ""))) return { id: String(ref).slice(4), app: String(ref).slice(4).split("/") };
  return m ? { id: +m[1], ...(m[2] != null ? { start: +m[2], len: +m[3] } : {}) } : null;
}
/** Every fact id a script cites: its own list, then each scene's. */
function exeCited(doc) {
  const out = [...(Array.isArray(doc?.facts) ? doc.facts : [])];
  for (const s of doc?.scenes || []) for (const f of (Array.isArray(s?.facts) ? s.facts : [])) if (!out.includes(f)) out.push(f);
  return out.filter((x) => typeof x === "string");
}
/** The film as a shooting script, one line a scene (Read): the time, the kind, the picture, the words; facts as notes. */
function exeReadLines(doc, facts = null, kindName = (k) => k.toUpperCase()) {
  const sc = doc?.scenes || [], times = exeTimes(sc), cited = exeCited(doc), out = [];
  const words = (o) => [o?.ja ? `「${String(o.ja).replace(/\n/g, " ").replace(/\*/g, "")}」` : "", o?.en ? String(o.en).replace(/\*/g, "") : ""].filter(Boolean).join(" / ");
  const pic = (ref) => { const l = exeLib(ref); return !l ? "" : l.start != null ? `library ${l.id} @${exeClock(l.start)} +${l.len}s` : `photo ${l.id}`; };
  sc.forEach((s, i) => {
    const t = times[i], head = `${exeClock(t.a)}–${exeClock(t.b)}  ${kindName(s.kind)}`;
    const extra = [s.kicker, s.big, s.value != null && s.kind !== "compare" ? `${s.value}${s.unit || ""}` : "", s.count != null ? `×${s.count}` : "", pic(s.src)].filter((x) => x !== "" && x != null).map(String);
    const notes = (Array.isArray(s.facts) ? s.facts : []).map((f) => cited.indexOf(f) + 1).filter((n) => n > 0).map((n) => `[${n}]`).join("");
    out.push(`${head} · ${[...extra, words(s)].filter(Boolean).join(" · ")}${notes ? " " + notes : ""}`);
    for (const list of ["items", "steps", "hours", "bars", "pins"]) for (const it of s[list] || []) out.push(`    • ${list === "hours" ? `${it.at} ` : list === "bars" ? `${it.value} ` : ""}${words(it)}`);
    for (const k of ["from", "to", "left", "right", "label", "myth", "fact"]) if (s[k] && typeof s[k] === "object") out.push(`    • ${k}: ${s[k].value ? s[k].value + " " : ""}${words(s[k])}`);
    for (const l of s.lines || []) out.push(`    • ${l}`);
    if (s.source) out.push(`    (${s.source})`);
  });
  if (cited.length) {
    out.push("");
    cited.forEach((id, i) => { const f = facts?.[id]; out.push(`[${i + 1}] ${f ? `${f.ja || f.en || id} — ${f.source?.publisher || ""}${f.source?.url ? " " + f.source.url : ""}` : facts ? `${id} (not in the registry)` : id}`); });
  }
  return out;
}
/** Moves one item of a list from index a to before index b (drag and drop on the filmstrip). */
function exeMove(list, a, b) {
  const out = [...list]; if (a === b || a < 0 || a >= out.length) return out;
  const [x] = out.splice(a, 1); out.splice(b > a ? b - 1 : b, 0, x); return out;
}
/** The line each scene starts on in the pretty JSON (Code's marks), and each top-level key's line. */
function exeJsonLines(text) {
  const rows = String(text || "").split("\n"), scenes = [], keys = {};
  let inScenes = false;
  rows.forEach((r, i) => {
    const k = /^ "([a-zA-Z_]+)":/.exec(r); if (k) { keys[k[1]] = i; inScenes = k[1] === "scenes"; }
    else if (inScenes && /^ {2}\{/.test(r)) scenes.push(i);
  });
  return { scenes, keys };
}
/** JSON with colour: keys, strings, numbers, true/false/null, as spans (escaped). */
function exeHighlight(text) {
  return String(text).replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]))
    .replace(/("(?:\\.|[^"\\])*")(\s*:)?|\b(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)\b|\b(true|false|null)\b/g, (m, s, colon, n, lit) =>
      s ? `<span class="${colon ? "jk" : "js"}">${s}</span>${colon || ""}` : n ? `<span class="jn">${n}</span>` : `<span class="jl">${lit}</span>`);
}

/* ---------- reading and writing the script ---------- */
function exDoc() {
  if (EX.for !== EX.sel) { EXE.doc = EXE.jsonErr = EXE.docFor = null; return null; }  // still on its way: not a broken script
  if (EXE.docFor !== EX.text) { EXE.docFor = EX.text; try { EXE.doc = JSON.parse(EX.text); EXE.jsonErr = null; } catch (e) { EXE.doc = null; EXE.jsonErr = e.message; } }
  return EXE.doc;
}
function exCommit(doc, render = true) {
  EX.text = JSON.stringify(doc, null, 1); EXE.docFor = EX.text; EXE.doc = doc; EXE.jsonErr = null;
  exAutoCheck();
  if (render) renderHome(true);
}
const exClone = (o) => JSON.parse(JSON.stringify(o));
function exGet(o, path) { return path.split(".").reduce((x, k) => (x == null ? x : x[k]), o); }
function exSetPath(o, path, v) {
  const ks = path.split("."), last = ks.pop();
  const box = ks.reduce((x, k, i) => { if (x[k] == null || typeof x[k] !== "object") x[k] = /^\d+$/.test(ks[i + 1] ?? last) ? [] : {}; return x[k]; }, o);
  if (v === undefined) { if (Array.isArray(box)) box.splice(+last, 1); else delete box[last]; } else box[last] = v;
}
/* The checker, a moment after each change; its marks repaint without touching the field being typed in. */
function exAutoCheck(now = false) {
  clearTimeout(EXE.checkT);
  EXE.checkT = setTimeout(async () => {
    const doc = exDoc(), text = EX.text; if (!doc) return;
    EXE.checking = true; exPaintMarks();
    try { const r = await post("/api/explainers/check", { script: doc }); if (EX.text === text) EX.res = r; } catch { /* the next change asks again */ }
    EXE.checking = false; if (page === "explainer" && atHome()) exPaintMarks();
  }, now ? 0 : 900);
}
function exLoadFacts() {
  if (EXE.factsAsked) return; EXE.factsAsked = true;
  api("/api/explainers/facts").then((v) => { EXE.facts = v; }).catch(() => { EXE.facts = { available: false, facts: [] }; })
    .finally(() => { if (page === "explainer" && atHome()) renderHome(true); });
}
const exFactMap = () => Object.fromEntries((EXE.facts?.facts || []).map((f) => [f.id, f]));
/** The pictures of the apps added under App videos, for the picker. */
function exAppPics() { return (PV.view?.kits || []).flatMap((k) => (k.pics || []).map((p) => ({ ref: `app:${k.name}/${p.id}`, url: pvFile(k.name, p.thumb), name: `${k.app || k.name} · ${p.id}` }))); }
function exAsset(id) {
  if (!id) return null;
  if (typeof id === "string") { const p = exAppPics().find((x) => x.ref === `app:${id}`); return p ? { kind: "photo", file: p.name, url: p.url } : null; }
  if (EXE.assets[id] === undefined) { EXE.assets[id] = null; api(`/api/asset?id=${id}`).then((a) => { EXE.assets[id] = a || false; if (page === "explainer" && atHome()) renderHome(true); }).catch(() => { EXE.assets[id] = false; }); }
  return EXE.assets[id];
}
/* The preview sheet (Explainer-Sheet: 4 a row, 270×480 each under a 44 px label), when one exists for this script. */
function exSheet(sel) {
  const slug = sel === "new" ? EX.sheetSlug : sel;  // a script not saved yet has its preview under its own name
  if (!slug || (sel === "new" && !EX.sheetAt)) return null;
  const k = `${slug}|${EX.sheetAt}`;
  if (EXE.sheets[k] === undefined) {
    EXE.sheets[k] = null;
    const img = new Image();
    img.onload = () => { EXE.sheets[k] = { url: img.src, w: img.naturalWidth, h: img.naturalHeight }; if (page === "explainer" && atHome()) renderHome(true); };
    img.onerror = () => { EXE.sheets[k] = false; };
    img.src = `/api/explainers/sheet?slug=${encodeURIComponent(slug)}&v=${EX.sheetAt}`;
  }
  return EXE.sheets[k] || null;
}
/** A CSS crop of scene i from the sheet, for a box `w` px wide (9:16). */
function exSheetCrop(sh, i, w) {
  if (!sh || i >= Math.floor(sh.w / 270) * Math.floor(sh.h / 524)) return "";
  const k = w / 270;
  return `background-image:url('${sh.url}');background-size:${Math.round(sh.w * k)}px auto;background-position:-${Math.round((i % 4) * 270 * k)}px -${Math.round(Math.floor(i / 4) * 524 * k)}px`;
}

/* ---------- the page ---------- */
function exListHtml(rows) {
  const st = (x) => exState(x).cls, topics = [...new Set(rows.map((x) => x.topic).filter(Boolean))].sort();
  const terms = wlTerms(EXE.q);
  const shown = rows.filter((x) => (!terms.length || terms.every((w) => wlNorm(`${x.slug} ${x.title} ${x.words || ""}`).includes(w))) && (EXE.status === "all" || st(x) === EXE.status) && (!EXE.topic || x.topic === EXE.topic))
    .sort((a, b) => EXE.sort === "title" ? String(a.title).localeCompare(String(b.title)) : EXE.sort === "length" ? (b.seconds || 0) - (a.seconds || 0) : (b.r?.updated || b.updated || 0) - (a.r?.updated || a.updated || 0));
  const states = [["all", tr("st.all")], ["draft", tr("exe.s.draft")], ["making", tr("st.making")], ["review", tr("sub.review")], ["topost", tr("cx.ready")], ["scheduled", tr("st.scheduled")], ["posted", tr("st.posted")]]
    .filter(([k]) => k === "all" || k === EXE.status || rows.some((x) => st(x) === k));
  const opt = (list, on) => list.map(([k, l]) => `<option value="${esc(k)}"${on === k ? " selected" : ""}>${esc(l)}</option>`).join("");
  return `<aside class="ex-list panel" aria-label="${esc(tr("ex.scripts"))}">
    <div class="ex-lhead"><a class="btn" href="#/explainer" data-kind="open">${ico("grid", "sm")}${esc(tr("wl.back"))}</a><span class="grow"></span><button class="sm" data-exsel="new" data-kind="do">${ico("plus", "sm")}${esc(tr("ex.new"))}</button></div>
    <label class="wl-q">${ico("search", "sm")}<span class="sr-only">${esc(tr("exe.find"))}</span><input type="search" data-exq value="${esc(EXE.q)}" placeholder="${esc(tr("exe.find"))}" autocomplete="off"></label>
    <div class="ex-lfind"><select data-exst="1" aria-label="${esc(tr("exe.status"))}">${opt(states.map(([k, l]) => [k, `${l} ${k === "all" ? rows.length : rows.filter((x) => st(x) === k).length}`]), EXE.status)}</select>
      ${topics.length ? `<select data-extopic="1" aria-label="${esc(tr("exe.topic"))}">${opt([["", tr("exe.anytopic")], ...topics.map((k) => [k, tr(`exe.tp.${k}`) === `exe.tp.${k}` ? k : tr(`exe.tp.${k}`)])], EXE.topic || "")}</select>` : ""}
      <select data-exsort aria-label="${esc(tr("exe.sort"))}">${opt([["updated", tr("exe.sort.updated")], ["title", tr("exe.sort.title")], ["length", tr("exe.sort.length")]], EXE.sort)}</select></div>
    <ol class="ex-rows">${shown.map((x) => { const s = exState(x), vid = x.r && !busyJob(x.r) ? reelVid(x.r) : ""; return `<li><button class="ex-row${x.slug === EX.sel ? " sel" : ""}" data-exsel="${esc(x.slug)}"${vid ? ` data-vid="${esc(vid)}"` : ""} title="${esc([x.topic ? `#${x.topic}` : "", x.facts ? tr("exe.nfacts", { n: x.facts }) : ""].filter(Boolean).join(" · "))}" ${x.slug === EX.sel ? 'aria-current="true"' : ""}>
      <span class="ex-th" style="background-image:url('${x.r?.hook ? thumb(x.r.hook, 240) + "&v=" + (x.r.updated || 0) : ""}')"></span>
      <span class="ex-rt"><b class="clamp" lang="ja">${esc(vxTitle({ title: x.title, slug: x.slug }))}</b><span class="meta">${x.seconds ? `${x.seconds}s · ` : ""}<i class="dot s-${s.cls}"></i>${esc(s.text)}</span></span></button></li>`; }).join("") || `<li class="meta ex-none">${esc(tr("exe.nomatch"))}</li>`}</ol></aside>`;
}
/** Scripts written elsewhere: a folder of them, added in one go. Under the start of a new script (68-pull.js). */
const exAddHtml = () => `<details class="ex-add"${EX.added ? " open" : ""}><summary>${ico("folder", "sm")} ${esc(tr("ex.addfolder"))}</summary>
      <label class="meta" for="exFolder">${esc(tr("ex.folder"))}</label>
      <div class="row-tight"><input id="exFolder" data-exfolder value="${esc(EX.folder)}" placeholder="C:\\explainers" spellcheck="false"><button data-exadd="1" ${EX.busy ? "disabled" : ""} data-kind="do">${ico("check", "sm")}${esc(tr("ex.addgo"))}</button></div>
      ${EX.added ? `<p class="meta">${esc(tr("ex.added", { n: EX.added.made.length }))}${EX.added.failed.length ? ` · <span class="warnline">${esc(tr("ex.failed", { n: EX.added.failed.length }))}</span>` : ""}</p>` : ""}
    </details>`;
/* An explainer of an app that is connected to Mushi (39-app-mushi.js): is this render there? */
function exMushiHtml(cur, r, job) {
  const m = cur?.mushi;
  if (!m?.made || job || !r?.rendered) return "";
  return `<span class="exm">${m.sent ? `${ico("check", "sm")}${m.view ? `<a href="${escUrl(m.view)}" target="_blank" rel="noopener">${esc(tr("pm.in", { p: m.project || "Mushi" }))}</a>` : esc(tr("pm.in", { p: m.project || "Mushi" }))}`
    : `<button type="button" class="linkbtn" data-pmexplainer="${esc(cur.slug)}" data-pmapp="${esc(m.app)}">${esc(tr("pm.send"))}</button>`}</span>`;
}
function exHeadHtml(cur, r, doc) {
  const st = exState(cur), job = r && busyJob(r) ? r.job : null, sc = doc?.scenes || [], total = exeTimes(sc).reduce((a, t) => a + t.d, 0);
  const pill = job ? `<span class="spill inline s-making">${esc(job.status === "queued" ? tr("job.queued", { n: job.position }) : tr("exe.rendering", { p: job.pct || 0 }))}</span>`
    : EX.sel === "new" ? `<span class="spill inline s-draft">${esc(tr("exe.s.draft"))}</span>` : `<span class="spill inline s-${st.cls}">${esc(st.text)}</span>`;
  const pos = (s) => Math.max(0, Math.min(100, (s / 70) * 100));
  const len = doc?.film || doc?.trick ? `<span class="exm"><b>${Math.round(total * 10) / 10}s</b></span>` : `<span class="exlen${total < 15 || total > 60 ? " bad" : ""}" title="${esc(tr("exe.lenband"))}"><span class="track" aria-hidden="true"><i class="band" style="left:${pos(15)}%;width:${pos(60) - pos(15)}%"></i><i class="at" style="left:${pos(total)}%"></i></span><b>${Math.round(total * 10) / 10}s</b><span class="meta">15–60</span></span>`;
  const cited = exeCited(doc), fm = exFactMap(), topics = cited.map((id) => fm[id]?.topic).filter(Boolean);
  const topic = doc?.topic || (topics.length ? [...topics].sort((a, b) => topics.filter((x) => x === b).length - topics.filter((x) => x === a).length)[0] : "");
  const reviewable = r && r.rendered && r.status === "rendered" && !job, wait = EX.for !== EX.sel;
  return `<div class="ex-head">
    <div class="exh-title"><b class="clamp" lang="ja">${esc(EX.sel === "new" ? tr("ex.new") : vxTitle({ title: doc?.title || cur?.title, slug: EX.sel }))}</b>${pill}</div>
    <div class="exh-meta" id="exHeadMeta">${wait ? (EX.fail ? `<span class="exsum bad">${ico("alert", "sm")}${esc(tr("exe.notopen"))}</span>` : `<span class="exm">${esc(tr("exe.opening"))}</span>`) : `${len}<span class="exm">${ico("film", "sm")}${esc(tr("exe.nscenes", { n: sc.length }))}</span>${topic ? `<span class="exm">#${esc(topic)}</span>` : ""}<span class="exm">${ico("shield", "sm")}${esc(tr("exe.nfacts", { n: cited.length }))}</span>${exMushiHtml(cur, r, job)}${exSumHtml()}`}</div>
    <div class="exh-acts">
      ${cur && EX.sel !== "new" && !r?.rendered && !job && !wait ? `<button class="icon" data-exdiscard="${esc(EX.sel)}" ${EX.busy ? "disabled" : ""} title="${esc(tr("exe.discard"))}" aria-label="${esc(tr("exe.discard"))}" data-kind="drop">${ico("trash", "sm")}</button>` : ""}
      <button data-excheck="1" ${EX.busy || wait ? "disabled" : ""} title="${esc(tr("exe.checktip"))}" data-kind="do">${ico("check", "sm")}${esc(tr("ex.check"))}</button>
      ${doc?.film || doc?.trick ? "" : `<button data-expreview="1" ${EX.busy || wait ? "disabled" : ""} title="${esc(tr("exe.previewtip"))}" data-kind="open">${ico("eye", "sm")}${esc(tr("exe.frames"))}</button>`}
      <button class="${reviewable ? "" : "primary"}" data-exsave="1" ${EX.busy || job || wait ? "disabled" : ""} title="Ctrl+S" data-kind="make">${ico("clapper", "sm")}${esc(tr("ex.save"))}</button>
      ${reviewable ? `<button class="primary" data-exreview="${esc(r.slug)}" data-kind="open">${ico("eye", "sm")}${esc(tr("exe.reviewgo"))}</button>` : ""}</div></div>`;
}
/** The checker in one line: errors and warnings, or that it is reading, or that all is well. */
function exSumHtml() {
  if (EXE.jsonErr) return `<span class="exsum bad">${ico("alert", "sm")}${esc(tr("exe.jsonbad"))}</span>`;
  if (EXE.checking && !EX.res) return `<span class="exsum">${ico("hourglass", "sm")}${esc(tr("exe.checking"))}</span>`;
  if (!EX.res) return "";
  const m = exeMsgs(EX.res), e = m.filter((x) => x.lv === "err").length, w = m.length - e;
  return `<button type="button" class="exsum ${e ? "bad" : w ? "warn" : "ok"}" data-exsumopen="1" aria-expanded="${!!EXE.sumOpen}">${ico(e ? "alert" : w ? "info" : "check", "sm")}${esc(e || w ? tr("exe.sum", { e, w }) : tr("ex.ok", { s: EX.res.seconds, n: EX.res.scenes }))}${EXE.checking ? " …" : ""}</button>`;
}
function exMsgListHtml(list) {
  if (!list.length) return "";
  // The same remark about many scenes is one line: seven times "may show people" hid the one that mattered.
  const seen = new Map();
  for (const m of list) {
    const key = m.scene != null && /may show people|人が映っているかもしれません/.test(m.text) ? "people" : "", at = key && seen.get(key);
    if (at) at.also.push(m.scene + 1); else seen.set(key || m, { ...m, also: key ? [m.scene + 1] : null });
  }
  list = [...seen.values()].map((m) => (m.also ? { ...m, lv: m.lv, raw: tr("exe.peoplein", { n: [...new Set(m.also)].join(", ") }) } : m));
  return `<ul class="exmsgs">${list.map((m) => `<li class="${m.lv}"><button type="button" class="linkbtn" ${m.scene != null ? `data-exgo="${m.scene}"` : ""}>${ico(m.lv === "err" ? "alert" : "info", "sm")}<span>${esc(m.also ? m.raw : m.scene != null ? tr("exe.sceneat", { n: m.scene + 1 }) + (m.field ? ` · ${m.field}` : "") + ": " + m.text : m.raw)}</span></button></li>`).join("")}</ul>`;
}
function exFilmHtml(doc) {
  const sc = doc?.scenes || [], times = exeTimes(sc), total = Math.max(1, times.length ? times[times.length - 1].b : 1), msgs = exeMsgs(EX.res);
  // The ruler spans the film and a little more (at least 30 s), so a 22 s film fills the strip; 15 and 60 s are marked.
  const sh = exSheet(EX.sel), span = Math.max(30, Math.ceil((total + 3) / 5) * 5), stepT = span <= 30 ? 5 : 15;
  const ticks = Array.from({ length: Math.floor(span / stepT) + 1 }, (_, k) => k * stepT), r = overview.reels.find((x) => x.slug === EX.sel), vid = r?.rendered && !busyJob(r) && EX.text === EXE.loaded ? reelVid(r) : "";  // its own pictures, while the script is the one that was rendered
  return `<div class="exfilm" id="exFilm">
    <div class="exruler" aria-hidden="true">${ticks.map((t) => `<span style="left:${(100 * t) / span}%">${t}s</span>`).join("")}<i class="exband" style="left:${(100 * 15) / span}%;width:${(100 * (Math.min(60, span) - 15)) / span}%"></i></div>
    <div class="exstrip"><div class="exopts" role="listbox" aria-orientation="horizontal" aria-label="${esc(tr("exe.t.board"))}">${sc.map((s, i) => {
      const [icon, color] = EXE_KIND[s?.kind] || ["info", "#555"], m = msgs.filter((x) => x.scene === i), e = m.filter((x) => x.lv === "err").length, w = m.length - e;
      const crop = sh ? exSheetCrop(sh, i, 54) : "";
      return `<div class="exblock${i === EXE.scene ? " sel" : ""}" id="exb${i}" role="option" aria-selected="${i === EXE.scene}" tabindex="${i === EXE.scene ? 0 : -1}" draggable="true" data-exi="${i}" style="--w:${(100 * (Number(s?.sec) || 0)) / span}%;--k:${color}" title="${esc(`${i + 1}. ${tr(`exe.k.${s?.kind}`)} · ${s?.sec}s · ${String(s?.ja || "").replace(/\*/g, "")}`)}">
        <span class="exb-th" style="${crop}"${crop || !vid ? "" : mkShot(vid, (times[i].a + times[i].b) / 2)}>${crop ? "" : ico(icon, "sm")}</span>
        <span class="exb-txt"><b>${i + 1} ${esc(tr(`exe.k.${s?.kind}`))}</b><span lang="ja">${esc(String(s?.ja || "").replace(/\*/g, "").replace(/\n/g, " "))}</span><i>${s?.sec}s</i></span>
        ${e ? `<em class="exbad" title="${esc(m.filter((x) => x.lv === "err").map((x) => x.text).join("\n"))}">${e}</em>` : w ? `<em class="exwarn" title="${esc(m.map((x) => x.text).join("\n"))}">${w}</em>` : ""}</div>`;
    }).join("")}</div><button type="button" class="exadd" data-exaddkind="1" aria-expanded="${EXE.kindPick}" aria-label="${esc(tr("exe.addscene"))}" title="${esc(tr("exe.addscene"))}">${ico("plus", "sm")}</button></div>
    ${EXE.kindPick ? `<div class="exkinds" role="menu">${Object.keys(EXE_NEW).map((k) => `<button type="button" role="menuitem" data-exnewkind="${k}" style="--k:${EXE_KIND[k][1]}">${ico(EXE_KIND[k][0], "sm")}${esc(tr(`exe.k.${k}`))}</button>`).join("")}</div>` : ""}</div>`;
}
/* A drawn scene moves in the preview as it will in the film: the same code draws both (/api/explainers/drawing.js). Under
   "less motion" one moment from the middle stands still. */
function exDrawnReady() {
  if (window.LazycowDrawn) return true;
  if (!EXE.drawn) {
    EXE.drawn = "coming";
    const el = document.createElement("script"); el.src = "/api/explainers/drawing.js"; el.nonce = document.querySelector("script[nonce]")?.nonce || "";
    const show = (how) => { EXE.drawn = how; if (page === "explainer" && atHome()) renderHome(true); };
    el.onload = () => show("here"); el.onerror = () => show("failed");
    document.head.append(el);
  }
  return false;
}
const exSkinNow = (doc) => (doc?.skin && doc.skin !== "auto" ? doc.skin : (EX.list?.scripts || []).find((x) => x.slug === EX.sel)?.skin || "");
function exDrawnTick() {
  const c = document.querySelector("canvas[data-exdraw]"), D = window.LazycowDrawn; if (!c || !D) { EXE.tick = 0; return; }
  const doc = exDoc(), s = doc?.scenes?.[+c.dataset.exdraw]; EXE.tick = requestAnimationFrame(exDrawnTick);
  if (!s || s.kind !== "draw" || document.hidden) return;
  const still = moCalm(), sec = Number(s.sec) || 4, f = D.finishOf(exSkinNow(doc), doc.accent || "#c8321f");
  let t = still ? sec * 0.6 : (performance.now() / 1000) % sec; if (f.on) t = Math.floor(t * f.on) / f.on;
  if (still && EXE.drew === s) return;
  EXE.drew = s; const scene = { ...s, things: (Array.isArray(s.things) ? s.things : []).filter((o) => o && D.THINGS[o.is] && Number.isFinite(o.x) && Number.isFinite(o.y)) };
  c.style.filter = f.filter || ""; D.paint(c.getContext("2d"), t, scene, sec);
  c.parentElement.querySelectorAll("[data-exsays]").forEach((el) => {
    const o = s.things?.[+el.dataset.exsays]; if (!o) return; const p = D.placed(o, t);
    el.hidden = p.own < 0 || (o.until !== undefined && t > o.until); el.style.left = `${p.x}%`; el.style.top = `${p.y}%`;
  });
}
function exDrawnHtml(s, i) {
  if (!exDrawnReady()) return `<span class="exmock-ico">${EXE.drawn === "failed" ? ico("alert") : "…"}</span>`;
  cancelAnimationFrame(EXE.tick); EXE.drew = null; EXE.tick = requestAnimationFrame(exDrawnTick);
  return `<canvas class="exmock-draw" data-exdraw="${i}" width="1080" height="1920" role="img" aria-label="${esc(tr("exe.k.draw"))}"></canvas>${(Array.isArray(s.things) ? s.things : []).map((o, j) => (o?.text ? `<i class="exsays ${o.is === "bubble" ? "b" : ""}" data-exsays="${j}" hidden style="font-size:${(11.6 * (Number(o.size) || 1)).toFixed(1)}px">${esc(o.text)}</i>` : "")).join("")}`;
}
/** Words with *marks* as the screen shows them: the marked part highlighted. */
const exMarked = (s) => esc(String(s || "")).replace(/\*([^*]+)\*/g, "<mark>$1</mark>").replace(/\n/g, "<br>");
function exPhoneHtml(doc, i) {
  const s = doc?.scenes?.[i]; if (!s) return "";
  const r = (overview?.reels || []).find((x) => x.slug === EX.sel), vid = r && r.rendered && !busyJob(r) ? reelVid(r) : "", sh = exSheet(EX.sel), t = exeTimes(doc.scenes)[i];
  const frameOk = !!(vid || (sh && exSheetCrop(sh, i, 10)));
  const view = EXE.view || (frameOk && EX.text === EXE.loaded ? "frame" : "live");
  const tabs = `<div class="exviews" role="tablist">${frameOk ? `<button role="tab" aria-selected="${view === "frame"}" class="${view === "frame" ? "on" : ""}" data-exv="frame">${esc(tr(vid ? "ex.video" : "ex.sheet"))}</button>` : ""}<button role="tab" aria-selected="${view === "live"}" class="${view === "live" ? "on" : ""}" data-exv="live">${esc(tr("exe.live"))}</button></div>`;
  let body;
  const W = fwPhoneW();  // as tall as a wide window allows
  document.documentElement.style.setProperty("--fwph", `${W}px`);
  if (view === "frame" && vid) body = `<video class="exphone-v" src="${vid}#t=${Math.max(0, t.b - 0.6).toFixed(2)}" preload="metadata" muted playsinline controls></video>`;
  else if (view === "frame" && sh) body = `<div class="exphone-s" style="${exSheetCrop(sh, i, W)}"></div>`;
  else {
    const [icon, color] = EXE_KIND[s.kind] || ["info", "#555"], lib = exeLib(s.src), a = lib ? exAsset(lib.id) : null;
    // A clip shows the moment it starts at, so moving "Starts at" shows what is chosen.
    const pic = a?.kind === "video" && lib.start != null ? `<video class="exmock-pic" src="/proxy?id=${a.id ?? lib.id}#t=${lib.start}" data-exat="${lib.start}" ${a.thumbs?.[0] ? `poster="${thumb(a.thumbs[0], 320)}"` : ""} preload="auto" muted playsinline tabindex="-1" aria-hidden="true"></video>` : a?.thumbs?.[0] ? `<span class="exmock-pic" style="background-image:url('${thumb(a.thumbs[0], 320)}')"></span>` : "";
    const lesson = LS_KINDS.has(s.kind), list = lesson ? [] : (s.items || s.steps || s.hours || s.bars || s.pins || []).slice(0, 6);
    body = `<div class="exmock k-${esc(s.kind)}" style="--k:${color};zoom:${(W / 216).toFixed(3)}">${pic}${s.kind === "draw" ? exDrawnHtml(s, i) : ""}
      ${s.kicker ? `<span class="exmock-kick">${esc(s.kicker)}</span>` : ""}
      ${s.big || s.value != null || s.count != null ? `<b class="exmock-big">${esc(s.big || (s.value != null ? `${s.value}${s.unit || ""}` : `×${s.count}`))}</b>` : lesson || s.kind === "draw" || (pic && (s.kind === "cover" || s.kind === "end")) ? "" : `<span class="exmock-ico">${ico(icon)}</span>`}
      <p class="exmock-ja" lang="ja">${exMarked(s.ja)}</p>${s.en ? `<p class="exmock-en">${exMarked(s.en)}</p>` : ""}${lesson ? lsMockHtml(s) : ""}
      ${list.length ? `<ul class="exmock-list">${list.map((x) => `<li>${x.icon ? exeSvg(x.icon, 16) : ""}${x.at ? `<b>${esc(x.at)}</b> ` : x.value != null ? `<b>${esc(x.value)}</b> ` : ""}<span lang="ja">${exMarked(x.ja)}</span></li>`).join("")}</ul>` : ""}
      ${s.source ? `<span class="exmock-src">${esc(s.source)}</span>` : ""}</div>`;
  }
  return `<div class="exphone" style="--ph:${W}px">${tabs}<div class="exphone-f">${body}</div><span class="meta exphone-t">${esc(`${exeClock(t.a)}–${exeClock(t.b)}`)}</span></div>`;
}
/* One field of the form: its label, its input, its fit meter where words have a limited room, its checker marks. */
function exFieldMsgs(i, key) {
  return exeMsgs(EX.res).filter((m) => m.scene === i && (m.field === key || m.field.startsWith(key + ".") || m.field.startsWith(key + "[") || (!m.field && m.text.startsWith(key + " "))));
}
function exMeterHtml(text, room) {
  if (!room) return "";
  const f = exeFit(text, room);
  return `<span class="exfit${f.ok ? "" : " over"}" data-exfit aria-live="polite">${f.lines.map((l) => `<span class="fl${l.over ? " over" : ""}"><i style="width:${Math.min(100, (100 * l.w) / f.per)}%"></i></span>`).join("")}<b>${esc(tr(f.ok ? "exe.fits" : f.tooMany ? "exe.toomany" : "exe.toowide", { w: f.widest, p: f.per, n: f.lines.length, m: f.most }))}</b></span>`;
}
function exInput(i, path, { label, kind = "text", rows = 1, room = null, sc, ph = "", step = 0.5, lang: lg = "" } = {}) {
  const full = `scenes.${i}.${path}`, v = exGet(sc, path), id = `exf-${full.replace(/\./g, "-")}`;
  const msgs = exFieldMsgs(i, path.split(".")[0].replace(/\.(\d+)/g, "[$1]"));
  const bad = msgs.some((m) => m.lv === "err") ? " bad" : msgs.length ? " warn" : "";
  const input = kind === "number" ? `<input id="${id}" type="number" step="${step}" data-exf="${full}" data-num="1" value="${esc(v ?? "")}" placeholder="${esc(ph)}">`
    : rows > 1 ? `<textarea id="${id}" rows="${rows}" data-exf="${full}" ${room ? `data-room="${room.join(",")}"` : ""} ${lg ? `lang="${lg}"` : ""} placeholder="${esc(ph)}">${esc(v ?? "")}</textarea>`
    : `<input id="${id}" data-exf="${full}" ${room ? `data-room="${room.join(",")}"` : ""} ${lg ? `lang="${lg}"` : ""} value="${esc(v ?? "")}" placeholder="${esc(ph)}">`;
  return `<div class="exfield${bad}"><label for="${id}">${esc(label)}</label>${input}${room ? exMeterHtml(v, room) : ""}${msgs.length ? `<span class="exfmsg">${msgs.map((m) => esc(m.text)).join(" · ")}</span>` : ""}</div>`;
}
/* A Japanese and English pair, with the mark button over the Japanese. */
function exWords(i, base, sc, kind, { rowsJa = 2 } = {}) {
  const p = base ? `${base}.` : "";
  return `<div class="exwords"><div class="exmark"><button type="button" class="sm" data-exmark="scenes.${i}.${p}ja" title="${esc(tr("exe.marktip"))}"><mark>*</mark>${esc(tr("exe.mark"))}</button></div>
    ${exInput(i, `${p}ja`, { label: tr("exe.f.ja"), rows: rowsJa, room: exeRoom(kind, `${p}ja`, sc), sc, lang: "ja" })}
    ${exInput(i, `${p}en`, { label: tr("exe.f.en"), sc, lang: "en" })}</div>`;
}
function exMediaHtml(i, path, sc) {
  const ref = exGet(sc, path) || "", lib = exeLib(ref), a = lib ? exAsset(lib.id) : null, dur = Number(a?.duration) || 0, sec = Number(sc.sec) || 4;
  const people = a && ((a.person || 0) >= 0.05 || (a.faces || 0) > 0);
  const msgs = exFieldMsgs(i, path);
  const pick = EXE.pick?.path === `scenes.${i}.${path}`;
  return `<div class="exfield exmedia${msgs.some((m) => m.lv === "err") ? " bad" : ""}"><label>${esc(tr("exe.f.src"))}</label>
    <div class="exmedia-row"><span class="exmedia-th" style="${a?.url || a?.thumbs?.[0] ? `background-image:url('${a.url || thumb(a.thumbs[0], 240)}')` : ""}">${a ? "" : ico("image")}</span>
      <span class="exmedia-txt"><b>${lib?.app ? esc(tr("exe.appic")) : lib ? esc(`${tr(a?.kind === "video" ? "exe.clip" : "exe.photo")} ${lib.id}${lib.start != null ? ` @${exeClock(lib.start)} +${lib.len}s` : ""}`) : esc(tr("exe.nopic"))}</b>
        ${a?.file ? `<span class="meta">${esc(a.file)}${dur ? ` · ${exeClock(dur)}` : ""}</span>` : ""}${people ? `<span class="exppl">${ico("users", "sm")}${esc(tr("exe.people"))}</span>` : ""}</span>
      <button type="button" data-expick="scenes.${i}.${path}" aria-expanded="${pick}">${ico("search", "sm")}${esc(tr(lib ? "exe.change" : "exe.choose"))}</button></div>
    ${a?.kind === "video" && dur ? `<div class="exclip"><label>${esc(tr("exe.inpoint", { t: exeClock(lib.start || 0) }))}<input type="range" min="0" max="${Math.max(0, dur - (lib.len || sec)).toFixed(1)}" step="0.5" value="${lib.start || 0}" data-exclip="scenes.${i}.${path}" data-part="start"></label>
      <label>${esc(tr("exe.cliplen", { s: lib.len || sec }))}<input type="range" min="${Math.min(sec, dur).toFixed(1)}" max="${Math.min(dur, 12).toFixed(1)}" step="0.5" value="${lib.len || Math.min(dur, sec + 1)}" data-exclip="scenes.${i}.${path}" data-part="len"></label></div>` : ""}
    ${msgs.length ? `<span class="exfmsg">${msgs.map((m) => esc(m.text)).join(" · ")}</span>` : ""}
    ${pick ? exPickHtml() : ""}</div>`;
}
function exPickHtml() {
  const P = EXE.pick, items = P.items;
  return `<div class="expick" role="dialog" aria-label="${esc(tr("exe.choose"))}"><div class="row-tight">${ico("search", "sm")}<input type="search" data-expickq value="${esc(P.q)}" placeholder="${esc(tr("exe.picksearch"))}">
      <button type="button" class="sm${P.kind === "video" ? " on" : ""}" data-expickk="video">${esc(tr("exe.clips"))}</button><button type="button" class="sm${P.kind === "photo" ? " on" : ""}" data-expickk="photo">${esc(tr("exe.photos"))}</button>
      <button type="button" class="sm${P.fresh ? " on" : ""}" data-expickfresh="1" aria-pressed="${!!P.fresh}">${esc(tr("exe.fresh"))}</button>
      <button type="button" class="sm" data-expickclose="1" aria-label="${esc(tr("w.cancel"))}">${ico("x", "sm")}</button></div>
    ${exAppPics().length ? `<div class="expick-grid app">${exAppPics().map((p) => `<button type="button" class="expick-it" data-expickapp="${esc(p.ref)}" title="${esc(p.name)}" aria-label="${esc(p.name)}" style="background-image:url('${p.url}')"></button>`).join("")}</div>` : ""}
    ${items == null ? `<div class="skel"><i></i><i></i></div>` : !items.length && exAppPics().length ? "" : !items.length ? `<p class="meta">${esc(tr("exe.picknone"))}</p>`
      : `<div class="expick-grid">${items.slice(0, 60).map((x) => `<button type="button" class="expick-it" data-expickid="${x.id}" title="${esc(`${x.id} · ${x.file} · ${(x.tags || []).join(", ")}`)}" style="background-image:url('${x.thumbs?.[0] ? thumb(x.thumbs[0], 160) : ""}')">
        <span>${x.kind === "video" ? `${ico("play", "sm")}${exeClock(x.duration || 0)}` : ico("image", "sm")}</span>${(x.person || 0) >= 0.05 || (x.faces || 0) > 0 ? `<em title="${esc(tr("exe.people"))}">${ico("users", "sm")}</em>` : ""}${x.usedIn?.length ? `<b title="${esc(tr("exe.usedin", { n: x.usedIn.length }))}">${x.usedIn.length}×</b>` : ""}<i>${x.id}</i></button>`).join("")}</div>`}</div>`;
}
function exIconPick(i, path, cur) {
  return `<div class="exicons" role="radiogroup" aria-label="${esc(tr("exe.f.icon"))}">${Object.keys(EXE_ICON).map((n) => `<button type="button" role="radio" aria-checked="${cur === n}" class="${cur === n ? "on" : ""}" data-exicon="scenes.${i}.${path}" data-v="${n}" title="${n}">${exeSvg(n, 20)}</button>`).join("")}</div>`;
}
function exListHtml2(i, name, sc, kind) {
  const list = Array.isArray(sc[name]) ? sc[name] : [], lim = EXE_LIST[name] || { lo: 0, hi: 9 }, full = `scenes.${i}.${name}`;
  const msgs = exFieldMsgs(i, name);
  const row = (it, j) => {
    const p = `${name}.${j}`;
    const fields = name === "lines" ? exInput(i, p, { label: `${j + 1}`, room: exeRoom(kind, p, sc), sc, lang: "ja" })
      : `${kind === "icons" ? exIconPick(i, `${p}.icon`, it?.icon) : ""}${name === "hours" ? exInput(i, `${p}.at`, { label: tr("exe.f.at"), sc, ph: "07:00" }) : ""}${name === "bars" ? exInput(i, `${p}.value`, { label: tr("exe.f.value"), kind: "number", sc }) : ""}${name === "pins" ? exInput(i, `${p}.x`, { label: tr("sk.f.x"), kind: "number", step: 5, sc, ph: "0-100" }) + exInput(i, `${p}.y`, { label: tr("sk.f.y"), kind: "number", step: 5, sc, ph: "0-100" }) : ""}
        ${exInput(i, `${p}.ja`, { label: tr("exe.f.ja"), room: exeRoom(kind, `${p}.ja`, sc), sc, lang: "ja" })}${exInput(i, `${p}.en`, { label: tr("exe.f.en"), sc, lang: "en" })}`;
    return `<li><span class="exli-n">${j + 1}</span><div class="exli-f l-${name}">${fields}</div><span class="exli-a">${j ? `<button type="button" class="icon sm" data-exlist="${full}" data-op="up" data-j="${j}" aria-label="${esc(tr("exe.up"))}">${ico("chev-u", "sm")}</button>` : ""}<button type="button" class="icon sm" data-exlist="${full}" data-op="del" data-j="${j}" ${list.length <= lim.lo ? "disabled" : ""} aria-label="${esc(tr("exe.remove"))}">${ico("x", "sm")}</button></span></li>`;
  };
  return `<fieldset class="exlistf${msgs.some((m) => m.lv === "err") ? " bad" : ""}"><legend>${esc(tr(`exe.f.${name}`))} <span class="meta">${list.length} / ${lim.lo}–${lim.hi}</span></legend>
    <ol class="exli">${list.map(row).join("")}</ol>${list.length < lim.hi ? `<button type="button" class="sm" data-exlist="${full}" data-op="add">${ico("plus", "sm")}${esc(tr("exe.additem"))}</button>` : ""}
    ${msgs.length ? `<span class="exfmsg">${msgs.map((m) => esc(m.text)).join(" · ")}</span>` : ""}</fieldset>`;
}
function exObjHtml(i, key, sc, kind) {
  const v = sc[key] || {}, t = tr(`exe.f.${key}`);
  if (kind === "pair") return `<fieldset class="exobj"><legend>${esc(t)}</legend>${v.src != null ? exMediaHtml(i, `${key}.src`, sc) : exIconPick(i, `${key}.icon`, v.icon)}${exWords(i, key, sc, kind, { rowsJa: 1 })}</fieldset>`;
  if (kind === "compare") return `<fieldset class="exobj"><legend>${esc(t)}</legend>${exInput(i, `${key}.value`, { label: tr("exe.f.bigvalue"), sc, ph: "1,444 m" })}${exWords(i, key, sc, kind, { rowsJa: 2 })}</fieldset>`;
  if (kind === "inout") {
    const items = Array.isArray(v.items) ? v.items : [], path = `scenes.${i}.${key}.items`;
    return `<fieldset class="exobj"><legend>${esc(t)}</legend>${v.src != null ? exMediaHtml(i, `${key}.src`, sc) : exIconPick(i, `${key}.icon`, v.icon)}${exWords(i, key, sc, kind, { rowsJa: 2 })}
      <div class="sk-items"><span class="meta">${esc(tr("sk.f.items"))} ${items.length} / 3</span>${items.map((_, j) => exInput(i, `${key}.items.${j}`, { label: `${j + 1}`, room: exeRoom(kind, `${key}.items.${j}`, sc), sc, lang: "ja" })).join("")}
      ${items.length < 3 ? `<button type="button" class="sm" data-exlist="${path}" data-op="add">${ico("plus", "sm")}${esc(tr("exe.additem"))}</button>` : ""}${items.length ? `<button type="button" class="sm" data-exlist="${path}" data-op="del" data-j="${items.length - 1}">${ico("x", "sm")}${esc(tr("exe.remove"))}</button>` : ""}</div></fieldset>`;
  }
  if (kind === "myth") return `<fieldset class="exobj"><legend>${esc(t)}</legend>${exWords(i, key, sc, kind, { rowsJa: 2 })}</fieldset>`;
  if (key === "compare") return `<fieldset class="exobj"><legend>${esc(t)}</legend>${exInput(i, "compare.value", { label: tr("exe.f.value"), kind: "number", sc })}${exWords(i, "compare.label", sc, kind, { rowsJa: 1 })}</fieldset>`;
  return `<fieldset class="exobj"><legend>${esc(t)}</legend>${exWords(i, key, sc, kind, { rowsJa: 1 })}</fieldset>`;
}
/* A drawn scene: what is in it, each with its place, its size and how it moves. The names come from shared/drawings.json;
   anything finer (paths, times, moods) is under Code, or a sentence to your assistant. */
const exDrawings = () => EX.list?.drawings || EX.drawings || { things: {}, skies: [], grounds: [], weathers: [], motions: [], text: [] };
const exPick = (path, label, now, all, name = (v) => exWord(v)) => `<label class="exdw"><span>${esc(label)}</span><select data-exf="${path}" data-sel="1"><option value="">${esc(tr("exe.d.none"))}</option>${all.map((v) => `<option value="${esc(v)}"${now === v ? " selected" : ""}>${esc(name(v))}</option>`).join("")}</select></label>`;
const exWord = (v) => (tr(`exe.d.${v}`) === `exe.d.${v}` ? v : tr(`exe.d.${v}`));
function exThingsHtml(i, sc) {
  const D = exDrawings(), list = Array.isArray(sc.things) ? sc.things : [], at = `scenes.${i}.things`;
  const row = (o, j) => `<li class="exthing">${exPick(`${at}.${j}.is`, tr("exe.d.what"), o.is, Object.keys(D.things), (v) => D.things[v]?.[lang] || v)}
    ${(D.text || []).includes(o.is) ? exInput(i, `things.${j}.text`, { label: tr("exe.d.text"), sc }) : exPick(`${at}.${j}.do`, tr("exe.d.do"), o.do, D.motions)}
    ${exInput(i, `things.${j}.x`, { label: "←→ %", kind: "number", step: 1, sc })}${exInput(i, `things.${j}.y`, { label: "↑↓ %", kind: "number", step: 1, sc })}${exInput(i, `things.${j}.size`, { label: tr("exe.d.size"), kind: "number", step: 0.1, sc, ph: "1" })}
    <button type="button" class="icon sm" data-exlist="${at}" data-op="del" data-j="${j}" ${list.length < 2 ? "disabled" : ""} aria-label="${esc(tr("exe.remove"))}">${ico("x", "sm")}</button></li>`;
  return `<fieldset class="exobj exthings"><legend>${esc(tr("exe.f.things"))} <span class="meta">${list.length} / ${D.most || 24}</span></legend><ol>${list.map(row).join("")}</ol>
    ${list.length < (D.most || 24) ? `<button type="button" class="sm" data-exlist="${at}" data-op="add">${ico("plus", "sm")}${esc(tr("exe.additem"))}</button>` : ""}<p class="meta">${esc(tr("exe.d.more"))}</p></fieldset>`;
}
/* The scene's facts: chips for each it cites, a search over the registry to attach one, and each number in its words
   marked grounded or not (from the checker's sentences). */
function exFactsHtml(i, sc) {
  const fm = exFactMap(), mine = Array.isArray(sc.facts) ? sc.facts : [], all = EXE.facts?.facts || [];
  const bad = new Set(exeMsgs(EX.res).filter((m) => m.scene === i).map((m) => (/「([^」]+)」 \([^)]*\) is not in a fact/.exec(m.text) || [])[1]).filter(Boolean));
  const nums = [...new Set((String(sc.ja || "") + " " + String(sc.en || "") + " " + (sc.big || "") + " " + (sc.value ?? "")).replace(/\*/g, "").match(/\d[\d,.:]*/g) || [])];
  const q = EXE.factQ.trim().toLowerCase(), hits = q ? all.filter((f) => !mine.includes(f.id) && `${f.id} ${f.ja} ${f.en} ${(f.numbers || []).join(" ")}`.toLowerCase().includes(q)).slice(0, 6) : [];
  return `<fieldset class="exfacts"><legend>${ico("shield", "sm")} ${esc(tr("exe.t.facts"))}</legend>
    ${nums.length ? `<div class="exnums">${nums.map((n) => { const no = [...bad].some((b) => b.includes(n) || n.includes(b)); const cites = EXE.facts?.available ? exeCited(exDoc()).length : 0; return `<span class="exnum ${no ? "no" : cites ? "ok" : "un"}" title="${esc(tr(no ? "exe.num.no" : cites ? "exe.num.ok" : "exe.num.un"))}">${no ? "✗" : cites ? "✓" : "?"} ${esc(n)}</span>`; }).join("")}</div>` : ""}
    <div class="exchips">${mine.map((id) => { const f = fm[id]; return `<span class="exfact${f ? "" : " bad"}" title="${esc(f ? `${f.ja}\n${f.source?.publisher || ""}` : tr("exe.factunknown"))}">${esc(id)}<button type="button" data-exfactdel="${i}" data-id="${esc(id)}" aria-label="${esc(tr("exe.remove"))}">${ico("x", "sm")}</button></span>`; }).join("")}</div>
    ${EXE.facts?.available ? `<div class="row-tight">${ico("search", "sm")}<input type="search" data-exfactq value="${esc(EXE.factQ)}" placeholder="${esc(tr("exe.factfind"))}" aria-label="${esc(tr("exe.factfind"))}"></div>
      ${hits.length ? `<ul class="exfacthits">${hits.map((f) => `<li><button type="button" data-exfactadd="${i}" data-id="${esc(f.id)}"><b>${esc(f.id)}</b><span lang="ja">${esc(f.ja)}</span><span class="meta">${esc((f.numbers || []).join(" · "))}</span></button></li>`).join("")}</ul>` : ""}`
      : `<p class="meta">${esc(tr(EXE.facts ? "exe.noregistry" : "exe.readingfacts"))}</p>`}</fieldset>`;
}
function exFormHtml(doc, i) {
  const sc = doc?.scenes?.[i]; if (!sc) return `<p class="meta">${esc(tr("exe.noscene"))}</p>`;
  const kind = sc.kind, [icon, color] = EXE_KIND[kind] || ["info", "#555"], m = exeMsgs(EX.res).filter((x) => x.scene === i && !x.field);
  const field = (k) => {
    if (k === "src") return exMediaHtml(i, "src", sc);
    const lesson = lsFieldHtml(i, k, sc);  // js/71-lessons.js
    if (lesson) return lesson;
    if (["items", "steps", "hours", "bars", "lines", "pins"].includes(k)) return exListHtml2(i, k, sc, kind);
    if (["from", "to", "left", "right", "label", "compare", "myth", "fact"].includes(k)) return exObjHtml(i, k, sc, kind);
    if (k === "things") return exThingsHtml(i, sc);
    if (["sky", "ground", "weather"].includes(k)) return `<div class="exfield">${exPick(`scenes.${i}.${k}`, tr(`exe.d.${k}`), sc[k], exDrawings()[`${k}s`.replace("skys", "skies")] || [])}</div>`;
    if (k === "icon") return `<div class="exfield"><label>${esc(tr("exe.f.icon"))}</label>${exIconPick(i, "icon", sc.icon)}</div>`;
    if (k === "tod" || k === "stamp") {
      const opts = k === "tod" ? [["", "sk.tod.auto"], ["morning", "sk.tod.morning"], ["day", "sk.tod.day"], ["dusk", "sk.tod.dusk"], ["night", "sk.tod.night"]] : [["", "sk.stamp.on"], ["false", "sk.stamp.off"]];
      return `<div class="exfield"><label for="exf-${k}${i}">${esc(tr(`sk.f.${k}`))}</label><select id="exf-${k}${i}" data-exf="scenes.${i}.${k}" data-sel="1">${opts.map(([v, l]) => `<option value="${v}"${String(sc[k] ?? "") === v ? " selected" : ""}>${esc(tr(l))}</option>`).join("")}</select></div>`;
    }
    if (k === "ending") return `<div class="exfield"><label for="exf-e${i}">${esc(tr("exe.f.ending"))}</label><select id="exf-e${i}" data-exf="scenes.${i}.ending" data-sel="1">${["", "page", "print", "stamp", "split", "shade"].map((v) => `<option value="${v}"${String(sc.ending ?? "") === v ? " selected" : ""}>${esc(tr(`exe.e.${v || "auto"}`))}</option>`).join("")}</select></div>`;
    if (k === "mascot") return `<div class="exfield"><label for="exf-m${i}">${esc(tr("exe.f.mascot"))}</label><select id="exf-m${i}" data-exf="scenes.${i}.mascot" data-sel="1">${[["", "exe.m.none"], ["true", "exe.m.auto"], ["tl", "exe.m.tl"], ["tr", "exe.m.tr"], ["bl", "exe.m.bl"], ["br", "exe.m.br"]].map(([v, l]) => `<option value="${v}"${String(sc.mascot ?? "") === v ? " selected" : ""}>${esc(tr(l))}</option>`).join("")}</select></div>`;
    const num = ["value", "decimals", "count", "min", "max", "of", "base"].includes(k) && kind !== "compare";
    return exInput(i, k, { label: tr(`exe.f.${k}`), kind: num ? "number" : "text", step: k === "count" || k === "decimals" ? 1 : 0.1, sc });
  };
  return `<div class="exform" style="--k:${color}">
    <div class="exform-h"><span class="exkind">${ico(icon, "sm")}${esc(tr(`exe.k.${kind}`))}</span><span class="meta">${esc(tr("exe.sceneof", { n: i + 1, of: doc.scenes.length }))}</span><span class="grow"></span>
      <span class="exsec"><button type="button" class="icon sm" data-exsec="${i}" data-d="-0.5" aria-label="−0.5 s">−</button><b>${esc(String(sc.sec))}s</b><button type="button" class="icon sm" data-exsec="${i}" data-d="0.5" aria-label="+0.5 s">+</button></span>
      <button type="button" class="icon sm" data-exdup="${i}" title="${esc(tr("exe.dup"))}" aria-label="${esc(tr("exe.dup"))}">${ico("copy", "sm")}</button>
      <button type="button" class="icon sm" data-exdel="${i}" title="${esc(tr("exe.del"))}" aria-label="${esc(tr("exe.del"))}" ${doc.scenes.length <= 1 ? "disabled" : ""}>${ico("trash", "sm")}</button></div>
    ${exMsgListHtml(m)}
    ${exWords(i, "", sc, kind, { rowsJa: (EXE_ROOM[kind] || [0, 2])[1] })}
    ${exInput(i, "say", { label: tr("exe.f.say"), rows: 2, sc, ph: tr("exe.say.ph") })}
    <div class="exgrid">${(EXE_FIELDS[kind] || []).map(field).join("")}</div>
    ${exFactsHtml(i, sc)}</div>`;
}
/* The explainer's look (BL-184): Auto (the studio draws the least-seen skin and keeps it; a made draft says which) or one
   skin named in the script. */
function exSkinHtml(doc) {
  const cur = doc?.skin && doc.skin !== "auto" ? doc.skin : "", row = (EX.list?.scripts || []).find((x) => x.slug === EX.sel);
  const drawn = !cur && row?.skinDrawn && row.skin ? row.skin : "";
  const chip = (id, label, sw) => `<button type="button" role="radio" aria-checked="${cur === id}" class="sk-chip${cur === id ? " on" : ""}" data-exskin="${id}">${sw}<span>${esc(label)}</span></button>`;
  return `<div class="sk-row" role="radiogroup" aria-label="${esc(tr("sk.skin"))}" title="${esc(tr("sk.tip"))}"><span class="meta">${esc(tr("sk.skin"))}</span>
    ${chip("", drawn ? tr("sk.autoNow", { s: tr(`sk.n.${drawn}`) }) : tr("sk.auto"), `<i class="sk-sw auto">${ico("refresh", "sm")}</i>`)}
    ${EXE_SKINS.map(([id, bg, ink, acc]) => chip(id, tr(`sk.n.${id}`), `<i class="sk-sw" style="background:${bg === "tint" ? `color-mix(in srgb, ${esc(doc?.accent || "#c8321f")} 28%, #f3ede1)` : bg};color:${ink}"><b style="background:${acc}"></b>あ</i>`)).join("")}</div>`;
}
/* What the explainer sounds like: who reads it, which music, which effects. The same words as App videos (38-app-film.js). */
function exSoundHtml(doc) {
  const v = doc?.voice && typeof doc.voice === "object" ? doc.voice : { kind: doc?.voice || "off" }, m = doc?.music || "auto", fx = doc?.effects || "full";
  const taught = doc?.learn?.lang || "", own = v.kind === "own", ja = doc?.lang ? doc.lang === "ja" : /[\u3040-\u30ff]/.test(JSON.stringify(doc?.scenes || [])), voices = (EX.list?.voices || []).filter((x) => x.lang.toLowerCase().startsWith(ja ? "ja" : "en"));
  const who = v.kind === "computer" ? (String(v.id || "").startsWith("paid:") ? v.id : (voices.find((x) => x.id === v.id) || voices[0])?.id || "") : "off";
  const opt = (val, text, on) => `<option value="${esc(val)}" ${on ? "selected" : ""}>${esc(text)}</option>`, tracks = EX.list?.music || [];
  const pick = (k, label, body) => `<label><span class="meta">${esc(label)}</span><select data-exsound="${k}">${body}</select></label>`;
  return `<div class="sk-row exsound">
    ${pick("voice", tr("pf_a.voice"), opt("off", tr("pf_a.v.off"), who === "off" && !own) + opt("own", tr("pf_a.v.own"), own) + voices.map((x) => opt(x.id, x.natural ? vcFull(x) : `${tr("pf_a.v.computer")}: ${x.name}`, x.id === who)).join("") + lsPaidOpts(ja ? "ja" : "en", who, opt))}
    ${taught ? lsVoicePick(taught, v, pick, opt) : ""}${pick("music", tr("pf_a.music"), (tracks.length ? opt("auto", tr("pf_a.m.lib"), m === "auto") : "") + opt("made", tr("pf_a.m.auto"), m === "made" || (m === "auto" && !tracks.length)) + opt("off", tr("pf_a.m.off"), m === "off")
      + tracks.map((t) => opt(`lib:${t.id}`, t.title, m.id === t.id)).join(""))}
    ${pick("effects", tr("pf_a.fx"), ["full", "soft", "off"].map((x) => opt(x, tr(`pf_a.fx.${x}`), x === fx)).join(""))}</div>`;
}
function exBoardHtml(doc) {
  if (doc?.film) return ffBoardHtml(doc);  // made elsewhere: 75-finished.js
  if (doc?.trick) return tkBoardHtml(doc);  // carried by one picture idea: 76-tricks.js
  return `${plStripHtml()}${hzHtml(doc)}${exSkinHtml(doc)}${mxHtml(doc)}${exSoundHtml(doc)}${exFilmHtml(doc)}${lsVoiceHtml(doc)}<div class="exscene">${exPhoneHtml(doc, EXE.scene)}${exFormHtml(doc, EXE.scene)}</div>`;
}
function exReadHtml(doc) {
  const lines = exeReadLines(doc, EXE.facts?.available ? exFactMap() : null, (k) => tr(`exe.k.${k}`).toUpperCase());
  return `<div class="exread"><div class="exread-h">${why("exe.readhint")}<span class="grow"></span><button type="button" data-excopyread="1" data-kind="send">${ico("copy", "sm")}${esc(tr("exe.copy"))}</button></div>
    <ol class="exread-l">${lines.map((l) => l === "" ? `<li class="gap"></li>` : `<li class="${/^ {4}/.test(l) ? "sub" : /^\[\d+\]/.test(l) ? "note" : ""}" lang="ja">${esc(l.trim()).replace(/(https:\/\/[^\s<]+)/g, (u) => `<a href="${escUrl(u.replace(/&amp;/g, "&"))}" target="_blank" rel="noopener">${u}</a>`)}</li>`).join("")}</ol></div>`;
}
function exCapHtml(doc) {
  const tags = (doc?.tags || []).filter((t) => typeof t === "string"), hash = tags.map((t) => "#" + t.replace(/^#/, "").replace(/\s+/g, "")).join(" ");
  const fm = exFactMap(), cited = exeCited(doc).map((id) => fm[id]).filter(Boolean);
  const sources = cited.length ? `出典 / Sources\n${cited.map((f) => `・${f.source?.publisher || f.source?.title || f.id}${f.source?.url ? " " + f.source.url : ""}`).join("\n")}` : "";
  const ig = String(doc?.ig || ""), igFull = ig.includes("#") ? ig : [ig, tags.slice(0, 5).map((t) => "#" + t.replace(/^#/, "")).join(" ")].filter(Boolean).join("\n\n");
  const count = (n, max) => `<span class="excount${n > max ? " bad" : ""}">${n} / ${max}</span>`;
  const ta = (k, rows, ph) => `<textarea data-exf="${k}" rows="${rows}" lang="ja" placeholder="${esc(ph)}">${esc(doc?.[k] || "")}</textarea>`;
  return `<div class="excaps">
    <section class="excap yt"><h3>${netLogo("youtube", "sm")} YouTube Shorts</h3>
      <label>${esc(tr("exe.cap.title"))} ${count(String(doc?.title || "").length, 100)}</label><input data-exf="title" value="${esc(doc?.title || "")}" lang="ja">
      <label>${esc(tr("exe.cap.desc"))} ${count(String(doc?.yt || "").length + (hash ? hash.length + 2 : 0) + (sources ? sources.length + 2 : 0), 5000)}</label>${ta("yt", 4, "")}
      <div class="excap-prev"><b lang="ja">${esc(doc?.title || "")}</b><p lang="ja">${esc(doc?.yt || "").replace(/\n/g, "<br>")}</p>${hash ? `<p class="exhash">${esc(hash)}</p>` : ""}${sources ? `<pre class="exsrc">${esc(sources)}</pre>` : `<p class="meta">${esc(tr(exeCited(doc).length && !EXE.facts?.available ? "exe.noregistry" : "exe.cap.nosrc"))}</p>`}</div></section>
    <section class="excap ig"><h3>${netLogo("instagram", "sm")} Instagram · Facebook</h3>
      <label>${esc(tr("exe.cap.caption"))} ${count(igFull.length, 2200)}</label>${ta("ig", 5, "")}
      <div class="excap-prev"><p lang="ja">${esc(igFull).replace(/\n/g, "<br>")}</p></div></section>
    <section class="excap tags"><h3>${ico("type", "sm")} ${esc(tr("exe.cap.tags"))}</h3><input data-exf="tags" data-tags="1" value="${esc(tags.join(", "))}" lang="ja">${why("exe.cap.tagshint")}</section>
    <section class="excap ask"><label class="meta"><input type="checkbox" data-exf="ask" ${doc?.ask ? "checked" : ""}> ${esc(tr("exe.cap.ask"))}</label>${why("exe.cap.asktip")}</section></div>`;
}
function exFactsTabHtml(doc) {
  const fm = exFactMap(), cited = exeCited(doc), rep = EX.res?.repeats?.facts || [], today = new Date().toISOString().slice(0, 10);
  if (!EXE.facts) return loadingHtml(tr("exe.t.facts"));
  const scenesOf = (id) => (doc?.scenes || []).map((s, i) => (Array.isArray(s?.facts) && s.facts.includes(id) ? i + 1 : 0)).filter(Boolean);
  const whole = (id) => Array.isArray(doc?.facts) && doc.facts.includes(id);
  return `<div class="exfx">${!EXE.facts.available ? `<p class="notice">${ico("info", "sm")} ${esc(tr("exe.noregistry"))}</p>` : ""}
    ${cited.length ? `<table class="exfx-t"><thead><tr><th>${esc(tr("exe.fx.fact"))}</th><th>${esc(tr("exe.fx.source"))}</th><th>${esc(tr("exe.fx.read"))}</th><th>${esc(tr("exe.fx.scenes"))}</th><th>${esc(tr("exe.fx.others"))}</th></tr></thead><tbody>
      ${cited.map((id, k) => { const f = fm[id], r = rep.find((x) => x.id === id), old = f?.expires && f.expires < today;
        return `<tr class="${!f || old ? "bad" : ""}"><td><b>[${k + 1}] ${esc(id)}</b>${f ? `<span lang="ja">${esc(f.ja)}</span><span class="meta">${esc(f.en || "")}</span>` : EXE.facts.available ? `<span class="badline">${esc(tr("exe.factunknown"))}</span>` : ""}${old ? `<span class="badline">${esc(tr("exe.expired", { d: f.expires }))}</span>` : ""}</td>
          <td>${f?.source ? `${esc(f.source.publisher || f.source.title || "")}${f.source.url ? `<br><a href="${escUrl(f.source.url)}" target="_blank" rel="noopener">${esc(f.source.title || f.source.url)} ↗</a>` : ""}` : "–"}</td>
          <td>${esc(f?.source?.read || "–")}</td><td>${whole(id) ? `<span class="meta">${esc(tr("exe.fx.whole"))}</span> ` : ""}${scenesOf(id).map((n) => `<button type="button" class="linkbtn" data-exgo="${n - 1}">${n}</button>`).join(" ") || (whole(id) ? "" : "–")}</td><td>${r ? `<span class="warnline">${esc(tr("exe.fx.used", { n: r.count }))}</span>` : "0"}</td></tr>`; }).join("")}</tbody></table>`
      : `<p class="meta">${esc(tr("exe.fx.none"))}</p>`}
    ${EXE.facts.available ? `<details class="exfx-all"><summary>${esc(tr("exe.fx.all", { n: (EXE.facts.facts || []).length }))}</summary><ul>${(EXE.facts.facts || []).map((f) => `<li><b>${esc(f.id)}</b> <span class="meta">#${esc(f.topic || "")}</span> <span lang="ja">${esc(f.ja)}</span>${cited.includes(f.id) ? "" : ` <button type="button" class="sm" data-exfactadd="-1" data-id="${esc(f.id)}" data-kind="do">${ico("plus", "sm")}${esc(tr("exe.fx.cite"))}</button>`}</li>`).join("")}</ul></details>` : ""}</div>`;
}
function exCodeHtml() {
  const text = EX.text, lines = text.split("\n").length, marks = new Map(), at = exeJsonLines(text);
  for (const m of exeMsgs(EX.res)) {
    const ln = m.scene != null ? at.scenes[m.scene] : at.keys[m.field] ?? at.keys[(/^([a-z]+)/.exec(m.raw) || [])[1]];
    if (ln != null) marks.set(ln, marks.get(ln) === "err" ? "err" : m.lv);
  }
  let errLine = null;
  if (EXE.jsonErr) { const p = /position (\d+)/.exec(EXE.jsonErr); if (p) errLine = text.slice(0, +p[1]).split("\n").length - 1; marks.set(errLine ?? 0, "err"); }
  return `<div class="excode"><div class="excode-h"><button type="button" data-exformat="1" ${EXE.jsonErr ? "disabled" : ""}>${ico("layers", "sm")}${esc(tr("exe.format"))}</button>
      ${EXE.jsonErr ? `<span class="badline">${ico("alert", "sm")} ${esc(tr("ex.badjson", { e: EXE.jsonErr }))}${errLine != null ? ` · ${esc(tr("exe.line", { n: errLine + 1 }))}` : ""}</span>` : `${why("exe.codehint")}`}</div>
    <div class="excode-b"><ol class="excode-n" aria-hidden="true">${Array.from({ length: lines }, (_, k) => `<li class="${marks.get(k) || ""}" ${marks.get(k) ? `title="${esc(exeMsgs(EX.res).filter((m) => (m.scene != null ? at.scenes[m.scene] : at.keys[m.field]) === k).map((m) => m.raw).join("\n"))}"` : ""}>${k + 1}</li>`).join("")}</ol>
      <div class="excode-w"><pre class="excode-p" aria-hidden="true">${exeHighlight(text)}\n</pre><textarea id="exText" data-extext spellcheck="false" aria-label="${esc(tr("ex.script"))}" ${EX.for !== EX.sel ? "disabled" : ""}>${esc(text)}</textarea></div></div>
    <details class="ex-kinds"><summary class="meta">${esc(tr("ex.kinds"))}</summary><table>${EX_KINDS.map(([k, f]) => `<tr><th>${k}</th><td>${esc(f)}</td></tr>`).join("")}<tr><th>icon</th><td>${esc(EX_ICONS)}</td></tr></table></details></div>`;
}
function renderExplainer() {
  exLoad(); exLoadFacts();
  // Until the reels and this script have loaded, look again shortly (a first visit by address had nothing to repaint it).
  const again = () => { clearTimeout(EXE.retry); EXE.retry = setTimeout(() => { if (page === "explainer") { if (atHome()) renderHome(true); else again(); } }, 800); };
  if (!overviewLoaded) { $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.explainer")])}</div>${loadingHtml(tr("nav.explainer"))}`; again(); return; }
  if (EX.wall) {  // every explainer on the wall; one script has its own address (69-wall.js)
    $("#home").innerHTML = `<div class="pagehead rhead">${crumbs([tr("nav.reels"), "#/reels"], [tr("nav.explainer")])}${why("ex.lead")}<span class="grow"></span>${wlViewHtml()}<a class="btn primary" href="#/explainer/new" data-kind="make">${ico("plus", "sm")}${esc(tr("ex.new"))}</a></div>${EX.list ? wlHtml() : loadingHtml(tr("nav.explainer"))}`;
    return;
  }
  const rows = exRows().map((x) => ({ ...x, ...((EX.list?.scripts || []).find((s) => s.slug === x.slug) || {}), r: x.r }));
  if (!EX.sel) exOpen(rows[0]?.slug || "new");
  const cur = rows.find((x) => x.slug === EX.sel) || null, r = cur?.r || null;
  if (EX.for === EX.sel && EXE.loadedFor !== EX.sel) { EXE.loadedFor = EX.sel; EXE.loaded = EX.text; EXE.scene = 0; EXE.view = ""; EXE.pick = null; EX.res = null; exAutoCheck(true); }
  const doc = exDoc();
  if (doc?.scenes && EXE.scene >= doc.scenes.length) EXE.scene = Math.max(0, doc.scenes.length - 1);
  const tab = EX_TABS.some(([k]) => k === EXE.tab) ? EXE.tab : "board";
  const failed = EX.for !== EX.sel && !!EX.fail, loading = EX.for !== EX.sel && !failed;
  if (loading || !EX.list) again();
  const body = loading ? loadingHtml(tr("nav.explainer")) : failed ? `<div class="empty"><b>${ico("alert", "sm")} ${esc(tr("exe.notopen"))}</b><span class="meta">${esc(EX.fail)}</span><button type="button" data-exretry="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("sys.retry"))}</button></div>` : tab === "code" ? exCodeHtml() : !doc ? `<div class="notice bad">${ico("alert", "sm")} ${esc(tr("exe.fixjson"))} <button type="button" data-extab="code" data-kind="open">${esc(tr("exe.t.code"))}</button></div>`
    : tab === "read" ? exReadHtml(doc) : tab === "captions" ? exCapHtml(doc) : tab === "facts" ? exFactsTabHtml(doc) : exBoardHtml(doc);
  const focus = exFocusKeep();
  $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.reels"), "#/reels"], [tr("nav.explainer")])}${why("ex.lead")}</div>
    <div class="ex-md${EX.start && EX.sel === "new" ? " start" : ""}">${EX.start && EX.sel === "new" ? "" : exListHtml(rows)}<section class="ex-detail panel" aria-label="${esc(cur?.title || EX.sel || "")}">${EX.start && EX.sel === "new" ? `${plStartHtml()}</section></div>` : `${exHeadHtml(cur, r, doc)}
      ${EXE.sumOpen && EX.res ? `<div class="exsumlist">${exMsgListHtml(exeMsgs(EX.res))}</div>` : ""}
      <nav class="extabs" role="tablist" aria-label="${esc(tr("nav.explainer"))}">${EX_TABS.map(([k, l, ic]) => `<button role="tab" aria-selected="${tab === k}" class="${tab === k ? "on" : ""}" data-extab="${k}">${ico(ic, "sm")}<span>${esc(tr(l))}</span></button>`).join("")}</nav>
      <div class="extab-b t-${tab}">${body}</div>
      ${r ? `<div class="ex-out">${r.rendered && !r.house ? netStrip(r) : ""}${vxNumHtml(r, true)}</div>` : ""}</section></div>`}`;
  exFocusRestore(focus);
  if (tab === "code") exCodeSync();
  document.getElementById(`exb${EXE.scene}`)?.scrollIntoView({ block: "nearest", inline: "nearest" });
}
/* Keep the caret where it was across a repaint (a field is found again by its path). */
function exFocusKeep() {
  const a = document.activeElement; if (!a || !$("#home").contains(a)) return null;
  const key = a.dataset?.exf ? `[data-exf="${a.dataset.exf}"]` : a.id ? `#${a.id}` : a.matches?.("[data-exq]") ? "[data-exq]" : a.matches?.("[data-exfactq]") ? "[data-exfactq]" : a.matches?.("[data-expickq]") ? "[data-expickq]" : null;
  return key ? { key, s: a.selectionStart, e: a.selectionEnd, top: a.scrollTop } : null;
}
function exFocusRestore(f) {
  if (!f) return; const el = document.querySelector(`#home ${f.key}`); if (!el) return;
  el.focus({ preventScroll: true }); try { if (f.s != null) el.setSelectionRange(f.s, f.e); } catch { /* a number or select */ } el.scrollTop = f.top || 0;
}
/* The marks repainted in place (filmstrip, head, the line under the tabs, field borders): the field being typed in is
   never replaced, so an IME composition is never broken. */
function exPaintMarks() {
  const doc = exDoc();
  const meta = document.getElementById("exHeadMeta"); if (meta) { const s = meta.querySelector(".exsum"); if (s) s.outerHTML = exSumHtml(); else meta.insertAdjacentHTML("beforeend", exSumHtml()); }
  const strip = document.getElementById("plStrip"); if (strip) strip.outerHTML = plStripHtml();
  mxPaint();
  const film = document.getElementById("exFilm"); if (film && doc) film.outerHTML = exFilmHtml(doc);
  const code = document.querySelector(".excode-n"); if (code && EXE.tab === "code" && !document.activeElement?.matches?.("[data-extext]")) renderHome(true);
  document.querySelectorAll("#home [data-exf]").forEach((el) => {
    const m = /^scenes\.(\d+)\.(.+)$/.exec(el.dataset.exf); if (!m) return;
    const msgs = exFieldMsgs(+m[1], m[2].split(".")[0]), box = el.closest(".exfield"); if (!box) return;
    box.classList.toggle("bad", msgs.some((x) => x.lv === "err")); box.classList.toggle("warn", !msgs.some((x) => x.lv === "err") && msgs.length > 0);
  });
}
function exCodeSync() {
  const ta = $("#exText"), pre = document.querySelector(".excode-p"), nums = document.querySelector(".excode-n"); if (!ta || !pre) return;
  ta.addEventListener("scroll", () => { pre.scrollTop = ta.scrollTop; pre.scrollLeft = ta.scrollLeft; if (nums) nums.scrollTop = ta.scrollTop; });
}

/* ---------- what the person does ---------- */
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.matches?.("[data-extext]")) {
    EX.text = t.value; exDoc(); exAutoCheck();
    const pre = document.querySelector(".excode-p"); if (pre) pre.innerHTML = exeHighlight(EX.text) + "\n";
    return;
  }
  if (t.matches?.("[data-exfolder]")) { EX.folder = t.value; return; }
  if (t.matches?.("[data-exq]")) { EXE.q = t.value; renderHome(true); return; }
  if (t.matches?.("[data-exfactq]")) { EXE.factQ = t.value; renderHome(true); return; }
  if (t.matches?.("[data-expickq]")) { EXE.pick.q = t.value; clearTimeout(EXE.pick.t); EXE.pick.t = setTimeout(exPickSearch, 350); return; }
  if (t.matches?.("[data-exclip]")) {
    const doc = exClone(exDoc()), path = t.dataset.exclip, cur = exeLib(exGet(doc, path)), sec = Number(exGet(doc, path.split(".").slice(0, 2).join("."))?.sec) || 4;
    if (!cur) return;
    const start = t.dataset.part === "start" ? +t.value : cur.start || 0, len = t.dataset.part === "len" ? +t.value : cur.len || sec;
    exSetPath(doc, path, `lib:${cur.id}@${start}+${len}`); exCommit(doc, false);
    const film = document.querySelector("#home video.exmock-pic"); if (film && t.dataset.part === "start") film.currentTime = start;  // the picture follows the slider
    t.closest("label").firstChild.textContent = tr(t.dataset.part === "start" ? "exe.inpoint" : "exe.cliplen", { t: exeClock(start), s: len });
    return;
  }
  if (!t.matches?.("[data-exf]") || t.dataset.sel) return;
  const doc = exClone(exDoc() || {});
  let v = t.type === "checkbox" ? t.checked : t.value;  // unticked is said: a missing "ask" keeps the one the script had
  if (t.dataset.num) v = v === "" ? undefined : Number(v);
  else if (t.dataset.tags) v = v.split(/[,、\n]/).map((x) => x.trim()).filter(Boolean);
  exSetPath(doc, t.dataset.exf, v); exCommit(doc, false);
  if (t.dataset.room) { const m = t.closest(".exfield")?.querySelector("[data-exfit]"); if (m) m.outerHTML = exMeterHtml(t.value, t.dataset.room.split(",").map(Number)); }
});
// A field left: everything that shows its words (the filmstrip, the frame, Read) is drawn again.
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches?.("[data-exsort]")) { EXE.sort = t.value; renderHome(true); return; }
  if (t.matches?.("[data-exst]")) { EXE.status = t.value; renderHome(true); return; }
  if (t.matches?.("[data-extopic]")) { EXE.topic = t.value; renderHome(true); return; }
  if (t.matches?.("[data-exsound]")) {
    const doc = exClone(exDoc()), k = t.dataset.exsound, v = t.value;
    if (k === "voice") { if (v === "off") delete doc.voice; else if (v === "own") doc.voice = { ...(typeof doc.voice === "object" ? doc.voice : {}), kind: "own" }; else doc.voice = { ...(typeof doc.voice === "object" ? doc.voice : {}), kind: "computer", id: v }; }
    else if (k === "learn") doc.voice = { ...(typeof doc.voice === "object" ? doc.voice : { kind: "computer" }), learn: { ...doc.voice?.learn, id: v } };
    else if (k === "music") { if (v === "auto") delete doc.music; else doc.music = v.startsWith("lib:") ? { id: v.slice(4) } : v; }
    else if (v === "full") delete doc.effects; else doc.effects = v;
    exCommit(doc); return;
  }
  if (t.matches?.("[data-exf][data-sel]")) { const doc = exClone(exDoc()); const v = t.value; exSetPath(doc, t.dataset.exf, v === "" ? undefined : v === "true" ? true : v === "false" ? false : v); if (/\.things\.\d+\.is$/.test(t.dataset.exf)) exSetPath(doc, t.dataset.exf.replace(/is$/, "of"), undefined); exCommit(doc); return; }
  if (t.matches?.("[data-exf], [data-exclip]") && page === "explainer") exSettle();
});
/* 30 Dec 2026: "change" comes before the next field has the cursor, and a click begins while the button is still down. Drawing
   the page right then took both away: words typed into the next field were lost, and Save needed a second press. */
let exPressed = false;
document.addEventListener("pointerdown", () => { exPressed = true; }, true);
for (const k of ["pointerup", "pointercancel"]) document.addEventListener(k, () => { exPressed = false; }, true);
function exSettle() {
  const draw = () => setTimeout(() => { if (page === "explainer") renderHome(true); });
  if (exPressed) document.addEventListener("pointerup", draw, { once: true }); else draw();
}
async function exPickSearch() {
  const P = EXE.pick; if (!P) return;
  P.items = null; renderHome(true);
  try { const r = await post("/api/library", { query: P.q, filters: { ...(P.kind ? { kind: P.kind } : {}), ...(P.fresh ? { unused: true } : {}) }, limit: 120 }); if (EXE.pick === P) P.items = r.items || []; }
  catch (err) { if (EXE.pick === P) P.items = []; toast(`${ico("alert", "sm")} ${esc(err.message)}`); }
  if (page !== "explainer" || !atHome()) return;
  renderHome(true);
  if (EXE.pick !== P || P.seen) return;
  P.seen = true;  // opened below the visible part: brought into view once, when its pictures are there
  requestAnimationFrame(() => { document.querySelector("#home .expick")?.scrollIntoView({ block: "start" }); document.querySelector("#home [data-expickq]")?.focus({ preventScroll: true }); });
}
function exMarkSel(path) {
  const el = document.querySelector(`#home [data-exf="${path}"]`); if (!el) return;
  const a = el.selectionStart, b = el.selectionEnd, v = el.value;
  if (a === b) { toast(`${ico("info", "sm")} ${esc(tr("exe.markpick"))}`, 3000); return; }
  const inner = v.slice(a, b), on = /^\*.*\*$/.test(inner);
  el.value = v.slice(0, a) + (on ? inner.slice(1, -1) : `*${inner.replace(/\*/g, "")}*`) + v.slice(b);
  el.dispatchEvent(new Event("input", { bubbles: true })); renderHome(true);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-extab],[data-exretry],[data-exi],[data-exaddkind],[data-exnewkind],[data-exsec],[data-exdup],[data-exdel],[data-exmark],[data-expick],[data-expickid],[data-expickk],[data-expickfresh],[data-expickclose],[data-exicon],[data-exlist],[data-exfactadd],[data-exfactdel],[data-exgo],[data-exv],[data-exformat],[data-excopyread],[data-exsumopen],[data-exskin]");
  if (!t || page !== "explainer") return;
  const d = t.dataset, doc0 = exDoc();
  if (d.exretry) { exAgain(); renderHome(true); return; }
  if (d.extab) { EXE.tab = d.extab; try { localStorage.setItem("lc.ex.tab", EXE.tab); } catch { /* private window */ } renderHome(true); return; }
  if (d.exsumopen) { EXE.sumOpen = !EXE.sumOpen; renderHome(true); return; }
  if (d.exgo != null) { EXE.scene = +d.exgo; EXE.tab = "board"; EXE.view = ""; EXE.sumOpen = false; renderHome(true); return; }
  if (d.exi != null) { if (EXE.scene !== +d.exi) { EXE.scene = +d.exi; EXE.view = ""; EXE.pick = null; renderHome(true); document.getElementById(`exb${EXE.scene}`)?.focus(); } return; }
  if (d.exv) { EXE.view = d.exv; renderHome(true); return; }
  if (d.exaddkind) { EXE.kindPick = !EXE.kindPick; renderHome(true); return; }
  if (d.exformat) { try { EX.text = JSON.stringify(JSON.parse(EX.text), null, 1); } catch { return; } exDoc(); renderHome(true); return; }
  if (d.excopyread) { navigator.clipboard.writeText(exeReadLines(doc0, exFactMap(), (k) => tr(`exe.k.${k}`).toUpperCase()).join("\n")).then(() => toast(`${ico("copy", "sm")} ${esc(tr("exe.copied"))}`, 2500), (err) => toast(esc(err.message))); return; }
  if (d.expickclose) { EXE.pick = null; renderHome(true); return; }
  if (d.exmark) { exMarkSel(d.exmark); return; }
  if (!doc0) return;
  const doc = exClone(doc0), sc = doc.scenes || (doc.scenes = []);
  if (d.exskin != null) { if (d.exskin) doc.skin = d.exskin; else delete doc.skin; exCommit(doc); return; }
  if (d.exnewkind) { const at = Math.min(sc.length, EXE.scene + 1); sc.splice(at, 0, { kind: d.exnewkind, ...exClone(EXE_NEW[d.exnewkind]) }); EXE.scene = at; EXE.kindPick = false; EXE.view = "live"; exCommit(doc); return; }
  if (d.exsec != null) { const s = sc[+d.exsec]; s.sec = Math.max(2, Math.min(10, Math.round(((Number(s.sec) || 4) + Number(d.d)) * 2) / 2)); exCommit(doc); return; }
  if (d.exdup != null) { const i = +d.exdup; sc.splice(i + 1, 0, exClone(sc[i])); EXE.scene = i + 1; exCommit(doc); return; }
  if (d.exdel != null) { const i = +d.exdel; if (sc.length > 1) askDrop(tr("exe.delask", { n: i + 1 }), tr("ask.del")).then((ok) => { if (!ok) return; sc.splice(i, 1); EXE.scene = Math.max(0, Math.min(i, sc.length - 1)); exCommit(doc); }); return; }
  if (d.expick) { EXE.pick = EXE.pick?.path === d.expick ? null : { path: d.expick, q: "", kind: "", items: null }; renderHome(true); if (EXE.pick) { exPickSearch(); if (!PV.view) pvLoad().then(() => renderHome(true)); } return; }
  if (d.expickk) { EXE.pick.kind = EXE.pick.kind === d.expickk ? "" : d.expickk; exPickSearch(); return; }
  if (d.expickfresh) { EXE.pick.fresh = !EXE.pick.fresh; exPickSearch(); return; }
  if (d.expickapp) { exSetPath(doc, EXE.pick.path, d.expickapp); EXE.pick = null; EXE.view = "live"; exCommit(doc); return; }
  if (d.expickid) {
    const it = (EXE.pick?.items || []).find((x) => x.id === +d.expickid), path = EXE.pick.path, owner = exGet(doc, path.split(".").slice(0, 2).join(".")), sec = Number(owner?.sec) || 4;
    if (!it) return;
    EXE.assets[it.id] = it;
    exSetPath(doc, path, it.kind === "video" ? `lib:${it.id}@0+${Math.min(Math.floor((it.duration || sec) * 2) / 2, sec + 1)}` : `lib:${it.id}`);
    if (doc.trick) { delete owner.crop; delete owner.spot; }  // they were chosen for the picture before
    EXE.pick = null; EXE.view = "live"; exCommit(doc); return;
  }
  if (d.exicon) { exSetPath(doc, d.exicon, d.v); exCommit(doc); return; }
  if (d.exlist) {
    const list = exGet(doc, d.exlist) || [], j = +d.j, name = d.exlist.split(".").pop();
    if (d.op === "add") list.push(name === "things" ? { is: "star", x: 50, y: 45, do: "bob" } : name === "lines" && exGet(doc, d.exlist.split(".").slice(0, 2).join("."))?.kind === "talk" ? { who: list.at(-1)?.who === "a" ? "b" : "a", t: "", read: "", ja: "", en: "" } : name === "lines" || /\.(left|right)\.items$/.test(d.exlist) ? "" : name === "hours" ? { at: "12:00", ja: "", en: "" } : name === "bars" ? { value: 1, ja: "", en: "" } : ["words", "options", "parts"].includes(name) ? { t: "", read: "", ja: "", en: "" } : (exGet(doc, d.exlist.split(".").slice(0, 2).join("."))?.kind === "icons" ? { icon: "star", ja: "", en: "" } : { ja: "", en: "" }));
    else if (d.op === "del") list.splice(j, 1);
    else if (d.op === "up" && j > 0) [list[j - 1], list[j]] = [list[j], list[j - 1]];
    exSetPath(doc, d.exlist, list); exCommit(doc); return;
  }
  if (d.exfactadd != null) {
    const i = +d.exfactadd, box = i < 0 ? doc : sc[i];
    box.facts = [...new Set([...(Array.isArray(box.facts) ? box.facts : []), d.id])]; EXE.factQ = ""; exCommit(doc); return;
  }
  if (d.exfactdel != null) { const s = sc[+d.exfactdel]; s.facts = (s.facts || []).filter((x) => x !== d.id); if (!s.facts.length) delete s.facts; exCommit(doc); }
});
/* Drag a scene along the filmstrip to reorder it. */
document.addEventListener("dragstart", (e) => { const b = e.target.closest?.(".exblock[data-exi]"); if (!b) return; EXE.drag = +b.dataset.exi; e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", b.dataset.exi); });
document.addEventListener("dragover", (e) => { const b = e.target.closest?.(".exblock[data-exi]"); if (b && EXE.drag != null) { e.preventDefault(); document.querySelectorAll(".exblock.drop").forEach((x) => x.classList.remove("drop")); b.classList.add("drop"); } });
document.addEventListener("drop", (e) => {
  const b = e.target.closest?.(".exblock[data-exi]"); if (!b || EXE.drag == null) return;
  e.preventDefault();
  const doc = exClone(exDoc()), from = EXE.drag, to = +b.dataset.exi + (e.offsetX > b.offsetWidth / 2 ? 1 : 0);
  EXE.drag = null; doc.scenes = exeMove(doc.scenes, from, to); EXE.scene = Math.max(0, to > from ? to - 1 : to); exCommit(doc);
});
document.addEventListener("dragend", () => { EXE.drag = null; document.querySelectorAll(".exblock.drop").forEach((x) => x.classList.remove("drop")); });
/* Keys: ←/→ scenes (Alt moves the scene), Ctrl+S saves and renders. */
document.addEventListener("keydown", (e) => {
  if (page !== "explainer" || !atHome()) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") { e.preventDefault(); document.querySelector("#home [data-exsave]:not([disabled])")?.click(); return; }
  if (!["ArrowLeft", "ArrowRight"].includes(e.key) || e.target.closest?.("input, textarea, select, [contenteditable]") || EXE.tab !== "board") return;
  const doc = exDoc(); if (!doc?.scenes?.length) return;
  const step = e.key === "ArrowRight" ? 1 : -1, to = Math.max(0, Math.min(doc.scenes.length - 1, EXE.scene + step));
  e.preventDefault();
  if (e.altKey && to !== EXE.scene) { const d2 = exClone(doc); d2.scenes = exeMove(d2.scenes, EXE.scene, to + (step > 0 ? 1 : 0)); EXE.scene = to; exCommit(d2); }
  else { EXE.scene = to; EXE.view = ""; EXE.pick = null; renderHome(true); }
  document.getElementById(`exb${EXE.scene}`)?.focus();
});
/* BL-184: the newer kinds in the Code tab's help, and their labels: kept under sk.* (01-i18n.js), read here under the
   editor's exe.k.* / exe.f.* names. */
EX_KINDS.push(["capacity", "value, of (1-12), icon?, unit?, source?"], ["elevation", "value, unit?, base?, from?: {ja, en}, to?: {ja, en}, source?"],
  ["plan", "pins: [{ja, en, icon?, x?, y?}] 1-6"], ["myth", "myth: {ja, en}, fact: {ja, en}"], ["type", "ja (one big phrase), en?"],
  ["draw", "things: [{is, x, y, size?, do?, mood?, at?, to?: {x, y, by}}], sky?, ground?, weather?, say?"], ["report", "src, tod?, stamp?, source?"], ["screen", "src (app:<app>/<picture>)"], ["inout", "left / right: {ja, en, icon | src, items?: [..] up to 3}"],
  ["(skin)", "paper, contour, blueprint, chalk, riso, signboard, cutout; leave it out for the one seen least lately"]);
for (const L of Object.keys(I18N)) for (const [k, v] of Object.entries(I18N[L])) { const m = /^sk\.([kf])\.(.+)$/.exec(k); if (m && I18N[L][`exe.${m[1]}.${m[2]}`] == null) I18N[L][`exe.${m[1]}.${m[2]}`] = v; }
