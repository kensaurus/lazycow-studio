/* ---------- Words as posters (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "make sure you enhance fully and thoroughly to all other pages not in the png too". Headlines was a table,
   the wording check a wall of boxes to tick. A headline is now the cover that carries it, with its networks, its result and its
   last day drawn on it; the wording check is six small posters, one for each habit, with its switches on it; the speed of
   reading is shown as the letters one second holds. Looks css/57-words.css, words mw.*. */
Object.assign(I18N.en, {
  "mw.sort.wear": "Used most", "mw.sort.last": "Last out", "mw.sort.result": "Best result", "mw.sort.text": "A to Z", "mw.never": "never out", 
  "mw.tile": "{w}. {u}. {r}. {d}.", "mw.key.out": "out", "mw.key.booked": "booked", "mw.onof": "{n} of {of} on", "mw.sec": "One second of reading", "mw.chars": "{n} letters",
  "mw.x.inflated": "delve", "mw.x.sales": "hidden gem", "mw.x.staging": "serves as", "mw.x.vague": "worth noting", "mw.x.residue": "Great question!", "mw.x.rhythm": "— — —",
  "mw.t.en-not-just": "not just X, it's Y", "mw.t.en-question-hook": "Did you know…", "mw.t.en-tail": "…, highlighting", "mw.t.ja-not-only": "AだけでなくBも", "mw.t.ja-sa": "さあ、…", "mw.t.film-even": "all the same length",
  "mw.sign": "Lines with a sign", "mw.clean": "All {n} lines read as written by a person.", "mw.own": "Your own phrases", "mw.ownex": "a phrase you never say"
});
Object.assign(I18N.ja, {
  "mw.sort.wear": "よく使う順", "mw.sort.last": "最近の投稿順", "mw.sort.result": "反応がよい順", "mw.sort.text": "五十音順", "mw.never": "未投稿", 
  "mw.tile": "{w}。{u}。{r}。{d}。", "mw.key.out": "投稿済み", "mw.key.booked": "予約", "mw.onof": "{of}件中{n}件がオン", "mw.sec": "1秒で読む量", "mw.chars": "{n}文字",
  "mw.x.inflated": "魅力満載", "mw.x.sales": "ぜひ一度", "mw.x.staging": "結論から言うと", "mw.x.vague": "すこし まって", "mw.x.residue": "いかがでしたか", "mw.x.rhythm": "…ました。×4",
  "mw.t.en-not-just": "not just X, it's Y", "mw.t.en-question-hook": "Did you know…", "mw.t.en-tail": "…, highlighting", "mw.t.ja-not-only": "AだけでなくBも", "mw.t.ja-sa": "さあ、…", "mw.t.film-even": "どの文も同じ長さ",
  "mw.sign": "気になる文", "mw.clean": "{n}件の文はどれも、人が書いたように読めます。", "mw.own": "自分で決めた言葉", "mw.ownex": "使わないと決めた言葉"
});

/* ---- Headlines ---- */
const MW_SORTS = ["wear", "last", "result", "text"];
/** How many covers the window holds: [columns, rows]. */
const mwRoom = () => { const w = innerWidth - (innerWidth > 1100 ? 420 : 44); return [Math.max(2, Math.floor(w / (innerWidth < 700 ? 160 : 166))), Math.max(2, Math.floor((innerHeight - 320) / 272))]; };
/** Its posts as one bar: each network's own colour, solid out, striped booked, as long as it is used beside the most used one. */
function mwBar(posts, top) {
  const by = new Map(); for (const p of posts) { const k = vzNet(chOf(p.network)), c = by.get(k) || [0, 0]; c[isLive(p) ? 0 : 1]++; by.set(k, c); }
  const list = [...by].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]), part = (k, n, c) => (n ? `<i class="${c}" style="flex-grow:${n};--c:${vzCol(k)}"></i>` : "");
  return `<span class="mw-bar"><span style="width:${(100 * posts.length / top).toFixed(1)}%">${list.map(([k, [o]]) => part(k, o, "")).join("")}${list.map(([k, [, b]]) => part(k, b, "b")).join("")}</span></span>
    <span class="mw-logos">${list.slice(0, 4).map(([k]) => netLogo(k, "sm")).join("")}${list.length > 4 ? `<small>+${list.length - 4}</small>` : ""}<b>${posts.length}</b></span>`;
}
/** A headline as the cover that carries it. */
function mwHead(x, { on, top, cover, day }) {
  const known = x.ratio != null, tone = !known ? "" : x.ratio >= 1.15 ? "up" : x.ratio <= 0.85 ? "down" : "even", txt = x.l.ja.replace(/\n/g, " "), last = x.last ? day(x.last) : tr("mw.never");
  const res = !cWear.perf ? tr("vz.wait") : known ? tr("c_wr.ratio", { r: x.ratio.toFixed(1) }) : tr(x.measured ? "c_wr.few" : "c_wr.nonum");
  const say = tr("mw.tile", { w: txt, u: tr("c_wr.bararia", { o: x.out, b: x.booked, n: x.near, m: x.nets }), r: res, d: `${tr("ly_w.last")} ${last}` });
  return `<li><button type="button" class="mw-h${x.worn ? " worn" : ""}${x.l.status === "retired" ? " off" : ""}" data-wsel="${esc(x.l.ja)}" data-kind="quiet" aria-pressed="${on}" aria-label="${esc(say)}" title="${esc(`${txt}\n${x.l.en || ""}\n${res}`)}">
    <span class="mw-cov">${cover ? vzImg(cover) : mkPaper(x.l.ja, x.l.status === "retired" ? "off" : "")}${known ? `<em class="mw-r ${tone}">${tone === "up" ? "▲" : tone === "down" ? "▼" : "＝"} ${x.ratio.toFixed(1)}×</em>` : cWear.perf ? "" : '<em class="mw-r"><span class="spin sm"></span></em>'}${x.worn ? `<em class="mw-w">${ico("refresh", "sm")}${esc(tr("c_wr.worn"))}</em>` : !x.out && !x.booked ? `<em class="mw-w new">${esc(tr("c_wr.fresh"))}</em>` : ""}</span>
    <b lang="ja">${esc(txt)}</b><span class="mw-net" aria-hidden="true">${x.posts.length ? mwBar(x.posts, top) : `<span class="mw-bar"></span><span class="mw-logos"><b>0</b></span>`}</span><small aria-hidden="true">${ico(x.last ? "send" : "clock", "sm")}${esc(last)}</small></button></li>`;
}
const mwSortHtml = () => `<div class="seg mw-sort" role="group" aria-label="${esc(tr("tb.sort"))}">${MW_SORTS.map((k) => `<button type="button" class="${wSort === k ? "on" : ""}" aria-pressed="${wSort === k}" data-wsort="${k}">${esc(tr(`mw.sort.${k}`))}</button>`).join("")}</div>`;

/* ---- The wording check ---- */
/* One small picture for each habit: a balloon for big words, a gem for the brochure, a curtain for staging, a cloud for
   vague words, a robot for what a chat left behind, a row of equal bars for the rhythm. */
const MW_PIX = {
  inflated: ["sky2", ["...rrrr...", "..rrwrrr..", ".rrwwrrrr.", ".rrwrrrrr.", ".rrrrrrrr.", "..rrrrrr..", "...rrrr...", "....rr....", "....k.....", ".....k....", "....k....."]],
  sales: ["nose", ["..kkkkkkkk..", ".kbwbbbbwbk.", "kbwbbbbbbwbk", "kkkkkkkkkkkk", ".kbbwbbbbbk.", "..kbbwbbbk..", "...kbbbbk...", "....kbbk....", ".....kk....."]],
  staging: ["iris", ["kkkkkkkkkkkkkk", "krrrrrrrrrrrrk", "krwrrrrrrrrwrk", "krrrrr..rrrrrk", "krrrr....rrrrk", "krrr......rrrk", "krrr..yy..rrrk", "krr...yy...rrk", "krr..yyyy..rrk", "kkkkkkkkkkkkkk"]],
  vague: ["oat", ["....wwww......", "..wwwwwwww....", ".wwwwwwwwwwww.", "wwwwwkkkwwwwww", "wwwwwwwkwwwwww", "wwwwwwkkwwwwww", ".wwwwwwwwwwww.", "......k.......", ".............."]],
  residue: ["grass", [".....kk.....", ".....yy.....", "..kkkkkkkk..", "..kwwwwwwk..", "kkkwkwwkwkkk", "k.kwwwwwwk.k", "k.kwkkkkwk.k", "..kwwwwwwk..", "..kkkkkkkk..", "...kk..kk..."]],
  rhythm: ["sun", ["kkk.kkk.kkk.kkk", "kwk.kwk.kwk.kwk", "kwk.kwk.kwk.kwk", "kwk.kwk.kwk.kwk", "kwk.kwk.kwk.kwk", "kwk.kwk.kwk.kwk", "kkk.kkk.kkk.kkk"]]
};
function mwPix(g) {
  const [sky, rows] = MW_PIX[g] || MW_PIX.vague, w = rows[0].length;
  return `<svg class="mw-pix" viewBox="-4 -2 26 21" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true"><rect x="-30" y="-30" width="80" height="80" fill="var(--${sky})"/><g transform="translate(${(18 - w) / 2} ${Math.round((16 - rows.length) / 2)})">${pxRows(rows)}</g></svg>`;
}
/** What a pattern looks like in a word or two: its first example, or a short name where the example is a rule for a machine. */
const mwRead = (t) => t.examples.filter((x) => !/[\\^$(){}[\]|?*+]/.test(x));
const mwSign = (t) => (I18N.en[`mw.t.${t.id}`] ? tr(`mw.t.${t.id}`) : mwRead(t)[0] || t.why);
/** One habit as a poster: what it looks like, struck out, and a switch for each of its patterns. */
function mwHabit(g, list) {
  const on = list.filter((t) => t.on).length;
  return `<section class="mw-habit${on ? "" : " off"}"><div class="mw-top">${mwPix(g)}<s aria-hidden="true">${ico("x")}${esc(tr(`mw.x.${g}`))}</s></div>
    <h3>${esc(plainGroup(g))}<span class="mw-pips" role="img" aria-label="${esc(tr("mw.onof", { n: on, of: list.length }))}">${list.map((t) => `<i class="${t.on ? "on" : ""}"></i>`).join("")}</span></h3>
    <div class="mw-sw">${list.map((t) => { const more = mwRead(t).slice(1); return `<label title="${esc([mwRead(t).join(" · "), t.why, t.fix].filter(Boolean).join("\n"))}"><input type="checkbox" data-pltog="${esc(t.id)}" ${t.on ? "checked" : ""}><span>${esc(mwSign(t))}</span>${more.length ? `<small>+${more.length}</small>` : ""}</label>`; }).join("")}</div></section>`;
}
const mwHabits = (V) => `<div class="mw-habits">${[...new Set(V.tells.map((t) => t.group))].map((g) => [g, V.tells.filter((t) => t.group === g).sort((a, b) => (b.lang === lang) - (a.lang === lang))]).filter(([, l]) => l.length).map(([g, l]) => mwHabit(g, l)).join("")}</div>`;
/** What a second holds: as many small boxes as letters may be read in it. */
const mwSecond = (n, ch) => `<span class="mw-sec1" role="img" aria-label="${esc(tr("mw.chars", { n }))}">${Array.from({ length: Math.max(1, Math.min(60, Math.round(n))) }, (_, i) => `<i style="--i:${i}">${ch[i % ch.length]}</i>`).join("")}</span>`;
