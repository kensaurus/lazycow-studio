/* ---------- A way on where somebody got stuck (1 Jan 2027, a walk through the first days) ----------
   1. Too few clips fit: Today said "Your first video is ready to make", the press failed, and the hard Make page opened.
      Now the card says how many fit and why the others do not, with one press for the commonest reason (people who agreed),
      one for a video made from whatever is there, and the box to add more.
   2. "Make another reel": the same large choices as the first time, the ones not used yet first.
   3. Posting by hand with no account: the approved videos with their two ways out, not an empty timetable.
   Styles css/50-way-on.css. */
Object.assign(I18N.en, {
  "wo.t": "{n} of your clips fit this video. It needs {need}.", "wo.t1": "Only 1 of your clips fits this video. It needs {need}.", "wo.t0": "None of your clips fit this video yet. It needs {need}.",
  "wo.people": "{n} show people", "wo.short": "{n} are shorter than 2.3 seconds", "wo.filler": "{n} show nothing much (ground, blur)", "wo.place": "{n} were filmed somewhere else",
  "wo.out": "Left out:", "wo.agreed": "Everyone in them agreed: use those too", "wo.any": "Make a video from the clips that are there", "wo.more": "Add {m} more", "wo.eg": "For example: {s}.",
  "wo.can": "{n} of {all} can be used in a video.", "wo.peopleon": "Clips with people are used too. Review still shows you every video first.",
  "wo.another": "What is the next one about?", "wo.anothersub": "Press one. The studio makes it from your clips.", "wo.back": "Back to Today",
  "wo.making": "“{t}” is being made", "wo.start": "Your next video is being started", "wo.see": "See how far it is",
  "wo.hand.h": "Ready to post", "wo.hand.none": "No approved video is waiting.", "wo.hand.review": "Videos to watch: {n}", "wo.hand.out": "Posted by you: {n}.", "wo.hand.why": "No account is connected, so you post them yourself. The studio cannot see how many people watch those.", "wo.hand.connect": "Connect an account",
  "wo.res": "Posted by you: {n}. The studio cannot see who watches them. Connect the account, and the numbers come in.",
  "wo.fine": "It is fine", "wo.f.filler": "This clip may show nothing much, for example the ground or a blur.", "wo.f.weak": "This clip may not fit the words over it.", "wo.f.misfit": "The words say something this picture does not show: {w}",
  "wo.easy": "No account needed", "wo.easysub": "Connecting is technical and takes a while. You can start without it: post each video from your phone or from this computer, and the studio prepares the video and the words.", "wo.easygo": "Post by hand for now",
  "wo.yt.s5": "Then press Connect YouTube above. Google warns that it has not verified this app: it is the one you just made. Press Advanced, then the link “Go to …”.",
  "wo.fb.s1": "Open Meta's page for new apps. Give the app any name and your e-mail address, then Next.", "wo.fb.s2": "Choose “Manage everything on your Page”, then Next.", "wo.fb.s3": "Asked for a business portfolio: “I don't want to connect a business portfolio yet.” Then Next until “Go to dashboard”.", "wo.fb.s4": "On the dashboard, open that use case and press Add beside pages_manage_posts and pages_read_engagement.", "wo.fb.s5": "Open App settings › Basic. Copy the App ID and the App secret into the boxes below.",
});
Object.assign(I18N.ja, {
  "wo.t": "この動画に合うクリップは{n}本です。{need}本必要です。", "wo.t1": "この動画に合うクリップは1本だけです。{need}本必要です。", "wo.t0": "この動画に合うクリップがまだありません。{need}本必要です。",
  "wo.people": "人が映っている：{n}本", "wo.short": "2.3秒より短い：{n}本", "wo.filler": "地面やぶれなど、見どころがない：{n}本", "wo.place": "別の場所で撮った：{n}本",
  "wo.out": "使っていないクリップ", "wo.agreed": "映っている人の了承を得ています。使ってください", "wo.any": "いまあるクリップで動画を作る", "wo.more": "あと{m}本追加する", "wo.eg": "例：{s}。",
  "wo.can": "{all}本のうち{n}本を動画に使えます。", "wo.peopleon": "人が映っているクリップも使います。できた動画は、必ず先に「確認」で見られます。",
  "wo.another": "次は、どんな動画にしますか？", "wo.anothersub": "ひとつ押すと、いまあるクリップから作ります。", "wo.back": "今日のページに戻る",
  "wo.making": "「{t}」を作っています", "wo.start": "次の動画の準備を始めました", "wo.see": "進み具合を見る",
  "wo.hand.h": "投稿できる動画", "wo.hand.none": "投稿を待っている承認済みの動画はありません。", "wo.hand.review": "確認を待つ動画：{n}本", "wo.hand.out": "自分で投稿した動画：{n}本。", "wo.hand.why": "アカウントを連携していないので、自分で投稿します。その動画が何回見られたかは、スタジオには分かりません。", "wo.hand.connect": "アカウントを連携する",
  "wo.res": "自分で投稿した動画：{n}本。何回見られたかは、スタジオには分かりません。アカウントを連携すると、数字が届きます。",
  "wo.fine": "このままでよい", "wo.f.filler": "地面やぶれた映像など、見どころのないクリップかもしれません。", "wo.f.weak": "上に出る言葉と合っていないかもしれません。", "wo.f.misfit": "言葉と映像が合っていません：{w}",
  "wo.easy": "アカウントの連携なしでも始められます", "wo.easysub": "連携の設定は少し専門的で、時間もかかります。まずは、スマホかこのパソコンから1本ずつ自分で投稿できます。動画と文章はスタジオが用意します。", "wo.easygo": "まずは自分で投稿する",
  "wo.yt.s5": "最後に、上の「YouTubeに接続」を押します。「このアプリはGoogleで確認されていません」と出ますが、いま自分で作ったアプリです。「詳細」を押し、その下の「…に移動」を押します。",
  "wo.fb.s1": "Metaの新しいアプリのページを開きます。好きな名前とメールアドレスを入れて「次へ」を押します。", "wo.fb.s2": "Facebookページを管理する項目（英語では Manage everything on your Page）を選んで「次へ」を押します。", "wo.fb.s3": "ビジネスポートフォリオは「まだ連携しない」を選べます。「次へ」を続けて押し、ダッシュボードを開きます。", "wo.fb.s4": "ダッシュボードで、選んだ項目を開き、pages_manage_posts と pages_read_engagement の横の「追加」を押します。", "wo.fb.s5": "「アプリの設定」›「ベーシック」を開き、アプリIDとapp secretを下の欄にコピーします。",
});
/** Clips with people in them may be used: said once per project on this browser (the box under More on Make reels is the same switch). */
const facesKey = () => `studio.faces.${wsView?.running || "main"}`;
function facesLoad() { if (!wsView?.running || facesLoad.at === wsView.running) return; facesLoad.at = wsView.running; const own = lsGet(facesKey(), ""); if (own === "1" || (!own && consentAll())) autoFaces = true; }  // agreed on the computer: a phone or another browser does not ask again
var fjFew = null, fjMore = false;  // the video that found too few clips: {key, n}; "Make another" was pressed
/** The story somebody asked for finds too few clips: the one that just failed, or every one of their own, counted before the press. */
function woShort(mine) {
  if (fjFew && themes?.[fjFew.key]) return fjFew;
  const keys = mine.map(([k]) => k), fit = MK.fit || {};
  return keys.length && keys.every((k) => fit[k] != null && fit[k] < MK.need) ? { key: keys[0], n: fit[keys[0]] } : null;
}
/** What is left out and why, as short marks; nothing when nothing is. */
function woOutHtml() {
  const out = { ...(foot.h?.out || {}) }; if (autoFaces) delete out.people;
  const rows = ["people", "short", "filler", "place"].filter((k) => out[k] > 0);
  return rows.length ? `<p class="wo-out"><b>${esc(tr("wo.out"))}</b>${rows.map((k) => `<span class="tag">${ico({ people: "user", short: "clock", filler: "eye", place: "pin" }[k], "sm")}${esc(tr(`wo.${k}`, { n: out[k] }))}</span>`).join("")}</p>` : "";
}
const woAgreeBtn = (cls) => (!autoFaces && foot.h?.out?.people > 0 ? `<button type="button" class="${cls}" data-woagree="1" data-kind="do">${ico("check", "sm")}${esc(tr("wo.agreed"))}</button>` : "");
function woFewHtml(f) {
  // "From the clips that are there" only when they are enough: the press ended on this same card (1 Jan 2027).
  const h = foot.h, left = h ? (autoFaces ? h.withPeople?.usable : h.usable) ?? 0 : MK.need;
  const agree = woAgreeBtn("primary big"), any = left >= MK.need && !mkIsAny(f.key) && mkAnyId() ? `<button type="button" class="${agree ? "big" : "primary big"}" data-woany="1" data-kind="make">${ico("clapper", "sm")}${esc(tr("wo.any"))}</button>` : "";
  const shots = (themes?.[f.key]?.edit?.shots || []).slice(0, 3).join(lang === "ja" ? "、" : ", ");
  return `<h2>${esc(tr(f.n === 1 ? "wo.t1" : f.n ? "wo.t" : "wo.t0", { n: f.n, need: MK.need }))}</h2>${woOutHtml()}${agree || any ? `<div class="row wrap">${agree}${any}</div>` : ""}
    ${addDropHtml(esc(tr("wo.more", { m: Math.max(1, MK.need - f.n) })), shots ? esc(tr("wo.eg", { s: shots })) : "", "hm-drop")}`;
}
/** Today, in one line, while the next video is made: the first one has a card of its own. */
function woMakingHtml() {
  const r = overview.reels.find((x) => !x.house && x.job?.status === "running") || overview.reels.find((x) => !x.house && busyJob(x));
  if (!r && !autoWaiting && !MK.busy) return "";
  return `<p class="wo-now" role="status"><span class="spin sm"></span><b>${esc(r ? tr("wo.making", { t: reelName(r.slug) }) : tr("wo.start"))}</b>${r?.job?.eta ? `<span>${esc(mins(r.job.eta))}</span>` : ""}${r ? `<a href="#/making">${esc(tr("wo.see"))} ›</a>` : ""}</p>`;
}
/** Is this story (or a theme saved from it) in a video already? */
const woUsed = (id) => (overview.reels || []).some((r) => !r.house && (r.theme === id || String(r.theme || "").startsWith(`${id}-`)));
/** Posting by hand: nothing can book, and nothing is booked ahead. */
function woByHand() { const w = rvWhere(); return !!w && !w.ready.length && !bookedAhead().length; }
/** The videos somebody put out themselves, each counted once. */
const woPosted = () => new Set(postsLog.filter((p) => p.network !== "all" && p.status === "posted").map((p) => p.slug.replace(/^story-/, ""))).size;
function woHandHtml() {
  const out = new Set(postsLog.filter((p) => p.network !== "all" && !["failed", "missing", "canceled"].includes(p.status)).map((p) => p.slug.replace(/^story-/, "")));
  const list = overview.reels.filter((r) => !r.house && r.status === "approved" && r.rendered && !busyJob(r) && !isSkipped(r.slug) && !out.has(r.slug)).sort((a, b) => (b.updated || 0) - (a.updated || 0)).slice(0, 6), wait = needsReview().length, n = woPosted();
  return `<section class="wo-hand" aria-labelledby="woHandH"><h2 id="woHandH">${esc(tr("wo.hand.h"))}</h2>
    ${list.length ? `<ul>${list.map((r) => `<li><img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy"><div><b lang="ja">${esc(reelName(r.slug))}</b><div class="row wrap"><button type="button" data-fjphone="${esc(r.slug)}" data-kind="open">${ico("phone", "sm")}${esc(tr("fj_c.ok.phone"))}</button><button type="button" data-phhere="${esc(r.slug)}" data-kind="open">${ico("send", "sm")}${esc(tr("phr.btn"))}</button><button type="button" data-fjposted="${esc(r.slug)}" data-kind="do">${ico("check", "sm")}${esc(tr("fj_c.posted"))}</button></div></div></li>`).join("")}</ul>`
      : `<p>${esc(tr("wo.hand.none"))} ${wait ? `<a class="btn" href="#/review" data-kind="open">${ico("eye", "sm")}${esc(tr("wo.hand.review", { n: wait }))}</a>` : `<button type="button" data-openmaker="1" data-kind="make">${ico("clapper", "sm")}${esc(tr("act.make"))}</button>`}</p>`}
    <p class="meta">${n ? `<b>${esc(tr("wo.hand.out", { n }))}</b> ` : ""}${esc(tr("wo.hand.why"))} <a href="#/accounts">${esc(tr("wo.hand.connect"))} ›</a></p></section>`;
}
/** Footage: how many clips may be used, and why the rest may not. */
function woCanHtml(h) {
  if (!h?.all) return "";
  const n = autoFaces ? h.withPeople?.usable ?? h.usable : h.usable;
  return n >= h.all && !autoFaces ? "" : `<div class="wo-can"><p><b>${esc(tr("wo.can", { n: Number(n).toLocaleString(), all: h.all.toLocaleString() }))}</b>${autoFaces ? ` <span class="meta">${esc(tr("wo.peopleon"))}</span>` : ""}</p>${woOutHtml()}${h.out?.people * 4 >= h.all ? woAgreeBtn("") : ""}</div>`;
}
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-fjmore]")) { fjMore = true; fjFew = null; if (page === "home") renderHome(true); else location.hash = "#/home"; window.scrollTo(0, 0); return; }
  if (e.target.closest?.("[data-wohome]")) { fjMore = false; fjFew = null; renderHome(true); return; }
  if (e.target.closest?.("[data-woany]")) return void woTry(null);
  const a = e.target.closest?.("[data-woagree]"); if (!a) return;
  a.disabled = true;
  try { wsView = await post("/api/workspaces/edit", { id: wsView?.running || "main", consentAll: true }); } catch (err) { a.disabled = false; return void toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  autoFaces = true; lsSet(facesKey(), "1"); MK.fit = null; MK.fitSig = "";
  const at = page === "home" ? fjFew || woShort(Object.entries(themes || {}).filter(([, t]) => t.own)) : null;
  if (at) woTry(at.key); else renderHome(true);
});
document.addEventListener("change", (e) => { if (e.target.id === "autoFaces") lsSet(facesKey(), e.target.checked ? "1" : "0"); });
/** Try again: this story with the clips that may be used now, or (null) the story for any place. Too few still: the card says so. */
async function woTry(key) {
  const first = !overview.reels.some((r) => !r.house);
  fjFew = null; if (first) fjGo = Date.now(); MK.fail = null; renderHome(true);
  if (!key) { await mkUseAny(); key = [...(autoThemes || [])][0]; }
  else if (await mkFitOf(key) >= MK.need) autopilot([key]);
  if (!autoWaiting && key) { const n = MK.fit?.[key] ?? 0; fjGo = 0; if (n < MK.need) { fjFew = { key, n }; fjMore = !first; } }
  if (page !== "home" && (first || fjFew)) location.hash = "#/home"; else renderHome(true);
}
window.addEventListener("hashchange", () => { if (!/^#\/(home)?$/.test(location.hash || "#/")) { fjMore = false; fjFew = null; } });
/* ---------- Review: a clip worth a look, in words, with "It is fine" beside it. It opened the editor and said "weak match to its line". ---------- */
const woFineKey = (slug, c) => `${slug}|${c.file}`, woFines = new Set(JSON.parse(lsGet("studio.fine", "[]")));
function woFine(slug, c) { return woFines.has(woFineKey(slug, c)); }
function lookWords(slug, i) {
  const c = lookChecks(overview.reels.find((r) => r.slug === slug)).find((x) => x.i === i); if (!c) return "";
  const f = c.flags.join(" "), w = /「(.+?)」/.exec(f)?.[1];
  return /say something/.test(f) ? tr("wo.f.misfit", { w: w ? `「${w}」` : "" }) : tr(/filler/.test(f) ? "wo.f.filler" : "wo.f.weak");
}
document.addEventListener("click", (e) => {
  const go = e.target.closest?.("[data-wolook]"), fine = e.target.closest?.("[data-wofine]");
  if (go) { const slug = go.dataset.wolook, i = lookChecks(overview.reels.find((r) => r.slug === slug))[0]?.i; if (i == null) return; sbOpen = { slug, shot: i + 1 }; sbTyped = null; renderHome(true); sbAsk(slug, i + 1); setTimeout(() => document.querySelector(".sbpanel")?.scrollIntoView({ block: "center" }), 150); }
  if (!fine) return;
  const slug = fine.dataset.slug, left = lookChecks(overview.reels.find((r) => r.slug === slug)), c = left.find((x) => x.i === +fine.dataset.wofine); if (!c) return;
  woFines.add(woFineKey(slug, c)); lsSet("studio.fine", JSON.stringify([...woFines].slice(-200)));
  const next = left.find((x) => x !== c); sbOpen = next ? { slug, shot: next.i + 1 } : null; sbTyped = null; renderHome(true); if (next) sbAsk(slug, next.i + 1);
});
/* ---------- Accounts: what nobody has to do, and Facebook's steps one by one (Meta's own pages, read 1 Jan 2027). ---------- */
const woEasyHtml = () => `<section class="wo-easy"><div><h2>${esc(tr("wo.easy"))}</h2><p>${esc(tr("wo.easysub"))}</p></div><a class="btn primary" href="#/posting" data-wobyhand="1" data-kind="open">${ico("phone", "sm")}${esc(tr("wo.easygo"))}</a></section>`;
const woFbSteps = () => `<ol class="idealist wo-fb"><li>${esc(tr("wo.fb.s1"))} <a href="https://developers.facebook.com/apps/creation/" target="_blank" rel="noopener">${esc(tr("ytg.open"))} ↗</a></li>${[2, 3, 4, 5].map((n) => `<li>${esc(tr(`wo.fb.s${n}`))}</li>`).join("")}</ol>`;
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-wobyhand]")) lsSet("studio.byhand", "1"); });
