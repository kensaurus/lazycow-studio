/* ---------- The guide (docs/room.md, "The cow knows the way") ----------
   The owner, 26 Dec 2026: "think of lazycow studio like a retro cow game, and use it like an end user who has never used it
   before. Would it be helpful if each page had a helper tip? … steps to the next page and related page? … how to make
   better reels? … how to increase user reach?"
   So a pixel cow stands at the foot of every page and talks as people do in a game: what this page is for on the first
   visit, later what this project's own numbers ask for, or a tip with the network's own page behind it; beside it the
   next page and two related ones. #/guide is the map of the whole way: five lands in the colours of the five steps.
   The words are shared/guide.json, the numbers GET /api/guide (server/guide.mjs): an assistant is told the same. */
const GD = { v: null, asking: false, at: "", i: 0, off: lsGet("lc.guide") === "off", step: "", tip: 0, open: false };
let gdSeen = new Set((lsGet("lc.guide.seen") || "").split(",").filter(Boolean));
/** The step the project stands on; the map starts there. */
const gdHere = () => GD.v.steps.find((s) => s.here)?.id || "footage";
async function gdLoad() {
  if (GD.asking || document.hidden) return;
  GD.asking = true;
  const was = JSON.stringify([GD.v?.old, GD.v?.steps, GD.v?.now]);
  try { GD.v = await api("/api/guide"); lsSet("lc.guide.v", JSON.stringify(gdWords(GD.v))); if (!GD.picked) GD.step = gdHere(); gdPaint(true); 
    if ((page === "guide" || document.querySelector("#home .tr-map")) && was !== JSON.stringify([GD.v.old, GD.v.steps, GD.v.now])) {  // the map is drawn anew: whoever stood on a stop or an arrow stands there again
      const a = document.activeElement?.closest?.("#home [data-gdstep], #home [data-gdtippage]"), k = a && ["gdstep", "gdtippage"].find((x) => a.dataset[x]), at = a && `#home [data-${k}="${a.dataset[k]}"]`;
      renderHome(true); if (at) document.querySelector(at)?.focus({ preventScroll: true });
    }
  } catch { /* an older studio: no cow */ }
  GD.asking = false;
}
/* The words of last time stand there from the first moment, so the page does not move when the numbers arrive. Only the
   words: where a project stands is its own, and the next page may open another project at this address (`old`). */
const gdWords = (v) => ({ old: true, now: [], pages: v.pages, tips: v.tips, films: v.films, steps: v.steps.map(({ n, done, here, skip, ...s }) => s) });
try { GD.v = JSON.parse(lsGet("lc.guide.v") || "null"); } catch { GD.v = null; }
if (GD.v && !(GD.v.old && GD.v.pages && GD.v.tips && GD.v.steps)) GD.v = null;
setTimeout(gdLoad, 400);
const gdT = (x, k = "") => (lang === "ja" ? x[`${k || "ja"}${k ? "Ja" : ""}`] ?? x[k] : x[k || "en"]);
/** How high the window is for a page: the one bar at the foot is 30 px more than the 26 the pages count with (css --gd). */
const winH = () => innerHeight - (document.body.classList.contains("fw-full") ? 0 : 30);

/** The address the guide speaks about: the page, or the tab when that has a line of its own. */
function gdAddr() {
  const P = GD.v?.pages || {}, hash = location.hash.replace(/^#\//, "").split("/").slice(0, 2).join("/");
  const at = page === "footage" ? { health: "footage", add: "footage/sources", lib: "footage/library" }[footTabNow()] || `footage/${footTabNow()}`
    : page === "keys" ? { connect: "connect" }[keysSec] || (AI_SECS.includes(keysSec) ? "workflow" : "keys") : page === "results" ? hash
      : page === "posting" ? (postTab === "sent" ? "posting/sent" : "posting") : page === "comments" ? (cmTab === "comments" ? "comments" : `comments/${cmTab}`) : hash;
  return P[at] ? at : page;
}
/** What it can say here, first things first: what the page is for, what the numbers ask for, then the tips of this page and its step. */
function gdLines(addr) {
  const V = GD.v, p = V.pages[addr], sec = ctSec(addr), base = addr.split("/")[0];
  const now = V.now.filter((x) => x.page === base || sec === "today"), fits = (t) => t.pages?.includes(addr), step = V.steps.find((s) => s.id === sec)?.id;
  const tips = [...V.tips.filter(fits), ...V.tips.filter((t) => !fits(t) && (t.step === step || !step))];
  // This week's goals speak where their work is done, after what waits for somebody (60-pasture.js).
  const goal = GM.v?.on && GM.v.say && addr !== "pasture" && (GM.v.say.page === base || sec === "today") ? [{ kind: "goal", text: gdT(GM.v.say), page: GM.v.say.page }] : [];
  return [{ kind: "page", text: gdT(p) }, ...now.map((x) => ({ kind: "now", text: gdT(x), page: x.page })), ...goal, ...tips.map((t) => ({ kind: t.for, text: gdT(t), src: t.source }))];
}
/** The page after this one: what waits for you if that is somewhere else, else the next one on the way. Nothing while the
    studio is empty: every page then holds the one key itself. */
function gdNext(addr) {
  if (overviewLoaded && footNone() && !suMade()) return null;
  const x = ctNext(), to = x.href.replace("#/", ""), base = to.split("/")[0];
  if (CT.v && ["review", "book", "add"].includes(x.what) && base !== addr.split("/")[0] && base !== GD.v.pages[addr].next.split("/")[0]) return { href: x.href, id: { review: "review", book: "posting", add: "footage/sources" }[x.what] };
  let nx = GD.v.pages[addr].next; if (nx === "review" && ctPlace("review").n === 0 && ctPlace("reels").n) nx = "posting";  // nothing waits for a yes: on to the day it goes out
  return { href: ctHref(nx), id: nx };
}
/** The short film that shows how (shared/guide.json films), or nothing. */
function gdFilm(id, cls) { const F = GD.v.films; return F && id ? `<a class="${cls}" href="${escUrl(F[lang === "ja" ? "ja" : "en"] + id)}" target="_blank" rel="noopener" title="${esc(tr("gd.film"))}">${ico("play", "sm")}${esc(tr("gd.film"))}</a>` : ""; }
function gdHtml(addr) {
  const L = gdLines(addr), x = L[GD.i % L.length], nx = gdNext(addr);
  const src = x.src ? ` <a href="${escUrl(x.src.url)}" target="_blank" rel="noopener">${esc(gdT(x.src, "name"))}</a>` : "";
  const also = GD.v.pages[addr].also.filter((a) => ftShown(a.split("/")[0])).map((a) => `<a class="gd-also s-${ctSec(a)}" href="${ctHref(a)}">${esc(ctName(a))}${CT.v?.places?.[a] ? ` ${ctPill(a)}` : ""}</a>`).join("");
  return `<div class="gd-box"><p class="gd-say k-${x.kind}">${x.kind === "page" ? "" : `<b>${esc(tr(`gd.k.${x.kind}`))}</b> `}<span>${esc(x.text)}${src}</span></p>
      <button type="button" class="gd-open" data-gdopen="1" aria-expanded="${GD.open}" aria-label="${esc(tr("gd.open"))}">${ico("bulb")}<span>${esc(tr("gd.fold"))}</span></button>
      <button type="button" class="gd-more" data-gdtip="1" title="${esc(tr("gd.more"))}">${ico("bulb", "sm")}${esc(tr("gd.more"))}</button><button type="button" class="gd-ask" data-cvopen="help" data-kind="open" title="${esc(tr("gd.ask"))}">${ico("chat", "sm")}${esc(tr("gd.ask"))}</button>${gdFilm(GD.v.films?.pages[addr] || GD.v.films?.pages[addr.split("/")[0]], "gd-film")}
      <nav class="gd-ways" aria-label="${esc(tr("gd.ways"))}"><span class="gd-alsos">${also}</span>${nx ? `<a class="gd-next s-${ctSec(nx.id)}" href="${nx.href}"><small>${esc(tr("gd.next"))}</small><span>${esc(ctName(nx.id))}</span>${nx.id === "review" && ctPlace("review").n ? ctPill("review") : ""}${ico("chev-r", "sm")}</a>` : ""}</nav>
      <button type="button" class="gd-x" data-gdoff="1" aria-label="${esc(tr("gd.off"))}" title="${esc(tr("gd.off"))}">${ico("x", "sm")}<span>${esc(tr("gd.off"))}</span></button></div>`;
}
/** Said to a screen reader: one line that stays on the page, because the box itself is written anew each time. */
function gdSay(text) {
  let r = document.getElementById("gdLive");
  if (!r) { r = document.createElement("p"); r.id = "gdLive"; r.className = "sr-only"; r.setAttribute("aria-live", "polite"); document.body.append(r); }
  r.textContent = ""; setTimeout(() => { r.textContent = text; }, 60);
}
/** Where the focus is in the guide, as something to find again after it is written anew. */
const gdFocus = (el) => { const a = document.activeElement; return el.contains(a) ? `.${[...a.classList].find((c) => c.startsWith("gd-"))}${a.matches(".gd-also") ? `[href="${a.getAttribute("href")}"]` : ""}` : ""; };
const gdFold = (on) => { GD.open = on; document.getElementById("guide")?.classList.toggle("open", on); const b = document.querySelector("#guide .gd-open"); b?.setAttribute("aria-expanded", String(on)); b?.setAttribute("aria-label", tr(on ? "gd.fold" : "gd.open")); };
function gdPaint(force) {
  const el = document.getElementById("guide"), h = document.documentElement; if (!el) return;
  const show = !!GD.v?.pages[atHome() ? gdAddr() : ""] && page !== "guide", was = h.dataset.gd;
  h.dataset.gd = show && !GD.off ? "on" : show ? "small" : "none"; el.hidden = !show;
  if (show) {
    const addr = gdAddr(), turn = addr !== GD.at;
    // What to say is chosen once, when this project's own numbers are in; until then what the page is for.
    const known = overviewLoaded && !GD.v.old;
    if (turn && !known) GD.i = 0; else if (turn) {
      // The first visit says what the page is for; after that, what the numbers ask for, or one of the tips, another each day.
      GD.at = addr; const L = gdLines(addr), now = L.findIndex((x) => x.kind === "now" || x.kind === "goal");
      GD.i = !gdSeen.has(addr) ? 0 : now > 0 ? now : L.length > 1 ? 1 + (Math.floor(Date.now() / 864e5) % Math.min(3, L.length - 1)) : 0;
      gdSeen.add(addr); lsSet("lc.guide.seen", [...gdSeen].join(","));
    }
    const html = GD.off ? `<button type="button" class="gd-back" data-gdon="1" aria-label="${esc(tr("gd.on"))}" title="${esc(tr("gd.on"))}">${ico("bulb", "sm")}${esc(tr("gd.on"))}</button>` : gdHtml(addr);
    if (force || turn || el.dataset.was !== html) { if (el.dataset.was !== html) { const f = gdFocus(el); el.innerHTML = html; if (f) (el.querySelector(f) || el.querySelector(".gd-next, .gd-back"))?.focus({ preventScroll: true }); } if (turn) GD.open = false; gdFold(GD.open); el.dataset.was = html; if (turn && known) gdTalk(); }
  }
}
/** The words come as they do in a game: letter by letter, once, and the cow's mouth moves with them. */
function gdTalk() {
  const s = document.querySelector("#guide .gd-say"), c = document.getElementById("guide"); if (!s || moCalm()) return;
  const n = Math.min(60, Math.max(12, s.textContent.length));
  s.style.setProperty("--n", n); s.style.setProperty("--t", `${Math.round(n * 13)}ms`); c.classList.remove("talk"); void c.offsetWidth; c.classList.add("talk");
  clearTimeout(gdTalk.t); gdTalk.t = setTimeout(() => c.classList.remove("talk"), n * 13 + 200);
}
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-gdtip]")) { GD.i += 1; gdPaint(true); gdTalk(); gdSay(document.querySelector("#guide .gd-say").textContent); document.querySelector("#guide [data-gdtip]")?.focus(); return; }
  if (e.target.closest?.("[data-gdopen]")) { gdFold(!GD.open); if (GD.open) gdSay(document.querySelector("#guide .gd-say").textContent); return; }
  if (GD.open && !e.target.closest?.("#guide")) gdFold(false);
  if (e.target.closest?.("[data-gdoff]")) { GD.off = true; GD.open = false; lsSet("lc.guide", "off"); gdPaint(true); document.querySelector("#guide [data-gdon]")?.focus(); return; }
  if (e.target.closest?.("[data-gdon]")) { GD.off = false; lsSet("lc.guide", "on"); gdPaint(true); gdTalk(); document.querySelector("#guide .gd-next")?.focus(); return; }
  const s = e.target.closest?.("[data-gdstep]"), t = e.target.closest?.("[data-gdtippage]");
  if (s) { gdWalk(s.dataset.gdstep); return; }
  if (t) { GD.tip += Number(t.dataset.gdtippage); const k = t.dataset.gdtippage; const p = document.querySelector("#home .tr-tip"); if (p) p.outerHTML = trTipHtml(); gdSay(document.querySelector("#home .tr-tip p")?.textContent || ""); document.querySelector(`#home [data-gdtippage="${k}"]`)?.focus(); }
});

document.addEventListener("keydown", (e) => { if (e.key === "Escape" && GD.open) { gdFold(false); document.querySelector("#guide .gd-open")?.focus(); } });

/* ---- Pixels. A picture is rows of letters, each letter a colour; neighbours of one colour become one block. ---- */
const PX = { k: "#111", w: "#fff", p: "#ff9eb8", d: "#d9607f", h: "#ffe9b0", s: "#cfcac0", r: "#ff4d3d", b: "#7cc4ff", y: "#ffd23f", o: "#ff9a3d", g: "#2f9e55" };
function pxRows(rows, y0 = 0) {
  return rows.map((r, y) => [...r.matchAll(/([a-z])\1*/g)].map((m) => `<rect x="${m.index}" y="${y + y0}" width="${m[0].length + .04}" height="1.04" fill="${PX[m[1]]}"/>`).join("")).join("");
}
const COW = {
  body: ["................hh....hh", "................hk....kh", "...kkkkkkkkkkk..kkkkkkkk", "..kwwwwwkkkwwwkkkwwwwwwk", ".kwwwwwkkkkkwwwwkkwwwwkk", "k.kwwwwwkkkwwwwwkkwwwwwk", "k.kwwwwwwwwwwwwwkwwwwwwk", "k.kwkkwwwwwwkkwwkwwwwwwk"],
  jaw: ["..kwkkkwwwwkkkkwkppppppk", "..kwwkkwwwwwkkwwkpdppdpk", "..kwwwwwwwwwwwwwkppppppk", "..kwwwwwwwwwwwwwkkkkkkkk"],
  stand: ["..kwwkkppppkkwwk", "..kwwk.pp.p.kwwk", "..kkkk......kkkk"], step: ["..kwwkkppppkkwwk", ".kwwk..pp.p..kwwk", ".kkkk........kkkk"],
};
/** The cow of the guide: she blinks, her mouth moves when she talks and her legs when she walks. */
let cowOn = { art: "", coat: "" };  // what she wears (60-pasture.js)
const cowRows = (rows, y) => pxRows(rows, y).replaceAll('fill="#fff"', 'class="cw"');
const pxCow = () => `<svg class="px-cow" viewBox="0 0 24 15" shape-rendering="crispEdges" aria-hidden="true" focusable="false"${cowOn.coat ? ` style="--coat:${cowOn.coat}"` : ""}>${cowRows(COW.body)}<g class="eye">${pxRows([".................", "..................k..k"], 5)}</g><g class="jaw">${cowRows(COW.jaw, 8)}</g><g class="l1">${cowRows(COW.stand, 12)}</g><g class="l2">${cowRows(COW.step, 12)}</g>${cowOn.art}</svg>`;

/* ---- The map: five lands along one path, each in the colour of its step (docs/room.md) ----
   Drawn in a world at least 320 by 150 pixels, as wide and high as its box needs, so a pixel is always square: what is
   more goes to the sky and the ground, and the lands share the width. */
const TR_AT = { footage: [36, 98], make: [98, 80], review: [160, 104], post: [222, 80], learn: [284, 96] };
const TR = { W: 320, H: 150 };
const trOx = (k) => Math.round(TR.W / 5 * (k + .5) - (64 * k + 32)), trUp = () => Math.round((TR.H - 150) * .45);
const trAt = (id) => { const [x, y] = TR_AT[id]; return [x + trOx(Object.keys(TR_AT).indexOf(id)), y + trUp()]; };
function trPlace() { document.querySelectorAll("#home .tr-map [data-at]").forEach((el) => { const [x, y] = trAt(el.dataset.at); el.style.setProperty("--x", `${x / TR.W * 100}%`); el.style.setProperty("--y", `${y / TR.H * 100}%`); }); }
function trFit() {
  const box = $("#home .tr-map"), cv = box?.querySelector("canvas"); if (!cv || !box.clientWidth) return;
  const s = Math.min(box.clientWidth / 320, box.clientHeight / 150); TR.W = Math.ceil(box.clientWidth / s); TR.H = Math.ceil(box.clientHeight / s);
  cv.width = TR.W; cv.height = TR.H; trDraw(cv); trPlace();
}
const trSee = new ResizeObserver(trFit);
function trDraw(cv) {
  const g = cv.getContext("2d"), dark = themeDark(), { W, H } = TR, up = trUp(), low = H - 150, r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
  const mix = (a, b, t) => { const n = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = n(a), B = n(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };
  const night = (c) => (dark ? mix(c, "#0b0b1c", .42) : c), round = (c, x, y, d) => { r(c, x + 3, y, d - 6, d); r(c, x, y + 3, d, d - 6); r(c, x + 1, y + 1, d - 2, d - 2); };
  r(dark ? "#14142e" : "#bfe6ff", 0, 0, W, H);
  if (dark) for (let i = 0; i < 60; i++) r(i % 5 ? "#8d8dc4" : "#fff", (i * 73) % W, (i * 37) % (48 + up), 1, 1);
  else for (const [i, [x, y]] of [[20, 14], [112, 7], [190, 20], [272, 10], [66, 34], [236, 42]].entries()) { if (i > 3 && up < 20) continue; const cx = Math.round(x * W / 320), cy = Math.round(y * (1 + up / 60)); r("#fff", cx, cy + 3, 26, 5); r("#fff", cx + 5, cy, 13, 3); r("#e6f6ff", cx + 2, cy + 8, 20, 1); }
  const sx = Math.round(W * .2), sy = 8 + Math.round(up * .3); if (dark) { round("#fff4c2", sx, sy, 16); round("#14142e", sx - 5, sy - 2, 14); } else { round("#ffd23f", sx, sy, 16); r("#ffe58a", sx + 4, sy + 4, 4, 4); }
  const land = [["#6fdc8c", "#4fbf6d"], ["#ff9eb8", "#ec7d9b"], ["#2b2a27", "#191917"], ["#7cc4ff", "#57a8ea"], ["#c0a8ff", "#a287ee"]], lw = W / 5;
  for (let x = 0; x < W; x += 2) {  // hills: the ground steps by whole pixels, and two lands meet in a ragged edge
    const top = Math.round((56 + up + 6 * Math.sin(x / 23) + 4 * Math.sin(x / 9 + 1)) / 2) * 2;
    for (let y = top; y < H; y += 2) { const k = Math.min(4, Math.max(0, Math.floor((x + ((y >> 1) * 5 % 4) - 2 + 4 * Math.sin(y / 11)) / lw))); r(night(y < top + 3 ? mix(land[k][0], "#ffffff", k === 2 ? .12 : .4) : land[k][0]), x, y, 2, 2); }
  }
  for (let i = 0; i < W * H / 520; i++) { const x = (i * 59 + 11) % (W - 3), y = 70 + up + ((i * 31) % (H - 72 - up)), k = Math.min(4, Math.floor(x / lw)); r(night(land[k][1]), x, y, 3, 1); r(night(land[k][1]), x + 1, y - 1, 1, 1); }
  // The path, station to station.
  const at = Object.keys(TR_AT).map(trAt), pts = [[-6, 112 + up], ...at, [W + 8, 108 + up]];
  for (const [c, w] of [[night("#8a7647"), 12], [night("#f1dfb4"), 9]]) for (let i = 1; i < pts.length; i++) { const [ax, ay] = pts[i - 1], [bx, by] = pts[i], n = Math.abs(bx - ax); for (let s = 0; s <= n; s += 1) { const t = s / n, e = t * t * (3 - 2 * t); r(c, Math.round(ax + (bx - ax) * t - w / 2), Math.round(ay + (by - ay) * e - w / 2) + 2, w, w); } }
  const K = "#111", tree = (x, y, a, b) => { r(K, x + 4, y + 12, 4, 6); round(K, x, y, 13); round(night(a), x + 1, y + 1, 11); r(night(b), x + 3, y + 3, 4, 2); r(night(b), x + 3, y + 3, 2, 4); };
  const on = (k, dy, f) => { g.save(); g.translate(trOx(k), dy); f(); g.restore(); };  // a land's things move with it
  // 1 Footage: a meadow, a fence, a camera on its three legs.
  on(0, up, () => { tree(4, 66, "#2f9e55", "#7ff0a0"); r(K, 25, 58, 22, 15); r("#fff", 26, 59, 20, 13); r(K, 47, 61, 6, 9); r("#ffd23f", 48, 62, 4, 7); round(K, 30, 60, 10); round("#7cc4ff", 31, 61, 8); r("#fff", 33, 63, 2, 2); r("#ff4d3d", 42, 61, 2, 2); r(K, 35, 73, 3, 6); r(K, 31, 78, 3, 8); r(K, 39, 78, 3, 8); });
  on(0, low, () => { for (let x = 2; x < 52; x += 9) { r(K, x, 126, 3, 11); r("#fff", x + 1, 127, 1, 9); } r(K, 0, 129, 52, 3); r("#fff", 0, 130, 52, 1); for (const [x, y] of [[14, 118], [46, 120], [20, 142], [40, 143]]) { r("#fff", x, y, 3, 3); r("#ffd23f", x + 1, y + 1, 1, 1); } });
  // 2 Make: a clapperboard as large as a house, and film for a road.
  on(1, up, () => { r(K, 83, 40, 32, 28); r("#fff", 85, 50, 28, 16); r(K, 83, 34, 32, 8); for (let i = 0; i < 4; i++) r("#fff", 86 + i * 8, 36, 4, 4); r("#ffd23f", 88, 53, 10, 10); r(K, 91, 55, 2, 6); r(K, 93, 56, 1, 4); r(K, 94, 57, 1, 2); r(night("#ff9eb8"), 101, 54, 9, 2); r(night("#ff9eb8"), 101, 58, 7, 2); r(night("#ff9eb8"), 101, 62, 9, 2); });
  on(1, low, () => { r(K, 70, 122, 57, 16); for (let i = 0; i < 5; i++) { r(["#ffd23f", "#6fdc8c", "#7cc4ff", "#c0a8ff", "#fff"][i], 72 + i * 11, 126, 9, 8); for (const dx of [1, 6]) { r("#fff", 72 + dx + i * 11, 123, 2, 2); r("#fff", 72 + dx + i * 11, 135, 2, 2); } } });
  // 3 Review: a picture house under the open sky, with its seats.
  on(2, up, () => { r("#000", 138, 46, 46, 32); r("#fff", 140, 48, 42, 27); r("#7cc4ff", 142, 50, 38, 23); r("#6fdc8c", 142, 64, 38, 9); round("#ffd23f", 168, 52, 7); r(K, 150, 60, 11, 7); r("#fff", 152, 61, 5, 4); r(K, 159, 57, 6, 6); r("#ff9eb8", 160, 61, 4, 2); r(K, 151, 67, 2, 3); r(K, 158, 67, 2, 3); r("#000", 146, 78, 3, 8); r("#000", 173, 78, 3, 8); });
  on(2, low, () => { for (let y = 0; y < 2; y++) for (let i = 0; i < 5; i++) { r("#000", 131 + i * 11 + y * 4, 122 + y * 12, 9, 10); r("#e0475f", 132 + i * 11 + y * 4, 123 + y * 12, 7, 6); r("#ff8a9b", 133 + i * 11 + y * 4, 124 + y * 12, 3, 1); } });
  // 4 Post: a letter box on the shore, letters in the air.
  const letter = (x, y) => { r(K, x, y, 15, 10); r("#fff", x + 1, y + 1, 13, 8); for (const [i, h] of [2, 3, 4, 5, 4, 3, 2].entries()) r(K, x + 4 + i, y + h - 1, 1, 1); r("#ff4d3d", x + 11, y + 6, 2, 2); };
  on(3, up, () => { round(K, 213, 40, 19); r(K, 213, 50, 19, 14); round("#ff4d3d", 214, 41, 17); r("#ff4d3d", 214, 48, 17, 13); r("#ff8a7e", 217, 44, 5, 2); r(K, 217, 49, 11, 3); r("#ffd23f", 214, 56, 17, 3); r(K, 219, 64, 7, 7); letter(240, 32); letter(192, 26); letter(238, 56); });
  on(3, low, () => { for (const [x, y] of [[200, 122], [232, 114], [214, 138], [240, 133]]) { r("#fff", x, y, 8, 1); r("#fff", x + 8, y + 1, 4, 1); r("#fff", x - 3, y + 1, 3, 1); } r(K, 218, 126, 16, 5); r("#ff4d3d", 219, 127, 14, 3); r(K, 225, 116, 1, 10); r("#fff", 226, 117, 6, 7); });
  // 5 Learn: a hill with a glass to look through, and bars that grow like trees.
  on(4, up, () => { r(K, 270, 50, 28, 20); r("#fff", 271, 52, 26, 17); round(K, 273, 38, 22); r(night("#c0a8ff"), 276, 40, 16, 11); r(night("#e2d6ff"), 278, 42, 5, 3); r(K, 288, 34, 15, 8); r("#ffd23f", 289, 35, 11, 6); r("#7cc4ff", 301, 35, 2, 6); r(K, 270, 50, 28, 2); r(K, 280, 59, 8, 10); r("#ffd23f", 286, 64, 1, 1); });
  on(4, low, () => { for (const [i, h] of [6, 10, 9, 15, 20].entries()) { r(K, 262 + i * 11, 144 - h, 9, h + 2); r(["#ff9eb8", "#7cc4ff", "#6fdc8c", "#fff", "#ffd23f"][i], 263 + i * 11, 145 - h, 7, h); } });
}
function trTips() { const T = GD.v.tips.filter((t) => t.step === GD.step), N = GD.v.now.filter((x) => ctSec(x.page) === GD.step); return [...N.map((x) => ({ ...x, kind: "now" })), ...T.map((t) => ({ ...t, kind: t.for }))]; }
function trTipHtml() {
  const T = trTips(); if (!T.length) return `<div class="tr-tip"></div>`;
  const i = ((GD.tip % T.length) + T.length) % T.length, t = T[i];
  return `<div class="tr-tip k-${t.kind}"><b>${esc(tr(`gd.k.${t.kind}`))}</b><p>${esc(gdT(t))}</p><footer>${t.source ? `<a href="${escUrl(t.source.url)}" target="_blank" rel="noopener">${esc(tr("gd.src", { n: gdT(t.source, "name") }))}</a>` : t.kind === "now" ? `<span>${esc(tr("gd.yours"))}</span>` : `<span>${esc(tr("gd.own"))}</span>`}
    ${T.length > 1 ? `<span class="tr-pg"><button type="button" data-gdtippage="-1" aria-label="${esc(tr("gd.prevtip"))}">${ico("chev-l", "sm")}</button>${i + 1} / ${T.length}<button type="button" data-gdtippage="1" aria-label="${esc(tr("gd.more"))}">${ico("chev-r", "sm")}</button></span>` : ""}</footer></div>`;
}
function trPanel() {
  const s = GD.v.steps.find((x) => x.id === GD.step), t = gdT(s), i = GD.v.steps.indexOf(s);
  return `<section class="tr-panel s-${s.id}" aria-labelledby="trH"><h2 id="trH"><i>${i + 1}</i>${esc(t.goal)}</h2>${s.skip ? `<p class="tr-skip">${esc(tr("ct.f.made"))}</p>` : ""}
    <ol>${t.do.map((d) => `<li>${esc(d)}</li>`).join("")}</ol>${rdWay(s.id)}${trTipHtml()}<p class="tr-go">${gdFilm(GD.v.films?.steps[s.id], "tr-film")}${ctKey(ctHref(s.go), { footage: "plus", make: "clapper", review: "eye", post: "cal", learn: "wave" }[s.id], tr(`gd.go.${s.id}`))}</p></section>`;
}
/** The map itself; Today shows it too, to a project that has nothing yet. */
function trMapHtml() {
  if (!GD.v || GD.v.old) return `<div class="tr-map"></div>`;
  GD.step ||= gdHere();
  return `<div class="tr-map"><canvas aria-hidden="true"></canvas>
      <ol>${GD.v.steps.map((s, i) => `<li data-at="${s.id}"><button type="button" class="tr-st s-${s.id}${s.done ? " done" : ""}${s.here ? " here" : ""}${s.skip ? " skip" : ""}" data-gdstep="${s.id}" aria-pressed="${s.id === GD.step}" aria-label="${esc(`${i + 1}. ${tr(`nav.${s.id}`)}${s.n ? `, ${ctNum(s.n)}` : ""}${s.done ? `, ${tr("gd.done")}` : ""}${s.here ? `, ${tr("gd.here")}` : ""}`)}"><i>${s.done ? ico("check") : i + 1}</i><span>${esc(tr(`nav.${s.id}`))}${s.n ? ` <b>${ctNum(s.n)}</b>` : ""}</span></button></li>`).join("")}</ol>
      <div class="tr-cow" data-at="${GD.step}">${pxCow()}</div></div>`;
}
/** Once the map is on the page: draw it as large as its box, and again when that changes. */
function trShow() { trSee.disconnect(); const m = $("#home .tr-map"); if (m) { trFit(); trSee.observe(m); } }
function renderGuide() {
  const head = `<div class="pagehead">${crumbs([tr("nav.guide")])}</div>`;
  if (!GD.v || GD.v.old) { gdLoad(); $("#home").innerHTML = head + loadingHtml(tr("nav.guide")); return; }
  $("#home").innerHTML = `${head}<div class="tr">${trMapHtml()}${trPanel()}</div>`;
  trShow();
}
/** She walks to the step you point at; the panel says what to do there. */
function gdWalk(id) {
  if (id === GD.step) { if (page !== "guide") location.hash = "#/guide"; return; }
  const c = $("#home .tr-cow"), back = TR_AT[id][0] < TR_AT[GD.step][0]; GD.step = id; GD.picked = true; GD.tip = 0;
  document.querySelectorAll("#home .tr-st").forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.gdstep === id)));
  c.classList.toggle("back", back); c.classList.add("walk"); c.dataset.at = id; trPlace();
  clearTimeout(gdWalk.t); gdWalk.t = setTimeout(() => c.classList.remove("walk", "back"), 900);
  const p = $("#home .tr-panel"); if (p) { p.outerHTML = trPanel(); gdSay(document.querySelector("#trH").textContent); } else setTimeout(() => { location.hash = "#/guide"; }, moCalm() ? 0 : 900);  // on Today: she walks there, then the way opens
}

Object.assign(I18N.en, {
  "nav.guide": "The way", "gd.label": "The guide", "gd.more": "Another tip", "gd.ask": "Ask me", "gd.film": "Watch how", "gd.prevtip": "The tip before", "gd.ways": "Where to go from here", "gd.next": "Next", "gd.off": "Hide the tips", "gd.on": "Tips",
  "gd.k.now": "Now:", "gd.k.video": "Better videos:", "gd.k.reach": "More viewers:", "gd.src": "From {n}", "gd.own": "Lazycow's own advice", "gd.yours": "From this project", "gd.here": "You are here", "gd.done": "done", "gd.open": "Read all of it, and more tips", "gd.fold": "Show less",
  "gd.go.footage": "Add videos", "gd.go.make": "Make a video", "gd.go.review": "Open Review", "gd.go.post": "Open Post", "gd.go.learn": "See results",
});
Object.assign(I18N.ja, {
  "nav.guide": "道のり", "gd.label": "案内", "gd.more": "別のヒント", "gd.ask": "聞く", "gd.film": "動画で見る", "gd.prevtip": "前のヒント", "gd.ways": "ここから行ける所", "gd.next": "次へ", "gd.off": "ヒントを隠す", "gd.on": "ヒント",
  "gd.k.now": "いま：", "gd.k.video": "動画を良く：", "gd.k.reach": "もっと届ける：", "gd.src": "出典：{n}", "gd.own": "Lazycowからの助言", "gd.yours": "このプロジェクトの数字から", "gd.here": "いまここ", "gd.done": "済み", "gd.open": "全部読む・ほかのヒント", "gd.fold": "閉じる",
  "gd.go.footage": "動画を追加", "gd.go.make": "動画を作る", "gd.go.review": "確認を開く", "gd.go.post": "投稿を開く", "gd.go.learn": "結果を見る",
});
// The words above came after the page was named: its name once more (a screen reader heard "gd.label").
document.querySelectorAll('[data-tl="gd.label"]').forEach((el) => el.setAttribute("aria-label", tr("gd.label")));
