/* ---------- The pasture (docs/pasture.md) ----------
   The owner, 26 Dec 2026: "gamify the console to push users along to do more footage and create reels and posting, so it
   would be more interactive and fun to use".
   Three small goals a week, a pasture that grows from what is really there, a day to film next, and things the cow can
   wear. The numbers and the rules are GET /api/game (server/game.mjs): weeks and not days, nothing is ever lost, a yes in
   Review earns nothing, no points and no promises. The looks are css/29-pasture.css; the pixels are those of 58-guide.js. */
const GM = { v: null, asking: false, tab: "week", s: 4, W: 320, H: 150, spot: null, what: null };
Object.assign(PX, { n: "#8a5a2b", c: "#d08b52", v: "#c0a8ff", l: "#ffd9e6", t: "#3aa6a0" });
async function gmLoad() {
  if (GM.asking || document.hidden) return;
  GM.asking = true;
  try { GM.err = ""; gmTake(await api("/api/game")); } catch (e) { GM.err = e.message; if (!GM.v && atHome() && page === "pasture") renderHome(true); }
  GM.asking = false;
}
/** A new answer: the cow is dressed, the pages that show it are drawn again, and what is new is cheered once. */
function gmTake(v) {
  const was = JSON.stringify({ ...GM.v, at: 0 }), wore = JSON.stringify(GM.v?.wear); GM.v = v; gmDress();
  if (was === JSON.stringify({ ...v, at: 0 })) return;
  gdPaint(wore !== JSON.stringify(v.wear));
  if (atHome() && page === "pasture") renderHome(true); else if (atHome() && page === "home" && document.querySelector("#home .rp")) { const el = document.querySelector("#home .rp > .jp"); if (el) el.outerHTML = lpaStripHtml(); }
  if (!v.known) return;
  if (v.first) post("/api/game", { seen: true }).catch(() => {});  // what was there before the pasture opened is not cheered
  else if (v.on && v.fresh.length) gmCheer(v);
}
async function gmSave(change, said) {
  try { gmTake(await post("/api/game", change)); if (said) toast(`${ico("check", "sm")} ${esc(said)}`, 4000); return true; }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); return false; }
}
const gmT = (x) => x[lang === "ja" ? "ja" : "en"];

/* ---- Things to wear, drawn over the cow; `at` is the row of the first line ---- */
const WEAR = {
  straw: [-3, ["..................yyyy..", ".................yyyyyy.", ".................rrrrrr.", "..............yyyyyyyyyyyy", "...............oooooooooo"]],
  beret: [-2, ["...................k....", ".................rrrrr..", "...............rrrrrrrrr", "................rrrrrrr."]],
  headphones: [-1, ["................bbbbbbbb", "...............bb......bb", "...............b........b", "..............kk........kk", "..............rr........rr", "..............rr........rr", "..............kk........kk"]],
  party: [-5, ["...................rr...", "...................yy...", "..................bbbb..", "..................pppp..", ".................bbbbbb.", ".................pppppp.", "................bbbbbbbb"]],
  flowers: [0, [".................p..y..p", "................pypyrypyp", "................gpggyggpg"]],
  shades: [4, ["................kkkkkkkk", "................kbbkkbbk", ".................kk..kk."]],
  crown: [-3, ["................y..yy..y", "................yy.yy.yy", "................yyyyyyyy", "................yryybyyr", "................oooooooo"]],
  bell: [11, ["...............rrrrrrrrr", "..................yyyy..", ".................yyyyyy.", ".................oooooo.", "...................kk..."]],
  scarf: [11, ["..............rrrrrrrrrr", "..............rrrrrrrrr.", "...............rr.rr....", "...............rr.rr....", "...............dd.dd...."]],
  camera: [11, ["................k......k", "...............kkkkkkkkk", "...............ksskkkkrk", "...............kkkkbbkkk", "...............kkkkkkkkk"]],
};
const COAT = { brown: "#d9965b", pink: "#ffb3cf", sky: "#a9dcff", gold: "#ffd23f" };
function gmDress() {
  const w = GM.v?.wear || {};
  cowOn = { art: ["neck", "hat"].map((k) => WEAR[w[k]]).filter(Boolean).map(([y, rows]) => pxRows(rows, y)).join(""), coat: COAT[w.coat] || "" };
}
/** One thing by itself, for the box of things to wear. */
function gmThing(x) {
  if (x.on === "coat") return `<svg viewBox="0 0 24 15" shape-rendering="crispEdges" aria-hidden="true">${pxRows(COW.body).replaceAll('fill="#fff"', `fill="${COAT[x.id]}"`)}${pxRows(COW.jaw, 8).replaceAll('fill="#fff"', `fill="${COAT[x.id]}"`)}${pxRows(COW.stand, 12).replaceAll('fill="#fff"', `fill="${COAT[x.id]}"`)}</svg>`;
  const [, rows] = WEAR[x.id], x0 = Math.min(...rows.map((r) => r.search(/[a-z]/)).filter((i) => i >= 0)), x1 = Math.max(...rows.map((r) => r.length));
  return `<svg viewBox="${x0} 0 ${x1 - x0} ${rows.length}" shape-rendering="crispEdges" aria-hidden="true">${pxRows(rows)}</svg>`;
}

/* ---- Friends, and where they stand in the grass ---- */
const PALS = {
  hen: { at: [46, 116], rows: ["....rr..", "k..kwwk.", "kk.kwkyy", "kwkkwwk.", "kwwwwwk.", ".kwwwk..", "..o.o..."] },
  dog: { at: [262, 112], rows: ["........kkk.", "k......kcnck", "kk.....kckcck", ".kkkkkkkccck", ".kccccccckk.", ".kccccccck..", ".kckkkkkck..", ".kk....kkk.."] },
  calf: { at: [226, 139], rows: ["..........h.h.", "..kkkkkkkkkkkk", ".kwwkkwwwkwkwk", "k.kwkkwwwkwwwk", "k.kwwwwwwkpppk", "..kwwwkwwkkkk.", "..kwkkkkwk....", "..kkk..kkk...."] },
  sheep: { at: [290, 134], rows: ["..kkkkkk....", ".kwwwwwwkkk.", "kwwwswwwkssk", "kwswwwswkksk", "kwwwwwwwkssk", ".kwwwwwwwkk.", "..kkkkkkk...", "..kk..kk...."] },
  duck: { at: [108, 126], rows: ["....kkk..", "...kyyyk.", "...kykyoo", "k..kyyyk.", "kykkyyk..", "kyyyyyk..", ".kyyyk...", "..kkk...."] },
  cat: { at: [152, 108], rows: ["......o..o.", "o.....oooo.", "o.....okok.", "oo....oopo.", ".ooooooooo.", ".oooooooo..", ".oo.o.o.oo.", ".o..o.o..o."] },
};
const gmPal = (id, extra = "") => `<svg ${extra} viewBox="0 0 ${Math.max(...PALS[id].rows.map((r) => r.length))} ${PALS[id].rows.length}" shape-rendering="crispEdges" aria-hidden="true" style="--pw:${Math.max(...PALS[id].rows.map((r) => r.length))};--ph:${PALS[id].rows.length}">${pxRows(PALS[id].rows)}</svg>`;

/* ---- The pasture, drawn from the numbers: a clip is a flower, a video builds the barn, a post is a letter in the air, a
   week with something done is a tree. In a world at least 320 by 150 pixels, so a pixel is always square. ---- */
const gmGrow = (n, plain, most) => (n <= plain ? n : Math.min(most, plain + Math.round(plain * 1.2 * Math.log2(n / plain))));
const gmAny = (i, k) => { const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return v - Math.floor(v); };  // looks thrown about, and is the same at every drawing
function gmFit() {
  const box = $("#home .gm-scene"), cv = box?.querySelector("canvas"); if (!cv || !box.clientWidth) return;
  const s = Math.min(box.clientWidth / 320, box.clientHeight / 150); GM.s = s; GM.W = Math.ceil(box.clientWidth / s); GM.H = Math.ceil(box.clientHeight / s);
  cv.width = GM.W; cv.height = GM.H; box.style.setProperty("--s", `${s}px`); gmDraw(cv); gmPlace();
}
const gmSee = new ResizeObserver(gmFit);
new MutationObserver(() => { trFit(); gmFit(); }).observe(document.documentElement, { attributeFilter: ["data-theme"] });  // day and night
/** A point of the 320 by 150 world in the box as it is now: x is spread over the width, y counts from the bottom. */
const gmAt = ([x, y]) => [x / 320 * GM.W, GM.H - (150 - y)];
function gmPlace() {
  const bar = $("#home .gm-year"), low = bar ? bar.offsetTop - 6 : Infinity, end = bar ? bar.offsetLeft + bar.offsetWidth + 30 : 0;  // nobody stands behind the line of weeks
  document.querySelectorAll("#home .gm-scene [data-spot]").forEach((el) => { const [x, y] = gmAt(el.dataset.spot.split(",").map(Number)), left = x * GM.s, top = y * GM.s; el.style.left = `${left}px`; el.style.top = `${left < end ? Math.min(top, low) : top}px`; });
}
function gmDraw(cv) {
  const g = cv.getContext("2d"), dark = themeDark(), { W, H } = GM, T = GM.v.totals, K = "#111", r = (c, x, y, w, h) => { g.fillStyle = c; g.fillRect(Math.round(x), Math.round(y), w, h); };
  const mix = (a, b, t) => { const n = (s) => [1, 3, 5].map((i) => parseInt(s.slice(i, i + 2), 16)), A = n(a), B = n(b); return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("")}`; };
  const c = (x) => (dark ? mix(x, "#0b0b1c", .42) : x), round = (col, x, y, d) => { r(col, x + 3, y, d - 6, d); r(col, x, y + 3, d, d - 6); r(col, x + 1, y + 1, d - 2, d - 2); };
  const low = H - 150, hill = 74 + low;  // everything on the ground hangs from the bottom; what is more goes to the sky
  r(dark ? "#14142e" : "#8fd6ff", 0, 0, W, H); if (!dark) { r("#a9e0ff", 0, hill * .45, W, H); r("#c9ecff", 0, hill * .72, W, H); }
  if (dark) for (let i = 0; i < 90; i++) r(i % 5 ? "#8d8dc4" : "#fff", (i * 73) % W, (i * 37) % Math.max(20, hill - 8), 1, 1);
  else for (const [x, y] of [[.06, .2], [.3, .1], [.55, .3], [.74, .12], [.93, .36]]) { const cx = x * W, cy = 6 + y * hill * .8; r("#fff", cx, cy + 3, 30, 6); r("#fff", cx + 6, cy, 15, 3); r("#e6f6ff", cx + 2, cy + 9, 24, 1); }
  const sx = W * .86, sy = 10 + low * .25; if (dark) { round("#fff4c2", sx, sy, 20); round("#14142e", sx - 6, sy - 2, 17); } else { round("#ffd23f", sx, sy, 20); r("#ffe58a", sx + 5, sy + 5, 5, 5); }
  for (let x = 0; x < W; x += 2) {  // far hills, near hills, the meadow
    const a = Math.round((hill - 18 + 12 * Math.sin(x / 41 + 1) + 5 * Math.sin(x / 13)) / 2) * 2, b = Math.round((hill + 4 * Math.sin(x / 29) + 2 * Math.sin(x / 8)) / 2) * 2;
    r(c("#86cfae"), x, a, 2, H); r(c("#a5e0c2"), x, a, 2, 2); r(c("#6fdc8c"), x, b, 2, H); r(c("#a6f0b8"), x, b, 2, 3);
  }
  for (let i = 0; i < W / 3; i++) { const x = (i * 59 + 11) % (W - 3), y = hill + 8 + ((i * 31) % (H - hill - 12)); r(c("#4fbf6d"), x, y, 3, 1); r(c("#4fbf6d"), x + 1, y - 1, 1, 1); }
  const X = (x) => x / 320 * W, Y = (y) => y + low;
  // A tree for every week with something done: the first ones far apart along the hill, later ones between them.
  const tree = (x, y, k) => { const [a, b] = [["#2f9e55", "#7ff0a0"], ["#ff9eb8", "#ffd9e6"], ["#ff9a3d", "#ffd23f"], ["#3aa6a0", "#8fe6df"]][k % 4]; r(K, x + 5, y + 13, 4, 7); r(c("#8a5a2b"), x + 6, y + 13, 2, 6); round(K, x, y, 14); round(c(a), x + 1, y + 1, 12); r(c(b), x + 3, y + 3, 4, 2); r(c(b), x + 3, y + 3, 2, 4); };
  for (let i = 0, n = Math.min(26, T.weeks); i < n; i++) { const x = ((i * .618 + .52) % 1); if (x * 320 > 14 && x * 320 < 92) continue; tree(X(x * 306), Y(56 + (i * 7) % 9), i); }
  // The barn: a sign on an empty plot, then a shed, a barn, a silo, a windmill.
  const m = T.made, bx = X(18), by = Y(48);
  if (!m) { r(K, bx + 20, by + 26, 3, 20); r(K, bx + 8, by + 14, 28, 14); r("#fff", bx + 9, by + 15, 26, 12); for (const [i, w] of [16, 20, 12].entries()) r("#cfcac0", bx + 12, by + 17 + i * 3, w, 1); }
  else {
    const big = m >= 10, w = big ? 46 : 28, h = big ? 26 : 18, x = bx, y = by + 46 - h;
    if (m >= 250) { const mx = x + w + 24, my = y - 12; r(K, mx, my, 10, 46); r(c("#ffffff"), mx + 1, my + 1, 8, 44); r(K, mx + 3, my + 34, 4, 11); for (const [dx, dy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) for (let i = 2; i < 15; i += 2) { r(K, mx + 4 + dx * i, my + 4 + dy * i, 3, 3); r(c("#ff4d3d"), mx + 4 + dx * i + (dx > 0 ? 1 : 0), my + 4 + dy * i, 2, 2); } r(c("#ffd23f"), mx + 3, my + 3, 4, 4); }
    if (m >= 50) { r(K, x + w + 1, y - 10, 15, 36 + 0); r(c("#cfcac0"), x + w + 2, y - 9, 13, 34); for (let i = 0; i < 4; i++) r(c("#a8a398"), x + w + 2, y - 3 + i * 7, 13, 1); round(K, x + w + 1, y - 16, 15); round(c("#ff9eb8"), x + w + 2, y - 15, 13); r(c("#cfcac0"), x + w + 2, y - 7, 13, 5); }
    for (let i = 0; i < h * .62; i += 2) { const k = Math.min(w / 2 + 2, 6 + i * (w / 2 - 2) / (h * .62) + 2); r(K, x + w / 2 - k, y - h * .62 + i, 2 * k, 3); r(c("#8a5a2b"), x + w / 2 - k + 2, y - h * .62 + i + 1, 2 * k - 4, 2); }
    r(K, x, y, w, h); r(c("#ff4d3d"), x + 1, y, w - 2, h - 1); for (let i = 5; i < w - 2; i += 6) r(c("#d93a2c"), x + i, y, 1, h - 1);
    const dw = big ? 18 : 12, dx = x + (w - dw) / 2, dh = big ? 17 : 13; r("#fff", dx - 1, y + h - dh - 1, dw + 2, dh); r(K, dx, y + h - dh, dw, dh); r(c("#ffd23f"), dx + 2, y + h - dh + 2, dw - 4, dh - 2); r("#fff", dx + dw / 2 - 1, y + h - dh, 2, dh);  // the light is on
    if (big) { r(K, x + w / 2 - 4, y - 9, 8, 7); r("#7cc4ff", x + w / 2 - 3, y - 8, 6, 5); r(K, x + w / 2 - 1, y - 8, 1, 5); }
  }
  // Letters fly off with the posts that went out.
  const letters = gmGrow(T.out, 6, 18), sky = Math.max(18, hill - 46);
  for (let i = 0; i < letters; i++) { const x = X(70 + (i % 6) * 38 + gmAny(i, 1) * 18), y = 22 + (Math.floor(i / 6) + gmAny(i, 2) * .7) * sky / 3.4, up = i % 2; if (x > sx - 18 && y < sy + 22) continue; r(K, x, y, 11, 8); r("#fff", x + 1, y + 1, 9, 6); for (const [k, d] of [1, 2, 3, 2, 1].entries()) r(K, x + 3 + k, y + d, 1, 1); r(K, x - 5, y + (up ? -1 : 3), 5, 1); r("#fff", x - 5, y + (up ? 0 : 2), 5, 1); r(K, x + 11, y + (up ? -1 : 3), 5, 1); r("#fff", x + 11, y + (up ? 0 : 2), 5, 1); }
  // A pond for the duck, and a flower for every clip while there are few; later more and more of the meadow is in bloom.
  const px = X(88), py = Y(121); if (GM.v.friends.find((x) => x.id === "duck")?.have) { r(K, px - 2, py, 44, 11); r(K, px + 3, py - 2, 34, 15); r(c("#7cc4ff"), px, py + 1, 40, 9); r(c("#7cc4ff"), px + 4, py - 1, 32, 13); r("#fff", px + 6, py + 2, 8, 1); r("#fff", px + 27, py + 8, 7, 1); }
  const bloom = gmGrow(T.clips, 60, 420), cols = ["#fff", "#ff9eb8", "#ffd23f", "#c0a8ff", "#ff4d3d"];
  for (let i = 0; i < bloom; i++) { const x = Math.round(gmAny(i, 3) * (W - 6)), y = Math.round(hill + 12 + gmAny(i, 4) ** .8 * (H - hill - 18)); if (x < bx + 90 && x > bx - 4 && y < by + 47) continue; if (Math.abs(x - px - 20) < 26 && Math.abs(y - py - 5) < 11) continue; const f = cols[(i * 7) % 5]; r(c("#2f9e55"), x + 1, y + 2, 1, 3); r(f, x, y, 3, 3); r(f === "#ffd23f" ? "#ff9a3d" : "#ffd23f", x + 1, y + 1, 1, 1); }
}

/* ---- The page ---- */
const GM_ICON = { film: "camera", make: "clapper", post: "send" }, GM_SEC = { film: "footage", make: "make", post: "post" };
/** As many boxes as the goal is large, filled one by one; a large goal is a bar. */
const gmBar = (g) => (g.of <= 10 ? `<span class="gm-bar" aria-hidden="true">${Array.from({ length: g.of }, (_, i) => `<i class="${i < g.n ? "on" : ""}"></i>`).join("")}</span>` : `<span class="gm-bar long" aria-hidden="true"><i class="on" style="width:${Math.min(100, g.n / g.of * 100)}%"></i></span>`);
const gmCount = (g) => (g.n > g.of ? ctNum(g.n) : tr("gm.of", { n: ctNum(g.n), of: ctNum(g.of) }));
const gmPic = { clips: [".ppp.", "ppypp", "pyyyp", "ppypp", ".ppp.", "..g..", ".gg.."], made: ["...n...", "..nnn..", ".nnnnn.", "rrrrrrr", "rrkkkrr", "rrkkkrr", "rrkkkrr"], out: ["kkkkkkkkk", "kwkwwwkwk", "kwwkwkwwk", "kwwwkwwwk", "kwwwwwwwk", "kkkkkkkkk"], weeks: ["..ggg..", ".ggggg.", "ggggggg", "ggggggg", ".ggggg.", "...n...", "...n..."] };
const gmWeekSay = (w) => { const d = new Date(`${w.start}T00:00:00Z`).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short", timeZone: "UTC" }), did = [["clips", w.clips], ["made", w.made], ["out", w.out]].filter(([, n]) => n).map(([k, n]) => ctOne(`gm.w.${k}`, n)); return `${tr("gm.weekof", { d })}: ${did.join(", ") || tr("gm.rest")}`; };
const gmWeeks = () => `<ol class="gm-weeks" aria-label="${esc(tr("gm.weeks", { n: GM.v.busy }))}">${GM.v.weeks.map((w, i) => `<li data-k="${w.kinds}" class="${i === 11 ? "now" : ""}" title="${esc(gmWeekSay(w))}"><span class="sr-only">${esc(gmWeekSay(w))}</span></li>`).join("")}</ol>`;
function gmGoalHtml(g) {
  const t = gmT(g), size = (d) => `<button type="button" data-gmsize="${g.id}" data-n="${g.of + d}" ${g.of + d < 1 || g.of + d > g.max ? "disabled" : ""} aria-label="${esc(tr(d < 0 ? "gm.less" : "gm.more", { g: t.title }))}">${d < 0 ? "−" : "+"}</button>`;
  return `<li class="gm-goal s-${GM_SEC[g.id]}${g.done ? " done" : ""}"><i class="gm-ico" aria-hidden="true">${ico(g.done ? "check" : GM_ICON[g.id])}</i><b>${esc(t.title)}</b><span class="gm-size">${size(-1)}${size(1)}</span>
    ${gmBar(g)}<span class="gm-n">${esc(gmCount(g))}</span><a href="${ctHref(g.id === "film" && !GM.v.totals.clips ? "footage/sources" : g.page)}">${esc(tr(`gm.go.${g.id}`))}</a></li>`;
}
function gmWeekPanel() {
  const v = GM.v;
  return `<ol class="gm-goals">${v.goals.map(gmGoalHtml).join("")}</ol><p class="gm-line">${esc(v.all ? tr("gm.alldone") : v.week.left === 1 ? tr("gm.left1") : tr("gm.left", { n: v.week.left }))}</p>
    ${v.plan && v.plan.state !== "done" ? "" : `<p class="tr-go"><button type="button" class="btn rp-key" data-gmtab="plan" data-kind="open">${ico("cal")}${esc(tr("gm.pickday"))}</button></p>`}`;
}
const gmDay = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });
/** What to film: the first scenes that What to film asks for. */
const gmIdeas = () => (overview.filmNext || []).slice(0, 3).map((g) => (lang === "ja" && g.needJa) || g.need || g.title).filter(Boolean);
function gmPlanPanel() {
  const p = GM.v.plan, today = wallOf(Date.now()).slice(0, 10), next = Array.from({ length: 7 }, (_, i) => new Date(Date.parse(`${today}T00:00:00Z`) + i * 864e5).toISOString().slice(0, 10));
  if (p && !GM.edit) {
    return `<div class="gm-ticket st-${p.state}"><small>${esc(tr(`gm.p.${p.state}`))}</small><b>${esc(gmDay(p.day))}, ${esc(p.time)}</b><span>${esc(p.what || tr("gm.p.any"))}</span></div>
      <div class="gm-acts">${p.state === "ahead" || p.state === "today" ? `<a class="btn" href="/api/game/plan.ics?lang=${lang}" download data-kind="send">${ico("cal", "sm")}${esc(tr("gm.ics"))}</a><a class="btn" href="#/keys/general" data-kind="open">${ico("bell", "sm")}${esc(tr("gm.alert"))}</a>` : ""}
      <button type="button" class="btn" data-gmedit="1" data-kind="do">${ico("edit", "sm")}${esc(tr(p.state === "passed" || p.state === "done" ? "gm.again" : "gm.change"))}</button><button type="button" class="btn" data-gmnoplan="1" data-kind="drop">${ico("x", "sm")}${esc(tr("gm.away"))}</button></div>`;
  }
  const at = p && p.day >= today ? p : { day: next[1], time: p?.time || "10:00", what: p?.what || "" };
  GM.day ||= at.day; GM.time ||= at.time; GM.what ??= at.what;
  return `<form class="gm-form" id="gmForm"><fieldset><legend>${esc(tr("gm.f.day"))}</legend><div class="gm-days">${next.map((d) => `<button type="button" data-gmday="${d}" aria-pressed="${d === GM.day}">${esc(gmDay(d))}</button>`).join("")}<input type="date" id="gmDate" required min="${today}" value="${GM.day}" aria-label="${esc(tr("gm.f.other"))}"></div></fieldset>
    <label>${esc(tr("gm.f.time"))}<input type="time" id="gmTime" value="${esc(GM.time)}" required></label>
    <label>${esc(tr("gm.f.what"))}<input type="text" id="gmWhat" maxlength="120" value="${esc(GM.what)}" placeholder="${esc(tr("gm.f.ph"))}"></label>${gmIdeas().length ? `<div class="gm-ideas">${gmIdeas().map((t) => `<button type="button" data-gmidea="${esc(t)}">${esc(t)}</button>`).join("")}</div>` : ""}
    <p class="tr-go"><button type="submit" class="btn rp-key" data-kind="do">${ico("check")}${esc(tr("gm.f.set"))}</button></p></form>`;
}
function gmWearPanel() {
  const v = GM.v, need = (x) => ctOne(`gm.w.${x.need.of}`, x.need.n);
  const tile = (x) => { const on = v.wear[x.on] === x.id; return `<li><button type="button" class="gm-thing${on ? " on" : ""}" data-gmwear="${x.id}" data-on="${x.on}" ${x.have ? `aria-pressed="${on}"` : "disabled"} title="${esc(x.have ? gmT(x) : `${gmT(x)}: ${need(x)} (${ctNum(x.now)})`)}">${gmThing(x)}<span>${esc(x.have ? gmT(x) : need(x))}</span></button></li>`; };
  return `<ul class="gm-box">${v.items.map(tile).join("")}</ul>`;
}
const GM_TABS = [["week", "gm.t.week"], ["plan", "gm.t.plan"], ["wear", "gm.t.wear"]];
const gmPanel = () => `<section class="gm-panel" aria-label="${esc(tr("nav.pasture"))}"><div class="gm-tabs" role="tablist">${GM_TABS.map(([id, k]) => `<button type="button" role="tab" id="gmt-${id}" data-gmtab="${id}" aria-selected="${GM.tab === id}" aria-controls="gmPane" tabindex="${GM.tab === id ? 0 : -1}">${esc(tr(k))}</button>`).join("")}</div>
  <div class="gm-pane" id="gmPane" role="tabpanel" aria-labelledby="gmt-${GM.tab}">${{ week: gmWeekPanel, plan: gmPlanPanel, wear: gmWearPanel }[GM.tab]()}</div>
  <label class="switch gm-on"><input type="checkbox" data-gmon="1" ${GM.v.on ? "checked" : ""}><span>${esc(tr("gm.on"))}</span></label></section>`;
/** What each thing in the picture stands for, with its number and the next one worth a mark. */
const gmKeys = () => `<ul class="gm-keys">${GM.v.ladder.map((x) => `<li class="of-${x.of}" title="${esc(`${tr(`gm.s.${x.of}`)}${x.next ? ` ${tr("gm.next", { n: ctNum(x.next) })}` : ""}`)}"><svg viewBox="0 0 ${gmPic[x.of][0].length} ${gmPic[x.of].length}" shape-rendering="crispEdges" aria-hidden="true">${pxRows(gmPic[x.of])}</svg><b>${ctNum(x.n)}</b> ${esc(tr(`gm.${x.n === 1 ? "l1" : "l"}.${x.of}`))}<span class="sr-only">. ${esc(tr(`gm.s.${x.of}`))}</span></li>`).join("")}</ul>`;
function renderPasture() {
  const head = `<div class="pagehead">${crumbs([tr("nav.pasture")])}</div>`, v = GM.v;
  if (!v) { if (!GM.err) gmLoad(); $("#home").innerHTML = head + (GM.err ? loadFailHtml(tr("nav.pasture"), GM.err, "game") : loadingHtml(tr("nav.pasture"))); return; }
  const f = document.activeElement?.closest?.("#home .gm") && ["gmtab", "gmsize", "gmwear", "gmday"].map((k) => document.activeElement.dataset[k] && `[data-${k}="${document.activeElement.dataset[k]}"]${k === "gmsize" ? (document.activeElement.nextElementSibling ? ":first-child" : ":last-child") : ""}`).find(Boolean);
  const T = v.totals, none = !T.clips && !T.made && !T.out, say = none ? tr("gm.hello0") : v.first || !lsGet("lc.pasture") ? tr("gm.hello") : v.say && !["film", "make", "post"].includes(v.say.id) ? gmT(v.say) : "";
  const at = GM.spot || [188, 124];
  $("#home").innerHTML = `${head}<div class="gm"><div class="gm-scene"><canvas aria-hidden="true"></canvas>${gmKeys()}
      ${v.friends.filter((x) => x.have).map((x) => `<button type="button" class="gm-pal" data-gmpal="${x.id}" data-spot="${PALS[x.id].at}" aria-label="${esc(gmT(x))}">${gmPal(x.id)}</button>`).join("")}
      <button type="button" class="gm-cow" data-gmcow="1" data-spot="${at}" aria-label="${esc(tr("gm.pet"))}">${pxCow()}</button>${say ? `<p class="gm-say" data-spot="${at}">${esc(say)}</p>` : ""}
      ${v.busy ? `<div class="gm-year"><span>${esc(tr("gm.weeks", { n: v.busy }))}</span>${gmWeeks()}</div>` : ""}</div>${gmPanel()}</div>`;
  if (v.known && !none) lsSet("lc.pasture", "1");
  gmSee.disconnect(); const m = $("#home .gm-scene"); gmFit(); gmSee.observe(m);
  if (f) $(`#home .gm ${f}`)?.focus({ preventScroll: true });
}
/** This week's goal of a step (film, make, post), under the step's own number on Today; a booked filming day instead of the count.
    It was a row of its own in the letters of a game, over the same three steps (27 Dec 2026). Nothing when it is switched off. */
function gmStepHtml(sec) {
  const v = GM.v, g = v?.known && v.on ? v.goals.find((x) => GM_SEC[x.id] === sec) : null; if (!g) return "";
  const day = g.id === "film" && !g.done && v.plan && ["ahead", "today"].includes(v.plan.state) ? tr("gm.filming", { d: `${gmDay(v.plan.day)}, ${v.plan.time}` }) : "";
  return `<a class="jp-goal${g.done ? " done" : ""}" href="#/pasture" data-gmstep="${sec}" title="${esc(`${tr("gm.t.week")}: ${gmT(g).title}. ${gmT(g).line}`)}"><span>${esc(day || tr("gm.t.week"))}</span>${gmBar(g)}<b>${g.done ? ico("check", "sm") : ""}${esc(gmCount(g))}</b></a>`;
}

/* ---- What happens when you touch things ---- */
function gmHearts(x, y, n = 5) {
  if (moCalm()) return;
  for (let i = 0; i < n; i++) {
    const s = document.createElement("i"); s.className = "gm-heart"; s.setAttribute("aria-hidden", "true"); s.innerHTML = `<svg viewBox="0 0 7 6" shape-rendering="crispEdges">${pxRows([".rr.rr.", "rlrrrrr", "rrrrrrr", ".rrrrr.", "..rrr..", "...r..."])}</svg>`;
    s.style.cssText = `left:${x}px;top:${y}px`; document.body.append(s);
    s.animate([{ transform: "translate(-50%, 0) scale(.4)", opacity: 1 }, { transform: `translate(calc(-50% + ${(i - (n - 1) / 2) * 26}px), ${-50 - (i % 3) * 22}px) scale(1)`, opacity: 1, offset: .6 }, { transform: `translate(calc(-50% + ${(i - (n - 1) / 2) * 32}px), ${-90 - (i % 3) * 26}px) scale(1)`, opacity: 0 }], { duration: 900 + i * 90, easing: "steps(12)" }).onfinish = () => s.remove();
  }
}
/** A moo as an old game would make it: only when the cow is pressed. */
function gmMoo() {
  try {
    const C = (GM.sound ||= new AudioContext()), t = C.currentTime, o = C.createOscillator(), g = C.createGain(), f = C.createBiquadFilter();
    o.type = "sawtooth"; f.type = "lowpass"; f.frequency.setValueAtTime(420, t); f.frequency.linearRampToValueAtTime(900, t + .25); f.frequency.linearRampToValueAtTime(380, t + .9);
    o.frequency.setValueAtTime(118, t); o.frequency.linearRampToValueAtTime(165, t + .22); o.frequency.setValueAtTime(165, t + .5); o.frequency.linearRampToValueAtTime(104, t + .95);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .08); g.gain.setValueAtTime(.16, t + .6); g.gain.linearRampToValueAtTime(0, t + 1);
    o.connect(f).connect(g).connect(C.destination); o.start(t); o.stop(t + 1.02);
  } catch { /* no sound here */ }
}
/** She walks to where you press in the grass, and eats there. */
function gmWalk(e) {
  const box = $("#home .gm-scene"), c = box?.querySelector(".gm-cow"), b = box.getBoundingClientRect(), x = (e.clientX - b.left) / GM.s / GM.W * 320, y = Math.min(146, Math.max(96, (e.clientY - b.top) / GM.s - (GM.H - 150)));
  if ((e.clientY - b.top) / GM.s < GM.H - 74) return;  // the sky
  const was = c.dataset.spot.split(",").map(Number), to = [Math.round(Math.min(296, Math.max(24, x))), Math.round(y)], ms = moCalm() ? 0 : Math.max(300, Math.hypot(to[0] - was[0], to[1] - was[1]) * 14);
  GM.spot = to; box.querySelector(".gm-say")?.remove(); c.dataset.spot = to; c.style.setProperty("--walk", `${ms}ms`); c.classList.toggle("back", to[0] < was[0]); c.classList.add("walk"); gmPlace();
  clearTimeout(gmWalk.t); gmWalk.t = setTimeout(() => { c.classList.remove("walk", "back"); c.classList.add("eat"); setTimeout(() => c.classList.remove("eat"), 1500); }, ms);
}
/** Something is done or new in the box: said once, with pixels in the air, and then kept as told. */
function gmCheer(v) {
  gmCheer.waits = atHome() && ["home", "pasture"].includes(page) && !document.querySelector("#home > .fj") ? null : v; if (gmCheer.waits) return;  // only on Today and in the pasture, and never over a first video (it stood on Approve): elsewhere it waits
  const goals = v.fresh.filter((id) => id.includes("@")), won = [...v.items, ...v.friends].filter((x) => v.fresh.includes(x.id)), wear = won.find((x) => x.on), id = goals.find((g) => g.startsWith("all@")) ? "all" : goals[0]?.split("@")[0];
  post("/api/game", { seen: true }).then((x) => { GM.v = { ...GM.v, fresh: x.fresh, first: x.first }; }).catch(() => {});
  if (!id && !won.length) return;
  const say = id === "all" ? tr("gm.c.all") : id ? gmT(v.goals.find((g) => g.id === id)).line : tr(wear ? "gm.c.new" : "gm.c.pal"), more = won.slice(0, 3).map(gmT).join(lang === "ja" ? "、" : ", ") + (won.length > 3 ? " …" : "");
  document.querySelector(".gm-cheer")?.remove();
  const el = document.createElement("div"); el.className = "gm-cheer"; el.setAttribute("role", "status");
  el.innerHTML = `${pxCow()}<p><b>${esc(say)}</b>${more ? `<span>${esc(id ? tr("gm.c.also", { x: more }) : more)}</span>` : ""}</p>${wear ? `<button type="button" class="gm-wearit" data-gmwear="${wear.id}" data-on="${wear.on}">${esc(tr("gm.c.wear"))}</button>` : ""}<button type="button" class="gm-x" data-gmshut="1" aria-label="${esc(tr("al.close"))}">${ico("x", "sm")}</button>`;
  document.body.append(el); clearTimeout(gmCheer.t); gmCheer.t = setTimeout(() => el.remove(), 14_000);
  if (moCalm()) return;
  const b = el.getBoundingClientRect(), cols = ["#ffd23f", "#ff9eb8", "#7cc4ff", "#6fdc8c", "#c0a8ff", "#ff4d3d"];
  for (let i = 0; i < 46; i++) {
    const s = document.createElement("i"); s.className = "gm-bit"; s.style.cssText = `left:${b.left + b.width * ((i * 37) % 100) / 100}px;top:${b.top + 20}px;background:${cols[i % 6]}`; document.body.append(s);
    const dx = ((i * 61) % 240) - 120, up = 90 + (i * 43) % 150;
    s.animate([{ transform: "none", opacity: 1 }, { transform: `translate(${dx * .7}px, ${-up}px)`, opacity: 1, offset: .35, easing: "ease-in" }, { transform: `translate(${dx}px, ${180 + (i * 29) % 160}px)`, opacity: 0 }], { duration: 1500 + (i * 53) % 900, easing: "cubic-bezier(.1, .7, .4, 1)" }).onfinish = () => s.remove();
  }
}
addEventListener("hashchange", () => { if (!/^#\/(home|pasture)?$/.test(location.hash)) document.querySelector(".gm-cheer")?.remove(); });  // it covered the buttons of the next page
addEventListener("hashchange", () => setTimeout(() => { if (gmCheer.waits) gmCheer(gmCheer.waits); }, 600));
const gmShow = (tab) => { GM.tab = tab; GM.edit = false; GM.day = GM.time = ""; GM.what = null; };
document.addEventListener("click", (e) => {
  const on = (s) => e.target.closest?.(s); let b;
  if (on("[data-gmshut]")) { on(".gm-cheer").remove(); return; }
  if ((b = on("[data-gmtab]"))) { gmShow(b.dataset.gmtab); renderHome(true); $(`#gmt-${GM.tab}`)?.focus({ preventScroll: true }); return; }
  if ((b = on("[data-gmsize]"))) { gmSave({ sizes: { [b.dataset.gmsize]: Number(b.dataset.n) } }); return; }
  if ((b = on("[data-gmwear]"))) { const { gmwear: id, on: at } = b.dataset, off = !b.closest(".gm-cheer") && GM.v.wear[at] === id; b.closest(".gm-cheer")?.remove(); gmSave({ wear: { [at]: off ? null : id } }); return; }
  if (on("[data-gmedit]")) { GM.edit = true; GM.day = GM.time = ""; GM.what = null; renderHome(true); $("#gmForm [aria-pressed=true], #gmDate")?.focus(); return; }
  if (on("[data-gmnoplan]")) { gmShow("plan"); gmSave({ plan: null }).then(() => $("#gmForm button")?.focus()); return; }
  if ((b = on("[data-gmday]"))) { GM.day = b.dataset.gmday; $("#gmDate").value = GM.day; document.querySelectorAll("#gmForm [data-gmday]").forEach((x) => x.setAttribute("aria-pressed", String(x === b))); return; }
  if ((b = on("[data-gmidea]"))) { GM.what = b.dataset.gmidea; $("#gmWhat").value = GM.what; $("#gmWhat").focus(); return; }
  if ((b = on("[data-gmcow]"))) { gmMoo(); const r = b.getBoundingClientRect(); gmHearts(r.left + r.width * .8, r.top); if (!moCalm()) b.animate([{ translate: "0 0" }, { translate: "0 -14px" }, { translate: "0 0" }], { duration: 360, easing: "steps(6)" }); return; }
  if ((b = on("[data-gmpal]"))) { const r = b.getBoundingClientRect(); gmHearts(r.left + r.width / 2, r.top, 3); if (!moCalm()) b.animate([{ translate: "0 0" }, { translate: "0 -18px" }, { translate: "0 0" }, { translate: "0 -8px" }, { translate: "0 0" }], { duration: 520, easing: "steps(9)" }); return; }
  if (on("#home .gm-scene") && !on(".gm-year, .gm-keys")) gmWalk(e);
});
document.addEventListener("change", (e) => {
  if (e.target.matches?.("[data-gmon]")) gmSave({ on: e.target.checked }).then(() => { if (atHome() && page.startsWith("keys")) renderHome(true); });
  else if (e.target.id === "gmDate") { GM.day = e.target.value; document.querySelectorAll("#gmForm [data-gmday]").forEach((x) => x.setAttribute("aria-pressed", String(x.dataset.gmday === GM.day))); }
});
document.addEventListener("input", (e) => { if (e.target.id === "gmTime") GM.time = e.target.value; else if (e.target.id === "gmWhat") GM.what = e.target.value; });
document.addEventListener("submit", (e) => {
  if (e.target.id !== "gmForm") return;
  e.preventDefault(); const plan = { day: GM.day, time: GM.time, what: GM.what || "" };
  gmSave({ plan }, tr("gm.f.ok")).then((ok) => { if (ok) { gmShow("plan"); renderHome(true); $("#home .gm-acts .btn")?.focus(); } });
});
document.addEventListener("keydown", (e) => {
  const t = e.target.closest?.(".gm-tabs [role=tab]"), d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (!t || !d) return;
  e.preventDefault(); const i = GM_TABS.findIndex(([id]) => id === t.dataset.gmtab); $(`#gmt-${GM_TABS[(i + d + GM_TABS.length) % GM_TABS.length][0]}`).click();
});

Object.assign(I18N.en, {
  "nav.pasture": "The pasture", "gm.t.week": "This week", "gm.t.plan": "Filming day", "gm.t.wear": "Dress up", "gm.of": "{n} of {of}", "gm.less": "Smaller goal: {g}", "gm.more": "Larger goal: {g}",
  "gm.go.film": "What to film", "gm.go.make": "Make a video", "gm.go.post": "Choose a day", "gm.left": "{n} days left. A small week counts too.", "gm.left1": "Last day of the week. A small week counts too.", "gm.alldone": "All done for this week. Rest, or do a little more.",
  "gm.pickday": "Pick a filming day", "gm.filming": "Filming {d}", "gm.weekof": "Week of {d}", "gm.rest": "a rest", "gm.weeks": "{n} of the last 12 weeks", "gm.next": "Next mark: {n}.",
  "gm.w.clips": "{n} clips", "gm.w.clips1": "1 clip", "gm.w.made": "{n} videos", "gm.w.made1": "1 video", "gm.w.out": "{n} posts", "gm.w.out1": "1 post", "gm.w.weeks": "{n} weeks", "gm.w.weeks1": "1 week",
  "gm.l1.clips": "clip", "gm.l1.made": "video", "gm.l1.out": "post", "gm.l1.weeks": "good week", "gm.l.clips": "clips", "gm.l.made": "videos", "gm.l.out": "posts", "gm.l.weeks": "good weeks", "gm.s.clips": "Every clip is a flower.", "gm.s.made": "Your videos build the barn.", "gm.s.out": "Every post is a letter in the air.", "gm.s.weeks": "Every week with something done is a tree.",
  "gm.hello": "Everything you have made is already growing here.", "gm.hello0": "Bring in one clip, and the first flower opens.", "gm.pet": "Pet the cow", "gm.on": "Weekly goals on Today", "gm.set": "Three small goals a week",
  "gm.p.ahead": "You film on", "gm.p.today": "Today!", "gm.p.passed": "This day went by", "gm.p.done": "You filmed. Well done.", "gm.p.any": "Anything you like", "gm.ics": "Put it in my calendar", "gm.alert": "Remind my phone", "gm.change": "Change", "gm.again": "Pick another day", "gm.away": "Take it away",
  "gm.f.day": "Which day?", "gm.f.other": "Another day", "gm.f.time": "What time?", "gm.f.what": "What will you film?", "gm.f.ph": "Bread coming out of the oven", "gm.f.set": "That's the day", "gm.f.ok": "Your filming day is set.",
  "gm.c.all": "The whole week is done!", "gm.c.new": "Something new in the box!", "gm.c.pal": "Somebody moved in!", "gm.c.also": "And new here: {x}", "gm.c.wear": "Put it on", "gd.k.goal": "This week:",
});
Object.assign(I18N.ja, {
  "nav.pasture": "まきば", "gm.t.week": "今週", "gm.t.plan": "撮影の日", "gm.t.wear": "きせかえ", "gm.of": "{n} / {of}", "gm.less": "目標を小さく：{g}", "gm.more": "目標を大きく：{g}",
  "gm.go.film": "何を撮るか見る", "gm.go.make": "動画を作る", "gm.go.post": "日を選ぶ", "gm.left": "あと{n}日。少しだけの週でも十分です。", "gm.left1": "今週は今日まで。少しだけの週でも十分です。", "gm.alldone": "今週の目標は全部できました。休んでも、もう少しやっても。",
  "gm.pickday": "撮影の日を決める", "gm.filming": "撮影 {d}", "gm.weekof": "{d}の週", "gm.rest": "お休み", "gm.weeks": "この12週のうち{n}週", "gm.next": "次の目印：{n}。",
  "gm.w.clips": "素材{n}本", "gm.w.clips1": "素材1本", "gm.w.made": "動画{n}本", "gm.w.made1": "動画1本", "gm.w.out": "投稿{n}件", "gm.w.out1": "投稿1件", "gm.w.weeks": "{n}週", "gm.w.weeks1": "1週",
  "gm.l1.clips": "素材", "gm.l1.made": "動画", "gm.l1.out": "投稿", "gm.l1.weeks": "進んだ週", "gm.l.clips": "素材", "gm.l.made": "動画", "gm.l.out": "投稿", "gm.l.weeks": "進んだ週", "gm.s.clips": "素材1本が、花ひとつ。", "gm.s.made": "動画で納屋が建ちます。", "gm.s.out": "投稿は空を飛ぶ手紙。", "gm.s.weeks": "何かできた週ごとに、木が1本。",
  "gm.hello": "これまでに作ったものが、もうここで育っています。", "gm.hello0": "動画を1本入れると、最初の花が咲きます。", "gm.pet": "牛をなでる", "gm.on": "「今日」に今週の目標を出す", "gm.set": "週に3つの小さな目標",
  "gm.p.ahead": "撮影の日", "gm.p.today": "今日です！", "gm.p.passed": "この日は過ぎました", "gm.p.done": "撮れました。おつかれさま。", "gm.p.any": "好きなものを", "gm.ics": "カレンダーに入れる", "gm.alert": "スマホに知らせる", "gm.change": "変える", "gm.again": "別の日にする", "gm.away": "取り消す",
  "gm.f.day": "いつ？", "gm.f.other": "ほかの日", "gm.f.time": "何時？", "gm.f.what": "何を撮る？", "gm.f.ph": "窯から出てくるパン", "gm.f.set": "この日にする", "gm.f.ok": "撮影の日を決めました。",
  "gm.c.all": "今週は全部できました！", "gm.c.new": "箱に新しいものが入りました！", "gm.c.pal": "新しい仲間が来ました！", "gm.c.also": "新しく加わったもの：{x}", "gm.c.wear": "つけてみる", "gd.k.goal": "今週：",
});
