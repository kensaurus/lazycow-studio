/* ---------- The windows of the top bar as pictures (docs/room.md, "A colour means one thing") ----------
   What needs you, what comes next, the menu behind the three dots, the projects and the computer check were lists of sentences.
   Each line has its picture now: the video, the network or the sign of the work, its state in colour and one button. */
Object.assign(I18N.en, {
  "hx.w.reels": "videos", "hx.w.longs": "long videos", "hx.w.photos": "photo posts", "hx.w.apps": "apps", "hx.w.booked": "booked", "hx.w.one": "One reel takes", "hx.w.free": "{a} of {b} GB free", "hx.m.news": "Posts: next and news",
});
Object.assign(I18N.ja, {
  "hx.w.reels": "動画", "hx.w.longs": "長い動画", "hx.w.photos": "写真投稿", "hx.w.apps": "アプリ", "hx.w.booked": "予約", "hx.w.one": "1本の書き出し", "hx.w.free": "{b} GBのうち空き{a} GB", "hx.m.news": "投稿の予定とお知らせ",
});

/** The video and the network a line is about, found in its address, its key or its words. */
function hxAbout(words) {
  const s = ` ${words} `, r = overview.reels.filter((x) => x.slug.length > 5 && s.includes(x.slug)).sort((a, b) => b.slug.length - a.slug.length)[0];
  const rest = r ? s.split(r.slug).join(" ") : s, low = rest.toLowerCase(), net = Object.keys(NET_NAME).filter((n) => chanOf(n) && (new RegExp(`(^|[^a-z])${n}([^a-z]|$)`).test(low) || (NET_NAME[n].length > 2 && rest.includes(NET_NAME[n])))).sort((a, b) => b.length - a.length)[0];
  return { slug: r?.slug || "", net: net || "" };
}
const HX_GROUP = { signin: "link", posting: "send", making: "clapper", numbers: "wave", ideas: "bulb" };
/** One thing that needs you: its picture, its colour (red stopped, yellow look, outlined to do), one button. */
function hxProblem(x, also, WNs, group = "") {
  const a = hxAbout(`${x.key} ${x.fix?.href || ""} ${x.text} ${x.detail || ""}`), cov = a.slug && shCover(a.slug, 160);
  return `<li class="wn-it ${x.lv} hx-prob"><span class="hx-pp" aria-hidden="true">${cov ? vzImg(cov) : a.net ? netLogo(chOf(a.net)) : ico(HX_GROUP[x.grp] || "alert")}${cov && a.net ? `<em>${netLogo(chOf(a.net), "sm")}</em>` : ""}</span>
    <div>${group ? `<span class="hx-pg">${esc(group)}</span>` : ""}<p>${ico(x.lv === "todo" ? "clock" : "alert", "sm")}<b>${esc(x.text)}</b>${x.dismiss ? `<button type="button" class="icon tc-ib-x" data-kind="quiet" data-probdismiss="${esc(x.dismiss)}" title="${esc(tr("wn.dismiss"))}" aria-label="${esc(tr("wn.dismiss"))}: ${esc(x.text)}">${ico("x", "sm")}</button>` : ""}</p>${x.detail ? `<small title="${esc(x.detail)}">${esc(x.detail)}</small>` : ""}<span class="hx-pa">${WNs.fixHtml(x.fix, x.lv === "red" ? "primary" : "")}${also}</span></div></li>`;
}

/* ---- The bell ---- */
function hxBell(up, probs) {
  const next = up.map((p, i) => `<a class="nrow hx-up" href="${vzHref(p.slug)}" title="${esc(`${reelName(p.slug)} · ${NET_NAME[p.network] || p.network} · ${whenText(p.at)}`)}"><span class="hx-uc">${hxPic(vzImg(shCover(p.slug, 240)), !overviewLoaded)}<em>${netLogo(chOf(p.network), "sm")}</em></span><b>${esc(untilText(p.at))}</b><small>${esc(whenText(p.at))}</small>${i ? "" : `<span class="sr">${esc(reelName(p.slug))}</span>`}</a>`).join("");
  const line = (x) => { const a = hxAbout(`${x.text} ${x.href || ""}`), cov = a.slug && shCover(a.slug, 120), words = a.slug ? x.text.split(a.slug).join(reelName(a.slug)) : x.text, tag = x.href ? "a" : "div";
    return `<${tag} ${x.href ? `href="${escUrl(x.href)}" ${x.href.startsWith("#") ? "" : 'target="_blank" rel="noopener"'}` : ""} class="nrow hx-news n-${x.tone}"><span class="hx-nc" aria-hidden="true">${cov ? vzImg(cov) : a.net ? netLogo(chOf(a.net)) : ico(x.tone === "info" ? "cal" : "send")}<em>${ico(x.tone === "bad" ? "alert" : x.tone === "ok" ? "check" : "cal", "sm")}</em></span><span class="ntext"><span>${esc(words)}</span><small>${esc(new Date(x.t).toLocaleString(vzL(), { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }))}</small></span></${tag}>`; };
  return `${probs ? `<button type="button" class="tc-bell-ib hx-bellp" data-probopen="1" data-kind="open">${ico("alert")}<span>${esc(tr("tc.bell.inbox", { n: probs }))}</span></button>` : ""}<h4>${ico("cal", "sm")} ${tr("news.upnext")}</h4>
    ${up.length ? `<div class="hx-ups">${next}</div>` : `<p class="meta">${tr(postsLoaded ? "news.none" : "rd.reading")}</p>`}
    <h4>${ico("bell", "sm")} ${tr("news.happened")}</h4>${news.length ? news.slice(0, 12).map(line).join("") : `<p class="meta">${tr("news.empty")}</p>`}`;
}

/* ---- The projects ---- */
function hxProject(w) {
  const facts = [["film", w.reels, "hx.w.reels"], ["play", w.longs, "hx.w.longs"], ["image", w.photos, "hx.w.photos"], ["phone", new Set(w.apps || []).size, "hx.w.apps"]].filter(([, n]) => n);
  const ps = (projView?.list || []).find((x) => x.id === w.id)?.posts;
  return `<span class="hx-pf">${facts.map(([i, n, k]) => `<span title="${esc(tr(k))}">${ico(i, "sm")}<b>${vzN(n)}</b><small>${esc(tr(k))}</small></span>`).join("")}${ps?.booked ? `<span class="bk" title="${esc(ps.next ? tr("ws.next", { t: whenText(ps.next.at) }) : "")}">${ico("cal", "sm")}<b>${vzN(ps.booked)}</b><small>${esc(tr("hx.w.booked"))}</small></span>` : ""}</span>`;
}

/* ---- Can this computer run the studio? ---- */
const HX_CHECK = { cpu: "flow", ram: "layers", disk: "save", python: "gear", ffmpeg: "film", data: "folder", media: "folder", helper: "search", gpu: "sparkle" };
/** A check as a tile: its sign, its state in colour, and for the memory how full it is. */
function hxCheck(c, label, found, fix) {
  const tone = { ok: "good", slow: "wait", unknown: "none" }[c.level] || "bad", ram = c.id === "ram" && /^([\d.]+) GB \(([\d.]+) GB free/.exec(c.found || ""), room = c.id === "disk" && /about (\d+) more reels/.exec(c.found || "");
  return `<li class="check ${c.level} t-${tone}"><span class="hx-ci" aria-hidden="true">${ico(HX_CHECK[c.id] || "globe")}</span><div><p><b>${esc(label)}</b><i>${ico(tone === "good" ? "check" : tone === "none" ? "clock" : "alert", "sm")}</i></p>${ram ? `${sdBar(1 - ram[2] / ram[1], tone)}<small>${esc(tr("hx.w.free", { a: ram[2], b: ram[1] }))}</small>` : room ? `<strong>${vzN(+room[1])}<small>${esc(tr("hx.w.reels"))}</small></strong><small>${esc(found.split(/ · /)[0])}</small>` : `<small title="${esc(found)}">${esc(found)}</small>`}${fix ? `<span class="fix">${esc(fix)}</span>` : ""}</div></li>`;
}
