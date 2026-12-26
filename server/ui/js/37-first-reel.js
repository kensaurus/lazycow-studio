/* ---------- The way to the first reel (22 Dec 2026, a walk as a new user) ----------
   Between "Drop your videos here" and the first post, Today said nothing about the reel being made: the box stayed for a
   minute, then two boxes about filming more and an empty posting list, with the reel itself in the status bar only.
   One card now says where the first reel is, in four steps (add videos, we make it, you watch it, post it), with the one
   button that moves it on. It stands alone on Today until the first reel is approved and has somewhere to go.
   fjState reads the same reels, jobs and posts as every other page; nothing is kept. Keys fj.*, styles .fj-*. */
Object.assign(I18N.en, {
  "fj_c.aria": "Your first reel, step by step", "fj_c.s1": "Add videos", "fj_c.s2": "We make a reel", "fj_c.s3": "You watch it", "fj_c.s4": "Post it",
  "fj_c.read.t": "Looking at your videos", "fj_c.read.sub": "The studio finds the good moments in each clip. Your files stay where they are.",
  "fj_c.make.t": "Making your first reel", "fj_c.make.wait": "a few minutes on a fast computer, longer on an older one", "fj_c.make.sub": "You can close this page. Leave the computer on.",
  "fj_c.make.st.pick": "Picking the best moments", "fj_c.make.st.draw": "Putting pictures and words together", "fj_c.make.st.sound": "Adding the music", "fj_c.make.st.end": "Last checks", "fj_c.make.st.queue": "Starting",
  "fj_c.ready.t": "Your first reel is ready", "fj_c.ready.sub": "{s} seconds, made from {n} clips. Watch it, then say yes or no. Nothing is posted until you press Approve.", "fj_c.ready.go": "Watch it",
  "fj_c.fail.t": "The reel stopped before it was finished", "fj_c.fail.go": "Try again", "fj_c.fail.more": "See what happened",
  "fj_c.phone3": "Save the video, copy the words, and post them in the app you like.", "fj_c.phonet": "This closes by itself {t}.", "fj_c.ok.t": "Approved. Now post it", "fj_c.ok.sub": "Send it to your phone and post it from the app. On YouTube and Facebook the studio can post for you: connect the account once.", "fj_c.ok.phone": "Send to my phone", "fj_c.ok.connect": "Connect an account", "fj_c.ok.more": "Make another reel",
  "fj_c.ok.sample": "That is the whole job: you watched, you said yes. Now do it with your own videos.",
  "fj_c.rv.making": "Your reel is being made", "fj_c.rv.makingsub": "It comes here by itself when it is ready to watch.",
  "fj_c.how": "How it was made", "fj_c.other": "Another kind of video", "fj_c.nofoot": "nothing added yet",
});
Object.assign(I18N.ja, { "fj_c.phone3": "動画を保存し、言葉をコピーして、好きなアプリで投稿します。", "fj_c.phonet": "{t}に自動で閉じます。",
  "fj_c.aria": "最初のリールまでの流れ", "fj_c.s1": "動画を追加", "fj_c.s2": "リールを作成", "fj_c.s3": "見て確認", "fj_c.s4": "投稿",
  "fj_c.read.t": "動画を確認しています", "fj_c.read.sub": "クリップごとに良い場面を探しています。ファイルは元の場所のままです。",
  "fj_c.make.t": "最初のリールを作っています", "fj_c.make.wait": "速いパソコンなら数分、古いものはもう少しかかります", "fj_c.make.sub": "このページは閉じても大丈夫です。パソコンの電源は入れたままにしてください。",
  "fj_c.make.st.pick": "良い場面を選んでいます", "fj_c.make.st.draw": "映像と文字を組み合わせています", "fj_c.make.st.sound": "音楽を付けています", "fj_c.make.st.end": "最後の確認をしています", "fj_c.make.st.queue": "準備しています",
  "fj_c.ready.t": "最初のリールができました", "fj_c.ready.sub": "{n}本のクリップから作った{s}秒のリールです。見てから、承認するかどうかを決めてください。「承認」を押すまで投稿されません。", "fj_c.ready.go": "見てみる",
  "fj_c.fail.t": "リールの作成が途中で止まりました", "fj_c.fail.go": "もう一度試す", "fj_c.fail.more": "くわしく見る",
  "fj_c.ok.t": "承認しました。次は投稿です", "fj_c.ok.sub": "スマホに送ってアプリから投稿します。YouTubeとFacebookは、一度つなげばスタジオが投稿します。", "fj_c.ok.phone": "スマホに送る", "fj_c.ok.connect": "アカウントをつなぐ", "fj_c.ok.more": "もう1本作る",
  "fj_c.ok.sample": "これで全部です。見て、承認するだけ。次は自分の動画で試してください。",
  "fj_c.rv.making": "リールを作っています", "fj_c.rv.makingsub": "できあがると、ここに自動で表示されます。",
  "fj_c.how": "作り方を見る", "fj_c.other": "ほかの種類の動画を作る", "fj_c.nofoot": "まだありません",
});
/** Where the first reel is: {at: "read" | "make" | "ready" | "fail" | "ok", r?, job?}, or null when this project is past it
    (a reel booked or out, or an account connected after the first approval) or has nothing to show yet. */
var fjGo = 0;  // when Make was pressed for the first reel: its card shows before the server lists the reel
function fjStart() { if (overviewLoaded && !overview.reels.some((r) => !r.house)) { fjGo = Date.now(); location.hash = "#/home"; } }
function fjStop() { if (fjGo) { fjGo = 0; location.hash = "#/reels"; } }  // nothing could be made: Make reels says why
function fjState() {
  if (!overviewLoaded || !postsLoaded) return null;
  const own = overview.reels.filter((r) => !r.house), lib = overview.library?.ranch || overview.library?.total || 0;
  if (postsLog.some((p) => p.network !== "all" && ["scheduled", "queued", "posted", "planned"].includes(p.status))) return null;
  const job = foot.job, reading = job?.status === "running" && job.kind === "watch";
  // The sample was opened just now: it reads its clips and starts its reel by itself, so the box to add videos never shows in it.
  const opened = inSample() && Date.now() - Number(lsGet("lc.tryat", 0)) < 10 * 60_000;
  if (!own.length && Date.now() - fjGo < 60_000) return { at: "make", r: null, job: null };
  if (!own.length) return (reading && (lib > 0 || job.of > 0)) || opened ? { at: "read", job: reading ? job : null } : null;
  if (own.filter((r) => r.rendered).length > 3) return null;  // well past the first
  const ok = own.find((r) => r.status === "approved");
  if (ok) return own.length <= 3 && !Object.values(connections || {}).some((c) => c?.connected) && !yt.connected ? { at: "ok", r: ok } : null;
  const busy = own.find(busyJob), ready = own.find((r) => r.rendered && r.status === "rendered" && !busyJob(r));  // one made again with your own words is not ready yet
  if (ready) return { at: "ready", r: ready };
  if (busy) return { at: "make", r: busy, job: busy.job };
  const bad = own.find((r) => r.job?.status === "error" && !r.rendered);
  return bad ? { at: "fail", r: bad, job: bad.job } : null;
}
/** The renderer's seven stages (19-making.js C_BUILD) in four plain phrases. */
function fjStage(j) {
  if (!j || j.status === "queued") return tr("fj_c.make.st.queue");
  const k = j.stage || 1;
  return tr(k <= 1 ? "fj_c.make.st.pick" : k <= 4 ? "fj_c.make.st.draw" : k === 5 ? "fj_c.make.st.sound" : "fj_c.make.st.end");
}
function fjHtml(s) {
  if (!s) return "";
  const { at, r, job } = s, now = { read: 0, pick: 1, make: 1, fail: 1, ready: 2, ok: 3 }[at];
  const steps = `<ol class="fj-steps">${["fj_c.s1", "fj_c.s2", "fj_c.s3", "fj_c.s4"].map((k, i) => `<li class="${i < now ? "done" : i === now ? "now" : ""}"${i === now ? ' aria-current="step"' : ""}><i aria-hidden="true">${i < now ? ico("check", "sm") : i + 1}</i><span>${esc(tr(k))}</span></li>`).join("")}</ol>`;
  if (at === "pick") return `<section class="fj panel at-pick" aria-label="${esc(tr("fj_c.aria"))}">${steps}</section>${homeFirstHtml()}`;
  const pct = Math.max(2, Math.min(99, job?.pct || 0));
  const bar = `<div class="fj-bar" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(pct)}" aria-label="${esc(tr(at === "read" ? "fj_c.read.t" : "fj_c.make.t"))}"><i style="width:${pct.toFixed(1)}%"></i></div>`;
  const pic = r?.hook ? `style="background-image:url('${thumb(r.hook, 480)}&v=${r.updated || 0}')"` : "";
  const left = job?.eta != null && (job.typical || job.pct >= 25) ? mins(job.eta) : tr("fj_c.make.wait");  // an early guess was twice too long
  const phone = `<button type="button" class="primary big" data-fjphone="${esc(r?.slug || "")}" data-kind="open">${ico("phone", "sm")}${esc(tr("fj_c.ok.phone"))}</button>`;
  const say = {
    read: () => `<h2>${esc(tr("fj_c.read.t"))}</h2>${bar}<p class="fj-line" role="status">${job?.of ? `${job.done || 0} / ${job.of}` : ""}</p><p class="meta">${esc(tr("fj_c.read.sub"))}</p>`,
    make: () => `<h2>${esc(tr("fj_c.make.t"))}</h2>${r ? `<p class="fj-name" lang="ja">${esc(reelName(r.slug))}</p>` : ""}${bar}<p class="fj-line" role="status"><b>${esc(fjStage(job))}</b> · ${esc(left)}</p><p class="meta">${esc(tr("fj_c.make.sub"))}</p>`,
    ready: () => `<h2>${esc(tr("fj_c.ready.t"))}</h2><p>${esc(tr("fj_c.ready.sub", { s: Math.round(r.seconds || 0), n: r.clips || 0 }))}</p><div class="row wrap"><a class="btn primary big" href="#/review" data-fjwatch="${esc(r.slug)}" data-kind="open">${ico("play", "sm")}${esc(tr("fj_c.ready.go"))}</a></div>`,
    fail: () => `<h2>${esc(tr("fj_c.fail.t"))}</h2><p>${esc(job.cause ? job.cause[lang === "ja" ? 1 : 0] : plainFail((job.lines || []).filter(Boolean).slice(-1)[0]))}</p><div class="row wrap"><button type="button" class="primary big" data-render="${esc(r.slug)}" data-kind="make">${ico("refresh", "sm")}${esc(tr("fj_c.fail.go"))}</button><a class="btn" href="#/making" data-kind="open">${esc(tr("fj_c.fail.more"))}</a></div>`,
    ok: () => (inSample() ? `<h2>${esc(tr("fj_c.ok.t"))}</h2><p>${esc(tr("fj_c.ok.sample"))}</p><div class="row wrap">${wsView.pinned ? "" : `<button type="button" class="primary big" id="hmTryBack" data-kind="open">${esc(tr("hm.try.back"))}</button>`}${phone.replace("primary big", "")}</div>`
      : `<h2>${esc(tr("fj_c.ok.t"))}</h2><p>${esc(tr("fj_c.ok.sub"))}</p><div class="row wrap">${phone}<a class="btn" href="#/accounts" data-kind="bring">${ico("link", "sm")}${esc(tr("fj_c.ok.connect"))}</a><a class="btn" href="#/reels" data-openmaker="1" data-kind="make">${ico("clapper", "sm")}${esc(tr("fj_c.ok.more"))}</a></div>`),
  }[at]();
  return `<section class="fj panel at-${at}" aria-label="${esc(tr("fj_c.aria"))}">${steps}<div class="fj-main"><div class="fj-pic${at === "make" ? " making" : ""}" ${pic} aria-hidden="true">${at === "ready" ? ico("play") : at === "read" || !pic ? ico("film") : ""}</div><div class="fj-say">${say}</div></div></section>`;
}
/* Watch it: Review, already playing. Send to my phone: a QR code in the card itself. */
document.addEventListener("click", (e) => {
  const w = e.target.closest?.("[data-fjwatch]");
  if (w) { revFocus = w.dataset.fjwatch; revPlay = w.dataset.fjwatch; return; }
  const p = e.target.closest?.("[data-fjphone]"); if (!p) return;
  // A box of its own (26 Dec 2026): in the card the code came under the edge of a small screen, as if nothing had happened.
  const body = fpOpen(tr("p30_pk.btn"), "out").querySelector("[data-fpbody]");
  post("/api/pickup", { slug: p.dataset.fjphone }).then((r) => {
    body.innerHTML = `<div class="fp"><div class="fp-qr">${qrImg(r.url, tr("p30_pk.qr"))}<span lang="en">${esc(r.url)}</span></div><div><ol><li>${esc(tr("fp.1"))}</li><li>${esc(tr("fp.2"))}</li><li>${esc(tr("fj_c.phone3"))}</li></ol><p class="meta">${esc(tr("fj_c.phonet", { t: whenText(r.until) }))} ${esc(tr("fp.fire1"))}</p></div></div>`;
  }, (err) => { body.innerHTML = `<p class="bad" role="alert">${esc(err.message)}</p>`; });
});
/* While the first clips are read or the first reel is made, Today asks every 4 s and draws only its card: the overview is
   read every 15 s, and only once a reel is known to be busy, so a sample just started looked as if nothing happened. */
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
    const s = fjState(), sig = JSON.stringify([s?.at, s?.r?.slug, s?.job?.pct, s?.job?.stage, s?.job?.done, s?.job?.eta, lang]);
    if (sig === fjSig) return;
    fjSig = sig;
    const box = document.querySelector("#home .fj");
    if (box && s && (page === "home" || s.at === "make") && !box.contains(document.activeElement)) box.outerHTML = fjHtml(s); else if (!box !== !s) renderHome(true);
    paintStatus();
  } catch { /* the studio is away: the strip says so */ } finally { fjAsking = false; }
}, 4000);
