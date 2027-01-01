/* The cutting room: what its panels say, as pictures (docs/room.md). The rules, the loudness and the checks are the ones
   18-editor.js and 19-making.js work out; here they are only drawn. */
Object.assign(I18N.en, {
  "mw.cut.ok": "Good", "mw.cut.look": "{n} to look at", "mw.cut.stop": "{n} in the way", "mw.cut.cover": "The cover is the picture at {s} s. Press \"Use as cover\" under the player to take another.",
  "mw.cut.len": "The bar is the longest this network takes. The coloured part is this video.", "mw.cut.left": "left today", "mw.cut.leftall": "left in total", "mw.cut.perreel": "for one reel", "mw.cut.sec": "{s} s"
});
Object.assign(I18N.ja, {
  "mw.cut.ok": "問題なし", "mw.cut.look": "{n}件を確認", "mw.cut.stop": "{n}件を修正", "mw.cut.cover": "表紙は{s}秒の画面です。プレーヤーの下の「表紙にする」で変えられます。",
  "mw.cut.len": "バー全体がこのSNSの上限、色の部分がこの動画の長さです。", "mw.cut.left": "今日の残り", "mw.cut.leftall": "全体の残り", "mw.cut.perreel": "1本の上限", "mw.cut.sec": "{s}秒"
});
/* ---- Library: what of it is still fresh ---- */
function mwStock(all, unused, once, more) {
  if (!all) return "";
  const part = (cls, n, label, quick) => `<${quick ? `button type="button" data-quick="${quick}" data-kind="quiet"` : "span"} class="${cls}" style="--n:${n}"><b>${vzN(n)}</b><small>${esc(tr(label))}</small></${quick ? "button" : "span"}>`;
  return `<div class="mw-stock"><div class="bar" aria-hidden="true"><i class="u-unused" style="flex:${unused}"></i><i class="u-used" style="flex:${once}"></i><i class="u-over" style="flex:${more}"></i></div>
    <div class="keys">${part("all", all, "et.shown", "all")}${part("u-unused", unused, "ux2.pr.i.unused", "unused")}${part("u-used", once, "et.once")}${part("u-over", more, "et.more")}</div></div>`;
}
/* ---- In reel: every clip as its picture, as long as it is on screen ---- */
function mwInReel() {
  const most = Math.max(...edit.shots.map((s) => s.sec), 1);
  return `<div class="mw-inreel">${edit.shots.map((s, i) => {
    const m = reel.shots.find((x) => x.file === s.file), tip = [s.file, m ? `${m.source.width}×${m.source.height} · ${m.source.fps ?? "?"} fps${m.source.hdr ? " · HDR" : ""} · ${(m.captured || "").slice(0, 10)}` : "", s.start != null ? tr("et.from", { s: s.start }) : s.picked != null ? tr("et.fromauto", { s: s.picked }) : tr("et.best")].filter(Boolean).join("\n");
    return `<div class="card ${sel?.type === "shot" && sel.i === i ? "sel" : ""}" role="button" tabindex="0" data-shot="${i}" title="${esc(tip)}" aria-label="${esc(`${i + 1}. ${s.file}, ${tr("et.onscreen", { s: s.sec })}`)}"><span class="pic">${s.thumb ? `<img src="${file(s.thumb)}" alt="" loading="lazy">` : ico(s.kind === "video" ? "film" : "image")}<i class="no">${i + 1}</i><i class="cam">${ico(m ? DEVICE_ICON[m.device] || "camera" : s.kind === "video" ? "film" : "image", "sm")}</i></span><span class="sec"><i style="width:${100 * s.sec / most}%"></i><b>${esc(tr("mw.cut.sec", { s: +Number(s.sec).toFixed(2) }))}</b></span></div>`;
  }).join("")}</div>${whyText(tr("et.clips", { n: edit.shots.length }))}`;
}
document.addEventListener("keydown", (e) => { if (e.key === "Enter" && e.target.matches?.(".mw-inreel .card")) { e.preventDefault(); e.target.click(); } });
/* ---- Sound: a track as a strip, as long as it is against the reel ---- */
function mwTrack(a, on) {
  const sec = a.duration || 0, need = total(), free = ["CC0", "PDM", "OWN"].includes(a.license), room = ["sun", "nose", "sky2", "grass", "iris"][[...String(a.id)].reduce((n, c) => n + c.charCodeAt(0), 0) % 5];
  return `<div class="mw-track ${on ? "on" : ""}" style="--c:var(--${room})"><button class="icon" data-listen="${esc(a.file)}" title="${esc(tr("et.listen"))}" aria-label="${esc(`${tr("et.listen")}: ${a.title}`)}" data-kind="quiet">${ico("play")}</button>
    <div class="what"><b title="${esc(a.title)}">${esc(a.title)}</b><small>${esc(a.creator || "")}${a.creator ? " · " : ""}<span class="${free ? "" : "mw-lic"}">${esc(a.license === "OWN" ? tr("et.madehere") : a.license)}</span>${a.landing ? ` · <a href="${escUrl(a.landing)}" target="_blank" rel="noopener">${tr("et.source")}</a>` : ""}</small>${a.kind === "music" && need ? `<span class="len" title="${esc(tr("mw.cut.sec", { s: Math.round(sec) }))}"><i style="width:${Math.min(100, 100 * sec / need)}%"></i></span>` : ""}</div><span class="s">${esc(tr("mw.cut.sec", { s: a.kind === "music" ? Math.round(sec) : sec.toFixed(1) }))}</span>
    ${a.kind === "music" ? `<button class="toggle ${on ? "on" : ""}" aria-pressed="${on}" data-use-music="${esc(a.id)}">${on ? ico("check", "sm") + tr("et.inuse") : tr("et.use")}</button>` : ""}</div>`;
}
/* ---- Exports: a network, the shapes it takes, and how much of its time the video fills ---- */
const mwClock = (s) => (s >= 60 ? tr("ux2.exp.min", { n: Math.round(s / 60) }) : tr("ux2.exp.sec", { n: s }));
function mwExport(c, got) {
  const sec = reel.durationSec || 0, over = sec > c.maxSec, k = Math.max(sec / c.maxSec, .015), net = netOf(c.id);
  return `<div class="chan mw-ex ${got ? "got" : ""}" data-channel="${c.id}"><div class="head">${netLogo(c.id)}<div><b>${esc(c.name)}</b></div>${whyText([(lang === "ja" && c.whoJa) || c.who, (lang === "ja" && c.noteJa) || c.note, got ? got.videos.map((v) => `${v.file}, ${v.w}×${v.h}, ${v.fps} fps, ${v.sec} s, ${v.mb} MB`).join("; ") : ""].filter(Boolean).join(" "))}<span class="grow"></span><span class="mw-st ${got ? "ok" : ""}">${ico(got ? "check" : "clock", "sm")}${tr(got ? "ux2.exp.ready" : "ux2.exp.renderfirst")}</span></div>
    <div class="mw-fill"><span class="shapes">${c.files.map((f) => `<i style="aspect-ratio:${f.w} / ${f.h}" title="${f.w}×${f.h}">${f.aspect.replace("x", ":")}</i>`).join("")}</span><span class="time ${over ? "over" : ""}" style="--c:${vzCol(net)}" title="${esc(tr("mw.cut.len"))}"><i style="width:${Math.min(100, 100 * k)}%"></i></span><span class="max"><b>${Math.round(sec)}s</b> / ${esc(mwClock(c.maxSec))}</span></div>
    ${got ? exportActions(c.id, got) : ""}</div>`;
}
/* ---- AI: what each touch does to a picture ---- */
const MW_AI = {
  review: '<path fill="#fff" d="M3 6h12v8H3z"/><path fill="#14120d" d="M7 8h4v4H7z"/><path fill="var(--sun)" d="M17 4h4v4h-4z"/>', sharpen: '<path fill="#8b9a94" d="M3 4h9v14H3z"/><path fill="var(--sun)" d="M12 4h9v14h-9z"/><path fill="#14120d" d="M14 8h5v2h-5zM14 12h5v2h-5z"/>',
  slowmo: '<path fill="#fff" d="M3 8h4v8H3z"/><path fill="#fff" opacity=".65" d="M9 8h4v8H9z"/><path fill="#fff" opacity=".35" d="M15 8h4v8h-4z"/>', living: '<path fill="#fff" d="M4 5h13v12H4z"/><path fill="var(--grass)" d="M4 13h13v4H4z"/><path fill="#14120d" d="M18 10h3v2h-3zM19 8h1v6h-1z"/>',
  foley: '<path fill="#14120d" d="M4 9h3v5H4zM7 7h3v9H7z"/><path fill="#fff" d="M12 9h2v5h-2zM16 6h2v11h-2z"/>', behind: '<path fill="#fff" d="M3 5h18v4H3z"/><path fill="var(--fire)" d="M9 3h6v6H9zM7 9h10v10H7z"/>',
  music: '<path fill="#14120d" d="M9 4h9v3h-7v9H7v-3h2z"/><path fill="#14120d" d="M16 7h2v7h-4v-3h2z"/>', voice: '<path fill="#fff" d="M3 5h12v8H8v3H5v-3H3z"/><path fill="#14120d" d="M6 8h6v1H6zM6 10h4v1H6z"/>'
};
const mwAiPic = (t) => `<svg class="mw-aipic" viewBox="0 0 24 22" shape-rendering="crispEdges" aria-hidden="true">${MW_AI[t]}</svg>`;
/** What may still be spent: three gauges out of the limits set in Settings. */
function mwRoom2(room, caps = {}) {
  const one = (label, left, cap) => `<div><b>${usd(left ?? 0)}</b><small>${esc(tr(label))}</small>${cap ? `<span class="g"><i style="width:${Math.max(0, Math.min(100, 100 * (left ?? 0) / cap))}%"></i></span>` : ""}</div>`;
  return `<div class="mw-room" role="img" aria-label="${esc(tr("ait.room", { t: usd(room.today ?? 0), a: usd(room.total ?? 0), r: usd(caps.reel ?? 0) }))}">${one("mw.cut.left", room.today, caps.daily)}${one("mw.cut.leftall", room.total, caps.total)}${one("mw.cut.perreel", caps.reel, 0)}</div>`;
}
/* ---- Properties ---- */
/** The cut as its rhythm: one bar a clip, as wide as its seconds; a photo is striped. */
function mwBeat() {
  const shots = edit.shots, photos = shots.filter((s) => s.kind === "photo").length, lo = Math.min(...shots.map((s) => s.sec)), hi = Math.max(...shots.map((s) => s.sec));
  const pace = lo === hi ? tr("ux2.pr.pace1", { a: lo }) : tr("ux2.pr.pace2", { a: lo, b: hi }), ph = edit.happening ? `${photos} / ${shots.length}` : tr("ux2.pr.photosv", { p: photos, n: shots.length });
  return `<section class="mw-beat" aria-label="${esc(`${tr("ux2.pr.length")}: ${tr("ux2.pr.lengthv", { s: total().toFixed(1), n: shots.length })}. ${tr("ux2.pr.pace")}: ${pace}. ${tr("ux2.pr.photos")}: ${ph}`)}"><div class="n"><b>${esc(tr("mw.cut.sec", { s: +total().toFixed(1) }))}</b><span title="${esc(pace)}">${ico("film", "sm")}${shots.length - photos}</span><span title="${esc(`${tr("ux2.pr.photos")}: ${ph}`)}">${ico("image", "sm")}${photos}</span></div>
    <div class="strip" aria-hidden="true">${shots.map((s) => `<i class="${s.kind === "photo" ? "ph" : ""}" style="flex:${s.sec}"${s.thumb ? ` data-im="1"` : ""}>${s.thumb ? `<img src="${file(s.thumb)}" alt="" loading="lazy">` : ""}</i>`).join("")}</div></section>`;
}
/** How loud it is, on the scale the networks are heard on: quiet, right, loud. */
function mwLoud(lufs) {
  const n = Number(lufs); if (!Number.isFinite(n)) return "";
  const at = Math.max(0, Math.min(100, (n + 24) / 20 * 100)), say = tr(n < -16 ? "ux2.pr.quiet" : n > -12 ? "ux2.pr.loud" : "ux2.pr.loudok");
  return `<span class="mw-loud" role="img" aria-label="${esc(say)}" title="${esc(`${say} (${lufs} ${tr("et.lufs")})`)}"><i class="ok"></i><i class="at" style="left:${at}%"></i></span>`;
}
const mwLamp = (cls, icon, label, value, more = "") => `<details class="mw-lamp ${cls}"><summary>${ico(icon)}<span><small>${esc(label)}</small><b>${esc(value)}</b></span></summary><div>${more}</div></details>`;
function mwPropsHtml(st, v) {
  const cover = shCover(edit.slug, 240), mus = reel.audio.music, fx = reel.audio.sfx?.length || 0;
  const qa = reel.qa && typeof reel.qa === "object" ? Object.values(reel.qa).flatMap((x) => (x?.checks || []).filter((c) => c.level !== "ok")) : null, iss = edIssues(), stop = iss.filter((x) => x.sev === "block").length, look = iss.filter((x) => x.sev === "look").length;
  const faces = edit.blurFaces ? ["ok", "ux2.pr.blurred"] : st.faces > 0 ? (reel.review?.consent || consentAll() ? ["ok", "ux2.pr.agreed"] : ["warn", "ux2.pr.tick"]) : ["ok", "ux2.pr.none"];
  return `${mwBeat()}
    <div class="mw-pgrid"><figure class="mw-cov" title="${esc(tr("mw.cut.cover", { s: coverSec(edit).toFixed(2) }))}">${cover ? vzImg(cover) : mkPaper(edit.title_ja)}<figcaption>${ico("image", "sm")}${coverSec(edit).toFixed(1)}s</figcaption></figure>
      <div class="mw-sound"><small>${ico("music", "sm")}${esc(tr("ux2.pr.sound"))}</small><b>${mus ? esc(mus.title) : `<a href="#" data-goto-audio="1">${ico("plus", "sm")}${esc(tr("ux2.pr.addmusic").replace(/[.。]$/, ""))}</a>`}</b>${mus ? `<span class="meta">${esc(mus.creator)}, ${esc(mus.license)}</span>` : ""}${mwLoud(st.lufs)}${fx ? `<span class="meta">${esc(tr("ux2.pr.fx", { n: fx }).replace(/^\+\s*/, ""))}</span>` : ""}</div>
      <div class="mw-size" title="${esc(`${v.codec} · ${v.audio} ${v.rate} Hz`)}"><i aria-hidden="true" style="aspect-ratio:${v.width} / ${v.height}"></i><b>${esc(v.width)}×${esc(v.height)}</b><small>${esc(v.fps)} fps</small></div></div>
    <div class="mw-lamps">${mwLamp(stop ? "bad" : look ? "warn" : "ok", stop || look ? "alert" : "check", tr("ux2.pr.rules"), stop ? tr("mw.cut.stop", { n: stop }) : look ? tr("mw.cut.look", { n: look }) : tr("mw.cut.ok"), cIssuesRow())}
      ${mwLamp(!qa ? "" : qa.some((c) => c.level === "bad") ? "bad" : qa.length ? "warn" : "ok", !qa ? "clock" : qa.length ? "alert" : "check", tr("ux2.pr.quality"), !qa ? "–" : qa.length ? tr("mw.cut.look", { n: qa.length }) : tr("mw.cut.ok"), qaLine(reel.qa))}
      ${mwLamp(faces[0], "user", tr("ux2.pr.faces"), st.faces > 0 ? String(st.faces) : faces[0] === "ok" ? tr("mw.cut.ok") : "–", esc(tr(faces[1])))}</div>
    <div class="mw-sws"><button type="button" class="toggle mw-tg ${edit.keep?.colorMatch !== false ? "on" : ""}" aria-pressed="${edit.keep?.colorMatch !== false}" id="colorMatch" title="${esc(tr("ux2.pr.colortip"))}">${ico("image")}${tr("ux2.pr.color")}</button>
      <button type="button" class="toggle mw-tg ${edit.blurFaces ? "on" : ""}" aria-pressed="${!!edit.blurFaces}" id="blurFaces" title="${esc(tr("ux2.pr.blurtip"))}">${ico("user")}${tr("ux2.pr.blur")}</button>
      ${reel.audio?.voice ? `<button type="button" class="toggle mw-tg ${edit.keep?.spokenWords !== false ? "on" : ""}" aria-pressed="${edit.keep?.spokenWords !== false}" id="spokenWords" title="${esc(tr("ux2.pr.voicetip"))}">${ico("type")}${tr("ux2.pr.voice")}</button>` : ""}
      <div class="mw-steady"><span>${ico("phone")}${esc(tr("ux2.pr.steady").replace(/[:：]$/, ""))}</span><span class="mw-join">${["auto", "on", "off"].map((m) => `<button type="button" class="toggle ${(edit.keep?.stabilize || "auto") === m ? "on" : ""}" aria-pressed="${(edit.keep?.stabilize || "auto") === m}" data-stab="${m}" title="${esc(tr("ux2.pr.st." + m + "tip"))}">${tr("ux2.pr.st." + m)}</button>`).join("")}</span></div>
      ${edit.bpm ? `<span class="chip">${ico("music", "sm")} ${tr("ux2.pr.bpm", { n: esc(edit.bpm) })}</span>` : ""}</div>`;
}
/** Where the words stand, on a small screen each. */
const MW_LAY = { column: '<path fill="#fff" d="M13 3h2v13h-2z"/><path fill="var(--sun)" d="M3 24h9v2H3z"/>', centre: '<path fill="#fff" d="M3 7h12v2H3zM5 11h8v2H5z"/><path fill="var(--sun)" d="M4 24h10v2H4z"/>', lower: '<path fill="#fff" d="M3 21h12v2H3zM3 25h9v2H3z"/><path fill="var(--sun)" d="M3 4h9v2H3z"/>', split: '<path fill="#fff" d="M3 3h2v13H3z"/><path fill="var(--sun)" d="M7 24h8v2H7z"/>' };
const mwLayPic = (k) => `<svg viewBox="0 0 18 32" shape-rendering="crispEdges" aria-hidden="true">${MW_LAY[k]}</svg>`;
const mwLayouts = () => `<div class="mw-lays">${Object.entries(STYLE_LABEL).map(([k, [, label, tip]]) => `<button type="button" class="toggle ${edit.style === k ? "on" : ""}" aria-pressed="${edit.style === k}" data-style="${k}" title="${esc(tr(tip))}">${mwLayPic(k)}<span>${esc(tr(label))}</span></button>`).join("")}</div>`;
