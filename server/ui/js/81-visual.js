/* ---------- Numbers as pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "can you make the uiux more visual and color coded". Learn was sentences, tables and bars that were all
   one purple. Here a number stands on the video it belongs to, and two things have a colour of their own on every page: the
   network (its brand's, netColor), and where a video is (--st-*). The colour never
   says it alone: a logo, a sign or a word stands with it. Every picture has the same numbers as a table one press away.
   Looks css/51-visual.css, words vz.*. */
Object.assign(I18N.en, {
  "vz.pics": "Pictures", "vz.table": "Table", "vz.view": "Show as", "vz.week": "views this week", "vz.weekh": "Views by the day a post went out. The week before stands as it stood at this same point last week, so the two can be compared.", "vz.this": "Last 7 days", "vz.last": "Week before, at this point", "vz.after": "{d} after {t}", "vz.until": "{d} until {t}",
  "vz.best": "Most watched", "vz.next": "Goes out next", "vz.stay": "Viewers who stay", "vz.these": "Made here", "vz.others": "Your other Shorts", "vz.react": "Likes, comments, saves", "vz.day": "{d}: {n} views, {p} posts",
  "vz.like": "An earlier video with this look", "vz.pic": "One of your videos", "vz.look": "Look", "vz.recipe": "Story", "vz.words": "Words", "vz.length": "Length", "vz.hour": "Goes out",
  "vz.worse": "Watched less", "vz.usual": "Usual", "vz.better": "Watched more", "vz.sure": "{n} posts measured. Small differences are sure from about {m}.", "vz.hints": "Early hints: could still be luck", "vz.bookedn": "posts booked", "vz.sofar": "The last column is this week so far", "vz.cam.more": "{m} min · {r} in the last 30 days", "vz.posts": "{n} posts", "vz.rej": "Why videos were sent back", "vz.rejd": "{n} in {d} days",
  "vz.per": "views a post", "vz.nonum": "gives no view numbers", "vz.nets": "Each network", "vz.netsh": "Views a post, and the last weeks", "vz.more": "{n} more",
  "vz.wait": "No numbers yet", "vz.booked": "Booked on YouTube", "vz.typical": "Typical: {n}", "vz.bars": "Views of the latest videos", "vz.barsv": "The most watched videos", "vz.subs": "subscribers", "vz.total": "views, all time", "vz.videos": "videos", "vz.med": "typical: {n}",
  "vz.ytnone": "Your channel, in pictures.", "vz.ytsub": "Connect YouTube, and each video shows here with its views.", "vz.ytgo": "Connect YouTube", "vz.s.hook": "Opening", "vz.s.look": "Picture", "vz.s.fresh": "Headline", "vz.s.length": "Length", "vz.s.new": "new", "vz.s.again": "used {n}×", "vz.cam.unused": "{n} not used yet", "vz.cam.none": "all used", "vz.cam.photos": "{n} photos", "vz.cam.videos": "videos",
});
Object.assign(I18N.ja, {
  "vz.pics": "画像", "vz.table": "表", "vz.view": "表示", "vz.week": "回 今週の再生", "vz.weekh": "投稿した日ごとの再生回数です。前の週は、先週の同じ時点での数字なので、そのまま比べられます。", "vz.this": "直近7日", "vz.last": "前の週の同じ時点", "vz.after": "{d} {t}以降", "vz.until": "{d} {t}まで",
  "vz.best": "いちばん見られた", "vz.next": "次に出る動画", "vz.stay": "見続けた人", "vz.these": "ここで作った動画", "vz.others": "ほかのショート", "vz.react": "いいね・コメント・保存", "vz.day": "{d}：再生{n}回、投稿{p}件",
  "vz.like": "この見た目で作った動画", "vz.pic": "あなたの動画", "vz.look": "見た目", "vz.recipe": "構成", "vz.words": "文字", "vz.length": "長さ", "vz.hour": "投稿する時間",
  "vz.worse": "見られにくい", "vz.usual": "いつも通り", "vz.better": "よく見られる", "vz.sure": "計測済み{n}件。小さな差は、{m}件ほどではっきりします。", "vz.hints": "早めの手がかり：まだ偶然かもしれません", "vz.bookedn": "件の予約", "vz.sofar": "右端は今週のここまでの分です", "vz.cam.more": "{m}分 · 直近30日 {r}本", "vz.posts": "{n}件", "vz.rej": "差し戻した理由", "vz.rejd": "{d}日で{n}件",
  "vz.per": "回 1投稿あたり", "vz.nonum": "再生回数は公開されません", "vz.nets": "投稿先ごと", "vz.netsh": "1投稿あたりの再生と、ここ数週間", "vz.more": "ほか{n}件",
  "vz.wait": "まだ数字がありません", "vz.booked": "YouTubeで予約中", "vz.typical": "ふつうは{n}回", "vz.bars": "新しい動画の再生回数", "vz.barsv": "よく見られた動画", "vz.subs": "人 登録者", "vz.total": "回 これまでの再生", "vz.videos": "本 動画", "vz.med": "ふつうは{n}回",
  "vz.ytnone": "チャンネルを、画像で。", "vz.ytsub": "YouTubeをつなぐと、動画ごとの再生回数がここに並びます。", "vz.ytgo": "YouTubeをつなぐ", "vz.s.hook": "出だし", "vz.s.look": "映像", "vz.s.fresh": "見出し", "vz.s.length": "長さ", "vz.s.new": "初めて", "vz.s.again": "{n}回目以降", "vz.cam.unused": "未使用 {n}本", "vz.cam.none": "すべて使用済み", "vz.cam.photos": "写真 {n}枚", "vz.cam.videos": "本の動画",
});
const vzL = () => (lang === "ja" ? "ja-JP" : "en-GB"), vzN = (x) => Number(x || 0).toLocaleString(vzL());
/** Photo Stories, Stories and the feed are one network to a viewer; so is its colour. */
const vzNet = (n) => (/^instagram|^photo-story$/.test(n) ? "instagram" : /^youtube/.test(n) ? "youtube" : /^photo-/.test(n) ? n.slice(6) : n);
/** A network in a chart. Black brands (TikTok, X, Threads) are light in the dark theme, or nobody would see them. */
const vzCol = (n) => (/^#(000|000000|101010)$/.test(netColor(n)) ? "light-dark(#101010, #e4e1d5)" : netColor(n));
const vzPic = (slug, video, w = 240) => shCover(slug, w) || (video ? `https://i.ytimg.com/vi/${encodeURIComponent(video)}/mqdefault.jpg` : "");
const vzImg = (src, alt = "") => (src ? `<img src="${esc(src)}" alt="${esc(alt)}" loading="lazy" decoding="async">` : `<span class="vz-nopic" aria-hidden="true">${ico("film")}</span>`);
const vzHref = (slug) => (/^vlog-\d+$/.test(slug) ? "#/videos" : (globalThis.PH_SETS || []).some((x) => x.id === slug) ? "#/photos" : `#/reel/${esc(slug)}`);
/** The mouse over its picture runs through the video (05-videos.js). */
const vzPlay = (slug) => { const r = overview.reels.find((x) => x.slug === slug), v = r ? reelVid(r) : ""; return v ? ` data-vid="${esc(v)}"` : ""; };
/** One whole in parts, each in its network's colour: [[network, number], …]. The names and numbers stand beside it or in its tip. */
function vzSeg(parts) {
  const on = parts.filter(([, v]) => v > 0), say = on.map(([n, v]) => `${netName(n)} ${vzN(v)}`).join(", ");
  return on.length ? `<span class="vz-seg" role="img" aria-label="${esc(say)}" title="${esc(say)}">${on.map(([n, v]) => `<i style="flex-grow:${v};background:${vzCol(n)}"></i>`).join("")}</span>` : "";
}
/** Pictures or the table: remembered, and the same choice on every page that has both. */
const vzTable = () => lsGet("lc.res.view", "pics") === "table";
const vzSwitch = () => `<div class="seg vz-switch" role="group" aria-label="${esc(tr("vz.view"))}">${[["pics", "grid"], ["table", "list"]].map(([k, i]) => `<button type="button" class="${(k === "table") === vzTable() ? "on" : ""}" aria-pressed="${(k === "table") === vzTable()}" data-vzview="${k}">${ico(i, "sm")}${esc(tr(`vz.${k}`))}</button>`).join("")}</div>`;
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-vzview]"); if (!b) return; try { localStorage.setItem("lc.res.view", b.dataset.vzview); } catch { /* private window */ } renderHome(true); });

/* ---- Learn › Overview ---- */
const VZ_OURS = netColor("youtube"), VZ_REST = "var(--mute)";  // the studio's own videos (all these cards are about YouTube), and what they are compared with
/** A share of a video's length, drawn as its time line: watched up to here. */
const vzFilm = (pct) => `<span class="vz-film"><i aria-hidden="true"><u style="width:${Math.min(100, pct)}%"></u></i>${pct} %</span>`;
/** The video a card speaks of, small beside it. */
function vzInsPic(k) {
  const V = insView, y = V?.youtube, yt = (x) => x?.id && `https://i.ytimg.com/vi/${encodeURIComponent(x.id)}/mqdefault.jpg`;
  const pic = k === "outside" ? yt(V.outside?.top?.[0]) : k === "hook" ? shCover(y?.hook?.examples?.[0]?.slug, 160) : k === "stalled" ? shCover(y?.stalled?.[0]?.slug, 160) : k === "live" ? yt({ id: /[?&]v=([\w-]+)|\/(?:live|shorts)\/([\w-]+)/.exec(V.convert?.live?.url || "")?.slice(1).find(Boolean) }) : k === "kept" || k === "watch" ? shCover(vzBestOf("reel"), 160) : "";
  return pic ? `<span class="vz-inspic">${vzImg(pic)}</span>` : "";
}
/** The most watched video of a kind, and its picture for a row about that kind. */
function vzBestOf(t) { let b = null; for (const x of tableView?.rows || []) if (!x.retired && Number(x.views) > (b?.views ?? 0) && postType(x) === t && shCover(x.slug)) b = x; return b?.slug || ""; }
function vzKindPic(t) {
  const out = insView?.outside, pic = t === "lapse" && out?.kind === "timelapse" && out.top?.[0]?.id ? `https://i.ytimg.com/vi/${encodeURIComponent(out.top[0].id)}/mqdefault.jpg` : shCover(vzBestOf(t), 80);
  return pic ? `<span class="vz-kpic">${vzImg(pic)}</span>` : '<span class="vz-kpic"></span>';
}
/** The week as columns: what each day's posts brought, in their networks' colours. The same posts, the same seven days and the same readings
    as the number above it (perf.week_views), so the columns add up to it; the days before stand as they stood at this point last week. */
function vzWeekHtml() {
  const w = weekViews.raw(); if (!w?.list) return tableView === undefined ? `<div class="vz-chart loading-block" role="status"><span class="spin"></span><span>${esc(tr("res.reading"))}</span></div>` : "";
  const W = 7 * 864e5, to = Date.parse(w.to) || Date.now(), name = (d, o) => new Date(d + "T12:00Z").toLocaleDateString(vzL(), { ...o, timeZone: "UTC" }), sum = { before: new Map(), now: new Map() };
  const side = (k, end) => {
    const days = []; for (let t = end - W; t <= end + 1; t += 864e5) { const d = wallOf(Math.min(t, end)).slice(0, 10); if (!days.includes(d)) days.push(d); }
    const by = new Map(days.map((d) => [d, { n: 0, v: 0, nets: new Map() }]));
    for (const [at, net, v] of w.list[k] || []) { const c = by.get(wallOf(Date.parse(at)).slice(0, 10)), n = vzNet(net); if (!c) continue; c.n++; c.v += v; c.nets.set(n, (c.nets.get(n) || 0) + v); sum[k].set(n, (sum[k].get(n) || 0) + v); }
    return { k, days, by, all: [...by.values()].reduce((a, c) => a + c.v, 0), clock: wallOf(end).slice(11, 16) };
  };
  const sides = [side("before", to - W), side("now", to)], tot = (n) => (sum.now.get(n) || 0) + (sum.before.get(n) || 0), order = [...new Set([...sum.now.keys(), ...sum.before.keys()])].filter(tot).sort((a, b) => tot(b) - tot(a)); if (!order.length) return "";
  const top = Math.max(1, ...sides.flatMap((s) => [...s.by.values()].map((c) => c.v))), mine = [...sum.now].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]);
  const col = (s, d, i) => { const c = s.by.get(d), last = i === s.days.length - 1, peak = s.days.reduce((a, b) => (s.by.get(b).v > s.by.get(a).v ? b : a)) === d;
    const day = name(d, { weekday: "short", day: "numeric", month: "short" }), say = tr("vz.day", { d: s.days.length > 7 && (i === 0 || last) ? tr(last ? "vz.until" : "vz.after", { d: day, t: s.clock }) : day, n: vzN(c.v), p: c.n });
    return `<span class="vz-day ${s.k === "now" ? (last ? "now" : "") : "was"}" tabindex="${s.k === "now" && last ? 0 : -1}" role="img" aria-label="${esc(say)}" title="${esc(`${say}\n${order.filter((k) => c.nets.get(k)).map((k) => `${netName(k)} ${vzN(c.nets.get(k))}`).join("\n")}`)}">
      <span class="vz-stack">${peak && c.v ? `<b>${vzN(c.v)}</b>` : ""}${order.filter((k) => c.nets.get(k)).map((k) => `<i style="height:${(100 * c.nets.get(k) / top).toFixed(2)}%;background:${vzCol(k)}"></i>`).reverse().join("")}</span><small>${esc(name(d, { weekday: "narrow" }))}</small></span>`; };
  return `<div class="vz-chart" role="group" aria-label="${esc(tr("vz.weekh"))}">${sides.map((s) => `<div><div class="vz-days">${s.days.map((d, i) => col(s, d, i)).join("")}</div><span class="vz-axis">${esc(tr(s.k === "now" ? "vz.this" : "vz.last"))} <b>${vzN(s.all)}</b></span></div>`).join("")}</div>
    <div class="vz-key">${mine.slice(0, 6).map(([k, v]) => `<span>${netLogo(chOf(k), "sm")}<b>${Math.max(1, Math.round(100 * v / sides[1].all))}%</b><span class="sr">${esc(netName(k))}</span></span>`).join("")}${why("vz.weekh")}</div>`;
}
/* One stop for the Tab key; the arrows walk the days. */
document.addEventListener("keydown", (e) => { const d = e.target.closest?.(".vz-day"), go = { ArrowLeft: -1, ArrowRight: 1 }[e.key]; if (!d || !go) return;
  const all = [...d.closest(".vz-chart").querySelectorAll(".vz-day")], to = all[all.indexOf(d) + go]; if (to) { e.preventDefault(); d.tabIndex = -1; to.tabIndex = 0; to.focus(); } });
const vzPeople = (pct, label, cls) => `<div class="vz-ppl ${cls}" role="img" aria-label="${esc(`${label}: ${pct}%`)}"><span>${esc(label)}</span><i><u style="width:${Math.min(100, pct)}%"></u></i><b>${pct}%</b></div>`;
/** These never say how many watched. Any other network without a number has just not been read yet. */
const vzNever = (n) => /^(bluesky|gbp|line|line-voom|line-oa)$/.test(vzNet(n));
/** The head of Overview: the week as a chart, the video that did best, the one that goes out next, and who stays. */
function resTopHtml() {
  const R = reachView, wv = weekViews(); if (!R && !wv) return `<div class="rtiles">${loadingHtml(tr("nav.results"))}</div>`;  // BL-067: not "Loading Reading the numbers…"
  const best = (R?.networks || []).filter((x) => x.best).map((x) => ({ ...x.best, network: x.network })).sort((a, b) => (b.score || 0) - (a.score || 0))[0];
  const now = Date.now(), booked = postsLog.filter((x) => isBooked(x, now)).sort((a, b) => new Date(a.at) - new Date(b.at)), first = booked[0];
  // One moment however it is written: YouTube and its Instagram Story are stored as 18:00+08:00, the rest as 19:00+09:00.
  const nets = first ? [...new Set(booked.filter((x) => x.slug === first.slug && Date.parse(x.at) === Date.parse(first.at)).map((x) => chOf(x.network)))] : [];
  const poster = (href, slug, head, foot, video) => `<a class="vz-poster" href="${href}"${vzPlay(slug)}><span class="vz-cap">${esc(head)}</span>${vzImg(vzPic(slug, video, 480))}<span class="vz-on">${foot}</span><b class="clamp" lang="ja">${esc(reelName(slug))}</b></a>`;
  // 30 Nov 2026 (an outside review): views are not the goal; how many viewers stay is (perf.py kept_share).
  const kept = insView?.youtube?.kept, tip = kept ? `${kept.outside ? tr("p30_rs.keptvs", { o: kept.outside.pct, n: kept.n }) : tr("p30_rs.keptn", { n: kept.n })}. ${tr("p30_rs.kepthint")}` : "";
  const change = !wv ? "" : wv.pct == null ? `<em class="${wv.tone}">${esc(wv.label)}</em>` : `<em class="${wv.tone}">${wv.pct >= 0 ? "▲" : "▼"} ${Math.abs(wv.pct)}%</em>`;
  return `<section class="vz-hero">
    <div class="vz-wk"><p class="vz-big" title="${esc(wv ? `${wv.label}. ${wv.foot}. ${wv.def || ""}` : tr("rs.weekhint"))}">${wv ? `<b>${vzN(wv.now)}</b><span>${esc(tr("vz.week"))}</span>` : ""}${change}</p>${vzWeekHtml()}</div>
    ${best ? poster(vzHref(best.slug), best.slug, tr("vz.best"), `${netLogo(chOf(best.network), "sm")}<strong>${vzN(best.views ?? best.reactions)}</strong>`) : ""}
    ${first ? poster("#/posting", first.slug, tr("vz.next"), `<strong>${esc(whenText(first.at).replace(/ [A-Z]{3,4}$/, ""))}</strong><span>${nets.map((k) => netLogo(k, "sm")).join("")}</span>`) : ""}
    <div class="vz-side">${kept ? `<div class="vz-stay"><h3>${esc(tr("vz.stay"))} ${whyText(tip)}</h3>${vzPeople(kept.pct, tr("vz.these"), "mine")}${kept.outside ? vzPeople(kept.outside.pct, tr("vz.others"), "") : ""}</div>` : ""}
      <div class="vz-two"><a href="#/results/posts" title="${esc(R ? `${tr("rs.reactsub", { v: vzN(R.totals.views), p: vzN(R.totals.measured), d: R.days || 60 })}. ${resSayText()}` : "")}">${ico("chat")}<b>${R ? vzN(R.totals.reactions) : "–"}</b><span>${esc(tr("vz.react"))}</span></a>
      <a href="#/posting">${ico("cal")}<b>${vzN(booked.length)}</b><span>${esc(tr("vz.bookedn"))}</span></a></div></div>
  </section>`;
}

/* ---- Learn › What to try next ---- */
/** "12-16 s", "under 12 s", "over 60 s" as two ends in seconds. */
const vzSpan = (v) => { const m = (String(v).match(/\d+/g) || []).map(Number); return /^under/.test(v) ? [0, m[0]] : /^over/.test(v) ? [m[0], 75] : [m[0] || 0, m[1] || m[0] || 0]; };
/** Where the words sit in the picture, drawn. */
function vzWordsPic(style) {
  const r = (x, y, w, h) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="1"/>`, at = { column: r(21, 6, 3, 22) + r(15, 6, 3, 16), centre: r(7, 20, 18, 4) + r(10, 27, 12, 3), lower: r(6, 36, 20, 4) + r(6, 43, 13, 3), split: r(7, 7, 18, 4) + r(7, 42, 18, 4) }[style] || r(7, 20, 18, 4);
  return `<svg class="vz-dr" viewBox="0 0 32 54" aria-hidden="true"><rect class="f" x="1.5" y="1.5" width="29" height="51" rx="3"/>${at}</svg>`;
}
/** The hour on a day's round: midnight at the top, the hours meant in full colour. */
function vzClock(v) {
  const [a, b] = (String(v).match(/\d+/g) || [0, 0]).map(Number), p = (h, r) => { const t = (h / 24) * 2 * Math.PI; return `${(20 + r * Math.sin(t)).toFixed(1)},${(20 - r * Math.cos(t)).toFixed(1)}`; };
  return `<svg class="vz-dr" viewBox="0 0 40 40" aria-hidden="true"><circle class="t" cx="20" cy="20" r="15"/><path class="a" d="M${p(a, 15)}A15,15 0 ${(b - a + 24) % 24 > 12 ? 1 : 0} 1 ${p(b, 15)}"/>${[0, 6, 12, 18].map((h) => `<path class="k" d="M${p(h, 9)}L${p(h, 11)}"/>`).join("")}</svg>`;
}
/** One idea as a card: a real video with that look, and its choices drawn beside it. */
function vzTryCard(x, i) {
  const reels = (overview?.reels || []).filter((r) => r.hook && !r.house).sort((a, b) => (b.updated || 0) - (a.updated || 0)), like = x.look && reels.find((r) => r.look === x.look && r.status !== "rejected"), r = like || reels[i];
  // An hour (or look…) with no proof yet, in a suggestion that follows something else, says it is a test (BL-264).
  const test = (k) => x.mode === "learned" && /^exploring/.test(x.why?.[k] || ""), STYLE = { column: "res.s.column", centre: "res.s.centre", lower: "res.s.lower", split: "res.s.split" };
  const row = (k, key, pic, text, tip = "") => (text ? `<li${tip ? ` title="${esc(tip)}"` : ""}>${pic}<span><small>${esc(tr(key))}</small><b>${esc(text)}</b>${test(k) ? `<em>${esc(tr("res.m.explore"))}</em>` : ""}</span></li>` : "");
  const [lo, hi] = vzSpan(x.length || ""), sent = x.look && rbRej?.looks?.[x.look] >= 2 ? `<span class="tag t-mismatch rb-rejtag">${esc(tr("rb.rej.tag", { n: rbRej.looks[x.look], d: rbRej.days || RB_REJ_DAYS }))}</span>` : "";
  return `<li class="vz-try ${x.mode === "learned" ? "known" : ""}"><span class="vz-trypic"${r ? vzPlay(r.slug) : ""}>${vzImg(r ? vzPic(r.slug, "", 300) : "")}<em>${esc(tr(x.mode === "learned" ? "res.m.learned" : "res.m.explore"))}</em>${r ? `<small>${esc(tr(like ? "vz.like" : "vz.pic"))}</small>` : ""}</span>
    <ul>${row("look", "vz.look", ico("sparkle"), x.look && nameOf("looks", x.look), NAMES.looks[x.look]?.what)}${row("recipe", "vz.recipe", ico("clapper"), x.recipe && x.recipe !== "none" && nameOf("recipes", x.recipe), NAMES.recipes[x.recipe]?.what)}
      ${row("style", "vz.words", vzWordsPic(x.style), x.style && (STYLE[x.style] ? tr(STYLE[x.style]) : x.style))}${row("length", "vz.length", `<span class="vz-rule" aria-hidden="true"><i style="left:${(100 * lo / 75).toFixed(1)}%;width:${(100 * Math.max(3, hi - lo) / 75).toFixed(1)}%"></i></span>`, x.length && rbLen(x.length))}
      ${row("hour", "vz.hour", vzClock(x.hour), x.hour && `${x.hour}${lang === "ja" ? "時" : ":00"}`, perfSuggest?.zone)}</ul>${sent}
    <button type="button" class="rb-make" data-rbmake="${i}" title="${esc(Object.values(x.why || {}).join("\n"))}" data-kind="make">${ico("clapper", "sm")}${esc(tr("rb.make"))}</button></li>`;
}
/** What helped and what held back, on one line from "watched less" to "watched more": the dot is the result so far, the bar how sure it is.
    What could still be luck stands apart, and says so. */
function vzProof(pv) {
  const at = (m) => Math.max(0, Math.min(100, 50 + 50 * Math.log2(Math.max(m, 0.05)) / 1.5)).toFixed(1), sure = [...(pv.worked || []), ...(pv.didnt || [])], hints = pv.hints || [];
  const row = (e) => { if (!paceEnough(e) || !e.mult) return `<li><b>${esc(findLabel(e))}</b><span class="vz-few">${esc(tr("pace_r.few", { n: e.posts || 0, m: paceNeed(e) }))}</span><small></small></li>`;
    const lo = e.low || e.mult, hi = e.high || e.mult, tone = /uncertain/.test(e.verdict || "") ? "" : /helps/.test(e.verdict) ? "up" : /holds back/.test(e.verdict) ? "down" : "";
    return `<li class="${tone}" title="${esc(findSentence(e))}" tabindex="0"><b>${esc(findLabel(e))}</b><span class="vz-line" role="img" aria-label="${esc(findSentence(e))}"><i style="left:${at(lo)}%;right:${(100 - at(hi)).toFixed(1)}%"></i><u style="left:${at(e.mult)}%"></u></span><small>${e.mult.toFixed(1)}×</small></li>`; };
  const list = (all, n) => `<ul>${all.slice(0, n).map(row).join("")}</ul>${all.length > n ? `<details class="vz-rest-of"><summary>${esc(tr("vz.more", { n: all.length - n }))}</summary><ul>${all.slice(n).map(row).join("")}</ul></details>` : ""}`;
  const need = 2 * (pv.noise?.postsNeeded || 0), scale = `<p class="vz-scale" aria-hidden="true"><span>◀ ${esc(tr("vz.worse"))}</span><span>${esc(tr("vz.better"))} ▶</span>${[[0.5, "0.5×"], [1, tr("vz.usual")], [2, "2×"]].map(([m, t]) => `<i style="left:${at(m)}%">${esc(t)}</i>`).join("")}</p>`;
  return `${sure.length ? `<div class="vz-proof">${scale}${list(sure, 6)}</div>` : ""}${hints.length ? `<div class="vz-proof hint"><h3>${esc(tr("vz.hints"))} ${whyText(tr("t43_hintsnote", { p: learnBar() }))}</h3>${sure.length ? "" : scale}${list(hints, 4)}</div>` : ""}
    ${need ? `<div class="vz-sure">${meterHtml(pv.measured, need)}<span>${esc(tr("vz.sure", { n: vzN(pv.measured), m: vzN(need) }))}</span>${whyText(tr("p42_noise", { x: pv.noise.spread, m: pv.noise.mult, n: insN(pv.noise.postsNeeded), p: learnBar() }))}</div>` : ""}`;
}
/* ---- Where a video is: one colour and one sign, on the wall of videos and its tabs ---- */
const VZ_ST = { draft: "type", making: "refresh", review: "eye", topost: "check", ready: "check", scheduled: "cal", posted: "send", skip: "x" };
const vzState = (st, say, sec) => `<span class="wl-meta vz-st s-${st}">${ico(VZ_ST[st] || "film", "sm")}<span>${esc(say.replace(/ [A-Z]{3,4}$/, ""))}</span><span class="wl-sec">${sec}s</span></span>`;
/* ---- Review ---- */
/** What the checks found, drawn: ten steps for the marks out of ten, a sign for the headline, the length on one minute. */
function vzScore(sc) {
  const P = sc?.parts || {}, mark = (k, v) => `<li><span>${esc(tr("vz.s." + k))}</span><i class="vz-ten" aria-hidden="true">${Array.from({ length: 10 }, (_, i) => `<u class="${i < Math.round(v) ? (v >= 7 ? "hi" : v >= 4 ? "mid" : "lo") : ""}"></u>`).join("")}</i><b>${v}<small>/10</small></b></li>`;
  const li = [P.hook ? mark("hook", P.hook.value) : "", P.look ? mark("look", P.look.value) : "",
    P.fresh ? `<li><span>${esc(tr("vz.s.fresh"))}</span><b class="${P.fresh.value > 0 ? "bad" : "good"}">${ico(P.fresh.value > 0 ? "refresh" : "check", "sm")}${esc(P.fresh.value > 0 ? tr("vz.s.again", { n: P.fresh.value }) : tr("vz.s.new"))}</b></li>` : "",
    P.length ? `<li><span>${esc(tr("vz.s.length"))}</span><i class="vz-min" aria-hidden="true"><u style="width:${Math.min(100, P.length.value / 0.6).toFixed(0)}%"></u></i><b>${P.length.value}<small>s</small></b></li>` : ""].filter(Boolean);
  return li.length ? `<ul class="vz-score" title="${esc(scoreTitle(sc))}">${li.join("")}</ul>` : "";
}
const vzRejIcon = (k) => VZ_REJ[Object.keys(VZ_REJ).find((x) => k.includes(x))] || "x";
/** The same reasons as Learn shows, small, under the list of what waits. */
const vzRejSmall = (by, keys) => { const on = keys.filter((k) => by?.[k]).sort((a, b) => by[b] - by[a]), top = by[on[0]] || 1;
  return `<ul class="vz-rejs">${on.map((k) => `<li>${ico(vzRejIcon(k), "sm")}<span>${esc(tr("td_rv.r." + k))}</span><i><u style="width:${(100 * by[k] / top).toFixed(0)}%"></u></i><b>${by[k]}</b></li>`).join("")}</ul>`; };
/* ---- Footage: each camera, its videos as one bar, the part no reel has used in green ---- */
const vzCamIcon = (c) => (/dji|drone|mavic/i.test(`${c.family} ${c.camera}`) ? "drone" : /phone|pixel|xiaomi|galaxy/i.test(`${c.family} ${c.camera}`) ? "phone" : "camera");
function vzCams(list, more) {
  const max = Math.max(1, ...list.map((c) => c.videos)), by = [...list].sort((a, b) => b.videos - a.videos || b.photos - a.photos);
  return `<ul class="vz-cams">${by.map((c) => `<li><em>${ico(vzCamIcon(c))}</em><b>${esc(c.camera)}</b>${c.videos ? `<strong>${vzN(c.videos)} <small>${esc(tr("vz.cam.videos"))}</small></strong><i aria-hidden="true"><u style="width:${(100 * c.unused / max).toFixed(1)}%"></u><s style="width:${(100 * (c.videos - c.unused) / max).toFixed(1)}%"></s></i>` : ""}
    <span>${[c.videos ? (c.unused ? tr("vz.cam.unused", { n: vzN(c.unused) }) : tr("vz.cam.none")) : "", c.photos ? tr("vz.cam.photos", { n: vzN(c.photos) }) : ""].filter(Boolean).map(esc).join(" · ")}</span><span title="${esc(more(c))}">${esc(more(c).split(" · ").pop())}</span></li>`).join("")}</ul>`;
}
const VZ_REJ = { repeat: "refresh", hook: "clock", start: "clock", clip: "film", words: "type", note: "chat" };
/** Why videos were sent back, most first. */
function rbRejLine() {
  rbRejLoad();
  const R = rbRej; if (!R?.total) return "";
  const by = Object.entries(R.by || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]), top = by[0]?.[1] || 1;
  const looks = Object.entries(R.looks || {}).filter(([k, n]) => k && n >= 2).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${nameOf("looks", k)} ${n}`).join(lang === "ja" ? "・" : " · ");
  return `<div class="vz-rej"><h3>${esc(tr("vz.rej"))} <small>${esc(tr("vz.rejd", { n: R.total, d: R.days || RB_REJ_DAYS }))}</small> <a class="linkish" href="#/review">${esc(tr("sub.review"))} ›</a></h3>
    <ul>${by.map(([k, n]) => `<li>${ico(vzRejIcon(k), "sm")}<span>${esc(tr("td_rv.r." + k))}</span><i><u style="width:${(100 * n / top).toFixed(1)}%"></u></i><b>${n}</b></li>`).join("")}</ul>${looks ? `<p class="meta">${esc(tr("rb.rej.looks", { list: looks }))}</p>` : ""}</div>`;
}

/* ---- Learn › Where views come from ---- */
/** A tile for each network: views a post, its weeks as columns in its colour, and the video that did best there. */
function vzNetsHtml(R) {
  const rows = (R?.networks || []).filter((x) => x.out > 0).sort((a, b) => (b.avgViews || 0) - (a.avgViews || 0) || b.reactions - a.reactions); if (rows.length < 2) return "";
  return `<section class="vz-netsec"><h2>${esc(tr("vz.nets"))}${why("vz.netsh")}</h2><ul class="vz-nettiles">${rows.map((x) => {
    const w = weeklyOf(x.network), top = Math.max(1, ...(w?.wk || [0])), say = w ? `${tr("wk.aria", { net: netName(x.network), list: w.wk.map(vzN).join(", ") })}. ${tr("vz.sofar")}` : "";
    return `<li style="--nc:${vzCol(x.network)}"><a href="#/posting/schedule/${esc(x.network)}" data-lanenet="${esc(x.network)}" title="${esc(tr("rf.lane", { net: netName(x.network) }))}">${netLogo(chOf(x.network))}<b>${esc(netName(x.network))}</b><small>${esc(tr("vz.posts", { n: x.out }))}</small></a>
      ${x.hasViews ? `<p><b>${vzN(Math.round(x.avgViews || 0))}</b><span>${esc(tr("vz.per"))}</span></p>` : `<p><span>${esc(tr(x.reactions ? "rf.reacts" : vzNever(x.network) ? "vz.nonum" : "vz.wait", { n: vzN(x.reactions) }))}</span></p>`}
      <span class="vz-cols${tableView === undefined && x.hasViews ? " wait" : ""}"${say ? ` role="img" aria-label="${esc(say)}" title="${esc(say)}"` : ""}>${(w?.wk || (tableView === undefined && x.hasViews ? Array(8).fill(top / 2) : [])).map((v, i, a) => `<i class="${i === a.length - 1 ? "now" : ""}" style="height:${Math.max(3, 100 * v / top).toFixed(1)}%"></i>`).join("")}</span>
      ${x.best && x.best.slug ? `<a class="vz-bestin" href="${vzHref(x.best.slug)}" title="${esc(`${tr("rf.f.best")}: ${reelName(x.best.slug)}`)}">${vzImg(vzPic(x.best.slug, "", 120))}<strong>${vzN(x.best.views ?? x.best.reactions)}</strong></a>` : ""}</li>`; }).join("")}</ul></section>`;
}

/* ---- Learn › Every post ---- */
/** A video once, with everything it got: its views (or its reactions, when those are sorted) in the colours of the networks they came from. */
function vzPosts(rows) {
  const m = new Map(), f = tblSort === "reactions" ? "reactions" : "views";
  for (const x of rows) { const g = m.get(x.slug) || { slug: x.slug, rows: [], sum: 0, at: 0, read: false, best: [], video: "", title: "", nets: new Map() };
    const k = vzNet(x.network), v = x.measured && x[f] != null ? Number(x[f]) : null; if (v != null) { g.read = true; g.sum += v; } g.nets.set(k, v == null ? g.nets.get(k) ?? null : (g.nets.get(k) || 0) + v);
    g.rows.push(x); g.at = Math.max(g.at, Date.parse(x.at) || 0); if (x.best) g.best.push(k); g.video ||= x.video || ""; g.title ||= (lang === "ja" && x.titleJa) || x.title || ""; m.set(x.slug, g); }
  const key = tblSort === "at" ? (g) => g.at : (g) => (g.read ? g.sum : -1);
  return [...m.values()].sort((a, b) => key(b) - key(a));
}
function vzPostsHtml(rows) {
  const all = vzPosts(rows), { cols } = shRoom(innerWidth - 40, winH(), 138), size = cols * 3, shown = tblAll ? all : all.slice(0, size), re = tblSort === "reactions";
  return `<ul class="vz-posts" style="--cols:${cols}">${shown.map((g) => {
    const nets = [...g.nets].sort((a, b) => (b[1] ?? -1) - (a[1] ?? -1)), r = overview.reels.find((y) => y.slug === g.slug), name = r ? vxTitle(r) : g.title || reelName(g.slug), kind = postType(g.rows[0]);
    const no = !re && nets.every(([n]) => vzNever(n)), say = g.read ? `${vzN(g.sum)} ${tr(re ? "tb.s.reactions" : "tb.views")}` : tr(no ? "vz.nonum" : "vz.wait"), val = (v) => (v == null ? "–" : vzN(v));
    return `<li><a class="vz-pic" href="${vzHref(g.slug)}"${vzPlay(g.slug)} title="${esc(say)}" aria-label="${esc(`${name}: ${say}`)}">${vzImg(vzPic(g.slug, g.video, 300))}${g.best.length ? `<em>${[...new Set(g.best)].map((n) => netLogo(chOf(n), "sm")).join("")}${esc(tr("tb.best"))}</em>` : ""}<span class="vz-k" title="${esc(tr(`vx.one.${kind}`))}">${ico(VX_ICON[kind] || "film", "sm")}</span>${g.read ? `<strong>${re ? ico("chat", "sm") : ""}${vzN(g.sum)}</strong>` : `<strong class="no">${no ? esc(tr("vz.nonum")) : ico("hourglass", "sm")}</strong>`}</a>
      ${vzSeg(nets) || '<span class="vz-seg none"></span>'}<span class="vz-from">${nets.slice(0, 2).map(([n, v]) => `<span>${netLogo(chOf(n), "sm")}${val(v)}</span>`).join("")}${nets.length > 2 ? `<small title="${esc(nets.slice(2).map(([n, v]) => `${netName(n)} ${val(v)}`).join(", "))}">+${nets.length - 2}</small>` : ""}</span><b class="clamp" lang="ja" title="${esc(name)}">${esc(name)}</b></li>`; }).join("")}</ul>
    ${all.length > size ? `<button type="button" class="linkish" data-tblall="1">${tblAll ? tr("tb.less") : tr("tb.more", { n: all.length })}</button>` : ""}`;
}

/* ---- Learn › YouTube ---- */
/** The channel's videos as columns standing on their own pictures; what is only booked has no number yet and stands apart. */
function vzTubeHtml(c, items) {
  const out = items.filter((v) => !v.booked && v.privacy !== "private"), booked = items.filter((v) => v.booked).sort((a, b) => Date.parse(a.booked) - Date.parse(b.booked)), by = tblSort === "views";
  const room = shRoom(innerWidth - 40, winH(), innerWidth > 700 ? 76 : 64), n = Math.max(4, innerWidth > 700 ? room.cols : Math.floor((innerWidth - 44) / 66)), list = [...out].sort((a, b) => (by ? (b.views || 0) - (a.views || 0) : Date.parse(b.at) - Date.parse(a.at))).slice(0, n), top = Math.max(1, ...list.map((v) => v.views || 0));
  const med = [...out].map((v) => v.views || 0).sort((a, b) => a - b)[Math.floor(out.length / 2)] || 0, link = (v) => (v.slug ? vzHref(v.slug) : escUrl(v.url)), ext = (v) => (v.slug ? "" : ' target="_blank" rel="noopener"');
  const bk = c.byKind || {}, parts = ["short", "long", "live"].filter((k) => bk[k]?.videos), all = parts.reduce((a, k) => a + bk[k].views, 0) || 1;
  return `<h3 class="vz-h">${esc(tr("ch.whole"))}</h3><div class="vz-tubehead"><p><b>${vzN(c.subscribers)}</b><span>${esc(tr("vz.subs"))}</span></p><p><b>${vzN(c.views)}</b><span>${esc(tr("vz.total"))}</span></p>
      <div class="vz-kinds"><span class="vz-seg" aria-hidden="true">${parts.map((k) => `<i class="k-${k}" style="flex-grow:${bk[k].views || 1}"></i>`).join("")}</span>${parts.map((k) => `<span title="${esc(tr("ch.kline", { n: bk[k].videos, v: vzN(bk[k].views), m: vzN(bk[k].median), l: vzN(bk[k].likes), c: vzN(bk[k].comments) }))}"><i class="k-${k}"></i><b>${esc(tr(CH_KIND[k]))}</b> ${vzN(bk[k].views)} <small>${Math.round(100 * bk[k].views / all)}% · ${vzN(bk[k].videos)}</small></span>`).join("")}</div></div>
    ${list.length ? `<h3 class="vz-h">${esc(tr(by ? "vz.barsv" : "vz.bars"))}${med ? `<small class="vz-medkey">${esc(tr("vz.typical", { n: vzN(med) }))}</small>` : ""}<label class="meta">${tr("tb.sort")} <select data-tblsort>${["at", "views"].map((k) => `<option value="${k}" ${k === (by ? "views" : "at") ? "selected" : ""}>${tr(TB_SORT[k])}</option>`).join("")}</select></label></h3>
    <div class="vz-tube" style="--n:${list.length}">${med && med < top ? `<span class="vz-med" style="--m:${(med / top).toFixed(4)}"></span>` : ""}${list.map((v) => `<a href="${link(v)}"${ext(v)} title="${esc(`${v.title}\n${vzN(v.views)} · ${whenText(v.at)}${v.avgPct != null ? ` · ${tr("tb.pct")} ${Math.round(v.avgPct)}%` : ""}`)}" aria-label="${esc(`${v.title}: ${vzN(v.views)}`)}"><span><b>${vzN(v.views)}</b><i class="k-${v.kind}" style="height:${Math.max(0.6, 100 * (v.views || 0) / top).toFixed(2)}%"></i></span>${vzImg(vzPic(v.slug || "", v.id, 160))}</a>`).join("")}</div>` : ""}
    ${booked.length ? `<h3 class="vz-h">${ico("cal", "sm")} ${esc(tr("vz.booked"))} <small>${booked.length}</small></h3><div class="vz-shelf">${booked.slice(0, n).map((v) => `<a href="${link(v)}"${ext(v)} title="${esc(`${v.title}\n${whenText(v.booked)}`)}">${vzImg(vzPic(v.slug || "", v.id, 160))}<small>${esc(new Date(v.booked).toLocaleDateString(vzL(), { day: "numeric", month: "short", timeZone: audTz() }))}</small></a>`).join("")}${booked.length > n ? `<a class="vz-rest" href="#/posting">+${booked.length - n}</a>` : ""}</div>` : ""}`;
}
