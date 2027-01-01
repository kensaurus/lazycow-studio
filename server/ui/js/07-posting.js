/* ---------- Post › Week (batch A): the default Posting view ----------
   The week's posts as lanes (laneSvg): one row per network, one column per day, today in yellow, holidays and events
   over their day. Drag a post the studio holds to another day (optimistic, with Undo); drag an approved reel from the
   tray onto an empty slot, or pick one and then a slot, and a confirm chip says what will happen before anything is
   booked (booking is outward facing). The booking itself is Plan posts' (runPlanner): the same routes, planFits rules
   and BOOK_AHEAD limits. Arrow keys move, Enter opens a post, Alt+←/→ moves the focused post a day. */
function lnSlotAt(net, day) {
  const dow = new Date(day + "T12:00Z").getUTCDay(), times = takenTimes(net), slots = slotsOf(net);
  const s = slots.find((x) => (x.dow < 0 || x.dow === dow) && slotFree(times, zonedIso(`${day}T${x.hm}`))) || slots.find((x) => slotFree(times, zonedIso(`${day}T${x.hm}`)));
  return s ? zonedIso(`${day}T${s.hm}`) : "";
}
/* Why a reel cannot be booked in that slot, in one sentence; "" when it can. */
function lnWhyNot(slug, net, day) {
  const r = overview.reels.find((x) => x.slug === slug), n = NET_NAME[net] || net;
  if (!r) return tr("ln.w.gone");
  if (!planFits(r, net)) return net === "gbp" && r.faces > 0 ? tr("ln.w.faces") : postState(r.slug)[net] ? tr("ln.w.already", { n }) : net === "linkedin" ? tr("ln.w.long") : tr("ln.w.fit", { n });
  return lnSlotShut(net, day);
}
function lnKey() {
  return `<p class="lnkey">${["booked", "studio", "hand", "bad", "out", "gap"].map((s) => `<span><i class="k s-${s}" aria-hidden="true"></i>${esc(lnStateName(s))}</span>`).join("")}</p>`;
}
function lnWeekDays() {
  const today = wallOf(Date.now()).slice(0, 10);
  if (!LANES.start) LANES.start = today;
  if (LANES.focus?.day) {
    const f = LANES.focus.day, end = Array.from({ length: 6 }).reduce((d) => nextDay(d), LANES.start);
    if (f < LANES.start || f > end) LANES.start = f >= today && Date.parse(f) - Date.parse(today) < 7 * 864e5 ? today : f;
  }
  const days = [LANES.start];
  while (days.length < 7) days.push(nextDay(days[days.length - 1]));
  return { today, days };
}
/* The newest first: a reel approved a minute ago stood at place 34 of 60, behind "36 more". The posting plan keeps its own order. */
function trayPool() { return overviewLoaded ? plannerPool(true).sort((a, b) => (b.updated || 0) - (a.updated || 0)) : []; }
function lanesWeekHtml() {
  if (HOLIDAYS === null) loadHolidays();
  const { today, days } = lnWeekDays();
  const d = laneData(days, { only: postNet, kind: vxPostSel });
  const evs = (ideasRes.events?.events || []).flatMap((e) => (e.dates?.length ? e.dates : [e.first]).filter(Boolean).map((x) => ({ d: x, t: e.title, url: e.url })));
  const model = { id: "lnWeek", mode: "chips", rows: d.rows, days, items: d.items, gaps: d.gaps, today, events: evs, counts: true, drop: true,
    label: tr("ln.label"), hint: LANES.pick ? tr("ln.picked", { s: reelName(LANES.pick) }) : tr("ln.hint"), corner: `<span>${esc(tr("ln.nets"))}</span>`,
    sig: JSON.stringify([lang, d.items.map((x) => [x.id, x.day, x.hm, x.state]), [...d.gaps], !!LANES.pending]),
    act: (kind, c) => lnOpen(c), move: (p, day) => { const why = lnMoveWhyNot(p, day); if (why) toast(`${ico("info", "sm")} ${esc(why)}`, 5000); else lnMoveTo(p.id, zonedIso(`${day}T${p.hm}`)); } };
  const L = lang === "ja" ? "ja-JP" : "en-GB", fmt = (x) => new Date(x + "T12:00:00Z").toLocaleDateString(L, { day: "numeric", month: "short", timeZone: "UTC" });
  // An empty slot was clicked first (25 Dec 2026: that drew a border and nothing more): the tray is for that slot now.
  const slot = LANES.slot && days.includes(LANES.slot.day) ? LANES.slot : (LANES.slot = null), all = trayPool();
  // For a slot, first the approved reels that go out on another network from today on: the tray alone holds only those booked nowhere.
  const also = slot ? new Set(postsLog.filter((p) => holdsSlot(p) && p.network !== slot.net && Date.parse(p.at) > Date.now()).sort((a, b) => Date.parse(b.at) - Date.parse(a.at)).map((p) => p.slug)) : null;
  const pool = slot ? [...new Set([...[...also].map((s) => overview.reels.find((r) => r.slug === s)).filter((r) => r?.status === "approved"), ...all])].filter((r) => !lnWhyNot(r.slug, slot.net, slot.day) && !offSeason(r.seasonSeen, slot.day)) : all, shown = slot ? pool : pool.slice(0, 24), live = d.items.filter((x) => x.state !== "out").length;
  // BL-210 (30 Nov 2026): on a phone the tray folds to its title (420 px of a 1,885 px page; dragging needs a mouse).
  const trayOpen = !!slot || !matchMedia("(max-width: 700px)").matches;
  const forSlot = slot ? `<div class="tray-for">${netLogo(chOf(slot.net), "sm")}<b>${esc(whenText(lnSlotAt(slot.net, slot.day)))}</b><span>${esc(tr(pool.length ? "ln.forslot" : "ln.forslot0"))}</span><button type="button" class="linkbtn" data-lnslotoff="1">${esc(tr("ln.cancel"))}</button></div>` : "";
  const tray = pool.length || slot ? `<aside class="tray${slot ? " for" : ""}" aria-label="${esc(tr("ln.tray"))}"><details class="tray-fold" ${trayOpen ? "open" : ""}><summary><h4><span>${esc(tr("ln.tray"))}</span><b>${pool.length}</b></h4>${whySum("ln.trayhint")}</summary>${forSlot}
      <ul class="tray-list">${shown.map((r) => `<li><button type="button" class="tray-r${LANES.pick === r.slug ? " on" : ""}" draggable="true" data-trayslug="${esc(r.slug)}" aria-pressed="${LANES.pick === r.slug}" title="${esc(reelName(r.slug))}">
        <span class="tr-th" style="background-image:url('${r.hook ? thumb(r.hook, 120) + "&v=" + (r.updated || 0) : ""}')"></span><span class="tr-n" lang="ja">${esc(reelName(r.slug))}</span>${also?.has(r.slug) ? `<span class="tr-also">${[...new Set(postsLog.filter((p) => p.slug === r.slug && holdsSlot(p)).map((p) => chOf(p.network)))].map((c) => netLogo(c, "sm")).join("")}</span>` : ""}</button></li>`).join("")}</ul>
      ${pool.length > shown.length ? `<button type="button" class="linkbtn tray-more" data-wnplan="1">${esc(tr("ln.traymore", { n: pool.length - shown.length }))}</button>` : ""}</details></aside>` : "";
  return `<div class="lnwrap${tray ? " withtray" : ""}">
    <div class="lnmain">
      <div class="calnav lnnav"><button class="icon" data-lnweek="-7" aria-label="${esc(tr("ln.prev"))}" title="${esc(tr("ln.prev"))}">${ico("chev-l", "sm")}</button>
        <h3 aria-level="2">${esc(`${fmt(days[0])} – ${fmt(days[6])}`)}</h3><button class="icon" data-lnweek="7" aria-label="${esc(tr("ln.next"))}" title="${esc(tr("ln.next"))}">${ico("chev-r", "sm")}</button>
        <button data-lnweek="0" ${days[0] === today ? "disabled" : ""}>${tr("cal.today")}</button><span class="meta">${tr("ln.count", { n: live })}</span></div>
      ${d.rows.length ? laneSvg(model).replace(`<p class="ln-read`, `${lnConfirmHtml()}<p class="ln-read`) : `<p class="note">${tr("posting.none")}</p>`}
      ${lnKey().replace(/<\/p>$/, `<span title="${esc(tr("tc.testwhy", { h: "19:00" }))}"><span class="tc-test">${esc(tr("tc.test"))}</span></span></p>`)}
    </div>${tray}</div>`;
}
function lnOpen(c) {
  if (c.p) return openDrawer(c.p.slug, c.p.row);
  if (LANES.pick) {
    const why = lnWhyNot(LANES.pick, c.net, c.day);
    if (why) { toast(`${ico("info", "sm")} ${esc(why)}`, 5000); lnRead(c.m, why); return; }
    return lnPropose(LANES.pick, c.net, c.day);
  }
  const shut = lnSlotShut(c.net, c.day);
  LANES.pending = null; LANES.slot = shut ? null : { net: c.net, day: c.day };
  renderHome(true);
  if (shut) { toast(`${ico("info", "sm")} ${esc(shut)}`, 5000); return lnRead(c.m, shut); }  // said, not left to be guessed
  if (matchMedia("(max-width: 1100px)").matches) requestAnimationFrame(() => document.querySelector(".tray")?.scrollIntoView({ block: "nearest", behavior: moCalm() ? "auto" : "smooth" }));  // the tray is under the week there
}
/* Why no reel at all can be booked on this network that day; "" when one can (a reel's own reasons: lnWhyNot). */
function lnSlotShut(net, day) {
  const n = NET_NAME[net] || net, today = wallOf(Date.now()).slice(0, 10), ahead = Math.round((Date.parse(day + "T12:00Z") - Date.parse(today + "T12:00Z")) / 864e5);
  if (!netsInUse().includes(net)) return tr("ln.w.off", { n });
  if (!planReady(net)) return tr("ln.w.connect", { n });
  if (day < today) return tr("ln.w.past");
  if (planBooks(net) && ahead >= (BOOK_AHEAD[net] ?? 9999)) return tr("ln.w.ahead", { n, d: BOOK_AHEAD[net] });
  if (postsLog.some((p) => p.network === net && holdsSlot(p) && dayOf(p.at) === day)) return tr("ln.taken", { n });
  if (sentTo(net).some((x) => x.day === day)) return tr("ln.sending", { n });
  return lnSlotAt(net, day) ? "" : tr("ln.soon");
}
function lnPropose(slug, net, day) {
  LANES.pending = { slug, net, day, at: lnSlotAt(net, day) }; LANES.pick = null; LANES.slot = null;
  const m = LANES.m.lnWeek; if (m) LANES.cur.lnWeek = { r: Math.max(0, m.rows.findIndex((x) => x.key === net)), d: Math.max(0, m.days.indexOf(day)) };
  renderHome(true);
  requestAnimationFrame(() => document.querySelector(".lnconfirm [data-lnbook]")?.focus({ preventScroll: true }));
}
function lnConfirmHtml() {
  const x = LANES.pending; if (!x) return "";
  const r = overview.reels.find((z) => z.slug === x.slug), n = NET_NAME[x.net] || x.net;
  const how = x.net === "youtube" ? tr("ln.how.yt") : chromeBooks(x.net) ? tr("ln.how.chrome", { n }) : STUDIO_NETS.includes(x.net) ? tr("ln.how.studio") : tr("ln.how.hand");
  const hook = r?.hookText, DAY = 864e5, rep = hook && postsLog.some((p) => p.network === x.net && holdsSlot(p) && p.at && overview.reels.find((z) => z.slug === p.slug)?.hookText === hook && Math.abs(new Date(p.at) - new Date(x.at)) <= 14 * DAY);
  const hand = !planBooks(x.net), ask = tr(hand ? "ln.askr" : "ln.ask", { s: reelName(x.slug) });  // a reminder is never called a booking
  return `<div class="lnconfirm" role="dialog" aria-label="${esc(ask)}">
    <span class="lc-th" style="background-image:url('${r?.hook ? thumb(r.hook, 120) : ""}')" aria-hidden="true"></span>
    <div class="lc-txt"><b>${esc(ask)}</b><span class="meta">${netLogo(chOf(x.net), "sm")} ${esc(n)} · ${esc(whenText(x.at))}</span><span class="meta">${esc(how)}</span>
      ${rep ? `<span class="meta warnline">${ico("alert", "sm")} ${esc(tr("ln.repeat", { n }))}</span>` : ""}${offSeason(r?.seasonSeen, x.day) ? `<span class="meta warnline">${ico("alert", "sm")} ${esc(tr("ln.offseason", { s: tr(SEASON_KEY[r.seasonSeen]) }))}</span>` : ""}</div>
    <div class="lc-acts"><button type="button" class="primary" data-lnbook="1" ${x.busy ? "disabled" : ""} data-kind="send">${ico("send", "sm")}${esc(tr(hand ? "ln.bookr" : x.busy ? "ln.booking" : "ln.book"))}</button><button type="button" data-lncancel="1" data-kind="quiet">${esc(tr("ln.cancel"))}</button></div></div>`;
}
/* Book one post where that network books: your Chrome, the studio itself, or a plan to post by hand. */
async function planPut(x) {
  if (planBooks(x.net)) {  // older reels may not have this network's files yet
    const d = await api("/api/reel?slug=" + encodeURIComponent(x.slug));
    if (!d.channels?.some((c) => c.name === chOf(x.net) && c.files?.some((name) => /\.mp4$/i.test(name)))) await post("/api/package", { slug: x.slug, channels: [chOf(x.net)] });
  }
  if (chromeBooks(x.net)) await post("/api/helper/schedule", { slug: x.slug, network: x.net, at: x.at });
  else if (STUDIO_NETS.includes(x.net)) await post("/api/publish", { slug: x.slug, network: x.net, at: x.at });
  else await post("/api/posts/plan", { slug: x.slug, network: x.net, at: x.at });
}
/* Book one reel in one slot, the way Plan posts books each of its rows. */
async function lnBook() {
  const x = LANES.pending; if (!x || x.busy) return;
  x.busy = true; x.t = Date.now(); LANES.sent.push(x); renderHome(true);
  const n = NET_NAME[x.net] || x.net;
  try {
    if (x.net === "youtube") {
      await post("/api/youtube/upload", { slug: x.slug, at: x.at, privacy: "private" });
      toast(`${ico("clock", "sm")} ${esc(tr("ln.ytup", { s: reelName(x.slug) }))}`, 7000);
    } else {
      await planPut(x);
      toast(`${ico("check", "sm")} ${esc(tr(planBooks(x.net) ? "ln.booked" : "ins.reminder", { s: reelName(x.slug), n, t: whenText(x.at) }))}`, 6000);
    }
    if (LANES.pending === x) LANES.pending = null;  // another slot may have been opened meanwhile
  } catch (err) { x.busy = false; LANES.sent = LANES.sent.filter((s) => s !== x); toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  await loadPosting();
}
/* Move a post the studio holds to another time: on the page at once, then on the server; Undo moves it back. */
async function lnMoveTo(id, at, undo = false) {
  const row = postsLog.find((p) => p.id === id); if (!row) return;
  const was = row.at;
  row.at = at; renderHome(true);
  try {
    await post("/api/posts/move", { id, at });
    toast(undo ? `${ico("check", "sm")} ${esc(tr("ln.undone"))}` : `${ico("check", "sm")} ${esc(tr("mv.done", { s: reelName(row.slug), n: NET_NAME[row.network] || row.network, t: whenText(at) }))} <button type="button" class="linkbtn" data-lnundo="${id}" data-lnat="${esc(was)}">${esc(tr("ln.undo"))}</button>`, undo ? 3000 : 9000);
  } catch (err) { row.at = was; renderHome(true); toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  loadPosting();
}
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-lnweek], [data-trayslug], [data-lnslotoff], [data-lnbook], [data-lncancel], [data-lnundo]");
  if (!t) return;
  if (t.dataset.lnweek !== undefined) {
    const step = +t.dataset.lnweek, today = wallOf(Date.now()).slice(0, 10);
    LANES.start = !step ? today : wallOf(Date.parse((LANES.start || today) + "T12:00Z") + step * 864e5, "UTC").slice(0, 10);
    renderHome(true); return;
  }
  if (t.dataset.lnslotoff) { LANES.slot = null; renderHome(true); return; }
  if (t.dataset.trayslug && LANES.slot) { lnPropose(t.dataset.trayslug, LANES.slot.net, LANES.slot.day); return; }
  if (t.dataset.trayslug) { LANES.pick = LANES.pick === t.dataset.trayslug ? null : t.dataset.trayslug; LANES.pending = null; renderHome(true); if (LANES.pick) document.querySelector("#lnWeek .ln-svg")?.focus({ preventScroll: true }); return; }
  if (t.dataset.lnbook) { await lnBook(); return; }
  if (t.dataset.lncancel) { LANES.pending = null; renderHome(true); return; }
  if (t.dataset.lnundo) { t.disabled = true; await lnMoveTo(+t.dataset.lnundo, t.dataset.lnat, true); }
});
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && (LANES.pending || LANES.pick || LANES.slot) && page === "posting") { LANES.pending = null; LANES.pick = null; LANES.slot = null; renderHome(true); } });
/* The tray's reels, dragged onto the lanes (a pick and a click does the same, for touch and keyboards). */
document.addEventListener("dragstart", (e) => {
  const t = e.target.closest?.("[data-trayslug]"); if (!t) return;
  LANES.dragSlug = t.dataset.trayslug; LANES.pending = null;
  e.dataTransfer.effectAllowed = "copy"; e.dataTransfer.setData("text/plain", t.dataset.trayslug);
});
document.addEventListener("dragover", (e) => {
  const svg = e.target.closest?.(".ln-svg"); if (!svg || !LANES.dragSlug) return;
  const c = lnCellAt(svg, e.clientX, e.clientY); if (!c || !c.m.drop) return;
  const why = c.p ? tr("ln.taken", { n: NET_NAME[c.net] || c.net }) : lnWhyNot(LANES.dragSlug, c.net, c.day);
  lnShowDrop(svg, c, !why);
  lnRead(c.m, why || tr("ln.dropok", { s: reelName(LANES.dragSlug), n: NET_NAME[c.net] || c.net, d: postDayLabel(c.day), t: wallOf(new Date(lnSlotAt(c.net, c.day)).getTime()).slice(11, 16) }));
  if (!why) { e.preventDefault(); e.dataTransfer.dropEffect = "copy"; }
});
document.addEventListener("drop", (e) => {
  const svg = e.target.closest?.(".ln-svg"); if (!svg || !LANES.dragSlug) return;
  e.preventDefault();
  const c = lnCellAt(svg, e.clientX, e.clientY), slug = LANES.dragSlug;
  LANES.dragSlug = null; lnShowDrop(svg, null);
  if (c && !c.p && !lnWhyNot(slug, c.net, c.day)) lnPropose(slug, c.net, c.day);
});
document.addEventListener("dragend", () => { if (!LANES.dragSlug) return; LANES.dragSlug = null; document.querySelectorAll(".ln-svg").forEach((s) => lnShowDrop(s, null)); });
function renderPosting() {
  // The schedule is the posts log. postsLoaded also waits for YouTube and the connections, so a 500 from either
  // kept this page on the loading panel after the bookings had already arrived (6 Dec 2026). Overview names the
  // reels; without it a booking still shows, under its slug. With no log yet, loadingHtml shows the studio's answer.
  const booked = postsLog.some((x) => x.network !== "all");
  if (!postsLogIn || (!overviewLoaded && !booked)) {
    $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.posting")])}</div>${loadingHtml(tr("nav.posting"))}`;
    return;
  }
  // Same list and counts as Reels (one source of truth); a reel still being made shows a row with no squares yet.
  const R = overview.reels.filter((r) => !r.house);
  if (!R.length && !postsLog.some((x) => x.network !== "all")) {
    // Nothing made, nothing posted: one sentence and the way forward, not an empty calendar.
    $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.posting")])}</div>
      ${stageHtml({ say: tr("pe.none"), sub: tr("pe.hint"), act: footNone() ? ctNextKey() : `<button class="rp-key" data-openmaker="1" data-kind="make">${ico("clapper")}${tr("act.make")}</button>${ftShown("videos") ? `<a class="btn" href="#/videos" data-kind="open">${ico("play", "sm")}${tr("vid.see")}</a>` : ""}<a class="btn" href="#/accounts" data-kind="open">${ico("user", "sm")}${tr("pe.accounts")}</a>` })}`;
    return;
  }
  // Videos, but no network they could go to and nothing ever booked: the one thing that is missing, not an empty calendar
  // with a legend of seven lines (a newcomer's first approved video, 27 Dec 2026).
  const w = booked ? null : rvWhere();
  if (w && !w.ready.length && lsGet("studio.byhand", "") !== "1") {
    const r = [...R].filter((x) => x.hook).sort((a, b) => (b.status === "approved") - (a.status === "approved") || (b.updated || 0) - (a.updated || 0))[0], yes = r?.status === "approved";
    const art = r ? `<div class="po-1" aria-hidden="true"><img src="${thumb(r.hook, 480)}&v=${r.updated || 0}" alt=""><div>${POST_NETS.slice(0, 6).map((n) => netLogo(chOf(n))).join("")}</div></div>` : "";
    $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.posting")])}</div>
      ${stageHtml({ cls: art ? "drawn po-first" : "", art, say: tr("pe.where"), sub: tr("pe.wheresub"), act: `<a class="btn rp-key" href="#/accounts" data-kind="bring">${ico("link")}${esc(tr("rv.nonet.go"))}</a>${yes ? `<button type="button" class="btn" data-fjphone="${esc(r.slug)}" data-kind="open">${ico("phone", "sm")}${esc(tr("p30_pk.btn"))}</button>` : needsReview().length ? `<a class="btn" href="#/review" data-kind="open">${ico("eye", "sm")}${esc(tr("nav.review"))}</a>` : ""}<button type="button" class="btn" data-pobyhand="1" data-kind="open">${ico("cal", "sm")}${esc(tr("pe.byhand"))}</button>` })}`;
    $("#home [data-pobyhand]").onclick = () => { lsSet("studio.byhand", "1"); renderHome(true); };  // no account needed: the week, with reminders
    return;
  }
  if (!SEGMENTS.includes(homeFilter)) homeFilter = "all";
  if (postSeen !== homeFilter) { postSeen = homeFilter; postPage = 0; }
  if (!["schedule", "reels", "sent"].includes(postTab)) postTab = "schedule";
  const counts = stateCounts(R);
  const upcoming = bookedAhead();
  const sent = recentPosts(Infinity);
  const tabs = [["lanes", "", tr("pv.week")], ["cal", "", tr("pv.cal")], ["days", "", tr("pv.list", { n: upcoming.length })], ["reels", "", tr("posting.t.reels", { n: R.length })], ["sent", "", tr("posting.t.sent", { n: sent.length })]];
  const SCHED_VIEWS = ["lanes", "cal", "days"], tabOn = (k) => (SCHED_VIEWS.includes(k) ? postTab === "schedule" && postView === k : postTab === k);
  let body = "", filter = "";
  if (postTab === "schedule") {
    const onNet = upcoming.filter((p) => postNet === "all" || p.network === postNet), list = onNet.filter(vxPostKeep);
    const repeats = repeatMap(upcoming);
    const days = new Map();
    for (const p of list) { const d = dayOf(p.at); if (!days.has(d)) days.set(d, []); days.get(d).push(p); }
    const nRep = list.filter((p) => repeats.has(p.id)).length;
    // One panel instead of five boxes: what to look at before these go out, then how posting runs by itself.
    const checks = [autoHtml("attention"), versionsLineHtml(), staleHtml(), levelsHtml(),
      nRep ? `<div class="notice warn">${ico("alert", "sm")}<span>${nRep === 1 ? tr("w.repeatsum1") : tr("w.repeatsum", { n: nRep })}</span><a class="btn" href="#/words" data-kind="open">${tr("w.fix")}</a></div>` : ""].filter((x) => x && x.trim());
    // What to look at is in "What needs you" under the header now; the panels it points to follow the schedule.
    filter = jnFilter(postNetBar(upcoming), vxPostBar(onNet));
    body = `${postView === "lanes" ? lanesWeekHtml() : postView === "cal" ? calHtml(list, repeats)
      : shListHtml([...days.entries()], repeats)}
      <div class="po-foot">${p30Fold(`<div class="pstatus" data-anchor="checks">${checks.join("")}${autoHtml()}</div>`, checks.length)}${healthStrip()}</div>`;
  } else if (postTab === "reels") {
    // What goes out next is on top: reels with a post coming up, soonest first; then reels waiting for a
    // plan (approved before unreviewed, newest first); then what is out, shelved or still being made.
    const nextAt = (r) => Object.values(postState(r.slug)).filter((p) => p.status !== "posted" && p.at).map((p) => new Date(p.at).getTime()).sort((a, b) => a - b)[0] ?? Infinity;
    const rank = (r) => ({ scheduled: 0, topost: 1, posted: 2, skip: 3, making: 4, draft: 5, house: 6 }[reelState(r)] ?? 7);
    const q = postQ.toLowerCase();
    const rows = R.filter((r) => (homeFilter === "all" || reelState(r) === homeFilter) && vxPostKeep(r) && (!q || `${r.slug} ${r.title || ""} ${r.theme || ""}`.toLowerCase().includes(q)))
      .sort((a, b) => rank(a) - rank(b) || nextAt(a) - nextAt(b) || (b.status === "approved") - (a.status === "approved") || (b.updated || 0) - (a.updated || 0) || a.slug.localeCompare(b.slug));
    // Track C (24 Nov): 12 reels a page (20 ran 2.2 screens); the soonest to go out come first, so page 1 is what matters.
    const RP = 12, pager = postPager(rows.length, RP);
    const pageRows = rows.slice(postPage * RP, postPage * RP + RP);
    // only the networks in use: a network turned off with nothing on it was a faded column nobody could explain
    // and Instagram Stories, which follow a YouTube booking by themselves: a reel booked as a Story showed YouTube only
    const MNETS = [...POST_NETS.slice(0, 1), "instagram-story", ...POST_NETS.slice(1)].filter((n) => netsInUse().includes(n) || pageRows.some((r) => postState(r.slug)[n]));
    filter = jnFilter(segBar(counts), vxPostBar(R));
    body = `<div class="row ptools"><div class="search" style="width:min(280px,100%);margin:0">${ico("search", "sm")}<input id="postQ" value="${esc(postQ)}" placeholder="${esc(tr("posting.find"))}" aria-label="${esc(tr("posting.find"))}">${why("posting.reelsvsposts")}</div></div>
      <ul class="jp-legend" aria-label="${esc(tr("posting.legend"))}">${[["posted", "check"], ["scheduled", "cal"], ["planned", "clock"], ["none", ""]].map(([s, i]) => `<li><span class="cell ${s}" aria-hidden="true">${i ? ico(i, "sm") : ""}</span>${esc(s === "none" ? tr("st.notyet") : postWord(s))}</li>`).join("")}<li>${why("jn_p.squares")}</li></ul>
      <div class="matrix-wrap">
        <table class="matrix">
          <thead><tr><th>${tr("posting.reel")}</th><th>${tr("posting.state")}</th>${MNETS.map((n) => `<th title="${esc(NET_NAME[n] || n)}">${netLogo(n, "sm")}</th>`).join("")}</tr></thead>
          <tbody>${pageRows.map((r) => {
            const s = reelState(r), st = postState(r.slug), skipped = s === "skip";
            const twins = rows.filter((x) => (x.title || x.slug) === (r.title || r.slug)), k = twins.indexOf(r) + 1;
            const why = `${kTile(KINDS[kindOf(r)], "xs")}<span title="${esc(r.slug)}">${[r.look ? esc(tr("rv.lookname", { look: nameOf("looks", r.look) })) : "", twins.length > 1 ? `<b class="ver">${esc(tr("posting.ver", { k, n: twins.length }))}</b>` : "",
              r.status === "approved" ? `<span class="okline">${ico("check", "sm")}${esc(tr("posting.approved"))}</span>` : r.status === "rendered" && !r.house ? `<span class="warnline">${ico("eye", "sm")}${esc(tr("st.review"))}</span>` : ""].filter(Boolean).join(" · ")}</span>`;
            if (s === "making" || s === "draft") return `<tr class="st-${s}"><td><span class="mrow"><span class="mthumb"></span><span><b class="clamp">${esc(r.title || r.slug)}</b><span class="meta kindline">${why}</span></span></span></td>
              <td><span class="spill s-${s} inline">${tr(STATE_KEY[s])}</span></td><td colspan="${MNETS.length}" class="meta" style="text-align:left">${esc(r.job?.status === "queued" ? tr("job.queued", { n: r.job.position }) : jobLabel(r.job?.label))}${r.job?.eta ? ` · ${mins(r.job.eta)}` : ""}</td></tr>`;
            return `<tr class="st-${s}"><td><a class="mrow" href="#/reel/${r.slug}"><span class="mthumb" style="background-image:url('${r.hook ? thumb(r.hook, 120) + "&v=" + (r.updated || 0) : ""}')"></span><span><b class="clamp">${esc(r.title || r.slug)}</b><span class="meta kindline">${why}</span></span></a></td>
              <td><span class="spill s-${stageOf(r)} inline">${esc(stateLine(r, s))}</span></td>
              ${MNETS.map((n) => { const p = st[n]; const off = (chanOf(n)?.off || notForLong(r.slug, n)) && !p; const cls = (p ? (p.status === "queued" ? "scheduled" : p.status) : skipped ? "skip" : "none") + (off ? " off" : "");
                return `<td class="mx-n" style="--c:${vzCol(vzNet(chOf(n)))}"><span class="mx-l" aria-hidden="true">${netLogo(n, "sm")}</span><button class="cell ${cls}" data-net="${r.slug}" data-ch="${n}" ${off ? "disabled" : ""} aria-label="${esc(NET_NAME[n] || n)}" title="${esc(`${NET_NAME[n] || n}: ${p ? postWord(p.status) + (p.at ? " " + whenText(p.at) : "") : tr(skipped ? "st.skip" : "st.notyet")}`)}">${p?.status === "posted" ? ico("check", "sm") : ["scheduled", "queued"].includes(p?.status) ? ico("cal", "sm") : p?.status === "planned" ? ico("clock", "sm") : ""}</button></td>`; }).join("")}</tr>`;
          }).join("") || `<tr><td colspan="${MNETS.length + 2}" class="note">${overview.reels.some((r) => !r.house) ? tr("home.empty") : `${tr("pl.noreels")} <a href="#/reels">${tr("act.make")} ›</a>`}</td></tr>`}</tbody>
        </table>
      </div>${pager}`;
  } else {
    const onNet = sent.filter((p) => postNet === "all" || p.network === postNet), list = onNet.filter(vxPostKeep);
    filter = jnFilter(postNetBar(sent), vxPostBar(onNet));
    body = list.length ? shSentHtml(list) : stageHtml({ say: tr("posting.norecent"), sub: tr("posting.norecenthint") });
  }
  const asking = autoView === null && autoLoading;  // not known yet who posts: no key that may be the wrong one
  const hand = woByHand();  // nobody to book for: the videos and their two ways out, no "Fill the days"
  const empty = trayPool().length ? rwNow().soon.length : 0;  // the empty days of the next two weeks, said on the key that fills them
  $("#home").innerHTML = `
    <div class="pagehead">${crumbs([tr("nav.posting")])}<span class="grow"></span>
      ${upcoming.length || CAL ? `<button id="calOpen" data-kind="open">${ico("cal", "sm")}${esc(tr("cal.open"))}</button>` : ""}
      ${upcoming.length || stp ? `<button id="stpOpen" title="${esc(tr("stp.opentip"))}" data-kind="drop">${ico("pause", "sm")}${tr("stp.open")}</button>` : ""}
      ${hand || asking ? "" : counts.topost ? `<button class="primary" id="openPlanner" data-kind="send">${ico("cal", "sm")}${esc(empty === 1 ? tr("rw.fill1") : empty ? tr("rw.fill", { n: empty }) : tr("plan.open"))}</button>`
        : !overview.reels.some((r) => !r.house) ? `<a class="btn" href="#/videos" data-kind="open">${ico("play", "sm")}${tr("posting.trip")}</a>` : `<span class="meta">${tr("plan.noneyet")}</span>`}</div>
    ${(postsFailed || overviewFailed) && (postsError || overviewError) ? `<div class="notice warn" role="status">${ico("alert", "sm")}<span>${esc(tr("load.servererr", { e: postsError || overviewError }))}</span></div>` : ""}
    ${hand ? woHandHtml() : ""}<div class="jn-bar"><nav class="tabs posttabs" role="tablist">${tabs.map(([k, , label]) => `<a role="tab" aria-selected="${tabOn(k)}" class="${tabOn(k) ? "on" : ""}" href="#/posting/${SCHED_VIEWS.includes(k) ? tcViewSlug(k) : k}" ${SCHED_VIEWS.includes(k) ? `data-pview="${k}"` : ""}>${esc(label)}</a>`).join("")}</nav>${filter}${p30Health()}</div>
    ${postTab === "schedule" ? byRowHtml() + (hand || asking ? "" : rwRowHtml()) : ""}${body}
    ${planner ? plannerHtml() : ""}${RW ? rwHtml() : ""}${BY.open ? byHtml() : ""}${stp ? stopHtml() : ""}${CAL ? calBoxHtml() : ""}`;
  rwAfter();
  const qi = $("#postQ"); if (qi && postFocus) { qi.focus(); qi.setSelectionRange(qi.value.length, qi.value.length); }
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "postQ") return;
  clearTimeout(postTimer);
  postTimer = setTimeout(() => { postQ = e.target.value; postPage = 0; postFocus = true; renderHome(true); postFocus = false; }, 250);
});
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-ppage]"); if (!b || b.disabled) return;
  postPage = Math.max(0, Number(b.dataset.ppage)); renderHome(true); $("#home").scrollIntoView({ block: "start" });
});
document.addEventListener("toggle", (e) => { if (e.target.classList?.contains("hfold")) hsOpen = e.target.open; }, true);

/* A metadata pill: icon + short text, tinted by meaning (s-posted, s-scheduled, s-topost, bad, or a hue class). */
const mp = (icon, text, tone = "") => `<span class="mp ${tone}">${icon ? ico(icon, "sm") : ""}${text}</span>`;
/* What went out, newest first: one click to the live post, or to the panel to add its link. */
function recentPosts(limit = 10) {
  return postsLog.filter((p) => p.network !== "all" && !isHistory(p) && (postState(p.slug)[p.network]?.status === "posted"))
    .sort((a, b) => (b.at || "").localeCompare(a.at || "")).slice(0, limit);
}

/* ---------- Post panel: one reel × one network, opened from its square on the Posting page ----------
   Everything to get that one post out without leaving the page: the file, the text, the network's own
   upload page, then "Mark posted" (or a reminder, or a real YouTube schedule). "Next" walks to the next
   reel that network has not had yet, so a week of posts is a few clicks per network. */
let drawer = null;
const drawerCache = new Map();
const chanOf = (net) => channelsSpec?.channels?.find((c) => c.id === chOf(net));
/* A network's tier (BL-116): the server says it (channelsView); an older server does not, so the same default as
   server/uiprefs.mjs tierOf. */
const netTier = (net) => { const t = chanOf(net)?.tier; return t === "common" || t === "more" ? t : ["youtube-shorts", "tiktok", "instagram", "facebook", "x", "linkedin"].includes(chOf(net)) ? "common" : "more"; };
const isLong = (slug) => /-long(-\d+)?$/.test(slug || "");
const notForLong = (slug, net) => isLong(slug) && chanOf(net)?.variant !== "b-explainer";
function dayOf(iso) { return iso ? wallOf(new Date(iso).getTime()).slice(0, 10) : ""; }
/* Each network's posting times, in the audience's time, best first: the playbook's "bestJst", else channels.json
   "postTimesJst" ("Sun 19:00" = weekly), else "postAtJst", else 19:00. A network gets at most one post a day
   (the owner's rule): the later times are only used when the first one is already past. */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
function slotsOf(net) {
  const spec = chanOf(net), list = pbOf(net)?.times?.bestJst || spec?.postTimesJst || (spec?.postAtJst ? [spec.postAtJst] : ["19:00"]);
  return list.map((s) => /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat)?\s*(\d{1,2}):(\d{2})$/.exec(s)).filter(Boolean)
    .map((m) => ({ dow: m[1] ? WEEKDAYS.indexOf(m[1]) : -1, hm: `${m[2].padStart(2, "0")}:${m[3]}` }));
}
/* A slot is taken when that network already has something within 45 minutes of it. */
const holdsSlot = (p) => p.at && !["skipped", "failed", "missing", "replaced", "dropped"].includes(p.status);  // dropped: taken back, so its time is free again
/* A booking on its way (an upload takes minutes, and its row comes last) holds its slot too, until its job ends. */
const sentTo = (net) => LANES.sent.filter((x) => x.net === net && Date.now() - x.t < 20 * 60e3 && !postsLog.some((p) => p.slug === x.slug && p.network === net && holdsSlot(p)));
const jobOf = (x) => (x.net === "youtube" ? x.slug : `${chromeBooks(x.net) ? "helper" : "post"}-${x.slug}-${x.net}`);
function takenTimes(net) { return [...postsLog.filter((p) => p.network === net && holdsSlot(p)), ...sentTo(net)].map((p) => new Date(p.at).getTime()); }
const slotFree = (times, iso) => { const t = new Date(iso).getTime(); return t > Date.now() + 15 * 60e3 && !times.some((x) => Math.abs(x - t) < 45 * 60e3); };
const nextDay = (d) => wallOf(Date.parse(d + "T12:00Z") + 86400000, "UTC").slice(0, 10);
function freeSlot(net) {
  const times = takenTimes(net), slots = slotsOf(net);
  const busyDays = new Set(postsLog.filter((p) => p.network === net && holdsSlot(p)).map((p) => dayOf(p.at)));
  let day = wallOf(Date.now()).slice(0, 10);
  for (let i = 0; i < 400; i++, day = nextDay(day)) {
    if (busyDays.has(day)) continue;  // one post per network per day
    const dow = new Date(day + "T12:00Z").getUTCDay();
    for (const s of slots) if ((s.dow < 0 || s.dow === dow) && slotFree(times, zonedIso(`${day}T${s.hm}`))) return `${day}T${s.hm}`;
  }
  return nextSlot(19);
}
async function openDrawer(slug, net) {
  drawer = { slug, net, data: drawerCache.get(slug) || null, error: null };
  paintDrawer();
  fitLoad(slug, net);
  if (drawer.data) return;
  try {
    const d = await api("/api/reel?slug=" + encodeURIComponent(slug));
    drawerCache.set(slug, d);
    if (drawer?.slug === slug) { drawer.data = d; paintDrawer(); }
  } catch (err) { if (drawer?.slug === slug) { drawer.error = err.message; paintDrawer(); } }
}
function closeDrawer() { drawer = null; paintDrawer(); }
addEventListener("hashchange", () => { if (drawer) closeDrawer(); });  // 29 Dec 2026: it stayed over the next page
/* Reels in Posting order that this network has not had (nothing planned, scheduled or posted). */
function openFor(net) {
  return overview.reels.filter((r) => !r.house && r.rendered && !busyJob(r) && !isSkipped(r.slug) && !postState(r.slug)[net] && !notForLong(r.slug, net))
    .sort((a, b) => STATE_ORDER.indexOf(reelState(a)) - STATE_ORDER.indexOf(reelState(b)) || a.slug.localeCompare(b.slug));
}
/* Will it post? (BL-074) The video beside what the network takes (py/studio/willpost.py), shown above the buttons that book it,
   with one sentence for each thing to change; a booking that does not fit says so again in its question. */
Object.assign(I18N.en, { "fit.h": "Will it post?", "fit.tip": "The studio compares this video and its text with the limits on {n}'s own pages. A limit not found there is not compared.", "fit.wait": "Checking…", "fit.p.sec": "{v} s", "fit.p.words": "{v} letters", "fit.p.title": "title {v}", "fit.p.tags": "{v} hashtags",
  "fit.file": "The file or the text for {n} is not ready yet. Press Prepare files first.", "fit.short": "It runs {v} s and {n} takes videos from {m} s. Add a picture or hold one longer.", "fit.asshort": "It runs {v} s and {n} counts up to {m} s as a Short.", "fit.unread": "The studio has no checked limits for {n}. Look at its own page before you post.", "fit.from": "{n}'s page, read {d}", "fit.long": "It runs {v} s and {n} takes up to {m} s. Take out a part, or send a shorter video there.",
  "fit.shape": "It is a wide video, and the studio makes upright ones for {n}.", "fit.size": "The file has {v} MB and {n} takes {m} MB. A shorter video is a smaller file.",
  "fit.title": "The title has {v} letters and {n} takes {m}. Take out {d}.", "fit.words": "The text counts {v} letters and {n} takes {m}. Make it {d} shorter.", "fit.tags": "The text has {v} hashtags and {n} takes {m} at most. Take out {d}.",
  "fit.goes": "This video, its cover and its text go to {n}.", "fit.where": "Where your files go" });
Object.assign(I18N.ja, { "fit.h": "このまま投稿できる？", "fit.tip": "この動画と文章を、{n}の公式ページにある上限と比べています。公式ページで見つからない項目は比べていません。", "fit.wait": "確認中…", "fit.p.sec": "{v}秒", "fit.p.words": "{v}文字", "fit.p.title": "タイトル {v}", "fit.p.tags": "ハッシュタグ {v}",
  "fit.file": "{n}用のファイルか文章がまだできていません。先に「ファイルを準備」を押してください。", "fit.short": "長さは{v}秒です。{n}は{m}秒以上の動画を受け付けます。写真を足すか、1枚を長く見せてください。", "fit.asshort": "長さは{v}秒です。{n}でショートになるのは{m}秒までです。", "fit.unread": "{n}の上限はまだ確認できていません。投稿の前に公式ページを見てください。", "fit.from": "{n}の公式ページ（{d}確認）", "fit.long": "長さは{v}秒です。{n}は{m}秒までです。一部を削るか、短い動画にしてください。",
  "fit.shape": "横長の動画です。{n}用には縦長の動画を作ります。", "fit.size": "ファイルは{v}MBです。{n}は{m}MBまでです。短くすると小さくなります。",
  "fit.title": "タイトルは{v}文字です。{n}は{m}文字までです。{d}文字減らしてください。", "fit.words": "文章は{v}文字と数えられます。{n}は{m}文字までです。{d}文字減らしてください。", "fit.tags": "ハッシュタグが{v}個あります。{n}は{m}個までです。{d}個減らしてください。",
  "fit.goes": "この動画と表紙と文章が{n}に送られます。", "fit.where": "ファイルの行き先" });
const FIT_ICON = { long: "clock", asshort: "clock", short: "clock", shape: "film", size: "download", title: "list", words: "list", tags: "search", file: "alert" };
const FIT_P = { long: "fit.p.sec", asshort: "fit.p.sec", short: "fit.p.sec", words: "fit.p.words", title: "fit.p.title", tags: "fit.p.tags" };
const fitSays = (f) => (f?.checks || []).filter((c) => c.ok !== true).map((c) => tr(`fit.${c.id}`, { n: f.name, v: c.n, m: c.max, d: Math.round((c.n - c.max) * 10) / 10 }));
function fitHtml(f, net) {
  const name = esc(NET_NAME[net] || net), at = lang === "ja" ? "#プライバシー" : "";
  const pill = (c) => { const v = c.max == null ? c.n : `${c.n}/${c.max}`; return mp(FIT_ICON[c.id], esc(FIT_P[c.id] ? tr(FIT_P[c.id], { v }) : c.id === "size" ? `${v} MB` : v), c.ok === false ? "bad" : ""); };
  return `<div class="row">${f ? ico(f.ok === false ? "alert" : f.ok ? "check" : "info", "sm") : ""}<b>${tr("fit.h")}</b>${why("fit.tip", { n: name })}${f ? "" : `<span class="meta">${tr("fit.wait")}</span>`}</div>
    ${f ? `<div class="mps">${f.checks.filter((c) => c.n != null).map(pill).join("")}</div>${fitSays(f).map((s) => `<p class="${f.ok === false ? "bad" : "meta"}">${esc(s)}</p>`).join("")}${f.from?.length ? `<div class="row meta">${f.from.map((u) => `<a href="${escUrl(u)}" target="_blank" rel="noopener">${tr("fit.from", { n: name, d: esc(f.read) })} ↗</a>`).join("")}</div>` : ""}` : ""}
    <p class="meta">${tr("fit.goes", { n: name })} <a href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/privacy.md${at}" target="_blank" rel="noopener">${tr("fit.where")} ↗</a></p>`;
}
/* Fills its place only: the panel is not drawn again, so a time being typed stays. */
async function fitLoad(slug, net) {
  const key = `${slug}|${net}`;
  let f = null;
  try { f = await api(`/api/posts/fits?slug=${encodeURIComponent(slug)}&network=${encodeURIComponent(net)}`); } catch { /* no answer: nothing is claimed about it */ }
  if (!drawer || `${drawer.slug}|${drawer.net}` !== key) return;
  drawer.fit = f || { failed: true };
  const at = $("#dFit"); if (!at) return;
  if (f) at.innerHTML = fitHtml(f, net); else at.remove();
}
/* A post as the network will show it: the account, when it goes out, the cover and the text (hashtags and links
   picked out), with its length. Only the limit the studio itself enforces is checked: a network it sends to itself. */
function postPreview(slug, net, text, conn, p) {
  const r = overview.reels.find((x) => x.slug === slug);
  const cover = r?.hook ? thumb(r.hook, 240) + "&v=" + (r.updated || 0) : "";
  if (net === "x" && conn?.connected) text = xWords(text, conn.links);
  const body = esc(text).replace(/https?:\/\/[^\s<]+/g, (u) => `<u>${u}</u>`).replace(/(^|\s)(#[^\s#<]+)/gu, "$1<b class=\"pvtag\">$2</b>");
  const own = NETS.find((x) => x.id === net && x.connector), cap = own ? conn?.textMax || own.textMax || 0 : 0;
  const n = net === "x" ? xCount(text) : [...(own?.linkLen ? text.replace(/https?:\/\/\S+/g, "x".repeat(own.linkLen)) : text)].length;  // Mastodon counts every link the same
  return `<figure class="pvcard" aria-label="${esc(tr("pv.as", { n: NET_NAME[net] || net }))}">
    <figcaption class="pvhead">${netLogo(chOf(net), "sm")}<b>${esc(conn?.account || NET_NAME[net] || net)}</b><span class="meta">${p?.at && p.status !== "posted" ? esc(whenText(p.at)) : ""}</span></figcaption>
    <div class="pvbody">${cover ? `<span class="pvthumb" style="background-image:url('${cover}')" aria-hidden="true"></span>` : ""}<p class="pvtext" lang="ja">${body || `<span class="meta">${tr("pv.empty")}</span>`}</p></div>
    <div class="pvfoot meta"><span class="${cap && n > cap ? "bad" : ""}">${cap ? tr("pv.countcap", { n, c: cap }) : tr("pd.chars", { n })}</span></div></figure>`;
}
/* A Story has no files of its own: it goes out as the reel's Instagram, TikTok or Shorts file, without a text (publish.py BORROW). */
const STORY_FILES = ["instagram", "tiktok", "youtube-shorts"];
/* The channel whose files are made for a network: a Story's lender is the first one in use (one that is off gets no files). */
function filesFor(net) {
  if (net !== "instagram-story") return chOf(net);
  return STORY_FILES.find((n) => channelsSpec?.channels?.some((c) => c.id === n && !c.off)) || STORY_FILES[0];
}
function drawerFiles(d, cid) {
  const of = (n) => d?.channels?.find((c) => c.name === n && c.videos?.length);
  if (cid !== "instagram-story") return d?.channels?.find((c) => c.name === cid);
  const lent = STORY_FILES.map(of).find(Boolean);
  return lent ? { ...lent, post: "" } : undefined;
}
function paintDrawer() {
  let host = $("#drawer");
  if (!host) { host = document.createElement("div"); host.id = "drawer"; document.body.appendChild(host); }
  if (!drawer) { host.innerHTML = ""; return; }
  const { slug, net, data: d, error } = drawer;
  const r = overview.reels.find((x) => x.slug === slug) || { slug };
  const p = postState(slug)[net], cid = chOf(net), spec = chanOf(net), ch = drawerFiles(d, cid);
  const v = ch?.videos?.[0], upload = spec?.upload || "";
  const pill = mp;
  const status = p ? pill(postPill(p.status)[0], `${esc(postWord(p.status))}${p.at ? " " + esc(whenText(p.at)) : ""}`, postPill(p.status)[1])
    : pill("clock", tr("st.notyet"));
  const rest = openFor(net).filter((x) => x.slug !== slug);
  /* Out (or booked) already: lead with the live post, one click to see it; the files fold away below. */
  const live = p && (p.status === "posted" || p.status === "scheduled");
  // 30 Nov 2026: YouTube's picture of a booked (not yet public) Short 404s; the card falls back to the reel's own cover
  // (ytThumbMiss / ytThumbCheck, server/ui/js/24-ui-fixes.js).
  const ytId = /(?:shorts\/|v=|youtu\.be\/)([\w-]{11})/.exec(p?.url || "")?.[1];
  const sendsHere = p?.here && p.at && Date.parse(p.at) > Date.now();  // the studio itself sends it (BL-216)
  const liveHtml = sendsHere ? `<p class="note">${ico(handingOver(p) ? "hourglass" : "clock", "sm")} ${esc(handingOver(p) ? tr("p30_ph.handing", { n: NET_NAME[net] || net }) : tr("p30_ph.drawer", { t: whenText(p.at) }))}${p.parts === 3 ? ` ${esc(tr("pub.three"))}.` : ""}</p>` : !live ? "" : `<div class="dlive s-${p.status}">
      <div class="row">${ico(p.status === "posted" ? "check" : "cal", "sm")}<b>${tr(p.status === "posted" ? "pd.livetitle" : "pd.bookedtitle", { n: esc(NET_NAME[net] || net) })}</b><span class="meta">${p.at ? esc(whenText(p.at)) : ""}</span></div>
      ${p.url ? `<a class="dlive-link" href="${escUrl(p.url)}" target="_blank" rel="noopener">${ytId ? `<img src="https://i.ytimg.com/vi/${esc(ytId)}/mqdefault.jpg" data-fallback="${r.hook ? esc(thumb(r.hook, 240)) : ""}" alt="" loading="lazy" data-ytthumb="1">` : netLogo(cid)}<span><b>${tr("pd.view")} ↗</b><span class="meta clamp">${esc(p.url.replace(/^https:\/\/(www\.)?/, ""))}</span></span></a>` : `<p class="note">${tr("pd.nolink")}</p>`}
      <div class="row"><input id="dFix" type="url" value="${esc(p.url || "")}" placeholder="https://…" aria-label="${esc(tr("pd.link"))}"><button data-dlink="${p.id}" data-kind="do">${ico("check", "sm")}${tr("pd.savelink")}</button></div>
    </div>`;
  /* Posting from the studio: a connected network posts (or schedules) with one button; a network the studio
     can connect to but is not connected says so; any other network gets a one-click hand-off. */
  const conn = connections[cid], sending = publishing.has(`post-${slug}-${net}`);
  const pubHtml = !ch || live ? "" : conn?.connected ? `<div class="dpub">
      <div class="row">${ico("send", "sm")}<b>${tr("pub.title", { n: esc(NET_NAME[net] || net) })}</b><span class="meta">${esc(conn.account || "")}</span></div>
      <div class="row"><button class="primary big" data-dpub="now" ${sending ? "disabled" : ""} data-kind="send">${ico("send", "sm")}${sending && !bookingAt.has(`post-${slug}-${net}`) ? tr("pub.sending") : tr("pub.now")}</button>
        <input type="datetime-local" id="dPubAt" value="${esc(p?.at && !["posted", "missing", "failed"].includes(p.status) && Date.parse(p.at) > Date.now() ? wallOf(new Date(p.at).getTime()) : freeSlot(net))}">
        <button data-dpub="at" ${sending ? "disabled" : ""} data-kind="send">${ico("cal", "sm")}${sending && bookingAt.has(`post-${slug}-${net}`) ? tr("pub.booking") : tr("pub.at")}</button></div>
      ${net === "instagram-story" ? `<div class="row"><label><input type="checkbox" id="dThree" ${threeParts(p, v) ? "checked" : ""} ${v && v.sec > 54 ? "disabled" : ""}> ${esc(tr("pub.three"))}</label> ${why(v && v.sec > 54 ? "pub.three.long" : "pub.three.tip")}</div>` : ""}
      <p class="meta">${tr(conn.canSchedule ? "pub.held" : "pub.studio", { n: esc(NET_NAME[net] || net) })}${conn.cost ? " " + esc(xPrice(conn, xWords(ch.post, conn.links))) : ""}</p>
      ${["failed", "missing"].includes(p?.status) ? `<p class="bad">${ico("alert", "sm")} ${esc(p.note || p.status)}</p>` : ""}</div>`
    : conn && !handUntil(net) ? `<a class="dconnect" href="#/accounts">${ico("link", "sm")}<span><b>${tr("pub.connect", { n: esc(NET_NAME[net] || net) })}</b><span class="meta">${tr("pub.connecthint")}</span></span>${ico("chev-r", "sm")}</a>`
    : upload || helperMay(net) ? `<div class="dpub hand">${helperMay(net) ? `<button class="primary big" data-dhelp="1" ${helping.has(net) ? "disabled" : ""} data-kind="send">${ico("send", "sm")}${helping.has(net) ? tr("pub.helperbusy", { n: esc(NET_NAME[net] || net) }) : tr("pub.helper", { n: esc(NET_NAME[net] || net) })}</button>${why("pub.helperhint", { n: esc(NET_NAME[net] || net) })}` : `<p class="meta">${esc(tr(chanOf(net)?.chromeNever ? "p30_pub.nochrome" : "p30_pub.youpost", { n: NET_NAME[net] || net }))}</p>`}
      ${upload ? `<button class="${helperMay(net) ? "ghost" : "primary big"}" data-dhand="1" data-kind="send">${ico("copy", "sm")}${tr("pub.byhand")}</button>` : ""}
      ${r.status === "approved" ? `<button class="ghost" data-dphone="1" data-kind="send">${ico("send", "sm")}${esc(tr("p30_pk.btn"))}</button>${p30PickHtml(slug, net)}` : ""}</div>` : "";
  const body = error ? `<p class="bad">${ico("alert", "sm")} ${esc(error)}</p>`
    : !d ? `<div class="skel" style="height:220px"></div><div class="skel skel-line"></div>`
    : !ch ? (notForLong(slug, net) ? `<p class="note">${ico("info", "sm")} ${tr("pd.longonly")}</p>`
      : `<p class="note">${ico("info", "sm")} ${tr("pd.nofile")}</p><button class="primary" data-dprep="1" ${drawer.prepping ? "disabled" : ""} data-kind="make">${ico("layers", "sm")}${drawer.prepping ? tr("pd.prepping") : tr("pd.prep", { n: esc(NET_NAME[net] || net) })}</button>`)
    : `${live ? `<details class="dmore"><summary class="meta">${tr("pd.more")}</summary>` : ""}<video class="dvid ${(spec?.files?.[0]?.aspect || "9x16") === "16x9" ? "wide" : ""}" src="${file(ch.dir + "\\" + v.file)}" controls muted playsinline preload="metadata"></video>
      <div class="mps">${ch.videos.slice(0, 1).map((x) => `${pill("film", `${x.w}×${x.h}`)}${pill("clock", `${x.sec}s`, spec && x.sec > spec.maxSec ? "bad" : "")}${pill("layers", `${x.fps} fps`)}${pill("download", `${x.mb} MB`)}`).join("")}</div>
      <ol class="dsteps">
        <li><b>${tr("pd.s1")}</b><div class="row">${ch.videos.map((x, i) => `<a class="btn ${i ? "" : "primary"}" href="${file(ch.dir + "\\" + x.file)}" download="${esc(x.file)}" data-kind="send">${ico("download", "sm")}${i ? esc(x.file.replace(/^.*_/, "").replace(".mp4", "")) : tr("x.download")}</a>`).join("")}</div></li>
        <li><b>${tr("pd.s2")}</b><div class="row"><button data-dcopy="1" data-kind="send">${ico("copy", "sm")}${tr("x.copy")}</button><span class="meta">${tr("pd.chars", { n: (ch.post || "").length })}</span></div>
          ${postPreview(slug, net, ch.post || "", conn, p)}</li>
        <li><b>${tr("pd.s3", { n: esc(NET_NAME[net] || net) })}</b><div class="row">${upload ? `<a class="btn" href="${escUrl(upload)}" target="_blank" rel="noopener" data-kind="open">${ico("send", "sm")}${tr("pd.open", { n: esc(NET_NAME[net] || net) })} ↗</a>` : ""}<span class="meta">${esc(spec?.who || "")}</span></div></li>
        <li><b>${tr("pd.s4")}</b><div class="row"><input id="dLink" type="url" placeholder="https://…" aria-label="${esc(tr("pd.link"))}"><button class="primary" data-dposted="1" ${p?.status === "posted" || (p?.status === "scheduled" && Date.parse(p.at) > Date.now()) ? "disabled" : ""} data-kind="do">${ico("check", "sm")}${tr("x.markposted")}</button></div>
          ${(net !== "youtube" || mayBeOut(p)) && p?.status !== "posted" ? `<div class="row"><button data-dbooked="1" ${p?.status === "scheduled" ? "disabled" : ""} data-kind="do">${ico("cal", "sm")}${tr("pd.booked", { n: esc(NET_NAME[net] || net) })}</button><span class="meta">${tr("pd.bookedhint")}</span></div>` : ""}</li>
      </ol>
      ${live ? "" : `<div class="dplan"><span class="meta">${ico("cal", "sm")} ${tr(net === "youtube" ? "pd.ytplan" : "pd.plan")}</span>
        <div class="row"><input type="datetime-local" id="dAt" value="${esc(p?.at && p.status !== "posted" ? wallOf(new Date(p.at).getTime()) : freeSlot(net))}">${tzHint()}
          ${net === "youtube" ? (yt.connected ? `<button class="primary" data-dyt="1" data-kind="send">${ico("cal", "sm")}${tr("x.schedule")}</button>` : `<a class="btn" href="/api/youtube/connect" data-kind="bring">${ico("play", "sm")}${tr("yt.connect")}</a>`)
            : `<button data-dplan="1" data-kind="do">${ico("cal", "sm")}${tr("x.remind")}</button>`}
          ${p?.status === "planned" ? `<button data-unplan="${p.id}" title="${tr("x.removeplan")}">${ico("x", "sm")}</button>` : ""}</div>
        ${net === "youtube" ? `${why("x.schednote")}` : ""}</div>`}${live ? "</details>" : ""}`;  /* 30 Nov 2026: a booked post offered Schedule again (a second booking) */
  host.innerHTML = `<div class="dscrim" data-dclose="1"></div><aside class="drawer" role="dialog" aria-modal="true" aria-label="${esc(`${NET_NAME[net] || net} · ${slug}`)}">
    <div class="dh">${netLogo(cid)}<div><b>${esc(NET_NAME[net] || net)}</b><div class="meta">${esc(spec?.note || "")}</div></div><span class="grow"></span>
      <button class="icon" data-dclose="1" title="${tr("src.close")}" aria-label="${tr("src.close")}">${ico("x", "sm")}</button></div>
    <div class="dreel"><span class="mthumb" style="background-image:url('${r.hook ? thumb(r.hook, 120) + "&v=" + (r.updated || 0) : ""}')"></span>
      <div style="flex:1;min-width:0"><b class="clamp">${esc(r.title || slug)}</b><div class="meta">${esc(slug)}</div><div class="mps">${status}</div></div>
      <a class="chip" href="#/reel/${esc(slug)}" title="${tr("pd.edit")}">${ico("eye", "sm")}${tr("pd.edit")}</a></div>
    ${spec?.blocker ? `<p class="dblock">${ico("alert", "sm")} ${esc(spec.blocker)}</p>` : ""}
    <div class="dbody">${liveHtml}${mayBeOut(p) ? doubtHtml(p, upload, !!ch) : ""}${ch && !live && !drawer.fit?.failed ? `<section class="dfit" id="dFit">${fitHtml(drawer.fit, net)}</section>` : ""}${pubHtml}${body}</div>
    <div class="dfoot"><span class="meta">${tr("pd.left", { n: rest.length, c: esc(NET_NAME[net] || net) })}</span><span class="grow"></span>
      ${rest.length ? `<button data-dnext="${esc(rest[0].slug)}" data-kind="open">${tr("pd.next")}</button>` : ""}</div>
  </aside>`;
  host.querySelector(".drawer button, .drawer a")?.focus({ preventScroll: true });
}
/** A Story in three parts (py/studio/story_three.py): as ticked here, else as its last booking was; never with a file that is too long for it. */
const threeParts = (p, v) => !(v?.sec > 54) && (drawer.three ?? p?.parts === 3);
document.addEventListener("change", (e) => { if (drawer && e.target.id === "dThree") drawer.three = e.target.checked; });
/** The network may have it already: look there, and say so when it is not (when it is, "Mark posted" or "Scheduled on"). */
const doubtHtml = (p, look, steps) => `<div class="dpub doubt"><p class="bad">${ico("alert", "sm")} ${esc(tr("stp.maybe"))}</p>
  <div class="row wrap">${look ? `<a class="btn primary" href="${escUrl(look)}" target="_blank" rel="noopener" data-kind="open">${esc(tr("dbt.look", { n: NET_NAME[p.network] || p.network }))} ↗</a>` : ""}${steps ? `<button data-dbtgo="1" data-kind="do">${ico("check", "sm")}${esc(tr("dbt.yes"))}</button>` : ""}<button data-notthere="${p.id}" data-kind="do">${ico("x", "sm")}${esc(tr("dbt.no"))}</button></div></div>`;
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-dbtgo]")) { $("#dLink")?.scrollIntoView({ block: "center" }); $("#dLink")?.focus({ preventScroll: true }); return; }  // its link goes in the last step, beside "Mark posted"
  const b = e.target.closest?.("[data-notthere]"); if (!b) return;
  if (!(await askYes(tr("dbt.ask")))) return;
  b.disabled = true;
  try { await post("/api/posts/notthere", { id: +b.dataset.notthere }); toast(`${ico("check", "sm")} ${esc(tr("dbt.free"))}`, 6000); await pollPosts(); if (page === "videos") renderHome(true); else await loadPosting(); }
  catch (err) { b.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
});
/* Networks the browser helper knows how to open even without a saved upload page; on a Chrome network only where
   Chrome posting is on (Settings › Accounts; never X: docs/network-rules.md). */
const helperMay = (net) => HELPER_NETS.includes(net) && chanOf(net)?.chrome !== false;
const helping = new Set();
/* "Bluesky (@cafekumo)": a question before a post names the account it goes to, not only the network (BL-074). */
const netAs = (net, account) => `${NET_NAME[net] || net}${account ? ` (${account})` : ""}`;
async function drawerAct(e) {
  if (!drawer) return false;
  const t = e.target;
  if (t.closest("[data-dclose]")) { closeDrawer(); return true; }
  const nx = t.closest("[data-dnext]"); if (nx) { openDrawer(nx.dataset.dnext, drawer.net); return true; }
  const { slug, net } = drawer;
  const ch = drawer.data?.channels?.find((c) => c.name === chOf(net));
  if (t.closest("[data-dcopy]")) { await navigator.clipboard.writeText(ch?.post || ""); toast(`${ico("copy", "sm")} ${tr("pd.copied")}`); return true; }
  const at = () => zonedIso($("#dAt")?.value || "");
  if (t.closest("[data-dhelp]")) {
    // The browser helper: the studio's own Chrome window opens the network with the file and text in place.
    helping.add(net); paintDrawer();
    try {
      let r = await sendRaw("/api/helper/post", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, network: net }) });
      let j = await r.json().catch(() => ({}));
      if (!r.ok && /not installed/.test(j.error || "")) {
        toast(`${ico("download", "sm")} ${tr("pub.helperinstalling")}`, 60000);
        const ins = await sendRaw("/api/helper/install", { method: "POST" });
        if (!ins.ok) throw new Error(plainError((await ins.json().catch(() => ({}))).error, ins.status));
        r = await sendRaw("/api/helper/post", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ slug, network: net }) });
        j = await r.json().catch(() => ({}));
      }
      if (!r.ok) throw new Error(plainError(j.error, r.status));
      toast(`${ico(j.state === "ready" ? "check" : "info", "sm")} ${esc(j.message)}${["ready", "partial"].includes(j.state) ? ` ${tr("pub.helpermark")}` : ""}`, 14000);
    } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 12000); }
    finally { helping.delete(net); paintDrawer(); }
    return true;
  }
  if (t.closest("[data-dhand]")) {
    // One click: the text on the clipboard, the file saved, the network's upload page open. Paste, drop, post.
    try { await navigator.clipboard.writeText(ch?.post || ""); } catch { /* the post text is still under Post text */ }
    const v = ch?.videos?.[0];
    if (v) { const a = document.createElement("a"); a.href = file(ch.dir + "\\" + v.file); a.download = v.file; document.body.appendChild(a); a.click(); a.remove(); }
    const up = chanOf(net)?.upload; if (up) window.open(up, "_blank", "noopener");
    toast(`${ico("check", "sm")} ${tr("pub.handdone", { n: NET_NAME[net] || net })}`, 8000);
    return true;
  }
  const pb = t.closest("[data-dpub]");
  if (pb) {
    const when = pb.dataset.dpub === "at" ? zonedIso($("#dPubAt")?.value || "") : null;
    if (pb.dataset.dpub === "at" && !$("#dPubAt")?.value) { toast(tr("pd.picktime")); return true; }
    const n = netAs(net, connections[chOf(net)]?.account);
    if (!(await askYes([when ? tr("pub.askat", { s: slug, n, t: whenText(when) }) : tr("pub.asknow", { s: slug, n }), ...(drawer.fit?.ok === false ? fitSays(drawer.fit) : [])].join("\n")))) return true;
    try {
      const p = postState(slug)[net], three = net === "instagram-story" ? $("#dThree")?.checked ?? threeParts(p) : undefined;
      publishing.add(`post-${slug}-${net}`); if (when) bookingAt.add(`post-${slug}-${net}`); else bookingAt.delete(`post-${slug}-${net}`); paintDrawer();
      await post("/api/publish", { slug, network: net, at: when || undefined, id: p && ["planned", "failed", "missing"].includes(p.status) ? p.id : undefined, three });
      toast(`${ico(when ? "cal" : "send", "sm")} ${when ? tr("pub.bookstarted", { n: NET_NAME[net] || net, t: whenText(when) }) : tr("pub.started", { n: NET_NAME[net] || net })}`, 5000);
    } catch (err) { publishing.delete(`post-${slug}-${net}`); bookingAt.delete(`post-${slug}-${net}`); paintDrawer(); toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return true;
  }
  try {
    if (t.closest("[data-dplan]")) {
      if (!$("#dAt").value) { toast(tr("pd.picktime")); return true; }
      await post("/api/posts/plan", { slug, network: net, at: at() });
      toast(`${ico("cal", "sm")} ${tr("pd.planned", { n: NET_NAME[net], t: whenText(at()) })}`); await loadPosting(); return true;
    }
    if (t.closest("[data-dyt]")) {
      const when = at();  // read before the question: the drawer may be drawn again while it waits
      if (!(await askYes([tr("pd.ytask", { s: slug, n: netAs(net, yt.channel?.title), t: whenText(when) }), ...(drawer.fit?.ok === false ? fitSays(drawer.fit) : [])].join("\n")))) return true;
      await post("/api/youtube/upload", { slug, at: when, privacy: "private" });
      toast(`${ico("send", "sm")} ${tr("pd.ytgo", { s: slug })}`, 4000); await loadOverview(); return true;
    }
    if (t.closest("[data-dbooked]")) {
      if (!$("#dAt").value) { toast(tr("pd.picktime")); return true; }
      const link = ($("#dLink")?.value || "").trim();
      if (link && !/^https:\/\//.test(link)) { toast(`${ico("alert", "sm")} ${tr("pd.badlink")}`, 4000); return true; }
      const p = postState(slug)[net];
      const id = p?.status === "planned" || mayBeOut(p) ? p.id : (await post("/api/posts/plan", { slug, network: net, at: at() })).id;
      await post("/api/posts/booked", { id, url: link, at: at() });
      toast(`${ico("cal", "sm")} ${tr("pd.bookeddone", { n: NET_NAME[net], t: whenText(at()) })}`); await loadPosting(); return true;
    }
    if (t.closest("[data-dposted]")) {
      const link = ($("#dLink")?.value || "").trim();
      if (link && !/^https:\/\//.test(link)) { toast(`${ico("alert", "sm")} ${tr("pd.badlink")}`, 4000); return true; }
      let p = postState(slug)[net];
      const id = p?.status === "planned" || mayBeOut(p) ? p.id : (await post("/api/posts/plan", { slug, network: net, at: zonedIso(wallOf(Date.now())) })).id;
      await post("/api/posts/done", { id, url: link });
      // Stay on this post: the panel now leads with "View post"; Next is one click away in the footer.
      toast(`${ico("check", "sm")} ${tr("pd.done", { n: NET_NAME[net], s: slug })}`); await loadPosting();
      return true;
    }
    const lk = t.closest("[data-dlink]");
    if (lk) {
      const url = ($("#dFix")?.value || "").trim();
      if (!/^https:\/\//.test(url)) { toast(`${ico("alert", "sm")} ${tr("pd.badlink")}`, 4000); return true; }
      await post("/api/posts/link", { id: +lk.dataset.dlink, url });
      toast(`${ico("check", "sm")} ${tr("pd.linksaved")}`); await loadPosting(); return true;
    }
    if (t.closest("[data-dprep]")) {
      drawer.prepping = true; paintDrawer();
      try {
        await post("/api/package", { slug, channels: [filesFor(net)] });
        drawerCache.delete(slug);
        toast(`${ico("check", "sm")} ${tr("pd.prepdone", { n: NET_NAME[net] })}`);
        await openDrawer(slug, net);
      } finally { if (drawer) { drawer.prepping = false; paintDrawer(); } }
      return true;
    }
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 6000); return true; }
  return false;
}
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && drawer) closeDrawer(); else if (e.key === "Escape" && planner) { planner = null; renderHome(true); } });

/* ---------- Plan posts: a week (or more) for every network at once ----------
   One reel per network per day at the audience's evening hour, reels in Posting order, days that already
   have a post on that network are left alone. YouTube is a real schedule (uploaded now, public at the time,
   one upload after another); every other network becomes a reminder with its files ready. */
let planner = null;
/* Every free slot of every chosen network over the days, each filled with the next reel that network has
   not had (approved first; unreviewed ones only when "Approved only" is off). A reel is not used twice on
   one network, and a day's slots on one network get different reels. */
/* What each network can really do from here. Booked for real: YouTube, the studio's own posts, and the sites your Chrome
   schedules (each only so far ahead, the same limits as server/helper.mjs). Anything else stays a reminder. */
/* Sent by the studio through its own connection. Instagram reels only while the Facebook connection can publish to the
   linked Instagram account (connections.instagram is listed only then: py/studio/publish.py connections); without it
   Instagram stays a reminder you post by hand. The same for every optional network (Mastodon, a webhook, a plugin). */
const STUDIO_NETS = { includes: (n) => NETS.some((x) => x.id === n && x.connector && x.row != null && (!x.optional || !!connections?.[n]?.connected)) };
const BOOK_AHEAD = { ...CHROME_NETS, facebook: AMC_LIMIT.facebook };  // days ahead each site accepts a booking (Facebook refuses reels beyond 29)
const PLAN_GAP = { facebook: 2 };  // the fewest days between two posts (GAP in server/helper.mjs)
const PLAN_WEEKLY = ["linkedin", "line-oa"];  // at most one a week: its first slot, never within 7 days of another
/* When your Chrome last had this network open, if within 30 days (0 = not): it booked a post there, or read one that is
   out ("read in your Chrome"). One you posted yourself says nothing about this browser. "I'm signed in" lives in one browser, so a second one asked again for networks that had posted that week. */
const signedByPosts = (n) => { const t = Math.max(0, ...postsLog.filter((p) => p.network === n).map((p) => (/in your Chrome\)/.test(p.note || "") && p.seen_at ? Date.parse(p.seen_at) : p.status === "scheduled" && p.url ? Date.parse(String(p.created || "").replace(" ", "T")) : 0) || 0)); return Date.now() - t < 30 * 864e5 ? t : 0; };
/* A network taken out of the daily plan (Runs by itself): nothing is booked there by itself, so nothing is asked or promised. */
const planLeaves = (n) => { const on = autoView?.settings?.plan?.networks; return Array.isArray(on) && on.length > 0 && !on.includes(n); };  // none named: all of them
/* Your Chrome books here: not on X, which forbids it, nor where Chrome posting is off. There a post is a reminder: until 31 Dec 2026
   Plan posts offered X every day, and each one came back as an error. */
const chromeBooks = (n) => n in CHROME_NETS && chanOf(n)?.chrome !== false;
const planBooks = (n) => n === "youtube" || chromeBooks(n) || STUDIO_NETS.includes(n);
const planReady = (n) => (n === "youtube" ? !!yt.connected : STUDIO_NETS.includes(n) ? !!connections[n]?.connected : true);
/* Every waiting reel once before any repeats, stories taken in turn so one does not run for days. */
function plannerPool(approvedOnly = planner?.approvedOnly ?? true) {
  const themes = new Map();
  const waiting = overview.reels.filter((r) => !r.house && r.rendered && !busyJob(r) && !isSkipped(r.slug) && reelState(r) === "topost" && (!approvedOnly || r.status === "approved"));
  for (const r of waiting) { const k = r.theme || r.slug; if (!themes.has(k)) themes.set(k, []); themes.get(k).push(r); }
  const lists = [...themes.values()].map((l) => l.sort((a, b) => /-ai$/.test(a.slug) - /-ai$/.test(b.slug) || (b.updated || 0) - (a.updated || 0)));
  const out = [];
  for (let i = 0; lists.some((l) => l[i]); i++) for (const l of lists) if (l[i]) out.push(l[i]);
  return out;
}
const planFits = (r, n) => !postState(r.slug)[n] && !notForLong(r.slug, n) && (n !== "linkedin" || isLong(r.slug)) && !(n === "gbp" && r.faces > 0);  // Maps: no people (Google refused one post)
function plannerPlan(P = planner, pool = plannerPool()) {
  const out = [], used = new Set();
  const today = wallOf(Date.now()).slice(0, 10), DAY = 864e5;
  const times = Object.fromEntries([...P.nets].map((n) => [n, takenTimes(n)]));
  const busy = Object.fromEntries([...P.nets].map((n) => [n, new Set(postsLog.filter((p) => p.network === n && holdsSlot(p)).map((p) => dayOf(p.at)))]));
  // One headline per network per two weeks: what each network already shows, and when (planned rows count too).
  const hookOf = Object.fromEntries(overview.reels.map((r) => [r.slug, r.hookText || ""]));
  const shown = Object.fromEntries([...P.nets].map((n) => [n, postsLog.filter((p) => p.network === n && holdsSlot(p) && p.at).map((p) => ({ h: hookOf[p.slug], t: new Date(p.at).getTime() }))]));
  const repeats = (r, n, at) => !!hookOf[r.slug] && shown[n].some((x) => x.h === hookOf[r.slug] && Math.abs(x.t - Date.parse(at)) <= 14 * DAY);
  P.skippedRepeat = 0;
  let day = P.start;
  for (let i = 0; i < P.days && used.size < pool.length; i++, day = nextDay(day)) {
    const dow = new Date(day + "T12:00Z").getUTCDay(), ahead = Math.round((Date.parse(day + "T12:00Z") - Date.parse(today + "T12:00Z")) / DAY);
    for (const n of P.nets) {
      if (busy[n].has(day) || (planBooks(n) && ahead >= (BOOK_AHEAD[n] ?? 9999))) continue;  // one post per network per day; a site's own limit
      const weekly = PLAN_WEEKLY.includes(n);
      for (const s of weekly ? slotsOf(n).slice(0, 1) : slotsOf(n)) {
        if (s.dow >= 0 && s.dow !== dow) continue;
        const at = zonedIso(`${day}T${s.hm}`);
        if (!slotFree(times[n], at) || (weekly && times[n].some((t) => Math.abs(t - Date.parse(at)) < 7 * DAY - 36e5))) continue;
        const fits = pool.filter((x) => !used.has(x.slug) && planFits(x, n));
        const r = fits.find((x) => !repeats(x, n, at));
        if (!r) { if (fits.length) P.skippedRepeat++; break; }
        used.add(r.slug); busy[n].add(day); times[n].push(Date.parse(at)); shown[n].push({ h: hookOf[r.slug], t: Date.parse(at) });
        out.push({ day, hm: s.hm, net: n, slug: r.slug, at, hook: r.hook, updated: r.updated });
        break;
      }
    }
  }
  P.left = pool.length - used.size;
  return out;
}
/* What a plan by hand does past the daily plan's rules, counted and said in one line; it stops nothing. held: [{net, day, theme}] already
   booked or out. More than `cap` posts in a week on a network, the same story within `rest` days there, a season that is not now. */
function planPast(plan, held, { cap, rest, off }) {
  const all = [...held], n = { week: 0, story: 0, season: 0 }, num = (d) => Date.parse(d + "T00:00Z") / 864e5, week = (d) => Math.floor((num(d) + 3) / 7);
  for (const x of plan) {
    const on = all.filter((y) => y.net === x.net);
    if (on.filter((y) => week(y.day) === week(x.day)).length >= cap) n.week++;
    if (rest > 0 && x.theme && on.some((y) => y.theme === x.theme && Math.abs(num(y.day) - num(x.day)) < rest)) n.story++;
    if (off(x.season, x.day)) n.season++;
    all.push(x);
  }
  return n;
}
Object.assign(I18N.en, { "plan.past": "Past the studio's usual rules: {l}. You can still book.", "plan.past.week": "{n} over {c} a week", "plan.past.story": "{n} within {c} days of the same story", "plan.past.season": "{n} out of season" });
Object.assign(I18N.ja, { "plan.past": "いつものルールから外れます：{l}。このまま予約もできます。", "plan.past.week": "週{c}本を超える投稿が{n}件", "plan.past.story": "同じ話題が{c}日以内に続く投稿が{n}件", "plan.past.season": "季節外れが{n}件" });
function planPastHtml(plan) {
  const of = new Map(overview.reels.map((r) => [r.slug, r])), set = autoView?.settings?.plan || {}, cap = set.perWeek || 5, rest = set.themeDays ?? 3;
  const held = postsLog.filter((p) => holdsSlot(p) && p.at).map((p) => ({ net: p.network, day: dayOf(p.at), theme: of.get(p.slug)?.theme }));
  const n = planPast(plan.map((x) => ({ net: x.net, day: x.day, theme: of.get(x.slug)?.theme, season: of.get(x.slug)?.seasonSeen })), held, { cap, rest, off: offSeason });
  const l = [["week", cap], ["story", rest], ["season", 0]].filter(([k]) => n[k]).map(([k, c]) => tr("plan.past." + k, { n: n[k], c }));
  return l.length ? `<p class="note warnline plpast">${ico("alert", "sm")} ${esc(tr("plan.past", { l: l.join(lang === "ja" ? "、" : ", ") }))}</p>` : "";
}
function plannerHtml() {
  const P = planner, plan = plannerPlan(), days = [...new Set(plan.map((x) => x.day))];
  const ytN = plan.filter((x) => x.net === "youtube").length;
  return `<div class="lightbox" data-plclose="1"><div class="lb-card planner" role="dialog" aria-modal="true" aria-label="${esc(tr("plan.title"))}">
    <div class="pk-head"><h3>${ico("cal")} ${tr("plan.title")}${why("plan.lead")}</h3><span class="grow"></span><button data-plclose="1" data-kind="quiet">${ico("x", "sm")}${tr("src.close")}</button></div>
    <div class="row wrap">${netsInUse().map((n) => planReady(n)
      ? `<label class="toggle ${P.nets.has(n) ? "on" : ""}"><input type="checkbox" data-plnet="${n}" ${P.nets.has(n) ? "checked" : ""}>${netLogo(n, "sm")} ${esc(NET_NAME[n])}${planBooks(n) ? "" : ` <span class="meta">${tr("plan.reminder")}</span>`}${tcStalled().has(n) ? ` <span class="tc-test">${esc(tr("tc.test.paused"))}</span>` : ""}</label>`
      : `<button class="toggle warnline" data-plclose="1" data-goto="accounts">${netLogo(n, "sm")} ${esc(NET_NAME[n])} <span class="meta">${tr("plan.connect")}</span></button>`).join("")}</div>
    <div class="row"><label class="meta">${tr("plan.from")} <input type="date" id="plStart" value="${P.start}"></label>
      <label class="meta">${tr("plan.days")} <select id="plDays">${[[7, "7"], [14, "14"], [30, "30"], [120, tr("plan.everything")]].map(([d, label]) => `<option value="${d}" ${d === P.days ? "selected" : ""}>${esc(label)}</option>`).join("")}</select></label>
      <label class="meta"><input type="checkbox" id="plApproved" ${P.approvedOnly ? "checked" : ""}> ${tr("plan.approved")}</label>${tzHint()}</div>
    ${[...tcStalled().values()].map((x) => `<p class="note warnline tc-paused">${ico("alert", "sm")} <b>${esc(tr(x.stalled ? "tc.plan.paused" : x.unearned.metric === "views" ? "jn_post.earn" : "jn_post.earnr", { net: NET_NAME[x.network] || x.network }))}</b> ${esc(x.stalled ? tr("tc.plan.pausedwhy", { net: NET_NAME[x.network] || x.network, m: x.measured }) : tr(x.unearned.metric === "views" ? "jn_post.earnviews" : "jn_post.earnlikes", { n: x.unearned.posts, d: x.unearned.days, p: x.unearned.perPost }))}</p>`).join("")}
    <p class="meta">${[...P.nets].map((n) => `${esc(NET_NAME[n])} ${slotsOf(n).map((s) => (s.dow >= 0 ? WEEKDAYS[s.dow] + " " : "") + s.hm).join(" · ")}`).join(" ／ ")}</p>
    <div class="plgrid">${days.length ? `<table class="matrix"><thead><tr><th>${tr("plan.day")}</th>${[...P.nets].map((n) => `<th>${netLogo(n, "sm")}</th>`).join("")}</tr></thead><tbody>
      ${days.map((d) => `<tr><td class="meta">${esc(whenText(zonedIso(d + "T12:00")).replace(/[,\s]*\d{1,2}:\d{2}.*$/, ""))}</td>${[...P.nets].map((n) => { const xs = plan.filter((y) => y.day === d && y.net === n);
        return `<td>${xs.length ? xs.map((x) => `<span class="mthumb sm" title="${esc(`${x.hm} ${x.slug}`)}" style="background-image:url('${x.hook ? thumb(x.hook, 120) + "&v=" + (x.updated || 0) : ""}')"></span>`).join("") : `<span class="meta">—</span>`}</td>`; }).join("")}</tr>`).join("")}</tbody></table>`
      : `<p class="note">${tr("plan.nothing")}</p>`}</div>
    ${planPastHtml(plan)}
    ${ytN ? `<p class="note warnline">${ico("alert", "sm")} ${tr("plan.ytwarn", { n: ytN })}</p>` : ""}
    ${P.skippedRepeat ? `<p class="note warnline">${ico("alert", "sm")} ${tr("plan.repeatskip", { n: P.skippedRepeat })} <a href="#/words" data-plclose="1">${tr("w.fix")}</a></p>` : ""}
    <div class="row"><span class="meta">${tr("plan.sum", { n: plan.length, d: days.length })}${P.left ? ` · ${tr("plan.left", { n: P.left })}` : ""}</span><span class="grow"></span>
      <button class="primary" id="plGo" ${plan.length && !P.busy ? "" : "disabled"} data-kind="send">${ico("cal", "sm")}${P.busy ? esc(P.busy) : planWords(P.armed ? "sure" : "go", plan)}</button></div>
  </div></div>`;
}
/* Track C (24 Nov): the networks Plan posts pauses, by the same rules as Runs by itself and Needs you (perf.reach
   "stalled" and "unearned", counted on the account in use now; until 24 Dec it knew the first only, and offered 44
   posts of which most went to networks the studio itself had paused). Read now and then; the server keeps the answer. */
let tcReach = null, tcReachAt = 0;
const unseenNet = (n) => { tcStalled(); return (tcReach?.networks || []).find((x) => x.stalled && x.network === n); };  // it posts, nobody is shown it
function tcStalled() {
  if (Date.now() - tcReachAt > 10 * 60e3) {
    tcReachAt = Date.now();
    api("/api/perf/reach").then((r) => { tcReach = r; if (planner) { const s = tcStalled(); for (const n of s.keys()) if (!planner.touched?.has(n)) planner.nets.delete(n); renderHome(true); } else if ((page === "accounts" || page === "review") && atHome()) renderHome(true); }).catch(() => {});
  }
  if (autoView?.settings?.plan?.skipStalled === false) return new Map();
  return new Map((tcReach?.networks || []).filter((x) => x.stalled || x.unearned?.posts).map((x) => [x.network, x]));  // both rules of server/autoplan.mjs
}
/* The planner by hand: every network, any day. Plan posts itself opens the proposal (72-runway.js openPlanner). */
function openPlannerByHand() {
  const quiet = tcStalled();
  planner = { nets: new Set(netsInUse().filter((n) => planBooks(n) && planReady(n) && !quiet.has(n))), start: wallOf(Date.now()).slice(0, 10), days: 14, approvedOnly: true, busy: "", armed: false, left: 0, touched: new Set() };
  renderHome(true);
}
/** Book a list of posts one after another: {slug, net, at}. say(text) shows how far it is. The files first, then YouTube, whose uploads take minutes. */
async function planBook(plan, say) {
  const yts = plan.filter((x) => x.net === "youtube"), rest = plan.filter((x) => x.net !== "youtube"), failed = [];
  let ok = 0;
  for (const [i, x] of rest.entries()) {
    say(tr("plan.doing", { i: i + 1, n: plan.length }));
    try { await planPut(x); ok++; } catch (err) { failed.push({ x, why: err.message }); }
  }
  for (const [i, x] of yts.entries()) {
    let late = 0;
    say(tr("plan.yt", { i: i + 1, n: yts.length, s: reelName(x.slug) }));
    try {
      const done = new Promise((res) => jobWaiters.set(x.slug, res));
      await post("/api/youtube/upload", { slug: x.slug, at: x.at, privacy: "private" });
      const j = await Promise.race([done, new Promise((res) => { late = setTimeout(() => res({ status: "timeout" }), 20 * 60000); })]);
      if (j.status === "done") ok++; else failed.push({ x, why: j.status === "timeout" ? tr("plan.slow") : plainFail((j.lines || []).slice(-1)[0]) });
    } catch (err) { failed.push({ x, why: err.message }); } finally { clearTimeout(late); jobWaiters.delete(x.slug); }
  }
  return { ok, failed };
}
const planFailed = (failed) => failed.map((f) => esc(`${NET_NAME[f.x.net] || f.x.net} · ${reelName(f.x.slug)}: ${f.why}`)).join("<br>");
/* Bookings and reminders are two things: "7 posts booked · 2 reminders set". */
function planWords(key, list) {
  const n = list.filter((x) => planBooks(x.net)).length, r = list.length - n;
  return [n || !r ? tr(`plan.${key}`, { n }) : "", r ? tr(`plan.${n && key === "sure" ? "go" : key}r`, { n: r }) : ""].filter(Boolean).join(" · ");
}
async function runPlanner() {
  const mine = planner;
  if (!mine.armed) { mine.armed = true; renderHome(true); return; }  // second press confirms (no pop-up)
  // Closed meanwhile, it goes on and says how it ended (until 30 Dec 2026 closing it stopped the rest without a word).
  const list = plannerPlan(), { failed } = await planBook(list, (s) => { mine.busy = s; if (planner === mine) renderHome(true); });
  if (planner === mine) planner = null;
  await loadPosting(); await loadOverview(); renderHome(true);
  toast(`${ico(failed.length ? "alert" : "check", "sm")} ${planWords("done", list.filter((x) => !failed.some((f) => f.x === x)))}${failed.length ? `<br>${planFailed(failed)}` : ""}`, failed.length ? 12000 : 5000);
}
document.addEventListener("change", (e) => {
  if (!planner) return;
  const t = e.target;
  if (t.dataset.plnet) { t.checked ? planner.nets.add(t.dataset.plnet) : planner.nets.delete(t.dataset.plnet); planner.touched?.add(t.dataset.plnet); }
  else if (t.id === "plStart") planner.start = t.value || planner.start;
  else if (t.id === "plApproved") planner.approvedOnly = t.checked;
  else if (t.id === "plDays") planner.days = +t.value;
  else return;
  planner.armed = false;
  renderHome(true);
});
document.addEventListener("click", async (e) => {
  if (await drawerAct(e)) { e.preventDefault(); e.stopPropagation(); return; }
  if (e.target.closest("#syncBtn")) return refreshAll();
  if (e.target.closest("#openPlanner")) return openPlanner();
  if (planner && e.target.closest("[data-plclose]") && (e.target.matches("[data-plclose]") || e.target.closest("button[data-plclose]"))) { planner = null; return renderHome(true); }
  if (planner && e.target.closest("#plGo")) return runPlanner();
}, true);

/* ---------- Stop bookings (29 Nov 2026, the owner: "stop the scheduled tasks from tomorrow onwards — a good test to make
   sure all stop functions work in the console via UI/UX"). POST /api/posts/stop: a dry run lists every booking from the
   day on with how it is taken back; one press more starts the "posts-stop" job; the networks nothing can take back yet
   (BL-021: Pinterest, LinkedIn, Google Maps, LINE) get a checklist with their pages and a "Done there" tick each. In a
   dialog, so the Posting page stays as short as it was. ---------- */
const STP_HOW = [["drop", "stp.h.drop"], ["youtube", "stp.h.youtube"], ["facebook", "stp.h.facebook"], ["helper", "stp.h.helper"], ["by-hand", "stp.h.hand"]];
const STP_JOB = "posts-stop";
// Where each network keeps its scheduled posts, in the page's language (the server's own steps are the fallback).
const STP_STEP = { pinterest: "stp.step.pinterest", linkedin: "stp.step.linkedin", gbp: "stp.step.gbp", "line-oa": "stp.step.lineoa", "line-voom": "stp.step.linevoom",
  instagram: "stp.step.instagram", threads: "stp.step.threads", youtube: "stp.step.youtube", facebook: "stp.step.facebook" };
let stp = null;
const stpDay = (d) => whenText(zonedIso(d + "T12:00")).replace(/[,、\s]*\d{1,2}:\d{2}.*$/, "");  // "Mon 30 Nov", no comma left
const stpRows = () => (stp?.preview?.rows || []).filter((r) => !stp.off.has(r.network));
const stpBusy = () => !!stp?.job && ["queued", "running"].includes(stp.job.status);
const stpAutoOn = () => autoView?.settings?.plan?.on !== false;
/** only: one network (What needs you › Stop the N booked): the others start unticked, and Plan posts is left as it is. */
function openStop(only = "") {
  stp = { from: wallOf(Date.now() + (only ? 0 : 86400000)).slice(0, 10), off: new Set(), preview: null, loading: true, armed: false, job: null, error: "", done: new Set(), autoOff: !only, only };
  if (autoView === null && !autoLoading) loadAuto().then(() => { if (stp && autoView) renderHome(true); });
  renderHome(true);
  stpPreview();
  api("/api/job?slug=" + STP_JOB).then((j) => { if (stp && ["queued", "running"].includes(j?.status)) { stp.job = j; stpFollow(); } }).catch(() => {});
}
async function stpPreview() {
  if (!stp) return;
  // Only the newest question may answer: the dialog closed and opened again for one network, or another day picked, while
  // an earlier dry run was still on its way, got that run's list and its ticks.
  const mine = stp, seq = (mine.seq = (mine.seq || 0) + 1), late = () => stp !== mine || mine.seq !== seq;
  Object.assign(mine, { loading: true, armed: false, error: "" });
  renderHome(true);
  try {
    const p = await post("/api/posts/stop", { from: mine.from, dryRun: true }); if (late()) return;
    mine.preview = p;
    if (mine.only) { mine.off = new Set((p.rows || []).map((r) => r.network).filter((n) => n !== mine.only)); mine.only = ""; }
  } catch (err) { if (late()) return; mine.preview = null; mine.error = err.message; }
  mine.loading = false; renderHome(true);
}
async function stpFollow() {
  while (stp && stpBusy()) {
    renderHome(true);
    await new Promise((r) => setTimeout(r, 1500));
    try { const j = await api("/api/job?slug=" + STP_JOB); if (stp) stp.job = j; } catch { /* the next poll */ }
  }
  if (!stp) return;
  await loadPosting().catch(() => {});
  toast(`${ico(stp.job?.status === "done" ? "check" : "alert", "sm")} ${esc(stpResultText(stp.job) || tr("stp.ended"))}`, 8000);
  stpPreview();  // what is left: failures to try again, the by-hand checklist
}
function stpResultText(j) {
  const rows = j?.result?.rows || [];
  if (!rows.length) return "";
  const ok = rows.filter((r) => r.done).length, bad = rows.filter((r) => r.done === false).length, hand = rows.filter((r) => r.how === "by-hand").length;
  return [tr("stp.result", { ok, n: rows.length }), bad ? tr("stp.resultbad", { n: bad }) : "", hand ? tr("stp.resulthand", { n: hand }) : ""].filter(Boolean).join(" ");
}
async function runStop() {
  const rows = stpRows();
  if (!rows.length || stpBusy()) return;
  if (!stp.armed) { stp.armed = true; return renderHome(true); }  // the second press confirms (no pop-up)
  stp.armed = false;
  if (stp.autoOff && stpAutoOn()) {
    try { autoView = { ...autoView, ...(await post("/api/autopost", { set: { plan: { on: false } } })) }; toast(`${ico("check", "sm")} ${esc(tr("stp.autodone"))}`, 5000); }
    catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  }
  const nets = [...new Set((stp.preview?.rows || []).map((r) => r.network))].filter((n) => !stp.off.has(n));
  try { stp.job = await post("/api/posts/stop", { from: stp.from, dryRun: false, ...(stp.off.size ? { networks: nets } : {}) }); }
  catch (err) { stp.error = err.message; return renderHome(true); }
  stpFollow();
}
async function stpMarkDone(ids) {
  ids = ids.filter((id) => !stp.done.has(id));
  if (!ids.length) return;
  try {
    const r = await post("/api/posts/stop", { from: stp.from, done: ids });
    const bad = (r.stopped || []).filter((x) => x.error);
    (r.stopped || []).filter((x) => !x.error).forEach((x) => stp.done.add(x.id));
    if (bad.length) toast(`${ico("alert", "sm")} ${bad.map((x) => esc(x.error)).join("<br>")}`, 10000);
    loadPosting().catch(() => {});
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  renderHome(true);
}
function stpRowHtml(r) {
  const out = stp.job?.result?.rows?.find((x) => x.id === r.id && x.done === false);
  return `<li>${netLogo(r.network, "sm")}<span class="clamp" lang="ja" title="${esc(r.slug)}">${esc(reelName(r.slug))}</span><span class="meta">${esc(whenText(r.at))}</span>${out ? `<span class="warnline" title="${esc(out.error || "")}">${ico("alert", "sm")}${esc(tr("stp.fail"))}: ${esc(out.error || "")}</span>` : ""}</li>`;
}
function stpHandHtml(rows) {
  const by = new Map();
  for (const r of rows) { if (!by.has(r.network)) by.set(r.network, []); by.get(r.network).push(r); }
  return `<div class="stp-hand"><p class="note">${ico("info", "sm")} ${tr("stp.hand.why", { list: esc([...by.keys()].map((n) => NET_NAME[n] || n).join(", ")) })}</p>
    ${[...by.entries()].map(([n, xs]) => { const left = xs.filter((x) => !stp.done.has(x.id));
      return `<div class="stp-net"><div class="row wrap">${netLogo(n, "sm")}<b>${esc(NET_NAME[n] || n)}</b>${xs[0].url ? `<a class="btn" href="${escUrl(xs[0].url)}" target="_blank" rel="noopener" data-kind="open">${ico("link", "sm")}${tr("stp.hand.open", { n: esc(NET_NAME[n] || n) })}</a>` : ""}<span class="grow"></span>${left.length > 1 ? `<button data-stpdonenet="${esc(n)}" data-kind="do">${ico("check", "sm")}${tr("stp.hand.all", { n: left.length })}</button>` : ""}</div>
        <p class="meta">${esc(STP_STEP[n] ? tr(STP_STEP[n]) : xs[0].steps || "")}</p>
        <ul class="stp-list">${xs.map((r) => `<li>${esc(whenText(r.at))} · <span class="clamp" lang="ja" title="${esc(r.slug)}">${esc(reelName(r.slug))}</span>${r.maybe ? `<span class="warnline">${ico("alert", "sm")}${tr("stp.maybe")}</span>` : ""}<span class="grow"></span>${stp.done.has(r.id) ? `<span class="okline">${ico("check", "sm")}${tr("stp.hand.ticked")}</span>` : `<button data-stpdone="${r.id}" data-kind="do">${ico("check", "sm")}${tr("stp.hand.done")}</button>`}</li>`).join("")}</ul></div>`; }).join("")}</div>`;
}
function stopHtml() {
  const S = stp, rows = stpRows(), busy = stpBusy(), j = S.job;
  const todo = rows.filter((r) => !stp.done.has(r.id));  // a by-hand row ticked "Done there" is stopped already: not counted again
  const nets = [...new Set((S.preview?.rows || []).map((r) => r.network))];
  const count = (n) => (S.preview?.rows || []).filter((r) => r.network === n).length;
  const groups = STP_HOW.map(([how, key]) => [how, key, rows.filter((r) => r.how === how)]).filter(([, , xs]) => xs.length);
  const auto = !autoView ? "" : stpAutoOn()
    ? `<label class="meta stp-auto"><input type="checkbox" id="stpAuto" ${S.autoOff ? "checked" : ""}> ${tr("stp.auto", { what: esc(tr("ab.plan")) })}</label>`
    : `<p class="meta">${ico("check", "sm")} ${tr("stp.autooff")}</p>`;
  const finished = j && !busy && j.result ? `<p class="notice ${j.status === "done" ? "" : "warn"}">${ico(j.status === "done" ? "check" : "alert", "sm")}<span>${esc(stpResultText(j))}</span></p>` : "";
  return `<div class="lightbox" data-stpclose="1"><div class="lb-card planner stp" role="dialog" aria-modal="true" aria-label="${esc(tr("stp.title"))}">
    <div class="pk-head"><h3>${ico("pause")} ${tr("stp.title")}</h3><span class="grow"></span><button data-stpclose="1" data-kind="quiet">${ico("x", "sm")}${tr("src.close")}</button></div>
    <p class="note">${tr("stp.lead")}</p>
    <div class="row wrap"><label class="meta">${tr("stp.from")} <input type="date" id="stpFrom" value="${esc(S.from)}" min="${esc(wallOf(Date.now()).slice(0, 10))}" ${busy ? "disabled" : ""}></label>${tzHint()}</div>
    ${nets.length > 1 ? `<div class="row wrap" role="group" aria-label="${esc(tr("stp.nets"))}">${nets.map((n) => `<label class="toggle ${S.off.has(n) ? "" : "on"}"><input type="checkbox" data-stpnet="${esc(n)}" ${S.off.has(n) ? "" : "checked"} ${busy ? "disabled" : ""}>${netLogo(n, "sm")} ${esc(NET_NAME[n] || n)} <span class="meta">${count(n)}</span></label>`).join("")}</div>` : ""}
    ${S.error ? `<p class="notice warn">${ico("alert", "sm")}<span>${esc(S.error)}</span></p>` : ""}
    ${finished}
    ${busy ? `<div class="stp-run" aria-live="polite"><p class="meta">${ico("hourglass", "sm")} ${esc(tr("stp.running", { s: j.stage || 1 }))} · ${esc(j.label || "")}</p>${j.of ? `<progress max="${j.of}" value="${j.done || 0}"></progress>` : `<progress></progress>`}</div>`
      : S.loading ? `<p class="meta">${ico("hourglass", "sm")} ${tr("stp.loading")}</p>`
      : !rows.length ? `<p class="note">${ico("check", "sm")} ${tr("stp.none", { d: esc(stpDay(S.from)) })}</p>`
      : `<div class="stp-groups">${groups.map(([how, key, xs]) => `<details class="stp-g" ${how === "by-hand" ? "open" : ""}><summary><b>${xs.length}</b> ${tr(key)}</summary>${how === "by-hand" ? stpHandHtml(xs) : `<ul class="stp-list">${xs.map(stpRowHtml).join("")}</ul>`}</details>`).join("")}</div>`}
    ${auto}
    ${S.armed && todo.length && !busy ? `<div class="notice warn stp-ask">${ico("alert", "sm")}<span><b>${tr("stp.ask", { n: todo.length, d: esc(stpDay(S.from)) })}</b> ${tr("stp.askwhy")}</span></div>` : ""}
    <div class="row"><span class="meta">${S.preview && !busy ? tr("stp.sum", { n: todo.length, d: esc(stpDay(S.from)) }) : ""}</span><span class="grow"></span>
      ${S.armed ? `<button id="stpCancel" data-kind="quiet">${tr("stp.cancel")}</button>` : ""}
      <button class="${S.armed ? "primary danger" : ""}" id="stpGo" ${todo.length && !busy && !S.loading ? "" : "disabled"} data-kind="drop">${ico("pause", "sm")}${tr(S.armed ? "stp.yes" : "stp.go", { n: todo.length })}</button></div>
  </div></div>`;
}
document.addEventListener("change", (e) => {
  if (!stp) return;
  const t = e.target;
  if (t.id === "stpFrom") { stp.from = t.value || stp.from; return stpPreview(); }
  if (t.dataset.stpnet) { t.checked ? stp.off.delete(t.dataset.stpnet) : stp.off.add(t.dataset.stpnet); stp.armed = false; return renderHome(true); }
  if (t.id === "stpAuto") { stp.autoOff = t.checked; return renderHome(true); }
});
document.addEventListener("click", (e) => {
  if (e.target.closest("#stpOpen")) return openStop();
  if (!stp) return;
  if (e.target.closest("[data-stpclose]") && (e.target.matches("[data-stpclose]") || e.target.closest("button[data-stpclose]"))) { stp = null; return renderHome(true); }
  if (e.target.closest("#stpGo")) return runStop();
  if (e.target.closest("#stpCancel")) { stp.armed = false; return renderHome(true); }
  const one = e.target.closest("[data-stpdone]");
  if (one) return stpMarkDone([Number(one.dataset.stpdone)]);
  const net = e.target.closest("[data-stpdonenet]");
  if (net) return stpMarkDone(stpRows().filter((r) => r.how === "by-hand" && r.network === net.dataset.stpdonenet).map((r) => r.id));
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && stp && page === "posting") { stp = null; renderHome(true); } });

/* ---------- The bookings in your own calendar (server/calendar.mjs) ----------
   An address a calendar app reads by itself. It is shown once: the studio keeps only its hash, so "New address" gives another. */
let CAL = null;
Object.assign(I18N.en, { "cal.open": "In my calendar", "cal.make": "Make an address", "cal.again": "New address", "cal.end": "End it", "cal.file": "Save as a file",
  "cal.what": "Your calendar app reads this address by itself, so new times appear there.", "cal.made": "An address is in use since {t}.",
  "cal.put": "Copy it now: it is shown once. Add it in your calendar app as a subscription.", "cal.copy": "Copy", "cal.copied": "Address copied", "cal.ended": "The address is ended. Calendars stop updating.",
  "cal.askagain": "Make a new address? The one in use stops working.",
  "cal.why": "Whoever has the address can read your titles, networks and times, and nothing else. It belongs to this project, and answers while this project is open.\n\nOn this computer: Apple Calendar, Thunderbird. On a phone: open the studio there (Settings › Anywhere) and make the address on the phone.\n\nGoogle Calendar and Outlook on the web read addresses from their own computers, which cannot reach this one. Save the file and import it there. It does not update." });
Object.assign(I18N.ja, { "cal.open": "カレンダーで見る", "cal.make": "アドレスを作る", "cal.again": "新しいアドレス", "cal.end": "使うのをやめる", "cal.file": "ファイルに保存",
  "cal.what": "カレンダーアプリがこのアドレスを自動で読みます。予定を変えると、カレンダーも変わります。", "cal.made": "{t}に作ったアドレスを使用中です。",
  "cal.put": "表示は今回だけです。コピーして、カレンダーアプリの「照会」や「購読」に追加してください。", "cal.copy": "コピー", "cal.copied": "アドレスをコピーしました", "cal.ended": "アドレスを無効にしました。カレンダーは更新されなくなります。",
  "cal.askagain": "新しいアドレスを作りますか？今のアドレスは使えなくなります。",
  "cal.why": "アドレスを知っている人は、タイトル、投稿先、日時だけを見られます。このプロジェクト専用のアドレスで、このプロジェクトを開いている間だけ更新されます。\n\nこのパソコンでは、AppleカレンダーやThunderbirdで使えます。スマホでは、スマホでスタジオを開き（設定 › どこでも）、そこでアドレスを作ってください。\n\nGoogleカレンダーとWeb版のOutlookは、外のサーバーから読みに来るため、このパソコンには届きません。ファイルに保存して読み込んでください。その場合は自動で更新されません。" });
function calBoxHtml() {
  const C = CAL, wait = C.busy || !C.v && !C.error ? "disabled" : "";
  return `<div class="lightbox" data-calclose="1"><div class="lb-card planner" role="dialog" aria-modal="true" aria-label="${esc(tr("cal.open"))}">
    <div class="pk-head"><h3>${ico("cal")} ${esc(tr("cal.open"))}${why("cal.why")}</h3><span class="grow"></span><button data-calclose="1" data-kind="quiet">${ico("x", "sm")}${esc(tr("src.close"))}</button></div>
    ${C.url ? `<div class="row"><input id="calUrl" class="grow" readonly lang="en" value="${esc(C.url)}" aria-label="${esc(tr("cal.open"))}"><button class="primary" data-cal="copy" data-kind="do">${ico("copy", "sm")}${esc(tr("cal.copy"))}</button></div><p>${esc(tr("cal.put"))}</p>`
      : `<p class="note">${esc(C.v?.on ? tr("cal.made", { t: whenText(C.v.made) }) : tr("cal.what"))}</p>`}
    ${C.error ? `<p class="bad" role="alert">${ico("alert", "sm")} ${esc(C.error)}</p>` : ""}
    <div class="row wrap">${C.url ? "" : `<button class="${C.v?.on ? "" : "primary"}" data-cal="make" ${wait} data-kind="do">${ico("link", "sm")}${esc(tr(C.v?.on ? "cal.again" : "cal.make"))}</button>`}
      ${C.v?.on ? `<button data-cal="end" ${wait} data-kind="drop">${ico("x", "sm")}${esc(tr("cal.end"))}</button>` : ""}<span class="grow"></span>
      <a class="btn" href="/api/posts/ics?all=1&lang=${lang}" download data-kind="open">${ico("download", "sm")}${esc(tr("cal.file"))}</a></div>
  </div></div>`;
}
async function calDo(what) {
  const mine = CAL;
  if (what === "copy") {
    try { await navigator.clipboard.writeText(mine.url); toast(`${ico("copy", "sm")} ${esc(tr("cal.copied"))}`, 3000); } catch { $("#calUrl")?.select(); }
    return;
  }
  if (what === "make" && mine.v?.on && !(await askYes(tr("cal.askagain")))) return;
  mine.busy = true; mine.error = ""; renderHome(true);
  try {
    const { url = "", ...v } = what === "look" ? await api("/api/posts/calendar") : await post("/api/posts/calendar", { on: what === "make", lang });
    Object.assign(mine, { v, url });
    if (what === "end") toast(`${ico("check", "sm")} ${esc(tr("cal.ended"))}`, 5000);
  } catch (err) { mine.error = err.message; }
  mine.busy = false;
  if (CAL === mine) renderHome(true);
}
document.addEventListener("click", (e) => {
  if (e.target.closest("#calOpen")) { CAL = { v: null, url: "", error: "", busy: false }; return calDo("look"); }
  if (!CAL) return;
  if (e.target.matches("[data-calclose]") || e.target.closest("button[data-calclose]")) { CAL = null; return renderHome(true); }
  const b = e.target.closest("[data-cal]");
  if (b && !CAL.busy) calDo(b.dataset.cal);
}, true);
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && CAL && page === "posting") { CAL = null; renderHome(true); } });

/* YouTube: the channel at a glance, playlists, every video with its state. */
let ytLists = null;
function loadYtLists() {
  if (!yt.connected) return;
  api("/api/youtube/playlists").then((p) => { ytLists = p.playlists; if (atHome() && page === "youtube") renderHome(true); })
    .catch((err) => { ytLists = []; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 6000); });
}
