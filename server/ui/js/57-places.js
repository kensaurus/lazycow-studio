/* ---------- Where things are (docs/room.md, "Where things are") ----------
   The owner, 26 Dec 2026: "wouldn't it be good to show the number of videos on the tab, because i know where has data?
   users are hunting for information", and, of Words with nothing in it: "empty pages are hardly helpful".
   So: (1) every tab that holds something says how much; (2) pointing at a step of the menu shows what is in each of its
   pages; (3) a page with nothing in it shows what it is for, drawn, with the one thing to do next, and Words can be used
   right there.
   The numbers are GET /api/contents (server/contents.mjs); a list this page already has is counted here, by the same rules.
   The looks are css/27-places.css. */
const CT = { v: null, asking: false, stale: true };
async function ctLoad() {
  if (CT.asking || !CT.stale || document.hidden) return;
  CT.asking = true; CT.stale = false;
  try { CT.v = await api("/api/contents"); ctPaint(); gdLoad(); gmLoad(); } catch { /* the tabs stay without numbers */ }
  CT.asking = false;
}
let ctT = 0;
/** Something was saved or finished: the numbers are read again once it is quiet. */
function ctStale() { CT.stale = true; clearTimeout(ctT); ctT = setTimeout(ctLoad, 1500); }
document.addEventListener("visibilitychange", () => { if (!document.hidden && CT.stale) ctLoad(); });

/** What a place holds: {n, newest?, …}; n is null while it is not known (never 0). Lists the page has are counted as they are now. */
function ctPlace(id) {
  const p = CT.v?.places?.[id] || { n: null }, own = () => overview.reels.filter((r) => !r.house);
  if (id === "footage") return CT.v?.places?.["footage/library"] || p;
  if (id === "results") return CT.v?.places?.["posting/sent"] || p;
  if (id === "photos" && phView?.sets) return { ...p, n: phView.sets.length };
  if (id === "comments" && cmView?.counts) return { ...p, open: cmView.counts.open || 0 };
  if (id === "versions" && verView?.ready) return { ...p, n: verView.ready.length };
  // The list is the newest 15 uploads, and empty when YouTube could not be read: neither is how many the channel has.
  if (id === "youtube") return { n: yt.connected && ytVideos?.length && ytVideos.length < 15 ? ytVideos.length : null };
  if (id === "product" && PV.view?.kits) return { ...p, n: PV.view.kits.reduce((a, k) => a + ctFilms(k), 0), apps: PV.view.kits.length };
  if (!overviewLoaded) return p;
  if (id === "reels") return { ...p, n: own().length };
  if (id === "explainer") return { ...p, n: own().filter((r) => vxType(r) === "explainer").length };
  if (id === "review") return postsLogIn ? { n: needsReview().length } : p;
  if (id === "posting") return postsLoaded ? { ...p, n: jnCount("post") } : p;
  return p;
}
/** How many different videos an app has: one story in four shapes is one video (py/studio/contents.py films_of). */
const ctFilms = (k) => new Set((k.rendered || []).map((id) => id.split("--")[1] || "")).size;
const CT_WAITS = { review: (p) => p.n, versions: (p) => p.n, comments: (p) => p.open };  // these wait for you: yellow
const ctNum = (n) => Number(n).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
const ctOne = (key, n) => tr(n === 1 ? `${key}1` : key, { n: ctNum(n) });
/** The place in words: "36 app videos, 11 apps, newest 22 Dec". */
function ctSay(id) {
  const p = ctPlace(id); if (p.n == null) return "";
  if (!p.n && !p.open) return tr("ct.nothing");
  const L = [ctOne(`ct.n.${I18N.en[`ct.n.${id}`] ? id : "thing"}`, p.n)];
  if (id === "product" && p.apps) L.push(ctOne("ct.n.apps", p.apps));
  if (id === "words" && p.waiting) L.push(ctOne("ct.n.ideas", p.waiting));
  if (id === "comments" && p.open) L.push(tr("ct.open", { n: ctNum(p.open) }));
  if (id === "posting" && p.next) L.push(tr("ct.next", { d: postDayLabel(dayOf(p.next)) }));
  else if (p.newest) L.push(tr("ct.newest", { d: postDayLabel(dayOf(p.newest)) }));
  return L.join(", ");
}
/** The number on a tab. A place that holds nothing shows a bare 0, so the ones that hold something stand out. */
function ctPill(id) {
  const p = ctPlace(id), wait = CT_WAITS[id]?.(p) || 0, n = id === "comments" && p.open === 0 ? 0 : wait || p.n;  // a tab's number asks for you: ten answered comments do not
  return `<b class="ctn${wait ? " wait" : n ? "" : " none"}" data-ct="${id}" title="${esc(ctSay(id))}" ${n == null ? "hidden" : ""}>${n == null ? "" : ctNum(n)}</b>`;
}
function ctPaint() {
  let wider = false;  // a count that was not there before
  for (const el of document.querySelectorAll(":is(#home, #guide) [data-ct]")) { const t = ctPill(el.dataset.ct), was = el.hidden; if (el.outerHTML !== t) { el.outerHTML = t; wider ||= was; } }
  if (wider) { tabsInView(); navFades(); }
}

/* ---------- The one thing to do next ---------- */
/** Where videos come in. A studio with nothing in it has one start page, Today; three pages had a box of their own. */
const ctAdd = () => (overviewLoaded && footNone() && !suMade() ? "#/home" : "#/footage/sources");
function ctNext() {
  const n = (id) => ctPlace(id).n || 0, ready = overview.reels.filter(readyToPost).length;
  const what = nextUp({ clips: overview.library?.ranch || overview.library?.total || 0, made: n("reels") + n("videos") + n("product") + n("photos"), review: n("review"), ready, booked: n("posting"), sent: n("posting/sent") });
  // Only these two say a number, so only they have words for one ("ct.go.wait1" stood on the key, 30 Dec 2026).
  const c = { review: n("review"), book: ready }[what] ?? null;
  return { what, n: c, ...{ review: { href: "#/review", icon: "eye", kind: "open" }, book: { href: "#/posting", icon: "cal", kind: "open" }, add: { href: ctAdd(), icon: "plus", kind: "bring" },
    make: { href: "#/reels", icon: "clapper", kind: "make" }, wait: { href: "#/posting", icon: "cal", kind: "open" }, learn: { href: "#/results", icon: "wave", kind: "open" } }[what] };
}
const ctKey = (href, icon, words, kind = "open", attrs = "") => `<a class="btn rp-key" href="${href}" data-kind="${kind}" ${attrs}>${ico(icon)}${esc(words)}</a>`;
/** Its big key. `not`: what this page is itself about, so it never sends you where you are. */
function ctNextKey(...not) {
  const x = ctNext(); if (not.includes(x.what)) return ctKey("#/reels", "clapper", tr("ct.go.make"), "make", 'data-openmaker="1"');
  return ctKey(x.href, x.icon, tr(`ct.go.${x.what}${x.n === 1 ? "1" : ""}`, { n: x.n }), x.kind, `data-ctnext="1"${x.what === "make" ? ' data-openmaker="1"' : ""}`);
}

const ctHref = (id) => (id === "footage" ? "#/footage/health" : FEATURES[id] ? ftHref(id) : `#/${id}`);
const ctName = (id) => tr({ "posting/sent": "ct.sent", "footage/library": "ly_f.lib", "footage/sources": "ly_f.src", "footage/days": "hp_v.tab", "footage/health": "fs.health", "results/next": "rs.t.learn", "results/posts": "rs.t.posts", "comments/find": "bsr.tab", "comments/mentions": "ws_x.mn.tab", footage: "fs.health", posting: "nav.posting" }[id] || SUBTAB[id] || `nav.${id}`);
const ctSec = (id) => FEATURES[id.split("/")[0]]?.sec || "today";
/** Up to three small pictures of what is there. */
function ctPics(id) {
  const own = overview.reels.filter((r) => !r.house && r.hook).sort((a, b) => (b.updated || 0) - (a.updated || 0)), P = CT.v?.places || {};
  const of = (xs) => xs.slice(0, 3).map((r) => `${thumb(r.hook, 160)}&v=${r.updated || 0}`);
  if (id === "review") return of(needsReview());
  if (id === "reels") return of(own);
  if (id === "explainer") return of(own.filter((r) => vxType(r) === "explainer"));
  if (id === "posting") return of([...new Set(upcomingPosts(12).map((p) => overview.reels.find((r) => r.slug === p.slug)).filter((r) => r?.hook))]);
  if (id === "posting/sent" || id === "results") return of([...new Set(recentPosts(12).map((p) => overview.reels.find((r) => r.slug === p.slug)).filter((r) => r?.hook))]);
  if (id === "product") return (CT.v?.apps || []).filter((k) => k.pic).slice(0, 3).map((k) => pvFile(k.name, k.pic));
  if (id === "photos") return (P.photos?.pics || []).map((s) => phFile(s, s.f));
  if (id === "videos") return (vlogView?.parts || []).filter((p) => p.built).slice(0, 3).map((p) => `/api/vlogs/file?n=${p.n}&kind=thumb&v=${encodeURIComponent(p.built.made || "")}`);
  return [];
}
const ctImgs = (id) => ctPics(id).map((p) => `<img src="${esc(p)}" alt="" loading="lazy">`).join("");
function ctTile(id, here = false) {
  const p = ctPlace(id), n = CT_WAITS[id]?.(p) || p.n, pics = n ? ctImgs(id) : "", say = ctSay(id);
  return `<a class="ct-tile s-${ctSec(id)}${n ? "" : " none"}${here ? " on" : ""}" href="${ctHref(id)}" data-cttile="${id}" ${here ? 'aria-current="page"' : ""} title="${esc(say)}">
    <b>${n == null ? ico(PAGES[id]?.[0] || FEATURES[id]?.icon || "list") : ctNum(n)}</b><span>${esc(ctName(id))}</span>${pics ? `<i class="ct-pics ${id === "product" ? "sq" : id === "videos" ? "wide" : ""}" aria-hidden="true">${pics}</i>` : ""}</a>`;
}
/* ---------- The menu shows what is behind it: point at a step (or press the down arrow on it) ---------- */
const PEEK = { el: null, btn: null, t: 0 };
const peekIds = (sec) => (SECTIONS.find(([s]) => s === sec)?.[1] || []).filter((id) => !REEL_STAGES.includes(id) && !FEATURES[id].href && ftShown(id));
function peekHtml(sec) {
  const ids = [...peekIds(sec), ...(sec === "post" ? ["posting/sent"] : [])], here = tabNow();
  const next = sec === "today" ? ctNext() : null;
  return `<div class="ct-peek" id="ctPeek" data-sec="${sec}" role="group" aria-label="${esc(tr(`nav.${sec}`))}"><div>${ids.map((id) => ctTile(id, id === here && atHome())).join("")}</div>${next ? `<p>${ctNextKey()}</p>` : ""}</div>`;
}
function peekOpen(btn, focus = false) {
  const sec = btn.dataset.sec; clearTimeout(PEEK.t);
  if (PEEK.btn === btn) { if (focus) PEEK.el.querySelector("a")?.focus(); return; }
  peekShut(); tipEl.hidden = true;
  const n = peekIds(sec).length + (sec === "post" ? 1 : 0); if (n < 2 || !overviewLoaded || sec === "settings") return;
  document.body.insertAdjacentHTML("beforeend", peekHtml(sec));
  const el = PEEK.el = document.getElementById("ctPeek"), r = btn.getBoundingClientRect(); PEEK.btn = btn;
  el.style.setProperty("--n", Math.min(n, n > 4 ? 4 : n)); btn.setAttribute("aria-expanded", "true");
  el.style.left = `${Math.max(8, Math.min(r.left, innerWidth - el.offsetWidth - 8))}px`; el.style.top = `${document.querySelector("header").getBoundingClientRect().bottom}px`;
  el.style.setProperty("--from", `${Math.round(r.left + r.width / 2 - el.getBoundingClientRect().left)}px`);
  if (focus) el.querySelector("a")?.focus();
}
function peekShut(back = false) {
  clearTimeout(PEEK.t); if (!PEEK.el) return;
  PEEK.el.remove(); PEEK.btn.removeAttribute("aria-expanded"); if (back) PEEK.btn.focus(); PEEK.el = PEEK.btn = null;
}
if (matchMedia("(hover: hover) and (min-width: 761px)").matches) {
  document.addEventListener("pointerover", (e) => {
    const btn = e.target.closest?.(".topnav button[data-sec]");
    const was = PEEK.gone && document.querySelector(`.topnav button[data-sec="${PEEK.gone}"]`)?.getBoundingClientRect();
    if (was && e.clientX >= was.left && e.clientX <= was.right && e.clientY >= was.top && e.clientY <= was.bottom) return;  // whatever the redraw put under it
    if (PEEK.gone && btn?.dataset.sec === PEEK.gone) return;  // just pressed: the page it opened is there, the pointer only rests
    PEEK.gone = "";
    if (btn && btn !== PEEK.btn) { clearTimeout(PEEK.t); PEEK.t = setTimeout(() => peekOpen(btn), PEEK.el ? 90 : 260); }
    else if (btn || e.target.closest?.("#ctPeek")) clearTimeout(PEEK.t);
    else if (PEEK.el || PEEK.t) { clearTimeout(PEEK.t); PEEK.t = setTimeout(peekShut, 260); }
  });
}
document.addEventListener("keydown", (e) => {
  const btn = e.target.closest?.(".topnav button[data-sec]");
  if (btn && e.key === "ArrowDown") { e.preventDefault(); peekOpen(btn, true); return; }
  if (!PEEK.el) return;
  if (e.key === "Escape") {  // opened by the mouse while the person types elsewhere: it shuts and leaves them there
    if (!btn && !e.target.closest?.("#ctPeek")) { peekShut(); return; }
    e.preventDefault(); e.stopPropagation(); peekShut(true);
  }
  const at = e.target.closest?.("#ctPeek a"); if (!at || !/^Arrow/.test(e.key)) return;
  const all = [...PEEK.el.querySelectorAll("a")], to = all.indexOf(at) + (/Right|Down/.test(e.key) ? 1 : -1);
  e.preventDefault(); if (to < 0) peekShut(true); else all[Math.min(to, all.length - 1)].focus();
}, true);
document.addEventListener("click", (e) => { PEEK.gone = e.target.closest?.(".topnav button[data-sec]")?.dataset.sec || ""; if (PEEK.el || PEEK.t) { clearTimeout(PEEK.t); if (!e.target.closest?.("#ctPeek") || e.target.closest("a")) peekShut(); } }, true);
document.addEventListener("focusin", (e) => { if (PEEK.el && !e.target.closest?.("#ctPeek, .topnav")) peekShut(); });

/* ---------- Pages with nothing in them: what the page is for, drawn, and usable ----------
   A drawing is made of the project's own covers where it has them, else of the studio's flat scenes. */
function artPic(i) {
  const own = overview.reels.filter((r) => !r.house && r.hook), r = own.length > 5 ? own[(i * 7) % own.length] : null;
  return r ? `<img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy">`
    : pxScene(i);
}
/* Six small scenes in the guide's pixels, for a project that has no pictures of its own yet. */
const SCENES = [
  ["sun", "grass", ["...s...s....", "....s...s...", "...s...s....", "............", "kkkkkkkkkk..", "kwwwwwwwwkkk", "kwrrwwwwwk.k", "kwrrwwwwwk.k", "kwwwwwwwwkkk", "kwwwwwwwwk..", ".kkkkkkkk..."]],
  ["sky2", "grass", [".....kk.....", "....krrk....", "...krrrrk...", "..krrrrrrk..", ".krrrrrrrrk.", "kkkkkkkkkkkk", ".kwwwwwwwwk.", ".kwbbwwyywk.", ".kwbbwwyywk.", ".kwwwwwyywk.", ".kkkkkkkkkk."]],
  ["nose", "iris", ["...kkkk...", "..kyyyyk..", ".kyyooyyk.", ".kyooooyk.", ".kyyooyyk.", "..kyyyyk..", "...kkkk...", "....gg....", ".gg.gg....", "..gggg.gg.", "....ggg...", "....gg...."]],
  ["grass", "sun", ["k........k", "kk......kk", "kokkkkkkok", "kooooooook", "kowkoowkok", "kokkookkok", "koooppoook", "kowwkkwwok", "kooooooook", ".kkkkkkkk."]],
  ["iris", "sky2", ["....yyyyyy....", "..yyyyyyyyyy..", ".yyyyyyyyyyyy.", "yyyyyyyyyyyyyy", "yyyyyyyyyyyyyy", "yyyyyyyyyyyyyy", "kkkkkkkkkkkkkk", "..wwww........", "........wwww..", "...wwwww......"]],
  ["oat", "nose", [".hh......hh.", ".hkkkkkkkkh.", "kkwwwkkkkwkk", "kpkwwwkkwkpk", ".kkwkwwkwkk.", "..kwkwwkwk..", "..kwwwwwwk..", ".kppppppppk.", ".kpkppppkpk.", ".kppppppppk.", "..kkkkkkkk.."]],
];
function pxScene(i) {
  const [sky, ground, rows] = SCENES[i % SCENES.length], w = rows[0].length;
  return `<svg viewBox="0 0 18 32" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true"><rect width="18" height="32" fill="var(--${sky})"/><rect x="2" y="5" width="6" height="2" fill="#fff"/><rect x="4" y="4" width="3" height="1" fill="#fff"/><rect y="20" width="18" height="12" fill="var(--${ground})"/><path d="M0 20h3v-1h4v1h5v-1h3v1h3" stroke="none" fill="var(--${ground})"/><g transform="translate(${(18 - w) / 2} ${22 - rows.length})">${pxRows(rows)}</g></svg>`;
}
const art = (cls, inner) => `<div class="st-art a-${cls}" aria-hidden="true">${inner}</div>`;
const artTiles = (n, f = () => "") => Array.from({ length: n }, (_, i) => `<i style="--i:${i}">${artPic(i)}${f(i)}</i>`).join("");
/** The six ways to look at footage, each as its own picture. */
function artFootage(tab) {
  if (tab === "days") return art("days", [2, 1, 3, 1, 4].map((n, d) => `<div style="--d:${d}"><b>${12 + d}</b>${Array.from({ length: n }, (_, i) => `<i style="--i:${i}">${artPic(d * 3 + i)}</i>`).join("")}</div>`).join(""));
  if (tab === "map") return art("map", [[34, 8, 46], [26, 52, 10], [22, 42, 62], [17, 78, 50], [14, 14, 12], [12, 80, 10]].map(([w, x, y], i) => `<i style="--s:${w};--x:${x};--y:${y};--i:${i}">${artPic(i)}</i>`).join(""));
  if (tab === "seen") return art("seen", artTiles(6, (i) => (i % 3 ? "" : `<em>${ico("eye")}</em>`)));
  if (tab === "health") return art("run", `<b>30</b><p>${Array.from({ length: 30 }, (_, i) => `<i style="--i:${i}"></i>`).join("")}</p><div>${artTiles(5)}</div>`);
  return art("sheet", artTiles(12));  // no lengths on drawings: with "0:11" on them they passed for somebody else's clips (2 Jan 2027)
}
/** Footage with none in it. App videos and explainers are made without any, and that is said. */
function footEmptyHtml(tab) {
  const made = !overview.reels.some((r) => !r.house && vxType(r) !== "explainer") && (ctPlace("product").n || 0) + (ctPlace("explainer").n || 0) > 0;
  return stageHtml({ say: tr(`ct.f.${tab}`), sub: tr(made ? "ct.f.made" : `ct.f.${tab}.s`), cls: "drawn t3", act: ctKey(ctAdd(), "plus", tr("ct.go.add"), "bring") + (made && ctPlace("product").n ? `<a class="btn" href="#/product" data-kind="open">${esc(ctName("product"))} ${ctPill("product")}</a>` : ""), art: artFootage(tab) });
}
/** Words with no line in it yet: type one and see it on a video at once, or keep one your videos already say. */
const WC = { tab: "", kind: "hook", ja: "", en: "" };
function wordsEmptyHtml(tab) {
  if (tab !== WC.tab) { WC.tab = tab; WC.kind = tab === "lines" ? "line" : "hook"; }  // the tab chooses once, then the person
  const said = [...new Map(overview.reels.filter((r) => !r.house && r.hookText).map((r) => [r.hookText.replace(/\s+/g, " ").trim(), r])).entries()].slice(0, 4), hook = WC.kind === "hook";
  return stageHtml({ say: tr(hook ? "ct.w.say" : "ct.w.sayline"), cls: "drawn t2", art: art("say", `<div class="ap ap-${WC.kind}">${pxScene(2)}<p class="ap-t">${esc(WC.ja || tr(hook ? "ct.w.ex" : "ct.w.exline"))}</p></div>`),
    more: `<form class="wc" data-waddform="1"><div class="seg" role="radiogroup" aria-label="${esc(tr("w.kind"))}">${["hook", "line"].map((k) => `<button type="button" role="radio" aria-checked="${WC.kind === k}" class="${WC.kind === k ? "on" : ""}" data-wckind="${k}">${esc(tr(k === "hook" ? "w.hook" : "w.line"))}</button>`).join("")}</div>
      <input type="hidden" name="kind" value="${WC.kind}"><textarea name="ja" rows="2" maxlength="80" required data-lyfocus="wc" data-wc="ja" aria-label="${esc(tr("ct.w.type"))}" placeholder="${esc(tr("ct.w.type"))}">${esc(WC.ja)}</textarea>
      <input name="en" maxlength="200" data-wc="en" value="${esc(WC.en)}" aria-label="${esc(tr("w.en"))}" placeholder="${esc(tr("ct.w.en"))}" ${/[^\x00-\u024f\u2000-\u206f]/.test(WC.ja) ? "" : "hidden"}>
      <button type="submit" class="rp-key" data-kind="do">${ico("check")}${esc(tr("ct.w.keep"))}</button></form>
      ${said.length ? `<div class="wc-said"><h3>${esc(tr("ct.w.said"))}</h3>${said.map(([t]) => `<button type="button" data-wcsaid="${esc(t)}" data-kind="do">${ico("plus", "sm")}<span>${esc(t)}</span></button>`).join("")}</div>` : ""}` });
}
document.addEventListener("input", (e) => {
  const f = e.target.closest?.("[data-wc]"); if (!f) return;
  WC[f.dataset.wc] = f.value; if (f.dataset.wc !== "ja") return;
  const t = $("#home .ap-t"), en = $("#home .wc [name=en]"); if (en) en.hidden = !/[^\x00-\u024f\u2000-\u206f]/.test(f.value);
  if (t) { t.textContent = f.value.trim() || tr(WC.kind === "hook" ? "ct.w.ex" : "ct.w.exline"); t.classList.remove("hit"); void t.offsetWidth; t.classList.add("hit"); }
});
document.addEventListener("submit", (e) => { if (e.target.closest?.(".wc")) setTimeout(() => { WC.ja = WC.en = ""; }, 0); });
document.addEventListener("click", async (e) => {
  const k = e.target.closest?.("[data-wckind]"), s = e.target.closest?.("[data-wcsaid]");
  if (k) { WC.kind = k.dataset.wckind; renderHome(true); $("#home .wc textarea")?.focus(); return; }
  if (!s) return;
  s.disabled = true;
  try { await post("/api/words", { action: "add", kind: "hook", ja: s.dataset.wcsaid, en: "" }); toast(`${ico("check", "sm")} ${tr("w.added")}`); loadWords(true); ctStale(); }
  catch (err) { s.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
});
/** Every video says something else: the check that found nothing, shown on the lines it read. */
function wordsSameEmpty() {
  return stageHtml({ say: tr("ct.w.same"), sub: tr("ct.w.sames"), cls: "drawn t2", act: ctNextKey(), art: mkDiffer() });
}
const versionsEmptyHtml = () => stageHtml({ say: tr("ct.v.say"), sub: tr("ct.v.sub"), cls: "drawn", act: ctNextKey(), art: art("cut", `<div>${artPic(1)}<b>${esc(tr("ver.live"))}</b></div><div>${artPic(4)}<b>${esc(tr("ver.new"))}</b></div>`) });
const photosEmptyHtml = (bar) => stageHtml({ say: tr("ct.p.say"), cls: "drawn form2", more: bar, art: art("fan", PH_STYLES.slice(0, 5).map(([id, en, ja], i) => `<i class="f-${id}" style="--i:${i}">${artPic(i)}<b>${esc(lang === "ja" ? ja : en)}</b></i>`).join("")) });
const channelEmptyHtml = () => stageHtml({ say: tr("ct.y.say"), sub: tr("ct.y.sub"), cls: "drawn", more: `<div class="st-act">${ytConnectHtml()}</div>`, art: art("chan", `<p><i></i><b></b><em></em></p>${artTiles(6, () => ico("play"))}`) });
const resultsEmptyHtml = () => stageHtml({ say: tr("ct.r.say"), sub: woPosted() && woByHand() ? tr("wo.res", { n: woPosted() }) : tr("re.hint"), cls: "drawn", act: woPosted() && woByHand() ? `<a class="btn rp-key" href="#/accounts" data-kind="bring">${ico("link")}${esc(tr("wo.hand.connect"))}</a>` : ctNextKey("learn"), art: art("line", `<svg viewBox="0 0 600 360" preserveAspectRatio="none"><path d="M48 317C120 300 150 270 210 252S330 214 384 169 480 120 540 79" pathLength="1"/></svg>${[[8, 88], [35, 70], [64, 47], [90, 22]].map(([x, y], i) => `<i style="--i:${i};--x:${x}%;--y:${y}%">${artPic(i)}</i>`).join("")}`) });
/** People: nobody has written yet, or Bluesky is not connected, so nobody can be found. */
function peopleEmptyHtml(kind, connect, again = "") {
  if (connect === "name") return stageHtml({ say: tr("ct.c.name"), sub: tr("ct.c.mentions.why"), cls: "drawn t2", act: ctKey("#/keys/general", "type", tr("ct.c.name.go")), art: art("talk", ["q1", "q2", "q3"].map((q, i) => `<p style="--i:${i}">${esc(tr(`ct.c.${q}`))}</p>`).join("") + `<span>${roomCowHtml([])}</span>`) });
  return stageHtml({ say: tr(connect ? "ct.c.join" : `ct.c.${kind}`), sub: tr(connect ? `ct.c.${kind}.why` : `ct.c.${kind}.s`), cls: "drawn t2", act: (connect ? ctKey("#/accounts", "link", tr("ct.c.go")) : "") + again,
    art: art("talk", ["q1", "q2", "q3"].map((q, i) => `<p style="--i:${i}">${esc(tr(`ct.c.${q}`))}</p>`).join("") + `<span>${roomCowHtml([])}</span>`) });
}

Object.assign(I18N.en, {
  "ct.nothing": "Nothing here yet", "ct.sent": "Sent", "ct.newest": "newest {d}", "ct.next": "next {d}", "ct.open": "{n} to answer",
  "ct.n.thing": "{n} here", "ct.n.thing1": "1 here", "ct.n.apps": "{n} apps", "ct.n.apps1": "1 app", "ct.n.ideas": "{n} suggestions", "ct.n.ideas1": "1 suggestion",
  "ct.n.reels": "{n} videos", "ct.n.reels1": "1 video", "ct.n.explainer": "{n} explainers", "ct.n.explainer1": "1 explainer", "ct.n.videos": "{n} long videos", "ct.n.videos1": "1 long video", "ct.n.product": "{n} app videos", "ct.n.product1": "1 app video",
  "ct.n.versions": "{n} better versions", "ct.n.versions1": "1 better version", "ct.n.photos": "{n} photo posts", "ct.n.photos1": "1 photo post", "ct.n.words": "{n} lines", "ct.n.words1": "1 line", "ct.n.footage": "{n} clips", "ct.n.footage1": "1 clip", "ct.n.review": "{n} videos to watch", "ct.n.review1": "1 video to watch",
  "ct.n.posting": "{n} posts coming up", "ct.n.posting1": "1 post coming up", "ct.n.posting/sent": "{n} posts sent", "ct.n.posting/sent1": "1 post sent", "ct.n.results": "{n} posts sent", "ct.n.results1": "1 post sent", "ct.n.comments": "{n} comments", "ct.n.comments1": "1 comment", "ct.n.youtube": "{n} uploads", "ct.n.youtube1": "1 upload",
  "ct.n.app": "{n} videos", "ct.n.app1": "1 video",
  "ct.h.say": "Let's make your first video.", "ct.m.say": "Your clips go in. A video comes out.", "ct.f.add": "Bring in your videos.",
  "ct.go.add": "Add your videos", "ct.go.make": "Make a video", "ct.go.review": "Watch {n} videos", "ct.go.review1": "Watch the one that waits", "ct.go.book": "Post {n} videos", "ct.go.book1": "Post the one that is ready", "ct.go.wait": "See what goes out", "ct.go.learn": "See how they did",
  "ct.f.library": "Every clip, on one table.", "ct.f.library.s": "Search it in words: a bird, a red car, sunset.", "ct.f.days": "One day, one story.", "ct.f.days.s": "Your clips by the day they were filmed.", "ct.f.map": "See what you film most.", "ct.f.map.s": "Each subject as large as the footage you have of it.",
  "ct.f.seen": "No viewer sees a clip twice.", "ct.f.seen.s": "What went out, and what nobody has seen yet.", "ct.f.health": "Know what to film next.", "ct.f.health.s": "How many days your footage lasts, and what is missing.", "ct.f.made": "App videos and explainers need no footage. Add some for reels.",
  "ct.w.say": "It all hangs on the first line.", "ct.w.sayline": "Say one thing at a time.", "ct.w.ex": "Nobody told us about the bread.", "ct.w.exline": "The oven goes on at four.", "ct.w.type": "Type a line and see it", "ct.w.en": "The same in English (optional)", "ct.w.keep": "Keep this line", "ct.w.said": "Your videos already say",
  "ct.w.same": "No two videos say the same.", "ct.w.sames": "Each headline is checked against all the others.",
  "ct.v.say": "Nothing to choose today.", "ct.v.sub": "When a booked video has a weak shot, a better cut waits here beside the old one.", "ct.p.say": "Your photos, ten ways.", "ct.y.say": "Your channel, from the inside.", "ct.y.sub": "Every upload with its views, playlists and dates.", "ct.r.say": "This is where it climbs.",
  "ct.c.name": "What should it look for?", "ct.c.name.go": "Give your name or website", "ct.c.join": "Bluesky first.", "ct.c.go": "Connect Bluesky", "ct.c.mentions": "Nobody named you lately.", "ct.c.mentions.s": "Posts that name you show here, questions first.", "ct.c.mentions.why": "Then the posts that name you show here, questions first.", "ct.c.find": "Nobody to answer today.", "ct.c.find.s": "Fresh posts worth a reply show here. Try again later today.", "ct.c.find.why": "Then fresh posts worth a reply show here.",
  "ct.c.q1": "Is it open on Sundays?", "ct.c.q2": "Best morning of the year.", "ct.c.q3": "Where is this?!",
});
Object.assign(I18N.ja, {
  "ct.nothing": "まだ何もありません", "ct.sent": "投稿済み", "ct.newest": "最新 {d}", "ct.next": "次は{d}", "ct.open": "返信待ち{n}件",
  "ct.n.thing": "{n}件", "ct.n.thing1": "1件", "ct.n.apps": "アプリ{n}個", "ct.n.apps1": "アプリ1個", "ct.n.ideas": "提案{n}件", "ct.n.ideas1": "提案1件",
  "ct.n.reels": "動画{n}本", "ct.n.reels1": "動画1本", "ct.n.explainer": "解説動画{n}本", "ct.n.explainer1": "解説動画1本", "ct.n.videos": "長い動画{n}本", "ct.n.videos1": "長い動画1本", "ct.n.product": "アプリ動画{n}本", "ct.n.product1": "アプリ動画1本",
  "ct.n.versions": "より良い版{n}本", "ct.n.versions1": "より良い版1本", "ct.n.photos": "写真投稿{n}件", "ct.n.photos1": "写真投稿1件", "ct.n.words": "文{n}件", "ct.n.words1": "文1件", "ct.n.footage": "クリップ{n}本", "ct.n.footage1": "クリップ1本", "ct.n.review": "確認待ちの動画{n}本", "ct.n.review1": "確認待ちの動画1本",
  "ct.n.posting": "これから出る投稿{n}件", "ct.n.posting1": "これから出る投稿1件", "ct.n.posting/sent": "投稿済み{n}件", "ct.n.posting/sent1": "投稿済み1件", "ct.n.results": "投稿済み{n}件", "ct.n.results1": "投稿済み1件", "ct.n.comments": "コメント{n}件", "ct.n.comments1": "コメント1件", "ct.n.youtube": "動画{n}本", "ct.n.youtube1": "動画1本",
  "ct.n.app": "動画{n}本", "ct.n.app1": "動画1本",
  "ct.h.say": "はじめての動画を、作ろう。", "ct.m.say": "素材を入れると、動画になる。", "ct.f.add": "動画を持ってこよう。",
  "ct.go.add": "動画を追加", "ct.go.make": "動画を作る", "ct.go.review": "{n}本を確認する", "ct.go.review1": "待っている1本を見る", "ct.go.book": "{n}本を投稿する", "ct.go.book1": "できた1本を投稿する", "ct.go.wait": "これから出る投稿を見る", "ct.go.learn": "結果を見る",
  "ct.f.library": "すべての素材を、ひと目で。", "ct.f.library.s": "「鳥」「赤い車」「夕焼け」のように言葉で探せます。", "ct.f.days": "一日に、ひとつの物語。", "ct.f.days.s": "撮った日ごとに素材を並べます。", "ct.f.map": "何をよく撮っているか。", "ct.f.map.s": "素材が多い題材ほど、大きく見えます。",
  "ct.f.seen": "同じ映像を二度見せない。", "ct.f.seen.s": "もう出した映像と、まだ誰も見ていない映像。", "ct.f.health": "次に撮るものがわかる。", "ct.f.health.s": "素材があと何日もつか、何が足りないか。", "ct.f.made": "アプリ動画と解説動画に素材は要りません。リールを作るときに追加してください。",
  "ct.w.say": "最初の一行で決まる。", "ct.w.sayline": "一度に言うのは、ひとつだけ。", "ct.w.ex": "パンのことは、誰も教えてくれなかった。", "ct.w.exline": "オーブンは朝4時に火が入る。", "ct.w.type": "一行書くと、すぐ見えます", "ct.w.en": "英語でも（任意）", "ct.w.keep": "この文を使う", "ct.w.said": "動画ですでに使っている文",
  "ct.w.same": "同じことを言う動画はありません。", "ct.w.sames": "見出しは、ほかのすべての見出しと比べています。",
  "ct.v.say": "今日は選ぶものがありません。", "ct.v.sub": "予約済みの動画に弱い場面があると、作り直した版が元の版と並んでここに届きます。", "ct.p.say": "写真を、十通りに。", "ct.y.say": "チャンネルを、内側から。", "ct.y.sub": "投稿した動画の再生数、再生リスト、公開日。", "ct.r.say": "伸びていく様子がここに。",
  "ct.c.name": "何という名前で探しますか？", "ct.c.name.go": "名前かサイトを入れる", "ct.c.join": "まずBlueskyをつなぐ。", "ct.c.go": "Blueskyをつなぐ", "ct.c.mentions": "最近の言及はありません。", "ct.c.mentions.s": "あなたの名前が出た投稿が、質問から順に並びます。", "ct.c.mentions.why": "あなたの名前が出た投稿が、質問から順にここに並びます。", "ct.c.find": "今日は返信する投稿がありません。", "ct.c.find.s": "返信する価値のある新しい投稿がここに出ます。あとでもう一度どうぞ。", "ct.c.find.why": "返信する価値のある新しい投稿がここに出ます。",
  "ct.c.q1": "日曜日も開いていますか？", "ct.c.q2": "今年いちばんの朝でした。", "ct.c.q3": "これ、どこですか？！",
});
/** After every drawing: numbers that may be old are asked for again. */
function ctAfter() { if (CT.stale && overviewLoaded) ctLoad(); }
