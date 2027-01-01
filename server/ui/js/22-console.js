/* ---------- One console for every video type (owner, 27 Nov 2026: "the user should be able to create and see the
   different video type in a single console and how they are doing and posting"). Reels shows every kind together:
   a type filter row (reels, site walks, explainers, long cuts, long videos, photo posts), a type chip and the key
   numbers on each card (YouTube views and the share kept, Instagram plays, from /api/perf/table), the networks it is
   out on as links, and New video (a type picker). Both #/reels and #/explainer open on the wall
   (69-wall.js); one script is #/explainer/<slug>: the scripts on the left, one script on the right; its editor (a storyboard, Read, Captions, Facts & sources, Code) is
   server/ui/js/23-explainer.js. Their review, the daily plan, posting and Results are the reels' own
   (py/studio/explainer.py); approving stays in Review. State is `var` (a render can run before this part loads). ---------- */
var VX_TYPES = ["all", "reel", "walk", "explainer", "long", "vlog", "photo"];
var VX_ICON = { all: "grid", reel: "film", walk: "camera", explainer: "info", long: "list", vlog: "play", photo: "image", app: "phone", picture: "sparkle", filmed: "clapper", drawn: "flower", facts: "list", brought: "download", lapse: "clock", elsewhere: "link" };
var vxSel = (() => { try { const v = localStorage.getItem("lc.vx.type"); return VX_TYPES.includes(v) ? v : "all"; } catch { return "all"; } })();
var vxNewOpen = false, vxPerf = null, vxPerfAt = 0;

/** What kind of video a reel record is: the overview's own word (py/studio/service.py video_type), else from its cut. */
function vxType(r) {
  if (r?.type) return r.type;
  return r?.variant === "site-walk" || r?.variant === "one-take" ? "walk" : r?.variant === "b-explainer" ? "long" : "reel";
}
/* ---------- The type of every post (console pass, 27 Nov 2026; owner: "what type is scheduled is invisible") ----------
   A posting-log row is a photo post when its network is the photo Story or its slug is a photo set's id; otherwise it
   is its reel's type. Posting (Week, Month, List, Sent) shows it. */
var vxMapFor = null, vxMap = new Map();
/** A reel record's type by slug (null when no reel has that slug); the map is rebuilt when the overview changes. */
function vxTypeOf(slug) {
  const R = typeof overview !== "undefined" ? overview?.reels : null;
  if (R !== vxMapFor) { vxMapFor = R; vxMap = new Map((R || []).map((r) => [r.slug, vxType(r)])); }
  return vxMap.get(slug) || null;
}
/** One post's type: "photo" for a photo post (its Story, or a photo set's id), else its reel's (unknown: "reel"). */
function postType(p, typeOf = vxTypeOf) {
  if (/^photo-/.test(p?.network || "") || /^\d{4}-\d{6}-\d{2}-[a-z]+-[a-z]+$/.test(p?.slug || "")) return "photo";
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
  const btn = (t, label, n) => `<button type="button" class="${vxPostSel === t ? "on" : ""}" aria-pressed="${vxPostSel === t}" data-ptype="${t}" title="${esc(label)}">${esc(label)}<span>${n}</span></button>`;
  return `<div class="ptypes" role="toolbar" aria-label="${esc(tr("vx.types"))}">${btn("all", tr("vx.all"), (list || []).length)}${c.map(([t, n]) => btn(t, tr(`vx.${t}`), n)).join("")}${vxPostSel !== "all" && !c.some(([t]) => t === vxPostSel) ? btn(vxPostSel, tr(`vx.${vxPostSel}`), 0) : ""}</div>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-ptype]"); if (!b) return;
  vxPostSel = b.dataset.ptype; postPage = 0; tcListPage = 0; renderHome(true);
});
/* ---------- One navigation for Reels (console pass, 27 Nov 2026) ----------
   Two tab rows said "Explainers", "Long videos" and "Photo posts" twice (a page row and a type row) and a third row of
   states sat lower down. Now: what kind (the type row) and where it stands (the stage row: All, Being made, To review, Approved, Scheduled, Posted). Today, Being made and To review are their own views; the rest filter the grid.
   The type applies on every view. The tools that are not stages (Words, the explainer scripts, the long-video and
   photo pages) are buttons at the end of the type row, so nothing is listed twice. */
var CX_VIEWS = ["reels", "making"];
var CX_STAGES = [["all", "st.all"], ["making", "nav.making", "#/making"], ["review", "sub.review", "#/review"],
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
  return c;
}
function cxStageOn(k) { return page === "reels" ? homeFilter === k || (k === "all" && !CX_STAGES.some(([s]) => s === homeFilter)) : page === k; }
/* A narrow window shows the kinds and the videos; stages, theme, network and grouping are behind Filter, open while one of them is on. */
let cxOpen = false;
const cxFiltered = () => page === "reels" && (homeFilter !== "all" || !!rTheme || !!rNet);
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-cxopen]")) { cxOpen = !cxOpen; renderHome(true); } });
function cxNav() {
  if (!overviewLoaded) return "";
  if (!phView && !phLoading) loadPhotos().then(() => { if (CX_VIEWS.includes(page) && atHome()) renderHome(true); });
  if (!vlogView && !vlogLoading) loadVlogs();
  const R = overview.reels, tc = vxCounts(R, (vlogView?.parts || []).filter((p) => p.built).length, (phView?.sets || []).length);
  if (!tc.all && !tc.vlog && !tc.photo) return "";  // nothing made yet: two rows of zeros sort nothing
  if (uiLevel === "simple" && tc.all <= 3 && !tc.vlog && !tc.photo && (page === "review" || homeFilter === "all") && vxSel === "all") return "";  // up to three reels: all on the page
  // Simple mode shows the kinds this project has (New video makes the others), and no row at all for one kind.
  const kinds = VX_TYPES.filter((t) => uiLevel !== "simple" || tc[t] || vxSel === t);
  const types = kinds.map((t) => `<button role="radio" aria-checked="${vxSel === t}" class="${vxSel === t ? "on" : ""}${tc[t] ? "" : " zero"}" data-vxtype="${t}" style="--p:${mwPart(tc[t], tc.all)}">${ico(VX_ICON[t], "sm")}${esc(tr(`vx.${t}`))}<span class="n">${tc[t] ?? 0}</span></button>`).join("");
  const c = cxCounts(vxSel), other = ["vlog", "photo"].includes(vxSel);
  const stage = ([k, label, href]) => {
    if (href && !ftShown(k)) return "";
    const on = cxStageOn(k), n = c[k] ?? 0, inner = `${esc(tr(label))}<span class="n">${n}</span>`;
    const look = `class="s-${k} ${on ? "on" : ""}${n ? "" : " zero"}" style="--p:${mwPart(n, c.all)}"`;
    return href ? `<a href="${href}" ${look} ${on ? 'aria-current="page"' : ""}>${inner}</a>`
      : `<button type="button" ${look} data-kind="quiet" data-hf="${k}" aria-pressed="${on}">${inner}</button>`;
  };
  const side = ["skip", "draft"].filter((k) => c[k] || (page === "reels" && homeFilter === k)).map((k) => `<button type="button" class="side s-${k}${page === "reels" && homeFilter === k ? " on" : ""}" style="--p:${mwPart(c[k], c.all)}" data-hf="${k}" aria-pressed="${page === "reels" && homeFilter === k}">${esc(tr(STATE_KEY[k]))}<span class="n">${c[k]}</span></button>`).join("");
  const open = cxOpen || cxFiltered();
  return `<nav class="cxnav${open ? " open" : ""}" aria-label="${esc(tr("nav.reels"))}">
    ${kinds.length < 3 && vxSel === "all" ? "" : `<div class="cxrow"><div class="vxtypes" role="radiogroup" aria-label="${esc(tr("vx.types"))}">${types}</div></div>`}
    ${other || cxFiltered() ? "" : `<button type="button" class="btn cx-key" data-cxopen="1" aria-expanded="${open}" data-kind="open">${ico("layers", "sm")}${esc(tr("jn_post.filter"))}</button>`}
    ${other ? "" : `<div class="cxrow stages"><div class="cxstages" role="toolbar" aria-label="${esc(tr("cx.stage"))}">${CX_STAGES.map(stage).join("")}${side ? `<span class="cxgap" aria-hidden="true"></span>${side}` : ""}</div></div>`}</nav>`;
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
      if (x.times != null) y.times = Math.max(y.times || 0, x.times);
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
  api("/api/perf/table?days=365").then((v) => { vxPerf = vxNumbers(v?.rows); if ((page === "reels" || (page === "posting" && postTab === "sent")) && atHome()) renderHome(true); }).catch(() => { vxPerf = vxPerf || {}; });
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
  const nums = [n?.yt ? `<span title="${esc(tr("vx.kepttip"))}">${ico("play", "sm")}${esc(tr("vx.yt", { n: vxNum(n.yt.views) }))}${n.yt.kept != null ? ` · <b>${esc(tr("vx.kept", { n: n.yt.kept }))}</b>` : ""}${n.yt.times ? ` · <b class="vxtimes ${timesTone(n.yt.times)}" title="${esc(tr("t43_tb.timestip"))}">${esc(timesText(n.yt.times))}×</b>` : ""}</span>` : "",
    n?.ig ? `<span>${ico("image", "sm")}${esc(tr("vx.ig", { n: vxNum(n.ig.plays) }))}</span>` : ""].filter(Boolean);
  if (!nums.length && !out.length) return "";
  return `<div class="vxnum meta">${nums.join("")}${out.length ? `<span class="vxlinks" aria-label="${esc(tr("vx.outon"))}">${out.map((k) => `<a href="${escUrl(st[k].url)}" target="_blank" rel="noopener" aria-label="${esc(NET_NAME[k] || k)}" title="${esc(NET_NAME[k] || k)}">${netLogo(k, "xs")}</a>`).join("")}</span>` : ""}</div>`;
}
/** New video: what to make, in plain words. Reel and site walk open Make reels with that cut; the rest open their page. */
function vxNewHtml() {
  if (!vxNewOpen) return "";
  if (!phView && !phLoading) loadPhotos().then(() => { if (page === "reels" && vxNewOpen && phView.sets.length) renderHome(true); });
  return `<section class="vxnew panel" aria-label="${esc(tr("vx.newh"))}"><h3>${esc(tr("vx.newh"))}</h3><div class="vxnew-grid">${["reel", "walk", "explainer", "vlog", "photo", "app"].map((t) =>
    `<button class="vxpick vx-${t}" data-vxmake="${t}">${rdKind(t)}<b>${ico(VX_ICON[t], "sm")}${esc(tr(`vx.one.${t}`))}</b><span class="meta">${esc(tr(`vx.new.${t}`))}</span></button>`).join("")}</div></section>`;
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
  location.hash = what === "explainer" ? "#/explainer/new" : what === "vlog" ? "#/videos" : what === "app" ? "#/product" : "#/photos";
});

/* ---------- Explainers (#/explainer/<slug> | new) ---------- */
var EX = { list: null, loading: false, sel: null, text: "", for: null, res: null, busy: "", sheetAt: 0, sheetSlug: null, view: "video", folder: "", added: null, poll: null };
/* A new script starts from this, in the page's language: it passes the check as it stands, so the first press of
   Save & render makes a film; every line says what to write in its place. */
var EX_TEMPLATES = {
  en: {
    slug: "my-explainer", title: "How it works #Shorts", accent: "#c8321f", music: "auto",
    scenes: [
      { kind: "cover", sec: 4, kicker: "How it works", ja: "Say the *one thing*\nthey will learn", en: "" },
      { kind: "steps", sec: 6, kicker: "The steps", ja: "How it *works*", en: "", steps: [{ ja: "First, this", en: "" }, { ja: "Then this", en: "" }, { ja: "And it is done", en: "" }] },
      { kind: "myth", sec: 6, kicker: "Good to know", ja: "What people *get wrong*", en: "", myth: { ja: "What people think", en: "" }, fact: { ja: "What is *true*", en: "" } },
      { kind: "end", sec: 4.5, ja: "Try it *today*", en: "", lines: ["Your name or link"] },
    ],
    yt: "What this video explains, in two or three sentences.", ig: "What this video explains, in one or two lines.", tags: ["howto"],
  },
  ja: {
    slug: "my-explainer", title: "使い方がわかる #Shorts", accent: "#c8321f", music: "auto",
    scenes: [
      { kind: "cover", sec: 4, kicker: "使い方", ja: "伝えたいことを\n*ひとつだけ*", en: "" },
      { kind: "steps", sec: 6, kicker: "手順", ja: "*使い方*の流れ", en: "", steps: [{ ja: "はじめにすること", en: "" }, { ja: "次にすること", en: "" }, { ja: "これで完了", en: "" }] },
      { kind: "myth", sec: 6, kicker: "知っておきたいこと", ja: "よくある*誤解*", en: "", myth: { ja: "よくある思い込み", en: "" }, fact: { ja: "*ほんとう*のこと", en: "" } },
      { kind: "end", sec: 4.5, ja: "*今日*から\nためしてみて", en: "", lines: ["お店やサービスの名前"] },
    ],
    yt: "この動画で説明することを、2〜3文で書きます。", ig: "この動画で説明することを、1〜2行で書きます。", tags: ["使い方"],
  },
};
/** The script a new explainer opens with; for an app (App videos), its own pictures stand between the cover and the end. */
function exStart(kit) {
  const s = exStartFor(kit);
  return { ...s, slug: exFree(s.slug) };
}
/** A name no explainer here has yet: a new script never replaces one that is there. */
function exFree(slug) {
  const has = new Set((EX.list?.scripts || []).map((x) => x.slug)), base = String(slug || "my-explainer");
  let name = base;
  for (let n = 2; has.has(name); n += 1) name = `${base.slice(0, 56).replace(/-+$/, "")}-${n}`;
  return name;
}
function exStartFor(kit) {
  const t = EX_TEMPLATES[lang === "ja" ? "ja" : "en"];
  if (!kit) return t;
  const ref = (s) => `app:${kit.name}/${s.id}`, pics = (kit.screens || []).filter((s) => s.after), name = kit.app?.name || "", [cover, , , end] = t.scenes;
  const steps = (pics.length > 1 ? pics.slice(1, 5) : pics).map((s, i) => ({ kind: "screen", sec: 4.5, src: ref(s), kicker: `${i + 1}`, ja: s.caption || tr("pv_a.exline"), en: "" }));
  const accent = kit.brand?.colors?.primary && steps.length ? kit.brand.colors.background || t.accent : t.accent;
  return { ...t, slug: `${kit.name}-explained`.slice(0, 60), title: `${name}: ${t.title}`.slice(0, 100), accent,
    scenes: [{ ...cover, ...(pics[0] ? { src: ref(pics[0]) } : {}) }, ...steps, ...(steps.length < 2 ? [t.scenes[1]] : []), { ...end, lines: name ? [name] : [] }] };
}
/* The scene kinds and their fields, for the help under the editor (py/studio/explainer.py SCENES is the rule). */
var EX_KINDS = [
  ["cover", "src?, kicker?, big?, source?, mascot?"], ["number", "value, unit?, decimals?, source?"], ["tally", "count (1-45), source?"],
  ["checklist", "items: [{ja, en}] 1-4, note?"], ["nogo", "items: [{ja, en}] 1-4, note?"], ["card", "src, label?: {ja, en}"],
  ["route", "from: {ja, en}, to: {ja, en}, via?"], ["pair", "left / right: {ja, en, icon | src}"], ["thermo", "value, unit?, label?, compare?: {value, label}, min?, max?, source?"],
  ["compare", "left / right: {value, ja, en}, vs?, source?"], ["clock", "hours: [{at: \"07:00\", ja, en}] 3-6"], ["bars", "bars: [{value, ja, en, shown?}] 2-5, unit?, source?"],
  ["icons", "items: [{icon, ja, en}] 3-6, note?"], ["steps", "steps: [{ja, en}] 2-4"], ["quote", "ja (the line), en?, by?"], ["end", "src?, lines: [..] up to 3, mascot?"],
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
  EX.sel = sel; EX.at = {}; EX.res = null; EX.view = "video"; EX.sheetAt = 0; EX.sheetSlug = null;  // at: this opening, so an answer that comes late knows whether its script is still on the page
  EX.start = sel === "new" && !EX.app;  // a new script starts from a question (js/68-pull.js); an app's has its own pictures already
  if (sel === "new") { EX.text = JSON.stringify(exStart(EX.app), null, 1); EX.app = null; EX.for = sel; return; }
  EX.text = ""; EX.for = null; EX.fail = "";
  api(`/api/explainers/script?slug=${encodeURIComponent(sel)}`).then((v) => {
    if (EX.sel !== sel) return;
    EX.text = v?.script ? JSON.stringify(v.script, null, 1) : ""; EX.for = sel;
    if (page === "explainer" && atHome()) renderHome(true);
  }).catch((e) => { if (EX.sel !== sel) return; EX.fail = e.message || "?"; if (page === "explainer" && atHome()) renderHome(true); });
}
/** The script that could not be read, asked for once more. */
/* "New script" while a new one is still being saved: the page is on #/explainer/new already, so the press did nothing, the
   person typed over the old words, and the save that came back took them away (29 Dec 2026). */
document.addEventListener("click", (e) => {
  if (!e.target.closest?.('[data-exsel="new"]') || EX.sel !== "new" || EX.busy !== "save") return;
  EX.sel = null; exOpen("new"); renderHome(true);
}, true);
function exAgain() { const sel = EX.sel; EX.sel = null; apiNow(); exOpen(sel); }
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
  const gone = e.target.closest?.("[data-exdiscard]");
  if (gone) {
    gone.disabled = true;
    try {
      const v = await post("/api/explainers/discard", { slug: gone.dataset.exdiscard });
      EX.back = v.script; EX.sel = null; EX.list = null; exLoad(true); await loadOverview().catch(() => {});
      EX.wall = true; window.history.replaceState(null, "", "#/explainer"); renderHome(true);
      toast(`${ico("check", "sm")} ${esc(tr("exe.discarded", { n: v.script.title || v.slug }))} <button type="button" class="linkbtn" data-exback="1">${esc(tr("ln.undo"))}</button>`, 12000);
    } catch (err) { gone.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (e.target.closest?.("[data-exback]") && EX.back) {
    const script = EX.back; EX.back = null;
    try { const v = await post("/api/explainers/save", { script }); EX.list = null; exLoad(true); await loadOverview().catch(() => {}); location.hash = `#/explainer/${v.slug}`; renderHome(true); }
    catch (err) { EX.back = script; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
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
  const at = EX.at, still = () => EX.at === at;  // another script opened meanwhile keeps its place: the save that came back put the old one over it, and the new words were gone (29 Dec 2026)
  const fresh = EX.sel === "new", free = fresh ? exFree(p.script.slug) : p.script.slug;
  if (free !== p.script.slug) { p.script.slug = free; exCommit(p.script, false); }  // the editor keeps the name it was saved under: the next save wrote over the other script
  EX.busy = "save"; renderHome(true);
  try {
    const r = await post("/api/explainers/save", { script: p.script, render: true, replace: !fresh });
    if (still()) EX.res = { ok: true, errors: [], warnings: r.warnings || [], warningsJa: r.warningsJa, seconds: r.seconds, scenes: p.script.scenes?.length };
    toast(`${ico("check", "sm")} ${esc(tr(r.unapproved ? "ex.savedagain" : "ex.saved"))}`, r.unapproved ? 9000 : 5000);
    EX.list = null; exLoad(true); await loadOverview().catch(() => {});
    if (still() && EX.sel !== r.slug) { EX.for = r.slug; EX.sel = r.slug; window.history.replaceState(null, "", `#/explainer/${r.slug}`); }
  } catch (err) {
    const res = await post("/api/explainers/check", { script: p.script }).catch(() => ({ ok: false, errors: [err.message], warnings: [] }));
    if (still()) EX.res = res.ok ? { ok: false, errors: [err.message], warnings: res.warnings, warningsJa: res.warningsJa } : res;
    else toast(`${ico("alert", "sm")} ${esc(p.script.title || p.script.slug)}: ${esc(err.message)}`, 8000);
  } finally { EX.busy = ""; renderHome(true); }
});

/* ---------- Learn › By type (console pass, 27 Nov 2026; GET /api/perf/insights byType, py/studio/perf.py by_type) ----------
   Reels, explainers, site walks and photo posts side by side: how many went out, the median engaged views and the
   share kept per YouTube Short, the median Instagram plays. A type with no numbers says so ("no data yet"); nothing
   is guessed. One small table on Overview (no long pages). */
function btRows(rows) {
  return (rows || []).map((r) => ({ type: r.type, posted: r.posted || 0, posts: r.posts || 0,
    eng: r.youtube?.engaged ?? null, views: r.youtube?.views ?? null, ytN: r.youtube?.n || 0, kept: r.youtube?.kept ?? null,
    plays: r.instagram?.plays ?? null, igN: r.instagram?.n || 0, ...(r.facebook ? { fb: r.facebook.plays, fbN: r.facebook.n } : {}),
    ...(r.youtube?.engagedN != null ? { engN: r.youtube.engagedN } : {}), ...(r.next ? { next: r.next } : {}), ...(r.forms?.length ? { forms: btRows(r.forms) } : {}) }));
}
/** The type with the highest median share kept, among types with ten Shorts or more, when two or more have that many
    (else null). 15 Dec 2026: "Most kept: Site walks" rested on four Shorts. */
function btBest(rows) {
  const k = rows.filter((r) => r.kept != null && r.ytN >= 10);
  return k.length >= 2 ? k.reduce((a, b) => (b.kept > a.kept ? b : a)).type : null;
}
function btHtml() {
  const V = insView;
  if (!V || V.error || !Array.isArray(V.byType)) return "";
  const out = (V.outsideTypes || []).map((r) => ({ type: r.kind === "timelapse" ? "lapse" : "elsewhere", posted: r.n, posts: r.n, eng: r.engaged ?? null, views: r.median, ytN: r.engagedN ?? r.n, kept: r.kept ?? null, plays: null, igN: 0, out: true }));
  const rows = [...btRows(V.byType), ...out].sort((a, b) => (b.eng ?? -1) - (a.eng ?? -1)), best = btBest(rows), num = (n) => Number(n).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  const none = `<span class="meta" title="${esc(tr("bty.none"))}">–</span>`;
  // Explainers stand above the ways they are made (31 Dec 2026): a filmed story and a film of facts are not one thing.
  const all = rows.flatMap((r) => [r, ...(r.forms || []).map((f) => ({ ...f, sub: true }))]), fb = all.some((r) => r.fb != null);
  const most = (f) => Math.max(1, ...all.map((r) => r[f] || 0));
  // Under five videos a median says little: the number stays, greyed, with how many it rests on.
  const cell = (v, n, top, net, fmt = num) => (v == null ? none : `<span class="bt-bar${n < 5 ? " few" : ""}" style="--kc:${vzCol(net)}" title="${esc(tr("bty.med", { n }))}">${meterHtml(v, top)}<b>${esc(fmt(v))}</b>${n < 5 ? `<small>${esc(tr("bty.few", { n }))}</small>` : ""}</span>`);
  const ahead = (r) => (r.next ? `<span class="bt-next">${ico("cal", "sm")}${esc(tr("bty.next", { n: r.next.n, d: new Date(r.next.at).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short", timeZone: audTz() }) }))}</span>` : "");
  // BL-241 (30 Nov 2026): on a phone By type folds to its title (681 px of a 2,424 px Results page).
  const bt = `<section class="bytype" aria-labelledby="bt-h"><div class="inshead"><h2 id="bt-h">${esc(tr("bty.h"))} ${why("bty.note")}</h2><span class="grow"></span>${vzSwitch()}</div>
    ${!vzTable() ? hxTypes(rows, { best, ahead }) : `<div class="bt-wrap"><table class="bt-table"><thead><tr><th scope="col">${esc(tr("bty.type"))}</th><th scope="col">${esc(tr("bty.posted"))}</th><th scope="col">${esc(tr("bty.eng"))}</th><th scope="col">${esc(tr("bty.kept"))}</th><th scope="col">${esc(tr("bty.ig"))}</th>${fb ? `<th scope="col">${esc(tr("bty.fb"))}</th>` : ""}</tr></thead>
    <tbody>${all.map((r) => `<tr class="${r.posted ? "" : "bt-nil"}${best === r.type ? " best" : ""}${r.sub ? " bt-sub" : ""}"><th scope="row">${vzKindPic(r.type)}${vxTag(r.type)}${ahead(r)}</th>
      ${r.posted ? `<td data-l="${esc(tr("bty.posted"))}"><b title="${esc(r.out ? tr("t43_bt.out") : tr("bty.posts", { n: r.posts }))}">${r.posted}</b></td>
      <td data-l="${esc(tr("bty.eng"))}">${r.eng == null && r.views != null ? `<span class="meta">${esc(tr("bty.views", { n: num(r.views) }))}${r.ytN < 5 ? ` · ${esc(tr("bty.few", { n: r.ytN }))}` : ""}</span>` : cell(r.eng, r.engN ?? r.ytN, most("eng"), "youtube")}</td>
      <td data-l="${esc(tr("bty.kept"))}">${cell(r.kept, r.engN ?? r.ytN, 100, "youtube", (v) => `${v}%`)}</td><td data-l="${esc(tr("bty.ig"))}">${cell(r.plays, r.igN, most("plays"), "instagram")}</td>${fb ? `<td data-l="${esc(tr("bty.fb"))}">${cell(r.fb, r.fbN, most("fb"), "facebook")}</td>` : ""}`
      : `<td colspan="${fb ? 5 : 4}" class="meta">${esc(tr("bty.nopost"))}</td>`}</tr>`).join("")}</tbody></table></div>`}
    ${best && vzTable() ? `<p class="meta bt-best">${ico("eye", "sm")} ${esc(tr("bty.best", { t: tr(`vx.${best}`) }))}</p>` : ""}</section>`;
  return matchMedia("(max-width: 700px)").matches ? `<details class="p30-fold"><summary>${esc(tr("bty.h"))}</summary>${bt}</details>` : bt;
}
