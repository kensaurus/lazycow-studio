/* ---------- Footage › Repeats (24 Dec 2026) ----------
   What each channel's viewers saw again (py/studio/seen.py, GET /api/seen): one bar per video, as high as the share of it
   that channel had shown in the days before; then the scenes shown most and the ones nobody has seen. The switch says
   whether Plan posts may book a reel that repeats too much. One screen. */
var seenv = { v: null, busy: false, net: null };  // var: 17-footage.js draws seenHtml()
async function seenLoad() {
  if (seenv.busy) return;
  seenv.busy = true;
  try { seenv.v = await api("/api/seen"); } catch (e) { seenv.v = { error: e.message }; }
  seenv.busy = false;
  if (page === "footage" && footTabNow() === "seen") renderHome(true);
  if (seenv.v?.reading) lookAgain("seen", seenLoad);
}
const seenName = (n) => NET_NAME[chOf(n)] || NET_NAME[n] || n;
const seenDay = (iso) => new Date(iso).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short", timeZone: audTz() });
const seenPct = (x) => (x == null ? "–" : `${Math.round(100 * x)}%`);
const seenNets = (V) => Object.entries(V.networks || {}).sort((a, b) => b[1].videos.length - a[1].videos.length);
/** The tab's own line: the share on the channel with the most videos. */
/* What the limit is measured on: pictures and words together (py/studio/seen.py share). Every bar here shows that one number, so a bar over the line is a red one. */
const seenMean = (x, ahead) => { const l = x.videos.filter((v) => !!v.ahead === ahead); return l.length ? l.reduce((a, v) => a + v.share, 0) / l.length : null; };
const seenTab = () => { const n = seenv.v?.networks && seenNets(seenv.v)[0]; return n ? tr("sn_v.tabinfo", { p: seenPct(seenMean(n[1], false) ?? seenMean(n[1], true)), n: seenName(n[0]) }) : tr("sn_v.tabnone"); };
function seenHtml() {
  if (!seenv.v) { seenLoad(); return `<section class="panel sn"><div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("sn_v.loading"))}</span></div></section>`; }
  const V = seenv.v;
  if (V.error) return `<section class="panel sn"><p class="meta warnline">${ico("alert", "sm")} ${esc(V.error)}</p><button data-snreload="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("fm_m.retry"))}</button></section>`;
  const nets = seenNets(V);
  if (!nets.length && !V.fresh.length) return `<section class="panel sn"><p>${esc(tr("sn_v.empty"))}</p></section>`;
  const cur = nets.find(([n]) => n === seenv.net) || nets[0], plan = autoView?.settings?.plan;
  if (!autoView && !autoLoading) loadAuto();
  const row = ([n, x]) => `<li><button class="sn-net${cur[0] === n ? " on" : ""}" data-snnet="${esc(n)}" aria-pressed="${cur[0] === n}">${netLogo(chOf(n), "sm")}<b>${esc(seenName(n))}</b>
      <span class="sn-ms" role="img" aria-label="${esc(tr("pc.pastahead", { p: seenPct(seenMean(x, false)), a: seenPct(seenMean(x, true)) }))}" title="${esc([tr("sn_v.past", { n: x.past.n }), tr("sn_v.ahead", { n: x.ahead.n })].join(" · "))}">${[["", seenMean(x, false)], ["ahead", seenMean(x, true)]].map(([c, y]) => `<span class="sn-m ${c}"><i class="${y > V.max ? "over" : ""}" style="width:${Math.round(100 * (y || 0))}%"></i></span><span class="num">${seenPct(y)}</span>`).join("")}</span></button></li>`;
  const bar = (v) => `<a class="sn-bar${v.over ? " over" : ""}${v.ahead ? " ahead" : ""}" href="#/reel/${esc(v.slug)}" title="${esc(tr("sn_v.bar", { t: v.title, d: seenDay(v.at), f: seenPct(v.footage), l: seenPct(v.lines) }))}" aria-label="${esc(`${v.title}: ${seenPct(v.share)}`)}"${vzPlay(v.slug)}><span class="sn-col"><small>${Math.round(100 * v.share)}</small><i style="height:${Math.round(100 * v.share)}%"></i></span>${vzImg(shCover(v.slug, 80))}</a>`;
  const first = cur ? cur[1].videos.findIndex((v) => v.ahead) : -1, bars = cur ? cur[1].videos.map((v, i) => (i === first ? `<span class="sn-now"><b>${esc(tr("pc.now"))}</b></span>` : "") + bar(v)).join("") + (first < 0 ? `<span class="sn-now"><b>${esc(tr("pc.now"))}</b></span>` : "") : "";
  const pic = (c, note) => `<li class="sn-pic">${c.thumb ? `<img src="${file(c.thumb)}" alt="${esc(c.tags.join(", "))}" loading="lazy">` : `<span class="ve-ph">${ico("image", "sm")}</span>`}${note ? `<b>${note}</b>` : ""}</li>`;
  return `<section class="panel sn">
    <div class="row"><h2>${ico("eye", "sm")} ${esc(tr("sn_v.h"))}${why("sn_v.why")}</h2><span class="grow"></span>
      ${plan ? `<label class="switch"><input type="checkbox" data-snskip="1" ${plan.skipSeen !== false ? "checked" : ""}><span>${esc(tr("sn_v.skip", { p: seenPct(V.max), n: V.window }))}</span></label>` : ""}</div>
    <div class="sn-body">
      ${cur ? `<ul class="sn-nets">${nets.map(row).join("")}</ul>
      <div class="sn-chart"><div class="sn-plot"><div class="sn-bars" style="--m:${V.max}" tabindex="0" data-net="${esc(cur[0])}" role="group" aria-label="${esc(tr("sn_v.aria", { n: seenName(cur[0]) }))}">${bars}</div></div>
        <div class="fm-keys"><span class="fm-key"><i class="sn-c-max"></i>${esc(tr("pc.limit", { p: seenPct(V.max) }))}</span><span class="fm-key"><i class="fm-sw sn-c-ok"></i>${esc(tr("sn_v.k.ok"))}</span><span class="fm-key"><i class="fm-sw sn-c-over"></i>${esc(tr("sn_v.k.over"))}</span><span class="fm-key"><i class="fm-sw sn-c-ahead"></i>${esc(tr("sn_v.k.ahead"))}</span></div></div>` : ""}
    </div>
    <div class="sn-two">
      <div><h3>${esc(tr("sn_v.most"))}</h3><ul class="sn-pics most">${V.most.map((c) => pic(c, `×${c.times}`)).join("")}</ul></div>
      <div><h3>${esc(tr("sn_v.fresh", { n: V.freshCount, t: V.scenes }))}</h3><ul class="sn-pics">${V.fresh.slice(0, 12).map((c) => pic(c, "")).join("")}</ul></div>
    </div></section>`;
}
document.addEventListener("click", (e) => {
  const n = e.target.closest?.("[data-snnet]");
  if (n) { seenv.net = n.dataset.snnet; return renderHome(true); }
  if (e.target.closest?.("[data-snreload]")) { seenv.v = null; renderHome(true); }
});
document.addEventListener("change", async (e) => {
  if (!e.target.matches?.("[data-snskip]")) return;
  try { autoView = { ...autoView, ...(await post("/api/autopost", { set: { plan: { skipSeen: e.target.checked } } })) }; toast(`${ico("check", "sm")} ${esc(tr("ab.saved"))}`, 2500); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  renderHome(true);
});
Object.assign(I18N.en, {
  "sn_v.tab": "Repeats", "sn_v.tabinfo": "{p} on {n}", "sn_v.tabnone": "what viewers saw", "sn_v.h": "What viewers saw again",
  "sn_v.why": "How much of each video its channel had already shown in the days before. Shots that look alike count as the same, whatever the file is called.",
  "sn_v.loading": "Comparing every video with the ones before it…", "sn_v.empty": "Nothing posted yet, and no footage: add some first.",
  "sn_v.skip": "Don't book repeats: over {p} seen within {n} days", "sn_v.past": "{n} videos in the last 30 days", "sn_v.ahead": "{n} booked",
  "sn_v.bar": "{t} · {d} · footage seen before {f}, lines {l}", "sn_v.aria": "Videos on {n}, each as high as its repeated share",
  "sn_v.k.ok": "new enough", "sn_v.k.over": "too much repeated", "sn_v.k.ahead": "booked", "sn_v.most": "Shown most", "sn_v.fresh": "Never shown: {n} of {t} scenes",
});
Object.assign(I18N.ja, {
  "sn_v.tab": "くり返し", "sn_v.tabinfo": "{n}で{p}", "sn_v.tabnone": "何度も出た映像", "sn_v.h": "視聴者がもう見たもの",
  "sn_v.why": "動画ごとに、そのチャンネルが前の日々ですでに見せた割合です。ファイル名が違っても、見た目が似ていれば同じと数えます。",
  "sn_v.loading": "どの動画も、その前の動画と比べています…", "sn_v.empty": "まだ投稿も素材もありません。素材を追加してください。",
  "sn_v.skip": "くり返しは予約しない：{n}日以内に{p}より多く見せたもの", "sn_v.past": "直近30日の{n}本", "sn_v.ahead": "予約{n}本",
  "sn_v.bar": "{t} · {d} · 見せた映像{f}、ことば{l}", "sn_v.aria": "{n}の動画。高さは、くり返しの割合",
  "sn_v.k.ok": "新しい", "sn_v.k.over": "くり返しが多い", "sn_v.k.ahead": "予約", "sn_v.most": "いちばん見せた場面", "sn_v.fresh": "まだ見せていない場面：{t}のうち{n}",
});
