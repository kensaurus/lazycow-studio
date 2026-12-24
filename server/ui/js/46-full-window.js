/* ---------- The full window (23 Dec 2026) ----------
   The owner's screen is 2464 px wide, and a page of ours used half of it: an explainer played 216 px wide, Reels was six
   folded lines over an empty sheet. On a wide window every page that shows a video is now one desk: the list on the left,
   the video as tall as the window in the middle, its facts and buttons on the right. Reels has a desk of its own here
   (the cards by day are still there: Cards); Today shows the next post the same way; Review, Explainers, App videos and
   Photo posts keep their parts and fill the window (ui/css/14-full-window.css).
   At the end of the page's top row: two buttons that put the list and the details away, and the full screen (F, Esc
   leaves), which hides the bars but not that row.
   A narrow or low window keeps the pages as they were. */
Object.assign(I18N.en, {
  "fw.full": "Full screen (F)", "fw.leave": "Leave full screen (Esc)", "fw.list": "List", "fw.side": "Details", "fw.desk": "One at a time", "fw.cards": "Cards", "fw.view": "How to show the reels",
  "fw.prev": "Previous (K)", "fw.next": "Next (J)", "fw.of": "{i} of {n}", "fw.where": "Where it is", "fw.nowhere": "Not booked anywhere", "fw.edit": "Open in the editor",
  "fw.stage": "Stage", "fw.kind": "Kind", "fw.nextup": "Next to go out", "fw.week": "This week", "fw.novideo": "No video yet", "fw.faces": "Faces: no consent yet", "pal.k.full": "Full screen", "pal.k.jk": "Next, previous reel",
});
Object.assign(I18N.ja, {
  "fw.full": "全画面（F）", "fw.leave": "全画面を終わる（Esc）", "fw.list": "一覧", "fw.side": "詳細", "fw.desk": "1本ずつ", "fw.cards": "カード", "fw.view": "リールの見せ方",
  "fw.prev": "前へ（K）", "fw.next": "次へ（J）", "fw.of": "{n}本中{i}本目", "fw.where": "投稿先", "fw.nowhere": "予約はまだありません", "fw.edit": "エディターで開く",
  "fw.stage": "段階", "fw.kind": "種類", "fw.nextup": "次に出る投稿", "fw.week": "今週", "fw.novideo": "動画はまだありません", "fw.faces": "顔の同意がまだです", "pal.k.full": "全画面", "pal.k.jk": "次・前のリール",
});
KEYS.splice(4, 0, ["F", "pal.k.full"], ["J  K", "pal.k.jk"]);
const FW = { sel: lsGet("lc.fw.sel", ""), picked: !!lsGet("lc.fw.sel", ""), next: 0, nextAt: "", list: [], full: false, vid: null, q: matchMedia("(min-width: 1200px) and (min-height: 620px)") };
const fwWide = () => FW.q.matches;
/* What script draws for the window's size (a desk or cards, the phone of an explainer, the week plan's rows) follows the
   window, but never over somebody's words: a page with a field in use or something typed waits until that is gone. The
   other pages follow by CSS alone. */
let fwSized = 0, fwLate = false;
const fwTyped = () => !!document.activeElement?.matches?.("input, textarea, select, [contenteditable]")
  || [...document.querySelectorAll("#home :is(textarea, input:not([type=checkbox], [type=radio], [type=range], [type=hidden], [type=file], [type=color]))")].some((el) => el.value !== el.defaultValue);
function fwRedraw(crossed) {
  if (!atHome() || !(crossed ? ["home", "reels", "explainer", "posting"] : ["home", "explainer", "posting"]).includes(page)) return;
  if (fwTyped()) { fwLate = true; return; }
  fwLate = false; renderHome(true);
}
FW.q.addEventListener("change", () => { fwRedraw(true); fwSides(); fwBtn(); });
addEventListener("resize", () => { clearTimeout(fwSized); fwSized = setTimeout(() => { if (fwWide()) fwRedraw(false); }, 200); });
document.addEventListener("focusout", () => { if (fwLate) setTimeout(() => { if (fwLate) fwRedraw(true); }, 300); });
/** The width of an explainer's phone: also --fwph, the column it stands in. */
const fwPhoneW = () => (fwWide() ? Math.round(Math.max(216, Math.min(440, ((innerHeight - 560) * 9) / 16))) : 216);
const fwLaneH = (rows) => (fwWide() ? Math.max(58, Math.min(96, Math.floor((innerHeight - (FW.full ? 330 : 406)) / Math.max(1, rows)))) : 58);

/* ---- A redraw keeps the place: how far each part was scrolled, and the row the keyboard was on. The details start at
   the top again when another reel is chosen. ---- */
const FW_LISTS = [".fw-rows", ".rvq-list", ".ph-list", ".fw-tcol"], FW_FACTS = [".fw-side", ".rvbody", ".ph-main"];
const fwChosen = () => document.querySelector("#home :is(.fw-row.on, .rvq.sel, .ph-list .on)")?.textContent || "";
function fwBefore(same) {
  FW.kept = same ? { chosen: fwChosen(), row: document.activeElement?.dataset?.fwsel, pick: document.activeElement?.id === "fullBtn" ? "#fullBtn" : ["fwstage", "rpick", "fwside", "fwview", "fwstep"].map((k) => { const v = document.activeElement?.dataset?.[k]; return v === undefined ? "" : `[data-${k}="${v}"]`; }).join(""), tops: [...FW_LISTS, ...FW_FACTS].map((q) => [q, document.querySelector(`#home ${q}`)?.scrollTop || 0]).filter(([, y]) => y) } : null;
}
function fwPlace() {
  const k = FW.kept; FW.kept = null; if (!k) return;
  const one = fwChosen() === k.chosen;
  for (const [q, y] of k.tops) { const el = document.querySelector(`#home ${q}`); if (el && (one || FW_LISTS.includes(q))) el.scrollTop = y; }
  if (k.pick) document.querySelector(`#home ${k.pick}`)?.focus({ preventScroll: true });  // the list or button just used keeps the keyboard
  if (k.row && document.activeElement === document.body) document.querySelector(".fw-row[aria-current]")?.focus({ preventScroll: true });
}

/* ---- One player per desk. The page redraws itself when something changes in the background: the same video element is
   put back, so a reel being watched does not load again. renderHome (02-nav-tools.js) restores its place. ---- */
function fwKeep() {
  const slot = document.querySelector("#home video.fw-vid");
  if (!slot) { FW.vid = null; return; }
  if (FW.vid && FW.vid !== slot && FW.vid.getAttribute("src") === slot.getAttribute("src")) slot.replaceWith(FW.vid);
  else FW.vid = slot;
}
function fwPlayer(r, extra = "") {
  const vid = r && !busyJob(r) ? reelVid(r) : "", pic = r?.hook ? `${thumb(r.hook, 720)}&v=${r.updated || 0}` : "";
  return vid ? `<video class="fw-vid" src="${vid}" poster="${pic}" preload="metadata" controls playsinline ${extra}></video>`
    : `<div class="fw-vid fw-none" data-fwjob="${esc(r?.slug || "")}" style="background-image:url('${pic}')">${reelJobHtml(r) || `<span>${ico("film", "sm")} ${esc(tr("fw.novideo"))}</span>`}</div>`;
}
const fwPlaying = () => { const v = document.querySelector("#home video.fw-vid"); return !!v && !v.paused && !v.ended; };
function fwStart() { const v = document.querySelector("#home video.fw-vid"); v?.play?.().catch(() => {}); }

/* ---- Reels: the desk ---- */
const fwDesk = () => fwWide() && lsGet("lc.reels.view", "desk") === "desk" && !showMaker && !vxNewOpen;
function fwSelect(slug, focus) {
  if (!slug || slug === FW.sel) return;
  const on = fwPlaying(); FW.sel = slug; FW.picked = true; lsSet("lc.fw.sel", slug); qplay = null;
  renderHome(true);
  if (on) fwStart();  // going through the reels: the next one plays too
  const row = document.querySelector(".fw-row[aria-current]"); row?.scrollIntoView({ block: "nearest" }); if (focus) row?.focus({ preventScroll: true });
}
function fwStep(by, focus) {
  const i = FW.list.indexOf(FW.sel), to = Math.max(0, Math.min(FW.list.length - 1, i + by));
  if (to === i) return;
  fwSelect(FW.list[to], focus);
  if (!focus) { const r = overview.reels.find((x) => x.slug === FW.sel); if (r) upLive(`${vxTitle(r)}, ${tr("fw.of", { i: to + 1, n: FW.list.length })}`); }
}
function fwFilterHtml(R) {
  const c = cxCounts(vxSel), tc = vxCounts(R, (vlogView?.parts || []).filter((p) => p.built).length, (phView?.sets || []).length);
  const kinds = VX_TYPES.filter((t) => tc[t] || vxSel === t);
  const stages = CX_STAGES.concat(["skip", "draft"].map((k) => [k, STATE_KEY[k]])).filter(([k, , href]) => !href && (k === "all" || c[k] || homeFilter === k));
  const away = CX_STAGES.filter(([k, , href]) => href && c[k] && ftShown(k));  // these have a page of their own: a link, not a choice in the list
  return `<div class="fw-find">
    ${kinds.length < 3 && vxSel === "all" ? "" : `<div class="fw-kinds" role="radiogroup" aria-label="${esc(tr("fw.kind"))}">${kinds.map((t) => `<button type="button" role="radio" aria-checked="${vxSel === t}" class="${vxSel === t ? "on" : ""}" data-vxtype="${t}" title="${esc(tr(`vx.${t}`))}" aria-label="${esc(`${tr(`vx.${t}`)} ${tc[t] ?? 0}`)}">${esc(tr(`vx.${t}`))}<span class="n">${tc[t] ?? 0}</span></button>`).join("")}</div>`}
    <label class="fw-stagepick"><span class="sr-only">${esc(tr("fw.stage"))}</span><select data-fwstage="1">${stages.map(([k, label]) => `<option value="${k}"${homeFilter === k ? " selected" : ""}>${esc(`${k === "all" ? tr("jn_l.anystage") : tr(label)} (${c[k] ?? 0})`)}</option>`).join("")}</select></label>
    ${away.length ? `<div class="fw-away">${away.map(([k, label, href]) => `<a href="${href}">${esc(tr(label))} ${postsLoaded ? `<b>${c[k]}</b> ` : ""}›</a>`).join("")}</div>` : ""}
    ${reelPickBar(R)}</div>`;
}
const fwRow = (r) => { const s = reelState(r), on = r.slug === FW.sel; return `<li><button type="button" class="fw-row st-${s}${on ? " on" : ""}" data-fwsel="${esc(r.slug)}" ${on ? 'aria-current="true"' : ""} tabindex="${on ? 0 : -1}">
    <span class="fw-th">${r.hook ? `<img src="${thumb(r.hook, 120)}&v=${r.updated || 0}" alt="" loading="lazy">` : ico("film", "sm")}</span>
    <span class="fw-txt"><b lang="ja">${esc(vxTitle(r))}</b><span class="meta"><i class="dot s-${s}"></i>${esc(stateLine(r, s))}</span></span><span class="fw-sec">${Math.round(r.seconds || 0)}s</span></button></li>`; };
function fwWhere(r) {
  const st = postState(r.slug), nets = [...new Set([...POST_NETS, ...Object.keys(st)])].filter((n) => st[n]);  // Instagram Story and photo Stories are not in POST_NETS
  return `<section class="fw-where"><h4>${esc(tr("fw.where"))}</h4>${nets.length ? `<ul>${nets.map((n) => { const [icon, cls] = postPill(st[n].status);
    return `<li>${netLogo(chOf(n), "sm")}<b>${esc(NET_NAME[n] || n)}</b><span class="fw-st ${cls}" title="${esc(postWord(st[n].status))}">${ico(icon, "sm")}<span class="sr-only">${esc(postWord(st[n].status))}</span></span><span class="meta">${st[n].at ? esc(whenText(st[n].at).replace(/ JST$/, "")) : ""}</span></li>`; }).join("")}</ul>` : `<p class="meta">${esc(tr("fw.nowhere"))}</p>`}</section>`;
}
function fwReelsHtml(R, shown) {
  const groups = groupReels(shown), was = FW.list, by = JSON.stringify([homeFilter, vxSel, rTheme, rNet, reelGroup]);
  FW.list = groups.flatMap((g) => g.items.map((r) => r.slug));
  // The chosen reel left this list (Don't post, or it was booked): the next one below takes its place, not the top.
  if (FW.by === by && !FW.list.includes(FW.sel) && was.includes(FW.sel)) { const at = was.indexOf(FW.sel), near = [...was.slice(at + 1), ...was.slice(0, at).reverse()].find((s) => FW.list.includes(s)); if (near) FW.sel = near; }
  FW.by = by;
  // Nobody chose yet: the top of the list, also when the order changes as the posts come in; never under a started video.
  if (!FW.list.includes(FW.sel) || (!FW.picked && !(FW.vid?.isConnected && FW.vid.currentTime > 0))) FW.sel = FW.list[0];
  const i = FW.list.indexOf(FW.sel), r = shown.find((x) => x.slug === FW.sel);
  const name = (g) => (reelGroup === "week" ? weekLabel(g.key) : reelGroup === "kind" ? tr(KINDS[g.key].label) : reelGroup === "stage" ? tr(STAGES[g.key].label) : "");
  const nav = (by, icon, key, off) => `<button type="button" class="fw-nav icon ${by < 0 ? "prev" : "next"}" data-fwstep="${by}" ${off ? "disabled" : ""} title="${esc(tr(key))}" aria-label="${esc(tr(key))}">${ico(icon)}</button>`;
  return `<div class="fw">
    <aside class="fw-list" aria-label="${esc(tr("fw.list"))}">${fwFilterHtml(R)}<div class="fw-rows">${groups.map((g) => `${name(g) ? `<h3>${esc(name(g))} <span>${g.items.length}</span></h3>` : ""}<ol>${g.items.map(fwRow).join("")}</ol>`).join("")}</div></aside>
    <section class="fw-stage" aria-label="${esc(vxTitle(r))}">${nav(-1, "chev-l", "fw.prev", i <= 0)}${fwPlayer(r, `aria-label="${esc(vxTitle(r))}"`)}${nav(1, "chev-r", "fw.next", i >= FW.list.length - 1)}<span class="fw-pos">${esc(tr("fw.of", { i: i + 1, n: FW.list.length }))}</span></section>
    <aside class="fw-side" aria-label="${esc(tr("fw.side"))}"><article class="rcard fw-card st-${reelState(r)}">${reelFacts(r)}</article>
      ${r.job?.status === "error" ? `<p class="warnline" role="note">${ico("alert", "sm")} ${esc(plainFail((r.job.lines || []).slice(-1)[0]))}</p>` : ""}${needsConsent(r) ? `<p class="meta fw-faces">${ico("user", "sm")} ${esc(tr("fw.faces"))} ${why("card.consenttip")}</p>` : ""}
      ${r.rendered && vxType(r) !== "explainer" ? `<button type="button" class="fw-open" data-fwopen="${esc(r.slug)}" data-kind="open">${ico("film", "sm")}${esc(tr("fw.edit"))}</button>` : ""}
      ${fwWhere(r)}</aside></div>`;
}
/** Desk or cards, on the page's top row (wide windows only). */
function fwViewHtml() {
  if (!fwWide()) return "";
  const v = lsGet("lc.reels.view", "desk"), b = (k, icon, key) => `<button type="button" role="radio" aria-checked="${v === k}" class="${v === k ? "on" : ""}" data-fwview="${k}" title="${esc(tr(key))}" aria-label="${esc(tr(key))}">${ico(icon, "sm")}</button>`;
  return `<span class="fw-seg" role="radiogroup" aria-label="${esc(tr("fw.view"))}">${b("desk", "phone", "fw.desk")}${b("cards", "grid", "fw.cards")}</span>`;
}

/* ---- Today: the next post, as it will look ---- */
function fwNextPosts() {
  const seen = new Set(), out = [];
  for (const p of upcomingPosts(24)) {
    const r = overview.reels.find((x) => x.slug === p.slug); if (!r || !reelVid(r)) continue;
    if (seen.has(p.slug)) { const o = out.find((x) => x.r === r); if (o && o.p.at === p.at) o.nets.push(p.network); continue; }
    if (out.length >= 6) break;  // six different videos; the week plan has the rest
    seen.add(p.slug); out.push({ p, r, nets: [p.network] });
  }
  return out;
}
/** The week under Today's boxes, when it fits: the plan's own chart, and a press opens that day in the plan. */
function fwWeekHtml() {
  const today = wallOf(Date.now()).slice(0, 10), days = [today]; while (days.length < 7) days.push(nextDay(days[days.length - 1]));
  const d = laneData(days), rh = Math.min(84, Math.floor((innerHeight - (FW.full ? 630 : 706)) / Math.max(1, d.rows.length)));
  if (!d.rows.length || rh < 34) return "";
  const model = { id: "lnToday", mode: "chips", rh, rows: d.rows, days, items: d.items, gaps: new Map(), today, counts: true, label: tr("ln.label"), corner: `<span>${esc(tr("ln.nets"))}</span>`,
    sig: JSON.stringify([lang, rh, d.items.map((x) => [x.id, x.day, x.hm, x.state])]), act: (kind, c) => { LANES.focus = { net: c.net, day: c.day }; postView = "lanes"; postTab = "schedule"; postNet = "all"; location.hash = "#/posting"; } };
  return `<section class="hm-box fw-week"><h3>${ico("cal", "sm")}<span>${esc(tr("fw.week"))}</span><a class="hm-link" href="#/posting">${esc(tr("nav.posting"))} ›</a></h3>${laneSvg(model)}</section>`;
}
/** Today with the next post on the left, or "" when the window is small or nothing with a video is booked. The week's
    chart says what the "Going out next" list says, so the list stands in only where the chart does not fit. */
function fwTodayHtml(need, next) {
  const xs = fwWide() ? fwNextPosts() : []; if (!xs.length) return "";
  if (FW.nextAt !== xs[0].p.at + xs[0].p.slug) { FW.nextAt = xs[0].p.at + xs[0].p.slug; FW.next = 0; }  // the first one went out: back to what is next
  const i = Math.min(FW.next, xs.length - 1), x = xs[i], week = fwWeekHtml(), col = (h) => `<div class="td-col">${h}</div>`;
  return `<div class="fw-today"><section class="fw-up" aria-label="${esc(tr("fw.nextup"))}">
      <header><span>${esc(i ? tr("fw.of", { i: i + 1, n: xs.length }) : tr("fw.nextup"))}</span><b>${esc(whenText(x.p.at).replace(/ JST$/, ""))}</b><span class="fw-nets">${x.nets.map((n) => netLogo(chOf(n), "sm")).join("")}</span></header>
      ${fwPlayer(x.r, `aria-label="${esc(vxTitle(x.r))}"`)}
      <a class="fw-uptitle" href="#/posting" lang="ja">${esc(vxTitle(x.r))}</a>
      ${xs.length > 1 ? `<ol class="fw-film">${xs.map((y, k) => `<li><button type="button" data-fwnext="${k}" class="${k === i ? "on" : ""}" ${k === i ? 'aria-current="true"' : ""} title="${esc(`${whenText(y.p.at)} · ${vxTitle(y.r)}`)}" aria-label="${esc(`${whenText(y.p.at)} · ${vxTitle(y.r)}`)}"><img src="${thumb(y.r.hook, 120)}&v=${y.r.updated || 0}" alt="" loading="lazy"></button></li>`).join("")}</ol>` : ""}</section>
    <div class="fw-tcol">${lpaStripHtml()}<div class="hm-grid">${week ? col(need) + col(nightHtml() || next) : col(need + nightHtml()) + col(next)}</div>${week}</div></div>`;
}

/* ---- The two sides, and the full screen ---- */
const FW_DESKS = ".fw, .rv-md:not(.alone), .ex-md, .ve, .ph-wrap";
function fwSides() {
  const home = $("#home"), desk = home.querySelector(FW_DESKS), head = home.querySelector(".pagehead");
  document.body.classList.toggle("fw-nolist", lsGet("lc.fw.nolist", "") === "1"); document.body.classList.toggle("fw-noside", lsGet("lc.fw.noside", "") === "1");
  head?.querySelector(".fw-tools")?.remove();
  if (!head || !fwWide()) return;
  const b = (k, icon, key) => { const off = lsGet(`lc.fw.no${k}`, "") === "1"; return `<button type="button" class="toggle${off ? "" : " on"}" data-fwside="${k}" aria-pressed="${!off}" title="${esc(tr(key))}" aria-label="${esc(tr(key))}">${ico(icon, "sm")}</button>`; };
  head.insertAdjacentHTML("beforeend", `<span class="fw-seg fw-tools">${desk ? b("list", "left", "fw.list") : ""}${desk?.matches(".fw, .ve, .rv-md, .ph-wrap") ? b("side", "right", "fw.side") : ""}<button type="button" id="fullBtn" class="toggle">${ico("fit", "sm")}</button></span>`);
}
function fwAfter() { fwKeep(); fwSides(); fwBtn(); fwPlace(); }
function fwBtn() {
  const b = $("#fullBtn"); if (!b) return;
  const t = tr(FW.full ? "fw.leave" : "fw.full"); b.title = t; b.setAttribute("aria-label", t); b.setAttribute("aria-pressed", String(FW.full)); b.classList.toggle("on", FW.full);
}
function fwFull(on) {
  if (on === FW.full) return;
  FW.full = on; document.body.classList.toggle("fw-full", on); fwBtn();
  // The bars go away even where the browser refuses full screen (an embedded window); then Esc is ours to answer.
  if (on) document.documentElement.requestFullscreen?.().catch(() => {}); else if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  if (page === "posting" || page === "home") setTimeout(() => renderHome(true), 150);  // the rows follow the new height
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement && FW.full) fwFull(false); });
/* A window or a menu over the page has the keyboard to itself: the wizard, the news, More, what needs you, a warning. */
const fwOver = () => [...document.querySelectorAll('.lightbox, .modal.on, .ctxmenu, dialog[open], .dscrim, #probStrip, [aria-modal="true"], [role="dialog"], [role="alertdialog"], [role="menu"]')].some((el) => el.checkVisibility({ visibilityProperty: true, opacityProperty: true }));
const fwBusy = (e) => e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || pal || !atHome() || e.target.matches?.("input, textarea, select, [contenteditable]") || fwOver();
document.addEventListener("keydown", (e) => {
  if (fwBusy(e)) return;
  if (e.key === "f" || e.key === "F") { e.preventDefault(); if (!e.repeat) fwFull(!FW.full); return; }
  if (e.key === "Escape" && FW.full && !document.fullscreenElement) { fwFull(false); return; }
  if (!document.querySelector("#home .fw")) return;
  const k = e.key.toLowerCase(), row = e.target.closest?.(".fw-row"), by = k === "j" || k === "arrowdown" ? 1 : k === "k" || k === "arrowup" ? -1 : 0;
  // A button and the video keep Space, Enter and the arrow keys (the video's volume). J and K mean nothing to them, so those two always go on.
  if (e.target !== document.body && !row && k !== "j" && k !== "k") return;
  if (by) { e.preventDefault(); fwStep(by, !!row); }
  else if (k === " ") { e.preventDefault(); fwPlaying() ? document.querySelector("#home video.fw-vid").pause() : fwStart(); }
  else if (k === "enter") { e.preventDefault(); document.querySelector("[data-fwopen]")?.click(); }
});
document.addEventListener("change", (e) => {
  const s = e.target.closest?.("[data-fwstage]"); if (!s) return;
  homeFilter = s.value; renderHome(true);
});
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-fwsel], [data-fwstep], [data-fwview], [data-fwopen], [data-fwnext], [data-fwside], #fullBtn"); if (!t) return;
  const d = t.dataset;
  if (d.fwsel) fwSelect(d.fwsel, true);
  else if (d.fwstep) fwStep(Number(d.fwstep));
  else if (d.fwview) { lsSet("lc.reels.view", d.fwview); renderHome(true); }
  else if (d.fwopen) location.hash = "#/reel/" + d.fwopen;
  else if (d.fwnext) { const on = fwPlaying(); FW.next = Number(d.fwnext); renderHome(true); if (on) fwStart(); }
  else if (d.fwside) { const k = `lc.fw.no${d.fwside}`; lsSet(k, lsGet(k, "") === "1" ? "" : "1"); fwSides(); fwBtn(); drawLanes(); document.querySelector(`[data-fwside="${d.fwside}"]`)?.focus(); }
  else fwFull(!FW.full);
});
/* Today opens on the loop's strip: its numbers are asked for first, not after everything else (it stood empty for 5 s). */
if (/^(#\/(home)?)?$/.test(location.hash)) api("/api/loop").then((v) => { LPA.loop ??= v; }).catch(() => {});
