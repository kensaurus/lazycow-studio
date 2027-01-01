/* ---------- 30 Nov 2026 review pass: the words-and-picture gate in Review, and the strings of this pass ----------
   An outside review of the studio (30 Nov 2026) found Review was not a gate: no reel rejected in 30 days, "Approve all"
   in the header, and 19 booked reels with words over the wrong picture. Approve now stops at a reel whose AI review
   found such a place (server/trust.mjs wordsRefusal) and shows it here, with a re-cut and an "I checked" approve. */
var rvWords = {};  // var: parts drawn before this one is read may ask for it  // slug -> the server's reason, until the reel is approved or leaves the queue
/* The plan check beside the reel names that place already: then Approve itself reads "I checked the words: approve", and the
   reason is not said a second time after a press (25 Dec 2026: the same red lines stood there twice, with two black buttons). */
const rvWrongPic = (slug) => (rvPlan[slug]?.parts || []).some((p) => p.id === "picture" && p.verdict === "fix");
const rvCheckedBtn = (slug, first) => `<button class="${first ? "primary" : ""}" data-revok="${esc(slug)}" data-words="1" ${revBusy ? "disabled" : ""} data-kind="do">${ico("check", "sm")}${revBusy === slug ? `<span class="spin sm"></span>${esc(tr("rv.approving"))}` : esc(tr("p30_rv.checked"))}</button>`;
function rvWordsHtml(slug) {
  return `<div class="rv-words" role="alert"><p class="meta">${ico("alert", "sm")} ${esc(rvWords[slug])}</p>
    <a class="btn" href="#/versions" data-kind="open">${ico("scissors", "sm")}${esc(tr("p30_rv.recut"))}</a>
    ${rvCheckedBtn(slug, true)}</div>`;
}
Object.assign(I18N.en, {

  "p30_rv.recut": "Re-cut in Versions",
  "p30_rv.checked": "I checked the words: approve",
});
Object.assign(I18N.ja, {

  "p30_rv.recut": "「バージョン」で作り直す",
  "p30_rv.checked": "言葉を確認した：承認する",
});

/* Settings › Accounts › a network: who posts it. On a Chrome network (X, TikTok, LinkedIn, Pinterest, Google Maps, LINE)
   the switch "Your Chrome posts it" sits beside the network's own rule, quoted, with its link (docs/network-rules.md).
   X has no switch: its rules name permanent suspension for scripting its website. */
function amcrRow(n, row) {
  const sp = chanOf(n);
  if (!sp || !("chrome" in sp) || (sp.chromeNever && connections?.[n]?.connected)) return "";
  const name = NET_NAME[n] || n, rule = sp.rule ? `<blockquote class="amcr-rule">“${esc(sp.rule.says)}” <a href="${escUrl(sp.rule.url)}" target="_blank" rel="noopener">${esc(tr("p30_am.terms", { n: name }))} ↗</a></blockquote>` : "";
  const v = sp.chromeNever ? `<p class="meta">${esc(tr("p30_am.never", { n: name }))}</p>${rule}`
    : `<label class="amcr-sw"><input type="checkbox" data-amcchrome="${esc(n)}" ${sp.chrome ? "checked" : ""}> ${esc(tr("p30_am.on", { n: name }))}</label>
      <p class="meta">${esc(tr(sp.chrome ? "p30_am.onhint" : "p30_am.offhint", { n: name }))}</p>${rule}`;
  const line = n === "line-oa" ? `<label class="amcr-line">${esc(tr("p30_am.friends"))} <input type="number" min="0" step="1" inputmode="numeric" data-amcfriends="line-oa" value="${sp.friends || ""}" placeholder="0" style="width:7em"></label>
    <p class="meta">${esc(tr(sp.friends ? "p30_am.friendscost" : "p30_am.friendshint", { n: sp.friends || 0 }))}</p>` : "";
  // Reading the view counts is a choice of its own, off until turned on (server/autoplan.mjs readOn); X has none.
  const reads = "reads" in sp ? row(tr("p30_am.readh"), `<label class="amcr-sw"><input type="checkbox" data-amcreads="${esc(n)}" ${sp.reads ? "checked" : ""}> ${esc(tr("p30_am.read", { n: name }))}</label>
      <p class="meta">${esc(tr(sp.reads ? "p30_am.readon" : "p30_am.readoff", { n: name }))}</p>`, "amc-reads") : "";
  return row(tr("p30_am.h"), v + line, "amc-chrome") + reads;
}
document.addEventListener("change", async (e) => {
  const c = e.target.closest?.("[data-amcreads]"); if (!c) return;
  const name = NET_NAME[c.dataset.amcreads] || c.dataset.amcreads;
  c.disabled = true;
  try {
    channelsSpec = await post("/api/channels/set", { id: c.dataset.amcreads, reads: c.checked });
    toast(`${ico("check", "sm")} ${esc(tr(c.checked ? "p30_am.readsaidon" : "p30_am.readsaidoff", { n: name }))}`, 4000);
  } catch (err) { c.checked = !c.checked; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  c.disabled = false; renderHome(true);
});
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
/* Settings › General › Chrome link (30 Nov 2026 review: "grants standing control of a signed-in browser; the page does not
   say what the helper may touch or how to stop it at once"): what it may do, its last ten actions, and Unlink now. */
var clRecent = null;
function clRecentHtml() {
  if (clRecent === null) { clRecent = undefined; api("/api/helper/recent").then((r) => { clRecent = r.rows || []; if (page === "keys") renderHome(true); }, () => { clRecent = []; }); }
  if (!clRecent) return `<p class="st-say2">–</p>`;
  const tone = (r) => (r.status === "done" ? "good" : ["failed", "error"].includes(r.status) ? "bad" : "none");
  const list = (rows) => `<ol class="st-lates">${rows.map((r) => `<li class="t-${tone(r)}"><i aria-hidden="true">${ico({ good: "check", bad: "x" }[tone(r)] || "clock", "sm")}</i><span>${esc(jobName(r.what))}</span><time>${esc(whenText(r.ended))}</time>${r.last ? `<small title="${esc(WN.plain(r.last))}">${esc(WN.plain(r.last))}</small>` : ""}</li>`).join("")}</ol>`, more = clRecent.slice(5);
  return clRecent.length ? `${list(clRecent.slice(0, 5))}${more.length ? `<details><summary>${esc(tr("p30_cl.more", { n: more.length }))}</summary>${list(more)}</details>` : ""}` : `<p class="st-say2">${esc(tr("p30_cl.none"))}</p>`;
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
  "p30_cl.may": "The helper works only in tabs of its own. It posts only on the networks set to \"Your Chrome posts it\", and only approved reels. It reads view counts only on the networks where you turned that on. It never opens X, closes your tabs or reads your passwords.",
  "p30_cl.unlink": "Unlink now",
  "p30_cl.unlinkhint": "Forgets the key and lets go of your Chrome at once; nothing is booked through Chrome until you link it again.",
  "p30_cl.unlinked": "Unlinked. The studio no longer uses your Chrome.",
  "p30_cl.more": "{n} more", "p30_cl.none": "Nothing yet.",
 
  "p30_rs.keptvs": "your other Shorts: {o} % · {n} studio Shorts",
  "p30_rs.keptn": "over {n} studio Shorts",
  "p30_rs.kepthint": "Of the people who started a studio Short, the share who kept watching (YouTube's engaged views), the middle Short of the last weeks. The number to raise before posting more.",
  "p30_wn.older": "Older than a week ({n})",
  "p30_am.on": "Your Chrome posts it on {n} (at your own risk)",
  "p30_am.onhint": "The studio fills in {n}'s own scheduler in your signed-in Chrome. {n}'s terms forbid scripts on its site: the account could be limited or closed.",
  "p30_am.offhint": "You post it: the file and the words wait in Posting, and the studio reminds you at the time.",
  "p30_am.never": "You post it. {n}'s rules forbid scripting its website and name permanent suspension. The studio can post through its paid service instead.",
  "p30_am.terms": "{n}'s rules",
  "p30_am.readh": "View counts",
  "p30_am.read": "Your Chrome reads {n}'s view counts (at your own risk)",
  "p30_am.readon": "Once an hour the studio opens your own posts on {n} in your Chrome and reads their counts. The same rule covers this: the account could be limited or closed.",
  "p30_am.readoff": "Off: the studio does not open {n} to read counts, so it cannot tell you how these posts do. Type the numbers in under Learn › Every post.",
  "p30_am.readsaidon": "Your Chrome reads {n}'s view counts from now on.",
  "p30_am.readsaidoff": "The studio no longer reads {n}'s view counts.",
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
  "p30_cl.may": "ヘルパーは自分で開いたタブだけを使います。投稿するのは「Chromeで投稿」にしたSNSの、承認済みのリールだけです。再生数を読むのは、読み取りをオンにしたSNSだけです。Xは開きません。あなたのタブを閉じたり、パスワードを読んだりもしません。",
  "p30_cl.unlink": "今すぐ連携を切る",
  "p30_cl.unlinkhint": "キーを消し、すぐにChromeから離れます。もう一度つなぐまで、Chromeでの予約はしません。",
  "p30_cl.unlinked": "連携を切りました。スタジオはもうChromeを使いません。",
  "p30_cl.more": "ほか{n}件", "p30_cl.none": "まだありません。",
 
  "p30_rs.keptvs": "ほかのショート：{o} %・スタジオのショート{n}本",
  "p30_rs.keptn": "スタジオのショート{n}本",
  "p30_rs.kepthint": "スタジオのショートを見始めた人のうち、見続けた人の割合（YouTubeのエンゲージ ビュー）。最近のショートの中央値です。本数を増やす前に上げたい数字です。",
  "p30_wn.older": "1週間より前のもの（{n}）",
  "p30_am.on": "{n}はChromeで自動投稿する（自己責任）",
  "p30_am.readh": "再生数",
  "p30_am.read": "{n}の再生数をChromeで読む（自己責任）",
  "p30_am.readon": "1時間に1回、Chromeで{n}の自分の投稿を開いて、再生数などを読みます。これも上の規約の対象です。アカウントが制限されたり、停止されたりすることがあります。",
  "p30_am.readoff": "オフ：{n}を開いて数字を読むことはありません。そのため、投稿の効果は分かりません。数字は「分析」の投稿一覧で入力できます。",
  "p30_am.readsaidon": "これから{n}の再生数をChromeで読みます。",
  "p30_am.readsaidoff": "{n}の再生数は読まなくなりました。",
  "p30_am.onhint": "サインイン済みのChromeで、{n}の予約画面にスタジオが入力します。{n}の規約はサイト上のスクリプト操作を禁じており、アカウントが制限・停止されることがあります。",
  "p30_am.offhint": "ご自身で投稿します。ファイルと文章は「投稿」に用意され、時間になるとお知らせします。",
  "p30_am.never": "ご自身で投稿します。{n}のルールはサイトのスクリプト操作を禁じ、永久凍結もあり得るとしています。有料サービスにつなげば、スタジオから投稿できます。",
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
Object.assign(I18N.en, { "d_cm.title": "Every paid AI call this month" });
Object.assign(I18N.ja, { "d_cm.title": "今月の有料AIすべて" });
/* Posting health (BL-216, 30 Nov 2026 review: "Runs by itself" is true only with the computer on): one line on Posting.
   Posts the studio sends itself (queued) need this computer on and the studio running at their time; YouTube and the
   networks that hold their own schedule do not. Amber when a post failed or went missing in the last 7 days. */
function p30Health() {
  if (!postsLoaded || woByHand()) return "";  // nothing is booked and nothing can be: "every booked post has its way out" said nothing
  const now = Date.now(), week = now + 7 * 864e5, back = now - 7 * 864e5;
  const mine = postsLog.filter((p) => p.status === "queued" && !handingOver(p) && p.network !== "all" && p.at && Date.parse(p.at) > now && Date.parse(p.at) < week)
    .sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  const bad = postsLog.filter((p) => ["failed", "missing"].includes(p.status) && p.at && Date.parse(p.at) > back && Date.parse(p.at) < now).length;
  const parts = [];
  if (mine.length) parts.push(tr("p30_ph.here", { n: mine.length, t: whenText(mine[0].at) }));
  if (bad) parts.push(tr("p30_ph.bad", { n: bad }));
  const old = staleView?.total || 0, away = new Set(mine.map((p) => p.network).filter((n) => autoView?.ready?.[n] === false));
  if (old) parts.push(tr(old === 1 ? "p30_ph.old1" : "p30_ph.old", { n: old }));
  if (away.size) parts.push(tr("p30_ph.away", { n: [...away].map((n) => NET_NAME[n] || n).join(", ") }));
  const line = parts.length ? parts.join(" ") : tr("p30_ph.ok");
  const warn = bad || old || away.size;
  return `<p class="note p30-health ${warn ? "warn" : "ok"}" role="status">${ico(warn ? "alert" : "check", "sm")} ${esc(line)}${old || away.size ? ` <a href="#/accounts">${esc(tr("p30_ph.go"))}</a>` : ""}</p>`;
}
Object.assign(I18N.en, {
  "p30_ph.here": "This computer sends {n} of these posts: keep it on. The first goes {t}.",
  "p30_ph.bad": "{n} posts failed or went missing in the last 7 days: see What needs you.",
  "p30_ph.old": "{n} bookings still hold the old video. The studio swaps them where it is signed in.", "p30_ph.old1": "1 booking still holds the old video. The studio swaps it where it is signed in.",
  "p30_ph.away": "Not connected, so nothing can go out there: {n}.", "p30_ph.go": "Check the accounts",
  "p30_ph.ok": "Every booked post has its way out; the networks that hold their own schedule post even with this computer off.",
  "p30_ph.drawer": "This computer sends it {t}: keep it on with the studio running then.",
  "p30_ph.handing": "It is being handed to {n}. If no answer comes within half an hour, Today asks you to look there.",
  "stp.maybe": "May be there already: look first",
  "dbt.look": "Look on {n}", "vst.partn": "Part {n}", "dbt.yes": "It is there", "dbt.no": "It is not there", "dbt.ask": "Did you look, and it is not there? It can then go out again.", "dbt.free": "Good. You can book it again now.",
});
Object.assign(I18N.ja, {
  "p30_ph.here": "このPCが送るのは{n}件です。つけたままにしてください（最初は{t}）。",
  "p30_ph.bad": "この7日で{n}件が失敗または未確認です。「対応が必要」を見てください。",
  "p30_ph.old": "予約{n}件は、まだ前の動画のままです。サインイン済みのSNSから差し替えます。", "p30_ph.old1": "予約1件は、まだ前の動画のままです。サインイン済みのSNSなら差し替えます。",
  "p30_ph.away": "つながっていないため、投稿できません：{n}。", "p30_ph.go": "アカウントを確認",
  "p30_ph.ok": "予約はすべて送り先があります。予約を相手側で持つSNSは、PCが止まっていても投稿されます。",
  "p30_ph.drawer": "このPCが{t}に送ります。その時刻にPCとスタジオを起動しておいてください。",
  "p30_ph.handing": "{n}に渡しています。30分たっても返事がなければ、「今日」で確認をお願いします。",
  "stp.maybe": "投稿済みかも：先に確認",
  "dbt.look": "{n}で確認", "vst.partn": "第{n}話", "dbt.yes": "ありました", "dbt.no": "ありませんでした", "dbt.ask": "確認して、ありませんでしたか？もう一度投稿できるようになります。", "dbt.free": "もう一度予約できます。",
});
Object.assign(I18N.en, { "p30_fh.more": "Your cameras, and where you filmed" });
Object.assign(I18N.ja, { "p30_fh.more": "素材の残り・カメラ・撮影場所" });
/* BL-210 (30 Nov 2026): on a phone the checks and Runs by itself under the schedule fold (1,201 px of a 3,078 px page).
   BL-259 (2 Dec): a desktop folds them too (open, Posting was 2.2 screens; the summary still says how many to look at
   and What needs you lists them), and it stays open once the person opens it. A jump link opens it (data-wnjump). */
const P30_OPEN = "lc.posting.checksOpen";
function p30Fold(inner, n) {
  let open = false;
  // open when the person left it open, or a jump link opened it in this tab (a redraw must not shut it under them)
  try { open = localStorage.getItem(P30_OPEN) === "1" || sessionStorage.getItem(P30_OPEN) === "1"; } catch { /* private window */ }
  return `<details class="p30-fold" ${open ? "open" : ""}><summary>${esc(tr(n ? "p30_ps.look" : "p30_ps.auto", { n }))}</summary>${inner}</details>`;
}
document.addEventListener("toggle", (e) => {
  if (!e.target.matches?.(".p30-fold")) return;
  try {
    if (e.target.dataset.jump) { delete e.target.dataset.jump; sessionStorage.setItem(P30_OPEN, "1"); return; }  // a jump link: this tab only
    localStorage.setItem(P30_OPEN, e.target.open ? "1" : "0");
    if (!e.target.open) sessionStorage.removeItem(P30_OPEN);
  } catch { /* private window */ }
}, true);
/* A jump link, or a Needs-you "See Posting" (2 Dec: the missed posts' Book again sit in this fold; on Posting already the
   link changed nothing on screen), opens the fold and brings it into view. */
document.addEventListener("click", (e) => {
  const a = e.target.closest?.('[data-wnjump], a.wn-fix[href="#/posting"]');
  if (!a) return;
  setTimeout(() => {
    const folds = [...document.querySelectorAll(".p30-fold")];
    folds.forEach((d) => { if (!d.open) { d.dataset.jump = "1"; d.open = true; } });
    if (!a.dataset.wnjump) folds[0]?.scrollIntoView({ block: "start", behavior: moCalm() ? "auto" : "smooth" });
  }, 300);
});
Object.assign(I18N.en, { "p30_ps.look": "Before these go out: {n} to look at, and Runs by itself", "p30_ps.auto": "Runs by itself" });
Object.assign(I18N.ja, { "p30_ps.look": "投稿の前に：確認{n}件と自動で動くこと", "p30_ps.auto": "自動で動くこと" });
Object.assign(I18N.en, { "p30_sc.fix": "{n} lines over the wrong picture", "p30_sc.fix1": "1 line over the wrong picture", "p30_sc.fixline": "“{l}” stands over: {s}", "p30_sc.unread": "Not checked by AI", "p30_sc.short": "Words fit the pictures",
  "p30_sc.untrusted": "The AI review's score has not gone with views here (rank correlation {r}; it counts from 0.3), so no number is shown. Its notes on words and picture still apply." });
Object.assign(I18N.ja, { "p30_sc.fix": "{n}行が映像と違います", "p30_sc.fix1": "1行が映像と違います", "p30_sc.fixline": "「{l}」の映像：{s}", "p30_sc.unread": "AIの確認はまだ", "p30_sc.short": "言葉と映像は合っています",
  "p30_sc.untrusted": "AIレビューのスコアは、ここでは再生数と連動していません（順位相関 {r}、0.3 から使います）。そのため数字は出しません。言葉と映像についての指摘は有効です。" });
/* BL-218 (30 Nov 2026): counts named for what they count (docs/handbook.md › What each count counts). */
Object.assign(I18N.en, { "am.hub": "{n} networks" });
Object.assign(I18N.ja, { "am.hub": "SNS {n}" });
/* Send to my phone (BL-239): the reel's file and words on a page a phone on the same Wi-Fi opens by QR
   (server/pickup.mjs, closed after 30 minutes). Shown in the post drawer for an approved reel. */
var p30Pick = null;  // {slug, net, url, until} | {slug, net, error}
function p30PickHtml(slug, net) {
  const p = p30Pick && p30Pick.slug === slug && p30Pick.net === net ? p30Pick : null;
  if (!p) return "";
  if (p.error) return `<p class="bad">${ico("alert", "sm")} ${esc(p.error)}</p>`;
  return `<div class="p30-pick"><img src="/api/intake/qr?u=${encodeURIComponent(p.url)}" alt="${esc(tr("p30_pk.qr"))}" width="180" height="180">
    <p class="meta">${esc(tr("p30_pk.hint", { t: whenText(p.until) }))}</p><code>${esc(p.url)}</code></div>`;
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-dphone]"); if (!b || !drawer) return;
  b.disabled = true;
  const { slug, net } = drawer;
  try { const r = await post("/api/pickup", { slug, network: net }); p30Pick = { slug, net, url: r.url, until: r.until }; }
  catch (err) { p30Pick = { slug, net, error: err.message }; }
  paintDrawer();
});
Object.assign(I18N.en, { "p30_pk.btn": "Send to my phone", "p30_pk.qr": "QR code: open it with the phone's camera",
  "p30_pk.hint": "Open it with the phone's camera on the same Wi-Fi: save the video, copy the words, post from the app. The link closes {t}." });
Object.assign(I18N.ja, { "p30_pk.btn": "スマホに送る", "p30_pk.qr": "QRコード：スマホのカメラで開いてください",
  "p30_pk.hint": "同じWi-Fiのスマホのカメラで開き、動画を保存し、文章をコピーして、アプリから投稿してください。リンクは{t}に閉じます。" });
Object.assign(I18N.en, { });
Object.assign(I18N.ja, { });
