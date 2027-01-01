/* ---------- Make as pictures (docs/room.md, "A colour means one thing") ----------
   Make reels was a page of tick boxes with a line of text in each. A theme is now the cover of the newest video made from
   it, with what its posts brought and how many new clips could open it; what was picked stands beside the key that makes it.
   Looks css/57-make.css, words mk*.* and mw.*. */
Object.assign(I18N.en, {
  "mw.clips": "{n} new clips could open it", "mw.clips1": "1 new clip could open it", "mw.clips0": "every opening shot was used", "mw.tests": "{n} of {m} posts measured",
  "mw.more2": "about {r} more reels from your footage", "mw.reuse": "{n} themes reuse an opening shot", "mw.pick": "Press a picture on the left.", "mw.idle": "it waited and did nothing", "mw.halt": "stopped before it ended"
});
Object.assign(I18N.ja, {
  "mw.clips": "冒頭に使える新しい素材が{n}本", "mw.clips1": "冒頭に使える新しい素材が1本", "mw.clips0": "冒頭の素材はすべて使用済み", "mw.tests": "{m}件中{n}件を計測",
  "mw.more2": "今ある素材で、あと約{r}本", "mw.reuse": "{n}件のテーマは冒頭の素材を使い回し", "mw.pick": "左の写真を押して選びます。", "mw.idle": "何も作らずに終わりました", "mw.halt": "途中で止めました"
});
/** A part of a whole for a bar, 0 to 100; something is never drawn as nothing. */
const mwPart = (n, all) => (n && all ? Math.max(3, Math.round((100 * n) / all)) : 0);
/** The newest video made from a theme, by its cover. */
const mwThemeCover = (k, w = 320) => { const r = overview.reels.filter((x) => x.theme === k && !x.house && shCover(x.slug)).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0]; return r ? shCover(r.slug, w) : ""; };
/** A theme as its cover: what its posts brought, and the clips that are left to open it. */
function mwTheme(k, v, on, f, left) {
  const res = lpaThemeRes(k, v), row = (perfView?.features?.theme || []).find((x) => x.level === k), m = row && paceEnough(row) ? Number(row.mult) || 1 : null, cover = mwThemeCover(k);
  const twin = Object.entries(themes || {}).some(([k2, v2]) => k2 !== k && v2.title === v.title), say = left == null ? "" : left === 0 ? tr("make.nofreshtip", { w: mkNeed(f) }) : tr(left === 1 ? "mw.clips1" : "mw.clips", { n: left });
  const need = row ? paceNeed(row) : 10, have = row?.posts || 0;
  return `<span class="mw-cov">${cover ? vzImg(cover) : f?.clip ? vzImg(thumb(f.clip, 320)) : mkPaper(thName(v) || k)}<i class="mw-tick">${ico("check")}</i>${res?.cls === "worn" ? `<em class="mw-w">${ico("refresh", "sm")}${esc(res.text)}</em>` : ""}</span>
    <b lang="${v.names ? lang : "ja"}">${esc(thName(v) || k)}${twin ? ` <small>${esc(k)}</small>` : ""}</b>
    <span class="mw-facts">${m == null && res ? `<span class="mw-dots" role="img" aria-label="${esc(tr("mw.tests", { n: have, m: need }))}" title="${esc(tr("mw.tests", { n: have, m: need }))}">${Array.from({ length: need }, (_, i) => `<i class="${i < have ? "on" : ""}"></i>`).join("")}</span>` : m != null ? `<em class="mw-x ${res?.cls === "good" ? "up" : res?.cls === "low" ? "down" : ""}" title="${esc(res?.tip || "")}">${res?.cls === "good" ? "▲" : res?.cls === "low" ? "▼" : "＝"} ${m.toFixed(1)}×</em>` : `<span class="grow"></span>`}${left == null ? "" : `<span class="mw-left2 ${left ? "u-unused" : "u-over"}" role="img" aria-label="${esc(left ? say : tr("mw.clips0"))}" title="${esc(say)}">${ico("camera", "sm")}${vzN(left)}</span>`}</span>`;
}
/** Under the themes: what the library still holds, in one line with its signs. */
function mwMakeFoot(all, thin) {
  const more = foot.h?.more, a = more ? `<span>${ico("film", "sm")}${esc(tr("mw.more2", { r: moreReels() }))}${whyText(tr("fh.morewhy", { c: more.cap }))}</span>` : "", b = thin ? `<span>${ico("camera", "sm")}${esc(tr(thin === 1 ? "make.thinnote1" : "mw.reuse", { n: thin }))} <button class="linkbtn" data-goto="footage">${tr("make.seewhat")}</button></span>` : "";
  return all && (a || b) ? `<p class="mw-foot">${a}${b}${themes && perfView?.features?.theme ? why("lpa_a.r.key") : ""}</p>` : "";
}
/** What was picked, as a small pile of its covers. */
function mwPicked(keys) {
  const on = keys.filter((k) => autoThemes?.has(k)), show = on.slice(0, 6);
  if (!keys.length) return "";
  return `<div class="mw-pile n${Math.min(6, on.length)}" aria-hidden="true">${show.length ? show.map((k, i) => { const c = mwThemeCover(k, 320); return `<span style="--i:${i}">${c ? vzImg(c) : mkPaper(thName(themes[k]) || k)}</span>`; }).join("") : `<span class="none">${mwCow("look")}</span>`}${on.length > 6 ? `<b>+${on.length - 6}</b>` : ""}</div>
    <p class="mw-n"><b>${on.length}</b><span>/ ${keys.length}</span>${on.length ? "" : `<small>${esc(tr("mw.pick"))}</small>`}</p>`;
}
/** Just finished, beside "nothing is being made": the covers that wait for a look. */
const mwFresh = (list, n) => (list.length ? `<section class="panel mw-new"><div class="row"><h3>${ico("eye", "sm")} ${esc(tr("mk.fresh", { n }))}</h3><span class="grow"></span><a class="btn" href="#/review" data-kind="open">${esc(tr("act.review"))}</a></div><ul>${list.map((r) => `<li><a href="#/review/${esc(r.slug)}" aria-label="${esc(reelName(r.slug))}"${vzPlay(r.slug)}>${shCover(r.slug) ? vzImg(shCover(r.slug, 360)) : ""}<span>${esc(reelName(r.slug))}</span></a></li>`).join("")}</ul></section>` : "");
/* The cow that waits: for an empty place, a job that made nothing, a job that was stopped. */
const MW_COW = { look: ["nose", "..........", ""], idle: ["sky2", "", "z"], halt: ["oat", "", "x"] };
function mwCow(kind) {
  const [sky] = MW_COW[kind] || MW_COW.look, sleep = kind === "idle";
  const face = ["..kk......kk..", "..kkkkkkkkkk..", "kkkkwwwwwwkkkk", ".kkkwwwwwwkkk.", sleep ? "..kwwwwwwwwk.." : "..kwkwwwwkwk..", sleep ? "..kkkwwwwkkk.." : "..kwkwwwwkwk..", "..kwwwwwwwwk..", "..kpppppppp k.".replace(" ", ""), "..kpkppppkpk..", "..kppppppppk..", "...kkkkkkkk..."];
  return `<svg class="mw-pix" viewBox="0 0 26 20" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true"><rect x="-40" y="-40" width="120" height="120" fill="var(--${sky})"/><rect x="-40" y="15" width="120" height="40" fill="var(--grass)"/><g transform="translate(6 5)">${pxRows(face)}</g>${sleep ? '<g fill="#14120d"><path d="M20 3h3v1h-1v1h-1v1h2v1h-3v-1h1v-1h1v-1h-2zM23 0h2v1h-1v1h1v1h-2v-1h1v-1h-1z"/></g>' : kind === "halt" ? '<g><rect x="19" y="2" width="5" height="5" fill="#14120d"/><rect x="20" y="3" width="3" height="3" fill="#fff"/></g>' : ""}</svg>`;
}
/** A job of the assistant that brought nothing: the cow that slept, or was stopped. */
const mwNoJob = (x) => `<span class="as-shot none" title="${esc(tr(x.state === "stopped" ? "mw.halt" : "mw.idle"))}">${mwCow(x.state === "stopped" ? "halt" : "idle")}</span>`;
