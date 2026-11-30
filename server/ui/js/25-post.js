/* ---------- 30 Nov 2026 review pass: the words-and-picture gate in Review, and the strings of this pass ----------
   An outside review of the studio (30 Nov 2026) found Review was not a gate: no reel rejected in 30 days, "Approve all"
   in the header, and 19 booked reels with words over the wrong picture. Approve now stops at a reel whose AI review
   found such a place (server/trust.mjs wordsRefusal) and shows it here, with a re-cut and an "I checked" approve. */
var rvWords = {};  // var: parts drawn before this one is read may ask for it  // slug -> the server's reason, until the reel is approved or leaves the queue
function rvWordsHtml(slug) {
  return `<div class="rv-words" role="alert"><p class="meta">${ico("alert", "sm")} ${esc(rvWords[slug])}</p>
    <a class="btn" href="#/versions">${ico("scissors", "sm")}${esc(tr("p30_rv.recut"))}</a>
    <button class="primary" data-revok="${esc(slug)}" data-words="1" ${revBusy ? "disabled" : ""}>${esc(tr("p30_rv.checked"))}</button></div>`;
}
Object.assign(I18N.en, {
  "p30_a.reviewnext": "Review the next {n}",
  "p30_rv.recut": "Re-cut in Versions",
  "p30_rv.checked": "I checked the words: approve",
});
Object.assign(I18N.ja, {
  "p30_a.reviewnext": "次の{n}本を確認",
  "p30_rv.recut": "「バージョン」で作り直す",
  "p30_rv.checked": "言葉を確認した：承認する",
});

/* Settings › Accounts › a network: who posts it. On a Chrome network (X, TikTok, LinkedIn, Pinterest, Google Maps, LINE)
   the switch "Your Chrome posts it" sits beside the network's own rule, quoted, with its link (docs/network-rules.md).
   X has no switch: its rules name permanent suspension for scripting its website. */
function amcrRow(n, row) {
  const sp = chanOf(n);
  if (!sp || !("chrome" in sp)) return "";
  const name = NET_NAME[n] || n, rule = sp.rule ? `<blockquote class="amcr-rule">“${esc(sp.rule.says)}” <a href="${escUrl(sp.rule.url)}" target="_blank" rel="noopener">${esc(tr("p30_am.terms", { n: name }))} ↗</a></blockquote>` : "";
  const v = sp.chromeNever ? `<p class="meta">${esc(tr("p30_am.never", { n: name }))}</p>${rule}`
    : `<label class="amcr-sw"><input type="checkbox" data-amcchrome="${esc(n)}" ${sp.chrome ? "checked" : ""}> ${esc(tr("p30_am.on", { n: name }))}</label>
      <p class="meta">${esc(tr(sp.chrome ? "p30_am.onhint" : "p30_am.offhint", { n: name }))}</p>${rule}`;
  const line = n === "line-oa" ? `<label class="amcr-line">${esc(tr("p30_am.friends"))} <input type="number" min="0" step="1" inputmode="numeric" data-amcfriends="line-oa" value="${sp.friends || ""}" placeholder="0" style="width:7em"></label>
    <p class="meta">${esc(tr(sp.friends ? "p30_am.friendscost" : "p30_am.friendshint", { n: sp.friends || 0 }))}</p>` : "";
  return row(tr("p30_am.h"), v + line, "amc-chrome");
}
document.addEventListener("change", async (e) => {
  const f = e.target.closest?.("[data-amcfriends]"); if (!f) return;
  const friends = Math.max(0, Math.floor(Number(f.value) || 0));
  try { channelsSpec = await post("/api/channels/set", { id: "line-oa", friends }); toast(`${ico("check", "sm")} ${esc(tr("p30_am.friendssaved"))}`, 3000); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  renderHome(true);
});
document.addEventListener("change", async (e) => {
  const c = e.target.closest?.("[data-amcchrome]"); if (!c) return;
  c.disabled = true;
  try {
    channelsSpec = await post("/api/channels/set", { id: c.dataset.amcchrome, chrome: c.checked });
    toast(`${ico("check", "sm")} ${esc(tr(c.checked ? "p30_am.saidon" : "p30_am.saidoff", { n: NET_NAME[c.dataset.amcchrome] || c.dataset.amcchrome }))}`, 4000);
  } catch (err) { c.checked = !c.checked; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  c.disabled = false; renderHome(true);
});
/* Settings › Keys › Chrome link (30 Nov 2026 review: "grants standing control of a signed-in browser; the page does not
   say what the helper may touch or how to stop it at once"): what it may do, its last ten actions, and Unlink now. */
var clRecent = null;
function clRecentHtml(b) {
  if (clRecent === null) { clRecent = undefined; api("/api/helper/recent").then((r) => { clRecent = r.rows || []; if (page === "keys") renderHome(true); }, () => { clRecent = []; }); }
  const rows = clRecent || [];
  const st = (r) => (r.status === "done" ? "okline" : ["failed", "error"].includes(r.status) ? "bad" : "meta");
  return `<p class="meta">${esc(tr("p30_cl.may"))}</p>
    ${b.connected || b.autoConnect ? `<div class="row"><button type="button" data-clunlink="1">${ico("x", "sm")}${esc(tr("p30_cl.unlink"))}</button><span class="meta">${esc(tr("p30_cl.unlinkhint"))}</span></div>` : ""}
    <details class="cl-recent"><summary>${esc(tr("p30_cl.recent", { n: rows.length }))}</summary>
      ${rows.length ? `<ol class="hm-list">${rows.map((r) => `<li><b class="hm-when">${esc(whenText(r.ended))}</b><span class="${st(r)}">${esc(r.what)}</span><span class="meta">${esc(WN.plain(r.last))}</span></li>`).join("")}</ol>` : `<p class="meta">${esc(tr("p30_cl.none"))}</p>`}</details>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-clunlink]"); if (!b) return;
  b.disabled = true;
  try { const r = await post("/api/helper/token", { remove: true, close: true }); helperView = { ...(helperView || {}), browser: r.browser }; toast(`${ico("check", "sm")} ${esc(tr("p30_cl.unlinked"))}`, 6000); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  clRecent = null; renderHome(true);
});
/* Make (30 Nov 2026 review: "Make 21 reels" on a panel that also said one or two were possible; 88 made in a day).
   When more themes are ticked than the footage supports (Footage health's estimate, the same clip cap the picker uses),
   the button says so, and the first press only asks; the second, within 8 s, makes them. */
var mkArm = 0;
function mkSupports() { const m = foot.h?.more; return m && Number.isFinite(m.high) ? m.high : null; }
function mkGoLabel(n) {
  const k = mkSupports();
  if (k === null || n <= Math.max(1, k)) return tr(n === 1 ? "make.go1" : "make.go", { n });
  return tr(Date.now() - mkArm < 8000 ? "p30_mk.sure" : "p30_mk.over", { n, k });
}
function mkOverArm() {
  const k = mkSupports(), n = autoThemes?.size || 0;
  if (k === null || n <= Math.max(1, k) || Date.now() - mkArm < 8000) { mkArm = 0; return false; }
  mkArm = Date.now(); renderHome(true); setTimeout(() => { if (mkArm && Date.now() - mkArm >= 8000) { mkArm = 0; renderHome(true); } }, 8100);
  return true;
}
Object.assign(I18N.en, {
  "p30_am.h": "Who posts it",
  "p30_mk.over": "Make {n} reels: your footage supports about {k}",
  "p30_mk.sure": "Yes, make {n}: clips will repeat",
  "p30_cl.may": "The helper works only in tabs of its own, on the networks set to \"Your Chrome posts it\", and only for approved reels; it never closes your tabs or reads your passwords.",
  "p30_cl.unlink": "Unlink now",
  "p30_cl.unlinkhint": "Forgets the key and lets go of your Chrome at once; nothing is booked through Chrome until you link it again.",
  "p30_cl.unlinked": "Unlinked. The studio no longer uses your Chrome.",
  "p30_cl.recent": "What it did lately ({n})",
  "p30_cl.none": "Nothing yet.",
  "p30_rs.kept": "Viewers kept",
  "p30_rs.keptvs": "your other Shorts: {o} % · {n} studio Shorts",
  "p30_rs.keptn": "over {n} studio Shorts",
  "p30_rs.kepthint": "Of the people who started a studio Short, the share who kept watching (YouTube's engaged views), the middle Short of the last weeks. The number to raise before posting more.",
  "p30_wn.older": "Older than a week ({n})",
  "p30_am.on": "Your Chrome posts it on {n} (at your own risk)",
  "p30_am.onhint": "The studio fills in {n}'s own scheduler in your signed-in Chrome. {n}'s terms forbid scripts on its site: the account could be limited or closed.",
  "p30_am.offhint": "You post it: the file and the words wait in Posting, and the studio reminds you at the time.",
  "p30_am.never": "You post it. {n}'s rules forbid scripting its website and name permanent suspension, so the studio never does it.",
  "p30_am.terms": "{n}'s rules",
  "p30_am.saidon": "Your Chrome posts on {n} from now on.",
  "p30_am.saidoff": "You post it on {n}: nothing is booked there by the studio.",
  "p30_am.friends": "Friends on your LINE account",
  "p30_am.friendshint": "A message to all friends uses one of your monthly messages per friend (200 free a month in Japan). Enter the count and the studio books only what fits.",
  "p30_am.friendscost": "Each message to all friends uses {n} of your monthly messages; the studio books only what fits in the month's 200 free.",
  "p30_am.friendssaved": "Saved. Plan posts counts LINE's monthly messages from now on.",
  "p30_pub.youpost": "You post it on {n}: download the file, copy the words, then post them there.",
  "p30_pub.nochrome": "You post it on {n}: its rules forbid scripting its website, so the studio leaves the posting to you.",
});
Object.assign(I18N.ja, {
  "p30_am.h": "投稿するのは",
  "p30_mk.over": "{n}本作る：素材で作れるのは約{k}本",
  "p30_mk.sure": "{n}本作る：同じクリップが重なります",
  "p30_cl.may": "ヘルパーは自分で開いたタブだけで、「Chromeで投稿」にしたSNSで、承認済みのリールだけを扱います。あなたのタブを閉じたり、パスワードを読んだりはしません。",
  "p30_cl.unlink": "今すぐ連携を切る",
  "p30_cl.unlinkhint": "キーを消し、すぐにChromeから離れます。もう一度つなぐまで、Chromeでの予約はしません。",
  "p30_cl.unlinked": "連携を切りました。スタジオはもうChromeを使いません。",
  "p30_cl.recent": "最近の操作（{n}）",
  "p30_cl.none": "まだありません。",
  "p30_rs.kept": "見続けた人の割合",
  "p30_rs.keptvs": "ほかのショート：{o} %・スタジオのショート{n}本",
  "p30_rs.keptn": "スタジオのショート{n}本",
  "p30_rs.kepthint": "スタジオのショートを見始めた人のうち、見続けた人の割合（YouTubeのエンゲージ ビュー）。最近のショートの中央値です。本数を増やす前に上げたい数字です。",
  "p30_wn.older": "1週間より前のもの（{n}）",
  "p30_am.on": "{n}はChromeで自動投稿する（自己責任）",
  "p30_am.onhint": "サインイン済みのChromeで、{n}の予約画面にスタジオが入力します。{n}の規約はサイト上のスクリプト操作を禁じており、アカウントが制限・停止されることがあります。",
  "p30_am.offhint": "ご自身で投稿します。ファイルと文章は「投稿」に用意され、時間になるとお知らせします。",
  "p30_am.never": "ご自身で投稿します。{n}のルールはサイトのスクリプト操作を禁じ、永久凍結もあり得るとしているため、スタジオは行いません。",
  "p30_am.terms": "{n}のルール",
  "p30_am.saidon": "これから{n}はChromeで投稿します。",
  "p30_am.saidoff": "{n}はご自身で投稿します。スタジオは予約しません。",
  "p30_am.friends": "LINE公式アカウントの友だちの数",
  "p30_am.friendshint": "友だち全員への配信は、友だち1人につき月の通数を1通使います（日本の無料プランは月200通）。人数を入れると、収まる分だけ予約します。",
  "p30_am.friendscost": "友だち全員への配信1回で、月の通数を{n}通使います。月200通の無料分に収まる分だけ予約します。",
  "p30_am.friendssaved": "保存しました。これから自動の予約はLINEの月の通数を数えます。",
  "p30_pub.youpost": "{n}はご自身で投稿します。ファイルを保存し、文章をコピーして、{n}で投稿してください。",
  "p30_pub.nochrome": "{n}はご自身で投稿します。{n}のルールがサイトのスクリプト操作を禁じているためです。",
});
/* AI money (30 Nov 2026 capture: "$9.77 of $23.00, all AI so far" beside "$14.96 November"): two different sums, now
   named. The spending limit counts the AI tools used on reels (py/studio/ai.py spent, purpose "ai…"); the month counts
   every paid call (reviews, words, moving photos, music). */
Object.assign(I18N.en, { "key.alltime": "AI tools on reels so far (what this limit counts)", "d_cm.title": "Every paid AI call this month" });
Object.assign(I18N.ja, { "key.alltime": "リール用AIツールの累計（この上限が数える分）", "d_cm.title": "今月の有料AIすべて" });
