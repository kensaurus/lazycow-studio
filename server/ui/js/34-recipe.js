/* ---------- A result beside its recipe (15 Dec 2026 console audit) ----------
   "I honestly do not know what went well": a reel's views were on one page and what it was made of on another. The
   reel's own panel now says both: how it did against a typical post, the choices it was made with, how the other reels
   with each choice did, and one press to make another like it. Numbers: GET /api/perf?slug= (perf.py reel: vsMedian,
   choices), the same the MCP tool perf_reel answers. It says what happened, never why: proof is Results' own. */
Object.assign(I18N.en, {
  t43_how: "How it did, and what it was made of", "t43_how.best": "{x}× a typical post on {net}", "t43_how.views": "{n} views", "t43_how.wait": "Out, but too new to judge: numbers count from 20 hours on.",
  "t43_how.err": "Could not read this reel's results. Trying again in half a minute.", "t43_how.none": "No network has shown it to anyone yet.", "t43_how.up": "Well above typical", "t43_how.down": "Well below typical", "t43_how.mid": "About typical",
  "t43_how.made": "Made with", "t43_how.others": "other reels with it", "t43_how.other": "{x}× typical ({n})", "t43_how.otherno": "none measured",
  "t43_how.note": "One reel mixes all its choices, so this shows what happened, not which choice did it. The studio acts on a choice only once it is {p} % sure.",
  "t43_how.like": "Make another like this", "t43_how.why": "Made like {s}, which got {x}× a typical post.",
  "t43_f.look": "Look", "t43_f.style": "Text", "t43_f.recipe": "Recipe", "t43_f.length": "Length", "t43_f.cut": "Cut", "t43_f.mood": "Pace",
  "t43_cut.short": "Quick cuts", "t43_cut.long": "Long cut", "t43_cut.walk": "Site walk", "t43_cut.take": "One take", "t43_tb.times": "vs typical", "t43_tb.timestip": "How many times a typical post on that network, read at the same age. Empty while it is too new, or when the network shows posts to no one.",
  "t43_stop.wn": "{n} more are still booked.", "t43_stop.fix": "Stop the {n} booked", "t43_acc.unseen": "Connected, not shown to anyone", "t43_acc.unseenwhy": "{n} posts, 0 views: posting works, the network shows them to no one.",
});
Object.assign(I18N.ja, {
  t43_how: "結果と、その作り方", "t43_how.best": "{net}のふつうの投稿の{x}倍", "t43_how.views": "{n}回再生", "t43_how.wait": "公開したばかりです。公開から20時間後の数字から比べます。",
  "t43_how.err": "このリールの結果を読み込めませんでした。30秒後にもう一度試します。", "t43_how.none": "まだどのSNSでも表示されていません。", "t43_how.up": "ふつうよりかなり良い", "t43_how.down": "ふつうよりかなり低い", "t43_how.mid": "ふつうくらい",
  "t43_how.made": "作り方", "t43_how.others": "同じ作り方のほかのリール", "t43_how.other": "ふつうの{x}倍（{n}本）", "t43_how.otherno": "計測なし",
  "t43_how.note": "1本のリールにはいくつもの作り方が混ざっているため、どれが効いたかは分かりません。スタジオが作り方を変えるのは、{p}%以上確かなときだけです。",
  "t43_how.like": "これに似たリールをもう1本", "t43_how.why": "ふつうの{x}倍だった「{s}」に似せて作成。",
  "t43_f.look": "見た目", "t43_f.style": "文字", "t43_f.recipe": "レシピ", "t43_f.length": "長さ", "t43_f.cut": "編集", "t43_f.mood": "テンポ",
  "t43_cut.short": "短いカット", "t43_cut.long": "長め", "t43_cut.walk": "現地を歩く", "t43_cut.take": "ワンテイク", "t43_tb.times": "ふつう比", "t43_tb.timestip": "そのSNSのふつうの投稿の何倍か（同じ経過時間で比較）。新しすぎるときや、SNSが誰にも表示していないときは空欄です。",
  "t43_stop.wn": "まだ{n}件の予約が残っています。", "t43_stop.fix": "残り{n}件を止める", "t43_acc.unseen": "接続済み・表示されていません", "t43_acc.unseenwhy": "投稿{n}件で再生0：投稿はできていますが、誰にも表示されていません。",
});
/** A multiple in words people read at a glance: 0.6, 1.3, 12 (no "12.22×"). */
const timesText = (x) => (x >= 10 ? Math.round(x) : Math.round(x * 10) / 10).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
const timesTone = (x) => (x >= 2 ? "up" : x <= 0.5 ? "down" : "mid");
const reelHow = { slug: "", v: null, at: 0, err: false };
function loadReelHow(slug) {
  if (reelHow.slug === slug && Date.now() - reelHow.at < 5 * 60e3) return;
  Object.assign(reelHow, { slug, at: Date.now(), v: reelHow.slug === slug ? reelHow.v : null });
  const show = () => { if (!atHome() && edit?.slug === slug && !sel) renderInspector(); };
  api("/api/perf?slug=" + encodeURIComponent(slug)).then((v) => { if (reelHow.slug !== slug) return; Object.assign(reelHow, { v, err: false }); show(); })
    .catch(() => { if (reelHow.slug !== slug) return; Object.assign(reelHow, { err: true, at: Date.now() - 4.5 * 60e3 }); show(); setTimeout(show, 31e3); });
}
/** One choice's name, as Make reels and Results write it. */
function choiceName(f, level) {
  const STYLE = { column: "res.s.column", centre: "res.s.centre", lower: "res.s.lower", split: "res.s.split" };
  if (f === "look" || f === "recipe") return nameOf(f + "s", level);
  if (f === "style") return STYLE[level] ? tr(STYLE[level]) : level;
  if (f === "length") return rbLen(level);
  return tr(f === "cut" ? `t43_cut.${level}` : `td_cut.${level}`);
}
/** The post that did best against its own network: the one the panel leads with. */
const bestPost = (v) => (v?.posts || []).filter((p) => p.live && p.vsMedian).sort((a, b) => b.vsMedian.ratio - a.vsMedian.ratio)[0] || null;
function reelHowHtml(slug) {
  loadReelHow(slug);
  const v = reelHow.slug === slug ? reelHow.v : null, live = (v?.posts || []).filter((p) => p.live);
  if (!v && reelHow.slug === slug && reelHow.err) return `<p class="meta">${esc(tr("t43_how.err"))}</p>`;
  if (!live.length) return "";  // not out yet: nothing to say
  const best = bestPost(v), num = (n) => Number(n || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  const posts = live.filter((p) => p.vsMedian).sort((a, b) => b.vsMedian.ratio - a.vsMedian.ratio);
  const young = live.some((p) => p.age_h != null && p.age_h < 20);
  const lead = !best ? `<p class="meta">${esc(tr(young ? "t43_how.wait" : "t43_how.none"))}</p>`
    : `<p class="how-lead ${timesTone(best.vsMedian.ratio)}"><b>${esc(tr("t43_how.best", { x: timesText(best.vsMedian.ratio), net: NET_NAME[best.network] || best.network }))}</b><span>${esc(tr("t43_how." + timesTone(best.vsMedian.ratio)))}${best.latest?.views != null ? ` · ${esc(tr("t43_how.views", { n: num(best.latest.views) }))}` : ""}</span></p>
      ${posts.length > 1 ? `<p class="meta how-rest">${posts.slice(1).map((p) => `${netLogo(chOf(p.network), "xs")} ${esc(timesText(p.vsMedian.ratio))}×`).join(" ")}</p>` : ""}`;
  // "none" and "plain" are choices too, but only worth a row when they say something: no recipe is not a recipe
  const rows = (v.choices || []).filter((c) => !(c.feature === "recipe" && c.level === "none"));
  const made = rows.length ? `<table class="how-made"><thead><tr><th scope="col">${esc(tr("t43_how.made"))}</th><th scope="col"></th><th scope="col">${esc(tr("t43_how.others"))}</th></tr></thead><tbody>${rows.map((c) =>
    `<tr><th scope="row">${esc(tr("t43_f." + c.feature))}</th><td>${esc(choiceName(c.feature, c.level))}</td><td class="${c.ratio == null ? "" : timesTone(c.ratio)}">${esc(c.ratio == null ? tr("t43_how.otherno") : tr("t43_how.other", { x: timesText(c.ratio), n: c.reels }))}</td></tr>`).join("")}</tbody></table>
    <p class="meta">${esc(tr("t43_how.note", { p: learnBar() }))}</p>` : "";
  return `<section class="how" aria-label="${esc(tr("t43_how"))}"><h4>${esc(tr("t43_how"))}</h4>${lead}${made}
    ${rows.length ? `<button type="button" data-howlike="${esc(slug)}" data-kind="make">${ico("clapper", "sm")}${esc(tr("t43_how.like"))}</button>` : ""}</section>`;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-howlike]"); if (!b || !reelHow.v) return;
  const of = Object.fromEntries((reelHow.v.choices || []).map((c) => [c.feature, c.level])), best = bestPost(reelHow.v);
  // mode "asked": a person chose it, so no lesson is noted as if the numbers had (py/studio/service.py _apply_preset)
  makeLike({ from: "try", mode: "asked", look: of.look, style: of.style, recipe: of.recipe, length: of.length, why: best ? tr("t43_how.why", { s: reelName(b.dataset.howlike), x: timesText(best.vsMedian.ratio) }) : "" });
});
/** What the last automatic plan could not book, this project's reels only: the runs are kept once per computer, so a
    brand-new project said "1 post could not be booked" about another project's reel. */
const planRefused = () => (autoView?.runs?.plan?.refused || []).filter((x) => (overview.reels || []).some((r) => r.slug === x.slug));
/** Bookings still ahead on one network (not test hours' own question: every post there waits or is sent the same). */
const stillAhead = (net) => (postsLog || []).filter((p) => p.network === net && ["scheduled", "queued", "planned"].includes(p.status) && p.at && new Date(p.at).getTime() > Date.now()).length;
/** The studio pauses a network that reaches almost no one, but what was booked before stays booked: say so on the same
    line, with Stop bookings for that network alone. Nothing is stopped until the person confirms there. */
function stillBooked(item) {
  const net = /^earn:(.+)$/.exec(item.id || "")?.[1], n = net && postsLoaded ? stillAhead(net) : 0;
  return n ? { say: " " + tr("t43_stop.wn", { n }), fix: { label: tr("t43_stop.fix", { n }), attrs: `data-stopnet="${esc(net)}"` } } : null;
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-stopnet]"); if (!b) return;
  WN.open = false; if (page !== "posting" || !atHome()) goPage("posting");
  openStop(b.dataset.stopnet);
});
