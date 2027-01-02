/* ---------- Post it from this computer (1 Jan 2027) ----------
   The first post needed a phone on the same Wi-Fi, or an account connected first, which for YouTube means Google's developer
   pages. Posting by hand with one press was there already, in a window of Post that a newcomer never opens (07-posting.js
   data-dhand). This window stands beside "Send to my phone": pick an app, one press saves the video, copies the words and opens
   the app's own upload page, then "I posted it". Nothing is connected and the studio sends nothing.
   phNext() also keeps the card on Today for the next approved reels, while nothing is connected. Styles css/49-post-here.css. */
var PHR = { slug: "", net: "", ch: null, err: "", went: false, run: 0, ed: {} };  // ed: the words as the person changed them in this window
Object.assign(I18N.en, {
  "phr.btn": "Post from this computer", "phr.t": "Where do you want to post it?", "phr.on": "Post it on {n}", "phr.sub": "Use your own account, as you always do. Nothing has to be connected.",
  "phr.wait": "Getting the video ready for {n}…", "phr.go": "Open {n}", "phr.go2": "Open {n} again", "phr.gosub": "This also saves the video on this computer and copies the words.",
  "phr.s1": "Open {n} and sign in there", "phr.s2": "Choose this video from Downloads", "phr.save": "Save it again", "phr.s3": "Paste the words", "phr.s3b": "Press {k} there. They are copied already.",
  "phr.s3yt": "The title is copied already: press {k} there. Then come back for the description.", "phr.title": "Title", "phr.desc": "Description", "phr.words": "Words", "phr.copy": "Copy", "phr.copied": "Copied",
  "phr.s4": "Post it there, then tell the studio", "phr.done": "I posted it on {n}", "phr.other": "Another app", "phr.retry": "Try again", "phr.nofile": "The video for {n} could not be made ready.",
  "phr.phonefail": "Does the phone not open it?", "phr.next": "“{t}” is approved. Now post it", "phr.auto": "Let the studio post for me",
});
Object.assign(I18N.ja, {
  "phr.btn": "このパソコンから投稿する", "phr.t": "どこに投稿しますか？", "phr.on": "{n}に投稿する", "phr.sub": "いつものアカウントで投稿します。連携の設定はいりません。",
  "phr.wait": "{n}用の動画を準備しています…", "phr.go": "{n}を開く", "phr.go2": "{n}をもう一度開く", "phr.gosub": "同時に、動画をこのパソコンに保存し、文章をコピーします。",
  "phr.s1": "{n}を開いて、ログインする", "phr.s2": "「ダウンロード」からこの動画を選ぶ", "phr.save": "もう一度保存", "phr.s3": "文章を貼り付ける", "phr.s3b": "コピー済みです。投稿画面で {k} を押してください。",
  "phr.s3yt": "タイトルはコピー済みです。投稿画面で {k} を押したら、ここに戻って説明文をコピーします。", "phr.title": "タイトル", "phr.desc": "説明文", "phr.words": "文章", "phr.copy": "コピー", "phr.copied": "コピーしました",
  "phr.s4": "投稿したら、スタジオに知らせる", "phr.done": "{n}に投稿しました", "phr.other": "ほかのアプリ", "phr.retry": "もう一度試す", "phr.nofile": "{n}用の動画を準備できませんでした。",
  "phr.phonefail": "スマホで開けないときは", "phr.next": "「{t}」は承認済みです。投稿しましょう", "phr.auto": "スタジオに投稿をまかせる",
});
/** The apps with an upload page of their own: the ones this project uses, else the common ones. */
function phNets() {
  const can = (n) => n !== "instagram-story" && !!chanOf(n)?.upload, mine = suNets().all.filter(can);
  return mine.length ? mine : POST_NETS.filter(can).slice(0, 6);
}
/** The saved words as the upload page asks for them: YouTube has two boxes, and "TITLE:" is a label that nobody posts. */
function phWords(text) {
  const t = String(text || "").replace(/\r\n/g, "\n").trim(), m = /^TITLE:[ \t]*([^\n]*)\n+([\s\S]*)$/.exec(t);
  return m ? { title: m[1].trim(), text: m[2].replace(/^DESCRIPTION:[ \t]*\n?/, "").trim() } : { title: "", text: t };
}
/** The next approved reel that is not out yet, for somebody who posts by hand: the card left after the first post, and the second reel had no way out. */
/** Today asks for the accounts itself: only Settings did, so the card for the second video came to nobody who had not been there (1 Jan 2027). */
function phAsk() {
  if (phAsk.at && Date.now() - phAsk.at < 20_000) return; phAsk.at = Date.now();
  loadAccounts().then(() => { if (page === "home" && suNets().known) renderHome(true); });
}
function phNext() {
  const s = suNets(); if (!s.known) phAsk();
  if (!s.known || s.signed || inSample() || bookedAhead().length) return null;  // something is booked: the studio has its ways out, also when a sign-in ended
  return overview.reels.find((r) => !r.house && r.status === "approved" && r.rendered && !busyJob(r) && !isSkipped(r.slug) && !postsLog.some((p) => p.slug === r.slug && p.network !== "all" && !["failed", "missing", "canceled"].includes(p.status))) || null;
}
const phKey = () => (/Mac|iPhone|iPad/.test(navigator.platform || "") ? "⌘ V" : "Ctrl + V");
function phHtml() {
  const name = (n) => NET_NAME[n] || n;
  if (!PHR.net) return `<p class="meta">${esc(tr("phr.sub"))}</p><div class="fj-nets">${phNets().map((n) => `<button type="button" data-phnet="${esc(n)}" data-kind="open">${netLogo(chOf(n))}<b>${esc(name(n))}</b></button>`).join("")}</div>`;
  const n = name(PHR.net), other = `<button type="button" class="linkbtn" data-phnet="" data-kind="open">‹ ${esc(tr("phr.other"))}</button>`;
  if (PHR.err) return `<p class="bad" role="alert">${esc(tr("phr.nofile", { n }))} ${esc(PHR.err)}</p><div class="row wrap"><button type="button" class="primary" data-phnet="${esc(PHR.net)}" data-kind="do">${esc(tr("phr.retry"))}</button>${other}</div>`;
  const v = PHR.ch?.videos?.[0];
  if (!v) return `<p role="status"><span class="spin sm"></span> ${esc(tr("phr.wait", { n }))}</p>${other}`;
  const w = phWords(PHR.ch.post), src = file(PHR.ch.dir + "\\" + v.file), up = escUrl(chanOf(PHR.net).upload);
  const box = (id, label, text, rows) => (text ? `<div class="phr-w"><label for="phr-${id}">${esc(label)}</label>${rows === 1 ? `<input id="phr-${id}" data-phed="${id}" value="${esc(PHR.ed[id] ?? text)}">` : `<textarea id="phr-${id}" data-phed="${id}" rows="${rows}">${esc(PHR.ed[id] ?? text)}</textarea>`}<button type="button" data-phcopy="${id}" data-kind="do">${ico("copy", "sm")}${esc(tr("phr.copy"))}</button></div>` : "");
  return `<div class="phr"><video src="${src}" controls muted playsinline preload="metadata"></video><ol>
    <li class="${PHR.went ? "done" : ""}"><b>${esc(tr("phr.s1", { n }))}</b><a class="btn ${PHR.went ? "" : "primary big"}" href="${up}" target="_blank" rel="noopener" data-phgo="1" data-kind="open">${netLogo(chOf(PHR.net))}${esc(tr(PHR.went ? "phr.go2" : "phr.go", { n }))} ↗</a>${PHR.went ? "" : `<p class="meta">${esc(tr("phr.gosub"))}</p>`}</li>
    <li><b>${esc(tr("phr.s2"))}</b><p class="meta"><span class="phr-f" lang="en">${esc(v.file)}</span> <a href="${src}" download="${esc(v.file)}" data-kind="do">${esc(tr("phr.save"))}</a></p></li>
    <li><b>${esc(tr("phr.s3"))}</b>${PHR.went ? `<p class="meta">${esc(tr(w.title ? "phr.s3yt" : "phr.s3b", { k: phKey() }))}</p>` : ""}${w.title ? box("title", tr("phr.title"), w.title, 1) + box("text", tr("phr.desc"), w.text, 3) : box("text", tr("phr.words"), w.text, 4)}</li>
    <li><b>${esc(tr("phr.s4"))}</b><button type="button" class="${PHR.went ? "primary big" : ""}" data-fjnet="${esc(PHR.net)}" data-slug="${esc(PHR.slug)}" data-kind="do">${ico("check", "sm")}${esc(tr("phr.done", { n }))}</button></li>
  </ol></div>${other}`;
}
function phPaint() {
  const at = document.querySelector("#fpBox.phr-box [data-fpbody]"); if (!at) return;
  at.innerHTML = phHtml(); document.getElementById("fpT").textContent = PHR.net ? tr("phr.on", { n: NET_NAME[PHR.net] || PHR.net }) : tr("phr.t");
}
/** One app: its file and words, made ready first when they are not. An answer for an app left since is dropped. */
async function phPick(net) {
  const run = ++PHR.run; Object.assign(PHR, { net, ch: null, err: "", went: false, ed: {} }); phPaint();
  if (!net) return;
  const look = async () => drawerFiles(await api("/api/reel?slug=" + encodeURIComponent(PHR.slug)), chOf(net));
  try {
    let ch = await look();
    if (!ch?.videos?.length) { await post("/api/package", { slug: PHR.slug, channels: [filesFor(net)] }); ch = await look(); }
    if (run !== PHR.run) return;
    if (ch?.videos?.length) PHR.ch = ch; else PHR.err = " ";
  } catch (e) { if (run !== PHR.run) return; PHR.err = e.message; }
  phPaint();
  document.querySelector("#fpBox [data-phgo]")?.focus();
}
document.addEventListener("input", (e) => { const k = e.target.dataset?.phed; if (k) PHR.ed[k] = e.target.value; });
document.addEventListener("click", async (e) => {
  const open = e.target.closest?.("[data-phhere]"), net = e.target.closest?.("[data-phnet]"), go = e.target.closest?.("[data-phgo]"), copy = e.target.closest?.("[data-phcopy]");
  if (open) { PHR.slug = open.dataset.phhere; fpOpen(tr("phr.t"), "out phr-box"); return void phPick(""); }
  if (net) return void phPick(net.dataset.phnet);
  if (go) {  // the link opens the page by itself: no script does, so no blocker stops it
    const v = PHR.ch.videos[0], a = document.createElement("a"), w = phWords(PHR.ch.post);
    if (!PHR.went) { a.href = file(PHR.ch.dir + "\\" + v.file); a.download = v.file; document.body.appendChild(a); a.click(); a.remove(); }
    navigator.clipboard?.writeText(w.title ? PHR.ed.title ?? w.title : PHR.ed.text ?? w.text).catch(() => {});  // the words stand below with a key of their own
    PHR.went = true; setTimeout(phPaint, 0);
    return;
  }
  if (copy) {
    const t = document.getElementById(`phr-${copy.dataset.phcopy}`);
    try { await navigator.clipboard.writeText(t.value); copy.innerHTML = `${ico("check", "sm")}${esc(tr("phr.copied"))}`; } catch { t.focus(); t.select(); }
  }
});
