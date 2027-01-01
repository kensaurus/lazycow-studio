/* ---------- Footage › By day (24 Dec 2026) ----------
   A reel about one thing that happened (py/studio/happening.py): the days with the most pictures nobody was shown at the
   left, one day's pictures in the middle, and a tray below: tap pictures in the order they should play, give one a line,
   write the title, press Make it. One screen; what the person picked stays while they look at another day.
   Below it: the cameras that delete their films (py/studio/keep.py), drawn into Footage › Add footage by keepHtml(). */
var hap = { v: null, day: null, items: {}, tray: [], busy: false, making: false, title: "", people: false };  // var: 17-footage.js draws hapHtml()
/* A folder that starts with a day reads as that day and its own words: "20260815-lake-trip" is "15 Aug 2026 · lake trip". */
const hapWhen = (w) => {
  const m = /^(20\d\d)-?([01]\d)-?([0-3]\d)(?!\d)[-_ ]*(.*)$/.exec(w), said = (s) => s.replace(/[-_\s]+/g, " ").trim();
  if (!m) return said(w);
  const day = new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  if (isNaN(day)) return said(w);
  return [day.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short", year: "numeric" }), said(m[4])].filter(Boolean).join(" · ");
};
const hapAgain = () => { if (page === "footage" && footTabNow() === "days") renderHome(true); };
async function hapLoad() {
  if (hap.busy) return;
  hap.busy = true;
  try { hap.v = await api(`/api/happenings?limit=80&each=4${hap.people ? "&people=1" : ""}`); if (!hap.day) hap.day = hap.v.happenings[0]?.where || null; } catch (e) { hap.v = { error: e.message }; }
  hap.busy = false;
  hapAgain();
  if (hap.v?.reading) lookAgain("days", hapLoad);
}
async function hapDay(where) {
  if (hap.items[where]) return;
  hap.items[where] = "…";
  try { hap.items[where] = (await api(`/api/happenings?limit=1&each=400&where=${encodeURIComponent(where)}${hap.people ? "&people=1" : ""}`)).happenings[0]?.items || []; }
  catch (e) { hap.items[where] = { error: e.message }; }  // kept, so drawing the page does not ask again by itself
  hapAgain();
}
const hapTab = () => { const n = hap.v?.happenings?.filter((d) => d.new >= 4).length; return n ? tr("hp_v.tabinfo", { n }) : tr("hp_v.tabnone"); };
const hapPic = (x) => (x.thumb ? `<img src="${file(x.thumb)}" alt="${esc(x.shows.join(", "))}" loading="lazy">` : `<span class="ve-ph">${ico("image", "sm")}</span>`);
function hapHtml() {
  if (!hap.v) { hapLoad(); return `<section class="panel hp"><div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("hp_v.loading"))}</span></div></section>`; }
  if (hap.v.error) return `<section class="panel hp"><p class="meta warnline">${ico("alert", "sm")} ${esc(hap.v.error)}</p><button data-hpreload="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("fm_m.retry"))}</button></section>`;
  const days = hap.v.happenings;
  if (!days.length) return `<section class="panel hp"><p>${esc(tr("hp_v.empty"))}</p></section>`;
  if (hap.day) hapDay(hap.day);
  const items = hap.items[hap.day], at = (id) => hap.tray.findIndex((t) => t.id === id);
  const twin = (d) => { const n = days.filter((x) => hapWhen(x.where) === hapWhen(d.where)).indexOf(d); return n ? ` (${n + 1})` : ""; };  // two folders of one day
  const day = (d) => `<li><button class="hp-day${hap.day === d.where ? " on" : ""}" data-hpday="${esc(d.where)}" aria-pressed="${hap.day === d.where}">
      ${pcLeaf(d.where)}<span class="hp-three">${d.items.slice(0, 3).map(hapPic).join("")}</span><span class="hp-say"><b title="${esc(d.where)}">${esc(hapWhen(d.where).split(" · ").slice(/^20\d\d/.test(d.where) ? 1 : 0).join(" · ") + twin(d))}</b>${pcUse(d.new, d.files - d.new)}</span><span class="num" title="${esc(tr("hp_v.newtip", { n: d.new, t: d.files }))}"><span class="sr">${esc(hapWhen(d.where))}</span>${d.new}<small>${esc(tr("pc.newn"))}</small></span></button></li>`;
  const pick = (x) => { const i = at(x.id); return `<li><button class="hp-pic${i >= 0 ? " on" : ""}" data-hppick="${x.id}" aria-pressed="${i >= 0}" title="${esc(x.shows.join(", "))}">${hapPic(x)}${x.new ? `<i class="hp-dot" title="${esc(tr("hp_v.new"))}"></i>` : ""}${x.kind === "video" ? `<span class="hp-sec">${ico("play", "sm")} ${Math.round(x.seconds || 0)}s</span>` : x.is360 ? `<span class="hp-sec">360°</span>` : ""}${i >= 0 ? `<b class="hp-n">${i + 1}</b>` : ""}</button></li>`; };
  const loose = Array.isArray(items) ? items.filter((x) => x.placeFrom === "folder").length : 0;
  const last = hap.tray.length - 1;
  const slot = (t, i) => `<li class="hp-slot">${hapPic(t)}<b class="hp-n">${i + 1}</b><button class="hp-x icon" data-kind="drop" data-hpdrop="${t.id}" aria-label="${esc(tr("hp_v.drop"))}">${ico("x", "sm")}</button>
      ${i === 0 || i === last ? `<span class="hp-fix">${esc(tr(i === 0 ? "hp_v.first" : "hp_v.last"))}</span>` : `<input data-hpline="${t.id}" maxlength="90" value="${esc(t.line || "")}" placeholder="${esc(tr("hp_v.line"))}" aria-label="${esc(tr("hp_v.linefor", { n: i + 1 }))}">`}</li>`;
  return `<section class="panel hp">
    <div class="row"><h2>${ico("cal", "sm")} ${esc(tr("hp_v.h"))}${why("hp_v.why")}</h2><span class="grow"></span>
      <label class="switch"><input type="checkbox" data-hppeople="1" ${hap.people ? "checked" : ""}><span>${esc(tr("hp_v.people"))}</span></label></div>
    ${loose ? `<p class="meta hp-loose">${ico("pin", "sm")} ${esc(tr("hp_v.loose", { n: loose, t: items.length }))}</p>` : ""}
    <div class="hp-body"><ul class="hp-days" data-keepscroll="hpdays">${days.map(day).join("")}</ul>
      ${Array.isArray(items) ? `<ul class="hp-grid" data-keepscroll="hpgrid">${items.map(pick).join("")}</ul>` : items?.error ? `<div class="hp-wrong"><p class="meta warnline">${ico("alert", "sm")} ${esc(items.error)}</p><button data-hpdayagain="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("fm_m.retry"))}</button></div>` : `<div class="loading-block" role="status"><span class="spin"></span></div>`}</div>
    <div class="hp-tray${hap.tray.length ? "" : " none"}">
      ${hap.tray.length < 4 ? `<ol class="hp-slots" ${hap.tray.length ? "" : 'aria-hidden="true"'}>${hap.tray.map(slot).join("")}${Array.from({ length: 6 - hap.tray.length }, (_, i) => `<li class="hp-slot wait">${i + hap.tray.length + 1}</li>`).join("")}</ol>` : ""}${hap.tray.length >= 4 ? `<ol class="hp-slots">${hap.tray.map(slot).join("")}</ol>` : hap.tray.length ? "" : `<p class="meta">${esc(tr("hp_v.pick"))}</p>`}
      <div class="hp-make"><input data-hptitle="1" maxlength="90" value="${esc(hap.title)}" placeholder="${esc(tr("hp_v.title"))}" aria-label="${esc(tr("hp_v.title"))}">
        <button class="primary" data-hpmake="1" data-kind="make" ${hap.making || hap.tray.length < 4 || !hap.title.trim() ? "disabled" : ""}>${hap.making ? `<span class="spin"></span>` : ico("play", "sm")}${esc(tr("hp_v.make"))}</button></div>
    </div></section>`;
}
const hapWords = (t) => (/[\u3040-\u30ff\u3400-\u9fff]/.test(t) ? { ja: t } : { en: t });
async function hapMake() {
  hap.making = true; hapAgain();
  const last = hap.tray.length - 1;
  const clips = hap.tray.map((t, i) => ({ id: t.id, ...(t.line?.trim() && i > 0 && i < last ? { line: hapWords(t.line.trim()) } : {}) }));
  try {
    const r = await post("/api/happenings", { title: hapWords(hap.title.trim()), clips, people: hap.people });
    Object.assign(hap, { tray: [], title: "", making: false, v: null, items: {} });
    toast(`${ico("check", "sm")} ${esc(tr("hp_v.made"))} <a href="#/reel/${esc(r.project.slug)}">${esc(tr("hp_v.open"))}</a>`, 9000);
  } catch (e) { hap.making = false; toast(`${ico("alert", "sm")} ${esc(e.message)}`, 12000); }
  hapAgain();
}
document.addEventListener("click", (e) => {
  const on = (k) => e.target.closest?.(`[data-${k}]`);
  const d = on("hpday"), p = on("hppick"), x = on("hpdrop");
  if (d) { hap.day = d.dataset.hpday; return renderHome(true); }
  if (p) {
    const id = +p.dataset.hppick, i = hap.tray.findIndex((t) => t.id === id);
    if (i >= 0) hap.tray.splice(i, 1);
    else if (hap.tray.length < 24) hap.tray.push({ ...hap.items[hap.day].find((y) => y.id === id) });
    return renderHome(true);
  }
  if (x) { hap.tray = hap.tray.filter((t) => t.id !== +x.dataset.hpdrop); return renderHome(true); }
  if (on("hpdayagain")) { delete hap.items[hap.day]; return renderHome(true); }
  if (on("hpreload")) { hap.v = null; return renderHome(true); }
  if (on("hpmake")) return hapMake();
});
document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.matches?.("[data-hpline]")) { const s = hap.tray.find((y) => y.id === +t.dataset.hpline); if (s) s.line = t.value; }
  if (t.matches?.("[data-hptitle]")) { hap.title = t.value; const b = document.querySelector("[data-hpmake]"); if (b) b.disabled = hap.making || hap.tray.length < 4 || !hap.title.trim(); }
});
document.addEventListener("change", (e) => {
  if (!e.target.matches?.("[data-hppeople]")) return;
  Object.assign(hap, { people: e.target.checked, v: null, items: {} });
  renderHome(true);
});

/* Cameras that delete their films. */
var keepv = { v: null, busy: false, open: false, adding: false };
async function keepLoad() {
  if (keepv.busy) return;
  keepv.busy = true;
  try { keepv.v = await api("/api/sources/keep"); } catch (e) { keepv.v = { error: e.message, places: [] }; }
  keepv.busy = false;
  if (page === "footage" && footTabNow() === "add") renderHome(true);
}
function keepHtml() {
  if (!keepv.v) keepLoad();
  const V = keepv.v || { places: [] };
  const film = (p) => { const l = pcCam(p.id, 6); return l.length ? `<span class="pc-film" aria-hidden="true">${l.map((t) => pcImg(t, 200)).join("")}</span>` : ""; };
  const row = (p) => `<li class="kp-row${p.error ? " bad" : ""}">${film(p)}${ico(p.error ? "alert" : "camera", "sm")}<b>${esc(p.label)}</b>${uiLevel === "simple" ? "" : `<span class="meta kp-from">${esc(p.from)}</span>`}<span class="num">${esc(tr("kp_v.n", { n: p.kept }))}</span>${p.waiting ? `<span class="meta">${ico("clock", "sm")} ${esc(tr("kp_v.wait", { n: p.waiting }))}</span>` : ""}
      <button class="icon sm" data-kind="drop" data-kpdel="${esc(p.id)}" aria-label="${esc(tr("kp_v.stop", { n: p.label }))}" title="${esc(tr("kp_v.stop", { n: p.label }))}">${ico("x", "sm")}</button>${p.error ? `<span class="kp-err meta">${esc(p.error)}</span>` : ""}</li>`;
  const f = (k, w, type = "text") => `<label class="kp-${k}"><span>${esc(tr(`kp_v.${k}`))}</span><input name="${k}" type="${type}" ${type === "number" ? 'min="0" max="60" step="0.5"' : ""} placeholder="${esc(w)}" ${k === "from" ? "required" : ""}></label>`;
  return `<section class="panel kp"><div class="row"><h3>${ico("camera", "sm")} ${esc(tr("kp_v.h"))} ${why("kp_v.why")}</h3><span class="grow"></span>
      <button data-kpopen="1" aria-expanded="${keepv.open}" data-kind="bring">${ico(keepv.open ? "x" : "plus", "sm")}${esc(tr(keepv.open ? "kp_v.close" : "kp_v.add"))}</button></div>
    ${V.places.length ? `<ul class="kp-rows">${V.places.map(row).join("")}</ul>` : ""}
    ${keepv.open ? `<form class="kp-form" data-kpform="1">${f("from", "me@camera-pc:~/films")}${f("label", tr("kp_v.eg"))}${f("match", "*-vertical.mp4")}${f("skipStart", "0", "number")}${f("skipEnd", "0", "number")}
      <button class="primary" data-kind="bring" ${keepv.adding ? "disabled" : ""}>${ico("check", "sm")}${esc(tr("kp_v.save"))}</button></form>` : ""}</section>`;
}
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-kpopen]")) { keepv.open = !keepv.open; return renderHome(true); }
  const d = e.target.closest?.("[data-kpdel]"); if (!d) return;
  try { await post("/api/sources/keep/remove", { id: d.dataset.kpdel }); toast(`${ico("check", "sm")} ${esc(tr("kp_v.stopped"))}`, 5000); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  keepv.v = null; renderHome(true);
});
document.addEventListener("submit", async (e) => {
  const form = e.target.closest?.("[data-kpform]"); if (!form) return;
  e.preventDefault();
  const b = Object.fromEntries(new FormData(form));
  keepv.adding = true;
  try { await post("/api/sources/keep", b); Object.assign(keepv, { open: false, v: null }); toast(`${ico("check", "sm")} ${esc(tr("kp_v.saved"))}`, 6000); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 12000); }
  keepv.adding = false;
  if (!keepv.open) renderHome(true);
});
Object.assign(I18N.en, {
  "hp_v.tab": "By day", "hp_v.tabinfo": "{n} new days", "hp_v.tabnone": "one day, one story", "hp_v.h": "What happened that day?",
  "hp_v.why": "A reel about one real thing: tap the pictures in the order they should play, give some a line, write the title. Days with the most pictures nobody has seen come first. Photos move and stay at most 1.5 s.",
  "hp_v.loading": "Sorting your footage by day…", "hp_v.empty": "No footage yet: add some first.", "hp_v.people": "With people", "hp_v.newtip": "{n} of {t} never shown", "hp_v.new": "never shown",
  "hp_v.loose": "{n} of {t} do not say where they were taken. Leave out shops and stops on the way.",
  "hp_v.pick": "Tap 4 or more pictures, in order", "hp_v.first": "title", "hp_v.last": "name", "hp_v.line": "a line (optional)", "hp_v.linefor": "Line on picture {n}", "hp_v.drop": "Take out",
  "hp_v.title": "Title: what happened?", "hp_v.make": "Make it", "hp_v.made": "Being made.", "hp_v.open": "See it",
  "kp_v.h": "Keep the clips of a security camera", "kp_v.why": "The studio copies its new films here before they go, at every look for new footage. A folder on this computer, or on another one of yours: name@computer:folder, with the SSH key you already use.",
  "kp_v.add": "Add", "kp_v.close": "Close", "kp_v.n": "{n} kept", "kp_v.wait": "{n} still recording", "kp_v.stop": "Stop copying from {n}", "kp_v.stopped": "Stopped. What was copied stays.", "kp_v.from": "Folder", "kp_v.label": "Name", "kp_v.eg": "Sky camera",
  "kp_v.match": "Only files like", "kp_v.skipStart": "Cut first (s)", "kp_v.skipEnd": "Cut last (s)", "kp_v.save": "Copy from here", "kp_v.saved": "Saved. The first copy is running.",
});
Object.assign(I18N.ja, {
  "hp_v.tab": "日ごと", "hp_v.tabinfo": "新しい日 {n}", "hp_v.tabnone": "その日の出来事", "hp_v.h": "その日、何がありましたか？",
  "hp_v.why": "本当にあった、ひとつの出来事のリールです。写真を見せたい順に選び、いくつかにことばを付けて、タイトルを書きます。まだだれも見ていない写真が多い日が先に並びます。写真は動き、長くて1.5秒です。",
  "hp_v.loading": "素材を日ごとに並べています…", "hp_v.empty": "素材がまだありません。先に追加してください。", "hp_v.people": "人が写るものも", "hp_v.newtip": "{t}のうち{n}は未公開", "hp_v.new": "まだ見せていません",
  "hp_v.loose": "{t}のうち{n}は、撮った場所の記録がありません。お店や道の途中の写真は外してください。",
  "hp_v.pick": "見せたい順に、4つ以上選ぶ", "hp_v.first": "タイトル", "hp_v.last": "名前", "hp_v.line": "ことば（なくてもよい）", "hp_v.linefor": "{n}枚目のことば", "hp_v.drop": "外す",
  "hp_v.title": "タイトル：何がありましたか？", "hp_v.make": "作る", "hp_v.made": "作っています。", "hp_v.open": "見る",
  "kp_v.h": "防犯カメラの映像を残す", "kp_v.why": "新しい動画を、消える前にここへ写します。素材を確認するたびに動きます。このパソコンのフォルダ、またはご自分の別のパソコンのフォルダ（名前@パソコン:フォルダ、いま使っているSSHの鍵）。",
  "kp_v.add": "追加", "kp_v.close": "閉じる", "kp_v.n": "{n}本", "kp_v.wait": "撮影中 {n}本", "kp_v.stop": "{n}から写すのをやめる", "kp_v.stopped": "やめました。写した動画は残ります。", "kp_v.from": "フォルダ", "kp_v.label": "名前", "kp_v.eg": "空のカメラ",
  "kp_v.match": "このファイル名だけ", "kp_v.skipStart": "最初を切る（秒）", "kp_v.skipEnd": "最後を切る（秒）", "kp_v.save": "ここから写す", "kp_v.saved": "保存しました。最初のコピーをしています。",
});
