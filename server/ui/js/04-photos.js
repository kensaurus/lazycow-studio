/* ---------- Photo posts (GET /api/stills, py/studio/stills.py, src/Post.tsx) ----------
   Carousels and a Story drawn from the footage's photos in ten looks, previewed the way each network shows them:
   the Instagram post (swipe), the profile grid (3:4 crop), the Story, Facebook, Threads, X and Bluesky. A list on the
   left, one set on the right, so the page stays one screen. A set goes out only by a press here: as a Story, or as one post
   with every slide on the Facebook Page or Bluesky (their own tabs; py/studio/stills.py PHOTO_NETS).
   Story formats (BL-185, shared/story-formats.json): the Format select makes 9:16 Stories (poll, quiz, ...) instead of
   carousels; such a set shows only its Story and its frames, and says which sticker to add by hand in the app. */
let phView = null, phSel = null, phTab = "ig", phLook = "", phTheme = "", phFormat = "", phLoading = false;
const SF_TABS = ["story", "all"];  // a Story format set is no carousel: no feed, grid or other networks to preview
const PH_TABS = ["ig", "story", "grid", "fb", "threads", "x", "bsky", "all"];
const PH_LIMIT = { instagram: 2200, facebook: 63206, threads: 500, x: 280, bluesky: 300 };
const phFile = (s, f) => `/api/stills/file?id=${encodeURIComponent(s.id)}&f=${f}&v=${encodeURIComponent(s.created || "")}`;
async function loadPhotos() {
  if (phLoading) return; phLoading = true;
  try { phView = await api("/api/stills"); globalThis.PH_SETS = phView.sets; if (!phSel || !phView.sets.some((s) => s.id === phSel)) phSel = phView.sets[0]?.id || null; }
  catch (e) { phView = { sets: [], error: e.message }; }
  finally { phLoading = false; if (page === "photos" && atHome()) renderHome(true); }
}
function phJob(j) {
  if (!phView) return;
  phView.job = j;
  if (!isActive(j)) {
    if (j.status === "done") toast(`${ico("check", "sm")} ${esc(tr("ph.made", { n: j.result?.made?.length || 0 }))}`, 6000);
    else if (j.status === "error") toast(`${ico("alert", "sm")} ${esc((j.lines || []).slice(-1)[0] || "failed")}`, 9000);
    phSel = j.result?.made?.[0] || phSel; loadPhotos(); return;
  }
  const bar = $("#phProg");
  if (bar && page === "photos") bar.outerHTML = phProgress(j); else if (page === "photos" && atHome()) renderHome(true);
}
function phStoryJob(j) {
  if (!phView) return;
  phView.storyJob = j;
  if (!isActive(j)) {
    if (j.status === "done") toast(`${ico("send", "sm")} ${esc(tr("ph.story.done"))}`, 7000);
    else if (j.status === "error") toast(`${ico("alert", "sm")} ${esc((j.lines || []).slice(-1)[0] || "failed")}`, 12000);
    loadPhotos(); return;
  }
  if (page === "photos" && atHome()) renderHome(true);
}
/* One post with every slide on Facebook or Bluesky: a slide with a face comes back as the job's answer, and the person decides. */
async function phPostJob(j) {
  if (!phView) return;
  phView.postJob = j;
  if (isActive(j)) { if (page === "photos" && atHome()) renderHome(true); return; }
  const r = j.result || {};
  if (j.status === "done" && r.posted) toast(`${ico("send", "sm")} ${esc(tr("ph.net.done", { n: NET_NAME[r.network] }))}`, 7000);
  else if (j.status === "done" && r.code === "faces" && phAsked) { const a = phAsked; phAsked = null; if (await askYes(tr("ph.net.faces", { m: r.error }))) await phPostNow(a.id, a.to, true); }
  else if (j.status !== "cancelled") toast(`${ico("alert", "sm")} ${esc(r.error || (j.lines || []).slice(-1)[0] || "failed")}`, 12000);
  loadPhotos(); if (typeof pollPosts === "function") pollPosts();
}
let phAsked = null;  // the set whose sending this page asked for
async function phPostNow(id, to, force = false) {
  phAsked = force ? null : { id, to };
  try { phView.postJob = await api("/api/stills/post", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, network: to, ...(force ? { force: true } : {}) }) }); renderHome(true); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
}
const PH_HOME = { facebook: "https://www.facebook.com/", bluesky: "https://bsky.app/profile/me" };
/* Under a network's caption: book it, post it now, or what became of it there. */
function phNetBox(s, to) {
  const p = s.posts?.[to], n = NET_NAME[to], busy = phView.postJob && isActive(phView.postJob);
  const link = (url, label) => `<a href="${escUrl(url)}" target="_blank" rel="noopener">${esc(label)} ↗</a>`;
  const sched = (label, again = "") => `<button class="${again ? "" : "primary"}" data-phsched="${esc(s.id)}" data-to="${to}" ${again ? `data-again="${again}"` : ""} ${busy ? "disabled" : ""} data-kind="send">${ico("cal", "sm")}${esc(label)}</button>`;
  if (p?.state === "out") return `<p class="meta ok">${ico(p.seen ? "check" : "send", "sm")} ${esc(tr(p.seen ? "ph.net.out" : "ph.net.unseen", { d: tdPhWhen(p.at), n }))}${p.url ? ` · ${link(p.url, tr("ph.story.view"))}` : ""}</p>`;
  if (p?.state === "booked") return `<div class="row wrap"><p class="meta ok">${ico("cal", "sm")} ${esc(tr("ph.net.booked", { n, d: tdPhWhen(p.at) }))}</p><button class="sm" data-phunbook="${esc(s.id)}" data-to="${to}" data-kind="drop">${ico("x", "sm")}${tr("ph.unbook")}</button></div>`;
  if (p?.maybe) return `<p class="meta bad">${ico("alert", "sm")} ${esc(tr("ph.net.maybe", { n }))} ${link(PH_HOME[to], tr("ph.net.look", { n }))}</p>
    <div class="row wrap"><button class="primary" data-phout="${p.id}" data-kind="do">${ico("check", "sm")}${tr("x.markposted")}</button>${sched(tr("ph.notthere"), p.id)}</div>`;
  return `${p ? `<p class="meta bad" title="${esc(p.why)}">${ico("alert", "sm")} ${esc(tr("ph.net.failed", { m: p.why.slice(0, 120) }))}</p>` : ""}<div class="row wrap">${busy
    ? `<button class="primary" disabled data-kind="send">${ico("clock", "sm")}${esc(tr("ph.net.posting"))}</button>`
    : `${sched(tr("ph.net.sched", { n }))}<button data-phpost="${esc(s.id)}" data-to="${to}" data-kind="send">${ico("send", "sm")}${tr("ph.now")}</button>`}${whyText(tr("ph.net.tip", { n, c: s.slides.length }))}</div>`;
}
function phProgress(j) {
  if (!j || !isActive(j)) return `<div id="phProg" hidden></div>`;
  const pct = j.of ? Math.round(100 * ((j.stage - 1) / (j.stages || 3) + (j.done / j.of) / (j.stages || 3))) : Math.round(100 * Math.max(0, (j.stage || 1) - 1) / (j.stages || 3));
  return `<div id="phProg" class="ph-prog"><div class="bar"><i style="width:${Math.max(4, pct)}%"></i></div><span class="meta">${ico("clock", "sm")} ${esc(tr("ph.making"))} · ${esc(jobLabel(j.label))}${j.of ? ` · ${j.done}/${j.of}` : ""}</span>${j.cancellable ? `<button class="sm" data-cancel="${esc(j.slug)}" data-ask="ph.stopask" data-kind="drop">${ico("x", "sm")}${esc(tr("job.stop"))}</button>` : ""}</div>`;
}
function phCaptionBox(s, net, tip = "") {
  const text = s.captions?.[net] || "";
  const n = net === "x" ? s.captions?._lengths?.x ?? text.length : net === "bluesky" ? s.captions?._lengths?.bluesky ?? text.length : text.length;
  const over = n > PH_LIMIT[net];
  return `<div class="ph-cap"><pre>${esc(text)}</pre><div class="row"><span class="meta ${over ? "bad" : ""}">${esc(tr("ph.len", { n, max: PH_LIMIT[net] }))}</span>
    <button class="sm" data-phcopy="${net}" data-kind="send">${ico("copy", "sm")}${tr("ph.copy")}</button>${tip}</div></div>`;
}
/* A Story format set: how long it runs, and the sticker to add by hand (the publishing API takes none). */
function sfNote(s) {
  const secs = (s.holds || []).reduce((a, b) => a + b, 0);
  const st = s.sticker;
  return `<p class="meta">${esc(tr("sf.frames", { n: s.slides.length }))}${secs ? ` · ${secs} s` : ""}</p>${st
    ? `<p class="note">${ico("alert", "sm")} ${esc(lang === "ja" ? st.ja : st.en)}</p>` : `<p class="meta ok">${ico("check", "sm")} ${esc(tr("sf.auto"))}</p>`}`;
}
function phMock(s) {
  const b = brandView || {}, handle = (b.handle || "@you").replace(/^@/, ""), name = b.name || handle;
  const slides = s.slides.map((f, i) => `<img src="${phFile(s, f)}" alt="${esc(s.alt?.[i] || "")}" loading="lazy">`);
  const avatar = `<span class="ph-av">${esc(name.slice(0, 1))}</span>`;
  const capShort = (t) => esc((t || "").split("\n").filter(Boolean).slice(0, 2).join(" "));
  if (phTab === "ig") return `<div class="ph-phone"><div class="ph-top">${avatar}<b>${esc(handle)}</b><span class="meta">${esc(s.themeJa)}</span></div>
      <div class="ph-swipe" data-phswipe tabindex="0" role="group" aria-label="${esc(tr("ph.pics", { n: s.slides.length }))}">${slides.join("")}</div>
      <div class="ph-dots">${s.slides.map((_, i) => `<i class="${i ? "" : "on"}"></i>`).join("")}</div>
      <div class="ph-acts">♡ 💬 ↗<span style="flex:1"></span>🔖</div>
      <p class="ph-txt"><b>${esc(handle)}</b> ${capShort(s.captions?.instagram)} <span class="meta">… ${tr("ph.more")}</span></p></div>
    <div class="ph-side">${phCaptionBox(s, "instagram", why("ph.music"))}</div>`;
  if (phTab === "grid") {
    const others = (phView?.sets || []).filter((x) => x.id !== s.id).slice(0, 8);
    return `<div class="ph-phone"><div class="ph-top">${avatar}<b>${esc(handle)}</b></div><div class="ph-grid">
      <img class="me" src="${phFile(s, s.slides[0])}" alt="">${others.map((o) => `<img src="${phFile(o, o.slides[0])}" alt="" loading="lazy">`).join("")}</div></div>
      <div class="ph-side">${why("ph.gridnote")}</div>`;
  }
  if (phTab === "story") {
    const vid = s.storyVideo ? phFile(s, s.storyVideo) : "";
    const when = (iso) => { const w = wallOf(Date.parse(iso)); return `${shortDay(w.slice(0, 10))} ${w.slice(11, 16)}`; };  // in the audience's zone, whatever zone the time was stored in
    return `<div class="ph-phone story"><div class="ph-bars"><i></i></div><div class="ph-top over">${avatar}<b>${esc(handle)}</b></div>${vid
        ? `<video src="${vid}" autoplay muted loop playsinline aria-label="${esc(s.themeJa)}"></video>` : `<img src="${phFile(s, s.story)}" alt="">`}</div>
      <div class="ph-side">${s.storyPosted ? `<div class="ph-res"><b>${tr("ph.res")}</b> ${s.storyResult ? `<span>${esc(tr("ph.res.line", { v: s.storyResult.views ?? "–", r: s.storyResult.reach ?? "–", p: s.storyResult.profile_visits ?? "–" }))}</span> <span class="meta">· ${esc(when(s.storyResult.at))}</span>` : `${why("ph.res.none")}`}</div>` : ""}
        ${s.lookWhy ? `<p class="meta">${esc(lang === "ja" ? s.lookWhy.ja : s.lookWhy.en)}</p>` : ""}
        ${(phView.looks || []).length ? `<p class="meta">${tr("ph.looks")} ${(phView.looks || []).slice(0, 4).map((l) => `${esc((phView.templates?.styles || PH_STYLES).find((x) => x[0] === l.style)?.[lang === "ja" ? 2 : 1] || l.style)} (${esc(String(l.reach || l.views))}, ${l.stories})`).join(" · ")}</p>` : ""}
        ${s.format ? sfNote(s) : `<p class="meta">${vid ? esc(tr("ph.story.vnote", { s: Math.round(3 * s.slides.length + 1.5) })) : tr("ph.storynote")}</p>`}
        <div class="row wrap">${vid ? `<a class="btn sm" download href="${vid}" data-kind="send">${ico("download", "sm")}story.mp4</a>` : ""}<a class="btn sm" download href="${phFile(s, s.story)}" data-kind="send">${ico("download", "sm")}story.jpg</a>${(s.guides || []).map((g) => `<a class="btn sm" download href="${phFile(s, g)}" data-kind="send">${ico("download", "sm")}${esc(g)}</a>`).join("")}</div></div>`;
  }
  if (phTab === "all") return `<figure class="ph-all"><img src="${phFile(s, "strip.jpg")}" alt=""><figcaption class="meta">${tr("ph.all")}</figcaption>
      <div class="ph-slides"><span class="meta">${tr("ph.dl")}</span>${s.slides.map((f, i) => `<a class="btn sm" download href="${phFile(s, f)}" data-kind="send">${ico("download", "sm")}${i + 1}</a>`).join("")}</div>
      <div class="ph-slides"><span class="meta">${tr("ph.size")}</span>${["xiaohongshu", "nap-camp"].filter((z) => !s.format || z === "nap-camp").map((z) => `<button class="sm" data-phsize="${z}" data-kind="send">${ico("download", "sm")}${esc(tr(`ph.size.${z}`))}</button>`).join("")}${why("ph.size.tip")}</div></figure>`;
  if (phTab === "fb") {
    const more = s.slides.length - 4;
    return `<div class="ph-card"><div class="ph-top">${avatar}<div><b>${esc(name)}</b><div class="meta">· 🌐</div></div></div><p class="ph-txt">${esc((s.captions?.facebook || "").split("\n").slice(0, 3).join("\n"))}</p>
      <div class="ph-fb">${slides.slice(0, 4).map((im, i) => `<div class="c${i}">${im}${i === 3 && more > 0 ? `<span class="plus">+${more}</span>` : ""}</div>`).join("")}</div>
      <div class="ph-acts">👍 💬 ↗</div></div><div class="ph-side">${phCaptionBox(s, "facebook")}${phNetBox(s, "facebook")}</div>`;
  }
  if (phTab === "threads") return `<div class="ph-card"><div class="ph-top">${avatar}<b>${esc(handle)}</b></div><p class="ph-txt">${esc(s.captions?.threads || "")}</p>
      <div class="ph-strip">${slides.join("")}</div><div class="ph-acts">♡ 💬 🔁 ↗</div></div><div class="ph-side">${phCaptionBox(s, "threads")}</div>`;
  const net = phTab === "x" ? "x" : "bluesky";
  return `<div class="ph-card"><div class="ph-top">${avatar}<div><b>${esc(name)}</b> <span class="meta">@${esc(handle)}</span></div></div><p class="ph-txt">${esc(s.captions?.[net] || "")}</p>
      ${net === "bluesky" && slides.length > 4 ? `<div class="ph-strip">${slides.join("")}</div>` : `<div class="ph-four">${slides.slice(0, 4).join("")}</div>`}<div class="ph-acts">💬 🔁 ♡ ↗</div></div>
    <div class="ph-side">${phCaptionBox(s, net)}${net === "bluesky" ? phNetBox(s, net) : `<p class="meta">${tr("ph.xnote")}</p>`}</div>`;
}
function renderPhotos() {
  const head = `<div class="pagehead">${crumbs([tr("nav.photos")])}</div>`;
  if (!brandView && !renderPhotos.askedBrand) {  // the handle and name on the mock-ups
    renderPhotos.askedBrand = true;
    api("/api/brand").then((b) => { brandView = b; if (page === "photos" && atHome()) renderHome(true); }).catch(() => {});
  }
  if (!phView) { $("#home").innerHTML = head + loadingHtml(tr("nav.photos")); loadPhotos(); return; }
  const tpl = phView.templates || null;
  const busy = phView.job && isActive(phView.job);
  const sets = phView.sets || [], s = sets.find((x) => x.id === phSel) || sets[0];
  const opt = (v, label, cur) => `<option value="${esc(v)}" ${v === cur ? "selected" : ""}>${esc(label)}</option>`;
  const bar = `<div class="ph-bar">
    <div class="row wrap"><button class="primary" data-phmake ${busy ? `disabled title="${esc(tr("ph.busytip"))}"` : ""} data-kind="make">${ico("image", "sm")}${tr(phFormat ? "sf.make" : "ph.make", { n: phLook || phFormat ? 3 : 10 })}</button>
      <select data-phformat aria-label="${esc(tr("sf.format"))}" title="${esc(tr("sf.formattip"))}">${opt("", tr("sf.carousel"), phFormat)}${(tpl?.formats || []).map(([id, en, ja, kind]) => opt(id, `${lang === "ja" ? ja : en}${kind ? " ✋" : ""}`, phFormat)).join("")}</select>
      ${phFormat ? "" : `<select data-phlook aria-label="look">${opt("", tr("ph.anylook"), phLook)}${(tpl?.styles || PH_STYLES).map(([id, en, ja]) => opt(id, lang === "ja" ? ja : en, phLook)).join("")}</select>`}
      <select data-phtheme aria-label="subject">${opt("", tr("ph.anytheme"), phTheme)}${(tpl?.themes || PH_THEMES).map(([id, en, ja]) => opt(id, lang === "ja" ? ja : en, phTheme)).join("")}</select>
      ${tdPhNext(sets)}${phProgress(phView.job)}</div></div>`;
  if (!sets.length) { $("#home").innerHTML = head + photosEmptyHtml(bar); return; }
  // one heading per batch ("21 Nov 13:01"), not the same date under every item
  let lastBatch = "";
  const list = `<ul class="ph-list">${sets.map((x) => {
    const c = String(x.created || ""), batch = `${shortDay(c.slice(0, 10))} ${c.slice(11, 16)}`;
    const grp = batch !== lastBatch ? `<li class="grp">${esc(batch)}</li>` : "";
    lastBatch = batch;
    const marks = `${Object.entries(x.posts || {}).filter(([, p]) => p.state !== "failed").map(([to, p]) => `<span title="${esc(tr(p.state === "booked" ? "ph.net.booked" : "ph.net.out", { n: NET_NAME[to], d: tdPhWhen(p.at) }))}">${netLogo(to, "sm")}</span>`).join("")}${x.storyQueued ? `<span title="${esc(tr("ph.booked", { d: shortDay(String(x.storyQueued.at).slice(0, 10)) + " " + String(x.storyQueued.at).slice(11, 16) }))}">${ico("cal", "sm")}</span>` : ""}${x.storyPosted ? `<span title="${esc(tr("ph.story.posted", { d: shortDay(String(x.storyPosted.at).slice(0, 10)) }))}${x.storyResult ? " · " + esc(tr("ph.res.line", { v: x.storyResult.views ?? "–", r: x.storyResult.reach ?? "–", p: x.storyResult.profile_visits ?? "–" })) : ""}">${ico("send", "sm")}</span>` : ""}${x.approved ? `<span title="${esc(tr("ph.sent", { d: shortDay(String(x.approved.at).slice(0, 10)) }))}">${ico("check", "sm")}</span>` : ""}`;
    return `${grp}<li><button class="${x.id === s.id ? "on" : ""}" data-phsel="${esc(x.id)}" title="${esc(`${lang === "ja" ? x.styleJa : x.styleEn} · ${lang === "ja" ? x.themeJa : x.themeEn}`)}">
      <img src="${phFile(x, x.slides[0])}" alt="" loading="lazy"><span><b>${esc(lang === "ja" ? x.styleJa : x.styleEn)}</b><span class="meta">${esc(lang === "ja" ? x.themeJa : x.themeEn)} · ${esc(tr("ph.slides", { n: x.panels }))}</span>${tdPhOut(x)}</span>${marks ? `<span class="marks">${marks}</span>` : ""}</button></li>`;
  }).join("")}</ul>`;
  if (s.format && !SF_TABS.includes(phTab)) phTab = "story";  // a Story format set opens on its Story
  const tabs = `<div class="ph-tabs" role="tablist">${(s.format ? SF_TABS : PH_TABS).map((t) => `<button role="tab" aria-selected="${t === phTab}" class="${t === phTab ? "on" : ""}" data-phtab="${t}">${tr(`ph.tab.${t}`)}</button>`).join("")}</div>`;
  const sj = phView.storyJob && isActive(phView.storyJob) ? phView.storyJob : null;
  const when = (iso) => { const w = wallOf(Date.parse(iso)); return `${shortDay(w.slice(0, 10))} ${w.slice(11, 16)}`; };  // in the audience's zone, whatever zone the time was stored in
  const storyBtn = s.storyPosted
    ? `<p class="meta ok">${ico("send", "sm")} ${esc(tr("ph.story.posted", { d: when(s.storyPosted.at) }))}${s.storyPosted.url ? ` · <a href="${escUrl(s.storyPosted.url)}" target="_blank" rel="noopener">${tr("ph.story.view")}</a>` : ""}</p>`
    : sj ? `<button class="primary" disabled data-kind="send">${ico("clock", "sm")}${esc(tr("ph.story.posting"))} ${esc(sj.label || "")}</button>`
    : s.storyQueued ? `<p class="meta ok">${ico("cal", "sm")} ${esc(tr("ph.booked", { d: when(s.storyQueued.at) }))}</p><button class="sm" data-phunbook="${esc(s.id)}" data-kind="drop">${ico("x", "sm")}${tr("ph.unbook")}</button>`
    : s.storyFailed?.maybe && !s.storyQueued ? `<p class="meta bad">${ico("alert", "sm")} ${esc(tr("ph.maybe"))} <a href="https://www.instagram.com/" target="_blank" rel="noopener">${tr("ph.look")} ↗</a></p><button class="primary" data-phout="${s.storyFailed.id}" data-kind="do">${ico("check", "sm")}${tr("x.markposted")}</button>
       <button data-phsched="${esc(s.id)}" title="${esc(tr("ph.sched.tip"))}" data-kind="send">${ico("cal", "sm")}${tr("ph.notthere")}</button>`
    : `${s.storyFailed ? `<p class="meta bad" title="${esc(s.storyFailed.why)}">${ico("alert", "sm")} ${esc(tr("ph.failed", { m: s.storyFailed.why.slice(0, 80) }))}</p>` : ""}<button class="primary" data-phsched="${esc(s.id)}" title="${esc(tr("ph.sched.tip"))}" data-kind="send">${ico("cal", "sm")}${tr("ph.sched")}</button>
       <button data-phstory="${esc(s.id)}" title="${esc(tr("ph.story.post"))}" data-kind="send">${ico("send", "sm")}${tr("ph.now")}</button>`;
  const ready = s.approved ? `<p class="meta ok">${ico("check", "sm")} ${esc(tr("ph.sent", { d: shortDay(String(s.approved.at).slice(0, 10)) }))} <span class="mono" title="${esc(s.approved.folder)}">${esc(String(s.approved.folder).split(/[\\/]/).pop())}</span></p>`
    : `<button data-phok="${esc(s.id)}" title="${esc(tr("ph.sendtip"))}" data-kind="send">${ico("folder", "sm")}${tr("ph.send")}</button>`;
  const del = `<button class="icon-only" data-phdel="${esc(s.id)}" title="${esc(tr("ph.delete"))}" aria-label="${esc(tr("ph.delete"))}" data-kind="drop">${ico("trash", "sm")}</button>`;
  $("#home").innerHTML = head + subTabsHtml() + bar + `<div class="ph-wrap">${list}<section class="ph-main"><div class="ph-head"><h3 aria-level="2">${esc(lang === "ja" ? s.styleJa : s.styleEn)} · ${esc(lang === "ja" ? s.themeJa : s.themeEn)} <span class="meta">· ${esc(tr("ph.slides", { n: s.panels }))}</span></h3><div class="ph-ok">${["fb", "bsky"].includes(phTab) ? "" : storyBtn}${ready}${del}</div></div>${tabs}<div class="ph-view">${phMock(s)}</div></section></div>`;
  document.querySelector(".ph-list button.on")?.scrollIntoView({ block: "nearest" });
}
const PH_STYLES = [["pano", "Seamless panorama", "つながるパノラマ"], ["polaroid", "Polaroid collage", "ポラロイド"], ["film", "Film strip", "フィルム"], ["magazine", "Magazine", "マガジン"], ["dump", "Photo dump", "フォトダンプ"],
  ["scrapbook", "Scrapbook", "スクラップブック"], ["gallery", "Gallery", "ギャラリー"], ["tategaki", "Vertical poem", "縦書き"], ["guide", "Save-worthy guide", "保存したくなるガイド"], ["newspaper", "Newspaper", "新聞"]];
const PH_THEMES = [["autumn", "Autumn", "秋"], ["stay", "Tents", "テント泊"], ["views", "Views", "景色"], ["work", "Work", "山で働く"], ["food", "Food", "ごはん"], ["night", "Night", "夜"], ["winter", "Winter", "冬"]];
const subTabsHtml = () => "";  // renderHome adds the section's tabs itself (subTabs)
document.addEventListener("click", async (e) => {
  const t = e.target.closest("[data-phsel],[data-phtab],[data-phmake],[data-phcopy],[data-phdel],[data-phok],[data-phstory],[data-phsched],[data-phunbook],[data-phout],[data-phpost],[data-phsize]");
  if (!t || page !== "photos") return;
  if (t.dataset.phsel) { phSel = t.dataset.phsel; renderHome(true); return; }
  if (t.dataset.phtab) { phTab = t.dataset.phtab; renderHome(true); return; }
  const s = (phView?.sets || []).find((x) => x.id === phSel) || phView?.sets?.[0];
  if (t.dataset.phcopy && s) { try { await navigator.clipboard.writeText(s.captions?.[t.dataset.phcopy] || ""); toast(`${ico("copy", "sm")} ${tr("ph.copied")}`); } catch (err) { toast(esc(err.message)); } return; }
  if (t.dataset.phout) {  // "maybe out": the person looked, and the Story is there
    t.disabled = true;
    try { await api("/api/posts/done", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: +t.dataset.phout }) }); await loadPhotos(); if (typeof pollPosts === "function") pollPosts(); }
    catch (err) { t.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (t.dataset.phok) {
    t.disabled = true;
    try { const r = await api("/api/stills/approve", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.dataset.phok }) });
      toast(`${ico("check", "sm")} ${esc(tr("ph.sentto", { n: r.files }))}`, 6000); await loadPhotos(); }
    catch (err) { t.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (t.dataset.phsize) {  // made now, then downloaded as one zip: the person posts it there by hand
    t.disabled = true;
    try {
      const r = await api("/api/stills/export", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: s.id, size: t.dataset.phsize }) });
      const a = Object.assign(document.createElement("a"), { href: `/api/stills/file?id=${encodeURIComponent(s.id)}&f=${r.zip}`, download: `${s.id}-${r.zip}` });
      document.body.append(a); a.click(); a.remove();
      const left = (r.missing || 0) + (r.small || 0);
      toast(`${ico("download", "sm")} ${esc(tr("ph.size.done", { n: r.files.length }))}${left ? ` ${esc(tr("ph.size.left", { n: left }))}` : ""}`, 8000);
    } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    t.disabled = false;
    return;
  }
  if (t.dataset.phpost) {
    if (await askYes(tr("ph.net.ask", { c: s.slides.length, n: NET_NAME[t.dataset.to] }))) await phPostNow(t.dataset.phpost, t.dataset.to);
    return;
  }
  if (t.dataset.phsched || t.dataset.phunbook) {
    const to = t.dataset.to, n = NET_NAME[to];  // without one: an Instagram Story
    const id = t.dataset.phsched || t.dataset.phunbook, path = t.dataset.phsched ? "/api/stills/schedule" : "/api/stills/unschedule";
    t.disabled = true;
    const send = async (force) => {
      const r = await sendRaw(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, ...(to ? { network: to } : {}), ...(force ? { force: true } : {}) }) });
      return { status: r.status, body: await r.json().catch(() => ({})) };
    };
    try {
      if (t.dataset.again) await api("/api/posts/notthere", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: +t.dataset.again }) });  // the person looked
      let r = await send(false);
      // a slide with a face: the person decides (a Story goes out to everyone)
      if (r.status === 409 && r.body.code === "faces" && (await askYes(tr(to ? "ph.net.faces" : "ph.faces", { m: r.body.error })))) r = await send(true);
      if (r.status !== 200) { if (!(r.status === 409 && r.body.code === "faces")) toast(`${ico("alert", "sm")} ${esc(plainError(r.body.error, r.status))}`, 9000); }
      else toast(`${ico("cal", "sm")} ${esc(t.dataset.phsched ? tr(to ? "ph.net.bookedto" : "ph.bookedto", { n, d: tdPhWhen(r.body.at) }) : tr(to ? "ph.net.unbooked" : "ph.unbooked", { n }))}`, 7000);
    } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    t.disabled = false;
    await loadPhotos();
    if (typeof pollPosts === "function") pollPosts();
    return;
  }
  if (t.dataset.phstory) {
    if (!(await askYes(tr("ph.story.ask", { h: brandView?.handle || "Instagram" })))) return;
    t.disabled = true;
    try { phView.storyJob = await api("/api/stills/story", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.dataset.phstory }) }); renderHome(true); }
    catch (err) { t.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    return;
  }
  if (t.dataset.phdel) {
    if (!(await askDrop(tr("ph.askdel")))) return;
    try { await api("/api/stills/delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: t.dataset.phdel }) }); phSel = null; await loadPhotos(); }
    catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (t.hasAttribute("data-phmake")) {
    t.disabled = true;
    try {
      const j = await api("/api/stills/make", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(phFormat
        ? { n: 3, format: phFormat, ...(phTheme ? { theme: phTheme } : {}) }
        : { n: phLook ? 3 : 10, ...(phLook ? { style: phLook } : {}), ...(phTheme ? { theme: phTheme } : {}) }) });
      phView.job = j; renderHome(true);
    } catch (err) { t.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  }
});
document.addEventListener("change", (e) => {
  if (page !== "photos") return;
  if (e.target.matches("[data-phlook]")) { phLook = e.target.value; renderHome(true); }
  if (e.target.matches("[data-phtheme]")) { phTheme = e.target.value; }
  if (e.target.matches("[data-phformat]")) { phFormat = e.target.value; renderHome(true); }
});
document.addEventListener("scroll", (e) => {  // the dots under the Instagram mock-up follow the swipe
  const sw = e.target?.closest?.("[data-phswipe]");
  if (!sw) return;
  const i = Math.round(sw.scrollLeft / sw.clientWidth);
  sw.parentElement.querySelectorAll(".ph-dots i").forEach((d, k) => d.classList.toggle("on", k === i));
}, true);

