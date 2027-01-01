/* ---------- The runway: which coming days have a post, and which finished videos have none ----------
   The owner, 30 Dec 2026: "are there only 4 videos? I thought we created hundreds, to be posted every day" and "why aren't
   they posted or scheduled?". The studio knew and did not say it. Post shows eight weeks of days, the first one with no post,
   and how many approved videos have no day; Today says the same in one line. "Plan posts" opens a proposal made by the
   daily plan's own rules (POST /api/autopost/run {what: "preview"} books nothing): every video can be watched and left out,
   and one press books what is left through the same routes as before. Its other side says why each free video is not used.
   The old planner, with every network and any day, is behind "Choose yourself". Looks: css/43-runway.css. */

/* ---- Pure: tested in test/runway.test.mjs ---- */
/** The coming days. rows: [{day, slug}] still to go (and what went out today); late: today has no slot left. */
function rwRunway(rows, today, late = false, weeks = 8) {
  const add = (d, n) => new Date(Date.parse(`${d}T12:00Z`) + n * 864e5).toISOString().slice(0, 10), by = new Map();
  for (const x of rows) if (x.day >= today) { if (!by.has(x.day)) by.set(x.day, new Set()); by.get(x.day).add(x.slug); }
  const last = [...by.keys()].sort().pop() || "", from = late && !by.has(today) ? add(today, 1) : today;
  let gap = from; while (by.has(gap)) gap = add(gap, 1);
  const soon = []; for (let i = 0, d = from; i < 14; i++, d = add(d, 1)) if (!by.has(d)) soon.push(d);
  const monday = add(today, -((new Date(`${today}T12:00Z`).getUTCDay() + 6) % 7));
  return { last, gap, soon, videos: new Set([...by.values()].flatMap((s) => [...s])).size,
    weeks: Array.from({ length: weeks }, (_, w) => Array.from({ length: 7 }, (_, i) => { const d = add(monday, w * 7 + i); return { d, n: by.get(d)?.size || 0, past: d < from }; })) };
}
/** Why each approved video has no day: {repeat, season, net, full} lists. skipped: the proposal's own reasons, per network;
    fits(r, network): may it go there; nets: the networks the plan books on; off(r): out of season all the way. */
function rwReasons(pool, { skipped = [], nets = [], fits = () => true, off = () => false } = {}) {
  const paused = new Set(skipped.filter((s) => s.stalled || s.unearned).map((s) => s.network));
  const refused = new Set(skipped.filter((s) => s.repeats || /no approved reel/.test(s.why || "")).map((s) => s.network));
  const out = { repeat: [], season: [], net: [], full: [] };
  for (const r of pool) {
    const on = nets.filter((n) => !paused.has(n) && fits(r, n));
    out[off(r) ? "season" : !on.length ? "net" : on.some((n) => refused.has(n)) ? "repeat" : "full"].push(r);
  }
  return out;
}
/** The proposal as pictures: one tile per video and day, its networks together. only: just the days in this list. */
function rwTiles(plan, only = null) {
  const by = new Map();
  for (const p of plan || []) {
    if (only && !only.includes(p.day)) continue;
    const k = `${p.day} ${p.slug}`; if (!by.has(k)) by.set(k, { k, day: p.day, slug: p.slug, at: p.at, posts: [] });
    const t = by.get(k); t.posts.push({ net: p.network, at: p.at }); if (Date.parse(p.at) < Date.parse(t.at)) t.at = p.at;
  }
  return [...by.values()].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}

let RW = null;  // the open proposal: {tab, p, err, off: Set of tiles, only, sel, busy, bad: {tile: why}}
const rwName = (d) => new Date(`${d}T12:00Z`).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short", day: "numeric", month: lang === "ja" ? "numeric" : "short", timeZone: "UTC" });
const rwToday = () => wallOf(Date.now()).slice(0, 10);
function rwNow() {
  const now = Date.now(), today = rwToday();
  const rows = postsLog.filter((p) => p.network !== "all" && p.at && (stillToGo(p, now) || (wentOut(p, now) && dayOf(p.at) === today))).map((p) => ({ day: dayOf(p.at), slug: p.slug.replace(/^story-/, "") }));
  return rwRunway(rows, today, +wallOf(now).slice(11, 13) >= 19);
}
/** What the coming days look like, in one sentence and a shorter one. */
function rwSay(v, free) {
  if (!v.last) return [tr("rw.none"), free ? tr("rw.nonefree") : tr("rw.noneempty")];
  if (v.soon.length) return [v.soon.length === 1 ? tr("rw.soon1", { d: rwName(v.soon[0]) }) : tr("rw.soon", { n: v.soon.length }), v.soon.length === 1 ? tr("rw.until", { d: rwName(v.last) }) : tr("rw.first", { d: rwName(v.soon[0]) })];
  const full = new Date(Date.parse(`${v.gap}T12:00Z`) - 864e5).toISOString().slice(0, 10);
  return [tr("rw.full", { d: rwName(full) }), full === v.last ? tr("rw.end") : tr("rw.then", { d: rwName(v.gap), l: rwName(v.last) })];
}
const rwBars = (v, weeks = 8) => v.weeks.slice(0, weeks).map((w) => w.map((x) => `<i class="${x.past ? "past" : x.n ? `on n${Math.min(3, x.n)}` : "gap"}" title="${esc(x.past ? rwName(x.d) : `${rwName(x.d)}: ${tr(x.n === 1 ? "rw.d1" : x.n ? "rw.dn" : "rw.d0", { n: x.n })}`)}"></i>`).join(""));
/** Post: eight weeks, what they say, and the videos with no day. */
function rwRowHtml() {
  if (!postsLogIn || !overviewLoaded) return "";
  const v = rwNow(), free = trayPool().length, [say, sub] = rwSay(v, free), bars = rwBars(v);
  return `<section class="rw${v.soon.length ? " open" : ""}" aria-label="${esc(tr("rw.h"))}">
    <div class="rw-weeks" role="group" aria-label="${esc(tr("rw.weeks"))}">${v.weeks.map((w, i) => { const n = w.filter((x) => !x.past && !x.n).length, d = rwName(w[0].d);
      return `<button type="button" data-rwweek="${w[0].d}" data-kind="open" aria-label="${esc(tr(n ? "rw.week" : "rw.weekfull", { d, n }))}"><span aria-hidden="true">${bars[i]}</span><b>${esc(new Date(`${w[0].d}T12:00Z`).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: lang === "ja" ? "numeric" : "short", timeZone: "UTC" }))}</b></button>`; }).join("")}</div>
    <p class="rw-say"><b>${esc(say)}</b><span>${esc(sub)}</span></p>
    ${free ? `<button type="button" class="rw-free" data-rwopen="rest" data-kind="open"><b>${free}</b><span>${esc(tr(free === 1 ? "rw.free1" : "rw.free"))}</span></button>` : ""}</section>`;
}
/** Today: the same, in one line that leads there. */
function rwTodayHtml() {
  if (!postsLogIn || !overviewLoaded) return "";
  const mine = woByHand(); if (mine) return woPosted() ? `<a class="rw-line" href="#/posting">${ico("check", "sm")}<span>${esc(tr("wo.hand.out", { n: woPosted() }))}</span></a>` : "";  // one they posted themselves is not "booked"
  const v = rwNow(); if (!v.last) return "";
  return `<a class="rw-line" href="#/posting"><span class="rw-mini" aria-hidden="true">${rwBars(v, 4).map((w) => `<span>${w}</span>`).join("")}</span><span>${esc(rwSay(v, 0)[0])} ${esc(tr("rw.videos", { n: v.videos }))}</span></a>`;
}

/* ---- The proposal ---- */
function openPlanner(tab = "plan") {
  const v = rwNow(), days = Math.min(60, Math.max(14, Math.round((Date.parse(v.gap) - Date.parse(rwToday())) / 864e5) + 14));
  const mine = RW = { tab, p: null, err: "", off: new Set(), only: v.soon.length > 0, sel: "", busy: "", bad: {}, days };
  renderHome(true);
  requestAnimationFrame(() => document.querySelector("#home .rw-box")?.focus({ preventScroll: true }));
  post("/api/autopost/run", { what: "preview", days }).then((p) => { mine.p = p; }, (e) => { mine.err = e.message; })
    .then(() => { if (RW !== mine) return; const t = rwShown(); mine.sel = t[0]?.k || ""; renderHome(true); });
  if (!autoView && !autoLoading) loadAuto();
}
/** How far the proposal looked: what the studio says, else its daily plan's own days. */
const rwReach = () => Number(RW?.p?.days) || Number(autoView?.settings?.plan?.aheadDays) || 14;
/** Its empty days inside that reach. */
function rwGaps() {
  const v = rwNow(), end = Date.parse(`${rwToday()}T12:00Z`) + (rwReach() - 1) * 864e5;
  return v.weeks.flat().filter((x) => !x.past && !x.n && Date.parse(`${x.d}T12:00Z`) <= end).map((x) => x.d);
}
const rwShown = () => rwTiles((RW?.p?.plan || []).filter((p) => overview.reels.some((r) => r.slug === p.slug)), RW?.only && rwGaps().length ? rwGaps() : null);
/** A video that answers a question waits for the question: left out with it. */
const rwIn = (tiles) => { const off = new Set(tiles.filter((t) => RW.off.has(t.k)).map((t) => t.slug)), asks = new Map(overview.reels.filter((r) => r.ask?.id).map((r) => [r.ask.id, r.slug]));
  return tiles.filter((t) => { const a = overview.reels.find((r) => r.slug === t.slug)?.answer?.id, q = a && asks.get(a); return !RW.off.has(t.k) && !(q && off.has(q)); }); };
function rwTile(t, into) {
  const r = overview.reels.find((x) => x.slug === t.slug), on = into.includes(t), name = reelName(t.slug), bad = RW.bad[t.k];
  return `<li class="rw-t${on ? "" : " out"}${RW.sel === t.k ? " sel" : ""}"><button type="button" class="rw-pic" data-rwsel="${esc(t.k)}" data-kind="open" aria-pressed="${RW.sel === t.k}" aria-label="${esc(tr("rw.watch", { t: name }))}">${r?.hook ? `<img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy">` : ico("film")}</button>
    <button type="button" class="icon rw-x" data-rwoff="${esc(t.k)}" data-kind="quiet" ${RW.busy ? "disabled" : ""} aria-pressed="${!on}" aria-label="${esc(tr(on ? "rw.leave" : "rw.take", { t: name }))}" title="${esc(tr(on ? "rw.leave" : "rw.take", { t: name }))}">${ico(on ? "x" : "plus", "sm")}</button>
    <p><b>${esc(wallOf(Date.parse(t.at)).slice(11, 16))}</b>${t.posts.map((p) => netLogo(chOf(p.net), "sm")).join("")}<span lang="ja">${esc(name)}</span></p>${bad ? `<p class="bad">${ico("alert", "sm")} ${esc(bad)}</p>` : ""}</li>`;
}
/** Nothing to propose: why, and the way on. */
function rwNothing() {
  const wait = needsReview().length, plan = autoView?.settings?.plan, ready = POST_NETS.some((n) => planBooks(n) && planReady(n) && (autoView?.ready ? autoView.ready[n] : true)), v = rwNow();
  const key = (href, icon, words, kind) => `<a class="btn primary" href="${href}" data-rwclose="1" data-kind="${kind}">${ico(icon, "sm")}${esc(tr(words))}</a>`;
  if (!trayPool().length && !RW.p?.approved) return [tr(wait === 1 ? "rw.nowait1" : wait ? "rw.nowait" : "rw.nofree", { n: wait }), "", wait ? key("#/review", "eye", "rp.towatch", "open") : key("#/reels", "clapper", "rp.new", "make")];
  if (!ready) return [tr("rw.nonet"), tr("rw.nonetsub"), key("#/accounts", "link", "rv.nonet.go", "bring")];
  if (rwGaps().length) return [tr("rw.nofit"), tr("rw.nofitsub"), key("#/reels", "clapper", "rp.new", "make")];
  const on = new Date(Date.parse(`${v.gap}T12:00Z`) - (rwReach() - 1) * 864e5).toISOString().slice(0, 10);
  return [tr("rw.allfull", { n: rwReach() }), tr(plan?.on === false ? "rw.gapoff" : "rw.gapauto", { d: rwName(v.gap), o: rwName(on) }), ""];
}
function rwPlanHtml() {
  if (RW.err) return `<div class="rw-none"><h4>${esc(tr("rw.err"))}</h4><p>${esc(RW.err)}</p><button type="button" class="primary" data-rwopen="plan" data-kind="bring">${ico("refresh", "sm")}${esc(tr("rw.again"))}</button></div>`;
  if (!RW.p) return `<div class="loading-block rw-none" role="status"><span class="spin"></span><span>${esc(tr("rw.looking"))}</span></div>`;
  const tiles = rwShown();
  if (!tiles.length) { const [h, p, act] = rwNothing(); return `<div class="rw-none"><h4>${esc(h)}</h4>${p ? `<p>${esc(p)}</p>` : ""}${act}</div>`; }
  const into = rwIn(tiles), days = [...new Set(tiles.map((t) => t.day))], sel = tiles.find((t) => t.k === RW.sel) || tiles[0], r = overview.reels.find((x) => x.slug === sel.slug);
  return `<div class="rw-body"><ol class="rw-days">${days.map((d) => `<li><h4>${esc(rwName(d))}</h4><ul>${tiles.filter((t) => t.day === d).map((t) => rwTile(t, into)).join("")}</ul></li>`).join("")}</ol>
    <div class="rw-see">${fwPlayer(r, `aria-label="${esc(reelName(sel.slug))}"`)}</div></div>`;
}
/** The other side: every approved video with no day, by why. */
function rwRestHtml() {
  const placed = new Set((RW.p?.plan || []).map((p) => p.slug)), pool = trayPool().filter((r) => !placed.has(r.slug)), wait = needsReview();
  const off = overview.reels.filter((r) => !r.house && r.rendered && r.status === "approved" && isSkipped(r.slug) && reelState(r) === "skip");
  const nets = POST_NETS.filter((n) => planBooks(n) && planReady(n) && !planLeaves(n) && chanOf(n) && !chanOf(n).off), end = new Date(Date.now() + (rwReach() - 1) * 864e5).toISOString().slice(0, 10);
  const why_ = RW.p ? rwReasons(pool, { skipped: RW.p.skipped, nets, fits: planFits, off: (r) => offSeason(r.seasonSeen, rwToday()) && offSeason(r.seasonSeen, end) }) : null;
  const cap = autoView?.settings?.plan?.perWeek || 5;
  const row = (k, xs, act = "", vars = {}) => (xs.length ? `<li><b>${xs.length}</b><div><h4>${esc(tr(`rw.w.${k}`, vars))}</h4><p>${esc(tr(`rw.w.${k}2`, vars))}</p></div><span class="rw-pics">${xs.filter((r) => r.hook).slice(0, 7).map((r) => `<a href="#/${vxType(r) === "explainer" ? "explainer" : "reel"}/${esc(r.slug)}" title="${esc(reelName(r.slug))}" aria-label="${esc(reelName(r.slug))}" data-rwclose="1"><img src="${thumb(r.hook, 120)}&v=${r.updated || 0}" alt="" loading="lazy"></a>`).join("")}</span>${act}</li>` : "");
  const go = (href, words, kind = "open") => `<a class="btn" href="${href}" data-rwclose="1" data-kind="${kind}">${esc(tr(words))}</a>`;
  const rows = [row("yes", wait, go("#/review", "rp.review")),
    ...(why_ ? [row("repeat", why_.repeat, go("#/footage/seen", "rw.a.seen")), row("full", why_.full, `<button type="button" data-rwhand="1" data-kind="open">${esc(tr("rw.hand"))}</button>`, { n: cap, d: rwReach() }), row("season", why_.season), row("net", why_.net, go("#/accounts", "rv.nonet.go", "bring"))] : []),
    row("off", off, go("#/posting/reels", "rw.a.off"))].join("");
  return `${!why_ && !RW.err ? `<div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("rw.looking"))}</span></div>` : RW.err ? `<p class="bad">${ico("alert", "sm")} ${esc(RW.err)}</p>` : ""}${rows ? `<ul class="rw-rest">${rows}</ul>` : why_ ? `<div class="rw-none"><h4>${esc(tr("rw.allin"))}</h4></div>` : ""}`;
}
function rwHtml() {
  const tiles = RW.p ? rwShown() : [], into = rwIn(tiles), posts = into.flatMap((t) => t.posts), yts = posts.filter((p) => p.net === "youtube").length, all = RW.p ? rwTiles(RW.p.plan).length : 0;
  const tab = (k, words) => `<button type="button" role="tab" aria-selected="${RW.tab === k}" class="${RW.tab === k ? "on" : ""}" data-rwtab="${k}">${esc(words)}</button>`;
  return `<div class="lightbox" data-rwclose="1"><div class="lb-card planner rw-box" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(tr("rw.plan"))}">
    <div class="pk-head"><h3>${ico("cal")} ${esc(tr("rw.plan"))}${why("rw.lead")}</h3><span class="grow"></span><button type="button" data-rwclose="1" data-kind="quiet">${ico("x", "sm")}${esc(tr("src.close"))}</button></div>
    <div class="rw-top"><nav class="tabs" role="tablist">${tab("plan", tr("rw.t.plan"))}${tab("rest", tr("rw.t.rest"))}</nav>
      ${RW.tab === "plan" && RW.p && rwGaps().length && all ? `<label class="switch"><input type="checkbox" data-rwonly="1" ${RW.only ? "checked" : ""} ${RW.busy ? "disabled" : ""}><span>${esc(tr("rw.only"))}</span></label>` : ""}</div>
    ${RW.tab === "plan" ? rwPlanHtml() : rwRestHtml()}
    <div class="row rw-foot">${RW.tab === "plan" && tiles.length ? `<span>${esc(tr("rw.sum", { n: new Set(into.map((t) => t.slug)).size, p: posts.length, d: new Set(into.map((t) => t.day)).size }))}${yts ? whyText(tr("plan.ytwarn", { n: yts })) : ""}</span>` : ""}<span class="grow"></span>
      ${RW.tab === "plan" ? `<button type="button" data-rwhand="1" data-kind="open" ${RW.busy ? "disabled" : ""}>${esc(tr("rw.hand"))}</button>` : ""}
      ${RW.tab === "plan" && tiles.length ? `<button type="button" class="primary" data-rwbook="1" data-kind="send" ${posts.length && !RW.busy ? "" : "disabled"}>${ico("cal", "sm")}${esc(RW.busy || tr(posts.length === 1 ? "rw.book1" : "rw.book", { n: posts.length }))}</button>` : ""}</div>
  </div></div>`;
}
/** Book what is shown and not left out. The window may be closed meanwhile: it goes on, and says how it ended. */
async function rwBook() {
  const mine = RW, into = rwIn(rwShown()), rows = into.flatMap((t) => t.posts.map((p) => ({ k: t.k, slug: t.slug, net: p.net, at: p.at })));
  if (mine.busy || !rows.length) return;
  mine.bad = {};
  const { ok, failed } = await planBook(rows, (s) => { mine.busy = s; if (RW === mine) renderHome(true); });
  mine.busy = "";
  for (const f of failed) mine.bad[f.x.k] = `${NET_NAME[f.x.net] || f.x.net}: ${f.why}`;
  await loadPosting(); await loadOverview();
  if (failed.length && RW === mine) { const left = new Set(failed.map((f) => `${f.x.k} ${f.x.net}`)); mine.p.plan = mine.p.plan.filter((p) => !rows.some((x) => x.slug === p.slug && x.net === p.network && x.at === p.at) || left.has(`${p.day} ${p.slug} ${p.network}`)); mine.only = false; }
  else if (RW === mine) RW = null;
  renderHome(true);
  toast(`${ico(failed.length ? "alert" : "check", "sm")} ${esc(tr("plan.done", { n: ok }))}${failed.length ? `<br>${planFailed(failed)}` : ""}`, failed.length ? 12000 : 5000);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-rwweek], [data-rwopen], [data-rwsel], [data-rwoff], [data-rwtab], [data-rwhand], [data-rwbook]");
  if (t?.dataset.rwweek) { const m = t.dataset.rwweek, today = rwToday(); LANES.start = m < today ? today : m; LANES.focus = null; postView = "lanes"; postTab = "schedule"; location.hash = `#/posting/${tcViewSlug("lanes")}`; return renderHome(true); }
  if (t?.dataset.rwopen) return openPlanner(t.dataset.rwopen);
  if (!RW) return;
  if (!t) { if (e.target.matches?.(".lightbox[data-rwclose]") || e.target.closest?.(":is(a, button)[data-rwclose]")) { RW = null; renderHome(true); } return; }
  if (t.dataset.rwtab) RW.tab = t.dataset.rwtab;
  else if (t.dataset.rwsel) { RW.sel = t.dataset.rwsel; renderHome(true); return fwStart(); }
  else if (t.dataset.rwoff) { const k = t.dataset.rwoff; RW.off.has(k) ? RW.off.delete(k) : RW.off.add(k); }
  else if (t.dataset.rwhand) { RW = null; return openPlannerByHand(); }
  else if (t.dataset.rwbook) return rwBook();
  renderHome(true);
});
document.addEventListener("change", (e) => { if (RW && e.target.matches?.("[data-rwonly]")) { RW.only = e.target.checked; renderHome(true); } });
document.addEventListener("keydown", (e) => {
  if (!RW || page !== "posting") return;
  if (e.key === "Escape") { RW = null; renderHome(true); document.getElementById("openPlanner")?.focus({ preventScroll: true }); return; }
  if (e.key === "Tab") rwTab(e, ".rw-box");
});
/** The keyboard stays in the open window. */
function rwTab(e, sel) {
  const box = document.querySelector(`#home ${sel}`), all = [...(box?.querySelectorAll("a[href], button:not(:disabled), input:not(:disabled), video[controls]") || [])]; if (!all.length) return;
  const i = all.indexOf(document.activeElement), to = e.shiftKey ? (i <= 0 ? all.at(-1) : null) : i === all.length - 1 || i < 0 ? all[0] : null;
  if (to) { e.preventDefault(); to.focus(); }
}
addEventListener("hashchange", () => { if (RW) { RW = null; renderHome(true); } });  // Back closes it
// A redraw keeps the place in the list.
document.addEventListener("scroll", (e) => { if (RW && e.target.matches?.(".rw-days, .rw-rest")) RW.top = e.target.scrollTop; }, true);
const rwAfter = () => { const el = RW?.top ? document.querySelector("#home :is(.rw-days, .rw-rest)") : null; if (el) el.scrollTop = RW.top; };

Object.assign(I18N.en, {
  "rw.h": "The coming weeks", "rw.weeks": "Open a week", "rw.week": "Week of {d}: {n} days with no post", "rw.weekfull": "Week of {d}: a post every day", "rw.d0": "no post", "rw.d1": "1 video", "rw.dn": "{n} videos",
  "rw.full": "A post every day until {d}.", "rw.then": "First empty day: {d}. Booked until {l}.", "rw.end": "Nothing is booked after that.", "rw.soon": "{n} of the next 14 days have no post.", "rw.soon1": "{d} has no post.", "rw.first": "The first is {d}.", "rw.until": "Booked until {d}.",
  "rw.none": "No post is booked.", "rw.nonefree": "Approved videos are ready. Look at a plan and book it.", "rw.noneempty": "Approve a video in Review first.", "rw.free": "approved videos have no day: why?", "rw.free1": "approved video has no day: why?", "rw.videos": "Videos booked: {n}.",
  "rw.fill": "Fill {n} empty days", "rw.fill1": "Fill the empty day",
  "rw.plan": "Plan posts", "rw.lead": "A proposal by the same rules as the daily plan: one post a day and five a week on each network, nothing viewers just saw, nothing out of season. Nothing is booked until you press the button.",
  "rw.t.plan": "Proposal", "rw.t.rest": "Not used, and why", "rw.only": "Only the empty days", "rw.looking": "Finding videos that fit…", "rw.watch": "Watch: {t}", "rw.leave": "Leave out: {t}", "rw.take": "Put back: {t}",
  "rw.sum": "Videos {n} · posts {p} · days {d}", "rw.book": "Book {n} posts", "rw.book1": "Book 1 post", "rw.hand": "Choose yourself", "rw.err": "The plan could not be made.", "rw.again": "Try again",
  "rw.nowait": "{n} videos wait for your yes first.", "rw.nowait1": "1 video waits for your yes first.", "rw.nofree": "No approved video is free.", "rw.nonet": "No network is connected yet.", "rw.nonetsub": "Connect one, or choose days yourself and get a reminder.",
  "rw.nofit": "No free video fits the empty days.", "rw.nofitsub": "They repeat what viewers just saw, or a network has its posts for the week. A video from other footage would fit.",
  "rw.allfull": "The next {n} days are taken.", "rw.gapauto": "The first empty day is {d}. The daily plan fills it from {o}.", "rw.gapoff": "The first empty day is {d}. The daily plan is off, so choose a video for it yourself.", "rw.allin": "Every approved video has a day.",
  "rw.w.yes": "Waiting for your yes", "rw.w.yes2": "Only an approved video is booked.", "rw.w.repeat": "Too close to what viewers just saw", "rw.w.repeat2": "The same scenes, headline or story as a post near the free days.", "rw.w.full": "Waiting for a free place", "rw.w.full2": "At most {n} posts a week on each network. The plan looks {d} days ahead.",
  "rw.w.season": "For another season", "rw.w.season2": "They come back when their season does.", "rw.w.net": "No connected network fits", "rw.w.net2": "Too long, or made for a network that is off or paused.", "rw.w.off": "Set to Don't post", "rw.w.off2": "You can change that at each video.", "rw.a.seen": "See what repeats", "rw.a.off": "See them",
  "rw.next7": "{n} of the next 7 days have no post.", "rw.today1": "{d} has no post.",
});
Object.assign(I18N.ja, {
  "rw.h": "これからの週", "rw.weeks": "週を開く", "rw.week": "{d}の週：投稿のない日が{n}日", "rw.weekfull": "{d}の週：毎日投稿があります", "rw.d0": "投稿なし", "rw.d1": "1本", "rw.dn": "{n}本",
  "rw.full": "{d}まで毎日投稿があります。", "rw.then": "最初の空き：{d}。予約は{l}まで。", "rw.end": "その先の予約はありません。", "rw.soon": "これから14日のうち{n}日は投稿がありません。", "rw.soon1": "{d}は投稿がありません。", "rw.first": "最初は{d}です。", "rw.until": "予約は{d}まで。",
  "rw.none": "予約はまだありません。", "rw.nonefree": "承認済みの動画があります。計画を見て予約しましょう。", "rw.noneempty": "先に「確認」で動画を承認してください。", "rw.free": "本の承認済み動画は、投稿日が未定です。理由は？", "rw.free1": "本の承認済み動画は、投稿日が未定です。理由は？", "rw.videos": "予約済みの動画は{n}本。",
  "rw.fill": "空いている{n}日を埋める", "rw.fill1": "空いている日を埋める",
  "rw.plan": "投稿を計画", "rw.lead": "毎日の自動予約と同じルールの提案です。SNSごとに1日1本・週5本まで。視聴者が見たばかりのものや季節外れのものは入れません。ボタンを押すまで何も予約しません。",
  "rw.t.plan": "提案", "rw.t.rest": "使わない動画と理由", "rw.only": "空いている日だけ", "rw.looking": "合う動画を探しています…", "rw.watch": "見る：{t}", "rw.leave": "外す：{t}", "rw.take": "戻す：{t}",
  "rw.sum": "動画{n}本・投稿{p}件・{d}日", "rw.book": "{n}件を予約", "rw.book1": "1件を予約", "rw.hand": "自分で選ぶ", "rw.err": "計画を作れませんでした。", "rw.again": "もう一度",
  "rw.nowait": "先に、{n}本があなたのOKを待っています。", "rw.nowait1": "先に、1本があなたのOKを待っています。", "rw.nofree": "空いている承認済みの動画はありません。", "rw.nonet": "まだSNSがつながっていません。", "rw.nonetsub": "つなぐか、自分で日を選んでリマインダーを受け取れます。",
  "rw.nofit": "空いている日に合う動画がありません。", "rw.nofitsub": "見せたばかりの内容とくり返しになるか、その週の本数に達しています。別の素材の動画なら入れられます。",
  "rw.allfull": "これから{n}日は埋まっています。", "rw.gapauto": "最初の空きは{d}です。自動予約が{o}から埋めます。", "rw.gapoff": "最初の空きは{d}です。自動予約がオフなので、自分で動画を選んでください。", "rw.allin": "承認済みの動画は、すべて日が決まっています。",
  "rw.w.yes": "あなたのOK待ち", "rw.w.yes2": "予約するのは承認した動画だけです。", "rw.w.repeat": "見せたばかりの内容とくり返し", "rw.w.repeat2": "空いている日の近くの投稿と、場面・見出し・話が同じです。", "rw.w.full": "空きを待っています", "rw.w.full2": "SNSごとに週{n}本まで。計画は{d}日先まで見ます。",
  "rw.w.season": "別の季節の動画", "rw.w.season2": "その季節になると、また候補に入ります。", "rw.w.net": "つないだSNSに合いません", "rw.w.net2": "長すぎるか、オフや休止中のSNS向けです。", "rw.w.off": "「投稿しない」に設定", "rw.w.off2": "動画ごとに変えられます。", "rw.a.seen": "くり返しを見る", "rw.a.off": "動画を見る",
  "rw.next7": "これから7日のうち{n}日は投稿がありません。", "rw.today1": "{d}は投稿がありません。",
});
