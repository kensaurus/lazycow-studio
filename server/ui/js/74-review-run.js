/* ---------- A calm run through what waits in Review (30 Dec 2026) ----------
   About thirty videos had been made again and a person judged them one by one: open, look for the frames, approve, find the
   booking. Review already had the list, the video and the keys; this adds what was missing, on the same page:
     scenes    a drawn video shows a real frame of every scene with its words (it said "draw draw draw draw"); press one, or
               the left and right arrows, and the video plays from there
     before    a video with an earlier cut: both beside each other (C)
     undo      a yes or a no waits eight seconds before it is sent, so U takes it back; the next decision, leaving the page, the
               top bar or closing the window sends it at once
     progress  how many are done, how many are left, and when the next one leaves the queue
     playing   when one video was played, the next one plays too
   The frames are taken from the video in the browser: no route, no file. One decision at a time (a single video waiting, a
   question about faces, words over a wrong picture) goes the way it always went (09-ideas-words.js).
   Styles css/44-review-run.css, words rr.*. */
Object.assign(I18N.en, {
  "rr.readyat": "ready about {t}", "rr.turn": "{n} in line", "rr.next": "Next", "rr.held": "Booked for", "rr.heldtip": "Your yes keeps this day. Press to see it in Post.",
  "rr.yesfor": "Needs your yes · {d}", "rr.notbooked": "Approved, not booked",
  "rr.w.nonet": "No network is connected, so it has nowhere to go.", "rr.w.off": "The daily plan is off, so nothing is booked by itself.", "rr.w.turnon": "Open the switch", "rr.w.season": "It waits for its season: {s}.",
  "rr.w.full": "Every day it could take is full.", "rr.w.paused": "Its networks are paused: {list}.", "rr.w.nofit": "None of your networks takes this kind of video.", "rr.w.see": "See the days",
  "rr.w.far": "The next {n} days are full. The first free day is {d}.", "rr.w.turn": "{k} approved videos are in line. The plan books the best first, every morning at {h}.", "rr.w.turn1": "The plan books it at {h} in the morning.",
  "rr.scenes": "Every scene", "rr.scene": "Scene {i}: {w}. Play from here", "rr.before": "Compare with before", "rr.beforeend": "Only the new one", "rr.old": "Before", "rr.new": "New",
  "rr.yes": "Approved: {s}", "rr.no": "Sent back: {s}", "rr.undo": "Undo", "rr.undone": "Taken back: {s}", "rr.gone": "Sent already: {s}.", "rr.gone.go": "Open the video", "rr.failed": "“{s}” is back in the list: {why}",
  "rr.done": "{d} done, {n} to go", "rr.sum": "This time: {a} approved, {b} sent back.", "rr.coming": "{n} more being made, next one {t}", "rr.coming0": "{n} more being made", "rvk.short": "Keys: J K move · A approve · R reject", "rr.keys": "← → scenes · U undo", "rr.keyc": "C before",
  "rr.swap": "Approve and swap", "rr.swaptip": "The booked posts still hold the old video. They get this one, at the same time.", "rr.swapping": "{n} bookings get the new video.", "rr.swapping1": "Its booking gets the new video.",
  "rr.byhand": "Swap it by hand on {list}: the old video is still booked there.", "rr.byhand.go": "Open Post", "rr.toolate": "Too late to swap on {list}: the old video goes out, unless you change it there.",
  "rr.first": "Make this next", "rr.firstoff": "Back to its own place", "rr.firstok": "Next: {s}", "rr.firstback": "Back in its place: {s}", "rr.stands": "Nothing is being made: the disk is full. It goes on by itself when there is room.", "rr.standsgo": "What to clean up",
});
Object.assign(I18N.ja, {
  "rr.readyat": "{t}ごろ完成", "rr.turn": "{n}番目", "rr.next": "次に作る", "rr.held": "予約済み", "rr.heldtip": "承認すると、この日のまま投稿されます。押すと「投稿」で確認できます。",
  "rr.yesfor": "確認待ち・{d}", "rr.notbooked": "承認済み・予約なし",
  "rr.w.nonet": "SNSがつながっていないので、投稿先がありません。", "rr.w.off": "毎日の自動予約がオフなので、予約されません。", "rr.w.turnon": "設定を開く", "rr.w.season": "季節を待っています：{s}。",
  "rr.w.full": "投稿できる日がすべて埋まっています。", "rr.w.paused": "投稿先が停止中です：{list}。", "rr.w.nofit": "この種類の動画を受け付けるSNSがありません。", "rr.w.see": "日程を見る",
  "rr.w.far": "今後{n}日は埋まっています。最初の空き日は{d}です。", "rr.w.turn": "承認済みの{k}本が順番待ちです。毎朝{h}に、評価の高い動画から予約します。", "rr.w.turn1": "朝{h}に予約されます。",
  "rr.scenes": "すべての場面", "rr.scene": "場面{i}：{w}。ここから再生", "rr.before": "前の版と比べる", "rr.beforeend": "新しい版だけ見る", "rr.old": "前の版", "rr.new": "新しい版",
  "rr.yes": "承認：{s}", "rr.no": "差し戻し：{s}", "rr.undo": "元に戻す", "rr.undone": "元に戻しました：{s}", "rr.gone": "送信済みです：{s}。", "rr.gone.go": "動画を開く", "rr.failed": "「{s}」を一覧に戻しました：{why}",
  "rr.done": "{d}本完了・残り{n}本", "rr.sum": "今回：承認{a}本、差し戻し{b}本。", "rr.coming": "ほかに{n}本を制作中・次は{t}", "rr.coming0": "ほかに{n}本を制作中", "rvk.short": "キー：J K 移動・A 承認・R 却下", "rr.keys": "← → 場面・U 元に戻す", "rr.keyc": "C 前の版",
  "rr.swap": "承認して差し替え", "rr.swaptip": "予約中の投稿には前の動画が入っています。承認すると、同じ日時のままこの動画に差し替えます。", "rr.swapping": "予約{n}件を新しい動画に差し替えます。", "rr.swapping1": "予約を新しい動画に差し替えます。",
  "rr.byhand": "{list}は手動で差し替えてください。前の動画が予約されたままです。", "rr.byhand.go": "「投稿」を開く", "rr.toolate": "{list}は差し替えが間に合いません。SNS側で変えないと、前の動画が出ます。",
  "rr.first": "次に作る", "rr.firstoff": "元の順番に戻す", "rr.firstok": "次に作ります：{s}", "rr.firstback": "元の順番に戻しました：{s}", "rr.stands": "ディスクの空きがないため、制作が止まっています。空きができると自動で再開します。", "rr.standsgo": "片付けるものを見る",
});
const RR = { hold: null, over: new Map(), yes: 0, no: 0, slug: "", playing: false, play: false, at: null, two: false, shots: new Map(), old: new Map(), vid: null, player: null, busy: false, wait: [], kept: new Map(), known: false, keptAt: 0, stands: "", standsAt: 0, hand: [], late: [], last: 0, sent: "", ask: "" };
const RR_HOLD = 8000, RR_KEEP = 40, RR_ONE = 400;
/** The second click of a double click, or a press right after a decision: it was meant for the video before, and the next one stands there already. */
const rrTwice = (e, last) => e.detail > 1 || Date.now() - last < RR_ONE;

/* ---- Undo: the decision is shown at once and sent a little later. ---- */
/** Holds only in a run: at least two wait, and nothing has to be asked first. */
function rrMayHold(r) {
  return page === "review" && !revOnly && !!r && (needsReview().length > 1 || rrSwaps(r)) && !(r.faces > 0 && !r.consent && !r.blurFaces && !consentAll());
}
/** What the studio did with the bookings of an approved video: said once, and what a person has to do stays beside the list. */
function rrSwapped(slug, sent) {
  RR.keptAt = 0; RR.kept.delete(slug);
  const names = (l) => [...new Set((l || []).map((p) => NET_NAME[p.network] || p.network))], n = sent?.swaps?.length || 0, hand = names(sent?.byHand), late = names(sent?.tooLate);
  RR.hand = [...new Set([...RR.hand, ...hand])]; RR.late = [...new Set([...RR.late, ...late])];  // stays until the window closes: a notice alone is gone with the next yes
  if (sent?.swapError) BY.noswap.add(slug);
  if (RR.hold) return;  // the notice with Undo stands there
  if (sent?.swapError) toast(`${ico("alert", "sm")} ${esc(tr("by.noswap", { s: reelName(slug) }))}`, 12000);
  else if (n || hand.length || late.length) toast(`${n ? `${ico("refresh", "sm")} ${esc(tr(n === 1 ? "rr.swapping1" : "rr.swapping", { n }))} ` : ""}${hand.length ? `${ico("alert", "sm")} ${esc(tr("rr.byhand", { list: hand.join(", ") }))} <a href="#/posting">${esc(tr("rr.byhand.go"))}</a>` : ""}${late.length ? ` ${ico("alert", "sm")} ${esc(tr("rr.toolate", { list: late.join(", ") }))}` : ""}`, hand.length || late.length ? 12000 : 4000);
}
/** Its bookings on the networks still hold the old video, and the studio can swap them (/api/posts/unapproved; an older studio has no such list, so nothing shows). */
const rrSwaps = (r) => (RR.kept.get(r?.slug)?.posts || []).some((p) => p.what === "old");
/** What the yes asks for: until the list has come, the swap goes with it (it does nothing where no booking is old). */
const rrAsksSwap = (r) => rrSwaps(r) || !RR.known;
function rrBooked() {
  if (Date.now() - RR.keptAt < 60e3) return; RR.keptAt = Date.now();
  api("/api/posts/unapproved").then((v) => { const was = rrSwaps({ slug: revFocus }); RR.known = true; RR.kept = new Map((v.list || []).map((x) => [x.slug, x])); if (page === "review" && atHome() && rrSwaps({ slug: revFocus }) !== was) renderHome(true); }).catch((e) => { if (e.status === 404) { RR.keptAt = Infinity; RR.known = true; } });  // an older studio: not asked again
}
/** The yes is for the version that stands on the page: a video made again since then is refused by the studio, not approved unseen. */
function rrSeen(r) {
  const [slug, of] = (document.querySelector("#home .rvfocus")?.dataset.of || "").split("|");
  return { updated: slug === r.slug && of !== String(r.updated || 0) ? Number(of) || of : r.updated, status: r.status };
}
function rrHold(slug, act, body) {
  RR.last = Date.now();
  const r = overview.reels.find((x) => x.slug === slug), pic = alivePic(), seen = rrSeen(r);
  rrSend();  // the one before is final now
  RR.hold = { slug, act, seen, body: act === "approve" ? { ...body, seen } : body, swap: act === "approve" && rrAsksSwap(r), was: r.status, timer: setTimeout(() => rrSend(), RR_HOLD) };
  RR.over.set(slug, act === "approve" ? "approved" : "rejected"); RR[act === "approve" ? "yes" : "no"]++;
  r.status = RR.over.get(slug);
  if (act === "approve") aliveFly(pic, "post");
  if (revPlay === slug) revPlay = "";
  renderHome(true); paintReelCount(); $("#home").scrollTop = 0;  // what comes next starts at its top: in a low window only a dark picture was in sight
  toast(`${ico(act === "approve" ? "check" : "x", "sm")} ${esc(tr(act === "approve" ? "rr.yes" : "rr.no", { s: reelName(slug) }))} <button type="button" class="linkbtn" data-rrundo="1" data-kind="quiet">${esc(tr("rr.undo"))} (U)</button>`, RR_HOLD);
}
function rrUndo() {
  const h = RR.hold;
  if (!h) { if (RR.sent) toast(`${ico("alert", "sm")} ${esc(tr("rr.gone", { s: reelName(RR.sent) }))} <a href="#/reel/${esc(RR.sent)}">${esc(tr("rr.gone.go"))}</a>`, 8000); return false; }
  clearTimeout(h.timer); RR.hold = null; RR.over.delete(h.slug); RR[h.act === "approve" ? "yes" : "no"]--;
  const r = overview.reels.find((x) => x.slug === h.slug); if (r) r.status = h.was;
  revFocus = h.slug; revPlay = "";
  if (page !== "review") location.hash = "#/review"; else renderHome(true);
  paintReelCount(); toast(`${ico("refresh", "sm")} ${esc(tr("rr.undone", { s: reelName(h.slug) }))}`, 3000);
  return true;
}
/** Sends the decision that waits. `leaving`: the window closes, so the request has to outlive the page. */
async function rrSend(leaving = false) {
  const h = RR.hold; if (!h) return;
  clearTimeout(h.timer); RR.hold = null; RR.sent = h.slug;
  document.querySelector("#toast [data-rrundo]")?.remove();  // sent: an Undo that stayed did nothing and said nothing
  try {
    const sent = await api(h.swap ? "/api/reels/approve" : `/api/${h.act}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(h.swap ? { slugs: [h.slug], seen: { [h.slug]: h.seen } } : h.body), keepalive: leaving });
    if (h.swap) rrSwapped(h.slug, sent);
    if (h.act === "approve" && !(sent?.swaps?.length || sent?.byHand?.length || sent?.tooLate?.length)) RR.ask = h.slug;
    if (RR.ask && !RR.hold && !leaving) { rvKept(RR.ask); RR.ask = ""; }  // no network yet: "Where should this go?", at the end of a run and never while the next decision waits
    if (h.act === "approve") uiCount("review:approve");
    if (h.act !== "approve") tdReasons = null; else if (!needsReview().length) shAsk();  // the question about showing it pushed the page down in the middle of a run
    delete revCache[h.slug];
  } catch (err) {
    if (RR.sent === h.slug) RR.sent = "";
    RR[h.act === "approve" ? "yes" : "no"]--;
    const r = overview.reels.find((x) => x.slug === h.slug); if (r) r.status = h.was;
    if (/wrong picture/.test(err.raw || err.message)) rvWords[h.slug] = err.message;
    toast(`${ico("alert", "sm")} ${esc(/changed after it was opened/.test(err.raw) ? `${reelName(h.slug)}: ${err.message}` : tr("rr.failed", { s: reelName(h.slug), why: err.message }))}`, 10000);
  }
  RR.over.delete(h.slug);
  await loadOverview().catch(() => {});
  if (rvAsk && page === "review" && atHome()) renderHome(true);
}
/** A list read while a decision waits still has the old state: the page keeps what the person said. */
{ const take = takeOverview; takeOverview = (data, typing) => { for (const r of data.reels || []) if (RR.over.has(r.slug)) r.status = RR.over.get(r.slug); return take(data, typing); }; }
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-rrundo]")) { rrUndo(); return; }
  const ok = e.target.closest?.("#home .rvacts [data-revok]"), no = e.target.closest?.("#home .rvacts [data-tdrejgo]");
  if (!ok && !no) return;
  // Send back is pressed in a panel opened for this video, after a reason: it is meant, however soon after the last yes.
  if (ok ? rrTwice(e, RR.last) : e.detail > 1) { e.stopImmediatePropagation(); e.preventDefault(); return; }
  const slug = ok ? ok.dataset.revok : no.dataset.tdrejgo, r = overview.reels.find((x) => x.slug === slug);
  if (!rrMayHold(r) || ok?.dataset.words) { if (ok) RR.last = Date.now(); return; }  // the way it always went
  if (ok) { e.stopImmediatePropagation(); e.preventDefault(); rrHold(slug, "approve", { slug: `story-${slug}` }); return; }
  const note = String(document.querySelector("[data-tdrejnote]")?.value ?? tdRej.note).trim(); if (!tdRej.reason && !note) return;
  e.stopImmediatePropagation(); e.preventDefault();
  const body = { slug: `story-${slug}`, note, ...(tdRej.reason ? { reason: tdRej.reason } : {}), ...(r.look ? { look: r.look } : {}) };
  tdRej = { slug: "", reason: "", note: "", busy: false }; rrHold(slug, "reject", body);
}, true);
addEventListener("hashchange", () => { if (!/^#\/review/.test(location.hash)) rrSend(); });
addEventListener("pagehide", () => rrSend(true));
document.addEventListener("pointerdown", (e) => { if (e.target.closest?.("header")) rrSend(); }, true);  // another project is chosen there: the yes belongs to this one

/* ---- A frame of every scene, taken from the video itself. ---- */
/** The scenes of a video with where each starts and the moment that shows it best: near its end, when all of it is drawn. */
const rrScenes = (m) => (m?.beats || []).filter((b) => b.endSec > b.startSec).map((b) => ({ at: b.startSec, end: b.endSec, best: b.startSec + (b.endSec - b.startSec) * 0.8, words: String(b.ja || b.en || "").replace(/\n/g, " ").trim() }));
const rrKey = (r) => `${r.slug}|${r.updated || 0}`;
function rrTake(r) {
  const m = revCache[r.slug], key = rrKey(r), src = reelVid(r);
  if (!m?.beats || !src || RR.shots.has(key) || vxType(r) !== "explainer") return;
  RR.shots.set(key, []); RR.wait.push({ key, src, scenes: rrScenes(m) });
  while (RR.shots.size > RR_KEEP) RR.shots.delete(RR.shots.keys().next().value);
  rrNextTake();
}
async function rrNextTake() {
  if (RR.busy) return;
  const job = RR.wait.shift(); if (!job) { RR.vid?.removeAttribute("src"); RR.vid?.load(); RR.vid = null; return; }
  RR.busy = true;
  const v = RR.vid ||= Object.assign(document.createElement("video"), { muted: true, preload: "auto", playsInline: true });
  const once = (ev) => new Promise((ok, no) => { const stop = setTimeout(() => no(new Error("slow")), 15000); v.addEventListener(ev, () => { clearTimeout(stop); ok(); }, { once: true }); v.addEventListener("error", () => { clearTimeout(stop); no(new Error("no video")); }, { once: true }); });
  try {
    const open = once("loadeddata"); v.src = job.src; await open;
    for (const [i, s] of job.scenes.entries()) {
      const there = once("seeked"); v.currentTime = Math.min(s.best, Math.max(0, v.duration - 0.1)); await there;
      const c = document.createElement("canvas"); c.width = 216; c.height = Math.round(216 * v.videoHeight / v.videoWidth);
      c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
      const shots = RR.shots.get(job.key); if (!shots) break;
      shots[i] = c; rrPutShots();
    }
  } catch { RR.shots.delete(job.key); }  // tried again the next time the video is on the page
  RR.busy = false; rrNextTake();
}
function rrPutShots() {
  for (const el of document.querySelectorAll("#home [data-rrshot]")) { const [key, i] = [el.dataset.rrkey, +el.dataset.rrshot], c = RR.shots.get(key)?.[i]; if (c && el.firstChild !== c) el.replaceChildren(c); }
}
const rrScenesHtml = (r, m) => `<ol class="rr-scenes" aria-label="${esc(tr("rr.scenes"))}">${rrScenes(m).map((s, i) => `<li><button type="button" data-rrat="${s.at}" data-kind="quiet" title="${esc(tr("rr.scene", { i: i + 1, w: s.words }))}" aria-label="${esc(tr("rr.scene", { i: i + 1, w: s.words }))}">
    <span class="rr-shot" ${r.hook ? `style="--p:url('${esc(thumb(r.hook, 120))}&v=${r.updated || 0}')"` : ""} data-rrkey="${esc(rrKey(r))}" data-rrshot="${i}"></span><span class="rr-say" lang="ja">${esc(s.words)}</span></button></li>`).join("")}</ol>`;
/** Plays the video on the page from a moment; one that is not open yet is opened there. */
function rrPlayAt(at) {
  const v = document.querySelector("#home .rvfocus video.rvvid:not(.rr-was)");
  if (v) { v.currentTime = at; v.play().catch(() => {}); rrMark(v); return; }
  RR.at = at; revPlay = revFocus; renderHome(true);
}
function rrMark(v) {
  const all = [...document.querySelectorAll("#home .rr-scenes [data-rrat]")], t = v.currentTime + 0.05, on = all.filter((b) => +b.dataset.rrat <= t).pop();
  for (const b of all) b.classList.toggle("on", b === on);
}
document.addEventListener("timeupdate", (e) => { if (e.target.matches?.("#home .rvfocus video.rvvid:not(.rr-was)")) rrMark(e.target); }, true);

/* ---- Before and new, beside each other. ---- */
function rrOld(r) {
  if (RR.old.has(r.slug)) return RR.old.get(r.slug);
  RR.old.set(r.slug, null);
  api("/api/versions/shots?slug=" + encodeURIComponent(r.slug)).then((v) => {
    const old = (v.versions || []).find((x) => ["live", "earlier"].includes(x.status) && x.made && Date.parse(x.made) / 1000 < (r.updated || 0) - 60);
    if (old) { RR.old.set(r.slug, old.n); if (page === "review" && revFocus === r.slug) renderHome(true); }
  }).catch(() => RR.old.delete(r.slug));
  return null;
}
function rrTwo(card, r, n) {
  const now = card.querySelector(":scope > :is(.rvposter, .rvvid)"); if (!now) return;
  const box = document.createElement("div"), at = `/api/versions/file?slug=${encodeURIComponent(r.slug)}&n=${n}&kind=`;
  box.className = "rr-two"; now.before(box);
  box.innerHTML = `<figure><figcaption>${esc(tr("rr.old"))}</figcaption><video class="rvvid rr-was" src="${at}master" poster="${at}hook" preload="none" controls playsinline></video></figure><figure class="rr-now"><figcaption>${esc(tr("rr.new"))}</figcaption></figure>`;
  box.lastElementChild.append(now);
  const was = box.querySelector(".rr-was");  // the same player across a redraw, as for the new one below
  if (RR.was?.getAttribute("src") === was.getAttribute("src")) was.replaceWith(RR.was); else RR.was = was;
}

/* ---- The queue: this one next, and why nothing moves. ---- */
/** The line of a waiting video on Being made (psStrip, 19-making.js): its turn, when it is ready, why it stands there. */
function rrLine(r) {
  const j = r.job, at = psClockAt(j), p = j.place, first = p?.why === "asked", says = p?.says?.[lang === "ja" ? 1 : 0] || "", ready = at ? tr("rr.readyat", { t: at }) : tr("c_ps.waiting", { n: j.position || "…" });
  const key = p && (first || j.position > 1) ? `<button type="button" class="icon rr-first${first ? " on" : ""}" data-rrfirst="${esc(r.slug)}" aria-pressed="${first}" data-kind="quiet" title="${esc(tr(first ? "rr.firstoff" : "rr.first"))}" aria-label="${esc(tr(first ? "rr.firstoff" : "rr.first"))}">${ico("chev-u", "sm")}</button>` : "";
  return `<span class="ps-when"${says ? ` title="${esc(`${ready} · ${says}`)}"` : ""}>${esc(says && at ? at : ready)}${says ? `<span>${esc(says)}</span>` : ""}</span>${key}`;
}
/** Videos wait and none is made: the studio says when it holds the line itself (/api/jobs, held). */
function rrStands() {
  const live = overview.reels.filter(busyJob), still = live.length && !live.some((r) => r.job.status === "running"); if (!still) { RR.stands = ""; return; }
  const put = () => { const q = document.querySelector("#mkQueue .qlist"); if (q && RR.stands && !document.querySelector(".rr-stands")) q.insertAdjacentHTML("beforebegin", `<p class="warnline rr-stands" role="status">${ico("alert", "sm")} ${esc(tr("rr.stands"))} <a href="#/keys/general">${esc(tr("rr.standsgo"))}</a></p>`); };
  put(); if (Date.now() - RR.standsAt < 15e3) return; RR.standsAt = Date.now();
  api("/api/jobs").then((v) => { RR.stands = v.held || ""; put(); }).catch(() => {});
}
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-rrfirst]"); if (!b) return;
  const slug = b.dataset.rrfirst, on = b.getAttribute("aria-pressed") !== "true"; b.disabled = true;
  try { await post("/api/job/first", { slug, on }); toast(`${ico("check", "sm")} ${esc(tr(on ? "rr.firstok" : "rr.firstback", { s: reelName(slug) }))}`); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  b.disabled = false; await loadOverview().catch(() => {}); if (page === "making" && atHome()) renderHome(true);
});

/* ---- After Review is drawn (wlAfter, 69-wall.js). ---- */
const rrHandHtml = () => bySwapHtml() + (RR.hand.length ? `<p class="rr-hand">${ico("alert", "sm")} ${esc(tr("rr.byhand", { list: RR.hand.join(", ") }))} <a href="#/posting">${esc(tr("rr.byhand.go"))}</a></p>` : "") + (RR.late.length ? `<p class="rr-hand">${ico("alert", "sm")} ${esc(tr("rr.toolate", { list: RR.late.join(", ") }))}</p>` : "");
function rrAfter() {
  if (page === "making") rrStands();
  if (page !== "review" || !overviewLoaded || revOnly) return;
  const card = document.querySelector("#home .rvfocus"), r = card && overview.reels.find((x) => x.slug === revFocus), left = needsReview().length, done = RR.yes + RR.no;
  if (!r) {
    const say = done && document.querySelector("#home .st-say, #home .empty"); if (say && !say.querySelector(".rr-sum")) say.insertAdjacentHTML("beforeend", `<p class="rr-sum">${ico("check", "sm")} ${esc(tr("rr.sum", { a: RR.yes, b: RR.no }))}</p>${rrHandHtml()}`);
    return;
  }
  if (RR.slug !== r.slug) { RR.play = RR.playing; RR.slug = r.slug; RR.at = null; RR.two = false; }
  rrBooked();
  if (rrSwaps(r)) { const ok = card.querySelector(".rvacts [data-revok]:not([data-words]):not(:disabled)"); if (ok) { ok.innerHTML = `${ico("check", "sm")}${esc(tr("rr.swap"))}`; ok.title = tr("rr.swaptip"); } }
  const m = revCache[r.slug], ready = !!m?.outputs;
  if (RR.play && ready && revPlay !== r.slug) { RR.play = false; revPlay = r.slug; setTimeout(() => renderHome(true), 0); return; }
  RR.playing = revPlay === r.slug || RR.play;
  if (ready && vxType(r) === "explainer" && rrScenes(m).length) {
    card.querySelector(".rvwords")?.remove();
    const strip = card.querySelector(".rvstrip"); if (strip) strip.outerHTML = rrScenesHtml(r, m);
    rrTake(r); rrPutShots();
    const next = document.querySelector("#home .rvq.sel")?.parentElement.nextElementSibling?.querySelector("[data-rvq]")?.dataset.rvq, n = next && overview.reels.find((x) => x.slug === next);
    if (n && revCache[n.slug]?.beats) rrTake(n);  // the next one's frames are there when it comes
  }
  // The same player across a redraw: a list read in the background started the video being watched again.
  let v = card.querySelector("video.rvvid");
  if (v && RR.player && RR.player !== v && RR.player.getAttribute("src") === v.getAttribute("src")) { v.replaceWith(RR.player); v = RR.player; } else if (v) RR.player = v;
  if (v && RR.at != null) { const at = RR.at; RR.at = null; const go = () => { v.currentTime = at; v.play().catch(() => {}); }; v.readyState ? go() : v.addEventListener("loadedmetadata", go, { once: true }); }
  const n = rrOld(r), keys = card.querySelector(".rvkeys");
  if (n) {
    keys?.insertAdjacentHTML("beforebegin", `<button type="button" class="${RR.two ? "on" : ""}" data-rrtwo="1" aria-pressed="${RR.two}" data-kind="open">${ico("layers", "sm")}${esc(tr(RR.two ? "rr.beforeend" : "rr.before"))}</button>`);
    if (RR.two) rrTwo(card, r, n);
  }
  const tip = n && keys?.querySelector(".why");  // the keys behind the "?" of the line of keys: C only where there is a version before
  if (tip) { tip.dataset.tip += ` · ${tr("rr.keyc")}`; tip.setAttribute("aria-label", tip.dataset.tip); }
  const head = document.querySelector("#home .rvq-head"); if (!head) return;
  if (done) head.insertAdjacentHTML("afterend", `${rrHandHtml()}<div class="rr-prog"><span class="rr-bar" role="progressbar" aria-valuemin="0" aria-valuemax="${done + left}" aria-valuenow="${done}" aria-label="${esc(tr("rr.done", { d: done, n: left }))}"><i style="width:${(100 * done / (done + left)).toFixed(1)}%"></i></span><span class="meta">${esc(tr("rr.done", { d: done, n: left }))}</span></div>`);
  const line = overview.reels.filter((x) => !x.house && busyJob(x)); if (!line.length) return;
  const first = line.find((x) => x.job.status === "running") || line.sort((a, b) => (a.job.position || 0) - (b.job.position || 0))[0], t = psClockAt(first.job);
  head.parentElement.insertAdjacentHTML("beforeend", `<a class="rr-coming" href="#/making">${ico("clapper", "sm")}<span>${esc(tr(t ? "rr.coming" : "rr.coming0", { n: line.length, t }))}</span></a>`);
}
document.addEventListener("click", (e) => {
  const at = e.target.closest?.("[data-rrat]"); if (at) { rrPlayAt(+at.dataset.rrat); return; }
  if (e.target.closest?.("[data-rrtwo]")) { RR.two = !RR.two; renderHome(true); document.querySelector("[data-rrtwo]")?.focus({ preventScroll: true }); }
});
/* Keys beside the ones Review has (08-palette-wizard.js): the arrows go through the scenes, C compares, U takes back. */
document.addEventListener("keydown", (e) => {
  if (page !== "review" || !atHome() || e.ctrlKey || e.metaKey || e.altKey || pal || ["INPUT", "TEXTAREA", "SELECT", "VIDEO"].includes(e.target.tagName) || document.querySelector(".lightbox, .modal.on, #wsModal .wsbox, .ctxmenu")) return;
  const k = e.key.toLowerCase();
  if (k === "u") { if (rrUndo()) e.preventDefault(); return; }
  if (k === "c") { const b = document.querySelector("#home [data-rrtwo]"); if (b) { e.preventDefault(); b.click(); } return; }
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  const all = [...document.querySelectorAll("#home .rr-scenes [data-rrat]")]; if (!all.length || e.target.closest?.("[role=radiogroup], [role=tablist], .rv-kinds")) return;
  e.preventDefault();
  const i = all.findIndex((b) => b.classList.contains("on")), to = i < 0 ? 0 : Math.max(0, Math.min(all.length - 1, i + (e.key === "ArrowRight" ? 1 : -1)));
  rrPlayAt(+all[to].dataset.rrat);
});
