/* ---------- The showing (docs/room.md, "The videos fill the room") ----------
   The owner, 25 Dec 2026, on Post › List: "the uiux is not immersive anymore?" It was white cards with stamps for pictures on
   a flat colour, half the window empty. A page about videos is now made of them: Post › List and Sent are walls of covers with
   the days standing between them, and a page with nothing to list is a stage, the sentence in front of your own videos.
   The looks are css/24-showing.css. */

/** A post's cover: its reel's, or a photo post's first slide. */
function shCover(slug, w = 480) {
  const r = overview.reels.find((x) => x.slug === slug); if (r) return r.hook ? `${thumb(r.hook, w)}&v=${r.updated || 0}` : "";
  const set = (globalThis.PH_SETS || []).find((x) => x.id === slug); return set?.slides?.[0] ? phFile(set, set.slides[0]) : "";
}
/** One video at one time is one tile, however many networks it goes to: [{slug, at, posts}]. `by`: what counts as one time. */
function shGroups(posts, by = (p) => p.at) {
  const m = new Map();
  for (const p of posts) { const k = `${p.slug} ${by(p)}`; if (!m.has(k)) m.set(k, { slug: p.slug, at: p.at, posts: [] }); m.get(k).posts.push(p); }
  return [...m.values()];
}
/** Days of tiles cut into pages of `cap` places. A day's leaf takes a place (`leaf` 1) or a line of its own (0), is never the
    last thing on a page, and stands again where its day goes on: [[{day, n, tiles}, …], …]. */
function shPages(days, cap, leaf = 1) {
  const pages = []; let now = [], left = cap;
  const turn = () => { if (now.length) pages.push(now); now = []; left = cap; };
  for (const [day, tiles] of days) {
    for (let i = 0; i < tiles.length;) {
      if (left < leaf + 1) turn();
      const part = tiles.slice(i, i + Math.max(1, left - leaf));
      now.push({ day, n: tiles.length, tiles: part }); left -= leaf + part.length; i += part.length;
    }
  }
  turn(); return pages;
}
/** How many places the window has: columns of about 210 px, and the rows that fit under the head of the page. */
function shRoom(w = innerWidth, h = winH(), want = 210) {
  const phone = w <= 700, cols = phone ? 2 : Math.max(3, Math.floor((w - 32 + 14) / (want + 14))), tile = (w - 32 - 14 * (cols - 1)) / cols;
  return { phone, cols, rows: phone ? 3 : Math.max(1, Math.round((h - 250) / (tile * 16 / 9 + 94))) };
}
/** Booked for a time that is past, and nobody has seen it there yet. */
const shUnseen = (p) => p.status === "scheduled" && !p.seen_at && Date.parse(p.at) < Date.now();
/** The networks of a tile: each opens its post, or the panel with the file and the words when there is no link yet. */
const shNets = (g) => g.posts.map((p) => {
  const name = NET_NAME[p.network] || p.network, mark = netLogo(chOf(p.network), "sm");
  const col = `style="background:${netColor(p.network)} !important"`, say = esc([`${name}: ${p.at ? whenText(p.at) : ""}`, p.seen_at ? tr("pd.seen", { t: whenText(p.seen_at) }) : shUnseen(p) ? tr("pd.unseen") : "", p.url ? tr("pd.view") : p.status === "posted" ? tr("posting.addlink") : ""].filter(Boolean).join(" · "));
  if (p.url) return `<a href="${escUrl(p.url)}" ${col} target="_blank" rel="noopener" title="${say}" aria-label="${say}">${mark}</a>`;
  return /-story$/.test(p.network) ? `<span role="img" ${col} aria-label="${say}" title="${say}">${mark}</span>`
    : `<button type="button" ${col} data-net="${esc(p.slug)}" data-ch="${esc(p.network)}" data-kind="open" title="${say}" aria-label="${say}">${mark}</button>`;
}).join("");
/** `top`: when; it stands under the picture, since a video's first words are at its top left. `over`: on the picture. */
function shTile(g, top, foot = "", over = "") {
  const r = overview.reels.find((x) => x.slug === g.slug), name = r ? vxTitle(r) : overviewLoaded ? reelName(g.slug) : "", pic = shCover(g.slug), vid = r ? reelVid(r) : "";
  return `<article class="sh-tile"><div class="sh-pic" ${vid ? `data-vid="${vid}"` : ""}><a href="${g.posts.some((p) => /^photo-/.test(p.network)) || (globalThis.PH_SETS || []).some((x) => x.id === g.slug) ? "#/photos" : `#/reel/${esc(g.slug)}`}" aria-label="${esc(name)}">${pic ? `<img src="${pic}" alt="" loading="lazy">` : `<span class="sh-none" lang="ja">${esc(name)}</span>`}</a>${over}</div>
    <span class="sh-nets">${shNets(g)}</span><div class="sh-foot">${top}${vxTag(postType(g.posts[0]), true)}<b class="clamp" lang="ja" title="${esc(name)}">${esc(name)}</b></div>${foot}</article>`;
}
let shCut = "";  // the window the wall was cut to
const shSize = () => JSON.stringify([shRoom(), shRoom(innerWidth, winH(), 150)]);
let shTurned = 0;  // when a page was last turned: its tiles are dealt then, and not when the page draws itself again
const shWall = (inner, cols, cls = "") => (shCut = shSize(), `<div class="sh-wall ${cls} ${performance.now() - shTurned < 700 ? "turn" : ""}" style="--cols:${cols}">${inner}</div>`);
/** Post › List: what goes out, as a wall. `all`: [[day, posts], …], soonest first. */
function shListHtml(all, repeats) {
  if (!all.length) return stageHtml({ say: tr("posting.none"), act: `<a class="btn rp-key" href="#/reels" data-kind="open">${ico("clapper")}${esc(tr("rp.new"))}</a>` });
  const { cols, rows, phone } = shRoom(), pages = shPages(all.map(([d, ps]) => [d, shGroups(ps)]), cols * rows, phone ? 0 : 1);
  tcListPage = Math.max(0, Math.min(tcListPage, pages.length - 1));
  const shown = pages[tcListPage], today = wallOf(Date.now()).slice(0, 10), n = shown.reduce((a, d) => a + d.tiles.reduce((b, g) => b + g.posts.length, 0), 0);
  const L = lang === "ja" ? "ja-JP" : "en-GB", part = (d, o) => new Date(d + "T12:00Z").toLocaleDateString(L, { ...o, timeZone: "UTC" }), short = (d) => part(d, { weekday: "short", day: "numeric", month: "short" });
  const plan = (d) => `<span class="sh-plan" aria-hidden="true">${shGroups(all.find(([x]) => x === d.day)?.[1] || []).slice(0, 7).map((g) => `<i><time>${esc(timeOnly(g.posts[0].at).split(" ")[0])}</time>${g.posts.map((p) => netLogo(chOf(p.network), "sm")).join("")}</i>`).join("")}${d.tiles && shGroups(all.find(([x]) => x === d.day)?.[1] || []).length > 7 ? `<i>+${shGroups(all.find(([x]) => x === d.day)[1]).length - 7}</i>` : ""}</span>`;
  const leaf = (d) => { const near = d.day === today ? tr("posting.today") : d.day === nextDay(today) ? tr("posting.tomorrow") : "";
    return `<h3 class="sh-leaf ${d.day === today ? "now" : ""}"><span>${esc(near || part(d.day, { weekday: "long" }))}</span>${phone ? "" : plan(d)}<b>${esc(part(d.day, { day: "numeric" }).replace(/\D/g, ""))}</b><span>${esc(part(d.day, near ? { weekday: "long" } : { month: "long" }))}</span><small>${esc(tr(d.n === 1 ? "sh.n1" : "sh.n", { n: d.n }))}</small></h3>`; };
  const tile = (g) => {
    const p = g.posts[0], due = g.posts.find((x) => x.status === "planned" && Date.parse(x.at) <= Date.now()), rep = g.posts.map((x) => repeats.get(x.id)).find(Boolean), [t, zone] = timeOnly(p.at).split(" ");
    const mine = g.posts.filter((x) => x.status === "planned").map((x) => `<button type="button" data-posted="${x.id}" data-kind="do">${ico("check", "sm")}${esc(tr("x.markposted"))}</button>`).join("");
    return shTile(g, `<time class="sh-time ${due ? "due" : ""}" datetime="${esc(p.at)}">${esc(t)}${zone ? `<small>${esc(zone)}</small>` : ""}${due ? `<small>${esc(tr("x.due"))}</small>` : ""}</time>`,
      `${rep ? `<p class="meta warnline">${ico("alert", "sm")} ${tr("w.repeatpost", { s: esc(reelName(rep.slug)), t: esc(whenText(rep.at)) })}</p>` : ""}${g.posts.map(staleLine).join("")}${mine}`);
  };
  const key = (to, icon, name, off) => `<button type="button" class="sh-turn" data-tclist="${to}" ${off ? "disabled" : ""} aria-label="${esc(tr(name))}" title="${esc(tr(name))}">${ico(icon)}</button>`;
  const pager = pages.length < 2 ? "" : `<div class="sh-bar">${key(tcListPage - 1, "chev-l", "tc.list.prev", !tcListPage)}
    <b>${esc(shown[0].day === shown.at(-1).day ? short(shown[0].day) : `${short(shown[0].day)} – ${short(shown.at(-1).day)}`)}</b><span>${esc(tr("sh.of", { n, i: tcListPage + 1, m: pages.length }))}</span>
    ${key(tcListPage + 1, "chev-r", "tc.list.next", tcListPage >= pages.length - 1)}${tcListPage ? `<button type="button" data-tclist="0">${esc(tr("cal.today"))}</button>` : ""}</div>`;
  // A place left over at the end of a page (a day never starts there) turns the page.
  const over = tcListPage < pages.length - 1 && shown.reduce((a, d) => a + d.tiles.length + (phone ? 0 : 1), 0) < cols * rows;
  return `${pager}${shWall(shown.map((d) => leaf(d) + d.tiles.map(tile).join("")).join("") + (over ? `<button type="button" class="sh-next" data-tclist="${tcListPage + 1}">${ico("chev-r")}<span>${esc(short(pages[tcListPage + 1][0].day))}</span></button>` : ""), cols)}`;
}
/** Post › Sent: every video that went out, the newest first, with the networks it reached and the views YouTube counted. */
function shSentHtml(list) {
  vxLoadPerf();
  const { cols, rows } = shRoom(innerWidth, winH(), 150), all = shGroups(list, () => ""), size = cols * rows, pager = postPager(all.length, size);
  return `${shWall(all.slice(postPage * size, (postPage + 1) * size).map((g) => {
    const v = g.posts.some((p) => p.network === "youtube") ? vxPerf?.[g.slug]?.yt?.views : 0, unseen = g.posts.filter(shUnseen).map((p) => NET_NAME[p.network] || p.network);
    return shTile(g, `<time class="sh-time" datetime="${esc(g.at)}">${g.at ? `${esc(shortDay(dayOf(g.at)))}<small>${esc(timeOnly(g.at).split(" ")[0])}</small>` : ""}</time>`, unseen.length ? `<p class="meta">${esc(`${unseen.join(", ")}: ${tr("pd.unseen")}`)}</p>` : "", v ? `<span class="sh-views">${ico("play", "sm")}${esc(vxNum(v))}</span>` : "");
  }).join(""), cols, "small")}${pager}`;
}

/** A stage: one sentence, what it asks for, and your own videos behind it (the cow alone, while there are none; neither
    until the videos are read, so the cow does not come and leave again).
    say, sub: words; act: html; more: html under it; cls: "half" (a list follows), "form" (a sheet stands on it); id, hidden: for a page that shows and hides it. */
function stageHtml({ say, sub = "", act = "", more = "", id = "", hidden = false, soon = false, cls = "", art: drawn = "" }) {
  const mine = overview.reels.filter((r) => !r.house && r.hook), next = soon ? fwNextPosts().map((x) => x.r) : [];
  const pics = [...new Set([...next, ...mine.sort((a, b) => (b.updated || 0) - (a.updated || 0))])].slice(0, 24).map((r) => `${thumb(r.hook, 240)}&v=${r.updated || 0}`);
  const cols = drawn || pics.length < 6 ? [] : Array.from({ length: 6 }, (_, c) => Array.from({ length: 4 }, (_, i) => pics[(c * 4 + i) % pics.length]));
  return `<section class="st ${cols.length ? "" : "bare"} ${cls}" ${id ? `id="${id}"` : ""} ${hidden ? "hidden" : ""}>
    ${cols.length ? `<div class="st-wall" aria-hidden="true">${cols.map((c) => `<div>${c.map((p) => `<img src="${p}" alt="" loading="lazy">`).join("")}</div>`).join("")}</div>` : drawn || !overviewLoaded ? "" : roomCowHtml(pics)}
    <div class="st-say"><h2>${esc(say)}</h2>${sub ? `<p>${esc(sub)}</p>` : ""}${act ? `<div class="st-act">${act}</div>` : ""}${more}</div>${drawn}</section>`;
}

/* The wall is cut to the window, so a window that changed cuts it again. */
let shT = 0;
addEventListener("resize", () => { clearTimeout(shT); shT = setTimeout(() => {
  if (shCut !== shSize() && document.querySelector("#home .sh-wall")) renderHome(true);
}, 180); });
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-tclist], [data-ppage]")) shTurned = performance.now(); }, true);

Object.assign(I18N.en, {
  "sh.long": "A whole trip, in 10⁠-⁠minute episodes.", "sh.n": "{n} videos", "sh.n1": "1 video", "sh.of": "{n} posts, page {i} of {m}",
});
Object.assign(I18N.ja, {
  "sh.long": "旅をまるごと、10分の動画に。", "sh.n": "動画{n}本", "sh.n1": "動画1本", "sh.of": "投稿{n}件・{i}/{m}ページ",
});
