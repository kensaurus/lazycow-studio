/* ---------- The way to the first reel (22 Dec 2026, a walk as a new user) ----------
   Between "Drop your videos here" and the first post, Today said nothing about the reel being made: the box stayed for a
   minute, then two boxes about filming more and an empty posting list, with the reel itself in the status bar only.
   One card now says where the first reel is, in four steps (add videos, we make it, you watch it, post it), with the one
   button that moves it on. It stands alone on Today until the first reel is approved and has somewhere to go.
   fjState reads the same reels, jobs and posts as every other page; nothing is kept. Keys fj.*, styles .fj-*. */
Object.assign(I18N.en, {
  "fj_c.aria": "Your first reel, step by step", "fj_c.s1": "Add videos", "fj_c.s2": "We make a reel", "fj_c.s3": "You watch it", "fj_c.s4": "Post it",
  "fj_c.copy.t": "Copying your videos", "fj_c.own.t": "Your first video is ready to make.", "fj_c.own.sub": "{n} clips are in. One press, and the studio cuts it for you.", "fj_c.own.go": "Make “{t}”", "fj_c.own.else": "Make something else",
  "fj_c.read.t": "Looking at your videos", "fj_c.read.sub": "The studio finds the good moments in each clip. Your files stay where they are.",
  "fj_c.make.t": "Making your first reel", "fj_c.make.again": "Putting your changes in", "fj_c.make.wait": "a few minutes on a fast computer, longer on an older one", "fj_c.look": "Watch a first look", "fj_c.look.t": "A first look", "fj_c.look.sub": "No music yet. The wide shapes and the music are still being made; then you can approve it.", "fj_c.make.sub": "You can close this page. Leave the computer on.", "fj_c.make.hold": "Keep this page open for a moment.", "fj_c.few.t": "Almost there: add {m} more.", "fj_c.few.sub": "A reel needs at least {need} different clips or photos. So far: {n}.",
  "fj_c.make.st.pick": "Picking the best moments", "fj_c.make.st.draw": "Putting pictures and words together", "fj_c.make.st.sound": "Adding the music", "fj_c.make.st.end": "Last checks", "fj_c.make.st.queue": "Starting",
  "fj_c.ready.t": "Your first reel is ready", "fj_c.ready.sub": "{s} seconds, made from {n} clips. Watch it, then say yes or no. Nothing is posted until you press Approve.", "fj_c.ready.go": "Watch it",
  "fj_c.fail.t": "The reel stopped before it was finished", "fj_c.fail.go": "Try again", "fj_c.fail.more": "See what happened",
  "fj_c.phone3": "Save the video, copy the words, and post them in the app you like.", "fj_c.phonet": "This closes by itself {t}.", "fj_c.ok.t": "Approved. Now post it", "fj_c.ok.sub": "Use your own account, in the app or on its website. The video and the words are ready.", "fj_c.ok.phone": "Send to my phone", "fj_c.ok.more": "Make another reel",
  "fj_c.ok.sample": "That is the whole job: you watched, you said yes. Now do it with your own videos.",
  "fj_c.rv.making": "Your reel is being made", "fj_c.rv.makingsub": "It comes here by itself when it is ready to watch.",
  "fj_c.how": "How it was made", "fj_c.other": "Another kind of video", "fj_c.nofoot": "nothing added yet",
  "fj_c.pick.t": "What is it about?", "fj_c.pick.sub": "{n} clips are in. Press one, and the studio starts your first video.", "fj_c.pick.more": "More ideas, or my own words",
  "fj_c.no.t": "Not that one. Try another?", "fj_c.no.sub": "Press one, and the studio makes a new video from your clips.", "fj_c.no.see": "Look at the first one again",
  "fj_c.ready.t2": "Your next reel is ready", "fj_c.make.t2": "Making your next reel",
  "fj_c.posted": "I posted it", "fj_c.posted.t": "Where did you post it?", "fj_c.posted.sub": "Then the studio knows this one is out.", "fj_c.posted.ok": "Good. {n} is written down.",
});
Object.assign(I18N.ja, { "fj_c.phone3": "動画を保存し、言葉をコピーして、好きなアプリで投稿します。", "fj_c.phonet": "{t}に自動で閉じます。",
  "fj_c.aria": "最初のリールまでの流れ", "fj_c.s1": "動画を追加", "fj_c.s2": "リールを作成", "fj_c.s3": "見て確認", "fj_c.s4": "投稿",
  "fj_c.copy.t": "動画をコピーしています", "fj_c.own.t": "最初の動画を作れます。", "fj_c.own.sub": "クリップが{n}本入りました。ひとつ押すだけで、スタジオが編集します。", "fj_c.own.go": "「{t}」を作る", "fj_c.own.else": "ほかの動画を作る",
  "fj_c.read.t": "動画を確認しています", "fj_c.read.sub": "クリップごとに良い場面を探しています。ファイルは元の場所のままです。",
  "fj_c.make.t": "最初のリールを作っています", "fj_c.make.again": "変更を動画に入れています", "fj_c.make.wait": "速いパソコンなら数分、古いものはもう少しかかります", "fj_c.look": "先に見てみる", "fj_c.look.t": "ひと足先に", "fj_c.look.sub": "音楽はまだ入っていません。ほかの形と音楽を作り終えたら、承認できます。", "fj_c.make.sub": "このページは閉じても大丈夫です。パソコンの電源は入れたままにしてください。", "fj_c.make.hold": "少しの間、このページを開いたままにしてください。", "fj_c.few.t": "あと{m}つで、作れます。", "fj_c.few.sub": "リールには、違う動画か写真が{need}つ以上必要です。いまは{n}つです。",
  "fj_c.make.st.pick": "良い場面を選んでいます", "fj_c.make.st.draw": "映像と文字を組み合わせています", "fj_c.make.st.sound": "音楽を付けています", "fj_c.make.st.end": "最後の確認をしています", "fj_c.make.st.queue": "準備しています",
  "fj_c.ready.t": "最初のリールができました", "fj_c.ready.sub": "{n}本のクリップから作った{s}秒のリールです。見てから、承認するかどうかを決めてください。「承認」を押すまで投稿されません。", "fj_c.ready.go": "見てみる",
  "fj_c.fail.t": "リールの作成が途中で止まりました", "fj_c.fail.go": "もう一度試す", "fj_c.fail.more": "くわしく見る",
  "fj_c.ok.t": "承認しました。次は投稿です", "fj_c.ok.sub": "いつものアカウントで、アプリかサイトから投稿します。動画と文章は準備できています。", "fj_c.ok.phone": "スマホに送る", "fj_c.ok.more": "もう1本作る",
  "fj_c.ok.sample": "これで全部です。見て、承認するだけ。次は自分の動画で試してください。",
  "fj_c.rv.making": "リールを作っています", "fj_c.rv.makingsub": "できあがると、ここに自動で表示されます。",
  "fj_c.how": "作り方を見る", "fj_c.other": "ほかの種類の動画を作る", "fj_c.nofoot": "まだありません",
  "fj_c.pick.t": "どんな動画にしますか？", "fj_c.pick.sub": "クリップが{n}本入りました。ひとつ押すと、最初の動画を作り始めます。", "fj_c.pick.more": "ほかの案、または自分の言葉で",
  "fj_c.no.t": "別の動画を作りましょう", "fj_c.no.sub": "ひとつ押すと、同じクリップから新しい動画を作ります。", "fj_c.no.see": "最初の動画をもう一度見る",
  "fj_c.ready.t2": "次のリールができました", "fj_c.make.t2": "次のリールを作っています",
  "fj_c.posted": "投稿しました", "fj_c.posted.t": "どこに投稿しましたか？", "fj_c.posted.sub": "この動画が公開済みだと記録します。", "fj_c.posted.ok": "{n}への投稿を記録しました。",
});
/** Where the first reel is: {at: "read" | "make" | "ready" | "fail" | "ok", r?, job?}, or null when this project is past it
    (a reel booked or out, or an account connected after the first approval) or has nothing to show yet. */
var fjAdd = 0;  // when the first folder was added: Today shows it being read before the server lists the work
var fjElse = false;  // the page is drawn again every few seconds: what was opened stays open (2 Jan 2027: the choices closed under the hand)
document.addEventListener("toggle", (e) => { if (!e.target.matches?.(".fj-else") || !e.target.isConnected) return; const was = fjElse; fjElse = e.target.open; if (fjElse && !was) e.target.scrollIntoView({ block: "nearest", behavior: "smooth" }); }, true);
document.addEventListener("click", (e) => { if (e.detail > 1 && e.target.closest?.(".fj-else > summary")) e.preventDefault(); });
var fjGo = 0;  // when Make was pressed for the first reel: its card shows before the server lists the reel
function fjStart() { fjMore = false; fjFew = null; if (overviewLoaded && !overview.reels.some((r) => !r.house)) { fjGo = Date.now(); location.hash = "#/home"; } }
/** Nothing could be made. Too few clips fit: Today says so and what helps (80-way-on.js). Anything else: Make reels says why. */
function fjStop() {
  const first = !!fjGo, few = MK.fail?.key && MK.fail.n != null && (first || page === "home") ? { key: MK.fail.key, n: MK.fail.n } : null;
  fjGo = 0;
  if (few) { MK.fail = null; fjFew = few; fjMore = !first; if (page === "home") renderHome(true); else location.hash = "#/home"; }
  else if (first) { location.hash = "#/reels"; fjWhy(); }
}
/** The reason stands beside the Make button, far below the kinds of video: brought into view, or the press seems to have done nothing. */
function fjWhy(left = 20) {
  const w = page === "reels" && document.getElementById("mkWhy");
  if (w) return void setTimeout(() => document.getElementById("mkWhy")?.scrollIntoView({ block: "center" }), 300);  // after the page's own way to its top
  if (left) setTimeout(() => fjWhy(left - 1), 200);
}
function fjState() {
  if (!overviewLoaded || !postsLoaded) return null;
  const own = overview.reels.filter((r) => !r.house), lib = overview.library?.ranch || overview.library?.total || 0;
  if (postsLog.some((p) => p.network !== "all" && ["scheduled", "queued", "posted", "planned"].includes(p.status))) { const r = phNext(); return r ? { at: "ok", r, later: true } : null; }  // posting by hand: each one needs its way out, not the first only
  const job = foot.job, added = Date.now() - fjAdd < 20_000, reading = job?.status === "running" && job.kind === "watch";
  // The sample was opened just now: it reads its clips and starts its reel by itself, so the box to add videos never shows in it.
  const opened = inSample() && Date.now() - Number(lsGet("lc.tryat", 0)) < 10 * 60_000;
  // Picking clips takes minutes on a busy or old computer: as long as it runs, the card says so (2 Jan 2027: after one minute it offered Make again).
  if (!own.length && (Date.now() - fjGo < 60_000 || autoWaiting > 0 || [...board.jobs.values()].some((j) => j.kind === "make" && isActive(j)))) return { at: "make", r: null, job: null };
  if (!own.length && opened && lib > 0 && !reading) return { at: "make", r: null, job: null };  // read, and its reel starts by itself: not back to an empty reading bar
  const up = !own.length && !lib && uploads.length ? { of: uploads.length, done: uploads.filter((u) => u.state === "done").length, pct: (uploads.reduce((s, u) => s + (u.pct || 0), 0) / uploads.length) * 100 } : null;
  if (up && up.done < up.of && uploads.some((u) => ["up", "wait"].includes(u.state))) return { at: "read", job: up, copy: true };
  if (!own.length) return (reading && (lib > 0 || job.of > 0 || Date.now() - fjAdd < 180_000)) || (added && !lib) || opened ? { at: "read", job: reading ? job : null } : null;
  if (own.filter((r) => r.rendered).length > 3) return null;  // well past the first
  const ok = own.find((r) => r.status === "approved"), ready = own.find((r) => r.rendered && r.status === "rendered" && !busyJob(r));  // one made again with your own words is not ready yet
  // One that waits to be watched comes before one that waits to be posted: "Now post it" hid the second video (27 Dec 2026).
  if (ready) return { at: "ready", r: ready, next: own.some((r) => r !== ready && r.rendered) };
  if (ok) return own.length <= 3 && !Object.values(connections || {}).some((c) => c?.connected) && !yt.connected ? { at: "ok", r: ok } : null;
  const busy = own.find((r) => r.job?.status === "running") || own.find(busyJob);  // the one being made, before those that wait
  if (busy) return { at: "make", r: busy, job: busy.job, next: own.some((r) => r !== busy && r.rendered) };
  const bad = own.find((r) => r.job?.status === "error" && !r.rendered);
  if (bad) return { at: "fail", r: bad, job: bad.job };
  return own.every((r) => r.status === "rejected") ? { at: "pick", r: own[0], no: true } : null;  // a no to the first one: another, not an empty page
}
/** The upright picture is ready long before the rest (server/review.mjs firstLook): watch it meanwhile. */
function fjLookBtn(job, cls = "") { return job?.look ? `<button type="button" class="${cls}" data-fjlook="${esc(job.look)}" data-kind="open">${ico("play", "sm")}${esc(tr("fj_c.look"))}</button>` : ""; }
/** The renderer's seven stages (19-making.js C_BUILD) in four plain phrases. */
function fjStage(j) {
  if (!j || j.status === "queued") return tr("fj_c.make.st.queue");
  const k = j.stage || 1;
  return tr(k <= 1 ? "fj_c.make.st.pick" : k <= 4 ? "fj_c.make.st.draw" : k === 5 ? "fj_c.make.st.sound" : "fj_c.make.st.end");
}
/** The video that was described in the setup: one press makes it, once as each kind of video the project makes. */
function fjOwnHtml(mine) {
  vkLoad();
  const on = VK.v?.chosen || [];
  return `<div class="fj-own">${mine.slice(0, 3).map(([key, t], i) => `<button type="button" class="${i ? "" : "primary big"}" data-fjmake="${esc(key)}" data-kind="make">${ico("clapper", "sm")}${esc(tr("fj_c.own.go", { t: t.title }))}</button>`).join("")}</div>
    ${on.length ? `<p class="meta">${esc(tr("cv.next.k", { k: on.map(vkName).join(lang === "ja" ? "・" : ", ") }))} <a href="#/reels" data-openmaker="1">${esc(tr("vk.change"))} ›</a></p>${vkOwnHtml(on) ? `<p class="meta vk-own">${vkOwnHtml(on)}</p>` : ""}` : ""}
    <details class="fj-else"${fjElse ? " open" : ""}><summary>${esc(tr("fj_c.own.else"))}</summary>${homeStoriesHtml()}</details>`;
}
function fjHtml(s) {
  if (!s) return "";
  const { at, r, job } = s, lib = overview.library?.ranch || overview.library?.total || 0;
  const own = Object.entries(themes || {}).filter(([k, t]) => t.own && !(s.more && woUsed(k)));
  const few = at === "pick" && !s.no && lib > 0 && lib < MK.need, short = at === "pick" && !few ? woShort(s.no ? [] : own) : null;  // "ready to make" with two clips was a promise Make could not keep (1 Jan 2027)
  const now = few || short ? 0 : { read: 0, pick: 1, make: 1, fail: 1, ready: 2, ok: 3 }[at];
  const steps = `<ol class="fj-steps">${["fj_c.s1", "fj_c.s2", "fj_c.s3", "fj_c.s4"].map((k, i) => `<li class="${i < now ? "done" : i === now ? "now" : ""}"${i === now ? ' aria-current="step"' : ""}><i aria-hidden="true">${i < now ? ico("check", "sm") : i + 1}</i><span>${esc(tr(k))}</span></li>`).join("")}</ol>`;
  const pct = Math.max(2, Math.min(99, job?.pct || 0));
  const bar = `<div class="fj-bar${job?.pct ? "" : " fj-wait"}" role="progressbar" aria-valuemin="0" aria-valuemax="100"${job?.pct ? ` aria-valuenow="${Math.round(pct)}"` : ""} aria-label="${esc(tr(at === "read" ? "fj_c.read.t" : "fj_c.make.t"))}"><i style="width:${pct.toFixed(1)}%"></i></div>`;
  // Their own pictures while they wait: one after the other in the frame, all of them in a row, lit as they are read.
  const roll = ["read", "make", "pick"].includes(at) ? fjPics : [], turn = 2.6, lit = at === "read" && job?.of ? Math.round((roll.length * (job.done || 0)) / job.of) : roll.length;
  const show = roll.length > 1 ? `<span class="fj-roll" style="--all:${roll.length * turn}s">${roll.map((p, i) => `<img src="${thumb(p, 480)}" alt="" style="animation-delay:${(i * turn - ((Date.now() / 1000) % (roll.length * turn))).toFixed(2)}s">`).join("")}</span>` : "";
  const strip = roll.length > 1 ? `<div class="fj-clips" aria-hidden="true">${roll.map((p, i) => `<img src="${thumb(p, 120)}" alt=""${i < lit ? "" : ' class="dim"'}>`).join("")}</div>` : "";
  const pic = r?.hook ? `style="background-image:url('${thumb(r.hook, 480)}&v=${r.updated || 0}')"` : "";
  const left = job?.eta != null && (job.typical || job.pct >= 25) ? mins(job.eta) : tr("fj_c.make.wait");  // an early guess was twice too long
  const phone = `<button type="button" class="primary big" data-fjphone="${esc(r?.slug || "")}" data-kind="open">${ico("phone", "sm")}${esc(tr("fj_c.ok.phone"))}</button>`;
  const mine = s.no ? [] : own;  // the setup chat made one: it is not asked again what it is about
  const say = {
    pick: () => few ? `<h2>${esc(tr("fj_c.few.t", { m: MK.need - lib }))}</h2>${addDropHtml(esc(tr("ah.drop")), esc(tr("fj_c.few.sub", { n: lib, need: MK.need })), "hm-drop")}` : short ? `${woFewHtml(short)}${s.more ? "" : `<details class="fj-else"${fjElse ? " open" : ""}><summary>${esc(tr("fj_c.own.else"))}</summary>${homeStoriesHtml()}</details>`}` : `<h2>${esc(tr(s.more ? "wo.another" : s.no ? "fj_c.no.t" : mine.length ? "fj_c.own.t" : "fj_c.pick.t"))}</h2><p>${esc(s.more ? tr("wo.anothersub") : s.no ? tr("fj_c.no.sub") : tr(mine.length ? "fj_c.own.sub" : "fj_c.pick.sub", { n: lib.toLocaleString() }))}</p>${mine.length ? fjOwnHtml(mine) : homeStoriesHtml()}${s.no ? `<p><a href="#/reel/${esc(r.slug)}">${esc(tr("fj_c.no.see"))} ›</a></p>` : ""}${s.more ? `<p><button type="button" class="linkbtn" data-wohome="1" data-kind="quiet">‹ ${esc(tr("wo.back"))}</button></p>` : ""}`,
    read: () => `<h2>${esc(tr(s.copy ? "fj_c.copy.t" : s.open ? "hm.try.busy" : "fj_c.read.t"))}</h2>${bar}<p class="fj-line" role="status">${job?.of ? `${job.done || 0} / ${job.of}` : ""}</p><p class="meta">${esc(tr(s.open ? "hm.try.sub" : "fj_c.read.sub"))}</p>${strip}`,
    make: () => `<h2>${esc(tr(r?.rendered ? "fj_c.make.again" : s.next ? "fj_c.make.t2" : "fj_c.make.t"))}</h2>${r ? `<p class="fj-name" lang="ja">${esc(reelName(r.slug))}</p>` : ""}${bar}<p class="fj-line" role="status"><b>${esc(fjStage(job))}</b> · ${esc(left)}</p>${job?.look ? `<p class="row wrap">${fjLookBtn(job, "primary big")}</p>` : ""}${r ? woOffHtml(r, true) : ""}<p class="meta">${esc(tr(r ? "fj_c.make.sub" : "fj_c.make.hold"))}${r && job?.cancellable ? ` <button type="button" class="linkbtn" data-cancel="${esc(r.slug)}" data-kind="drop">${esc(tr("job.stop"))}</button>` : ""}</p>${strip}`,
    ready: () => `<h2>${esc(tr(s.next ? "fj_c.ready.t2" : "fj_c.ready.t"))}</h2><p>${esc(tr("fj_c.ready.sub", { s: Math.round(r.seconds || 0), n: r.clips || 0 }))}</p><div class="row wrap"><a class="btn primary big" href="#/review" data-fjwatch="${esc(r.slug)}" data-kind="open">${ico("play", "sm")}${esc(tr("fj_c.ready.go"))}</a></div>`,
    fail: () => `<h2>${esc(tr("fj_c.fail.t"))}</h2><p>${esc(job.cause ? job.cause[lang === "ja" ? 1 : 0] : plainFail((job.lines || []).filter(Boolean).slice(-1)[0]))}</p><div class="row wrap"><button type="button" class="primary big" data-render="${esc(r.slug)}" data-kind="make">${ico("refresh", "sm")}${esc(tr("fj_c.fail.go"))}</button><a class="btn" href="#/making" data-kind="open">${esc(tr("fj_c.fail.more"))}</a></div>`,
    ok: () => (inSample() ? `<h2>${esc(tr("fj_c.ok.t"))}</h2><p>${esc(tr("fj_c.ok.sample"))}</p><div class="row wrap">${wsView.pinned ? "" : `<button type="button" class="primary big" id="hmTryBack" data-kind="open">${esc(tr("hm.try.back"))}</button>`}${phone.replace("primary big", "")}</div>`
      : `<h2>${esc(s.later ? tr("phr.next", { t: reelName(r.slug) }) : tr("fj_c.ok.t"))}</h2><p>${esc(tr("fj_c.ok.sub"))}</p><div class="fj-ways">${phone}<button type="button" class="big" data-phhere="${esc(r?.slug || "")}" data-kind="open">${ico("send", "sm")}${esc(tr("phr.btn"))}</button></div><div class="row wrap"><button type="button" data-fjposted="${esc(r?.slug || "")}" data-kind="do">${ico("check", "sm")}${esc(tr("fj_c.posted"))}</button><a class="btn" href="#/accounts" data-kind="bring">${ico("link", "sm")}${esc(tr("phr.auto"))}</a><button type="button" data-fjmore="1" data-kind="make">${ico("clapper", "sm")}${esc(tr("fj_c.ok.more"))}</button></div>`),
  }[at]();
  return `<section class="fj panel at-${at}" aria-label="${esc(tr("fj_c.aria"))}">${steps}<div class="fj-main"><div class="fj-pic${["make", "pick"].includes(at) ? " making" : ""}" ${pic} aria-hidden="true">${at === "ready" ? ico("play") : show || (at === "read" || !pic ? ico("film") : "")}</div><div class="fj-say">${say}</div></div></section>`;
}
/* Watch it: Review, already playing. Send to my phone: a QR code in the card itself. */
document.addEventListener("click", (e) => {
  const m = e.target.closest?.("[data-fjmake]");
  if (m) return void woTry(m.dataset.fjmake);  // counted first: too few clips is said at once, with the clips that were refused
  const look = e.target.closest?.("[data-fjlook]");
  if (look) { fpOpen(tr("fj_c.look.t"), "fj-look").querySelector("[data-fpbody]").innerHTML = `<video src="${file(look.dataset.fjlook)}" controls autoplay playsinline></video><p class="meta">${esc(tr("fj_c.look.sub"))}</p>`; return; }
  const w = e.target.closest?.("[data-fjwatch]");
  if (w) { revFocus = w.dataset.fjwatch; revPlay = w.dataset.fjwatch; return; }
  const done = e.target.closest?.("[data-fjposted]"), net = e.target.closest?.("[data-fjnet]");
  if (done) {
    // Posted by hand from the phone: said once here, or Today went on asking for it for good (27 Dec 2026).
    const nets = (suNets().all.length ? suNets().all : POST_NETS.slice(0, 6)).filter((n) => n !== "instagram-story");
    fpOpen(tr("fj_c.posted.t"), "out").querySelector("[data-fpbody]").innerHTML = `<p class="meta">${esc(tr("fj_c.posted.sub"))}</p><div class="fj-nets">${nets.map((n) => `<button type="button" data-fjnet="${esc(n)}" data-slug="${esc(done.dataset.fjposted)}" data-kind="do">${netLogo(chOf(n))}<b>${esc(NET_NAME[n] || n)}</b></button>`).join("")}</div>`;
    return;
  }
  if (net) {
    net.disabled = true;
    post("/api/posts/plan", { slug: net.dataset.slug, network: net.dataset.fjnet, at: zonedIso(wallOf(Date.now())) }).then((x) => post("/api/posts/done", { id: x.id, url: "" })).then(loadPosting).then(() => {
      document.getElementById("fpBox")?.close(); shAsk(); toast(`${ico("check", "sm")} ${esc(tr("fj_c.posted.ok", { n: NET_NAME[net.dataset.fjnet] || net.dataset.fjnet }))}`, 5000); renderHome(true);
    }, (err) => { net.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); });
    return;
  }
  const p = e.target.closest?.("[data-fjphone]"); if (!p) return;
  // A box of its own (26 Dec 2026): in the card the code came under the edge of a small screen, as if nothing had happened.
  const body = fpOpen(tr("p30_pk.btn"), "out").querySelector("[data-fpbody]");
  post("/api/pickup", { slug: p.dataset.fjphone }).then((r) => {
    body.innerHTML = `<div class="fp"><div class="fp-qr">${qrImg(r.url, tr("p30_pk.qr"))}<span lang="en">${esc(r.url)}</span></div><div><ol><li>${esc(tr("fp.1"))}</li><li>${esc(tr("fp.2"))}</li><li>${esc(tr("fj_c.phone3"))}</li></ol><p class="meta">${esc(tr("fj_c.phonet", { t: whenText(r.until) }))} ${esc(tr("fp.fire1"))}</p><p><button type="button" data-fjposted="${esc(p.dataset.fjphone)}" data-kind="do">${ico("check", "sm")}${esc(tr("fj_c.posted"))}</button></p><p class="meta">${esc(tr("phr.phonefail"))} <button type="button" class="linkbtn" data-phhere="${esc(p.dataset.fjphone)}" data-kind="open">${esc(tr("phr.btn"))}</button></p></div></div>`;
  }, (err) => { body.innerHTML = `<p class="bad" role="alert">${esc(err.message)}</p><p><button type="button" class="primary" data-phhere="${esc(p.dataset.fjphone)}" data-kind="open">${esc(tr("phr.btn"))}</button></p>`; });
});
/* While the first clips are read or the first reel is made, Today asks every 4 s and draws only its card: the overview is
   read every 15 s, and only once a reel is known to be busy, so a sample just started looked as if nothing happened. */
/* The first ten clips of the library: asked at every look while they are read, then kept. */
var fjPics = [];
async function fjLook(at) {
  if (at !== "read" && (!["make", "pick"].includes(at) || fjPics.length)) return;
  try { fjPics = ((await post("/api/library", { query: "", filters: {}, limit: 10 })).items || []).map((i) => i.thumbs?.[0]).filter(Boolean); } catch { /* the frame keeps its icon */ }
}
/** The choice of a first story shows the clips it will be made of: read once, then the card is drawn again. */
function fjPickPics() { if (!fjPics.length && !fjPickPics.asked) { fjPickPics.asked = true; fjLook("pick").then(() => { if (fjPics.length && page === "home" && atHome()) renderHome(true); }); } }
let fjSig = "", fjAsking = false;
setInterval(async () => {
  if (!["home", "setup", "review", "reels"].includes(page) || !atHome() || fjAsking || document.visibilityState !== "visible" || !overviewLoaded || !postsLoaded) return;
  const own = overview.reels.filter((r) => !r.house);
  if (own.some((r) => r.rendered)) return;
  fjAsking = true;
  try {
    const v = await api("/api/jobs"), jobs = v.jobs || [];
    const watch = jobs.find((j) => j.kind === "watch"), made = jobs.find((j) => ["build", "remix"].includes(j.kind) && j.status !== "cancelled");
    if (watch) foot.job = watch;
    const seen = made && own.find((r) => r.slug === made.slug);
    if (seen) seen.job = made;
    const lib = overview.library?.ranch || overview.library?.total || 0;
    if ((made && !seen) || made?.status === "done" || (!lib && watch?.status === "done" && (watch.result?.added || 0) > 0)) await loadOverview();
    await fjLook(fjState()?.at);
    const s = fjState(), sig = JSON.stringify([fjPics.length, s?.at, s?.r?.slug, s?.job?.pct, s?.job?.stage, s?.job?.done, s?.job?.eta, lang]);
    if (sig === fjSig) return;
    fjSig = sig;
    const box = document.querySelector("#home .fj");
    if (box && s && (page === "home" || s.at === "make") && !box.contains(document.activeElement)) box.outerHTML = fjHtml(s); else if (!box !== !s) renderHome(true);
    paintStatus();
  } catch { /* the studio is away: the strip says so */ } finally { fjAsking = false; }
}, 4000);
