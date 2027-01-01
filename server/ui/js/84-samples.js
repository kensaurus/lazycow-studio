/* ---------- The Make pages as pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "more visual and color coded". Each way to start a script is drawn as the film it makes, and the
   same drawing stands beside the form and fills in while the words are typed (js/68-pull.js, js/71-lessons.js). Long videos,
   the lines, the questions, the repeats, the wording check, the finished jobs and the photo posts are pictures too.
   A drawing is an example: it says so, and its words are the café of the templates, never the person's own business.
   Looks css/54-samples.css, words mk.* in js/01-i18n.js. */
const MKF = { scene: 0, timer: 0, was: "" };
/** One scene of each kind of film says what it is; the rest play beside the form. */
const MK_KEY = { myth: 1, either: 1, sum: 1, join: 1 };
/** Paper, letters, strong colour and pixel picture of each kind, as a film has its own look. */
const MK_LOOK = { question: ["#ffd23f", "#14120d", "#c4342f", 0], myth: ["#f3ede1", "#1d1b18", "#c8321f", 2], mistake: ["#c8321f", "#ffffff", "#ffd23f", 0], number: ["#1c4fc4", "#ffffff", "#ffd23f", 4], mystery: ["#14171c", "#ffffff", "#ffcf33", 1],
  guess: ["#0f5f4b", "#ffffff", "#ffd23f", 1], top: ["#3b1f5e", "#ffffff", "#ffd23f", 2], either: ["#14120d", "#ffffff", "#ffd23f", 1], texting: ["#cfe3da", "#14120d", "#127a45", 5], sum: ["#f6b9c6", "#1d1b18", "#c8321f", 0],
  word: ["#c8321f", "#ffffff", "#ffd23f", 4], tones: ["#fff8ef", "#1d1b18", "#c8321f", 3], after: ["#2453d0", "#ffffff", "#ffd23f", 3], instead: ["#4b5320", "#ffffff", "#f4e3b0", 5], chat: ["#a7dbe8", "#14120d", "#1c4fc4", 1], join: ["#f3b51d", "#17345f", "#c4342f", 2], which: ["#4a2f9e", "#ffffff", "#ffd23f", 4], row: ["#0f6a4e", "#ffffff", "#ffd23f", 5] };

/* ---------- letters that fit ---------- */
const mkWide = (c) => (c > "\u2e7f" ? 1.06 : /[A-Zmw@%]/.test(c) ? 0.92 : c === " " ? 0.35 : /[iljt.,'!]/.test(c) ? 0.5 : 0.76);
const mkEm = (s) => [...String(s)].reduce((n, c) => n + mkWide(c), 0);
/** Letters as large as their room allows, in hundredths of the picture's width. */
function mkSize(text, w, h, max) {
  const rows = String(text).replace(/\*/g, "").split("\n"), all = rows.reduce((n, r) => n + Math.max(mkEm(r), 1), 0), word = Math.max(1, ...rows.flatMap((r) => r.split(/\s+/)).map((x) => (/[\u2e80-\uffff]/.test(x) ? 1 : mkEm(x))));
  return Math.max(4, Math.min(max, w / word, Math.sqrt((w * h) / (all * 1.32)))).toFixed(1);
}
const mkMarks = (s) => esc(s).replace(/\*([^*]+)\*/g, "<em>$1</em>").replace(/\n/g, "<br>");
/** Words in the picture. x is {text, eg}; an example that nobody typed yet is paler. */
const mkSay = (x, w, h, max, cls = "") => (x?.text ? `<b class="${cls}${x.eg ? " eg" : ""}" style="font-size:${mkSize(x.text, w, h, max)}cqw">${mkMarks(x.text)}</b>` : "");

/* ---------- what a scene says ---------- */
/** The person's words for a recipe, or its example. live: what is typed so far, an untyped line as its example. */
function mkWords(r, live) {
  const teach = r.group === "language", learn = teach ? (r.examples?.[LS.learn] ? LS.learn : r.examples?.th ? "th" : Object.keys(r.examples || {})[0]) : "", typed = r.group && r.group !== "ask" ? LS.words : PL.f, sample = r.examples?.[teach ? learn : ""] || {};
  const full = (v) => (typeof v === "string" ? v.trim() : v && (v.t || v.ja || v.read || v.tones?.length)), any = live && Object.values(typed).some(full);
  return { lang: live && teach && LS.learn ? LS.learn : learn, get(k) {
    const f = r.fields[k]; if (!f) return null;
    if (live && full(typed[k])) return { v: typed[k], eg: false };
    if (/^(open)$/.test(k) || (any && f.optional)) return null;
    const v = sample[k] || (f.type === "word" ? null : plIn(f.hint)); return v ? { v, eg: live } : null;
  } };
}
const MK_SLOT = /\{(\w+)(?:\.(\w+))?(?:\|(\w))?\}/g;
/** A template's text with the words in it. */
function mkText(node, W) {
  if (!node) return null;
  if (typeof node === "object" && node.field) { const own = W.get(node.field); return own ? { text: String(own.v), eg: own.eg } : mkText(node.else, W); }
  let eg = false; const T = lsTongue(W.lang);
  const text = (typeof node === "object" ? plIn(node) : node).replace(MK_SLOT, (_, k, part) => {
    if (k === "tongue") return T ? plIn(T.name) : "";
    const g = W.get(k); if (!g) return ""; if (g.eg) eg = true;
    return typeof g.v === "string" ? g.v : part === "t" ? g.v.t || "" : g.v.ja || g.v.t || "";
  });
  return text.trim() ? { text, eg } : null;
}
/** A list's slots as {t, read, ja, tones, who, eg}; a slot nobody filled is left out. */
function mkItem(node, W) {
  if (node && typeof node === "object") { const x = mkText(node.ja, W); return x ? { ja: x.text, eg: x.eg, who: node.who || "" } : null; }
  const m = [...String(node || "").matchAll(MK_SLOT)][0]; if (!m) return null;
  const g = W.get(m[1]); if (!g) return null;
  const v = typeof g.v === "string" ? { ja: g.v } : m[2] === "ask" ? { t: g.v.t, read: g.v.read } : m[2] === "means" ? { ja: g.v.ja } : m[2] === "plain" ? { ...g.v, tones: null } : g.v;
  return v.t || v.ja || v.read ? { ...v, eg: g.eg, who: m[3] || "" } : null;
}
const mkOne = (x, w, h, max, cls = "") => mkSay(x && { text: x.ja || x.t, eg: x.eg }, w, h, max, cls);
const mkTaught = (x, all, big) => (x ? `${mkSay({ text: x.t || x.ja || "", eg: x.eg }, 84, big, 34, "t")}${x.read ? `<i>${esc(x.read)}</i>` : ""}${x.tones?.length && all ? lsTones(x.tones, all, 26, 34) : ""}` : "");

/* ---------- the drawings ---------- */
const mkPx = (i, cls = "") => `<span class="mk-px ${cls}">${pxScene(i)}</span>`;
/** Scene i of a recipe as a 9:16 picture. Inside a button too, so it is all spans. */
function mkFrame(r, i, live = false) {
  const s = r.scenes?.[i], look = MK_LOOK[r.id] || MK_LOOK.question; if (!s) return "";
  const W = mkWords(r, live), kind = s.make?.kind || s.kinds?.[0] || "type", say = mkText(s.text, W), all = lsTongue(W.lang)?.tones, list = (a) => (a || []).map((x) => mkItem(x, W)).filter(Boolean), one = (x) => mkItem(x, W);
  const head = (h, max) => `<span class="hd">${mkSay(say, 84, h, max)}</span>`;
  let body = "";
  if (kind === "cover") body = `${mkPx(look[3], r.id === "mystery" ? "dark" : "")}${{ question: `<span class="mkbig q">?</span>`, mistake: `<span class="mkbig mkx">${ico("x")}</span>`, mystery: `<span class="eye"></span>` }[r.id] || ""}<span class="mkb">${mkSay(say, 84, r.id === "number" ? 60 : 46, r.id === "number" ? 34 : 15)}</span>`;
  else if (kind === "myth") body = `<span class="mkno">${ico("x")}${mkSay(mkText(s.myth, W), 72, 34, 11)}</span><span class="mkyes">${ico("check")}${mkSay(mkText(s.fact, W), 72, 46, 14)}</span>`;
  else if (kind === "quote") body = `${s.pic ? mkPx(look[3], "low") : ""}<span class="qm">“</span>${mkSay(say, 80, s.pic ? 56 : 70, 13)}`;
  else if (kind === "report") body = `${mkPx(look[3], "half")}<span class="mkcap">${mkSay(say, 80, 52, 12)}</span>`;
  else if (kind === "end") body = `${mkSay(say, 80, 60, 14)}<span class="mkgo">${ico("chev-r")}</span>`;
  else if (kind === "quiz") { const o = list(s.make.options), word = one(s.make.word), right = o.shift(), mix = [o[0], right, o[1]].filter(Boolean); body = `${head(word ? 22 : 40, 12)}${word ? `<span class="tw">${mkTaught(word, null, 30)}</span>` : ""}<span class="opts">${mix.map((x, j) => `<span class="${x === right ? "ok" : ""}"><u>${"ABC"[j]}</u>${mkOne(x, 54, 16, 9)}${x === right ? ico("check") : ""}</span>`).join("")}</span>`; }
  else if (kind === "rank") { const o = list(s.make.items); body = `${head(40, 12)}<span class="rank">${o.map((x, j) => `<span class="n${j + 1}"><u>${j + 1}</u>${mkOne(x, j ? 52 : 60, 18, j ? 8.5 : 11)}</span>`).reverse().join("")}</span>`; }
  else if (kind === "compare") { const side = (x) => `<span>${mkSay(mkText(x.value, W), 40, 40, 12)}${mkSay(mkText(x.ja, W), 40, 44, 7)}</span>`; body = `${head(20, 9)}<span class="vs">${side(s.make.left)}${side(s.make.right)}<u>or</u></span>`; }
  else if (kind === "talk") { const o = list(s.make.lines); body = `${head(26, 9)}<span class="talk">${o.map((x) => `<span class="${x.who || "a"}">${x.t ? mkSay({ text: x.t, eg: x.eg }, 62, 16, o.length > 2 ? 7 : 9) : ""}${mkSay(x.ja && { text: x.ja, eg: x.eg }, 62, 26, x.t ? (o.length > 2 ? 5 : 6) : 7.5)}</span>`).join("")}</span>`; }
  else if (kind === "build") { const o = list(s.make.parts), w = one(s.make.whole), part = (x) => `<span>${mkSay({ text: x.t || x.ja, eg: x.eg }, 34, 30, 11)}${x.t && x.ja ? `<i>${esc(x.ja)}</i>` : ""}</span>`; body = `${head(22, 10)}<span class="parts">${o.map(part).join("<u>+</u>")}</span><span class="eq">=</span><span class="whole">${w ? `${mkSay({ text: w.t || w.ja, eg: w.eg }, 78, 44, 18)}${w.t && w.ja ? `<i>${esc(w.ja)}</i>` : ""}` : ""}</span>`; }
  else if (kind === "word") { const w = one(s.make.word); body = `${head(24, 9)}<span class="tw lone">${mkTaught(w, all, 60)}${w?.ja ? `<span class="mean">${esc(w.ja)}</span>` : ""}</span>`; }
  else if (kind === "turn") { const w = one(s.make.word); body = `${head(24, 9)}<span class="tw lone">${mkTaught(w, all, 46)}</span><span class="mic">${ico("mic")}</span><span class="cnt"><i></i><i></i><i></i></span>`; }
  else if (kind === "tones") body = `${head(30, 10)}<span class="rows">${list(s.make.words).map((x) => `<span>${mkSay({ text: x.t || "", eg: x.eg }, 34, 16, 13, "t")}${x.tones?.length && all ? lsTones(x.tones, all, 26, 34) : x.read ? `<i>${esc(x.read)}</i>` : ""}<i>${esc(x.ja || "")}</i></span>`).join("")}</span>`;
  else body = `${s.look ? mkPx(look[3], "low") : ""}${mkSay(say, 82, 100, 18)}`;
  return `<span class="mk-fr k-${kind} r-${r.id}" style="--bg:${look[0]};--on:${look[1]};--hot:${look[2]}" aria-hidden="true"><span class="in">${body}</span></span>`;
}
/** The films carried by one picture idea, while the person's own pictures are looked through. */
const MK_TRICK = ["capsule", "museum", "through", "board", "record", "collage"];
function mkTrick(id) {
  const [bg, hot] = (TK_MARK[id] || [["#14171c", "#ffcf33"]])[0], px = mkPx(MK_TRICK.indexOf(id));
  const inner = { capsule: `<span class="win">${px}</span><span class="mktab"></span>`, museum: `<span class="win">${px}</span><span class="mktab"></span><span class="ppl"></span>`, through: `${mkPx(1)}<span class="win">${px}</span>`, board: Array.from({ length: 3 }, (_, i) => `<span class="win">${mkPx((i + 3) % 6)}</span>`).join(""), record: `<span class="win">${px}<u></u></span><span class="arm"></span>`, collage: `<span class="shp"></span><span class="win">${px}</span>` }[id];
  return `<span class="mk-fr mk-trick t-${id}" style="--bg:${bg};--hot:${hot}" aria-hidden="true"><span class="in">${inner}</span></span>`;
}
/** The pictures an idea used. */
const mkUsed = (g) => { const p = (g.rough?.parts || []).filter((x) => x.src).slice(0, 6); return p.length ? `<span class="mk-used">${p.map((x) => `<img src="${thumb(x.src, 160)}" alt="" loading="lazy">`).join("")}</span>` : ""; };

/* ---------- the page of a new script ---------- */
/** The four ways as tabs, each with three of its films. */
function mkWaysHtml(now) {
  const of = (g) => (g === "picture" ? ["museum", "record", "capsule"].map(mkTrick) : (PL.view.recipes || []).filter((x) => lsGroupOf(x) === g).slice(0, 3).map((r) => mkFrame(r, MK_KEY[r.id] || 0))).join("");
  return lsGroups().length < 2 ? "" : `<div class="mk-ways" role="tablist">${lsGroups().map((g) => `<button type="button" role="tab" aria-selected="${g.id === now}" class="${g.id === now ? "on" : ""}" data-lsgroup="${g.id}"><span class="fan">${of(g.id)}</span><b>${esc(plIn(g.name))}</b><small>${esc(plIn(g.about))}</small></button>`).join("")}</div>`;
}
/** Every format as the film it makes; the chosen one says in a line what it is. */
const mkPickHtml = (cards, r) => `<div class="mk-fmts${cards.length > 5 ? " many" : ""}" role="radiogroup" aria-label="${esc(tr("pl.t"))}">${cards.map((x) => `<button type="button" role="radio" aria-checked="${x.id === r.id}" class="${x.id === r.id ? "on" : ""}" data-plr="${x.id}" title="${esc(plIn(x.about))}">${mkFrame(x, MK_KEY[x.id] || 0)}<b>${esc(plIn(x.name))}</b></button>`).join("")}</div>
  <p class="mk-what"><b>${esc(plIn(r.name))}</b> ${esc(plIn(r.about))}<span class="mk-eg">${esc(tr("mk.eg"))}</span></p>`;
/** The film so far: one scene large, all of them in a row under it, each as wide as it is long. */
function mkLiveHtml(r) {
  if (MKF.was !== r.id) { MKF.was = r.id; MKF.scene = MK_KEY[r.id] || 0; }
  const list = r.scenes || [], i = Math.min(MKF.scene, list.length - 1), sec = list.reduce((n, s) => n + (s.sec || 0), 0), big = mkFrame(r, i, true), kind = (s) => tr(`exe.k.${s.make?.kind || s.kinds?.[0]}`);
  return `<div class="mk-big">${big}${big.includes(" eg") ? `<span class="mk-eg">${esc(tr("mk.eg"))}</span>` : ""}</div>
    <div class="mk-bar"><button type="button" data-mkplay="1" data-kind="quiet" aria-pressed="${!!MKF.timer}">${ico(MKF.timer ? "pause" : "play", "sm")}${esc(tr(MKF.timer ? "mk.stop" : "mk.play"))}</button><span>${esc(tr("mk.sec", { s: Math.round(sec), n: list.length }))}</span></div>
    <ol class="mk-strip">${list.map((s, j) => `<li><button type="button" data-mkscene="${j}" data-kind="open" aria-pressed="${j === i}" aria-label="${esc(tr("mk.scene", { n: j + 1, k: kind(s), s: s.sec }))}" title="${esc(kind(s))}">${mkFrame(r, j, true)}<small>${esc(`${s.sec}s`)}</small></button></li>`).join("")}</ol>`;
}
const mkAside = (r) => `<aside class="mk-live" id="mkLive" aria-label="${esc(tr("ls.scenes"))}">${mkLiveHtml(r)}</aside>`;
/** Only the picture is drawn again: the field that is being typed in stays as it is. */
function mkPaint() {
  const box = document.getElementById("mkLive"), r = lsRecipe(); if (!box || !r) { mkStop(); return; }
  const at = box.contains(document.activeElement) ? document.activeElement.dataset : null;
  box.innerHTML = mkLiveHtml(r);
  if (at) box.querySelector(at.mkplay ? "[data-mkplay]" : `[data-mkscene="${at.mkscene}"]`)?.focus();
}
function mkStop() { clearInterval(MKF.timer); MKF.timer = 0; }
/** The scene that says a field's words comes up when the field is used. */
function mkField(k) {
  const r = lsRecipe(), on = (s) => new RegExp(`\\{${k}[.|}]|"field":"${k}"`).test(JSON.stringify(s)); if (!r) return;
  const j = (r.scenes || []).findIndex(on); mkStop(); if (j >= 0 && !on(r.scenes[MKF.scene] || {})) MKF.scene = j; mkPaint();
}
document.addEventListener("input", (e) => { const d = e.target.dataset || {}; if (page === "explainer" && (d.plf || d.lsf)) mkField((d.plf || d.lsf).split(".")[0]); });
document.addEventListener("focusin", (e) => { const d = e.target.dataset || {}; if (page === "explainer" && (d.plf || d.lsf)) mkField((d.plf || d.lsf).split(".")[0]); });
/** No language chosen yet: each one says hello in its own letters. */
const mkTongues = () => `<div class="mk-tongues" role="group" aria-label="${esc(tr("ls.tongue"))}">${(PL.view.tongues || []).map((x, i) => `<button type="button" data-mklearn="${esc(x.id)}" data-kind="quiet" style="--i:${i}"><b lang="${esc(x.id)}">${esc(x.say || x.id)}</b><small>${esc(plIn(x.name))}</small></button>`).join("")}</div>`;
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-mkscene],[data-mkplay],[data-mklearn]"); if (!t) return;
  if (t.dataset.mklearn) { const s = document.getElementById("lsLearn"); if (s) { s.value = t.dataset.mklearn; s.dispatchEvent(new Event("change", { bubbles: true })); document.getElementById("lsLearn")?.focus(); } return; }
  if (t.dataset.mkscene) { mkStop(); MKF.scene = +t.dataset.mkscene; mkPaint(); return; }
  if (MKF.timer) mkStop();
  else { MKF.scene = 0; MKF.timer = setInterval(() => { const n = lsRecipe()?.scenes?.length || 0; if (MKF.scene + 1 >= n) mkStop(); else MKF.scene++; mkPaint(); }, 1600); }
  mkPaint();
});

/* ---------- Long videos, before the first plan ---------- */
/** Three parts of a trip, each ten minutes cut in chapters; the pictures are the project's own covers. */
function mkEpisodes() {
  const cut = [[85, 120, 95, 130, 70, 100], [110, 75, 140, 90, 115, 70], [70, 130, 80, 105, 125, 90]]; let k = 0;
  return art("mkeps", cut.map((c, e) => { let at = 0; return `<section style="--i:${e}"><b>${esc(tr("mk.ep", { n: e + 1 }))}</b><div>${c.map((s) => { const t = at; at += s; return `<i style="flex-grow:${s}">${artPic(k++)}<em>${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}</em></i>`; }).join("")}</div><u>10:00</u></section>`; }).join(""));
}

/* ---------- Being made: what is finished ---------- */
const MK_JOB = { assistant: "robot", videos: "film", ai: "sparkle", post: "send", make: "clapper", footage: "folder", other: "gear" };
const mkDur = (s) => (s < 60 ? tr("mk.s", { n: Math.max(1, Math.round(s)) }) : tr("mk.m", { n: Math.round(s / 60) }));
/** The video a job was about, or "". */
function mkJobOf(j) {
  const s = String(j.slug || "").replace(/^(ai|post|replace|helper|ready-story|ready)-/, ""), net = NETS.map((n) => n.id).find((id) => s.endsWith(`-${id}`));
  return [s, net ? s.slice(0, -net.length - 1) : ""].find((x) => x && reelName(x) !== x) || "";
}
/** Finished work as tiles: its picture or its sign on the colour of its step, whether it worked, and how long it took beside the others. */
function mkJobs(list) {
  const most = Math.max(1, ...list.map((j) => j.seconds || 0)), state = { done: ["check", "mk.ok"], cancelled: ["x", "mk.stopped"] };
  return `<ul class="mk-jobs">${list.map((j) => { const g = groupOf(j), slug = mkJobOf(j), pic = slug && shCover(slug, 120), [icon, word] = state[j.status] || ["alert", "mk.fail"], bad = !state[j.status], say = bad ? plainFail((j.lines || []).slice(-1)[0] || j.label) : jobSay(j), took = j.seconds == null ? "" : mkDur(j.seconds);
    return `<li class="g-${g} s-${esc(j.status)}"><span class="pic">${pic ? vzImg(pic) : ico(MK_JOB[g])}<em title="${esc(tr(word))}">${ico(icon, "sm")}</em></span><div><b title="${esc(j.slug)}">${esc(boardName(j))}</b><span class="sr">${esc(tr(word))}</span>${/^(finished|done|完了)$/i.test(say) ? "" : `<span${bad ? ` title="${esc((j.lines || []).slice(-1)[0] || "")}"` : ""}>${esc(say)}</span>`}
      <small>${took ? `<i class="dur" role="img" aria-label="${esc(tr("mk.took", { t: took }))}" title="${esc(tr("mk.took", { t: took }))}"><i style="width:${Math.max(3, (100 * (j.seconds || 0)) / most).toFixed(1)}%"></i></i>${esc(took)} · ` : ""}${esc(ago(new Date(j.ended).toISOString()))}</small></div></li>`; }).join("")}</ul>`;
}

/* ---------- Words: lines, suggestions, questions, repeats, the wording check ---------- */
const MK_WORN = 4;  // as in py/studio/wording.py WORN_PER_LINE: used in more videos than this, a line is worn
/** How often a line was used: grey up to the limit, red beyond it, beside the most used one. */
const mkUses = (n, top) => `<span class="mk-use" aria-hidden="true"><i class="u-used" style="width:${(100 * Math.min(n, MK_WORN) / top).toFixed(1)}%"></i>${n > MK_WORN ? `<i class="u-over" style="width:${(100 * (n - MK_WORN) / top).toFixed(1)}%"></i>` : ""}</span>`;
/** A line nobody has used yet is its own poster. */
const mkPaper = (text, cls = "") => `<span class="mk-fr mk-paper ${cls}" aria-hidden="true"><span class="in">${mkSay({ text }, 82, 110, 16)}</span></span>`;
/** The latest video with a line, or the line itself as a poster. */
function mkLinePic(l) {
  const s = (l.recent || []).find((x) => shCover(x));
  return s ? `<a class="pic" href="${vzHref(s)}"${vzPlay(s)} aria-label="${esc(reelName(s))}">${vzImg(shCover(s, 200))}</a>` : `<span class="pic">${mkPaper(l.ja, l.status === "retired" ? "off" : l.reels ? "was" : "")}</span>`;
}
/** The bank in one strip: how many videos are their own, how often a headline comes back, how much is still unused. */
function mkBank(W, kept, each) {
  const on = kept.filter((l) => l.status !== "retired"), fresh = on.filter((l) => !l.reels).length, over = on.filter((l) => l.reels > MK_WORN).length, pips = Math.max(10, each);
  if (!W.reels && !kept.length) return "";
  return `<section class="mk-bank">${W.reels ? `<div><b>${vzN(W.wordSets)}</b><span>${esc(tr("mk.w.own", { t: vzN(W.reels) }))}</span><i class="mk-own"><u style="flex-grow:${W.wordSets}"></u>${W.reels > W.wordSets ? `<s style="flex-grow:${W.reels - W.wordSets}"></s>` : ""}</i></div>` : ""}
    ${each ? `<div><b>${each}</b><span>${esc(tr("mk.w.each"))}</span><i class="mk-pips">${Array.from({ length: pips }, (_, k) => `<u class="${k >= each ? "" : k < MK_WORN ? "u-used" : "u-over"}"></u>`).join("")}</i></div>` : ""}
    <div><b>${vzN(on.length)}</b><span>${esc(tr("mk.w.bank"))} ${why("mk.w.why")}</span>${pcUse(fresh, on.length - fresh - over, over)}</div>
    ${wTab === "waiting" ? "" : `<a class="btn" href="#/words/waiting" data-kind="open">${ico("plus", "sm")}${esc(tr("w.add"))}</a>`}</section>`;
}
/** One line of the bank as a card. */
function mkLineCard(l, top) {
  const src = /\.(ts|tsx|js|json|md)\b/.test(l.source || "") ? tr("w.src.site") : l.source || "", hook = l.kind === "hook", ja = esc(l.ja), off = l.status === "retired";
  return `<li class="w-${esc(l.status)}">${mkLinePic(l)}<div><span class="mk-kind ${hook ? "h" : ""}">${ico(hook ? "type" : "list", "sm")}${esc(tr(hook ? "w.hook" : "w.line"))}</span>
    <p class="wja" lang="ja" title="${ja}">${esc(l.ja.replace(/\n/g, " "))}</p>${l.en ? `<small title="${esc(l.en)}">${esc(l.en)}</small>` : ""}${plainChip(l)}
    <div class="use" title="${esc([l.reels ? tr(l.reels === 1 ? "mk.w.in1" : "mk.w.in", { n: l.reels }) : tr("w.unused"), src, l.why].filter(Boolean).join(" · "))}">${l.reels ? `${mkUses(l.reels, top)}<b>${l.reels}</b><span class="sr">${esc(tr("w.used", { n: l.reels }))}</span>` : `<em class="u-unused">${esc(tr("w.unused"))}</em>`}</div>${l.months ? `<small>${esc(tr("w.months", { m: [l.months].flat().join(", ") }))}</small>` : ""}
    ${off ? `<button data-wstatus="approved" data-ja="${ja}" data-kind="do">${ico("check", "sm")}${tr("w.use")}</button>` : `<button class="linkbtn" data-wstatus="retired" data-ja="${ja}">${tr("w.retire")}</button>`}</div></li>`;
}
/** As many cards as the window holds. */
const mkRows = () => Math.max(3, Math.floor((innerHeight - 330) / 136)), mkPer = () => Math.max(1, Math.floor((innerWidth - 50) / 384)) * mkRows();
/** Two videos that say the same, side by side; the one to change has the button. */
function mkPair(r) {
  const other = overview.reels.find((x) => x.slug !== r.slug && !x.house && x.hookText && x.hookText === r.hookText && shCover(x.slug)), pic = (s) => `<a href="${vzHref(s)}"${vzPlay(s)} aria-label="${esc(reelName(s))}">${vzImg(shCover(s, 320))}</a>`;
  return `<li><div class="two">${pic(r.slug)}<i aria-hidden="true">=</i>${other ? pic(other.slug) : mkPaper(r.hookText || reelName(r.slug))}</div><b lang="ja">${esc((r.hookText || reelName(r.slug)).replace(/\n/g, " "))}</b><span class="u-overt">${ico("copy", "sm")}${tr("w.same", { n: r.sameWords })}</span><button data-reword="${esc(r.slug)}" data-kind="do">${ico("type", "sm")}${tr("w.reword")}</button></li>`;
}
/** Every video says something else: pairs of them, with the sign between. */
function mkDiffer() {
  const mine = overview.reels.filter((r) => !r.house && r.hook && r.hookText), seen = new Set(), list = mine.filter((r) => !seen.has(r.hookText) && seen.add(r.hookText)).slice(0, 6);
  return art("mkne", [0, 2, 4].map((k) => `<div style="--i:${k / 2}">${[0, 1].map((x) => `<span>${list.length > 5 ? vzImg(shCover(list[k + x].slug, 320)) : pxScene(k + x)}</span>`).join("<b>≠</b>")}<em>${ico("check")}</em></div>`).join(""));
}
/** One video asks, a later one answers: both as they would look, with the words typed so far. */
function mkAsk(q = "", a = "") {
  const say = (own, k) => ({ text: String(own).trim() || tr(k), eg: !String(own).trim() }), one = (n, px, look, bar, x) => `<figure><span class="mk-fr k-cover r-question" style="--bg:${look[0]};--on:${look[1]};--hot:${look[2]}" aria-hidden="true"><span class="in">${mkPx(px)}${bar}</span></span><figcaption>${n}. ${esc(tr(`mk.q.${n}`))}${x.eg ? ` <span class="mk-eg">${esc(tr("mk.eg"))}</span>` : ""}</figcaption></figure>`, x = say(q, "mk.q.exq"), y = say(a, "mk.q.exa");
  return `<div class="mk-ask" id="mkAsk">${one(1, 0, ["#ffd23f", "#14120d", "#c4342f"], `<span class="mkb">${mkSay(x, 84, 46, 15)}</span><span class="mkbig q">?</span>`, x)}<i aria-hidden="true">${ico("chev-r")}</i>${one(2, 2, ["#127a45", "#ffffff", "#ffd23f"], `<span class="mkb">${mkSay(y, 84, 46, 24)}</span>`, y)}</div>`;
}
/** A question of the list: the bubble, and the video that answers it or the answer alone. */
const mkAsked = (q, slug) => `<span class="pic">${slug && shCover(slug) ? vzImg(shCover(slug, 200)) : mkPaper(q.answerJa)}</span>`;
document.addEventListener("input", (e) => { const f = e.target.closest?.("[data-aqform]"), box = f && document.getElementById("mkAsk"); if (box) box.outerHTML = mkAsk(f.elements.ja?.value, f.elements.answerJa?.value); });
/** A text with the words that were found marked in it. */
function mkFound(text, found) {
  const list = [...new Set(found.filter((x) => x && text.toLowerCase().includes(String(x).toLowerCase())))].sort((a, b) => b.length - a.length);
  if (!list.length) return esc(text);
  return text.split(new RegExp(`(${list.map((x) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})`, "gi")).map((s, k) => (k % 2 ? `<mark>${esc(s)}</mark>` : esc(s))).join("");
}
/** What the wording check looks for, by kind: examples a person can read, the reason in the tip. */
function mkPatterns(V) {
  const first = lang === "ja" ? "ja" : "en", groups = [...new Set(V.tells.map((t) => t.group))], read = (t) => t.examples.filter((x) => !/[\\^$(){}[\]|?*+]/.test(x)).slice(0, 4);
  return `<div class="mk-pats">${groups.map((g) => `<section><h5>${esc(plainGroup(g))}</h5>${V.tells.filter((t) => t.group === g).sort((a, b) => Number(b.lang === first) - Number(a.lang === first)).map((t) => `<label title="${esc(t.why)}"><input type="checkbox" data-pltog="${esc(t.id)}" ${t.on ? "checked" : ""}><span>${read(t).length ? read(t).map((x) => `<s>${esc(x)}</s>`).join(" ") : esc(t.why)}</span></label>`).join("")}</section>`).join("")}</div>`;
}
/** The text that was checked, or an example, with its marks and what to say instead. */
function mkCheck(V) {
  const own = plainChecked?.items?.[0], text = own ? own.text || plainDraft.t : tr("mk.p.ex"), plain = V.tells.flatMap((t) => t.examples.map((x) => ({ ...t, found: x }))), tells = own ? own.tells : plain.filter((t) => text.toLowerCase().includes(t.found.toLowerCase())).filter((t, k, a) => a.findIndex((x) => x.id === t.id) === k);
  return `<div class="mk-found${own && !tells.length ? " ok" : ""}"><p>${mkFound(text, tells.map((t) => t.found))}</p>${own ? "" : `<span class="mk-eg">${esc(tr("mk.eg"))}</span>`}${tells.length ? `<ul>${tells.map((t) => `<li><b>${esc(t.found)}</b><span>${esc(t.why)}</span><strong>${ico("right", "sm")}${esc(t.fix)}</strong></li>`).join("")}</ul>` : `<strong class="clean">${ico("check")}${esc(tr("pl_w.clean"))}</strong>`}</div>`;
}

/* ---------- Photo posts ---------- */
/** What became of a set's Story: its views as a bar in the network's colour, beside the most viewed one; striped while it is booked. */
function mkPhOut(x, most) {
  if (!x.storyPosted && !x.storyQueued) return "";
  const v = x.storyResult?.views, say = x.storyPosted ? `${tr("td_ph.out", { d: shortDay(tdPhWall(x.storyPosted.at).slice(0, 10)) })}${v != null ? ` · ${tr("td_ph.views", { n: vzN(v) })}` : ""}` : tr("td_ph.booked", { d: tdPhWhen(x.storyQueued.at) });
  return `<span class="mk-out ${x.storyPosted ? "" : "b"}" title="${esc(say)}" style="--c:${vzCol("instagram")}">${netLogo("instagram", "sm")}<i aria-hidden="true">${x.storyPosted ? (v ? `<u style="width:${(100 * v / most).toFixed(1)}%"></u>` : "") : "<u></u>"}</i><strong aria-hidden="true">${x.storyPosted ? (v == null ? "–" : vzN(v)) : ico("cal", "sm")}</strong><span class="sr">${esc(say)}</span></span>`;
}
/** The pictures of the kind that is chosen: own sets in that look and subject, or drawn ones. */
function mkPhFan(sets) {
  const seen = new Set(), list = sets.filter((x) => (!phLook || x.style === phLook) && (!phTheme || x.theme === phTheme) && (phFormat ? x.format === phFormat : !x.format) && (phLook || (!seen.has(x.style) && seen.add(x.style)))).slice(0, 6);
  return `<span class="mk-phfan" aria-hidden="true">${list.length ? list.map((x) => `<img src="${phFile(x, x.slides[0])}" alt="" loading="lazy">`).join("") : [0, 1, 2].map((i) => `<i>${artPic(i)}</i>`).join("")}</span>`;
}
/** The next booked Story with its picture. */
function mkPhNext(sets) {
  const x = sets.filter((s) => s.storyQueued && !s.storyPosted).sort((a, b) => Date.parse(a.storyQueued.at) - Date.parse(b.storyQueued.at))[0];
  return `<span class="td-phnext">${x ? `<img src="${phFile(x, x.slides[0])}" alt="">` : ""}${ico("cal", "sm")} ${esc(x ? tr("td_ph.next", { d: tdPhWhen(x.storyQueued.at) }) : tr("td_ph.nonext"))}</span>`;
}
/** Beside the preview: its pictures, and how each look did as a Story. */
function mkPhSide(s) {
  const sets = phView?.sets || [], looks = [...(phView?.looks || [])].filter((l) => l.views > 0).sort((a, b) => b.views - a.views).slice(0, 8), top = looks[0]?.views, name = (id) => (phView.templates?.styles || PH_STYLES).find((x) => x[0] === id)?.[lang === "ja" ? 2 : 1] || id;
  const pics = phTab === "ig" && s.slides.length > 1 ? `<div class="mk-slides">${s.slides.map((f, i) => `<button type="button" data-mkslide="${i}" aria-label="${i + 1} / ${s.slides.length}" data-kind="open"><img src="${phFile(s, f)}" alt="" loading="lazy"><b>${i + 1}</b></button>`).join("")}</div>` : "";
  return `${pics}${looks.length > 1 ? `<section class="mk-looks"><h4>${netLogo("instagram", "sm")} ${esc(tr("ph.looks"))}</h4><ul>${looks.map((l) => { const x = sets.find((y) => y.style === l.style && y.storyPosted) || sets.find((y) => y.style === l.style); return `<li class="${l.style === s.style ? "on" : ""}" title="${esc(tr("mk.ph.n", { n: l.stories, v: l.views }))}">${x ? `<img src="${phFile(x, x.slides[0])}" alt="" loading="lazy">` : "<i></i>"}<span>${esc(name(l.style))}</span><em aria-hidden="true"><u style="width:${(100 * l.views / top).toFixed(1)}%;background-color:${vzCol("instagram")}"></u></em><b>${vzN(Math.round(l.views))}</b></li>`; }).join("")}</ul></section>` : ""}`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-mkslide]"), to = b && document.querySelector(".ph-swipe"); if (!to) return;
  to.scrollTo({ left: to.clientWidth * b.dataset.mkslide, behavior: moCalm() ? "auto" : "smooth" });
});

/* ---------- The script page: pictures out of the film itself ---------- */
var MKV = { got: new Map(), want: [], on: false };
/** An attribute for a box that shows the film at second t: taken from the video once, one after the other, then kept. */
function mkShot(src, t) {
  const k = `${src}|${t.toFixed(1)}`, have = MKV.got.get(k);
  if (have === undefined && !MKV.want.some((w) => w.k === k)) { MKV.want.push({ k, src, t }); setTimeout(mkShoot, 60); }
  return ` data-mkshot="${esc(k)}"${have ? ` style="background-image:url('${have}')"` : ""}`;
}
async function mkShoot() {
  if (MKV.on) return; MKV.on = true;
  const v = document.createElement("video"), c = document.createElement("canvas"), once = (ev, go) => new Promise((ok) => { const end = (r) => { clearTimeout(late); v.removeEventListener(ev, yes); v.removeEventListener("error", no); ok(r); }, yes = () => end(true), no = () => end(false), late = setTimeout(no, 8000); v.addEventListener(ev, yes); v.addEventListener("error", no); go(); });
  v.muted = true; v.preload = "auto"; c.width = 108; c.height = 192;
  let src = "", ok = false;
  while (MKV.want.length) {
    if (page !== "explainer") { MKV.want = []; break; }
    const w = MKV.want.shift(); let url = "";
    if (src !== w.src) { src = w.src; ok = await once("loadeddata", () => { v.src = src; }); }
    if (ok && await once("seeked", () => { v.currentTime = Math.max(0.05, Math.min(w.t, (v.duration || w.t) - 0.1)); })) try { c.getContext("2d").drawImage(v, 0, 0, 108, 192); url = c.toDataURL("image/jpeg", 0.8); } catch { /* the sign stays */ }
    if (MKV.got.size > 400) MKV.got.clear();
    MKV.got.set(w.k, url);
    if (url) document.querySelectorAll("[data-mkshot]").forEach((el) => { if (el.dataset.mkshot === w.k) el.style.backgroundImage = `url('${url}')`; });
  }
  v.removeAttribute("src"); v.load(); MKV.on = false;  // a video left open keeps a connection
}
