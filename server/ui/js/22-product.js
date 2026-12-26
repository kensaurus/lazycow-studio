/* ---------- Product videos (#/product; GET /api/product, py/studio/product.py, docs/product-kit.md) ----------
   An app's release kit (screens before and after, recordings, changelog lines, brand) made into an App Store preview, a
   Google Play promo or a social cut. Add a kit by its link (or a kit folder on this computer), look through its screens
   (drag a screen's slider, or use its arrow keys, to compare before and after), pick a preset (each card says whether the
   kit fits it and its spec), watch the moving storyboard drawn from the same timeline the render uses, render, download.
   The render uses no AI; the optional reviewer is priced first. Nothing here posts. Keys pv.*.
   Encoding (pvEnc*): the preset's store-compliant defaults (py/studio/product_encoding.py), the main choices and an
   Advanced disclosure; each field is range-checked as it is typed (encoding.fields from GET /api/product) and the whole is
   checked against the store's rules by POST /api/product/encoding/check (errors: the store requires it, warnings: it
   recommends it). The render sends only the fields changed here; "Save as this project's default" keeps them. */
const PV = { view: null, loading: false, err: null, kit: null, kitName: null, kitBusy: false, preset: null, plan: null, planOf: "", planErr: null,
  adding: false, addErr: null, jobs: {}, review: {}, anim: null, playing: true, t0: 0, at: 0,
  enc: { of: "", values: {}, check: null, local: {}, busy: false, seq: 0, timer: 0 } };
const pvHex = (c) => (/^#[0-9a-fA-F]{6}$/.test(String(c || "")) ? c : "#0d0f14");
const pvFile = (name, f) => `/api/product/file?name=${encodeURIComponent(name)}&kind=file&file=${encodeURIComponent(f)}`;
const pvVideo = (name, preset, v, dl) => `/api/product/file?name=${encodeURIComponent(name)}&kind=video&preset=${encodeURIComponent(preset)}${v ? `&v=${encodeURIComponent(v)}` : ""}${dl ? "&download=1" : ""}`;
const pvId = () => (PV.kit && PV.preset ? `pv-${PV.kit.name}--${pvKey()}` : "");
const pvActive = (j) => !!j && (j.status === "queued" || j.status === "running");
const pvSec = (s) => `${Math.round(Number(s) * 10) / 10} s`;

async function pvLoad() {
  if (PV.loading) return;
  PV.loading = true;
  try {
    PV.view = await api("/api/product");
    PV.err = null;
    for (const j of PV.view.jobs || []) PV.jobs[j.slug] = j;
  } catch (err) { PV.err = err.message; PV.view = PV.view || { presets: {}, kits: [], jobs: [] }; }
  PV.loading = false;
  const kits = PV.view.kits || [];
  const want = PV.kitName && kits.some((k) => k.name === PV.kitName) ? PV.kitName : kits[0]?.name || null;
  if (want && want !== PV.kit?.name) await pvOpen(want, false);
  if (page === "product") renderHome(true);
}
async function pvOpen(name, draw = true) {
  if (PV.kit && PV.kit.name !== name) await stKeep();  // scenes typed in the app that is left
  PV.kitName = name; PV.kitBusy = true;
  if (draw && page === "product") renderHome(true);
  try {
    const kit = await api(`/api/product/kit?name=${encodeURIComponent(name)}`);
    if (PV.kitName !== name) return;  // another app was picked meanwhile
    if (PV.kit?.name !== kit.name) { PV.story = PV.wantStory || ""; PV.wantStory = ""; PV.st = null; }
    PV.kit = kit;
    if (PV.story && !(kit.stories || []).some((s) => s.id === PV.story)) PV.story = "";
    for (const j of Object.values(PV.kit.jobs || {})) PV.jobs[j.slug] = j;
    const fits = PV.kit.fits || {};
    if (!PV.preset || !fits[PV.preset]?.ok) PV.preset = (fits["social-9x16"]?.ok ? "social-9x16" : Object.keys(fits).find((p) => fits[p].ok)) || PV.preset || Object.keys(PV.view?.presets || {})[0] || null;
    PV.plan = null; PV.planOf = ""; PV.err = null;
  } catch (err) { if (PV.kitName !== name) return; PV.kit = null; PV.err = err.message; }
  PV.kitBusy = false;
  if (draw && page === "product") renderHome(true);
  vcPicked();
  pvPlan();
}
async function pvPlan() {
  if (!PV.kit || !PV.preset || !PV.kit.fits?.[pvKey()]?.ok) { PV.plan = null; pvAnimStop(); if (page === "product") pvPaintPreview(); return; }
  const film = pfHas() && PV.filmOf === PV.kit.name && PV.film.length ? { length: PV.film.length } : null;
  const key = `${PV.kit.name}|${pvKey()}|${film?.length || ""}`;
  if (PV.planOf === key && PV.plan) return;
  PV.planOf = key; PV.planErr = null; PV.plan = null;
  if (page === "product") pvPaintPreview();
  try {
    const pl = await api(`/api/product/plan?name=${encodeURIComponent(PV.kit.name)}&preset=${encodeURIComponent(pvKey())}${film ? `&film=${encodeURIComponent(JSON.stringify(film))}` : ""}`);
    if (PV.planOf === key) { PV.plan = pl; PV.at = 0; PV.playing = !moCalm(); PV.t0 = performance.now(); }
  } catch (err) { if (PV.planOf === key) PV.planErr = err.message; }
  if (page === "product") { pvPaintPreview(); pfPaint(); }
}
/* A product render's live updates (the job stream, 00-core.js): the progress panel only; a finished one reloads the kit. */
function pvJob(j) {
  const was = PV.jobs[j.slug];
  PV.jobs[j.slug] = j;
  if (page !== "product") return;
  if (pvActive(j)) return pvPaintAct();
  if (was && pvActive(was) && j.status === "done") {
    toast(`${ico("check", "sm")} ${esc(tr("pv.job.done"))}`, 6000);
    if (PV.kit) pvOpen(PV.kit.name);
  } else pvPaintAct();
}

/* The page (22 Dec 2026): a store link or dropped files are enough. It asked for a "manifest.json", which nobody has. */
Object.assign(I18N.en, {
  "vx.one.app": "App video", "vx.new.app": "From your app's store link.", "pv_a.have": "Have an app? Make its intro video from its store link", "pv_a.t": "Make a video of your app",
  "pv_a.ph": "https://apps.apple.com/… or https://play.google.com/…", "pv_a.link": "Your app's link", "pv_a.go": "Use this app", "pv_a.busy": "Reading…",
  "pv_a.drop": "or drop screenshots and recordings here", "pv_a.pick": "Choose files", "pv_a.kit": "A release kit's link or folder works here too.",
  "pv_a.name": "What is the app called?", "pv_a.files": "{n} files ready", "pv_a.usefiles": "Use these", "pv_a.adding": "Adding {i} of {n}…", "pv_a.other": "Add app",
  "pv_a.where": "Format", "pv_a.asc": "For App Store previews, add a screen recording or plain screenshots: Apple allows only the app itself.",
  "pv_a.addrec": "Add recordings", "pv_a.make": "Make the video", "pv_a.again": "Make it again", "pv_a.music": "Music", "pv_a.nomusic": "No music",
  "pv_a.line": "What this shows",
  "pv_a.appname": "App name", "pv_a.tagline": "Line under the name", "pv_a.cta": "Button", "pv_a.save": "Save", "pv_a.clears": "The videos made so far show the old words, so they move to Earlier videos when you save.", "pv_a.saved": "Saved.", "pv_a.drop1": "Leave this one out",
  "pv_a.tab.video": "Video", "pv_a.tab.words": "Words", "pv_a.tab.file": "File", "pv_a.addpic": "Add pictures", "pv_a.time": "About {n} seconds of video. Nothing is posted.", "pv_a.exq": "Explain the app step by step with these pictures.", "pv_a.exgo": "Explainer", "pv_a.exline": "Say what *happens here*", "pv_a.backkit": "Back to your videos",
  "pv_a.p.play-promo": "Wide", "pv_a.p.social-9x16": "Tall", "pv_a.p.social-1x1": "Square",
  "pv_a.from": "From {f}. Press the button to read it.", "pv_a.bad": "{f}: {e}" });
Object.assign(I18N.ja, {
  "vx.one.app": "アプリ動画", "vx.new.app": "アプリのストアのリンクから。", "pv_a.have": "アプリをお持ちですか？ストアのリンクから紹介動画を作れます", "pv_a.t": "アプリの動画を作る",
  "pv_a.ph": "https://apps.apple.com/… または https://play.google.com/…", "pv_a.link": "アプリのリンク", "pv_a.go": "このアプリで作る", "pv_a.busy": "読み込み中…",
  "pv_a.drop": "または、スクリーンショットや画面収録をここにドラッグ", "pv_a.pick": "ファイルを選ぶ", "pv_a.kit": "リリースキットのリンクやフォルダも使えます。",
  "pv_a.name": "アプリの名前は？", "pv_a.files": "{n}件のファイル", "pv_a.usefiles": "これを使う", "pv_a.adding": "追加中（{i}/{n}）…", "pv_a.other": "アプリを追加",
  "pv_a.where": "サイズ", "pv_a.asc": "App Storeのプレビュー用には、画面収録か加工していないスクリーンショットを追加してください。Appleが認めるのはアプリの画面だけです。",
  "pv_a.addrec": "画面収録を追加", "pv_a.make": "動画を作る", "pv_a.again": "もう一度作る", "pv_a.music": "音楽", "pv_a.nomusic": "音楽なし",
  "pv_a.line": "この画面の説明",
  "pv_a.appname": "アプリの名前", "pv_a.tagline": "名前の下の一行", "pv_a.cta": "ボタン", "pv_a.save": "保存", "pv_a.clears": "これまでの動画は前の言葉のままなので、保存すると「前に作った動画」に移ります。", "pv_a.saved": "保存しました。", "pv_a.drop1": "これは使わない",
  "pv_a.tab.video": "動画", "pv_a.tab.words": "言葉", "pv_a.tab.file": "ファイル", "pv_a.addpic": "画像を追加", "pv_a.time": "約{n}秒の動画です。投稿はしません。", "pv_a.exq": "この画像で、使い方を順番に説明する動画を作ります。", "pv_a.exgo": "解説動画", "pv_a.exline": "ここで*できること*", "pv_a.backkit": "作った動画に戻る",
  "pv_a.p.play-promo": "横長", "pv_a.p.social-9x16": "縦長", "pv_a.p.social-1x1": "正方形",
  "pv_a.from": "{f}のリンクです。ボタンを押すと読み込みます。", "pv_a.bad": "{f}：{e}" });
const PV_ACCEPT = "image/png,image/jpeg,image/webp,video/mp4,video/quicktime,video/webm,.mov,.m4v";
function renderProduct() {
  const head = `<div class="pagehead">${crumbs([tr("nav.product")])}</div>`;
  // #/product/<name> opens that app; pressing an app puts its name there, so a reload and the back button keep it.
  const named = /^#\/product\/([a-z0-9-]{1,40})(?:\?|$)/.exec(location.hash)?.[1];
  if (!PV.view) { PV.kitName = named || PV.kitName; $("#home").innerHTML = head + loadingHtml(tr("nav.product")); pvLoad(); return; }
  const kits = PV.view.kits || [];
  // A link handed over by another tool (#/product?link=…) only fills the box: the person presses the button.
  const q = new URLSearchParams(location.hash.split("?")[1] || ""), handed = q.get("link") || q.get("kit") || "";
  if (named && named !== PV.kitName && (PV.view?.kits || []).some((k) => k.name === named)) setTimeout(() => pvOpen(named));
  if (handed && handed !== PV.handed) { PV.handed = handed; PV.src = handed.slice(0, 4000); PV.more = true; PV.wantPreset = q.get("preset") || null; }
  const adding = !kits.length || PV.more || PV.adding;
  $("#home").innerHTML = `${head}<div class="pv">
    ${PV.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(PV.err)} <button type="button" class="chip" data-pvretry="1">${ico("refresh", "sm")}${esc(tr("pv.retry"))}</button></p>` : ""}
    ${WM.appDone && !WM.appDone.copied ? wmAppHtml(null) : ""}
    ${adding ? pvAddHtml() : ""}
    ${kits.length && !adding ? `<div class="ve">${pvKitsHtml(kits)}${pvKitHtml()}</div>` : ""}
    <input type="file" id="pvFiles" accept="${PV_ACCEPT}" multiple hidden></div>`;
  pvPaintPreview();
  pfPaint();
  pvPaintAct();
}

function pvAddHtml() {
  const files = PV.files || [], busy = PV.adding, from = PV.handed && PV.src === PV.handed ? tr("pv_a.from", { f: PV.src.replace(/^https:\/\//, "").split("/")[0] }) : "";
  return stageHtml({ say: tr("pv_a.t"), cls: "form", more: `<section class="pv-start panel" data-pvdrop="1">${jnSteps([["link", "jn_v.a1"], ["type", "jn_v.a2"], ["check", "jn_v.3"]])}
    <form class="pv-add" data-pvadd="1" novalidate><label class="pv-src"><span class="sr">${esc(tr("pv_a.link"))}</span>
      <input name="src" type="text" inputmode="url" autocomplete="off" spellcheck="false" value="${esc(PV.src || "")}" placeholder="${esc(tr("pv_a.ph"))}" ${busy ? "disabled" : ""}></label>
      <button class="primary big" type="submit" ${busy ? "disabled" : ""} data-kind="make">${esc(tr(busy ? "pv_a.busy" : "pv_a.go"))}</button></form>
    ${(PV.view?.kits || []).length && !busy ? `<p><button type="button" class="linkbtn" data-pvless="1">‹ ${esc(tr("pv_a.backkit"))}</button></p>` : ""}
    ${from ? `<p class="meta">${esc(from)}</p>` : ""}
    ${files.length ? `<form class="pv-own" data-pvown="1" novalidate><b>${ico("film", "sm")} ${esc(tr("pv_a.files", { n: files.length }))}</b>
        <label><span>${esc(tr("pv_a.name"))}</span><input name="app" type="text" maxlength="60" autocomplete="off" value="${esc(PV.appName || "")}" ${busy ? "disabled" : ""}></label>
        <button class="primary" type="submit" ${busy ? "disabled" : ""} data-kind="make">${esc(tr("pv_a.usefiles"))}</button></form>`
      : `<div class="pv-drop"><span>${ico("phone", "sm")} ${esc(tr("pv_a.drop"))}</span><button type="button" data-pvpick="1" data-kind="bring" ${busy ? "disabled" : ""}>${ico("plus", "sm")}${esc(tr("pv_a.pick"))}</button></div>`}
    <p class="meta pv-addstate" role="status" aria-live="polite">${busy ? `<span class="w9bar sm run"><i></i></span> ${esc(PV.addSay || tr("pv_a.busy"))}` : ""}</p>
    ${PV.addErr ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(PV.addErr)}</p>` : ""}
    <p class="meta">${esc(tr("pv_a.kit"))} <a href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/product-kit.md" target="_blank" rel="noopener">${esc(tr("pv.howkit"))}</a></p></section>` });
}
/** Every app, one under the other: they are all in view, and the open one is marked. */
function pvKitsHtml(kits) {
  return `<nav class="ve-apps" aria-label="${esc(tr("pv.kits"))}"><div class="ve-list">${kits.map((k) => `<button type="button" class="ve-app" data-pvkit="${esc(k.name)}" title="${esc(k.app)}" ${k.name === PV.kitName ? 'aria-current="true"' : ""}>
    ${k.logo || k.thumb ? `<img src="${pvFile(k.name, k.logo || k.thumb)}" alt="" loading="lazy">` : `<span class="ve-ph">${ico("phone", "sm")}</span>`}<b>${esc(k.app)}${kits.some((x) => x !== k && x.app === k.app) ? `<small>${esc(k.tagline || k.name)}</small>` : ""}</b><b class="ctn${ctFilms(k) ? "" : " none"}" title="${esc(ctOne("ct.n.app", ctFilms(k)))}">${ctFilms(k)}</b></button>`).join("")}</div>
    <button type="button" class="ve-add" data-pvmore="1" data-kind="bring">${ico("plus", "sm")}${esc(tr("pv_a.other"))}</button>${mcButton(kits)}</nav>`;
}
function pvKitHtml() {
  const k = PV.kit;
  if (!k) return PV.kitBusy ? `<div class="skel pv-skel ve-mid" role="status" aria-label="${esc(tr("pv.loading"))}"></div>` : "";
  const all = [...(k.screens || []), ...(k.recordings || [])], bare = all.some((x) => !x.art && !x.caption) && !(k.changelog || []).length;
  const shots = (k.screens || []).map((s) => pvShotHtml(k, s)).join("") + (k.recordings || []).map((r) => pvRecHtml(k, r)).join("");
  const lines = (k.changelog || []).map((l) => `<li>${l.surface ? `<b>${esc(l.surface)}</b> ` : ""}${esc(l.text)}</li>`).join("");
  const asc = Object.entries(PV.view?.presets || {}).some(([id, p]) => p.store === "app-store" && k.fits?.[id]?.ok);
  const field = (n, key, v, max, ph = "") => `<label><span>${esc(tr(key))}</span><input name="${n}" type="text" maxlength="${max}" autocomplete="off" value="${esc(v || "")}" placeholder="${esc(ph)}"></label>`;
  const tab = PV.tab || (bare ? "words" : "video"), tabs = [["video", "clapper"], ["words", "type"], ["file", "gear"]];
  const pane = (id, inner) => `<div class="ve-pane" id="ve-${id}" role="tabpanel" aria-labelledby="vet-${id}" ${tab === id ? "" : "hidden"}>${inner}</div>`;
  return `<section class="ve-mid" aria-labelledby="pvKitTitle">
      <div class="ve-head">${k.brand?.logo ? `<img src="${pvFile(k.name, "logo.png")}" alt="" width="40" height="40">` : ""}
        <h2 id="pvKitTitle">${esc(k.app?.name)}${k.release?.version ? ` <span class="chip">v${esc(k.release.version)}</span>` : ""}</h2>${pvPresetsHtml(k)}</div>
      ${(k.stories || []).length || !(k.screens || []).every((s) => s.art) ? stFilmsHtml(k) : ""}
      ${WM.appDone && !WM.appDone.copied ? "" : wmAppHtml(k)}
      ${(k.warnings || []).length ? `<p class="warnline">${ico("alert", "sm")} ${esc(k.warnings.join(" "))}</p>` : ""}
      <section class="pv-prev" id="pvPreview" aria-label="${esc(tr("pv.prev.h"))}"></section></section>
    <aside class="ve-side"><div class="ve-tabs" role="tablist">${tabs.map(([id, i]) => `<button type="button" role="tab" id="vet-${id}" aria-controls="ve-${id}" aria-selected="${tab === id}" tabindex="${tab === id ? 0 : -1}" data-vetab="${id}">${ico(id === "words" && PV.story ? "clapper" : i, "sm")}${esc(tr(id === "words" && PV.story ? "st.tab" : `pv_a.tab.${id}`))}</button>`).join("")}</div>
      <div class="ve-panes">
      ${pane("video", `<section class="pf" id="pvFilm"></section>
        <div class="pv-more"><button type="button" data-pvpick="1" data-kind="bring" title="${esc(asc ? "" : tr("pv_a.asc"))}">${ico("phone", "sm")}${esc(tr("pv_a.addrec"))}</button>
          ${(k.screens || []).some((s) => s.after) ? `<button type="button" data-pvexplain="1" data-kind="open" title="${esc(tr("pv_a.exq"))}">${ico("list", "sm")}${esc(tr("pv_a.exgo"))}</button>` : ""}
          <button type="button" data-wmapp="ask" data-kind="open">${ico("folder", "sm")}${esc(tr("wm.move"))}</button></div>`)}
      ${pane("words", PV.story ? stHtml() : `<form data-pvwords="1" class="pv-words"><div class="pv-names">${field("app", "pv_a.appname", k.app?.name, 60)}${field("tagline", "pv_a.tagline", k.app?.tagline, 90)}${field("cta", "pv_a.cta", k.brand?.cta, 40, `Get ${k.app?.name || ""}`)}</div>
        <div class="pv-grid">${shots}</div><div class="ve-save"><button type="submit" class="primary" data-kind="do">${ico("check", "sm")}${esc(tr("pv_a.save"))}</button>${Object.keys(k.renders || {}).length ? why("pv_a.clears") : ""}<button type="button" data-pvpick="1" data-kind="bring">${ico("plus", "sm")}${esc(tr("pv_a.addpic"))}</button></div></form>
        ${lines ? `<p><b>${esc(tr("pv.changelog", { n: k.changelog.length }))}</b></p><ul>${lines}</ul>` : ""}`)}
      ${pane("file", `<div id="pvChecks"></div><section class="pv-enc" id="pvEnc" aria-labelledby="pvEncH"></section><div id="pvMeasured"></div>`)}</div>
      <section class="pv-act" id="pvAct" aria-live="polite"></section></aside>`;
}
const pvRatio = (vp, fallback) => (vp?.width && vp?.height ? `${vp.width} / ${vp.height}` : fallback);
function pvShotHtml(k, s) {
  const name = s.surface || s.id, ratio = pvRatio(s.viewport, "9 / 19.5");
  const pic = s.before && s.after
    ? `<div class="pv-cmp" style="--cut:50%;aspect-ratio:${ratio}">
        <img src="${pvFile(k.name, s.before.thumb)}" alt="${esc(tr("pv.shot.before", { s: name }))}" loading="lazy">
        <img class="after" src="${pvFile(k.name, s.after.thumb)}" alt="${esc(tr("pv.shot.after", { s: name }))}" loading="lazy">
        <i class="pv-cut" aria-hidden="true"></i>
        <span class="pv-tag b" aria-hidden="true">${esc(k.labels?.before || "Before")}</span><span class="pv-tag a" aria-hidden="true">${esc(k.labels?.after || "Now")}</span>
        <input type="range" min="0" max="100" value="50" step="1" data-pvcmp="1" aria-label="${esc(tr("pv.shot.cmp", { s: name }))}"></div>`
    : `<div class="pv-pic" style="aspect-ratio:${ratio}"><img src="${pvFile(k.name, s.after.thumb)}" alt="${esc(name)}" loading="lazy"></div>`;
  return `<figure class="pv-shot" data-device="${esc(s.viewport?.device || "phone")}">${pic}
    <figcaption>${s.surface ? `<b>${esc(name)}</b>` : ""}${s.before ? `<span class="meta">${esc(tr("pv.shot.pair"))}</span>` : ""}${pvLineHtml(s, name)}</figcaption></figure>`;
}
function pvLineHtml(x, name) {
  return `<input type="text" name="c:${esc(x.id)}" maxlength="120" value="${esc(x.caption || "")}" placeholder="${esc(PV.kit?.reads?.[x.id] || tr("pv_a.line"))}" aria-label="${esc(`${tr("pv_a.line")}: ${name}`)}">
    <label class="pv-out"><input type="checkbox" name="x:${esc(x.id)}">${esc(tr("pv_a.drop1"))}</label>`;
}
function pvRecHtml(k, r) {
  const name = r.surface || r.id;
  return `<figure class="pv-shot rec" data-device="${esc(r.viewport?.device || "phone")}">
    <div class="pv-pic" style="aspect-ratio:${r.file?.width || 9} / ${r.file?.height || 16}" data-pvclip="${esc(r.file?.file || "")}">
      <img src="${pvFile(k.name, r.file?.thumb || "")}" alt="" loading="lazy">
      <button type="button" class="pv-playrec" data-pvrec="${esc(r.file?.file || "")}" aria-label="${esc(tr("pv.rec.play", { s: name }))}">${ico("play")}</button></div>
    <figcaption><span class="meta">${esc(tr("pv.rec"))} · ${pvSec(r.file?.seconds || 0)}</span>${pvLineHtml(r, name)}</figcaption></figure>`;
}
/** Where each format is watched, shown as the networks' own marks. */
const PV_NETS = { "play-promo": ["youtube"], "social-9x16": ["instagram", "youtube", "tiktok"], "social-1x1": ["facebook", "linkedin"] };
/** A format in plain words, in the page's language; the App Store sizes keep their store names. */
const pvPreName = (id, p) => (I18N.en[`pv_a.p.${id}`] ? tr(`pv_a.p.${id}`) : p.label);
function pvPresetsHtml(k) {
  const fits = Object.entries(PV.view?.presets || {}).filter(([id, p]) => (PV.story ? p.frame !== "none" : k.fits?.[id]?.ok))
    .filter(([, p]) => !(p.store === "app-store" && k.app?.host && !(k.app.stores || []).length));  // read from a website: there is no store page to put it on
  return `<fieldset class="ve-fits"><legend class="sr">${esc(tr("pv_a.where"))}</legend>${fits.map(([id, p]) => `<label title="${esc(p.label)}">
      <input type="radio" name="pvpreset" value="${esc(id)}" ${PV.preset === id ? "checked" : ""}><span><i style="aspect-ratio:${p.width} / ${p.height};${p.height >= p.width ? "height:22px" : "width:26px"}" class="${k.renders?.[PV.story ? `${id}--${PV.story}` : id] ? "made" : ""}"></i>${esc(I18N.en[`pv_a.p.${id}`] ? pvPreName(id, p) : p.label.split(" · ").pop())}
      <b class="pv-nets">${(PV_NETS[id] || []).map((n) => netLogo(n, "sm")).join("")}</b></span></label>`).join("")}</fieldset>`;
}

/* ---------- the moving storyboard: the render's own timeline, drawn with the kit's pictures (an approximation) ---------- */
function pvStageHtml(pl) {
  const W = pl.preset.width, H = pl.preset.height, fr = PV.kit.name, b = pl.brand || {};
  const pic = (src) => { const f = String(src || "").split("/").pop() || ""; return `<div class="pv-scr full"><img src="${pvFile(fr, f.replace(/\.(png|mp4)$/, ".thumb.jpg"))}" alt=""></div>`; };
  const layer = (from, dur, inner, cls = "") => `<div class="pv-sc${cls}" data-from="${from}" data-dur="${dur}">${inner}</div>`;
  return `<div class="pv-stage full ${esc(pl.preset.orientation)}" style="aspect-ratio:${W} / ${H};--ar:${(W / H).toFixed(4)};--pv-bg:${pvHex(b.background)};--pv-ink:${pvHex(b.text)};--pv-acc:${pvHex(b.accent)};--pv-pri:${pvHex(b.primary)};--pv-on:${pvHex(b.onAccent)}">
    ${pl.scenes.map((sc) => layer(sc.from, sc.dur, `${pic(sc.src)}${sc.caption || sc.surface ? `<div class="pv-cap">${sc.surface ? `<small>${esc(sc.surface)}</small>` : ""}${sc.caption ? `<b>${esc(sc.caption)}</b>` : ""}</div>` : ""}`)).join("")}
    ${layer(pl.end.from, pl.end.dur, `${pic(pl.scenes[pl.scenes.length - 1]?.src)}<i class="pv-fade" aria-hidden="true"></i><b>${esc(pl.app.name)}</b>${pl.app.cta ? `<span class="pv-cta">${esc(pl.app.cta)}</span>` : ""}`, " end")}
  </div>`;
}
function pvPaintPreview() {
  const box = document.getElementById("pvPreview");
  if (!box) return;
  const p = PV.view?.presets?.[PV.preset];
  if (!PV.kit || !p) { box.innerHTML = ""; return; }
  const row = document.querySelector(".ve-films"), on = row?.querySelector('[aria-checked="true"]');
  if (on) row.scrollLeft = on.offsetLeft - row.offsetLeft - 8;  // on a small screen the open film may be further along
  if (!PV.kit.fits?.[pvKey()]?.ok) { box.innerHTML = `<p class="meta">${esc(tr("pv.prev.nofit"))}</p>`; return; }
  const made = PV.kit.renders?.[pvKey()];
  if (pfHas() && pfOldShow(box, p)) { pvAnimStop(); return; }
  if (made && !pvActive(PV.jobs[pvId()])) {
    pvAnimStop();
    const src = pvVideo(PV.kit.name, pvKey(), made.made);
    if (box.querySelector("video.pv-vid")?.getAttribute("src") !== src) box.innerHTML = `<video class="pv-vid" controls preload="metadata" playsinline style="aspect-ratio:${p.width} / ${p.height};--ar:${(p.width / p.height).toFixed(4)}" src="${src}"></video><div id="pvUnder"></div>`;
    document.getElementById("pvUnder").innerHTML = `${pfStripHtml(made)}${pfOldHtml()}`;  // the player itself stays: it may be playing
    return;
  }
  if (PV.planErr) { box.innerHTML = `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(PV.planErr)}</p>`; return; }
  if (!PV.plan) { box.innerHTML = `<div class="skel pv-skel" role="status" aria-label="${esc(tr("pv.loading"))}" style="aspect-ratio:${p.width} / ${p.height}"></div>`; return; }
  if (PV.plan.film) { pvAnimStop(); box.innerHTML = `${pfBoardHtml(PV.plan)}${pfOldHtml()}`; return; }
  const pl = PV.plan, fps = pl.preset.fps, total = pl.durationInFrames;
  const segs = [...pl.scenes.map((x) => ({ from: x.from, dur: x.dur, name: x.surface || x.id })), { from: pl.end.from, dur: pl.end.dur, name: tr("pv.prev.end") }];
  box.innerHTML = `<div class="pv-prevhead"><b>${esc(tr("pv.prev.h"))}</b><span class="meta">${esc(tr("pv.prev.note"))}</span></div>
    ${pvStageHtml(pl)}
    <div class="pv-ctrl">
      <button type="button" class="icon" data-pvplay="1" aria-pressed="${PV.playing}" aria-label="${esc(tr(PV.playing ? "pv.prev.pause" : "pv.prev.play"))}" title="${esc(tr(PV.playing ? "pv.prev.pause" : "pv.prev.play"))}">${ico(PV.playing ? "pause" : "play")}</button>
      <span class="tc mono" id="pvTc">0:00 / ${mmss(total / fps)}</span>
      <div class="pv-tl" role="group" aria-label="${esc(tr("pv.prev.scenes"))}">${segs.map((s, i) => `<button type="button" class="pv-seg" style="flex:${s.dur}" data-pvseek="${s.from}" aria-label="${esc(tr("pv.prev.seek", { n: i + 1, s: s.name, t: pvSec(s.dur / fps) }))}" title="${esc(s.name)}"></button>`).join("")}<i class="pv-head" id="pvHead"></i></div>
    </div>
    ${(pl.warnings || []).some((w) => !/^Left out/.test(w)) ? `<p class="meta">${ico("info", "sm")} ${esc(pl.warnings.filter((w) => !/^Left out/.test(w)).join(" "))}</p>` : ""}`;
  pvAnimStart();
  pvDraw();
}
function pvAnimStop() { if (PV.anim) cancelAnimationFrame(PV.anim); PV.anim = null; }
function pvAnimStart() {
  pvAnimStop();
  const step = () => {
    if (page !== "product" || !document.getElementById("pvPreview")?.querySelector(".pv-stage")) { PV.anim = null; return; }
    if (PV.playing && PV.plan) {
      const fps = PV.plan.preset.fps;
      PV.at = (((performance.now() - PV.t0) / 1000) * fps) % PV.plan.durationInFrames;
      pvDraw();
    }
    PV.anim = requestAnimationFrame(step);
  };
  PV.anim = requestAnimationFrame(step);
}
/* One frame of the storyboard: the scenes on screen now, the caption's arrival, the playhead. */
function pvDraw() {
  const pl = PV.plan, stage = document.querySelector("#pvPreview .pv-stage");
  if (!pl || !stage) return;
  const f = PV.at, ov = pl.overlap || 15, calm = moCalm();
  for (const el of stage.querySelectorAll(".pv-sc")) {
    const from = +el.dataset.from, dur = +el.dataset.dur, local = f - from;
    const on = local >= 0 && local < dur;
    el.classList.toggle("on", on);
    if (!on) continue;
    el.style.opacity = String(Math.min(1, local / ov));
    const t = local / dur;
    el.style.setProperty("--t", calm ? "0" : t.toFixed(3));
    el.style.setProperty("--in", calm ? "1" : Math.min(1, Math.max(0, (local - 6) / 14)).toFixed(3));
  }
  const fps = pl.preset.fps;
  const tc = document.getElementById("pvTc"), head = document.getElementById("pvHead");
  if (tc) tc.textContent = `${mmss(f / fps)} / ${mmss(pl.durationInFrames / fps)}`;
  if (head) head.style.left = `${(100 * f / pl.durationInFrames).toFixed(2)}%`;
}

/* ---------- render, progress, the finished file and its spec, the optional reviewer ---------- */
function pvPaintAct() {
  const box = document.getElementById("pvAct");
  if (!box) return;
  const k = PV.kit, p = PV.view?.presets?.[PV.preset];
  if (!k || !p) { box.innerHTML = ""; return; }
  const id = pvId(), j = PV.jobs[id], fit = k.fits?.[pvKey()], made = k.renders?.[pvKey()];
  const busy = pvActive(j);
  const keep = pvEncFocus();
  if (PV.enc.of !== pvEncKey()) pvEncStart();
  const blocked = (PV.enc.check?.errors || []).length > 0 || Object.keys(PV.enc.local).length > 0;
  const prog = busy ? `<div class="pv-prog"><div class="bar"><i style="width:${j.pct || 0}%"></i></div>
      <span class="meta">${esc(j.status === "queued" ? tr("pv.job.queued", { n: j.position || 1 }) : j.label || tr("pv.job.running"))} · ${j.pct || 0}%${j.eta != null ? ` · ${esc(mins(j.eta))}` : ""}</span>
      <button type="button" data-cancel="${esc(id)}" data-kind="drop">${ico("x", "sm")}${esc(tr("pv.job.stop"))}</button></div>` : "";
  const failed = j && j.status === "error" ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc((j.lines || []).slice(-1)[0] || j.label || tr("pv.job.failed"))}</p>` : "";
  const result = made && !busy ? pvResultHtml(k, pvKey(), made, id) : "";
  const bed = PV.enc.values.audioBed || pvEncSettings().audioBed || { kind: "dither" }, tracks = pvEncInfo().music || [];
  const music = busy || !fit?.ok || !tracks.length || pfHas() ? "" : `<label class="pv-music"><span>${esc(tr("pv_a.music"))}</span><select id="pve-audioBed" data-pvenc="audioBed">${[["dither", tr("pv_a.nomusic")], ...tracks.map((m) => [`music:${m.id}`, m.title])].map(([v, t]) => `<option value="${esc(v)}" ${v === (bed.kind === "music" ? `music:${bed.id}` : "dither") ? "selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const redo = made && !busy && pfHas() && pfChanged();  // new settings: the page's one main button makes it again
  box.innerHTML = `${redo ? `<p class="meta">${ico("info", "sm")} ${esc(tr("pf_a.changed"))}</p>` : result}${music}
    ${busy || (made && !blocked && !redo) ? "" : `<button type="button" class="primary big" data-pvrender="1" ${fit?.ok && !blocked ? "" : "disabled"} data-kind="make">${ico("clapper", "sm")}${esc(tr(made ? "pv_a.again" : "pv_a.make"))}</button>
      <span class="meta">${esc(!fit?.ok ? fit?.why || tr("pv.pre.nofit") : blocked ? tr("pv.act.blocked") : tr("pv_a.time", { n: Math.round(fit.seconds) }))}</span>`}
    ${prog}${failed}`;
  const num = document.getElementById("pvMeasured"), checks = document.getElementById("pvChecks");
  document.getElementById("vet-file")?.classList.toggle("bad", blocked);
  if (checks) checks.innerHTML = made && !busy ? pvChecksHtml(p, made) : "";
  if (num) num.innerHTML = made && !busy ? pvMeasuredHtml(p, made) : "";
  pvEncPaint(keep, busy);
  if (made && PV.review[id] === undefined) {
    PV.review[id] = null;
    api(`/api/ai/review?slug=${encodeURIComponent(id)}`).then((r) => { PV.review[id] = r?.review ? r.review : null; if (r?.review) pvPaintAct(); }).catch(() => {});
  }
}
/** What the finished file measures, against its format: in the File tab, for who needs it. */
function pvChecksHtml(p, r) {
  const checks = [[`${r.width}×${r.height}`, r.width === p.width && r.height === p.height], [pvSec(r.seconds), r.seconds >= p.minSec && r.seconds <= p.maxSec],
    [`${String(r.fps || "").replace("/1", "")} fps`, true], [`H.264 ${r.profile || ""} ${r.level ? (r.level / 10).toFixed(1) : ""}`.trim(), true], [`${(r.bytes / 1024 / 1024).toFixed(1)} MB`, true]];
  return `<ul class="pv-checks">${checks.map(([t, ok]) => `<li class="${ok ? "ok" : "bad"}">${ico(ok ? "check" : "x", "sm")}${esc(t)}</li>`).join("")}</ul>
    <div class="pv-acts"><button type="button" data-pvcopy="${esc(r.file || "")}" data-kind="do">${ico("copy", "sm")}${esc(tr("pv.res.copy"))}</button><button type="button" data-pvreview="${esc(pvId())}" ${PV.review[pvId()]?.busy ? "disabled" : ""} data-kind="make" title="${esc(tr("pv.ai.tip"))}">${ico("eye", "sm")}${esc(tr("pv.ai.go"))}</button></div>`;
}
/** What the AI review asks to change: words over the wrong picture, then its fixes, in one list (BL-076). */
const pvAdvice = (rv) => [...(rv.mismatches || []).map((m) => tr("c_is.aimm", { l: String(m.line || "").replace(/\n/g, " "), s: m.shows || "" }).replace(/^[^:：]*[:：]\s*/, "")), ...aiFixes(rv)];
function pvResultHtml(k, preset, r, id) {
  const p = PV.view.presets[preset.split("--")[0]];
  const rv = PV.review[id];
  const review = rv?.busy ? `<p class="meta" role="status">${ico("hourglass", "sm")} ${esc(tr("pv.ai.busy"))}</p>`
    : rv?.error ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(rv.error)}</p>`
    : rv?.hook ? `<div class="pv-review"><b>${esc(tr("pv.ai.scores", { h: rv.hook?.score ?? "?", l: rv.look?.score ?? "?" }))}</b>${rv.summary ? `<p>${esc(rv.summary)}</p>` : ""}
        ${pvAdvice(rv).length ? `<ul>${pvAdvice(rv).map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>` : "";
  return `<div class="pv-result"><div class="pv-rmeta">
      ${r.ok ? "" : `<p class="warnline">${ico("alert", "sm")} ${esc((r.problems || []).join(" "))}</p>`}
      ${(r.warnings || []).some((w) => !/^Left out/.test(w)) ? `<ul class="pv-elist" aria-label="${esc(tr("pv.res.warns"))}">${r.warnings.filter((w) => !/^Left out/.test(w)).map(pvNote).join("")}</ul>` : ""}
      <div class="pv-acts"><a class="btn primary big" href="${pvVideo(k.name, preset, r.made, true)}" download data-kind="send">${ico("download", "sm")}${esc(tr("pv.res.dl"))}</a>${p.store === "google-play" ? why("pv.res.play") : p.store === "app-store" ? why("pv.res.asc") : ""}
        ${pfHas() ? `<button type="button" class="big" data-pfnext="1" data-kind="make" title="${esc(tr("pf_a.nexttip"))}">${ico("sparkle", "sm")}${esc(tr("pf_a.next"))}</button>` : `<button type="button" data-pvrender="1" data-kind="make" ${k.fits?.[preset]?.ok ? "" : "disabled"}>${ico("refresh", "sm")}${esc(tr("pv_a.again"))}</button>`}
        ${pmIcon(k, r)}</div>
      ${r.ok ? pmHtml(k, preset, r) : ""}
      ${review}</div></div>`;
}
async function pvRender(film = {}) {
  if (!PV.kit || !PV.preset) return;
  if (!(await stKeep())) return;  // a story still being edited is kept first
  const values = PV.enc.values, look = { ...(pfHas() ? PV.film : {}), ...film };
  try {
    const r = await post("/api/product/render", { name: PV.kit.name, preset: pvKey(), ...(Object.keys(look).length ? { film: look } : {}), ...(Object.keys(values).length ? { encoding: values } : {}) });
    PV.jobs[r.id] = r.job;
    pfTaken(); pfPaint();
    toast(`${ico("clapper", "sm")} ${esc(tr("pv.job.queuedt", { s: pvSec(r.plan?.seconds || 0) }))}`, 5000);
  } catch (err) {
    if (err.errors) PV.enc.check = { ...(PV.enc.check || {}), errors: err.errors };
    toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000);
  }
  pvPaintAct();
}

/* ---------- the Encoding panel ---------- */
const PVE_MODE = ["minKbps", "maxKbps", "bufsizeKbits", "crf"];  // dropped when the rate control changes (product_encoding.merge)
const PVE_MBPS = new Set(["videoKbps", "minKbps", "maxKbps", "bufsizeKbits"]);  // shown in Mbps / Mbit, sent in kbps / kbit
const pvEncKey = () => (PV.kit && PV.preset ? `${PV.kit.name}|${PV.preset}` : "");
const pvEncInfo = () => PV.view?.encoding || { fields: {}, stores: {}, defaults: {}, music: [], project: {} };
const pvEncSettings = () => PV.enc.check?.settings || pvEncInfo().defaults?.[PV.preset] || {};
const pvMb = (k) => (k == null || k === "" ? "" : String(Math.round(Number(k) / 10) / 100));
function pvEncStart() {
  clearTimeout(PV.enc.timer);
  PV.enc = { of: pvEncKey(), values: {}, check: null, local: {}, busy: false, seq: 0, timer: 0 };
  if (PV.enc.of) pvEncCheck(0);
}
/* The focused field and what is typed in it, so a repaint (a check's answer, a job's progress) never eats a keystroke. */
function pvEncFocus() {
  const el = document.activeElement;
  return el && el.closest?.("#pvEnc") && el.id ? { id: el.id, value: el.value } : null;
}
function pvEncCheck(delay = 350) {
  clearTimeout(PV.enc.timer);
  const key = PV.enc.of;
  PV.enc.timer = setTimeout(async () => {
    const seq = ++PV.enc.seq;
    PV.enc.busy = true; pvEncMsgs();
    try {
      const r = await post("/api/product/encoding/check", { preset: PV.preset, name: PV.kit?.name, ...(Object.keys(PV.enc.values).length ? { encoding: PV.enc.values } : {}) });
      if (seq === PV.enc.seq && key === PV.enc.of) PV.enc.check = r;
    } catch (err) {
      if (seq === PV.enc.seq && key === PV.enc.of) PV.enc.check = { ...(PV.enc.check || {}), errors: err.errors || [{ field: "", text: err.message }], warnings: [] };
    }
    if (seq !== PV.enc.seq || key !== PV.enc.of) return;
    PV.enc.busy = false;
    if (page === "product") pvPaintAct();
  }, delay);
}
const pvEncSrc = (f) => { const s = PV.enc.check?.sources?.[f]; return s ? `<small class="pv-esrc ${esc(s)}">${esc(tr(`pv.enc.src.${s}`))}</small>` : ""; };
function pvEncIssues(f) {
  const c = PV.enc.check || {};
  const local = PV.enc.local[f] ? [`<span class="err">${esc(PV.enc.local[f])}</span>`] : [];
  return local.concat((c.errors || []).filter((e) => e.field === f).map((e) => `<span class="err">${esc(e.text)}</span>`),
    (c.warnings || []).filter((e) => e.field === f).map((e) => `<span class="warn">${esc(e.text)}</span>`)).join("");
}
const pvEncBad = (f) => !!PV.enc.local[f] || (PV.enc.check?.errors || []).some((e) => e.field === f);
function pvEncNum(f, label, { mbps = PVE_MBPS.has(f), step, disabled = false, note = "" } = {}) {
  const spec = pvEncInfo().fields[f] || {}, s = pvEncSettings();
  const raw = PV.enc.values[f] ?? s[f];
  const val = raw == null ? "" : mbps ? pvMb(raw) : String(raw);
  const lo = spec.min != null ? (mbps ? spec.min / 1000 : spec.min) : "", hi = spec.max != null ? (mbps ? spec.max / 1000 : spec.max) : "";
  return `<label class="pv-ef"><span>${esc(label)}</span>
    <input id="pve-${f}" type="number" inputmode="decimal" data-pvenc="${f}" value="${esc(val)}" min="${lo}" max="${hi}" step="${step || (mbps ? 0.1 : spec.type === "integer" ? 1 : 0.05)}"
      ${disabled ? "disabled" : ""} aria-invalid="${pvEncBad(f)}" aria-describedby="pvem-${f}">
    ${disabled && note ? `<small class="pv-esrc">${esc(note)}</small>` : pvEncSrc(f)}<span class="pv-emsg" id="pvem-${f}" aria-live="polite">${pvEncIssues(f)}</span></label>`;
}
function pvEncSel(f, label, opts, cur) {
  return `<label class="pv-ef"><span>${esc(label)}</span>
    <select id="pve-${f}" data-pvenc="${f}" aria-invalid="${pvEncBad(f)}" aria-describedby="pvem-${f}">${opts.map(([v, t]) => `<option value="${esc(String(v))}" ${String(v) === String(cur) ? "selected" : ""}>${esc(t)}</option>`).join("")}</select>
    ${pvEncSrc(f)}<span class="pv-emsg" id="pvem-${f}" aria-live="polite">${pvEncIssues(f)}</span></label>`;
}
function pvEncSummary(s) {
  if (!s.rateControl) return "";
  const rc = s.rateControl === "crf" ? `CRF ${s.crf}${s.maxKbps ? ` ≤ ${pvMb(s.maxKbps)} Mbps` : ""}` : s.rateControl === "cbr" ? `CBR ${pvMb(s.videoKbps)} Mbps` : `VBR ${pvMb(s.videoKbps)} Mbps (≤ ${pvMb(s.maxKbps)})`;
  const bed = s.audioBed?.kind === "music" ? tr("pv.enc.sum.music") : tr("pv.enc.sum.dither");
  return [rc, s.minKbps && s.rateControl !== "cbr" ? `${tr("pv.enc.sum.floor")} ${pvMb(s.minKbps)} Mbps` : "", `${s.fps} fps`, tr("pv.enc.sum.gop", { s: s.keyframeSec }),
    `AAC ${s.audioKbps} kbps ${s.audioRate / 1000} kHz`, bed, `H.264 High ${s.level || ""}`].filter(Boolean).join(" · ");
}
function pvEncHtml(busy) {
  const p = PV.view?.presets?.[PV.preset], info = pvEncInfo();
  const store = info.stores?.[p?.store] || { name: "", rules: [] }, s = pvEncSettings(), c = PV.enc.check || {};
  const head = `<header><b id="pvEncH">${esc(tr("pv.enc.h"))}</b><span class="meta pv-esum">${esc(pvEncSummary(s))}</span>
    <span class="meta">${esc(store.rules?.length ? tr("pv.enc.lead", { s: store.name }) : tr("pv.enc.leadnone"))}${store.source ? ` <a href="${escUrl(store.source)}" target="_blank" rel="noopener">${esc(tr("pv.enc.rules"))}</a>` : ""}</span></header>`;
  if (busy) return head;
  const mode = PV.enc.values.rateControl || s.rateControl || "vbr";
  const bedNow = PV.enc.values.audioBed || s.audioBed || { kind: "dither" };
  const fields = info.fields || {};
  const main = [
    pvEncSel("rateControl", tr("pv.enc.rc"), (fields.rateControl?.enum || ["cbr", "vbr", "crf"]).map((m) => [m, tr(`pv.enc.rc.${m}`)]), mode),
    mode === "crf" ? pvEncNum("crf", tr("pv.enc.crf"), { step: 1 }) : pvEncNum("videoKbps", tr("pv.enc.target")),
    bedNow.kind === "music" ? `<label class="pv-ef"><span>${esc(tr("pv.enc.vol"))}</span><input id="pve-volume" type="range" min="0" max="1" step="0.05" data-pvenc="volume" value="${esc(String(bedNow.volume ?? 0.5))}" aria-describedby="pvem-audioBed"></label>` : "",
  ].join("");
  const cbr = mode === "cbr";
  const adv = [
    pvEncNum("minKbps", tr("pv.enc.min"), { disabled: cbr, note: tr("pv.enc.eqtarget") }),
    pvEncNum("maxKbps", tr("pv.enc.max"), { disabled: cbr, note: tr("pv.enc.eqtarget") }),
    pvEncNum("bufsizeKbits", tr("pv.enc.buf")),
    pvEncSel("fps", tr("pv.enc.fps"), (fields.fps?.enum || [24, 25, 30]).map((f) => [f, `${f} fps`]), PV.enc.values.fps ?? s.fps),
    pvEncNum("keyframeSec", tr("pv.enc.gop"), { step: 0.25 }),
    pvEncNum("audioKbps", tr("pv.enc.akbps"), { step: 32 }),
    pvEncSel("audioRate", tr("pv.enc.arate"), (fields.audioRate?.enum || [44100, 48000]).map((r) => [r, `${r / 1000} kHz`]), PV.enc.values.audioRate ?? s.audioRate),
  ].join("");
  const known = new Set(["rateControl", "videoKbps", "crf", "audioBed", "minKbps", "maxKbps", "bufsizeKbits", "fps", "keyframeSec", "audioKbps", "audioRate"]);
  const loose = [...(c.errors || []).filter((e) => !known.has(e.field)).map((e) => `<li class="err">${esc(e.text)}</li>`),
    ...(c.warnings || []).filter((e) => !known.has(e.field)).map((e) => `<li class="warn">${esc(e.text)}</li>`)].join("");
  const advOpen = PV.enc.advOpen ?? Object.keys(PV.enc.values).some((k) => !["rateControl", "videoKbps", "crf", "audioBed"].includes(k));
  const nErr = (c.errors || []).length + Object.keys(PV.enc.local).length, nWarn = (c.warnings || []).length;
  const state = PV.enc.busy ? tr("pv.enc.checking") : nErr ? tr("pv.enc.errs", { n: nErr }) : nWarn ? tr("pv.enc.warns", { n: nWarn, s: store.name || "" }) : c.settings ? tr("pv.enc.ok", { s: store.name || p?.label || "" }) : "";
  const proj = !!(info.project?.presets?.[PV.preset]);
  return `${head}
    <div class="pv-egrid">${main}</div>
    <details class="pv-adv" data-pvadv="1" ${advOpen ? "open" : ""}><summary>${esc(tr("pv.enc.adv"))}</summary>
      <div class="pv-egrid">${adv}</div>
      <p class="meta">${esc(cbr ? tr("pv.enc.cbr.note") : tr("pv.enc.floor.note"))}</p></details>
    ${loose ? `<ul class="pv-elist">${loose}</ul>` : ""}
    <div class="pv-eact"><span class="meta" role="status" aria-live="polite" id="pvEncState">${esc(state)}</span><span class="grow"></span>
      <button type="button" class="chip" data-pvencreset="1" ${Object.keys(PV.enc.values).length ? "" : "disabled"}>${ico("refresh", "sm")}${esc(tr("pv.enc.reset"))}</button>
      <button type="button" class="chip" data-pvencsave="1" ${Object.keys(PV.enc.values).length && !nErr ? "" : "disabled"}>${ico("check", "sm")}${esc(tr("pv.enc.save"))}</button>
      ${proj ? `<button type="button" class="chip" data-pvencclear="1">${ico("x", "sm")}${esc(tr("pv.enc.clear"))}</button>` : ""}</div>`;
}
function pvEncPaint(keep, busy) {
  const box = document.getElementById("pvEnc");
  if (!box) return;
  box.innerHTML = pvEncHtml(busy);
  if (keep) {
    const el = document.getElementById(keep.id);
    if (el) { if (el.tagName === "INPUT") el.value = keep.value; el.focus({ preventScroll: true }); }
  }
}
/* Only the messages and the state line, while a check is on its way (the fields stay as typed). */
function pvEncMsgs() {
  const st = document.getElementById("pvEncState");
  if (st && PV.enc.busy) st.textContent = tr("pv.enc.checking");
}
/* One field typed or chosen: kept as this render's choice, range-checked now, then checked whole against the store. */
function pvEncInput(el) {
  const f = el.dataset.pvenc, spec = pvEncInfo().fields[f] || {}, v = PV.enc.values;
  delete PV.enc.local[f];
  if (f === "rateControl") {
    v.rateControl = el.value;
    for (const k of PVE_MODE) delete v[k];
    if (el.value !== "crf" && v.videoKbps == null && pvEncSettings().videoKbps == null) v.videoKbps = pvEncInfo().defaults?.[PV.preset]?.videoKbps;
    pvPaintAct();
    document.getElementById("pve-rateControl")?.focus({ preventScroll: true });
    return pvEncCheck(0);
  }
  if (f === "audioBed") {
    const bed = el.value.startsWith("music:") ? { kind: "music", id: el.value.slice(6), volume: (v.audioBed || pvEncSettings().audioBed)?.volume ?? 0.5 } : { kind: "dither" };
    v.audioBed = bed;
    pvPaintAct();
    document.getElementById("pve-audioBed")?.focus({ preventScroll: true });
    return pvEncCheck(0);
  }
  if (f === "volume") {
    v.audioBed = { ...(v.audioBed || pvEncSettings().audioBed), volume: Math.min(1, Math.max(0, Number(el.value) || 0)) };
    return pvEncCheck();
  }
  if (el.tagName === "SELECT") { v[f] = Number(el.value); return pvEncCheck(0); }
  if (el.value === "") { delete v[f]; return pvEncCheck(); }
  const mbps = PVE_MBPS.has(f);
  let n = Number(el.value);
  if (!Number.isFinite(n)) { PV.enc.local[f] = tr("pv.enc.nan"); return pvEncLocal(f); }
  if (mbps) n = Math.round(n * 1000);
  if (spec.type === "integer") n = Math.round(n);
  if ((spec.min != null && n < spec.min) || (spec.max != null && n > spec.max)) {
    PV.enc.local[f] = tr("pv.enc.range", { a: mbps ? spec.min / 1000 : spec.min, b: mbps ? spec.max / 1000 : spec.max });
    delete v[f];
    return pvEncLocal(f);
  }
  v[f] = n;
  pvEncLocal(f);
  pvEncCheck();
}
/* A range error shown at once, beside its field, without a repaint. */
function pvEncLocal(f) {
  const m = document.getElementById(`pvem-${f}`), el = document.getElementById(`pve-${f}`);
  if (m) m.innerHTML = pvEncIssues(f);
  if (el) el.setAttribute("aria-invalid", String(pvEncBad(f)));
  const btn = document.querySelector("[data-pvrender]");
  if (btn && PV.kit?.fits?.[pvKey()]?.ok) btn.disabled = Object.keys(PV.enc.local).length > 0 || (PV.enc.check?.errors || []).length > 0;
}
async function pvEncSave(clear) {
  try {
    const r = await post("/api/product/encoding/defaults", { preset: PV.preset, encoding: clear ? null : PV.enc.values });
    if (PV.view?.encoding) PV.view.encoding.project = r.project;
    toast(`${ico("check", "sm")} ${esc(tr(clear ? "pv.enc.cleared" : "pv.enc.saved", { p: PV.view?.presets?.[PV.preset]?.label || PV.preset }))}`, 5000);
    PV.enc.values = {}; PV.enc.local = {};
    pvEncCheck(0);
  } catch (err) {
    if (err.errors) PV.enc.check = { ...(PV.enc.check || {}), errors: err.errors };
    toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000);
    pvPaintAct();
  }
}
/* What ffprobe measured in the finished file, each value against the store's rule (a 0.31.0 result has none of it). */
function pvMeasuredHtml(p, r) {
  const m = r.measured;
  if (!m) return "";
  const rules = pvEncInfo().stores?.[p.store]?.rules || [];
  const judge = (f, v) => {
    if (v == null) return "";
    let out = "";
    for (const ru of rules) {
      if (ru.field !== f) continue;
      const w = ru.when || {};
      if ((w.fpsMax && m.fps > w.fpsMax) || (w.fpsMin && m.fps < w.fpsMin)) continue;
      const tol = ru.fileTolerance ?? (f.endsWith("Kbps") ? 0.95 : 1);
      const bad = ru.oneOf ? !ru.oneOf.includes(v) : (ru.min != null && v < ru.min * tol) || (ru.max != null && v > ru.max / tol);
      if (bad) { out = ru.level === "error" ? "bad" : out || "warn"; }
    }
    return out;
  };
  const e = r.encoding || {};
  const rows = [
    [tr("pv.res.m.video"), m.videoKbps != null ? `${pvMb(m.videoKbps)} Mbps${e.rateControl ? ` (${e.rateControl.toUpperCase()}${e.videoKbps ? ` ${pvMb(e.videoKbps)}` : e.crf != null ? ` ${e.crf}` : ""})` : ""}` : "?", judge("videoKbps", m.videoKbps)],
    [tr("pv.res.m.audio"), m.audioKbps != null ? `${Math.round(m.audioKbps)} kbps ${m.audioCodec || ""} · ${m.audioRate ? m.audioRate / 1000 : "?"} kHz · ${m.channels || "?"} ch` : "?", judge("audioKbps", m.audioKbps) || judge("audioRate", m.audioRate)],
    [tr("pv.res.m.picture"), `${m.width}×${m.height} · ${m.fps} fps · ${m.profile || ""} ${m.level || ""} · ${m.pixFmt || ""}`, judge("fps", m.fps)],
    [tr("pv.res.m.file"), `${m.seconds} s · ${m.mb} MB`, ""],
  ];
  return `<details class="pv-adv" open><summary>${esc(tr("pv.res.measured"))}</summary><dl class="pv-measured">${rows.map(([k, v, cls]) => `<dt>${esc(k)}</dt><dd class="${cls}">${esc(v)}</dd>`).join("")}</dl></details>`;
}
async function pvReview(id) {
  try {
    const e = await post("/api/ai/estimate", { slug: id, tools: ["review"] });
    if (!e.fits) { toast(`${ico("alert", "sm")} ${esc(e.refusal || e.summary)}`, 9000); return; }
    if (!(await askYes(tr("pv.ai.ask", { usd: Number(e.total || 0).toFixed(3) })))) return;
    PV.review[id] = { busy: true }; pvPaintAct();
    PV.review[id] = await post("/api/ai/review", { slug: id });
  } catch (err) { PV.review[id] = { error: err.message }; }
  pvPaintAct();
}
async function pvAdd(form) {
  const src = String(form.elements.src.value || "").trim();
  PV.src = src;
  if (!src) { PV.addErr = tr("pv.add.need"); renderHome(true); return; }
  // People paste "apps.apple.com/…" as often as the whole address.
  const link = /^[a-z0-9-]+(\.[a-z0-9-]+)+(\/|$)/i.test(src) ? `https://${src}` : src;
  const payload = /^(https:\/\/|file:)/i.test(link) ? { kitUrl: link } : /^https?:/i.test(link) ? null : { kitPath: link };
  if (!payload) { PV.addErr = tr("pv.add.https"); renderHome(true); return; }
  PV.adding = true; PV.addErr = null; PV.addSay = ""; renderHome(true);
  try { pvAdded(await post("/api/product/kits", payload)); return; }
  catch (err) { PV.addErr = err.message; }
  PV.adding = false; renderHome(true);
}
async function pvAdded(kit) {
  PV.wantStory = PV.kit?.name === kit.name ? PV.story : "";  // a picture added for a story: that story stays open
  Object.assign(PV, { kit: null, kitName: kit.name, plan: null, planOf: "", preset: PV.wantPreset || null, wantPreset: null, adding: false, more: false, src: "", files: null, addErr: null, board: false, fold: null });
  if (location.hash.includes("?")) window.history.replaceState(null, "", "#/product");
  await pvLoad();
}
/* Dropped or chosen files: into the open kit, or, for a new app, once it has a name. */
async function pvSendFiles(files, { name = "", app = "" }) {
  PV.adding = !name; PV.addErr = null;
  let kit = null;
  for (const [i, f] of files.entries()) {
    PV.addSay = tr("pv_a.adding", { i: i + 1, n: files.length });
    if (name) toast(esc(PV.addSay), 20000); else renderHome(true);
    try {
      const q = new URLSearchParams({ file: f.name, ...(kit || name ? { name: kit?.name || name } : { app }), ...(name && PV.story ? { storyOnly: "1" } : {}) });
      const r = await sendRaw(`/api/product/files?${q}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, body: f });
      const v = await r.json();
      if (!r.ok) throw new Error(plainError(v.error, r.status));
      kit = v;
    } catch (err) { PV.addErr = tr("pv_a.bad", { f: f.name, e: err.message }); toast(`${ico("alert", "sm")} ${esc(PV.addErr)}`, 9000); }
  }
  PV.adding = false;
  if (!kit) { renderHome(true); return; }
  toast(`${ico("check", "sm")} ${esc(tr("pv.add.done", { a: kit.app?.name || kit.name, n: (kit.screens || []).length + (kit.recordings || []).length }))}`, 5000);
  await pvAdded(kit);
}
function pvTake(list) {
  const files = [...list].filter((f) => /^(image\/(png|jpeg|webp)|video\/)/.test(f.type) || /\.(mov|m4v|mp4|webm|png|jpe?g|webp)$/i.test(f.name)).slice(0, 24);
  if (!files.length) return;
  if (PV.kit && !PV.more) { pvSendFiles(files, { name: PV.kit.name }); return; }
  PV.files = files; renderHome(true);
  document.querySelector("[data-pvown] input")?.focus();
}
async function pvWords(form) {
  const body = { name: PV.kit.name, captions: {}, remove: [] };
  for (const el of form.elements) {
    if (["app", "tagline", "cta"].includes(el.name)) body[el.name] = el.value;
    else if (el.name.startsWith("c:")) body.captions[el.name.slice(2)] = el.value;
    else if (el.name.startsWith("x:") && el.checked) body.remove.push(el.name.slice(2));
  }
  try { await post("/api/product/kit", body); toast(`${ico("check", "sm")} ${esc(tr("pv_a.saved"))}`, 3000); PV.plan = null; PV.planOf = ""; await pvOpen(PV.kit.name); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
}
document.addEventListener("dragover", (e) => { if (page === "product" && e.dataTransfer?.types?.includes("Files")) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
document.addEventListener("drop", (e) => { if (page !== "product" || !e.dataTransfer?.files?.length) return; e.preventDefault(); e.stopImmediatePropagation(); pvTake(e.dataTransfer.files); }, true);
document.addEventListener("change", (e) => { if (e.target.id === "pvFiles") { pvTake(e.target.files); e.target.value = ""; } });
/** The settings' three tabs. The arrow keys move between them, as in any tab list. */
function pvTab(id, focus) {
  PV.tab = id;
  for (const b of document.querySelectorAll("[data-vetab]")) { const on = b.dataset.vetab === id; b.setAttribute("aria-selected", on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); }
  for (const x of document.querySelectorAll(".ve-pane")) x.hidden = x.id !== `ve-${id}`;
}
document.addEventListener("keydown", (e) => {
  const b = e.target.closest?.("[data-vetab]"), way = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
  if (!b || !way) return;
  const all = [...document.querySelectorAll("[data-vetab]")];
  e.preventDefault(); pvTab(all[(all.indexOf(b) + way + all.length) % all.length].dataset.vetab, true);
});
document.addEventListener("click", (e) => {
  if (page !== "product") return;
  if (e.target.closest?.("[data-pvpick]")) document.getElementById("pvFiles")?.click();
  else if (e.target.closest?.("[data-pvmore]")) { PV.more = true; PV.files = null; renderHome(true); document.querySelector("[data-pvadd] input")?.focus(); }
  else if (e.target.closest?.("[data-pvexplain]")) { Object.assign(EX, { app: PV.kit, sel: null, for: null }); location.hash = "#/explainer/new"; }
  else if (e.target.closest?.("[data-pvless]")) { Object.assign(PV, { more: false, files: null, addErr: null, src: "" }); if (location.hash.includes("?")) window.history.replaceState(null, "", "#/product"); renderHome(true); }
  else if (e.target.closest?.("[data-vetab]")) pvTab(e.target.closest("[data-vetab]").dataset.vetab);
});
document.addEventListener("submit", (e) => {
  const own = e.target.closest?.("[data-pvown]"), words = e.target.closest?.("[data-pvwords]");
  if (!own && !words) return;
  e.preventDefault();
  if (words) { pvWords(words); return; }
  PV.appName = own.elements.app.value.trim();
  if (!PV.appName) { own.elements.app.focus(); return; }
  pvSendFiles(PV.files || [], { app: PV.appName });
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-pvadd]"); if (!f) return;
  e.preventDefault();
  pvAdd(f);
});
document.addEventListener("input", (e) => {
  const enc = e.target.closest?.("input[data-pvenc]");
  if (enc) return pvEncInput(enc);
  const r = e.target.closest?.("[data-pvcmp]"); if (!r) return;
  r.parentElement.style.setProperty("--cut", `${r.value}%`);
});
document.addEventListener("change", (e) => {
  const enc = e.target.closest?.("select[data-pvenc]");
  if (enc) return pvEncInput(enc);
  const r = e.target.closest?.("input[name=pvpreset]"); if (!r) return;
  PV.preset = r.value; PV.plan = null; PV.old = null;
  const row = document.querySelector(".ve-films");
  if (row && PV.kit) row.outerHTML = stFilmsHtml(PV.kit);  // each length is the one in this format
  pfPaint(); pvPaintAct(); pvPlan();
});
document.addEventListener("toggle", (e) => { if (e.target.matches?.("[data-pvadv]")) PV.enc.advOpen = e.target.open; }, true);
document.addEventListener("click", (e) => {
  const kb = e.target.closest?.("[data-pvkit]");
  if (kb) { if (kb.dataset.pvkit !== PV.kitName) { window.history.replaceState(null, "", `#/product/${kb.dataset.pvkit}`); pvOpen(kb.dataset.pvkit); } return; }
  if (e.target.closest?.("[data-pvretry]")) { PV.err = null; PV.view = null; renderHome(true); return; }
  if (e.target.closest?.("[data-pvrender]")) return pvRender();
  if (e.target.closest?.("[data-pvencreset]")) { PV.enc.values = {}; PV.enc.local = {}; pvPaintAct(); return pvEncCheck(0); }
  if (e.target.closest?.("[data-pvencsave]")) return pvEncSave(false);
  if (e.target.closest?.("[data-pvencclear]")) return pvEncSave(true);
  const rv = e.target.closest?.("[data-pvreview]");
  if (rv) return pvReview(rv.dataset.pvreview);
  const cp = e.target.closest?.("[data-pvcopy]");
  if (cp) { navigator.clipboard?.writeText(cp.dataset.pvcopy).then(() => toast(`${ico("check", "sm")} ${esc(tr("pv.res.copied"))}`), () => toast(esc(cp.dataset.pvcopy), 8000)); return; }
  const rec = e.target.closest?.("[data-pvrec]");
  if (rec && PV.kit) {
    const box = rec.closest("[data-pvclip]");
    box.innerHTML = `<video src="${pvFile(PV.kit.name, rec.dataset.pvrec)}" controls autoplay muted playsinline></video>`;
    box.querySelector("video")?.focus();
    return;
  }
  const pl = e.target.closest?.("[data-pvplay]");
  if (pl) {
    PV.playing = !PV.playing;
    if (PV.playing && PV.plan) PV.t0 = performance.now() - (PV.at / PV.plan.preset.fps) * 1000;
    pl.setAttribute("aria-pressed", String(PV.playing));
    pl.setAttribute("aria-label", tr(PV.playing ? "pv.prev.pause" : "pv.prev.play"));
    pl.innerHTML = ico(PV.playing ? "pause" : "play");
    return;
  }
  const sk = e.target.closest?.("[data-pvseek]");
  if (sk && PV.plan) {
    PV.at = Number(sk.dataset.pvseek) + 1;
    PV.t0 = performance.now() - (PV.at / PV.plan.preset.fps) * 1000;
    pvDraw();
  }
});
/* A film that left pictures out to stay short says how many, with their number on the page behind the tip. */
function pvNote(w) {
  const m = /^Left out to keep it short: (.+?)\.( |$)/.exec(w);
  return m ? `<li>${countHtml("image", `−${m[1].split(", ").length}`, tr("pv_a.leftout", { n: m[1].split(", ").length }))}</li>` : `<li class="warn">${esc(w)}</li>`;
}
Object.assign(I18N.en, { "pv_a.leftout": "{n} of your pictures did not fit in this length. 30 s shows more of them." });
Object.assign(I18N.ja, { "pv_a.leftout": "この長さに入らなかった画像が{n}枚あります。30秒にすると、もっと入ります。" });
