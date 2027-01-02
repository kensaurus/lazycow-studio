/* ---------- Post: booked, but not approved ----------
   A video that was booked and then changed waits for a yes: what the studio sends itself does not go out, and what a
   network holds goes out as the old video. This says how many there are and when the first one goes; its window plays the
   new video, and one press approves it and swaps the old bookings. Nobody but the person says that the people in it
   agreed: that is asked first, and sent only with that press.
   GET /api/posts/unapproved, POST /api/reels/approve (a studio without them shows nothing). Looks: css/43-runway.css. */
const BY = { list: null, none: false, at: 0, log: null, open: false, sel: "", ask: "", busy: false, err: "", last: 0, noswap: new Set() };
async function byLoad() {
  BY.at = Date.now(); BY.log = postsLog;
  try { const v = await api("/api/posts/unapproved"); BY.list = Array.isArray(v?.list) ? v.list : []; }
  catch (e) { if (e.status === 404) BY.none = true; if (BY.none || !BY.open) BY.list = []; }  // hidden: What needs you still names them
  if (!BY.list?.length) BY.open = false;
  if (page === "posting" && atHome()) renderHome(true);
}
/** What this video needs now: "watch" (a yes), "consent" (first: did the people agree), "words", "make" or "making". */
const byNeeds = (x) => (x.next !== "watch" ? x.next : x.needs?.includes("words") ? "words" : x.needs?.includes("consent") ? "consent" : "watch");
/** What is sent. agreed: the person pressed "Everybody agreed" just now; without that it is never said. */
const byBody = (slug, agreed, r) => ({ slugs: [slug], ...(agreed === true ? { consent: true } : {}), ...(r ? { seen: { [slug]: { updated: r.updated, status: r.status } } } : {}) });
const bySoon = (x) => (x.late ? tr("by.late") : tr("by.first", { d: whenText(x.posts[0].at) }));
/** Approved, but the bookings could not be read, so they still hold the old video: said until the swap is asked for. */
const bySwapHtml = () => [...BY.noswap].map((s) => `<p class="rr-hand" role="status">${ico("alert", "sm")} ${esc(tr("by.noswap", { s: reelName(s) }))} <button type="button" class="linkbtn" data-byswap="${esc(s)}" data-kind="do">${esc(tr("by.swapnow"))}</button></p>`).join("");
/** What the studio did with the bookings, in words. */
function byDone(v) {
  const hand = v.byHand || [], late = v.tooLate || [], n = (v.swaps || []).length, bad = hand.length || late.length || v.swapError;
  toast(`${ico(bad ? "alert" : "check", "sm")} ${esc(tr("by.done"))}${n ? ` ${esc(tr(n === 1 ? "by.swaps1" : "by.swaps", { n }))}` : ""}${[...hand.map((p) => ["by.byhand", p]), ...late.map((p) => ["by.toolate", p])].map(([k, p]) => `<br>${esc(tr(k, { n: NET_NAME[p.network] || p.network, t: whenText(p.at) }))}`).join("")}`, bad ? 12000 : 6000);
}
/** The swap once more. Only for the video that was approved: one made again since asks for a new yes. */
async function bySwap(slug) {
  if (BY.busy) return; BY.busy = true;
  try { const v = await post("/api/reels/approve", { slugs: [slug], seen: { [slug]: { status: "approved" } } }); if (!v.swapError) BY.noswap.delete(slug); byDone(v); loadPosting(); }
  catch (e) { if (e.code === "changed") BY.noswap.delete(slug); toast(`${ico("alert", "sm")} ${esc(e.message)}`, 10000); }
  BY.busy = false; renderHome(true);
}
/** The line on Post. */
const byRowHtml = () => bySwapHtml() + byListHtml();
function byListHtml() {
  if (BY.none || !postsLogIn || !overviewLoaded) return "";
  if (Date.now() - BY.at > 60000 || (BY.log !== postsLog && Date.now() - BY.at > 3000)) byLoad();
  const list = BY.list || []; if (!list.length) return "";
  const pics = list.map((x) => overview.reels.find((r) => r.slug === x.slug)).filter((r) => r?.hook).slice(0, 5);
  return `<section class="by" aria-label="${esc(tr("by.h"))}"><p class="rw-say"><b>${esc(tr(list.length === 1 ? "by.n1" : "by.n", { n: list.length }))}</b><span>${esc(bySoon(list[0]))}</span></p>
    <span class="rw-pics" aria-hidden="true">${pics.map((r) => `<img src="${thumb(r.hook, 120)}&v=${r.updated || 0}" alt="" loading="lazy">`).join("")}</span>
    <button type="button" class="primary" data-byopen="1" data-kind="open">${esc(tr(list.length === 1 ? "by.see1" : "by.see"))}</button></section>`;
}
/** The chosen video, and never another one in its place: the list can change while somebody watches. */
const byNow = () => (BY.list || []).find((x) => !BY.sel || x.slug === BY.sel);
/** The one thing to press for this video. */
function byAct(x) {
  const need = byNeeds(x), go = (words) => `<a class="btn primary" href="#/reel/${esc(x.slug)}" data-kind="open">${esc(tr(words))}</a>`;
  if (need === "making") return `<p>${esc(tr("by.making"))}</p>`;
  if (need === "make") return `<p>${esc(tr("by.make"))}</p>${go("by.openmake")}`;
  if (need === "words") return `<p>${esc(tr("by.words"))}</p>${go("by.openwords")}`;
  const off = BY.busy ? "disabled" : "", old = x.posts.some((p) => p.what === "old"), yes = tr(old ? "by.yes" : "by.yesonly");
  if (need === "consent" && BY.ask === x.slug) return `<p role="status">${esc(tr("by.ask"))}</p>
    <button type="button" class="primary" data-byagreed="${esc(x.slug)}" data-kind="do" ${off}>${ico("check", "sm")}${esc(tr("by.agreed"))}</button><a class="btn" href="#/reel/${esc(x.slug)}" data-kind="open">${esc(tr("by.notagreed"))}</a>`;
  return `<button type="button" class="primary" data-byyes="${esc(x.slug)}" data-kind="do" ${off}>${ico(BY.busy ? "hourglass" : "check", "sm")}${esc(BY.busy ? tr("by.busy") : yes)}</button>`;
}
function byHtml() {
  const x = byNow(); if (!BY.list?.length) return "";
  const r = x && overview.reels.find((k) => k.slug === x.slug), what = (k) => x.posts.filter((p) => p.what === k);
  const line = (k) => (what(k).length ? `<li><b>${esc(tr(`by.w.${k}`))}</b>${what(k).map((p) => `<span>${netLogo(chOf(p.network), "sm")}${esc(whenText(p.at))}</span>`).join("")}</li>` : "");
  return `<div class="lightbox" data-byclose="1"><div class="lb-card planner rw-box by-box" role="dialog" aria-modal="true" tabindex="-1" aria-label="${esc(tr("by.h"))}">
    <div class="pk-head"><h3>${ico("eye")} ${esc(tr("by.h"))}${why("by.lead")}</h3><span class="grow"></span><button type="button" data-byclose="1" data-kind="quiet">${ico("x", "sm")}${esc(tr("src.close"))}</button></div>
    <div class="rw-body"><ol class="by-list">${BY.list.map((k) => { const q = overview.reels.find((z) => z.slug === k.slug); return `<li><button type="button" class="by-t" data-bysel="${esc(k.slug)}" aria-pressed="${k === x}" data-kind="quiet">${q?.hook ? `<img src="${thumb(q.hook, 120)}&v=${q.updated || 0}" alt="" loading="lazy">` : ""}<span><b lang="ja">${esc(reelName(k.slug))}</b><small>${esc(k.late ? tr("by.late") : whenText(k.posts[0].at))}</small></span></button></li>`; }).join("")}</ol>
      ${x ? `<div class="by-what"><h4 lang="ja">${esc(reelName(x.slug))}</h4><ul>${line("waits")}${line("old")}${line("hand")}</ul>${BY.err ? `<p class="bad" role="alert">${ico("alert", "sm")} ${esc(BY.err)}</p>` : ""}<div class="by-act">${byAct(x)}</div></div>
      <div class="rw-see">${fwPlayer(r, `aria-label="${esc(reelName(x.slug))}"`)}</div>` : `<div class="by-what"><p role="status">${esc(tr("by.decided"))}</p></div>`}</div></div></div>`;
}
function byClose() { Object.assign(BY, { open: false, ask: "", err: "" }); renderHome(true); document.querySelector("#home [data-byopen]")?.focus({ preventScroll: true }); }
async function byYes(agreed) {
  const x = byNow(); if (!x || BY.busy) return;
  if (byNeeds(x) === "consent" && !agreed) { BY.ask = x.slug; return renderHome(true); }
  BY.busy = true; BY.err = ""; renderHome(true);
  try {
    const v = await post("/api/reels/approve", byBody(x.slug, agreed, overview.reels.find((k) => k.slug === x.slug)));
    byDone(v);
    if (v.swapError) BY.noswap.add(x.slug);
    BY.list = BY.list.filter((k) => k.slug !== x.slug); BY.ask = "";
    if (!BY.sel || BY.sel === x.slug) BY.sel = BY.list[0]?.slug || "";  // the next one, and that one stays
    if (!BY.list.length) BY.open = false;
    loadPosting(); loadOverview();
  } catch (e) {
    // The studio saw people that the list did not know of: the question comes now.
    if (e.code === "faces" && !agreed) { x.needs = [...new Set([...(x.needs || []), "consent"])]; BY.ask = x.slug; } else BY.err = e.message;
    if (e.code === "changed") { loadOverview(); byLoad(); }
  }
  BY.busy = false; renderHome(true);
}
document.addEventListener("click", (e) => {
  const t = e.target.closest?.("[data-byopen], [data-byswap], [data-bysel], [data-byyes], [data-byagreed], button[data-byclose]");
  if (!t) { if (BY.open && e.target.matches?.(".lightbox[data-byclose]")) byClose(); return; }
  if (t.dataset.byyes || t.dataset.byagreed) {  // a double click on Approve answered "Did everybody agree?" as well
    if (rrTwice(e, BY.last)) return;
    BY.last = Date.now(); return byYes(!!t.dataset.byagreed);
  }
  if (t.dataset.byclose) return byClose();
  if (t.dataset.byswap) return bySwap(t.dataset.byswap);
  Object.assign(BY, { ask: "", err: "", sel: t.dataset.bysel || BY.list?.[0]?.slug || "", open: true }); renderHome(true);
  if (t.dataset.byopen) requestAnimationFrame(() => document.querySelector("#home .by-box")?.focus({ preventScroll: true })); else fwStart();
});
document.addEventListener("keydown", (e) => { if (BY.open && page === "posting") { if (e.key === "Escape") byClose(); else if (e.key === "Tab") rwTab(e, ".by-box"); } });
addEventListener("hashchange", () => { if (BY.open) byClose(); });

Object.assign(I18N.en, {
  "by.h": "Booked, not approved", "by.lead": "These videos changed after they were booked. What the studio sends waits for your yes. What a network already holds goes out as the old video, unless it is swapped.",
  "by.n": "{n} booked videos wait for your yes.", "by.n1": "1 booked video waits for your yes.", "by.first": "The first goes out {d}.", "by.late": "Its time has passed: it waits.", "by.see": "Watch them", "by.see1": "Watch it",
  "by.w.waits": "Waits for your yes", "by.w.old": "Goes out as the old video", "by.w.hand": "You post it",
  "by.yes": "Approve and swap", "by.yesonly": "Approve", "by.busy": "Approving…", "by.ask": "People can be seen in this video. Did everybody agree to be filmed?", "by.agreed": "Everybody agreed: approve", "by.notagreed": "Not everybody: open the video",
  "by.making": "The new version is being made. It asks for your yes when it is ready.", "by.make": "This video was changed and not made again yet.", "by.openmake": "Open it and make it again", "by.words": "Some words may not fit the picture. Check them first.", "by.openwords": "Check the words",
  "by.done": "Approved.", "by.swaps": "{n} bookings get the new video.", "by.swaps1": "1 booking gets the new video.", "by.byhand": "{n}, {t}: change the video there yourself.",
  "by.noswap": "{s} is approved, but its booking still holds the old video.", "by.swapnow": "Swap it now", "by.decided": "This video was decided already. Choose another one.",
  "by.toolate": "{n}, {t}: too late to swap. The old video goes out, unless you change it there.",
});
Object.assign(I18N.ja, {
  "by.h": "予約済み・未承認", "by.lead": "予約したあとに変わった動画です。スタジオが送る分は、あなたのOKを待ちます。SNS側に予約済みの分は、差し替えないと前の動画のまま出ます。",
  "by.n": "予約済みの動画{n}本が、あなたのOKを待っています。", "by.n1": "予約済みの動画1本が、あなたのOKを待っています。", "by.first": "最初は{d}に出ます。", "by.late": "予定の時刻を過ぎ、待っています。", "by.see": "見てみる", "by.see1": "見てみる",
  "by.w.waits": "OK待ち", "by.w.old": "前の動画のまま出る", "by.w.hand": "自分で投稿",
  "by.yes": "承認して差し替え", "by.yesonly": "承認", "by.busy": "承認しています…", "by.ask": "人が映っています。全員が撮影に同意していますか？", "by.agreed": "全員同意済み：承認する", "by.notagreed": "まだの人がいる：動画を開く",
  "by.making": "新しい版を作成中です。できあがったら、ここでOKを聞きます。", "by.make": "変更したあと、まだ作り直していません。", "by.openmake": "開いて作り直す", "by.words": "映像に合わない言葉があるかもしれません。先に確認してください。", "by.openwords": "言葉を確認",
  "by.done": "承認しました。", "by.swaps": "予約{n}件が新しい動画になります。", "by.swaps1": "予約1件が新しい動画になります。", "by.byhand": "{n}・{t}：SNS側で動画を差し替えてください。",
  "by.noswap": "{s}は承認済みですが、予約には前の動画が入ったままです。", "by.swapnow": "今すぐ差し替える", "by.decided": "この動画はもう判断済みです。別の動画を選んでください。",
  "by.toolate": "{n}・{t}：差し替えが間に合いません。SNS側で変えないと、前の動画が出ます。",
});
