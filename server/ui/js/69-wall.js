/* ---------- The wall: every video you have, and how to find one (29 Dec 2026) ----------
   The owner, with 480 videos: "imagine users who have lots of videos to make. how to find videos?" Make › Videos opened
   on one black player beside a list without a search box, and Explainers on an empty form. Both pages now open on the
   same wall of pictures:
     find      one search box ("/"), over titles, the words in the video, themes and names; every word has to be there
     sort out  a tab per stage with its number, kinds, theme, network, order; what is switched on stands there to take off
     look      the mouse over a picture runs through the video; a click plays it beside the wall, the arrows go on
     move on   one key for the tab you are on: review these, make these, plan these
   What is chosen is in the address, so Back, a reload and a bookmark come back to the same wall.
   The wall draws the first tiles and adds more while you scroll. Styles css/40-wall.css, words wl.*. */
Object.assign(I18N.en, {
  "wl.find": "Find a video: a word, a theme, a name", "wl.clear": "Clear", "wl.clearall": "Clear all", "wl.n": "{n} videos", "wl.n1": "1 video", "wl.of": "{n} of {all}",
  "wl.allkinds": "Every kind", "wl.sort": "Order", "wl.s.new": "Latest", "wl.s.old": "Oldest", "wl.s.views": "Most watched", "wl.s.long": "Longest", "wl.s.short": "Shortest", "wl.s.title": "Title",
  "wl.v.wall": "Small pictures", "wl.v.big": "Large pictures", "wl.close": "Close (Esc)", "wl.more": "More", "wl.none": "Nothing here yet", "wl.nomatch": "No video matches “{q}”", "wl.nofilter": "No video matches these choices",
  "wl.idea": "Make a video about it", "wl.go.review": "Review {n}, one by one", "wl.go.draft": "Make {n} of them", "wl.go.draft1": "Make it", "wl.go.making": "See the queue", "wl.go.ready": "Plan when they go out", "wl.go.scheduled": "Open the week", "wl.go.posted": "See what people watched",
  "wl.queued": "{n} videos are in the queue.", "wl.notqueued": "{n} could not start: {why}", "wl.keys": "Arrows move, Space plays, Enter opens, / finds.", "wl.openscript": "Open the script", "wl.back": "All explainers", "exe.anytopic": "Every topic",
});
Object.assign(I18N.ja, {
  "wl.find": "動画を探す：言葉、テーマ、名前", "wl.clear": "消す", "wl.clearall": "すべて外す", "wl.n": "{n}本", "wl.n1": "1本", "wl.of": "{all}本中{n}本",
  "wl.allkinds": "すべての種類", "wl.sort": "並び順", "wl.s.new": "新しい順", "wl.s.old": "古い順", "wl.s.views": "よく見られた順", "wl.s.long": "長い順", "wl.s.short": "短い順", "wl.s.title": "題名",
  "wl.v.wall": "小さい画像", "wl.v.big": "大きい画像", "wl.close": "閉じる（Esc）", "wl.more": "その他", "wl.none": "ここにはまだありません", "wl.nomatch": "「{q}」に合う動画はありません", "wl.nofilter": "この条件に合う動画はありません",
  "wl.idea": "これを動画にする", "wl.go.review": "{n}本を順に確認する", "wl.go.draft": "{n}本を作る", "wl.go.draft1": "作る", "wl.go.making": "制作の列を見る", "wl.go.ready": "投稿の日を決める", "wl.go.scheduled": "今週の予定を開く", "wl.go.posted": "見られ方を見る",
  "wl.queued": "{n}本が制作の列に入りました。", "wl.notqueued": "{n}本は始められませんでした：{why}", "wl.keys": "矢印で移動、スペースで再生、Enterで開く、/ で検索。", "wl.openscript": "台本を開く", "wl.back": "解説動画の一覧", "exe.anytopic": "すべてのテーマ",
});

/* The tabs, in the order a video moves; set aside and the built-in ones last, and only when there are any. */
const WL_STAGES = [["all", "st.all"], ["draft", "st.draft"], ["making", "nav.making"], ["review", "sub.review"], ["ready", "cx.ready"], ["scheduled", "st.scheduled"], ["posted", "st.posted"], ["skip", "st.skip"], ["house", "st.house"]];
const WL_KINDS = ["all", "reel", "walk", "explainer", "long"], WL_SORTS = ["new", "old", "views", "long", "short", "title"], WL_STEP = 72, WL_MAKE = 10;
const WL = { q: "", sort: "new", sel: "", n: WL_STEP, list: [], hay: new Map(), top: {}, ink: null, go: false, busy: false };
const wlOnEx = () => page === "explainer";
const wlView = () => { const v = lsGet("lc.reels.view", "wall"); return v === "big" ? "big" : v === "desk" ? "desk" : "wall"; };

/* ---- Finding ---- */
/** The same letters however they were typed: full or half width, capitals, katakana or hiragana. */
const wlNorm = (s) => String(s ?? "").normalize("NFKC").toLowerCase().replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
const wlTerms = (q = WL.q) => wlNorm(q).split(/\s+/).filter(Boolean);
function wlHay(r) {
  const parts = [r.title, r.hookText, r.slug, themes?.[r.theme]?.title, r.theme, r.music, tr(`vx.${vxType(r)}`), r.words].filter(Boolean).join(" "), was = WL.hay.get(r.slug);
  if (was?.from === parts) return was.text;
  const text = wlNorm(parts); WL.hay.set(r.slug, { from: parts, text });
  return text;
}
const wlHit = (r, terms) => terms.every((t) => wlHay(r).includes(t));
/** A title with the words looked for marked in it. A title whose letters change length in wlNorm is left as it is. */
function wlMark(title) {
  const terms = wlTerms(), low = wlNorm(title);
  if (!terms.length || low.length !== title.length) return esc(title);
  const on = new Array(title.length).fill(false);
  for (const t of terms) for (let i = low.indexOf(t); i >= 0; i = low.indexOf(t, i + 1)) on.fill(true, i, i + t.length);
  let out = "", open = false;
  [...title].reduce((i, ch) => { if (on[i] !== open) { out += open ? "</mark>" : "<mark>"; open = on[i]; } out += esc(ch); return i + ch.length; }, 0);
  return out + (open ? "</mark>" : "");
}
/** Every video this page is about, before a tab or a filter: the explainer page has its scripts that were never made too. */
function wlPool() {
  if (!wlOnEx()) return vxFilter(overview.reels, vxSel);
  const words = new Map((EX.list?.scripts || []).map((s) => [s.slug, s.words]));
  return exRows().map((x) => ({ ...(x.r || { slug: x.slug, title: x.title, type: "explainer", seconds: x.seconds || 0, rendered: false, status: "draft" }), words: words.get(x.slug) || "" }));
}
/** Made and waiting for a yes, by the rule Review itself counts with. A booked video that was made again waits too: the wall
    said "To review 0" and "Scheduled" for it, while nothing said it still needed a yes (30 Dec 2026). */
const wlWaits = (r) => waitsForReview(r, { busy: busyJob(r), shelved: isShelved(postsOf(r.slug)) });
const wlKeep = (r, stage) => (stage === "house" ? !!r.house : !r.house && (stage === "review" ? wlWaits(r) : cxKeep(r, stage)));
const wlFilter = (list) => { const terms = wlTerms(); return list.filter((r) => reelPicked(r) && wlHit(r, terms)); };
/** The moment a video belongs to on this tab: when it goes out, when it went out, else when it was made. */
function wlWhen(r, stage = homeFilter) {
  if (stage !== "scheduled" && stage !== "posted") return madeAt(r) * 1000;
  const at = Object.values(postState(r.slug)).filter((p) => (stage === "posted" ? p.status === "posted" : p.status !== "posted") && p.at).map((p) => Date.parse(p.at)).sort((a, b) => a - b);
  return (stage === "posted" ? at.pop() : at[0]) || 0;
}
const wlViews = (r) => { const n = vxPerf?.[r.slug]; return (n?.yt?.views || 0) + (n?.ig?.plays || 0); };
function wlSorted(list, stage = homeFilter) {
  const by = WL.sort, at = new Map(list.map((r) => [r, wlWhen(r, stage)])), dir = stage === "scheduled" ? 1 : -1;  // booked: the next one to go out first
  const line = (r) => (r.job?.status === "running" ? 0 : r.job?.position || 999);
  const time = (a, b) => (stage === "making" ? line(a) - line(b) : 0) || dir * (at.get(a) - at.get(b)) || (a.job?.position ?? 0) - (b.job?.position ?? 0);  // the queue in the order it is made
  const f = { new: time, old: (a, b) => -time(a, b), views: (a, b) => wlViews(b) - wlViews(a) || time(a, b), long: (a, b) => (b.seconds || 0) - (a.seconds || 0), short: (a, b) => (a.seconds || 0) - (b.seconds || 0), title: (a, b) => vxTitle(a).localeCompare(vxTitle(b), lang === "ja" ? "ja" : "en") }[by];
  return [...list].sort(f);
}

/* ---- Drawing ---- */
function wlDay(r) {
  if (homeFilter === "making") return r.job?.status === "running" ? "mnow" : "mnext";
  if (homeFilter !== "scheduled" && homeFilter !== "posted") return weekKey(r);
  const at = wlWhen(r); return at ? `d${wallOf(at).slice(0, 10)}` : "wnone";
}
/** What the tile's own key does: the one next step of a video in that stage. */
function wlAct(r) {
  const s = wlWaits(r) ? "review" : stageOf(r), ex = vxType(r) === "explainer", k = (attr, icon, key, kind) => `<button type="button" tabindex="-1" ${attr} data-kind="${kind}">${ico(icon, "sm")}${esc(tr(key))}</button>`;
  if (busyJob(r)) return "";
  if (s === "review") return k(`data-wlgo="#/review/${esc(r.slug)}"`, "eye", "act.reviewone", "open");
  if (s === "draft") return k(`data-render="${esc(r.slug)}"`, "clapper", "act.makeit", "make");
  return k(`data-wlgo="#/${ex ? "explainer" : "reel"}/${esc(r.slug)}"`, ex ? "type" : "film", "act.open", "open");
}
/** Where it is, in one line under the picture: its turn in the queue, a yes that is missing, or the day it goes out. */
function wlSay(r, s = reelState(r)) {
  const j = r.job, day = s === "scheduled" ? stateLine(r, s) : "";
  if (s === "making") return j?.status === "queued" ? `${tr("rr.turn", { n: j.position || "…" })}${psClockAt(j) ? ` · ${psClockAt(j)}` : ""}` : psClockAt(j) ? tr("rr.readyat", { t: psClockAt(j) }) : stateLine(r, s);
  if (wlWaits(r)) return day ? tr("rr.yesfor", { d: day }) : stateLine(r, "topost");
  return s === "topost" && r.status === "approved" ? tr(postsLoaded ? "rr.notbooked" : "cx.ready") : stateLine(r, s);
}
function wlTile(r, i, flag) {
  const s = reelState(r), st = wlWaits(r) ? "review" : stageOf(r), say = wlSay(r, s), on = r.slug === WL.sel, vid = busyJob(r) ? "" : reelVid(r), title = vxTitle(r), views = wlViews(r), kind = vxType(r), failed = r.job?.status === "error";
  const pic = r.hook ? `<img src="${thumb(r.hook, wlView() === "big" ? 480 : 300)}&v=${r.updated || 0}" alt="" loading="lazy" decoding="async">` : `<span class="wl-blank" lang="ja">${esc(title)}</span>`;
  return `<li class="wl-t st-${st}${on ? " on" : ""}" data-wl="${esc(r.slug)}" style="--i:${Math.min(i, 30)}">
    <button type="button" class="wl-pic" data-wlsel="${esc(r.slug)}"${vid ? ` data-vid="${esc(vid)}"` : ""} data-fwjob="${esc(r.slug)}" tabindex="${on || (i === 0 && !WL.list.includes(WL.sel)) ? 0 : -1}" ${on ? 'aria-current="true"' : ""} aria-label="${esc(`${title} · ${say}`)}">${pic}
      ${flag ? `<span class="wl-flag">${esc(flag)}</span>` : ""}${kind !== "reel" && !wlOnEx() && vxSel === "all" ? `<span class="wl-kind" title="${esc(tr(`vx.one.${kind}`))}">${ico(VX_ICON[kind], "sm")}</span>` : ""}${needsConsent(r) ? `<span class="wl-warn" title="${esc(tr("card.consenttip"))}">${ico("user", "sm")}</span>` : ""}
      ${s === "making" ? `<span class="wl-job"><span class="sbar"><i class="live-bar" style="width:${r.job?.pct || 0}%"></i></span></span>` : failed ? `<span class="wl-warn" title="${esc(plainFail((r.job.lines || []).slice(-1)[0]))}">${ico("alert", "sm")}</span>` : ""}</button>
    <span class="wl-acts">${wlAct(r)}<button type="button" class="icon" tabindex="-1" data-wlmenu="${esc(r.slug)}" title="${esc(tr("wl.more"))}" aria-label="${esc(tr("wl.more"))}" data-kind="open">…</button></span>
    <b class="wl-name" lang="ja" title="${esc(title)}">${wlMark(title)}</b>
    <span class="wl-meta"><i class="dot s-${st}"></i><span>${esc(st === "posted" && views ? tr("vx.yt", { n: vxNum(views) }).replace(/^YouTube\s*/, "") : say)}</span><span class="wl-sec">${Math.round(r.seconds || 0)}s</span></span></li>`;
}
function wlTiles(from = 0) {
  const list = WL.list.slice(0, WL.n), dated = WL.sort === "new" || WL.sort === "old", c = new Map();
  if (dated) for (const s of WL.days) c.set(s, (c.get(s) || 0) + 1);
  const at = new Map(WL.pool.map((r) => [r.slug, r]));
  return list.slice(from).map((slug, k) => { const i = from + k, d = WL.days[i]; return wlTile(at.get(slug), i - from, dated && (i === 0 || WL.days[i - 1] !== d) ? (d === "mnow" ? tr("q.running") : `${d === "mnext" ? tr("rr.next") : weekLabel(d)} ${c.get(d)}`) : ""); }).join("");
}
/* The stages that need no list of posts. The others wait for it: "Approved 383, Scheduled 0" stood here for a second. */
const WL_KNOWN = new Set(["all", "draft", "making", "review", "house"]);
function wlTabsHtml() {
  const c = Object.fromEntries(WL_STAGES.map(([k]) => [k, WL.found.filter((r) => wlKeep(r, k)).length])), any = (k) => WL.pool.some((r) => wlKeep(r, k));
  const tabs = WL_STAGES.filter(([k]) => k === homeFilter || !["skip", "house"].includes(k) || any(k));
  return `${tabs.map(([k, l]) => `<button type="button" role="tab" id="wlt-${k}" aria-controls="wlWall" aria-selected="${homeFilter === k}" tabindex="${homeFilter === k ? 0 : -1}" class="${homeFilter === k ? "on" : ""}${c[k] ? "" : " zero"} s-${k}" data-wlstage="${k}">${esc(tr(l))}<span class="n">${postsLoaded || WL_KNOWN.has(k) ? c[k] : "…"}</span></button>`).join("")}<i class="wl-ink" aria-hidden="true"></i>`;
}
function wlNextHtml() {
  const n = WL.list.length, link = (href, icon, key, v) => `<a class="btn primary" href="${href}" data-kind="open">${ico(icon, "sm")}${esc(tr(key, v))}</a>`;
  const waits = WL.found.filter((r) => wlKeep(r, "review")).length;
  if (homeFilter === "review" ? n : homeFilter === "all" && waits) return link("#/review", "eye", "wl.go.review", { n: waits });
  if (!n) return "";
  if (homeFilter === "draft") return `<button type="button" class="primary" data-wlmake="1" ${WL.busy ? "disabled" : ""} data-kind="make">${WL.busy ? '<span class="spin sm"></span>' : ico("clapper", "sm")}${esc(tr(n === 1 ? "wl.go.draft1" : "wl.go.draft", { n: Math.min(n, WL_MAKE) }))}</button>`;
  const to = { making: ["#/making", "clapper"], ready: ["#/posting", "cal"], scheduled: ["#/posting", "cal"], posted: ["#/results", "wave"] }[homeFilter];
  return to ? link(to[0], to[1], `wl.go.${homeFilter}`) : "";
}
/** What is switched on, each with its own way off. */
function wlOnHtml() {
  const x = (k, text) => `<button type="button" class="wl-chip" data-wloff="${k}" aria-label="${esc(`${tr("wl.clear")}: ${text}`)}">${esc(text)}${ico("x", "sm")}</button>`;
  const on = [WL.q.trim() ? x("q", `“${WL.q.trim()}”`) : "", !wlOnEx() && vxSel !== "all" ? x("kind", tr(`vx.${vxSel}`)) : "", rTheme ? x("theme", themes?.[rTheme]?.title || rTheme) : "", rNet ? x("net", NET_NAME[rNet] || rNet) : ""].filter(Boolean);
  const n = WL.list.length, all = WL.pool.filter((r) => wlKeep(r, homeFilter)).length;
  return `<span class="wl-count" role="status">${esc(n === all ? tr(n === 1 ? "wl.n1" : "wl.n", { n }) : tr("wl.of", { n, all }))}</span>${on.join("")}${on.length > 1 ? `<button type="button" class="linkbtn" data-wloff="all">${esc(tr("wl.clearall"))}</button>` : ""}`;
}
function wlEmptyHtml() {
  const q = WL.q.trim(), filtered = q || rTheme || rNet || (!wlOnEx() && vxSel !== "all");
  return `<div class="empty mascot">${kenji("point")}<b>${esc(q ? tr("wl.nomatch", { q }) : tr(filtered ? "wl.nofilter" : "wl.none"))}</b><span class="row wrap">${filtered ? `<button type="button" data-wloff="all" data-kind="open">${ico("x", "sm")}${esc(tr("wl.clearall"))}</button>` : homeFilter !== "all" ? `<button type="button" data-wlstage="all" data-kind="open">${esc(tr("st.all"))}</button>` : ""}${q ? `<button type="button" class="primary" data-wlidea="1" data-kind="make">${ico("bulb", "sm")}${esc(tr("wl.idea"))}</button>` : page === "explainer" && !filtered && homeFilter === "all" ? `<a class="btn primary" href="#/explainer/new" data-kind="make">${ico("plus", "sm")}${esc(tr("ex.new"))}</a>` : ""}</span></div>`;
}
/** Approved and booked nowhere: why, in one sentence, and the days it could take. Nothing said so (30 Dec 2026). */
function wlWhyHtml(r) {
  if (r.house || r.status !== "approved" || reelState(r) !== "topost" || !postsLoaded) return "";
  tcStalled(); if (!autoView) rvFresh();
  if ((!autoView || !tcReach) && (WL.waits || 0) < 12) {  // two reads the page may not have made yet: the line comes in when they are here, without touching the video
    WL.waits = (WL.waits || 0) + 1; setTimeout(() => { const el = document.querySelector(`.wl-why[data-for="${CSS.escape(r.slug)}"]`); if (el) el.outerHTML = wlWhyHtml(r); }, 900);
    return `<div class="wl-why" data-for="${esc(r.slug)}" hidden></div>`;
  }
  WL.waits = 0; if (!autoView) return "";  // without the reach numbers the rest of the rules still give the reason
  const { say, go, on } = wlWhy(r);
  return `<div class="wl-why"><p>${ico("info", "sm")} <span><b>${esc(tr("rr.notbooked"))}.</b> ${esc(say)}</span></p>${go ? `<a class="btn mini" href="${go}" data-kind="open">${esc(on)}</a>` : ""}</div>`;
}
/** The first thing that stands in the way, by the rules the daily plan books with (cLandsOn). */
function wlWhy(r) {
  const plan = autoView.settings?.plan || {}, where = rvWhere();
  if (where && !where.ready.length) return { say: tr("rr.w.nonet"), go: "#/accounts", on: tr("rv.nonet.go") };
  if (plan.on === false) return { say: tr("rr.w.off"), go: "#/keys/general", on: tr("rr.w.turnon") };
  const { out, paused } = cLandsOn(r), first = out.find((x) => x.hit)?.hit, today = wallOf(Date.now()).slice(0, 10);
  if (!first) {
    if (r.seasonSeen && offSeason(r.seasonSeen, today)) return { say: tr("rr.w.season", { s: tr(SEASON_KEY[r.seasonSeen]) }) };
    return { say: out.length ? tr("rr.w.full") : paused.length ? tr("rr.w.paused", { list: paused.map((n) => NET_NAME[n] || n).join(", ") }) : tr("rr.w.nofit") };
  }
  const far = Math.round((Date.parse(first.day) - Date.parse(today)) / 864e5) >= (plan.aheadDays || 14), v = { d: postDayLabel(first.day), h: `${String(plan.hour ?? 9).padStart(2, "0")}:00`, n: plan.aheadDays || 14, k: overview.reels.filter(readyToPost).length };
  return { say: tr(far ? "rr.w.far" : v.k === 1 ? "rr.w.turn1" : "rr.w.turn", v), go: "#/posting", on: tr("rr.w.see") };
}
/** The chosen video beside the wall: it plays, its facts, where it is, and what can be done with it. */
function wlSideHtml() {
  const r = WL.sel && WL.pool.find((x) => x.slug === WL.sel); if (!r) return "";
  const i = WL.list.indexOf(r.slug), ex = vxType(r) === "explainer", job = r.job?.status === "error";
  const b = (attr, icon, key, off) => `<button type="button" class="icon" ${attr} ${off ? "disabled" : ""} title="${esc(tr(key))}" aria-label="${esc(tr(key))}" data-kind="open">${ico(icon, "sm")}</button>`;
  return `<div class="wl-bar"><span class="meta">${i >= 0 ? esc(tr("fw.of", { i: i + 1, n: WL.list.length })) : ""}</span>${b('data-wlstep="-1"', "chev-l", "fw.prev", i <= 0)}${b('data-wlstep="1"', "chev-r", "fw.next", i < 0 || i >= WL.list.length - 1)}${b("data-wlclose", "x", "wl.close")}</div>
    <div class="wl-screen">${fwPlayer(r, `aria-label="${esc(vxTitle(r))}"`)}</div>${wlWhyHtml(r)}
    <article class="rcard fw-card st-${reelState(r)}">${reelFacts(r)}</article>
    ${job ? `<p class="warnline" role="note">${ico("alert", "sm")} ${esc(plainFail((r.job.lines || []).slice(-1)[0]))}</p>` : ""}${needsConsent(r) ? `<p class="meta fw-faces">${ico("user", "sm")} ${esc(tr("fw.faces"))} ${why("card.consenttip")}</p>` : ""}
    ${ex && r.rendered && !busyJob(r) ? "" : `<a class="btn fw-open" href="#/${ex ? "explainer" : "reel"}/${esc(r.slug)}" data-kind="open">${ico(ex ? "type" : "film", "sm")}${esc(tr(ex ? "wl.openscript" : "fw.edit"))}</a>`}
    ${r.rendered ? fwWhere(r) : ""}`;
}
/** Reads the lists again: what the page has, what is left of it, and in which order. */
function wlRead() {
  WL.pool = wlPool(); WL.found = wlFilter(WL.pool);
  const list = wlSorted(WL.found.filter((r) => wlKeep(r, homeFilter)));
  WL.list = list.map((r) => r.slug); WL.days = list.map(wlDay);
}
const wlListHtml = () => (WL.list.length ? `<ol class="wl-list" id="wlList">${wlTiles()}</ol>` : wlEmptyHtml());
function wlHtml() {
  vxLoadPerf(); wlRead();
  const own = WL.pool.filter((r) => !r.house), ths = [...new Set(own.map((r) => r.theme).filter(Boolean))].sort(), nets = POST_NETS.filter((n) => own.some((r) => postState(r.slug)[n]));
  const pick = (attr, label, opts, on) => `<label><span class="sr-only">${esc(label)}</span><select ${attr} class="${on ? "on" : ""}">${opts.map(([v, t, sel]) => `<option value="${esc(v)}"${sel ? " selected" : ""}>${esc(t)}</option>`).join("")}</select></label>`;
  const kinds = wlOnEx() ? [] : WL_KINDS.filter((t) => t === "all" || t === vxSel || overview.reels.some((r) => !r.house && vxType(r) === t));
  return `<div class="wl v-${wlView()}${WL.sel ? " open" : ""}">
    <div class="wl-head">
      <div class="wl-find"><label class="wl-q">${ico("search", "sm")}<span class="sr-only">${esc(tr("wl.find"))}</span><input type="search" data-wlq value="${esc(WL.q)}" placeholder="${esc(tr("wl.find"))}" autocomplete="off" spellcheck="false" enterkeyhint="search"><kbd aria-hidden="true">/</kbd></label>
        ${kinds.length > 2 ? pick('data-wlkind="1"', tr("vx.types"), kinds.map((t) => [t, t === "all" ? tr("wl.allkinds") : tr(`vx.${t}`), t === vxSel]), vxSel !== "all") : ""}
        ${ths.length > 1 ? pick('data-wlpick="theme"', tr("ly_r.theme"), [["", tr("ly_r.alltheme"), !rTheme], ...ths.map((k) => [k, themes?.[k]?.title || k, k === rTheme])], rTheme) : ""}
        ${nets.length > 1 ? pick('data-wlpick="net"', tr("ly_r.net"), [["", tr("ly_r.allnet"), !rNet], ...nets.map((n) => [n, NET_NAME[n] || n, n === rNet])], rNet) : ""}
        ${pick('data-wlsort="1"', tr("wl.sort"), WL_SORTS.map((k) => [k, tr(`wl.s.${k}`), k === WL.sort]), WL.sort !== "new")}<span class="grow"></span><span class="wl-next">${wlNextHtml()}</span></div>
      <div class="wl-tabs" role="tablist" aria-label="${esc(tr("cx.stage"))}">${wlTabsHtml()}</div></div>
    <div class="wl-main" id="wlWall" role="tabpanel" aria-labelledby="wlt-${homeFilter}"><div class="wl-on">${wlOnHtml()}<span class="grow"></span><span class="wl-keys meta">${esc(tr("wl.keys"))}</span></div>${wlListHtml()}</div>
    <aside class="fw-side wl-side" aria-label="${esc(tr("fw.side"))}">${wlSideHtml()}</aside></div>`;
}
/** Small, large or one at a time, on the page's top row (one at a time needs a wide window, and is for Videos). */
function wlViewHtml() {
  const v = wlView(), b = (k, icon, key) => `<button type="button" role="radio" aria-checked="${v === k}" class="${v === k ? "on" : ""}" data-wlview="${k}" title="${esc(tr(key))}" aria-label="${esc(tr(key))}">${ico(icon, "sm")}</button>`;
  return `<span class="fw-seg" role="radiogroup" aria-label="${esc(tr("fw.view"))}">${b("wall", "grid", "wl.v.wall")}${b("big", "image", "wl.v.big")}${fwWide() && !wlOnEx() ? b("desk", "phone", "fw.desk") : ""}</span>`;
}

/* ---- Changing what is shown, without drawing the page again (the search box keeps its words and the video its place) ---- */
function wlPaint(go = true) {
  const box = document.querySelector("#home .wl"); if (!box) { renderHome(true); return; }
  WL.n = WL_STEP; wlRead();
  box.querySelector(".wl-tabs").innerHTML = wlTabsHtml(); box.querySelector(".wl-next").innerHTML = wlNextHtml();
  const main = box.querySelector(".wl-main"), on = main.querySelector(".wl-on"), keys = on.querySelector(".wl-keys").outerHTML;
  on.innerHTML = `${wlOnHtml()}<span class="grow"></span>${keys}`; main.setAttribute("aria-labelledby", `wlt-${homeFilter}`);
  while (on.nextSibling) on.nextSibling.remove();
  on.insertAdjacentHTML("afterend", wlListHtml()); main.scrollTop = 0;
  if (go) { const l = main.querySelector(".wl-list"); l?.classList.add("go"); setTimeout(() => l?.classList.remove("go"), 700); }
  wlSide(); wlInk(); wlAddress();
}
function wlSide() {
  const box = document.querySelector("#home .wl"), side = box?.querySelector(".wl-side"); if (!side) return;
  const html = wlSideHtml(); side.innerHTML = html; box.classList.toggle("open", !!html); if (!html) WL.sel = "";
  box.querySelectorAll(".wl-t").forEach((t) => { const on = t.dataset.wl === WL.sel, b = t.querySelector(".wl-pic"); t.classList.toggle("on", on); on ? b.setAttribute("aria-current", "true") : b.removeAttribute("aria-current"); if (WL.sel) b.tabIndex = on ? 0 : -1; });
  fwKeep();
}
/** Choose a video: it plays beside the wall, without sound until the person turns it on once. */
function wlPick(slug, focus) {
  if (!slug) return;
  const at = WL.list.indexOf(slug); if (at >= WL.n) wlMore(at + 1);
  const fresh = !WL.sel; WL.sel = slug; cScrubStop(); wlSide();
  const v = document.querySelector("#home .wl-side video.fw-vid");
  if (v) { v.muted = lsGet("lc.wl.sound", "") !== "1"; v.play().catch(() => {}); }
  document.querySelector("#home .wl-side")?.scrollTo(0, 0);
  const tile = document.querySelector(`.wl-pic[data-wlsel="${CSS.escape(slug)}"]`);
  if (focus) tile?.focus({ preventScroll: true });
  const show = () => tile?.closest(".wl-t").scrollIntoView({ block: "nearest", behavior: moCalm() ? "auto" : "smooth" });
  fresh ? setTimeout(show, 240) : show();  // the wall has just become narrower: wait until its rows stand still
}
function wlClose() {
  const was = WL.sel; WL.sel = ""; wlSide();
  const b = document.querySelector(`.wl-pic[data-wlsel="${CSS.escape(was)}"]`) || document.querySelector(".wl-pic"); if (b) { b.tabIndex = 0; b.focus({ preventScroll: true }); }
}
function wlMore(upTo = WL.n + WL_STEP) {
  const list = document.getElementById("wlList"), from = WL.n; if (!list || from >= WL.list.length) return;
  WL.n = Math.max(upTo, from + WL_STEP); list.insertAdjacentHTML("beforeend", wlTiles(from));
}
function wlScrolled() {
  const last = document.querySelector("#wlList > :last-child"); if (!last) return;
  if (WL.n < WL.list.length && last.getBoundingClientRect().top < innerHeight + 900) wlMore();
}
/** The mark under the tab glides from the last one to this one. */
function wlInk() {
  const on = document.querySelector(".wl-tabs .on"), ink = document.querySelector(".wl-ink"); if (!on || !ink) return;
  const to = [on.offsetLeft, on.offsetWidth], put = ([x, w]) => { ink.style.transform = `translateX(${x}px)`; ink.style.width = `${w}px`; };
  if (WL.ink && !moCalm()) { ink.style.transition = "none"; put(WL.ink); void ink.offsetWidth; ink.style.transition = ""; }
  put(to); WL.ink = to;
  const row = on.parentElement; if (on.offsetLeft < row.scrollLeft || on.offsetLeft + on.offsetWidth > row.scrollLeft + row.clientWidth) row.scrollLeft = on.offsetLeft - 24;
}

/* ---- The address: #/reels?show=review&q=snow ---- */
function wlAddress() {
  const p = new URLSearchParams(), put = (k, v) => { if (v) p.set(k, v); };
  put("show", homeFilter === "all" ? "" : homeFilter); put("q", WL.q.trim()); if (!wlOnEx()) put("kind", vxSel === "all" ? "" : vxSel); put("theme", rTheme); put("net", rNet); put("sort", WL.sort === "new" ? "" : WL.sort);
  const s = p.toString(); window.history.replaceState(null, "", `#/${wlOnEx() ? "explainer" : "reels"}${s ? `?${s}` : ""}`);
}
/** Called by the router: a new visit starts clean, unless the address says what to show. */
function wlRoute(fresh) {
  if (page === "explainer") EX.wall = !/^#\/explainer\/[a-z0-9-]/.test(location.hash);
  if (page !== "reels" && !(page === "explainer" && EX.wall)) return;
  const at = location.hash.indexOf("?"), p = at < 0 ? null : new URLSearchParams(location.hash.slice(at + 1));
  if (!p && !fresh) return;
  const one = (k, ok) => { const v = p?.get(k) || ""; return ok(v) ? v : ""; };
  WL.q = one("q", (v) => v.length < 200); WL.sort = one("sort", (v) => WL_SORTS.includes(v)) || "new"; WL.n = WL_STEP; WL.sel = "";
  if (p) homeFilter = one("show", (v) => SEGMENTS.includes(v)) || "all";
  if (page === "reels" && (p || !["vlog", "photo"].includes(vxSel))) vxSel = one("kind", (v) => WL_KINDS.includes(v)) || "all";
  rTheme = one("theme", (v) => /^[\w-]{1,60}$/.test(v)); rNet = one("net", (v) => POST_NETS.includes(v));
}
/** After a page is drawn (46-full-window.js): the tab's mark, and the place the wall was left at. */
function wlAfter() {
  rrAfter();
  const main = document.querySelector("#home .wl-main"); if (!main) return;
  wlInk();
  if (renderHome.shown !== page && WL.top[page]) { while (WL.n < WL.list.length && main.scrollHeight < WL.top[page] + main.clientHeight) wlMore(); main.scrollTop = WL.top[page]; }
  wlScrolled();
}
document.addEventListener("scroll", (e) => { if (e.target.matches?.(".wl-main")) WL.top[page] = e.target.scrollTop; if (e.target.matches?.(".wl-main, #home")) wlScrolled(); }, { capture: true, passive: true });
document.fonts?.ready.then(wlInk);

/* ---- Hands ---- */
let wlTyped = 0;
document.addEventListener("input", (e) => {
  if (!e.target.matches?.("[data-wlq]")) return;
  WL.q = e.target.value; clearTimeout(wlTyped); wlTyped = setTimeout(() => (document.querySelector("#home .wl") ? wlPaint() : (wlAddress(), renderHome(true))), 120);
});
document.addEventListener("volumechange", (e) => { if (e.target.matches?.(".wl-side video.fw-vid")) lsSet("lc.wl.sound", e.target.muted ? "" : "1"); }, true);
document.addEventListener("change", (e) => {
  const t = e.target.closest?.("[data-wlkind], [data-wlpick], [data-wlsort]"); if (!t) return;
  if (t.dataset.wlsort) WL.sort = t.value;
  else if (t.dataset.wlkind) { vxSel = t.value; lsSet("lc.vx.type", vxSel); }
  else if (t.dataset.wlpick === "theme") rTheme = t.value; else rNet = t.value;
  t.classList.toggle("on", !!t.value && !["all", "new"].includes(t.value)); wlPaint();
});
function wlOff(k) {
  if (k === "q" || k === "all") WL.q = "";
  if ((k === "kind" || k === "all") && !wlOnEx()) { vxSel = "all"; lsSet("lc.vx.type", vxSel); }
  if (k === "theme" || k === "all") rTheme = "";
  if (k === "net" || k === "all") rNet = "";
  wlAddress(); renderHome(true); document.querySelector("[data-wlq]")?.focus({ preventScroll: true });
}
/** One draft into the queue. An explainer has scenes and no shots, so it is not checked as a reel is. */
async function makeDraft(slug) {
  const project = await api("/api/project?slug=" + encodeURIComponent(slug));
  if (project.kind === "explainer") return post("/api/render", { slug });
  const r = await post("/api/project", { project, render: true });
  if (r.problems?.length) throw new Error(r.problems.join("; "));
  return r;
}
/** The drafts in front, ten at a time: they go to the queue, which makes them one after another. */
async function wlMake() {
  WL.busy = true; document.querySelector(".wl-next").innerHTML = wlNextHtml();
  const bad = []; let n = 0;
  for (const slug of WL.list.slice(0, WL_MAKE)) {
    try { await makeDraft(slug); n += 1; }
    catch (err) { bad.push(err.message); }
  }
  WL.busy = false; await loadOverview().catch(() => {}); renderHome(true);
  toast(`${ico(n ? "clapper" : "alert", "sm")} ${n ? esc(tr("wl.queued", { n })) : ""} ${bad.length ? esc(tr("wl.notqueued", { n: bad.length, why: plainFail(bad[0]) })) : ""}`, 7000);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-wlsel], [data-wlstage], [data-wloff], [data-wlgo], [data-wlmenu], [data-wlstep], [data-wlclose], [data-wlview], [data-wlmake], [data-wlidea]");
  if (!t || e.ctrlKey || e.metaKey || e.shiftKey) return;
  const d = t.dataset;
  if (d.wlsel) wlPick(d.wlsel, true);
  else if (d.wlstage) { homeFilter = d.wlstage; const was = t.matches(".wl-tabs *"); wlPaint(); if (was) document.querySelector(".wl-tabs .on")?.focus({ preventScroll: true }); }
  else if (d.wloff) wlOff(d.wloff);
  else if (d.wlgo) location.hash = d.wlgo;
  else if (d.wlmenu) { e.stopPropagation(); const b = t.getBoundingClientRect(); t.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, clientX: b.left, clientY: b.bottom + 4 })); }
  else if (d.wlstep) wlPick(WL.list[WL.list.indexOf(WL.sel) + Number(d.wlstep)]);
  else if ("wlclose" in d) wlClose();
  else if (d.wlview) { if (d.wlview === "desk" && WL.sel) { FW.sel = WL.sel; FW.picked = true; } else if (wlView() === "desk") WL.sel = ""; lsSet("lc.reels.view", d.wlview); renderHome(true); document.querySelector(`[data-wlview="${d.wlview}"]`)?.focus({ preventScroll: true }); }
  else if (d.wlmake) wlMake();
  else if (d.wlidea) { PL.f = { question: WL.q.trim().slice(0, 120) }; EX.sel = null; location.hash = "#/explainer/new"; }
});
document.addEventListener("dblclick", (e) => { const t = e.target.closest?.("[data-wlsel]"); if (t) wlOpen(t.dataset.wlsel); });
function wlOpen(slug) { const r = WL.pool.find((x) => x.slug === slug); if (r) location.hash = `#/${vxType(r) === "explainer" ? "explainer" : "reel"}/${slug}`; }
/** "/" goes to the page's own search box when it has one (asked by 08-palette-wizard.js); Ctrl K stays the palette's. */
function wlSlash() {
  const q = document.querySelector("#home [data-wlq], #home [data-exq]"); if (!atHome() || !q?.checkVisibility() || document.querySelector(".modal.on, dialog[open]")) return false;
  q.focus(); q.select(); return true;
}
document.addEventListener("keydown", (e) => {
  const box = document.querySelector("#home .wl"); if (!box) return;
  if (e.target.matches?.("[data-wlq]")) {
    if (e.key === "Escape" && e.target.value) { e.preventDefault(); wlOff("q"); }
    else if (e.key === "ArrowDown" || e.key === "Enter") { const b = box.querySelector(".wl-pic"); if (b) { e.preventDefault(); b.focus(); } }
    return;
  }
  const tab = e.target.closest?.(".wl-tabs [role=tab]");
  if (tab && ["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) {
    const all = [...tab.parentElement.querySelectorAll("[role=tab]")], i = all.indexOf(tab), to = e.key === "Home" ? 0 : e.key === "End" ? all.length - 1 : (i + (e.key === "ArrowRight" ? 1 : -1) + all.length) % all.length;
    e.preventDefault(); all[to].click(); return;
  }
  if (fwBusy(e)) return;
  if (e.key === "Escape" && WL.sel && !FW.full) { e.preventDefault(); wlClose(); return; }
  const pic = e.target.closest?.(".wl-pic"); if (e.target !== document.body && !pic && !["j", "k", "J", "K"].includes(e.key)) return;
  const slug = pic?.dataset.wlsel || WL.sel, i = WL.list.indexOf(slug);
  if (e.key === " ") {
    if (!slug) return; e.preventDefault();
    const v = document.querySelector(".wl-side video.fw-vid"); if (WL.sel === slug && v) v.paused ? v.play().catch(() => {}) : v.pause(); else wlPick(slug, true);
    return;
  }
  if (e.key === "Enter") { if (slug) { e.preventDefault(); wlOpen(slug); } return; }
  const tiles = [...box.querySelectorAll(".wl-t")], top = tiles[0]?.offsetTop, cols = Math.max(1, tiles.findIndex((t) => t.offsetTop !== top) < 0 ? tiles.length : tiles.findIndex((t) => t.offsetTop !== top));
  const by = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: cols, ArrowUp: -cols, j: 1, J: 1, k: -1, K: -1 }[e.key]; if (!by || !WL.list.length) return;
  e.preventDefault();
  const to = Math.max(0, Math.min(WL.list.length - 1, i < 0 ? 0 : i + by)); if (to >= WL.n) wlMore(to + 1);
  if (WL.sel) { wlPick(WL.list[to], true); return; }
  box.querySelectorAll('.wl-pic[tabindex="0"]').forEach((x) => { x.tabIndex = -1; });
  const b = box.querySelector(`.wl-pic[data-wlsel="${CSS.escape(WL.list[to])}"]`); if (b) { b.tabIndex = 0; b.focus(); }
});
