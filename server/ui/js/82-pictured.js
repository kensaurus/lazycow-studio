/* ---------- The other eight pages as pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "what about these pages then?" Add footage, Library, By day, By subject, Repeats, Assistant, Words and
   Better versions were rows of text with half the window empty. Here: what a page speaks of is shown as its own pictures, a
   part of a whole is one bar with the same three colours everywhere (green never used, grey used, red used a lot), and the
   page is as tall as the window. Looks css/52-pictured.css, words pc.*. */
Object.assign(I18N.en, {
  "pc.use": "{f} never used, {u} used", "pc.useo": "{f} never used, {u} used, {o} used a lot", "pc.last": "Last to arrive", "pc.days": "in the last 30 days", "pc.empty": "Nothing from here yet",
  "pc.gp": "Google Photos", "pc.gd": "Google Drive", "pc.db": "Drop box", "pc.dbs": "A QR code for anybody", "pc.gf": "Google Form", "pc.more": "More about these places",
  "pc.clips": "{n} clips", "pc.clip1": "1 clip", "pc.new": "{n} never used", "pc.allnew": "all never used", "pc.newn": "new", "pc.start": "start", "pc.end": "end",
  "pc.now": "Now", "pc.limit": "limit {p}", "pc.pastahead": "{p} in the last 30 days, {a} booked", "pc.ofn": "{n} of {t}", "pc.back": "All groups", "pc.pickc": "One clip",
  "pc.worn": "used a lot", "pc.made": "Made", "pc.looked": "Looked at", "pc.wrote": "{n} lines", "pc.nothing": "Nothing made", "pc.stop": "Stopped",
  "pc.where": "Where it went", "pc.near": "{n} of {m} networks within two weeks", "pc.less": "less", "pc.more2": "more", "pc.typ": "typical", "pc.when": "When it went out", "pc.list": "As a list", "pc.carry": "{n} videos",
  "pc.v.say": "Your booked videos stay as they are.", "pc.v.sub": "No better cut is waiting. When there is one, the two play here side by side.", "pc.v.h": "Tried, and not better", "pc.v.stays": "stays", "pc.v.out": "left out", "pc.v.none": "No clearer shot found", "pc.v.nn": "{n} booked videos kept as they are",
  "src.dago": "{n} days ago"
});
Object.assign(I18N.ja, {
  "pc.use": "未使用{f}、使用済み{u}", "pc.useo": "未使用{f}、使用済み{u}、使いすぎ{o}", "pc.last": "最近届いたもの", "pc.days": "この30日", "pc.empty": "ここからはまだありません",
  "pc.gp": "Googleフォト", "pc.gd": "Googleドライブ", "pc.db": "受け取りボックス", "pc.dbs": "QRコードでだれからでも", "pc.gf": "Googleフォーム", "pc.more": "場所のくわしい情報",
  "pc.clips": "{n}件", "pc.clip1": "1件", "pc.new": "未使用{n}件", "pc.allnew": "すべて未使用", "pc.newn": "新しい", "pc.start": "最初", "pc.end": "最後",
  "pc.now": "いま", "pc.limit": "上限{p}", "pc.pastahead": "直近30日は{p}、予約は{a}", "pc.ofn": "{t}のうち{n}", "pc.back": "すべてのグループ", "pc.pickc": "選んだ1件",
  "pc.worn": "使いすぎ", "pc.made": "作ったもの", "pc.looked": "見たもの", "pc.wrote": "{n}行", "pc.nothing": "作ったものはありません", "pc.stop": "途中で止めました",
  "pc.where": "投稿先", "pc.near": "2週間以内に{m}のうち{n}の投稿先", "pc.less": "少ない", "pc.more2": "多い", "pc.typ": "ふつう", "pc.when": "投稿した日", "pc.list": "一覧で見る", "pc.carry": "動画{n}本",
  "pc.v.say": "予約中の動画は、このままで大丈夫です。", "pc.v.sub": "よりよい版はいまありません。できたら、ここに2つを並べて見比べられます。", "pc.v.h": "試したけれど、よくならなかったもの", "pc.v.stays": "このまま", "pc.v.out": "使わない", "pc.v.none": "もっと合う映像なし", "pc.v.nn": "予約中の{n}本はそのまま",
  "src.dago": "{n}日前"
});
const pcImg = (p, w = 320, alt = "") => (p ? `<img src="${esc(thumb(p, w))}" alt="${esc(alt)}" loading="lazy" decoding="async">` : `<span class="vz-nopic" aria-hidden="true">${ico("image")}</span>`);
/** Up to three pictures as one: the first large, the others beside it. */
const pcMos = (pics, w = 320) => `<span class="pc-mos n${Math.min(3, pics.length)}" aria-hidden="true">${pics.length ? pics.slice(0, 3).map((p, i) => pcImg(p, i ? 200 : w)).join("") : `<span class="vz-nopic">${ico("image")}</span>`}</span>`;
/** How much of it nobody has used yet: one whole in two or three parts. */
function pcUse(fresh, used, over = 0) {
  const say = tr(over ? "pc.useo" : "pc.use", { f: vzN(fresh), u: vzN(used), o: vzN(over) });
  return `<span class="pc-use" role="img" aria-label="${esc(say)}" title="${esc(say)}">${[["u-unused", fresh], ["u-used", used], ["u-over", over]].filter(([, n]) => n > 0).map(([c, n]) => `<i class="${c}" style="flex-grow:${n}"></i>`).join("")}</span>`;
}
/** The whole library as it was last read, also while the Library shows a search or a filter. */
function pcAll() { if (foot.itemsOk && foot.f === "all" && !foot.q) foot.all = foot.items; return foot.all || foot.items; }
const pcUsed = (i) => !!(i.usedIn?.length || i.inVlogs?.length);
/** The best-looking ones of a list, not three of the same minute. */
function pcBest(list, n = 3) {
  const by = [...list].filter((i) => i.thumbs?.[0]).sort((a, b) => (b.aesthetic ?? 0) - (a.aesthetic ?? 0)), out = [];
  for (const gap of [10, 1, 0]) for (const i of by) { if (out.length >= n) break; if (!out.includes(i) && out.every((o) => Math.abs(Date.parse(o.captured || 0) - Date.parse(i.captured || 0)) >= gap * 6e4 || gap === 0)) out.push(i); }
  return out.map((i) => i.thumbs[0]);
}
/** "31 Dec – 1 Jan 2027": two days, said once. */
function pcRange(a, b) {
  const d = (x) => new Date(`${x}T12:00:00`), say = (x, o) => d(x).toLocaleDateString(vzL(), { day: "numeric", month: "short", ...o });
  if (!a || isNaN(d(a))) return "";
  return a === b || !b ? say(a, { year: "numeric" }) : `${say(a, a.slice(0, 4) === b.slice(0, 4) ? {} : { year: "numeric" })} – ${say(b, { year: "numeric" })}`;
}
/** A day like the leaf of a calendar. */
function pcLeaf(w) {
  const m = /^(20\d\d)-?([01]\d)-?([0-3]\d)(?!\d)/.exec(w), d = m && new Date(`${m[1]}-${m[2]}-${m[3]}T12:00:00`);
  return d && !isNaN(d) ? `<span class="pc-leaf"><small>${esc(d.toLocaleDateString(vzL(), { month: "short" }))}</small><b>${d.getDate()}</b><small>${m[1]}</small></span>` : `<span class="pc-leaf no">${ico("camera")}</span>`;
}

/* ---- Footage › Add footage ---- */
const PC_WAYS = { gp: (p) => /\/google-photos\//.test(p), gd: (p) => /\/(my drive|shared drives|マイドライブ)\/|google ?drive/.test(p) && !/\(file responses\)/.test(p), db: (p) => /\/imports\/collected\//.test(p) && !/_dropped\//.test(p), gf: (p) => /\(file responses\)/.test(p) };
function pcWays() {
  const all = pcAll();
  if (pcWays.of !== all) { pcWays.of = all; pcWays.v = Object.fromEntries(Object.entries(PC_WAYS).map(([k, on]) => { const list = all.filter((i) => on(normPath(i.path))); return [k, { n: list.length, pics: pcBest([...list].sort((a, b) => b.id - a.id).slice(0, 60)) }]; })); }
  return pcWays.v;
}
/** One way in as a picture of what came through it. `act` is the whole tile's button or link. */
function pcWay(k, icon, tag, attrs, state = "") {
  const w = pcWays()[k], name = tr(`pc.${k}`);
  return `<li class="pc-way"><${tag} ${attrs}>${w.pics.length ? pcMos(w.pics) : `<span class="pc-mos n0" aria-hidden="true">${ico(icon)}</span>`}<span class="pc-wf"><span class="pc-sign">${ico(icon)}</span><b>${esc(name)}</b><small>${w.n ? esc(tr(w.n === 1 ? "pc.clip1" : "pc.clips", { n: vzN(w.n) })) : esc(tr(k === "db" ? "pc.dbs" : "pc.empty"))}</small><i class="pc-plus">${state || ico("plus")}</i></span></${tag}></li>`;
}
/** The newest clips as a strip, and how many came on each of the last 30 days (by the day they were filmed). */
function pcLast() {
  const all = pcAll(); if (!all.length) return "";
  const top = [...all].sort((a, b) => b.id - a.id).slice(0, 14);
  return `<section class="panel pc-last"><h3>${esc(tr("pc.last"))}</h3><ul>${top.map((i) => `<li><button type="button" class="ftile pc-t" data-fopen="${i.id}" title="${esc(i.file)}" aria-label="${esc(i.file)}">${pcImg(i.thumbs[0], 320)}${i.kind === "video" ? `<span class="hp-sec">${ico("play", "sm")}${i.duration ? ` ${Math.round(i.duration)}s` : ""}</span>` : i.is360 ? '<span class="hp-sec">360°</span>' : ""}</button></li>`).join("")}</ul></section>`;
}
/** What a camera's folder has given, newest first. */
const pcCam = (id, n = 4) => pcAll().filter((i) => normPath(i.path).includes(`/imports/${String(id).toLowerCase()}/`)).sort((a, b) => b.id - a.id).slice(0, n).map((i) => i.thumbs[0]);

/* ---- Footage › Library ---- */
/** The picture of a tag: the best one that has it first. */
function pcTagPics() {
  if (pcTagPics.of !== foot.items) { pcTagPics.of = foot.items; const m = pcTagPics.v = new Map(); for (const i of foot.items) { const t = footTags(i)[0]?.[0], b = m.get(t); if (t && i.thumbs?.[0] && (!b || (i.aesthetic ?? 0) > (b.aesthetic ?? 0))) m.set(t, i); } }
  return pcTagPics.v;
}

/* ---- Footage › Repeats: the chart stands with "now" in the middle until it is moved by hand. ---- */
function seenCentre() {
  const box = document.querySelector("#home .sn-bars"); if (!box) return;
  const net = box.dataset.net, now = box.querySelector(".sn-now");
  if (seenv.at?.net === net) { box.scrollLeft = seenv.at.x; } else if (now) box.scrollLeft = now.offsetLeft - box.clientWidth / 2;
  box.addEventListener("scroll", () => { seenv.at = { net, x: box.scrollLeft }; }, { passive: true });
}

/* ---- Make › Assistant ---- */
/** What each job looks like, with the owner's own videos. */
function pcJobArt(id) {
  const mine = overview.reels.filter((r) => !r.house && r.hook).sort((a, b) => (b.updated || 0) - (a.updated || 0)), ex = (r) => vxType(r) === "explainer";
  const pic = (r) => `<img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy" decoding="async">`;
  if (id === "lines") { const said = [...new Set(mine.filter((r) => !ex(r)).map((r) => String(r.hookText || "").replace(/\n/g, " ").trim()).filter((t) => t && t.length < 30))].slice(0, 3); const show = said.length ? said : [tr("ct.w.ex"), tr("ct.w.exline")]; return `<span class="as-art aj-lines" aria-hidden="true">${show.map((t) => `<q>${esc(t)}</q>`).join("")}</span>`; }
  const wait = id === "check" ? needsReview().filter((r) => r.hook) : [], list = (id === "pictures" ? mine.filter(ex) : id === "check" && wait.length ? wait : mine.filter((r) => !ex(r))).slice(0, id === "check" ? 2 : 3);
  const shown = list.length ? list : [...Array(id === "check" ? 2 : 3).keys()];  // nothing made yet: the drawn scenes of a new project
  return `<span class="as-art aj-${id}" aria-hidden="true">${shown.map((r, i) => `<i>${typeof r === "number" ? pxScene(r + (id === "pictures" ? 3 : 0)) : pic(r)}${id === "check" ? `<em>${ico("eye", "sm")}</em>` : ""}</i>`).join("")}</span>`;
}

/* ---- Make › Words › Headlines ---- */
/** Better or worse than a usual post: a bar to the right or the left of the middle. Four times as many fills its side. */
function pcGauge(ratio) {
  const x = Math.max(-1, Math.min(1, Math.log2(Math.max(0.01, ratio)) / 2)), up = ratio >= 1.15, down = ratio <= 0.85;
  return `<span class="pc-g ${up ? "up" : down ? "down" : ""}" aria-hidden="true"><i style="${x < 0 ? "right" : "left"}:50%;width:${Math.max(3, Math.abs(x) * 50).toFixed(1)}%"></i></span>`;
}
/** How often it went out (solid) and is booked (striped), then each network by its own mark: several brands share a colour. */
function pcNets(posts, whole) {
  const by = new Map(); for (const p of posts) { const k = vzNet(chOf(p.network)), c = by.get(k) || [0, 0]; c[isLive(p) ? 0 : 1]++; by.set(k, c); }
  const list = [...by].sort((a, b) => b[1][0] + b[1][1] - a[1][0] - a[1][1]), say = list.map(([k, [o, b]]) => `${netName(k)} ${o}${b ? ` + ${b} ${tr("c_wr.booked")}` : ""}`).join("\n");
  const out = list.reduce((n, [, c]) => n + c[0], 0), part = (n, c) => (n ? `<i class="${c}" style="width:${(100 * n / whole).toFixed(1)}%"></i>` : "");
  return `<span class="pc-nets" role="img" aria-label="${esc(say.replaceAll("\n", ", "))}" title="${esc(say)}"><span class="pc-nbar">${part(out, "")}${part(posts.length - out, "b")}</span><span class="pc-nl">${list.map(([k, [o, b]]) => `<span class="${o ? "" : "b"}">${netLogo(k, "sm")}${o + b}</span>`).join("")}</span></span>`;
}
/** Every post that carried it, on one line of days for each network. */
function pcWhen(posts) {
  const t = posts.map((p) => Date.parse(p.at)), now = Date.now(), a = Math.min(...t, now), b = Math.max(...t, now), at = (x) => (b > a ? (100 * (x - a)) / (b - a) : 50).toFixed(2), day = (x) => new Date(x).toLocaleDateString(vzL(), { day: "numeric", month: "short", timeZone: audTz() });
  const by = new Map(); for (const p of posts) { const k = vzNet(chOf(p.network)); by.set(k, [...(by.get(k) || []), p]); }
  return `<div class="pc-when" role="group" aria-label="${esc(tr("pc.when"))}">${[...by].sort((x, y) => y[1].length - x[1].length).map(([k, l]) => `<div>${netLogo(k, "sm")}<span>${l.map((p) => `<i class="${isLive(p) ? "" : "b"}" style="left:${at(Date.parse(p.at))}%;--c:${vzCol(k)}" title="${esc(`${netName(k)} · ${day(p.at)}`)}"></i>`).join("")}<u style="left:${at(now)}%"></u></span><b>${l.length}</b></div>`).join("")}
    <p><span>${esc(day(a))}</span><span>${esc(b - now > 864e5 ? day(b) : tr("pc.now"))}</span></p></div>`;
}

/* ---- Review › Better versions ---- */
/** The cuts that were tried and were not better, beside the one that stays. */
function pcKept(kept) {
  const rows = (kept || []).filter((k) => k.status !== "explainer").slice(0, 4); if (!rows.length) return "";
  const pic = (x, n) => `<img src="/api/versions/file?slug=${encodeURIComponent(x.slug)}&n=${n}&kind=hook" alt="" loading="lazy" data-hidemissing="1">`;
  return `<section class="pc-kept"><h3>${esc(tr("pc.v.h"))}${why("ver.how")}</h3><ul>${rows.map((x) => { const wrong = x.after?.mismatches?.length, no = x.status === "nocut";
    return `<li><a href="#/reel/${esc(x.slug)}"><span class="pc-v stays">${shCover(x.slug, 320) ? `<img src="${esc(shCover(x.slug, 320))}" alt="" loading="lazy">` : pic(x, 1)}<em>${ico("check", "sm")}${esc(tr("pc.v.stays"))}</em></span>${no ? "" : `<span class="pc-v out">${pic(x, x.n || 2)}<em>${ico("x", "sm")}${esc(tr("pc.v.out"))}</em></span>`}
      <b lang="ja">${esc(reelName(x.slug))}</b><small>${esc(no ? tr("pc.v.none") : wrong ? tr("ver.mm", { n: wrong }) : x.after ? tr("ver.score", { h: x.after.hook ?? "–", l: x.after.look ?? "–" }) : "")}</small></a></li>`; }).join("")}</ul></section>`;
}
