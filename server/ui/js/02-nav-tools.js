/* ---------- pages: Reels, Posting, YouTube, Footage ---------- */
let page = "reels";
const PAGES = { making: ["clapper", "nav.making"], reels: ["film", "nav.reels"], posting: ["send", "nav.posting"], youtube: ["play", "nav.youtube"], footage: ["layers", "nav.footage"], log: ["list", "nav.log"], accounts: ["user", "nav.accounts"],
  ideas: ["search", "nav.ideas"], results: ["wave", "nav.results"], keys: ["shield", "nav.keys"], words: ["type", "nav.words"], review: ["eye", "nav.review"], videos: ["play", "nav.videos"], photos: ["image", "nav.photos"],
  explainer: ["info", "nav.explainer"], versions: ["layers", "nav.versions"], projects: ["folder", "nav.projects"], comments: ["chat", "nav.comments"], workflow: ["flow", "d_nav.workflow"], product: ["phone", "nav.product"],
  assistant: ["robot", "nav.assistant"], setup: ["gear", "nav.setup"], guide: ["flow", "nav.guide"], pasture: ["sun", "nav.pasture"], home: ["home", "nav.home"], more: ["grid", "nav.more"] };
/* ---------- the studio's tools in one list (BL-114, BL-118, BL-120; owner, 24 Nov: "build Lazycow general and robust for
   a general audience; many of the UI/UX are really over-engineered for our usage") ----------
   FEATURES is the one registry: each tool's section, whether it shows in simple mode or only with "Show all tools",
   its help line on More tools and the actions whose use is counted. The top bar's sections, the tab rows, Ctrl K, the
   next-step links and More tools all read it, and server/review.mjs reads its ids between the two marks below to
   accept usage counts (one entry per line). A tool that is not a page of its own names its address (href), icon and
   label (name). Hidden tools still open by their address: nothing a link or bookmark points to ever breaks. */
/* FEATURES-BEGIN */
const FEATURES = {
  setup: { level: "simple", sec: "settings" },
  accounts: { level: "simple", sec: "settings" },
  workflow: { level: "full", sec: "settings", help: "ft.workflow" },
  keys: { level: "simple", sec: "settings" },
  connect: { level: "full", sec: "settings", help: "ft.connect", href: "#/keys/connect", icon: "chat", name: "ly_ks.t.connect", tab: true },
  home: { level: "simple", sec: "today" },
  guide: { level: "simple", sec: "today" },
  pasture: { level: "simple", sec: "today" },
  log: { level: "full", sec: "today", help: "ft.log" },
  footage: { level: "simple", sec: "footage" },
  reels: { level: "simple", sec: "make", acts: ["make"] },
  making: { level: "full", sec: "make", help: "ft.making" },
  explainer: { level: "simple", sec: "make", help: "ft.explainer" },
  videos: { level: "full", sec: "make", help: "ft.videos" },
  product: { level: "simple", sec: "make", help: "ft.product" },
  photos: { level: "full", sec: "make", help: "ft.photos" },
  words: { level: "full", sec: "make", help: "ft.words" },
  assistant: { level: "full", sec: "make", help: "ft.assistant", acts: ["start"] },
  review: { level: "simple", sec: "review", acts: ["approve"] },
  versions: { level: "full", sec: "review", help: "ft.versions" },
  posting: { level: "simple", sec: "post", acts: ["book"] },
  comments: { level: "full", sec: "post", help: "ft.comments" },
  mentions: { level: "full", sec: "post", help: "ft.mentions", href: "#/comments/mentions", icon: "users", name: "ws_x.mn.tab" },
  bluesky: { level: "full", sec: "post", help: "ft.bluesky", href: "#/comments/find", icon: "chat", name: "ft.bskyname" },
  youtube: { level: "full", sec: "post", help: "ft.youtube" },
  results: { level: "simple", sec: "learn" },
  resnext: { level: "full", sec: "learn", help: "ft.resnext", href: "#/results/next", icon: "flow", name: "rs.t.learn" },
  reswhere: { level: "full", sec: "learn", help: "ft.reswhere", href: "#/results/where", icon: "globe", name: "rb.t.where" },
  resposts: { level: "full", sec: "learn", help: "ft.resposts", href: "#/results/posts", icon: "list", name: "rs.t.posts" },
  resyt: { level: "full", sec: "learn", help: "ft.resyt", href: "#/results/youtube", icon: "play", name: "ft.resytname" },
  ideas: { level: "full", sec: "learn", help: "ft.ideas" },
  projects: { level: "simple", sec: "" },
  more: { level: "simple", sec: "more" },
};
/* FEATURES-END */
/* Simple (a new project's start: the few tools most people use) or full (everything). Saved per project on the server
   (GET/POST /api/ui); the last value seen is kept in the browser so the first paint does not flicker. */
let uiLevel = (() => { try { return localStorage.getItem("lc.ui.level") === "simple" ? "simple" : "full"; } catch { return "full"; } })(), uiUsage = {};
const ftShown = (id) => uiLevel === "full" || !FEATURES[id] || FEATURES[id].level !== "full";
const ftHref = (id) => FEATURES[id]?.href || "#/" + id;
const ftName = (id) => tr(FEATURES[id]?.name || PAGES[id]?.[1] || "nav." + id);
const ftIcon = (id) => FEATURES[id]?.icon || PAGES[id]?.[0] || "list";
/* BL-140 (first-run walk 26 Nov): simple mode's top bar keeps at most five controls: the setup chip (while setup is
   unfinished), Help, the bell, the language and one "More" menu holding the rest (search, refresh, colours, the system
   check, About and the switch to all tools). The version chip, Ctrl K search, refresh, colours, the system dot, the red
   problems button (its count rides on the bell; the strip under the bar lists them) and the status bar's key hints show
   in full mode only (CSS keys on <html data-ui>). Every keyboard shortcut keeps working in both. */
function uiChrome() {
  document.documentElement.dataset.ui = uiLevel;
  const b = document.getElementById("moreBtn"); if (!b) return;
  b.title = tr("rv.more.tip"); b.setAttribute("aria-label", tr("rv.more.tip"));
}
uiChrome();
let moreOpen = false;
function moreMenuPaint() {
  const m = document.getElementById("moreMenu"); if (!m) return;
  m.hidden = !moreOpen; document.getElementById("moreBtn")?.setAttribute("aria-expanded", String(moreOpen));
  if (!moreOpen) { m.innerHTML = ""; return; }
  // Outside the header (its overflow would clip it), under the button, its right edge on the button's.
  const r = document.getElementById("moreBtn")?.getBoundingClientRect();
  if (r) { m.style.top = `${Math.round(r.bottom + 6)}px`; m.style.right = `${Math.max(8, Math.round(innerWidth - r.right))}px`; }
  const dark = typeof themeDark === "function" && themeDark();
  const item = (k, icon, label, extra = "") => `<button type="button" class="hx-b" role="menuitem" data-moreact="${k}" data-kind="quiet"><i aria-hidden="true">${ico(icon)}</i><span>${esc(label)}</span>${extra}</button>`;
  m.innerHTML = item("search", "search", tr("rv.more.search"), "<kbd>Ctrl K</kbd>") + item("help", "info", tr("et.help"), "<kbd>?</kbd>") + item("news", "bell", tr("hx.m.news")) + item("sync", "refresh", tr("rv.more.sync"))
    + item("theme", dark ? "sun" : "moon", tr(dark ? "rv.more.light" : "rv.more.dark")) + item("tools", "grid", tr("nav.more")) + item("system", "shield", tr("rv.more.system"))
    + item("about", "info", tr("rv.more.about", { v: ($("#verTag")?.textContent || "").trim() }))
    + (uiLevel === "simple" ? item("full", "grid", tr("uix.showall")) : "")
    + (!sysHere() ? "" : (sys.health?.canUpdate ? item("update", "download", tr("sys.update")) : "") + item("stop", "x", tr("sys.stop")));
}
function moreClose(focus) { if (!moreOpen) return; moreOpen = false; moreMenuPaint(); if (focus) document.getElementById("moreBtn")?.focus(); }
document.addEventListener("click", (e) => {
  if (e.target.closest?.("#skipBtn")) { const h = $("#home"); h.tabIndex = -1; h.focus({ preventScroll: true }); return; }  // the keyboard's way past the menu: 17 stops before the page (27 Dec 2026)
  if (e.target.closest?.("#moreBtn")) { moreOpen = !moreOpen; moreMenuPaint(); if (moreOpen) document.querySelector("#moreMenu [role=menuitem]")?.focus(); return; }
  const a = e.target.closest?.("[data-moreact]");
  if (a) {
    const k = a.dataset.moreact; moreClose(false);
    // The full-mode buttons stay in the page (hidden in simple mode), so each item presses the same one.
    if (k === "search") palOpen(); else if (k === "sync") $("#syncBtn")?.click(); else if (k === "theme") themeToggle();
    else if (k === "system") $("#sysBtn")?.click(); else if (k === "about") openAbout(); else if (k === "tools") location.hash = "#/more"; else if (k === "full") uiSetLevel("full"); else if (k === "news") newsShow(true); else if (k === "help") palOpen("help");
    else if (k === "update") $("#sysUpdate")?.click(); else if (k === "stop") $("#sysStop")?.click();
    return;
  }
  if (moreOpen && !e.target.closest?.("#moreMenu")) moreClose(false);
});
document.addEventListener("keydown", (e) => {
  if (!moreOpen) return;
  if (e.key === "Escape") { e.preventDefault(); moreClose(true); return; }
  const step = { ArrowDown: 3, ArrowUp: -3, ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!step) return;  // three tiles in a row
  const items = [...document.querySelectorAll("#moreMenu [role=menuitem]")], at = items.indexOf(document.activeElement);
  if (!items.length) return;
  e.preventDefault(); items[at < 0 ? 0 : Math.max(0, Math.min(items.length - 1, at + step))].focus();
});
/* The tool open now: a page, or one of the tabs that are tools of their own (Results' tabs, Reply on Bluesky). */
function ftNow() {
  if (page === "results") { const k = { next: "resnext", where: "reswhere", posts: "resposts", youtube: "resyt" }[resTab]; if (k) return k; }
  if (page === "comments" && cmTab !== "comments") return cmTab === "find" ? "bluesky" : cmTab;
  return page;
}
/* The site map is the order a person works in (docs/journey.md). Settings is no step (27 Dec 2026): it is the gear in the corner, listed after the steps.
   Today, where every day after that starts; then the five numbered steps a video goes through: 1 Footage, 2 Make, 3 Review,
   4 Post, 5 Learn. Every tool is in the ⋯ menu. A place with more than one page shows them as one row of tabs beside its
   name, in the order they are used. Read from FEATURES (tab: a tab that is a part of another page); every old address opens. */
const SECTIONS = ["today", "footage", "make", "review", "post", "learn", "settings", "more"].map((s) => [s, Object.keys(FEATURES).filter((id) => FEATURES[id].sec === s && (PAGES[id] || FEATURES[id].tab))]);
const STEPS = ["footage", "make", "review", "post", "learn"];
/* What [ and ] step through: every tab and sub-tab of a section, as their addresses (filtered by ftShown when used). */
const TAB_CYCLE = [["home", "guide", "pasture", "log", "log/reels", "log/activity", "log/posts"], ["footage/health", "footage/sources", "footage/library", "footage/days", "footage/map", "footage/seen"], ["reels", "making", "explainer", "videos", "product", "photos", "words", "assistant"], ["review", "versions"], ["posting", "posting/calendar", "posting/list", "posting/reels", "posting/sent", "comments", "comments/mentions", "comments/find", "youtube"], ["results", "results/next", "results/where", "results/posts", "results/youtube", "ideas/ideas", "ideas/site-check", "ideas/page", "ideas/links"], ["setup", "accounts", "workflow", "keys/keys", "keys/caps", "keys/blocks", "keys/llm", "keys/fallback", "keys", "keys/connect"]];
const tabShown = (addr) => { const [pg, sub] = addr.split("/"); const id = pg === "results" ? ({ next: "resnext", where: "reswhere", posts: "resposts", youtube: "resyt" }[sub] || pg) : pg; return ftShown(id); };
const secOf = (pg) => (SECTIONS.find(([, ps]) => ps.includes(pg)) || ["make"])[0];
const SUBTAB = { guide: "nav.guide", pasture: "nav.pasture", setup: "t43_nav.overview", home: "t43_nav.overview", footage: "nav.footage", reels: "nav.reels", review: "sub.review", connect: "ly_ks.t.connect", explainer: "sub.explainer", words: "sub.words", assistant: "sub.assistant", videos: "sub.videos", product: "sub.product", photos: "sub.photos", posting: "t43_nav.schedule", versions: "sub.versions", youtube: "sub.youtube", ideas: "sub.ideas", results: "nav.results", comments: "sub.comments", log: "sub.log", accounts: "sub.accounts", keys: "sub.keys", workflow: "d_sub.workflow" };
/* How much is in each place (57-places.js): a tab that holds something says so, one that waits for you is yellow. */
const subCount = (pg) => (I18N.en[`ct.n.${pg}`] ? ` ${ctPill(pg)}` : "");
/* Being made is a stage of Videos (its stage row, 22-console.js), not a tab of its own; the AI and Claude & API tabs
   are parts of the settings page (11-settings-accounts.js). */
const REEL_STAGES = ["making"];
/* Make's tabs are the kinds of video; these two help with all of them, so they stand a little apart. */
const TAB_TOOLS = new Set(["words"]);
const tabNow = () => REEL_STAGES.includes(page) ? "reels" : page === "keys" ? (keysSec === "connect" ? "connect" : AI_SECS.includes(keysSec) ? "workflow" : "keys") : page;
function subTabs() {
  const sec = SECTIONS.find(([, ps]) => ps.includes(page)), head = $("#home .pagehead"), here = tabNow();
  // Simple mode: only the tools it shows, and the page open now when it was reached by its address.
  const tabs = sec ? sec[1].filter((pg) => !REEL_STAGES.includes(pg) && (pg === here || ftShown(pg))) : [];
  if (tabs.length > 1) {
    const html = `<nav class="subtabs" aria-label="${esc(tr("nav." + sec[0]))}">${tabs.map((pg) => `<a href="${ftHref(pg)}" class="${pg === here ? "on" : ""}${TAB_TOOLS.has(pg) ? " aside" : ""}" ${pg === here ? 'aria-current="page"' : ""}>${esc(tr(SUBTAB[pg]))}${subCount(pg)}</a>`).join("")}</nav>`;
    const name = head?.querySelector(".bc");
    if (name) name.insertAdjacentHTML("afterend", html); else $("#home").insertAdjacentHTML("afterbegin", html);
  }
  if (CX_VIEWS.includes(page) && head && !document.querySelector("#home :is(.fw, .wl)")) head.insertAdjacentHTML("afterend", cxNav());  // what kind and which stage
  headViews();
}
/* One row of tabs (docs/journey.md, 27 Dec 2026). The menu, the tabs and a second row of tabs stood over each other on eleven pages. The
   second row now stands in the first one, behind the page's tabs; where the window has no room for it, it is one key with
   the view you are in on it, and opens the others. Every address and every tab is the same as before. */
function headViews() {
  const head = $("#home > .pagehead"), row = document.querySelector("#home > :is(nav.tabs, nav.itabs, nav.footstrip):not(.ver-pick), #home > .jn-bar > nav.tabs");
  if (!head || !row) return;
  const tabs = head.querySelector(".subtabs"), box = document.createElement("div");
  box.className = `views${tabs ? "" : " main"}`;
  const on = row.querySelector(".on"), name = (on?.querySelector("b") || on)?.cloneNode(true); name?.querySelectorAll("svg, .ly-n, .n, .count, .subn").forEach((x) => x.remove());
  box.innerHTML = `<button type="button" class="views-key" data-views="1" data-kind="open" aria-expanded="false" aria-haspopup="true"><span></span>${ico("chev-r", "sm")}</button>`;
  box.querySelector("span").textContent = name?.textContent.trim() || "";
  (tabs || head.querySelector(".bc"))?.insertAdjacentElement("afterend", box); box.append(row);
  viewsFit(); document.fonts?.ready.then(viewsFit);
  // A count that comes later ("Every post 280") makes the row longer: the last key stood outside the window. Words only: a class set by viewsFit does not call it again.
  viewsLate?.disconnect(); viewsLate = new MutationObserver(viewsFit); viewsLate.observe(head, { childList: true, characterData: true, subtree: true });
}
let viewsLate = null;
function viewsFit() {
  const box = $("#home > .pagehead > .views"), head = box?.parentElement; if (!box) return;
  box.classList.remove("fold", "open"); head.classList.remove("tight"); box.querySelector(".views-key").setAttribute("aria-expanded", "false");
  // Too wide: something of the row hangs out of the window, or fell to a second line.
  const kids = [...head.children].filter((e) => e.offsetWidth), out = head.scrollWidth > head.clientWidth + 1 || box.scrollWidth > box.clientWidth + 1 || kids.some((e) => e.offsetTop > kids[0].offsetTop + kids[0].offsetHeight) || [...head.querySelectorAll(".subtabs")].some((t) => t.scrollWidth > t.clientWidth + 1);
  box.classList.toggle("fold", out);
  if (out) head.classList.toggle("tight", head.scrollWidth > head.clientWidth + 1);  // folded and still too wide: the page's own keys take a second line
}
function viewsOpen(on, back) {
  const box = $("#home > .pagehead > .views.fold"); if (!box) return;
  box.classList.toggle("open", on); const key = box.querySelector(".views-key"); key.setAttribute("aria-expanded", String(on));
  if (on) box.querySelector("nav a")?.focus({ preventScroll: true }); else if (back) key.focus();
}
addEventListener("resize", viewsFit, { passive: true });
document.addEventListener("click", (e) => { const k = e.target.closest?.("[data-views]"); if (k || !e.target.closest?.(".views nav")) viewsOpen(!!k && k.getAttribute("aria-expanded") !== "true"); });
document.addEventListener("keydown", (e) => { if (e.key === "Escape" && document.querySelector("#home .views.open")) { e.preventDefault(); viewsOpen(false, true); } });
function paintNav() {
  roomPaint();
  uiChrome();
  if (typeof paintStartChip === "function") paintStartChip();
  // 30 Nov 2026: a page in no section (Projects, opened from the project chip) lights no tab; secOf()'s fallback lit Reels.
  const noSec = FEATURES[page]?.sec === "";
  document.querySelectorAll("header button[data-page]").forEach((b) => {
    const on = atHome() ? !noSec && b.dataset.sec === secOf(page) : b.dataset.sec === "make";
    b.classList.toggle("on", on);
    if (on) b.setAttribute("aria-current", "page"); else b.removeAttribute("aria-current");  // screen readers hear which page is open
  });
  const nav = $(".topnav"), cur = nav?.querySelector("[aria-current=page]");
  if (cur && nav.scrollWidth > nav.clientWidth + 1) cur.scrollIntoView({ block: "nearest", inline: "nearest" });
  navFades();
  jnCounts();
  tdNavPaint();
}
/* The page's name: its place (Make) when the tabs beside it name the page, else the page itself. */
function crumbs(...parts) {
  const sec = secOf(page), place = FEATURES[page]?.sec && SECTIONS.find(([s]) => s === sec)?.[1].some((pg, i, all) => (i === 0 && pg === page) || all.filter((y) => ftShown(y)).length > 1);
  const [label] = parts[parts.length - 1] || [""];
  return `<nav class="bc" aria-label="${esc((place ? [tr("nav." + sec)] : []).concat(parts.map(([l]) => l)).join(" › "))}"><b role="heading" aria-level="1">${esc(place ? tr("nav." + sec) : label)}</b></nav>`;
}

/* Posting state per reel and network: the log, corrected by what YouTube reports
   (a scheduled Short whose time has passed and is public now counts as posted). */
const POST_RANK = { posted: 3, scheduled: 2, planned: 1, failed: 1, missing: 1 };  // missing: not found after its time (py/studio/live.py)
/* The posting log by reel, sorted out once per log: each page asks for hundreds of reels' state, and every one read
   the whole log (24 Dec 2026). The rows are the log's own, so a changed status shows at once. */
let postsBy = { log: null, n: -1, by: new Map() };
function postsOf(slug) {
  if (postsBy.log !== postsLog || postsBy.n !== postsLog.length) {
    const by = new Map();
    for (const p of postsLog) { const l = by.get(p.slug); if (l) l.push(p); else by.set(p.slug, [p]); }
    postsBy = { log: postsLog, n: postsLog.length, by };
  }
  return postsBy.by.get(slug) || [];
}
/** Nobody could tell whether the network has it (py/studio/posting.py MAYBE): "Mark posted" settles this very row. */
const mayBeOut = (p) => p?.status === "failed" && String(p.note || "").startsWith("maybe out: ");
/** Being handed over to the network now, or left half way by a studio that stopped (py/studio/posting.py SEND_NOTE). */
const handingOver = (p) => (p?.status === "queued" || p?.here) && /^(sending|publishing) since /.test(String(p.note || ""));
function postState(slug) {
  const out = {};
  for (const p of postsOf(slug)) {
    if (p.network === "all") continue;
    let st = p.status === "queued" ? "scheduled" : p.status;  // queued = the studio sends it at that time: booked, like a schedule
    if (st === "scheduled" && p.network === "youtube" && Array.isArray(ytVideos)) {
      const v = ytVideos.find((x) => x.id === p.remote_id);
      if (v && v.privacy === "public") st = "posted";
    }
    if (p.status === "scheduled" && p.at && new Date(p.at).getTime() < Date.now()) st = "posted";  // the site published it at its time (until a check says otherwise)
    if ((POST_RANK[st] || 0) > (POST_RANK[out[p.network]?.status] || 0)) out[p.network] = { ...p, status: st, here: p.status === "queued" };  // here: this computer sends it
  }
  return out;
}
/* A post's state in words: the catalog's nine states (py/studio/db.py POST_STATUSES) as the six a person needs, in one
   place. Each page had its own list, and the log called a failed, a missing and a replaced post "Reminder" (20 Dec 2026). */
const POST_WORD = { planned: "st.reminder", scheduled: "st.scheduled", queued: "st.scheduled", posted: "st.posted",
  failed: "st.failed", missing: "st.missing", replaced: "st.gone", dropped: "st.gone", skipped: "st.skip" };
const postWord = (status) => tr(POST_WORD[status] || "st.reminder");
const postPill = (status) => (["failed", "missing"].includes(status) ? ["alert", "s-skip"] : ["replaced", "dropped", "skipped"].includes(status) ? ["x", "s-house"]
  : status === "posted" ? ["check", "s-posted"] : ["scheduled", "queued"].includes(status) ? ["cal", "s-scheduled"] : ["clock", "s-topost"]);
const isSkipped = (slug) => postsOf(slug).some((p) => p.status === "skipped");
/* One state per reel, in the order a person cares about: is it out, is it booked, is it shelved, or waiting. */
function reelState(r) {
  if (busyJob(r)) return "making";
  if (!r.rendered) return "draft";  // never rendered (or its render failed) and nothing is making it now
  const st = Object.values(postState(r.slug));
  if (st.some((p) => p.status === "posted")) return "posted";
  if (st.some((p) => p.status === "scheduled" || p.status === "planned")) return "scheduled";
  if (r.house) return "house";
  if (isSkipped(r.slug) || r.status === "rejected" || r.status === "reroll") return "skip";
  return "topost";
}
const STATE_ORDER = ["topost", "scheduled", "posted", "skip", "making", "draft", "house"];
const STATE_KEY = { topost: "st.topost", scheduled: "st.scheduled", posted: "st.posted", skip: "st.skip", making: "st.making", draft: "st.draft", house: "st.house" };
/* In the order a reel moves: being made → to post → scheduled → posted; then the side exits. */
const SEGMENTS = ["draft", "making", "review", "topost", "ready", "scheduled", "posted", "skip", "house", "all"];
const FLOW = ["making", "topost", "scheduled", "posted"];
let showMaker = false;
function segBar(counts) {
  const btn = (k) => `<button class="${homeFilter === k ? "on" : ""}" data-hf="${k}" aria-pressed="${homeFilter === k}"><i class="dot s-${k}"></i>${tr(k === "all" ? "st.all" : STATE_KEY[k])}<span>${counts[k] ?? 0}</span></button>`;
  return `<div class="seg" role="toolbar" aria-label="${tr("st.filter")}">${FLOW.map(btn).join(`<span class="flow-sep" aria-hidden="true">›</span>`)}<span class="seg-gap"></span>${counts.draft ? btn("draft") : ""}${btn("skip")}${btn("all")}</div>`;
}
function stateCounts(list) {
  const c = { all: list.filter((r) => !r.house).length };
  for (const r of list) { if (r.house) continue; const s = reelState(r); c[s] = (c[s] || 0) + 1; }  // the built-in house reels are not counted anywhere
  return c;
}
/* A video being watched goes on through a redraw, and a paused one stays paused (23 Dec 2026: the page refreshes in the background, and in Review that
   started the reel again from the beginning). In full screen the redraw waits until the person comes back. */
function watchedVideos() {
  return [...document.querySelectorAll("#home video[src]")].filter((v) => v.currentTime > 0)
    .map((v) => ({ src: v.getAttribute("src"), t: v.currentTime, off: v.paused, muted: v.muted, volume: v.volume, rate: v.playbackRate }));
}
function resumeVideos(was) {
  for (const w of was) {
    const v = [...document.querySelectorAll("#home video[src]")].find((x) => x.getAttribute("src") === w.src);
    if (!v || (v.paused === w.off && v.currentTime >= w.t)) continue;
    v.muted = w.muted; v.volume = w.volume; v.playbackRate = w.rate; v.currentTime = w.t; if (w.off) { v.autoplay = false; v.pause(); } else v.play().catch(() => {});
  }
}
/* Any read that comes back draws the page again, and the control under the keyboard was thrown away with the old page: a
   key pressed just then went nowhere (28 Dec 2026, Approve). It is found again by its own id or its own data values, all
   of them equal, so Approve of one reel never becomes Approve of the next; when several are alike, the one in the same place. */
function focusHeld() {
  const a = document.activeElement; if (!a || a === document.body || !document.getElementById("home")?.contains(a)) return null;
  const own = Object.entries(a.dataset).filter(([k]) => k !== "tip");  // a tip moves its words from title to data-tip while it shows
  const q = a.id ? `#${CSS.escape(a.id)}` : a.tagName.toLowerCase() + own.map(([k, v]) => `[data-${k.replace(/[A-Z]/g, (c) => "-" + c.toLowerCase())}="${CSS.escape(v)}"]`).join("");
  if (!a.id && !own.length) return null;
  let sel = null; try { sel = a.selectionStart == null ? null : [a.selectionStart, a.selectionEnd]; } catch { /* a field with no text cursor */ }
  return { q, i: [...document.querySelectorAll(`#home ${q}`)].indexOf(a), value: a.value, sel };
}
function focusBack(was) {
  if (!was || (document.activeElement && document.activeElement !== document.body)) return;  // the page chose a place itself
  const all = document.querySelectorAll(`#home ${was.q}`), el = all.length === 1 ? all[0] : all[was.i];
  if (!el) return;
  el.focus({ preventScroll: true });
  if (was.sel && el.value === was.value) try { el.setSelectionRange(...was.sel); } catch { /* a field with no text cursor */ }
}
document.addEventListener("fullscreenchange", () => { if (!document.fullscreenElement?.matches("#home video") && renderHome.later) { renderHome.later = false; renderHome(true); } });
function renderHome(force) {
  if (renderHome.shown === page && document.fullscreenElement?.matches("#home video")) { renderHome.later = true; return; }
  // 30 Nov 2026: the open explainer script (EX.sel) is part of the signature, so #/explainer → #/explainer/new redraws at once.
  const steady = { ...overview, reels: overview.reels.map((r) => (r.job ? { ...r, job: { status: r.job.status, position: r.job.position } } : r)) };
  const sig = JSON.stringify([page, lang, steady, homeFilter, sys.health?.verdict, sys.health?.buildSeconds, [...(autoThemes || [])], autoDays, autoFaces, !!themes, postsLog, yt, ytVideos, showMaker, ytLists, foot.items.length, foot.f, foot.q, foot.open, foot.job, foot.g, autoCut, autoMix, foot.group, foot.tag, [...foot.more], logData, logTab, logQ, logKind, logPage, capEdit, postTab, postNet, postQ, postPage, postView, tcListPage, planner && [...planner.nets, planner.start, planner.approvedOnly, planner.days, planner.busy], drawer && 1, connections, profilesKit, channelsSpec, wsView, wordsView, wordsBusy, wordsAdd, page === "review" ? [Object.keys(revCache).length, revBusy, revPlay] : 0, page === "comments" ? cmTab : page === "ideas" ? [ideaTab, Object.entries(ideasBusy), Object.keys(ideasRes), Math.floor(Date.now() / 1000)] : 0, page === "explainer" ? [EX.sel, EX.for] : 0, lySig(), uiLevel]);
  if (!force && sig === homeSig) {
    const q = document.querySelector("#home section.queue");  // only the progress moved: redraw that one panel
    if (q) { const open = q.querySelector("details")?.open; q.outerHTML = queueHtml(); const d = document.querySelector("#home section.queue details"); if (d && open !== undefined) d.open = open; }
    return;
  }
  homeSig = sig;
  const watched = renderHome.shown === page ? watchedVideos() : [];
  const held = renderHome.shown === page ? focusHeld() : null;
  fwBefore(renderHome.shown === page);  // how far the parts of a desk were scrolled (46-full-window.js)
  if (renderHome.shown !== page) moVisit();  // a new page visit: its graphics may play their entrance once more
  uiCount(ftNow());  // the private usage count (BL-120): once per page or tool opened
  paintNav();
  ({ log: renderLog, posting: renderPosting, youtube: renderYouTube, footage: renderFootage, accounts: renderAccounts,
     ideas: renderIdeas, results: renderResults, keys: renderKeys, words: renderWords, assistant: renderAssistant, review: renderReview, making: renderMaking, videos: renderVideos, product: renderProduct, photos: renderPhotos, explainer: renderExplainer, versions: renderVersions,
     projects: renderProjects, setup: renderSetup, guide: renderGuide, pasture: renderPasture, comments: renderComments, workflow: renderWorkflow, home: renderHomePage, more: renderMore }[page] || renderReels)();
  subTabs();
  aliveDrawn();
  fwAfter();  // the player, the list and details buttons (46-full-window.js)
  ctAfter(); gdPaint();  // the numbers on the tabs, and the cow (57-places.js, 58-guide.js)
  ftNote();  // a full-mode tool opened by its address in simple mode says so, with the switch
  WN.draw();  // "What needs you" under the header follows what the page knows now
  watchWires();  // any node-and-wire map on the page draws its wires once laid out
  tabsInView();
  navFades(); requestAnimationFrame(navFades);  // again once the new page is laid out
  keepQuickPlay();
  resumeVideos(watched);
  focusBack(held);
  // The opening fade plays when a page is opened, not each time its data refreshes (that read as flicker).
  if (renderHome.shown !== page) { renderHome.shown = page; $("#home").classList.remove("enter"); void $("#home").offsetWidth; $("#home").classList.add("enter"); }
  else $("#home").classList.remove("enter");
}
/* 30 Nov 2026: "Approve all N" is gone. An outside review found no reel rejected in 30 days with a button that approved
   28 at once beside a queue scored 40 to 100: approval is a look at each reel, on Review. */
/* Make › Being made: the render queue as a page (what is rendering now, what waits, time left, stop or retry) and
   the reels that just finished, waiting for review. Reached from the sub-tab, the Next strip and the status bar. */
/* The live board: every piece of work the studio is doing or did in the last 6 hours. GET /api/jobs gives the whole
   list; each live "job" event updates one entry in place; on a reconnect, and every 15 s while the page is visible,
   the list is read again so nothing missed while the connection was down stays wrong. */
var board = { jobs: new Map(), at: 0, live: false, loading: false };  // var: the status bar reads it from the first paint
var RENDER_KINDS = ["build", "remix"];
var BOARD_GROUPS = [["assistant", ["assistant"]], ["videos", ["vlog"]], ["ai", ["ai", "score"]], ["post", ["post", "helper", "youtube", "live"]], ["make", ["make"]], ["footage", ["watch", "discover", "footage", "gphotos", "cameras", "import", "takeout", "places", "daily"]]];
function groupOf(j) { return (BOARD_GROUPS.find(([, ks]) => ks.includes(j.kind)) || ["other"])[0]; }
function isActive(j) { return ["queued", "running"].includes(j.status); }
async function loadJobs() {
  if (board.loading) return; board.loading = true;
  try {
    const r = await api("/api/jobs");
    board.jobs = new Map(r.jobs.map((j) => [j.slug, j])); board.at = Date.now();
  } catch { /* the next tick tries again */ }
  board.loading = false; paintBoard(); paintStatus();
}
function boardJob(j) {
  const prev = board.jobs.get(j.slug) || {};
  board.jobs.set(j.slug, { ...prev, ...j, ended: isActive(j) ? null : prev.ended || Date.now(), started: prev.started || (j.status === "running" ? Date.now() - (j.seconds || 0) * 1000 : null) });
  board.at = Date.now(); board.live = true;
}
setInterval(() => { if (document.visibilityState === "visible") loadJobs(); }, 15000);
setInterval(() => { if (page === "making" && atHome()) paintBoard(); }, 1000);  // the "updated … ago" line and run times tick
var GROUP_KEY = { assistant: "nav.assistant", videos: "bd.g.videos", ai: "bd.g.ai", post: "bd.g.post", make: "bd.g.make", footage: "bd.g.footage", other: "bd.g.other" };
/* A project's name from its id ("my-trip" → "My Trip 2026"); the id, readable, until the list has loaded. */
function wsLabel(id) {
  if (!wsView && !wsLabel.asked) { wsLabel.asked = true; api("/api/workspaces").then((w) => { wsView = wsView || w; if (page === "making") paintBoard(); else if (atHome()) renderHome(true); }).catch(() => {}); }
  return (wsView?.list || []).find((w) => w.id === id)?.name || String(id).replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
}
/* The person said everyone in this project's footage agreed to be filmed (Review page switch): no consent reminder on each
   reel, no question on Approve. Approving still records consent per reel. Off until the list has loaded. */
function consentAll() {
  if (!wsView) { wsLabel("main"); return false; }
  return !!(wsView.list || []).find((w) => w.id === (wsView.running || "main"))?.consentAll;
}
function boardName(j) {
  const s = j.slug || "";
  const due = /^post-due-(.+)$/.exec(s); if (due) return tr("job.due", { p: wsLabel(due[1]) });
  const v = /^vlog-(\d+)$/.exec(s);
  if (v) return tr("bd.vlog", { n: v[1] });
  if (s === "vlog-plan") return tr("bd.vlogplan");
  if (/^live-/.test(s)) return tr("job.livecheck");
  if (s === "helper-perf") return tr("job.readnumbers");
  const rd = /^ready-(?:story-)?(.+)$/.exec(s); if (rd) return tr("job.ready", { s: jobVideo(rd[1]) });
  if (s === "footage") return tr("job.foldercheck");
  if (s === "post-stories") return tr("job.stories");
  if (/^make-/.test(s)) return tr("job.make");
  if (s === "places") return tr("geo.job");
  if (s === "music") return tr("job.music");
  if (s === "daily") return tr("job.daily");
  if (s === "ai-score-all" || s === "score-all") return tr("bd.scoreall");
  if (j.kind === "make" && /^make-/.test(s)) return tr("bd.g.make");  // its id is only a number
  return jobVideo(s.replace(/^(ai|post|replace|helper)-/, ""));
}
/* The video a job is about, and its network: "q-coffee-nap-youtube" → "The coffee nap · YouTube". A video that is gone keeps its words without the dashes. */
function jobVideo(s) {
  if (NET_NAME[s]) return NET_NAME[s];
  const known = (x) => reelName(x) !== x, title = (x) => reelName(x).replace(/(\s+#\S+)+$/, "");  // its hashtags are for the network
  if (known(s)) return title(s);
  const net = NETS.map((n) => n.id).filter((id) => s.endsWith("-" + id)).sort((a, b) => b.length - a.length)[0];
  const v = net ? s.slice(0, -net.length - 1) : s;
  return (known(v) ? title(v) : v.replace(/[-_]+/g, " ")) + (net ? ` · ${NET_NAME[net]}` : "");
}
/* What a job says it does, with the video's title where the server wrote its id. */
const jobSay = (j) => { const id = String(j.slug || "").replace(/^(ai|post|replace|helper)-/, ""), t = jobLabel(j.label || ""); return id.includes("-") && reelName(id) !== id ? t.split(id).join(jobVideo(id)) : t; };
function jobRow(j) {
  const pct = j.of ? Math.round(100 * (j.done || 0) / j.of) : j.pct || 0;
  const t = j.status === "running" ? mins(j.seconds || 0) : j.status === "queued" ? tr("bd.waiting", { n: j.position || "…" }) : "";
  return `<li class="bj s-${esc(j.status)}"><span class="bj-name" title="${esc(j.slug)}">${esc(boardName(j))}</span>
    <span class="bj-what">${esc(jobSay(j))}${j.of > 200 ? ` <span class="meta">${pct}%</span>` : j.of ? ` <span class="meta">${j.done || 0}/${j.of}</span>` : ""}</span>
    <span class="bj-bar"><i style="width:${Math.max(0, Math.min(100, pct)).toFixed(1)}%"></i></span><span class="bj-t">${esc(t)}</span></li>`;
}
function boardHtml() {
  const all = [...board.jobs.values()];
  const active = all.filter((j) => isActive(j) && !RENDER_KINDS.includes(j.kind));
  const recent = all.filter((j) => !isActive(j) && j.ended).sort((a, b) => b.ended - a.ended).slice(0, 15);
  const ago_ = board.at ? Math.round((Date.now() - board.at) / 1000) : null;
  const live = sys.down ? `<span class="bd-live off">${tr("bd.offline")}</span>` : `<span class="bd-live">${tr("bd.live", { t: ago_ == null ? "…" : ago_ < 2 ? tr("bd.now") : tr("bd.ago", { n: ago_ }) })}</span>`;
  const groups = BOARD_GROUPS.map(([g]) => g).concat("other").map((g) => [g, active.filter((j) => groupOf(j) === g)]).filter(([, js]) => js.length);
  if (!groups.length && !recent.length) return "";  // nothing running, nothing finished: the page's own empty state says it once
  return `<section class="sheet boardsheet w9task"><h2><img src="/brand/icon-16.png" alt="" width="16" height="16">${tr("bd.h")} ${live}</h2>
    ${groups.length ? groups.map(([g, js]) => `<h3 class="sub">${tr(GROUP_KEY[g])} <span class="meta">${js.length}</span></h3><ul class="bjl">${js.map(jobRow).join("")}</ul>`).join("") : ""}
    ${recent.length ? `<h3 class="sub">${tr("bd.recent")}</h3>${mkJobs(recent)}` : ""}</section>`;
}
function paintBoard() {
  const el = document.getElementById("board"), html = boardHtml(), still = html.replace(/<span class="bd-live[\s\S]*?<\/span>/, (s) => { paintBoard.live = s; return ""; });
  if (el && (paintBoard.was !== still || !el.firstChild)) { el.innerHTML = html; paintBoard.was = still; }  // its pictures stay while nothing changed
  else if (el) { const l = el.querySelector(".bd-live"); if (l) l.outerHTML = paintBoard.live; }
  const none = document.getElementById("mkNone"); if (none) none.hidden = [...board.jobs.values()].some(isActive);  // never "nothing is being made" over a running job
  psTick();  // batch C: the stage strips' clocks, or the queue when a stage moved
}
function renderMaking() {
  const head = `<div class="pagehead">${crumbs([tr("nav.reels"), "#/"], [tr("nav.making")])}<span class="grow"></span>
    <button class="primary" data-openmaker="1" data-kind="make">${ico("clapper", "sm")}${tr("act.make")}</button></div>`;
  // What is set aside is known once the posting log is in: before that this said "6 waiting" beside Review's 0 (20 Dec 2026).
  if (!overviewLoaded || !postsLoaded) { $("#home").innerHTML = head + loadingHtml(tr("nav.making")); return; }
  const q = queueHtml(), review = needsReview();
  const fresh = [...review]
    .sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 8);
  if (!board.at) loadJobs();
  psSig = "";
  $("#home").innerHTML = `${head}<p class="intro">${tr("mk.intro")}</p>
    <div id="mkQueue">${q}</div>${q ? "" : `<div class="mw-two">${stageHtml({ say: tr("mk.nonet"), sub: tr("mk.nonehint"), id: "mkNone", art: mwCow("idle"), hidden: [...board.jobs.values()].some(isActive), act: footNone() ? ctNextKey() : `<button class="rp-key" data-openmaker="1" data-kind="make">${ico("clapper")}${tr("act.make")}</button>` })}${mwFresh(fresh, review.length)}</div>`}
    <div id="board">${boardHtml()}</div>
    ${q && fresh.length ? `<h3 class="sub">${ico("eye", "sm")} ${tr("mk.fresh", { n: review.length })} <a class="btn" href="#/review" data-kind="open">${tr("act.review")}</a></h3>
      <div class="rgroup mk-fresh"><div class="reels">${fresh.map(reelCard).join("")}</div></div>` : ""}`;
}
document.addEventListener("click", (e) => { if (e.target.closest("[data-helpkeys]")) palOpen("keys"); });
document.addEventListener("click", (e) => {
  if (!e.target.closest("[data-openmaker]")) return;
  showMaker = true; if (location.hash === "#/reels") renderHome(); else location.hash = "#/reels";
});
/* The lead of Reels: the reels waiting for you. What goes out next is on Today and Post. The Studio Monitor that stood
   here repeated the stage row above it, the status bar and Post's week in a window of its own (15 Dec 2026 audit). */
