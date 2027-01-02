/* ---------- Footage as pictures (docs/room.md, "A colour means one thing") ----------
   What to film was a list of cards with small lines. Each is now a shot in a viewfinder: the picture to take, how many
   clips of it are left, and with which camera. Looks css/57-footage.css, words mw.*. */
Object.assign(I18N.en, {
  "mw.out": "Don't use this clip", "mw.outsub": "New videos leave it out. The file stays.", "mw.back": "Use it again", "mw.outis": "Left out of new videos.", "mw.outdone": "Left out of every new video. The file stays where it is.", "mw.backdone": "New videos may use it again.", "mw.can": "of {all} clips can go into a video", "mw.which": "See which are left out", "mw.o.ok": "ready", "mw.o.people": "people", "mw.o.short": "too short", "mw.o.filler": "ground, blur", "mw.o.place": "elsewhere", "mw.leftn": "{n} clips left", "mw.left1": "1 clip left", "mw.left0": "No clip left", "mw.fresh": "Never used", "mw.nofresh": "Used in {n}", "mw.looks": "How good it looks: {n} of 10", "mw.newest": "Press the video it should go into.", "mw.drop": "People point their phone at it and send you their videos."
});
Object.assign(I18N.ja, {
  "mw.out": "このクリップを使わない", "mw.outsub": "新しい動画には使いません。ファイルは残ります。", "mw.back": "また使う", "mw.outis": "新しい動画には使いません。", "mw.outdone": "これからの動画には使いません。ファイルはそのまま残ります。", "mw.backdone": "また動画に使えるようにしました。", "mw.can": "／ {all}本が動画に使えます", "mw.which": "使っていないクリップを見る", "mw.o.ok": "使える", "mw.o.people": "人が映る", "mw.o.short": "短すぎる", "mw.o.filler": "地面・ぶれ", "mw.o.place": "別の場所", "mw.leftn": "残り{n}本", "mw.left1": "残り1本", "mw.left0": "素材なし", "mw.fresh": "未使用", "mw.nofresh": "{n}本で使用", "mw.looks": "見た目のよさ：10点中{n}点", "mw.newest": "入れたい動画を押してください。", "mw.drop": "スマホをかざすだけで、動画を送ってもらえます。"
});
const mwShotCols = () => (innerWidth > 1500 ? 6 : innerWidth > 1000 ? 5 : innerWidth > 700 ? 3 : 2);
/** How many shots the window holds; the last place is the way to add footage. */
const mwShots = () => (innerWidth > 1000 ? Math.max(1, mwShotCols() * Math.max(2, Math.floor((innerHeight - 440) / 216)) - 1) : 7);
/** What to film, as a picture in a viewfinder. A clip that is there shows the place without words on it. */
function mwShot(t, p, scenes) {
  const need = lang === "ja" && !t.needJa ? "" : mkNeed(t), cam = /dji|drone|mavic/i.test(t.camera || "") ? "drone" : /iphone|phone|pixel|xiaomi|galaxy/i.test(t.camera || "") ? "phone" : "camera", name = thName(t) || t.theme;
  const src = t.clip ? thumb(t.clip, 480) : p ? shCover(p.slug, 480) : "", drawn = !src && t.drawn && !t.left;
  return `<li class="mw-shot${t.left ? "" : " out"}"><span class="mw-view${drawn ? " drawn" : ""}" aria-hidden="true">${src ? vzImg(src) : drawn ? `${bxPic(t.drawn)}<small>${esc(tr("jn_f.drawn"))}</small>` : pxScene(name.length)}</span>
    <em class="${t.left ? "few" : "none"}">${ico(t.left ? "film" : "alert", "sm")}${esc(t.left ? tr(t.left === 1 ? "mw.left1" : "mw.leftn", { n: t.left }) : tr("mw.left0"))}</em>${t.camera && !/^unknown/i.test(t.camera) ? `<i class="cam" title="${esc(t.camera)}">${ico(cam, "sm")}<span>${esc(t.camera)}</span></i>` : ""}
    <div><b${need ? "" : ` lang="${t.names ? lang : "ja"}"`}>${esc(need || name)}</b>${need ? `<small lang="${t.names ? lang : "ja"}">${esc(name)}</small>` : ""}${scenes}</div></li>`;
}
/** How many clips may be used, and why the rest may not: one bar of all of them. */
function mwUsable(h, n) {
  const out = { ...(h.out || {}) }; if (autoFaces) delete out.people;
  const icons = { people: "user", short: "clock", filler: "eye", place: "pin" }, rows = Object.keys(icons).filter((k) => out[k] > 0);
  const part = (k, x, icon, tip) => `<li class="o-${k}" style="flex-grow:${x}" title="${esc(tip)}"><i></i><span>${ico(icon, "sm")}<b>${vzN(x)}</b><small>${esc(tr(`mw.o.${k}`))}</small></span></li>`;
  return `<div class="wo-can mw-can"><p><b>${vzN(n)}</b><span>${esc(tr("mw.can", { all: vzN(h.all) }))}${autoFaces ? ` <small>${esc(tr("wo.peopleon"))}</small>` : ""}</span>${h.out?.people * 4 >= h.all ? woAgreeBtn("") : ""}</p>
    <ul>${part("ok", n, "check", tr("wo.can", { n: vzN(n), all: vzN(h.all) }))}${rows.map((k) => part(k, out[k], icons[k], tr(`wo.${k}`, { n: out[k] }))).join("")}</ul>${rows.length ? `<details class="wo-det"><summary>${esc(tr("mw.which"))}</summary>${woWhoHtml()}</details>` : ""}</div>`;
}

/* ---- Add footage ---- */
/* A way in that nothing came through yet, drawn: the code somebody points a phone at, the form somebody fills in. */
const MW_QR = ["kkkkk.k.kkkkk", "k...k..kk...k", "k.k.k.k.k.k.k", "k...k.kkk...k", "kkkkk.k.kkkkk", "......kk.....", "kk.kkk.k.kk.k", ".....k.kkk...", "kkkkk.k.k.kkk", "k...k..kk.k..", "k.k.k.kk..kkk", "k...k.k.kk..k", "kkkkk..kk.k.k"];
const MW_SKY = { db: "sun", gf: "iris", gp: "sky2", gd: "nose" };
const MW_WAY = {
  db: () => `<path fill="#fff" d="M4 3h17v17H4z"/><g transform="translate(6 5)">${pxRows(MW_QR)}</g><path fill="#14120d" d="M27 2h11v20H27z"/><path fill="#fff" d="M28 4h9v15h-9z"/><path fill="var(--grass)" d="M30 7h5v5h-5z"/><path fill="#14120d" d="M32 8h1v3h-1zM31 9h3v1h-3z"/><path fill="#c9c5b8" d="M30 14h5v1h-5z"/>`,
  gf: () => `<path fill="#14120d" d="M12 2h20v24H12z"/><path fill="#fff" d="M13 3h18v22H13z"/>${[6, 11, 16].map((y, i) => `<path fill="#14120d" d="M15 ${y}h3v3h-3z"/><path fill="${i === 2 ? "#fff" : "var(--grass)"}" d="M16 ${y + 1}h1v1h-1z"/><path fill="#c9c5b8" d="M20 ${y + 1}h${[9, 7, 8][i]}v1h-${[9, 7, 8][i]}z"/>`).join("")}`,
  gp: () => `<path fill="#14120d" d="M8 4h28v20H8z"/><path fill="#fff" d="M9 5h26v18H9z"/><path fill="var(--sky2)" d="M10 6h24v14H10z"/><path fill="var(--sun)" d="M29 7h3v3h-3z"/><path fill="var(--grass)" d="M10 17h24v3H10zM14 14h6v3h-6zM12 15h10v2H12zM24 12h5v5h-5zM22 14h9v3h-9z"/>`,
  gd: () => `<path fill="#14120d" d="M9 4h11v3h16v15H9z"/><path fill="var(--sun)" d="M10 5h9v3h16v13H10z"/><path fill="#fff" d="M12 10h21v2H12z"/><path fill="#14120d" d="M21 14h3v5h-3zM20 15h5v1h-5z"/>`
};
const mwWay = (k) => `<svg viewBox="0 0 44 22" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges"><rect x="-40" y="-40" width="130" height="110" fill="var(--${MW_SKY[k]})"/>${MW_WAY[k]()}</svg>`;
/** The clips of a camera by their day, one picture each. */
function mwDayPics(from) {
  const id = String(from || "").replace(/^keep:/, "").toLowerCase(), out = {};
  if (id) for (const i of pcAll()) if ((i.captured || i.file) && i.thumbs?.[0] && normPath(i.path).includes(`/${id}/`)) {
    const m = /(20\d\d)[-_]?([01]\d)[-_]?([0-3]\d)/.exec(i.file || i.path.split(/[\\/]/).pop()), day = m ? `${m[1]}-${m[2]}-${m[3]}` : localDay(Date.parse(i.captured));  // the day in the name first: a copy has the day it was copied
    out[day] ||= i.thumbs[0];
  }
  return out;
}
/** Which part of the camera's picture is used, and what is cut off its edges: on the picture itself. */
function mwCamPics(c) {
  const src = pcCam(String(c.from || "").replace(/^keep:/, ""), 1)[0], pic = src ? pcImg(src, 480) : pxScene(1), T = c.trim || {};
  return `<fieldset class="mw-crop"><legend>${esc(tr("dl_v.crop"))}</legend>${["auto", "left", "middle", "right"].map((k) => `<label class="c-${k}"><input type="radio" name="crop" value="${k}" ${String(c.crop) === k ? "checked" : ""}><span class="pic" aria-hidden="true">${pic}<i></i></span><b>${esc(tr(`dl_v.${k}`))}</b></label>`).join("")}</fieldset>
    <fieldset class="mw-trim"><legend>${esc(tr("dl_v.trim"))} ${why("dl_v.trimwhy")}</legend><span class="pic" aria-hidden="true" style="--l:${T.left || 0};--t:${T.top || 0};--r2:${T.right || 0};--b:${T.bottom || 0}">${pic}<i></i></span>${["left", "top", "right", "bottom"].map((k) => `<label class="t-${k}"><span>${esc(tr(`dl_v.${k}`))}</span><input name="trim_${k}" type="number" min="0" max="40" step="0.5" value="${esc(T[k] || 0)}"></label>`).join("")}</fieldset>`;
}
document.addEventListener("input", (e) => {  // the cut follows the number that is typed
  const k = /^trim_(left|top|right|bottom)$/.exec(e.target.name || "")?.[1], box = k && e.target.closest(".mw-trim")?.querySelector(".pic");
  if (box) box.style.setProperty({ left: "--l", top: "--t", right: "--r2", bottom: "--b" }[k], Number(e.target.value) || 0);
});

/* ---- One clip ---- */
/** A fact about a clip: a sign and a word. */
const mwFact = (icon, text, cls = "", tip = "") => (text ? `<li class="${cls}"${tip ? ` title="${esc(tip)}"` : ""}>${ico(icon)}<span>${esc(text)}</span></li>` : "");
/** A clip by itself: the picture as large as the window allows, what is known of it as signs, the videos it is in, and the ones it could go into. */
function mwClip(it) {
  const reelOf = (s) => overview.reels.find((r) => r.slug === s), can = overview.reels.filter((r) => r.rendered && !r.house), look = it.aesthetic == null ? null : Math.round(it.aesthetic);
  const near = can.filter((r) => !it.usedIn.includes(r.slug) && shCover(r.slug) && ["review", "topost"].includes(stageOf(r))).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 5), used = it.usedIn.length + (it.inVlogs?.length || 0);
  const place = placeText(it.place), from = isGp(it) ? tr("f.gpimport") : shootLabel(it.event).name;
  return `<div class="lightbox" data-fclose="1"><div class="lb-card mw-clip" role="dialog" aria-modal="true" aria-label="${esc(it.file)}">
    <div class="mw-big">${it.kind === "video" ? `<video src="/proxy?id=${it.id}"${it.thumbs?.[0] ? ` poster="${file(it.thumbs[0])}"` : ""} controls autoplay muted playsinline></video>` : `<img src="${file(it.thumbs[0] || it.path)}" alt="">`}</div>
    <div class="lb-meta"><div class="mw-chead">${it.captured ? pcLeaf(it.captured.slice(0, 10)) : ""}<p class="${used ? "u-used" : "u-unused"}"><b>${esc(used ? tr("mw.nofresh", { n: used }) : tr("mw.fresh"))}</b></p><button type="button" class="icon" data-fclose="1" data-kind="quiet" aria-label="${esc(tr("src.close"))}" title="${esc(tr("src.close"))}">${ico("x")}</button></div>
      <ul class="mw-cfacts">${it.device && it.device !== "unknown" ? mwFact(DEVICE_ICON[it.device] || "camera", it.device) : ""}${mwFact("pin", place)}${it.season ? mwFact(SEASON_ICON[it.season] || "leaf", SEASON_KEY[it.season] ? tr(SEASON_KEY[it.season]) : it.season) : ""}${it.tod ? mwFact(it.tod === "night" ? "moon" : "sun", it.tod) : ""}${it.duration ? mwFact("clock", `${Math.round(it.duration)}s`, "", it.fps ? `${Math.round(it.fps)} fps` : "") : ""}${it.width ? mwFact("image", `${it.width}×${it.height}`) : ""}${it.is360 ? mwFact("globe", "360°") : ""}${it.faces > 0 ? mwFact("user", tr("f.faces", { n: it.faces })) : ""}${mwFact(isGp(it) ? "image" : "folder", from, "wide", it.file)}</ul>
      ${look == null ? "" : `<p class="mw-score" role="img" aria-label="${esc(tr("mw.looks", { n: it.aesthetic.toFixed(1) }))}" title="${esc(tr("mw.looks", { n: it.aesthetic.toFixed(1) }))}">${ico("eye", "sm")}${Array.from({ length: 10 }, (_, i) => `<i class="${i < look ? "on" : ""}"></i>`).join("")}<b>${it.aesthetic.toFixed(1)}</b></p>`}
      ${it.seen ? `<p class="fm-seen">${ico("eye", "sm")} ${esc(it.seen.happens)}${it.seen.words ? ` <span class="meta">${esc(tr("fm_e.words"))} “${esc(it.seen.words)}”</span>` : ""}</p>` : ""}
      <div class="mw-tags">${footTags(it).map(([k, x]) => `<button type="button" data-ftag="${esc(k)}" data-kind="quiet">${esc(x)}</button>`).join("")}</div>
      ${used ? `<h3>${tr("f.usedby")}</h3><ul class="mw-in">${it.usedIn.map((s) => { const r = reelOf(s), c = shCover(s, 200); return `<li><a href="#/reel/${esc(s)}" title="${esc(r ? reelName(s) : s)}" aria-label="${esc(r ? reelName(s) : s)}">${c ? vzImg(c) : mkPaper(r ? reelName(s) : s)}</a></li>`; }).join("")}${(it.inVlogs || []).map((n) => `<li><a href="#/videos" class="vlog">${ico("play")}<span>${esc(tr("f.invlog", { n }))}</span></a></li>`).join("")}</ul>` : ""}
      <h3>${tr("f.addto")}</h3>${near.length ? `<ul class="mw-in to" aria-label="${esc(tr("mw.newest"))}">${near.map((r) => `<li><button type="button" data-mwto="${esc(r.slug)}" aria-pressed="false" aria-label="${esc(reelName(r.slug))}" title="${esc(reelName(r.slug))}" data-kind="quiet">${vzImg(shCover(r.slug, 200))}</button></li>`).join("")}</ul>` : ""}
      <div class="row mw-addrow"><select id="addToReel" aria-label="${esc(tr("f.choose"))}"><option value="">${tr("f.choose")}</option>${can.map((r) => `<option value="${esc(r.slug)}">${esc(reelName(r.slug))} · ${esc(r.slug)}</option>`).join("")}</select>
        <button class="primary" data-addto="${it.id}" data-kind="do">${ico("plus", "sm")}${tr("f.addto")}</button></div>
      <p class="mw-out"><button type="button" data-mwout="${it.id}" aria-pressed="${!!it.vetoed}" data-kind="${it.vetoed ? "do" : "drop"}">${ico(it.vetoed ? "check" : "x", "sm")}${esc(tr(it.vetoed ? "mw.back" : "mw.out"))}</button> <span class="meta">${esc(tr(it.vetoed ? "mw.outis" : "mw.outsub"))}</span></p></div></div></div>`;
}
document.addEventListener("click", async (e) => {  // kept out of every new video, or let in again; the file itself is never touched
  const b = e.target.closest?.("[data-mwout]"), it = b && lib.items.find((x) => String(x.id) === b.dataset.mwout); if (!it || b.disabled) return;
  b.disabled = true;
  try { await post("/api/veto", { id: it.id, on: !it.vetoed }); it.vetoed = !it.vetoed; toast(`${ico("check", "sm")} ${esc(tr(it.vetoed ? "mw.outdone" : "mw.backdone"))}`, 5000); } catch (err) { b.disabled = false; return toast(`${ico("alert", "sm")} ${esc(plainError(err.message))}`, 8000); }
  const box = b.closest(".lightbox"); if (box) { const host = document.createElement("div"); host.innerHTML = mwClip(it); box.querySelector(".mw-out").replaceWith(host.querySelector(".mw-out")); document.querySelector("[data-mwout]")?.focus(); }
});
const mwToMark = () => { const v = document.getElementById("addToReel")?.value; document.querySelectorAll("[data-mwto]").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.mwto === v))); };
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-mwto]"), s = b && document.getElementById("addToReel"); if (s) { s.value = b.dataset.mwto; mwToMark(); } });
document.addEventListener("change", (e) => { if (e.target.id === "addToReel") mwToMark(); });
