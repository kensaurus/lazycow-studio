/* ---------- One console for every video type (owner, 27 Nov 2026: "the user should be able to create and see the
   different video type in a single console and how they are doing and posting"). Reels shows every kind together:
   a type filter row (reels, site walks, explainers, long cuts, long videos, photo posts), a type chip and the key
   numbers on each card (YouTube views and the share kept, Instagram plays, from /api/perf/table), the networks it is
   out on as links, and New video (a type picker). Explainers have their own page, #/explainer/<slug>: the script
   library on the left, one script on the right; its editor (a storyboard, Read, Captions, Facts & sources, Code) is
   server/ui/js/23-explainer.js. Their review, the daily plan, posting and Results are the reels' own
   (py/studio/explainer.py); approving stays in Review. State is `var` (a render can run before this part loads). ---------- */
var VX_TYPES = ["all", "reel", "walk", "explainer", "long", "vlog", "photo"];
var VX_ICON = { all: "grid", reel: "film", walk: "camera", explainer: "info", long: "list", vlog: "play", photo: "image" };
var vxSel = (() => { try { const v = localStorage.getItem("lc.vx.type"); return VX_TYPES.includes(v) ? v : "all"; } catch { return "all"; } })();
var vxNewOpen = false, vxPerf = null, vxPerfAt = 0;

/** What kind of video a reel record is: the overview's own word (py/studio/service.py video_type), else from its cut. */
function vxType(r) {
  if (r?.type) return r.type;
  return r?.variant === "site-walk" || r?.variant === "one-take" ? "walk" : r?.variant === "b-explainer" ? "long" : "reel";
}
/* ---------- The type of every post (console pass, 27 Nov 2026; owner: "what type is scheduled is invisible") ----------
   A posting-log row is a photo post when its network is the photo Story or its slug is a photo set's id; otherwise it
   is its reel's type. The Monitor's Next out and week, Posting (Week, Month, List, Sent) and Reels › Today show it. */
var vxMapFor = null, vxMap = new Map();
/** A reel record's type by slug (null when no reel has that slug); the map is rebuilt when the overview changes. */
function vxTypeOf(slug) {
  const R = typeof overview !== "undefined" ? overview?.reels : null;
  if (R !== vxMapFor) { vxMapFor = R; vxMap = new Map((R || []).map((r) => [r.slug, vxType(r)])); }
  return vxMap.get(slug) || null;
}
/** One post's type: "photo" for a photo post (its Story, or a photo set's id), else its reel's (unknown: "reel"). */
function postType(p, typeOf = vxTypeOf) {
  if (p?.network === "photo-story" || /^\d{4}-\d{6}-\d{2}-[a-z]+-[a-z]+$/.test(p?.slug || "")) return "photo";
  return typeOf(p?.slug) || "reel";
}
/** How many of each type a list of posts holds, most first: [[type, n], …]. */
function vxTypeCounts(list, typeOf = vxTypeOf) {
  const c = new Map();
  for (const p of list || []) { const t = p?.type || postType(p, typeOf); c.set(t, (c.get(t) || 0) + 1); }
  const order = ["reel", "walk", "explainer", "long", "vlog", "photo"];
  return [...c].sort((a, b) => b[1] - a[1] || order.indexOf(a[0]) - order.indexOf(b[0]));
}
/** The same in words: "Reels 3 · Explainers 2" ("" for none). */
function vxTypeLine(list, typeOf = vxTypeOf) {
  return vxTypeCounts(list, typeOf).map(([t, n]) => `${tr(`vx.${t}`)} ${n}`).join(" · ");
}
/** A small type tag for a list row; icon only (with its name as the tip) where a row has no room. */
function vxTag(t, iconOnly = false) {
  const name = tr(`vx.one.${t}`);
  return `<span class="vxtag vx-${esc(t)}${iconOnly ? " ico" : ""}" title="${esc(name)}"${iconOnly ? ` role="img" aria-label="${esc(name)}"` : ""}>${ico(VX_ICON[t] || "film", "sm")}${iconOnly ? "" : `<span>${esc(name)}</span>`}</span>`;
}
/* Posting's type filter: one button per type the list holds, with its count (beside the network buttons). */
var vxPostSel = "all";
function vxPostKeep(p) { return vxPostSel === "all" || postType(p) === vxPostSel; }
function vxPostBar(list) {
  const c = vxTypeCounts(list);
  if (c.length < 2 && vxPostSel === "all") return "";
  const btn = (t, label, n) => `<button type="button" class="${vxPostSel === t ? "on" : ""}" aria-pressed="${vxPostSel === t}" data-ptype="${t}">${t === "all" ? "" : ico(VX_ICON[t] || "film", "sm")}${esc(label)}<span>${n}</span></button>`;
  return `<div class="ptypes" role="toolbar" aria-label="${esc(tr("vx.types"))}">${btn("all", tr("vx.all"), (list || []).length)}${c.map(([t, n]) => btn(t, tr(`vx.${t}`), n)).join("")}${vxPostSel !== "all" && !c.some(([t]) => t === vxPostSel) ? btn(vxPostSel, tr(`vx.${vxPostSel}`), 0) : ""}</div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-ptype]"); if (!b) return;
  vxPostSel = b.dataset.ptype; postPage = 0; tcListPage = 0; renderHome(true);
});
/* ---------- One navigation for Reels (console pass, 27 Nov 2026) ----------
   Two tab rows said "Explainers", "Long videos" and "Photo posts" twice (a page row and a type row) and a third row of
   states sat lower down. Now: what kind (the type row) and where it stands (the stage row: All, Today, Being made, To
   review, Approved, Scheduled, Posted). Today, Being made and To review are their own views; the rest filter the grid.
   The type applies on every view. The tools that are not stages (Words, the explainer scripts, the long-video and
   photo pages) are buttons at the end of the type row, so nothing is listed twice. */
var CX_VIEWS = ["reels", "today", "making", "review"];
var CX_STAGES = [["all", "st.all"], ["today", "nav.today", "#/today"], ["making", "nav.making", "#/making"], ["review", "sub.review", "#/review"],
  ["ready", "cx.ready"], ["scheduled", "st.scheduled"], ["posted", "st.posted"]];
/** Is this reel in the grid's stage filter? "ready": approved and not booked anywhere yet. */
function cxKeep(r, f) {
  if (f === "all") return true;
  const s = reelState(r);
  return f === "ready" ? s === "topost" && r.status === "approved" : f === "review" ? s === "topost" && r.status === "rendered" : s === f;
}
/** The reels of the chosen type (house reels never), for the stage counts and the grid. */
function cxReels(type = vxSel) { return vxFilter(overview.reels, type).filter((r) => !r.house); }
function cxCounts(type = vxSel) {
  const R = cxReels(type), c = { all: R.length, making: R.filter(busyJob).length, review: needsReview().filter((r) => type === "all" || vxType(r) === type).length };
  for (const k of ["ready", "scheduled", "posted", "skip", "draft"]) c[k] = R.filter((r) => cxKeep(r, k)).length;
  c.today = postsLoaded ? laneData([wallOf(Date.now()).slice(0, 10)]).items.filter((x) => type === "all" || x.type === type).length : 0;
  return c;
}
function cxStageOn(k) { return page === "reels" ? homeFilter === k || (k === "all" && !CX_STAGES.some(([s]) => s === homeFilter)) : page === k; }
function cxNav() {
  if (!overviewLoaded) return "";
  if (!phView && !phLoading) loadPhotos().then(() => { if (CX_VIEWS.includes(page) && atHome()) renderHome(true); });
  if (!vlogView && !vlogLoading) loadVlogs();
  const R = overview.reels, tc = vxCounts(R, (vlogView?.parts || []).filter((p) => p.built).length, (phView?.sets || []).length);
  const types = VX_TYPES.map((t) => `<button role="radio" aria-checked="${vxSel === t}" class="${vxSel === t ? "on" : ""}${tc[t] ? "" : " zero"}" data-vxtype="${t}">${ico(VX_ICON[t], "sm")}${esc(tr(`vx.${t}`))}<span class="n">${tc[t] ?? 0}</span></button>`).join("");
  // The tools beside the types: the one that belongs to the chosen type, and Words (every reel's lines).
  const tool = { explainer: ["#/explainer", "type", "cx.scripts"], vlog: ["#/videos", "play", "cx.vlogs"], photo: ["#/photos", "image", "cx.photos"] }[vxSel];
  const tools = [tool ? `<a class="btn sm" href="${tool[0]}" data-kind="open">${ico(tool[1], "sm")}${esc(tr(tool[2]))}</a>` : "",
    ftShown("words") && !["vlog", "photo"].includes(vxSel) ? `<a class="btn sm" href="#/words" data-kind="open">${ico("type", "sm")}${esc(tr("nav.words"))}</a>` : "",
    // Product videos (22-product.js) are made from an app's release kit, not from footage: a tool of their own.
    ftShown("product") ? `<a class="btn sm" href="#/product" data-kind="open">${ico("phone", "sm")}${esc(tr("nav.product"))}</a>` : ""].join("");
  const c = cxCounts(vxSel), other = ["vlog", "photo"].includes(vxSel);
  const stage = ([k, label, href]) => {
    if (href && !ftShown(k)) return "";
    const on = cxStageOn(k), n = c[k] ?? 0, inner = `${esc(tr(label))}<span class="n">${n}</span>`;
    return href ? `<a href="${href}" class="${on ? "on" : ""}${n ? "" : " zero"}" ${on ? 'aria-current="page"' : ""}>${inner}</a>`
      : `<button type="button" class="${on ? "on" : ""}${n ? "" : " zero"}" data-hf="${k}" aria-pressed="${on}">${inner}</button>`;
  };
  const side = ["skip", "draft"].filter((k) => c[k] || (page === "reels" && homeFilter === k)).map((k) => `<button type="button" class="side${page === "reels" && homeFilter === k ? " on" : ""}" data-hf="${k}" aria-pressed="${page === "reels" && homeFilter === k}">${esc(tr(STATE_KEY[k]))}<span class="n">${c[k]}</span></button>`).join("");
  return `<nav class="cxnav" aria-label="${esc(tr("nav.reels"))}">
    <div class="cxrow"><span class="cxlab">${esc(tr("cx.what"))}</span><div class="vxtypes" role="radiogroup" aria-label="${esc(tr("vx.types"))}">${types}</div>${tools ? `<span class="cxtools">${tools}</span>` : ""}</div>
    ${other ? "" : `<div class="cxrow"><span class="cxlab">${esc(tr("cx.stage"))}</span><div class="cxstages" role="toolbar" aria-label="${esc(tr("cx.stage"))}">${CX_STAGES.map(stage).join("")}${side ? `<span class="cxgap" aria-hidden="true"></span>${side}` : ""}</div></div>`}</nav>`;
}
/** A card's title without its hashtags ("… #Shorts"): the cover already says what it is, so two lines show more words. */
function vxTitle(r) {
  return String(r?.title || r?.slug || "").replace(/\s*[#＃][^\s#＃]+/g, "").trim() || String(r?.slug || "");
}
/** How many of each type: reel records by vxType (house reels are not counted, as everywhere), long videos and photo
    posts by their own lists. "all" is every reel record the grid can show. */
function vxCounts(reels, vlogs = 0, photos = 0) {
  const c = { all: 0, reel: 0, walk: 0, explainer: 0, long: 0, vlog: vlogs, photo: photos };
  for (const r of reels || []) { if (r.house) continue; const t = vxType(r); c[t] = (c[t] || 0) + 1; c.all++; }
  return c;
}
/** Reel records of one type ("all": every one). Long videos and photo posts are not reel records: their own lists. */
function vxFilter(reels, type) {
  return (reels || []).filter((r) => type === "all" || vxType(r) === type);
}
/** Each reel's key numbers from Results' rows (GET /api/perf/table): YouTube views, engaged views and the share kept
    (engaged ÷ views, %; py/studio/perf.py kept_share), Instagram plays. A post swapped for a newer render (retired) is
    left out, as Results does. {slug: {yt?: {views, engaged, kept}, ig?: {plays}}} */
function vxNumbers(rows) {
  const out = {};
  for (const x of rows || []) {
    if (!x || x.retired || !x.slug) continue;
    const o = out[x.slug] || (out[x.slug] = {});
    if (x.network === "youtube") {
      const y = o.yt || (o.yt = { views: 0, engaged: 0, seen: false });
      y.views += Number(x.views) || 0;
      if (Number.isFinite(x.engaged)) { y.engaged += x.engaged; y.seen = true; }
    } else if (x.network === "instagram") {
      const g = o.ig || (o.ig = { plays: 0 });
      g.plays += Number(x.views) || 0;
    }
  }
  for (const o of Object.values(out)) if (o.yt) { o.yt.kept = o.yt.seen && o.yt.views > 0 ? Math.round((100 * o.yt.engaged) / o.yt.views) : null; delete o.yt.seen; }
  return out;
}
function vxLoadPerf() {
  if (Date.now() - vxPerfAt < 10 * 60e3) return;
  vxPerfAt = Date.now();
  api("/api/perf/table?days=365").then((v) => { vxPerf = vxNumbers(v?.rows); if (page === "reels" && atHome()) renderHome(true); }).catch(() => { vxPerf = vxPerf || {}; });
}
const vxNum = (n) => Number(n || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
/** The type chip on a card's picture. */
function vxChip(r) {
  const t = vxType(r);
  return `<span class="chip vxchip vx-${t}" title="${esc(tr(`vx.one.${t}`))}">${ico(VX_ICON[t], "sm")}${esc(tr(`vx.one.${t}`))}</span>`;
}
/** How it is doing: YouTube views and the share kept, Instagram plays; with links, one per network it went out on (the
    card's network strip already shows where it is booked and out, so cards leave the links off). */
function vxNumHtml(r, links = false) {
  const n = vxPerf?.[r.slug], st = postState(r.slug);
  const out = links ? POST_NETS.filter((k) => st[k]?.status === "posted" && st[k].url) : [];
  const nums = [n?.yt ? `<span title="${esc(tr("vx.kepttip"))}">${ico("play", "sm")}${esc(tr("vx.yt", { n: vxNum(n.yt.views) }))}${n.yt.kept != null ? ` · <b>${esc(tr("vx.kept", { n: n.yt.kept }))}</b>` : ""}</span>` : "",
    n?.ig ? `<span>${ico("image", "sm")}${esc(tr("vx.ig", { n: vxNum(n.ig.plays) }))}</span>` : ""].filter(Boolean);
  if (!nums.length && !out.length) return "";
  return `<div class="vxnum meta">${nums.join("")}${out.length ? `<span class="vxlinks" aria-label="${esc(tr("vx.outon"))}">${out.map((k) => `<a href="${escUrl(st[k].url)}" target="_blank" rel="noopener" title="${esc(NET_NAME[k] || k)}">${netLogo(k, "xs")}</a>`).join("")}</span>` : ""}</div>`;
}
/** New video: what to make, in plain words. Reel and site walk open Make reels with that cut; the rest open their page. */
function vxNewHtml() {
  if (!vxNewOpen) return "";
  return `<section class="vxnew panel" aria-label="${esc(tr("vx.newh"))}"><h3>${esc(tr("vx.newh"))}</h3><div class="vxnew-grid">${["reel", "walk", "explainer", "vlog", "photo"].map((t) =>
    `<button class="vxpick vx-${t}" data-vxmake="${t}">${ico(VX_ICON[t])}<b>${esc(tr(`vx.one.${t}`))}</b><span class="meta">${esc(tr(`vx.new.${t}`))}</span></button>`).join("")}</div></section>`;
}
/** Long videos and photo posts in the console: one tile each, opening their own page. */
function vxOtherHtml() {
  if (vxSel === "vlog") {
    if (!vlogView && !vlogLoading) loadVlogs();
    const built = (vlogView?.parts || []).filter((p) => p.built);
    if (!built.length) return vxEmptyHtml();
    return `<div class="reels vxother">${built.map((p) => `<a class="rcard vxtile" href="#/videos" data-vlopen="${p.n}">
      <div class="thumb wide" style="background-image:url('/api/vlogs/file?n=${p.n}&kind=thumb&v=${encodeURIComponent(p.built.made || "")}')">${vxChip({ type: "vlog" })}<span class="chip dur">${mmss(p.built.seconds)}</span></div>
      <div class="body"><div class="t clamp">${esc(p.title)}</div><div class="meta">${esc(tr("vid.part", { n: p.n }))}</div></div></a>`).join("")}</div>`;
  }
  if (!phView && !phLoading) loadPhotos();
  const sets = phView?.sets || [];
  if (!sets.length) return phView ? vxEmptyHtml() : loadingHtml(tr("vx.photo"));
  return `<div class="reels vxother">${sets.slice(0, 24).map((x) => `<a class="rcard vxtile" href="#/photos" data-vxphoto="${esc(x.id)}">
    <div class="thumb" style="background-image:url('${phFile(x, x.slides[0])}')">${vxChip({ type: "photo" })}<span class="spill s-${x.storyPosted ? "posted" : x.storyQueued ? "scheduled" : "topost"}">${esc(tr(x.storyPosted ? "st.posted" : x.storyQueued ? "st.scheduled" : "st.topost"))}</span></div>
    <div class="body"><div class="t clamp">${esc(lang === "ja" ? x.styleJa : x.styleEn)} · ${esc(lang === "ja" ? x.themeJa : x.themeEn)}</div><div class="meta">${esc(tr("ph.slides", { n: x.panels }))}</div></div></a>`).join("")}</div>`;
}
function vxEmptyHtml() {
  return `<div class="reels"><div class="empty mascot" style="grid-column:1/-1">${kenji("point")}<b>${esc(tr("vx.none"))}</b>
    <button class="primary" data-vxmake="${vxSel === "all" ? "reel" : vxSel === "long" ? "reel" : vxSel}" data-kind="make">${ico("plus", "sm")}${esc(tr("vx.make"))}</button></div></div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-vxtype]");
  if (t) {
    vxSel = t.dataset.vxtype; try { localStorage.setItem("lc.vx.type", vxSel); } catch { /* private window */ }
    // Long videos and photo posts are not reels: they have no stage, so they show in the grid's place.
    if (["vlog", "photo"].includes(vxSel) && page !== "reels") { page = "reels"; homeFilter = "all"; location.hash = "#/reels"; }
    renderHome(true); return;
  }
  if (e.target.closest?.("[data-vxnew]")) { vxNewOpen = !vxNewOpen; renderHome(true); return; }
  const ph = e.target.closest?.("[data-vxphoto]");
  if (ph) { phSel = ph.dataset.vxphoto; return; }
  const m = e.target.closest?.("[data-vxmake]"); if (!m) return;
  const what = m.dataset.vxmake;
  vxNewOpen = false;
  if (what === "reel" || what === "walk") { autoCut = what === "walk" ? "walk" : "short"; showMaker = true; if (page !== "reels") location.hash = "#/reels"; renderHome(true); return; }
  location.hash = what === "explainer" ? "#/explainer/new" : what === "vlog" ? "#/videos" : "#/photos";
});

/* ---------- Explainers (#/explainer/<slug> | new) ---------- */
var EX = { list: null, loading: false, sel: null, text: "", for: null, res: null, busy: "", sheetAt: 0, sheetSlug: null, view: "video", folder: "", added: null, poll: null };
/* A new script starts from this: every field the format has, a cover and an end that need two library ids. */
var EX_TEMPLATE = {
  slug: "explainer-new", title: "タイトル｜テーマ #Shorts", accent: "#c8321f", snow: false, music: "auto",
  scenes: [
    { kind: "cover", sec: 4, src: "lib:0@0+8", kicker: "解説 · Explained", ja: "見出しは2行まで\n*大事な言葉*に印", en: "The headline in English", big: "1,444m" },
    { kind: "number", sec: 5, kicker: "1 / 2", value: 10, unit: "km", ja: "数字の説明\n*約10km*", en: "What the number means", source: "出典 / where it comes from" },
    { kind: "icons", sec: 5.5, kicker: "2 / 2", ja: "ここに*あるもの*", en: "What is here", items: [{ icon: "tent", ja: "テント", en: "tents" }, { icon: "wifi", ja: "光回線", en: "fibre" }, { icon: "fire", ja: "焚き火", en: "campfire" }] },
    { kind: "end", sec: 4.5, src: "lib:0@0+8", mascot: "tr", ja: "最後のひとこと", en: "The last line", lines: ["検索の言葉 · search words"] },
  ],
  yt: "YouTube の説明文（ハッシュタグは tags に）", ig: "Instagram・Facebook の投稿文", tags: ["キャンプ"],
};
/* The scene kinds and their fields, for the help under the editor (py/studio/explainer.py SCENES is the rule). */
var EX_KINDS = [
  ["cover", "src, kicker?, big?, source?, mascot?"], ["number", "value, unit?, decimals?, source?"], ["tally", "count (1-45), source?"],
  ["checklist", "items: [{ja, en}] 1-4, note?"], ["nogo", "items: [{ja, en}] 1-4, note?"], ["card", "src, label?: {ja, en}"],
  ["route", "from: {ja, en}, to: {ja, en}, via?"], ["pair", "left / right: {ja, en, icon | src}"], ["thermo", "value, unit?, label?, compare?: {value, label}, min?, max?, source?"],
  ["compare", "left / right: {value, ja, en}, vs?, source?"], ["clock", "hours: [{at: \"07:00\", ja, en}] 3-6"], ["bars", "bars: [{value, ja, en, shown?}] 2-5, unit?, source?"],
  ["icons", "items: [{icon, ja, en}] 3-6, note?"], ["steps", "steps: [{ja, en}] 2-4"], ["quote", "ja (the line), en?, by?"], ["end", "src, lines: [..] up to 3, mascot?"],
];
var EX_ICONS = "tent car kotatsu laptop wifi shower fire star snowflake mountain mug sun moon toilet dumbbell parking";
function exLoad(force) {
  if (EX.loading || (EX.list && !force)) return;
  EX.loading = true;
  api("/api/explainers").then((v) => { EX.list = v; }).catch((e) => { EX.list = EX.list || { scripts: [], error: e.message }; })
    .finally(() => { EX.loading = false; if (page === "explainer" && atHome()) renderHome(true); });
}
/** Open one script (or a new one) in the editor. */
function exOpen(sel) {
  if (EX.sel === sel && EX.for === sel) return;
  EX.sel = sel; EX.res = null; EX.view = "video"; EX.sheetAt = 0; EX.sheetSlug = null;
  if (sel === "new") { EX.text = JSON.stringify(EX_TEMPLATE, null, 1); EX.for = sel; return; }
  EX.text = ""; EX.for = null;
  api(`/api/explainers/script?slug=${encodeURIComponent(sel)}`).then((v) => {
    if (EX.sel !== sel) return;
    EX.text = v?.script ? JSON.stringify(v.script, null, 1) : ""; EX.for = sel;
    if (page === "explainer" && atHome()) renderHome(true);
  }).catch((e) => toast(`${ico("alert", "sm")} ${esc(e.message)}`, 5000));
}
/** One row per explainer: the scripts in the library and every explainer the overview has, with its state. */
function exRows() {
  const made = new Map((overview?.reels || []).filter((r) => vxType(r) === "explainer").map((r) => [r.slug, r]));
  const rows = (EX.list?.scripts || []).map((s) => ({ slug: s.slug, title: s.title || s.slug, seconds: s.seconds, r: made.get(s.slug) || null, error: s.error }));
  for (const [slug, r] of made) if (!rows.some((x) => x.slug === slug)) rows.push({ slug, title: r.title || slug, seconds: r.seconds, r });
  return rows;
}
function exState(row) {
  if (!row?.r) return { cls: "draft", text: tr("ex.status.none") };
  const s = reelState(row.r);
  return { cls: s === "topost" && row.r.status === "rendered" ? "review" : s, text: stateLine(row.r, s) };
}
function exParse() {
  try { return { script: JSON.parse(EX.text) }; } catch (e) { return { err: tr("ex.badjson", { e: e.message }) }; }
}
function exPollSheet(slug) {
  clearTimeout(EX.poll);
  EX.poll = setTimeout(async () => {
    await api("/api/explainers").then((v) => { EX.list = v; }).catch(() => {});
    const j = (EX.list?.sheets || []).find((x) => x.slug === `sheet-${slug}`);
    if (j && ["queued", "running"].includes(j.status)) return exPollSheet(slug);
    EX.busy = "";
    if (j?.status === "done") { EX.sheetAt = Date.now(); EX.view = "sheet"; } else if (j) toast(`${ico("alert", "sm")} ${esc((j.lines || []).slice(-1)[0] || tr("ex.previewfail"))}`, 8000);
    if (page === "explainer" && atHome()) renderHome(true);
  }, 2000);
}
/* Typing in the script and the folder box: server/ui/js/23-explainer.js (the editor keeps one script text). */
document.addEventListener("click", async (e) => {
  const sel = e.target.closest?.("[data-exsel]");
  if (sel) { location.hash = `#/explainer/${sel.dataset.exsel}`; return; }
  const v = e.target.closest?.("[data-exview]");
  if (v) { EX.view = v.dataset.exview; renderHome(true); return; }
  const rv = e.target.closest?.("[data-exreview]");
  if (rv) { revFocus = rv.dataset.exreview; location.hash = "#/review"; return; }
  const act = e.target.closest?.("[data-excheck], [data-expreview], [data-exsave], [data-exadd]");
  if (!act || EX.busy) return;
  if (act.dataset.exadd) {
    const path = String(EX.folder || "").trim();
    if (!path) { toast(`${ico("alert", "sm")} ${esc(tr("ex.folder"))}`); return; }
    EX.busy = "add"; renderHome(true);
    try {
      EX.added = await post("/api/explainers/add", { path });
      toast(`${ico("check", "sm")} ${esc(tr("ex.added", { n: EX.added.made.length }))}`, 6000);
      EX.list = null; exLoad(true); await loadOverview().catch(() => {});
    } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    finally { EX.busy = ""; renderHome(true); }
    return;
  }
  const p = exParse();
  if (p.err) { EX.res = { ok: false, errors: [p.err], warnings: [] }; renderHome(true); return; }
  if (act.dataset.excheck) {
    EX.busy = "check"; renderHome(true);
    try { EX.res = await post("/api/explainers/check", { script: p.script }); } catch (err) { EX.res = { ok: false, errors: [err.message], warnings: [] }; }
    finally { EX.busy = ""; renderHome(true); }
    return;
  }
  if (act.dataset.expreview) {
    EX.busy = "preview"; renderHome(true);
    try {
      const j = await post("/api/explainers/preview", { script: p.script });
      EX.res = null; EX.list = { ...(EX.list || {}), sheets: [...(EX.list?.sheets || []).filter((x) => x.slug !== j.slug), j] };
      EX.sheetSlug = p.script.slug;
      exPollSheet(p.script.slug);
    } catch (err) {
      EX.busy = "";
      EX.res = await post("/api/explainers/check", { script: p.script }).catch(() => ({ ok: false, errors: [err.message], warnings: [] }));
    }
    renderHome(true);
    return;
  }
  EX.busy = "save"; renderHome(true);
  try {
    const r = await post("/api/explainers/save", { script: p.script, render: true });
    EX.res = { ok: true, errors: [], warnings: r.warnings || [], seconds: r.seconds, scenes: p.script.scenes?.length };
    toast(`${ico("check", "sm")} ${esc(tr("ex.saved"))}`, 5000);
    EX.list = null; exLoad(true); await loadOverview().catch(() => {});
    if (EX.sel !== r.slug) { EX.for = r.slug; EX.sel = r.slug; window.history.replaceState(null, "", `#/explainer/${r.slug}`); }
  } catch (err) {
    EX.res = await post("/api/explainers/check", { script: p.script }).catch(() => ({ ok: false, errors: [err.message], warnings: [] }));
    if (EX.res.ok) EX.res = { ok: false, errors: [err.message], warnings: EX.res.warnings };
  } finally { EX.busy = ""; renderHome(true); }
});

/* ---------- Results › By type (console pass, 27 Nov 2026; GET /api/perf/insights byType, py/studio/perf.py by_type) ----------
   Reels, explainers, site walks and photo posts side by side: how many went out, the median engaged views and the
   share kept per YouTube Short, the median Instagram plays. A type with no numbers says so ("no data yet"); nothing
   is guessed. One small table on Overview (no long pages). */
function btRows(rows) {
  return (rows || []).map((r) => ({ type: r.type, posted: r.posted || 0, posts: r.posts || 0,
    eng: r.youtube?.engaged ?? null, views: r.youtube?.views ?? null, ytN: r.youtube?.n || 0, kept: r.youtube?.kept ?? null,
    plays: r.instagram?.plays ?? null, igN: r.instagram?.n || 0 }));
}
/** The type with the highest median share kept, when two or more types have one (else null). */
function btBest(rows) {
  const k = rows.filter((r) => r.kept != null);
  return k.length >= 2 ? k.reduce((a, b) => (b.kept > a.kept ? b : a)).type : null;
}
function btHtml() {
  const V = insView;
  if (!V || V.error || !Array.isArray(V.byType)) return "";
  const rows = btRows(V.byType), best = btBest(rows), num = (n) => Number(n).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  const none = `<span class="meta">${esc(tr("bty.none"))}</span>`;
  const cell = (v, n, fmt = num) => (v == null ? none : `<b>${esc(fmt(v))}</b><span class="meta">${esc(tr("bty.med", { n }))}</span>`);
  // BL-241 (30 Nov 2026): on a phone By type folds to its title (681 px of a 2,424 px Results page).
  const bt = `<section class="bytype" aria-labelledby="bt-h"><div class="inshead"><h2 id="bt-h">${esc(tr("bty.h"))}</h2><span class="meta">${esc(tr("bty.note"))}</span></div>
    <div class="bt-wrap"><table class="bt-table"><thead><tr><th scope="col">${esc(tr("bty.type"))}</th><th scope="col">${esc(tr("bty.posted"))}</th><th scope="col">${esc(tr("bty.eng"))}</th><th scope="col">${esc(tr("bty.kept"))}</th><th scope="col">${esc(tr("bty.ig"))}</th></tr></thead>
    <tbody>${rows.map((r) => `<tr class="${r.posted ? "" : "bt-nil"}${best === r.type ? " best" : ""}"><th scope="row">${vxTag(r.type)}</th>
      ${r.posted ? `<td data-l="${esc(tr("bty.posted"))}"><b>${r.posted}</b><span class="meta">${esc(tr("bty.posts", { n: r.posts }))}</span></td>
      <td data-l="${esc(tr("bty.eng"))}">${r.eng == null && r.views != null ? `<span class="meta">${esc(tr("bty.views", { n: num(r.views) }))}</span>` : cell(r.eng, r.ytN)}</td>
      <td data-l="${esc(tr("bty.kept"))}">${cell(r.kept, r.ytN, (v) => `${v} %`)}</td><td data-l="${esc(tr("bty.ig"))}">${cell(r.plays, r.igN)}</td>`
      : `<td colspan="4" class="meta">${esc(tr("bty.nopost"))}</td>`}</tr>`).join("")}</tbody></table></div>
    ${best ? `<p class="meta bt-best">${ico("eye", "sm")} ${esc(tr("bty.best", { t: tr(`vx.${best}`) }))}</p>` : ""}</section>`;
  return matchMedia("(max-width: 700px)").matches ? `<details class="p30-fold"><summary>${esc(tr("bty.h"))}</summary>${bt}</details>` : bt;
}
