/* A finished film (py/studio/finished.py): drop a video made in any editor, play it, and write down the words that stand in it.
   From there it is like every other video: checks, Review, the calendar, results. */
var FF = { busy: false, pct: 0, err: "" };
const FF_TYPES = /\.(mp4|mov|m4v|webm|mkv)$/i;
const ffFile = (doc) => (typeof doc?.film?.file === "string" && /^[0-9a-f]{16}\.[a-z0-9]+$/.test(doc.film.file) ? `/api/explainers/film?file=${doc.film.file}` : "");
/** On the start page of a new video: the way in for a film that is finished already. */
function ffAddHtml() {
  return `<div class="ff-add" data-ffdrop="1">${ico("film")}<div><b>${esc(tr("ff.have"))}</b><span class="meta">${esc(FF.busy ? tr("ff.taking", { p: FF.pct }) : tr("ff.sub"))}</span>${FF.err ? `<span class="warnline" role="alert">${ico("alert", "sm")} ${esc(FF.err)}</span>` : ""}</div>
    <label class="btn${FF.busy ? " off" : ""}" data-kind="bring">${FF.busy ? `<span class="spin sm"></span>` : ico("plus", "sm")}${esc(tr("ff.pick"))}<input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm,.mkv" data-fffile="1" ${FF.busy ? "disabled" : ""}></label></div>`;
}
/** The same way in as a button in the head of that page, seen without scrolling. */
const ffPickHtml = () => `<label class="btn ff-pick${FF.busy ? " off" : ""}" data-kind="bring" title="${esc(tr("ff.sub"))}">${FF.busy ? `<span class="spin sm"></span>` : ico("film", "sm")}${esc(tr("ff.head"))}<input type="file" accept="video/mp4,video/quicktime,video/webm,.mp4,.mov,.m4v,.webm,.mkv" data-fffile="1" ${FF.busy ? "disabled" : ""}></label>`;
/** Send the file, then open the script the studio starts for it. */
function ffTake(f) {
  if (!f || FF.busy) return;
  if (!FF_TYPES.test(f.name)) { FF.err = tr("ff.type"); renderHome(true); return; }
  Object.assign(FF, { busy: true, pct: 0, err: "" }); renderHome(true);
  const x = new XMLHttpRequest();
  x.open("POST", `/api/explainers/film?name=${encodeURIComponent(f.name)}&lang=${lang === "ja" ? "ja" : "en"}`);
  x.setRequestHeader("content-type", "application/octet-stream");
  x.upload.onprogress = (e) => { const p = Math.round((100 * e.loaded) / (e.total || 1)); if (p === FF.pct) return; FF.pct = p; const el = document.querySelector(".ff-add .meta"); if (el) el.textContent = tr("ff.taking", { p }); };
  const over = (err) => { FF.busy = false; FF.err = err; if (page === "explainer" && atHome()) renderHome(true); };
  x.onerror = () => over(tr("ff.lost"));
  x.onload = () => {
    let v = null; try { v = JSON.parse(x.responseText); } catch { /* not an answer of ours */ }
    if (x.status !== 200 || !v?.script) return over(v?.error || tr("ff.lost"));
    over("");
    EX.start = false; EX.sel = EX.for = "new"; EX.res = null; EXE.tab = "board"; EXE.scene = 0; EXE.loadedFor = null;
    exCommit({ ...v.script, slug: exFree(v.script.slug) });
  };
  x.send(f);
}
const ffAt = () => document.querySelector("#home .ff-film")?.currentTime || 0;
/** The parts with a new one starting at t: the part that runs there is cut in two. */
function ffCut(scenes, t) {
  const times = exeTimes(scenes), i = times.findIndex((x) => t > x.a + 0.2 && t < x.b - 0.2);
  if (i < 0) return null;
  const r = (n) => Math.round(n * 100) / 100;
  return { at: i + 1, scenes: [...scenes.slice(0, i), { ...scenes[i], sec: r(t - times[i].a) }, { kind: "shown", sec: r(times[i].b - t), ja: "", en: "" }, ...scenes.slice(i + 1)] };
}
/** The parts without part i: the one before it (or the next) runs on. */
function ffDrop(scenes, i) {
  if (scenes.length < 2) return scenes;
  const to = i ? i - 1 : 1, sec = Math.round((Number(scenes[to].sec) + Number(scenes[i].sec)) * 100) / 100;
  return scenes.map((s, k) => (k === to ? { ...s, sec } : s)).filter((_, k) => k !== i);
}
function ffBoardHtml(doc) {
  const sc = doc.scenes || [], times = exeTimes(sc), src = ffFile(doc), all = Math.max(0.1, times.at(-1)?.b || 0), at = Math.min(EXE.scene, sc.length - 1);
  const area = (k, label, rows, most, nets) => `<label class="exfield" for="ff-${k}"><span>${nets.map((n) => netLogo(n, "sm")).join("")}${esc(label)}</span><textarea id="ff-${k}" data-exf="${k}" rows="${rows}" maxlength="${most}">${esc(doc[k] || "")}</textarea></label>`;
  return `<div class="ff"><div class="ff-side">${src ? `<video class="ff-film" src="${src}#t=0.1" ${shCover(EX.sel, 960) ? `poster="${esc(shCover(EX.sel, 960))}"` : ""} controls playsinline preload="metadata"></video>` : `<p class="warnline">${ico("alert", "sm")} ${esc(tr("ff.gone"))}</p>`}</div>
    <div class="ff-main"><div class="ff-h"><b>${esc(tr("ff.words"))}</b>${why("ff.wordswhy")}<span class="grow"></span><button type="button" data-ffcut="1" data-kind="do">${ico("plus", "sm")}${esc(tr("ff.cut"))}</button></div>
      <div class="ff-line" aria-hidden="true">${sc.map((s, i) => `<i class="${i === at ? "on" : ""}" style="width:${(100 * (Number(s.sec) || 0)) / all}%"></i>`).join("")}</div>
      <ol class="ff-parts">${sc.map((s, i) => `<li class="${i === at ? "on" : ""}"><button type="button" class="ff-t" data-kind="open" data-ffgo="${i}" aria-label="${esc(tr("ff.play", { t: exeClock(times[i].a) }))}"><span class="mk-shot"${src ? mkShot(src, (times[i].a + times[i].b) / 2) : ""}>${ico("play")}</span><b>${esc(exeClock(times[i].a))}</b></button>
        <textarea data-exf="scenes.${i}.ja" rows="${Math.max(1, String(s.ja || "").split("\n").length)}" aria-label="${esc(tr("ff.part", { n: i + 1 }))}" placeholder="${esc(tr(i ? "ff.partph" : "ff.partph0"))}">${esc(s.ja || "")}</textarea>
        ${sc.length > 1 ? `<button type="button" class="icon sm" data-ffdropat="${i}" title="${esc(tr("ff.drop"))}" aria-label="${esc(tr("ff.drop"))}" data-kind="drop">${ico("x", "sm")}</button>` : ""}</li>`).join("")}</ol>
      <div class="ff-caps"><label class="exfield" for="ff-title"><span>${esc(tr("ff.title"))}</span><input id="ff-title" data-exf="title" maxlength="100" value="${esc(doc.title || "")}" autocomplete="off"></label>
        ${area("yt", tr("ff.yt"), 3, 4000, ["youtube"])}${area("ig", tr("ff.ig"), 3, 2000, ["instagram", "facebook", "tiktok"])}</div>
      <p class="meta">${ico("info", "sm")} ${esc(tr("ff.own"))}${why("ff.rights")}</p></div></div>`;
}
document.addEventListener("change", (e) => { if (e.target.matches?.("[data-fffile]")) ffTake(e.target.files?.[0]); });
document.addEventListener("dragover", (e) => { const box = e.target.closest?.("[data-ffdrop]"); if (box) { e.preventDefault(); box.classList.add("over"); } });
document.addEventListener("dragleave", (e) => { e.target.closest?.("[data-ffdrop]")?.classList.remove("over"); });
document.addEventListener("drop", (e) => { const box = e.target.closest?.("[data-ffdrop]"); if (box) { e.preventDefault(); box.classList.remove("over"); ffTake(e.dataTransfer?.files?.[0]); } });
document.addEventListener("click", (e) => {
  const go = e.target.closest?.("[data-ffgo]"), cut = e.target.closest?.("[data-ffcut]"), out = e.target.closest?.("[data-ffdropat]");
  if (!go && !cut && !out) return;
  const doc = exDoc(); if (!doc?.film) return;
  if (go) {
    EXE.scene = +go.dataset.ffgo;
    document.querySelectorAll("#home .ff-parts li, #home .ff-line i").forEach((el) => el.classList.toggle("on", [...el.parentNode.children].indexOf(el) === EXE.scene));
    const v = document.querySelector("#home .ff-film"); if (v) { v.currentTime = exeTimes(doc.scenes)[EXE.scene].a; v.play().catch(() => {}); }
    return;
  }
  const d = exClone(doc);
  if (out) { d.scenes = ffDrop(d.scenes, +out.dataset.ffdropat); EXE.scene = Math.max(0, Math.min(EXE.scene, d.scenes.length - 1)); exCommit(d); return; }
  const got = ffCut(d.scenes, ffAt());
  if (!got) { toast(`${ico("info", "sm")} ${esc(tr("ff.cuthow"))}`, 6000); return; }
  d.scenes = got.scenes; EXE.scene = got.at; exCommit(d);
  document.querySelector(`#home [data-exf="scenes.${got.at}.ja"]`)?.focus();
});

Object.assign(I18N.en, {
  "ff.have": "Is your film finished already?", "ff.head": "Bring a finished film", "ff.sub": "Bring a video from any editor, 9:16, up to 3 minutes. It gets the same checks, Review and calendar.", "ff.pick": "Choose the film", "ff.taking": "Bringing it in: {p}%",
  "ff.type": "That is not a video. MP4, MOV, WebM and MKV work.", "ff.lost": "The film did not arrive. Check that the studio is running, then choose it again.", "ff.gone": "The film's file is not here. Choose it again on the start page of a new video.",
  "ff.words": "Words in the film", "ff.wordswhy": "The studio cannot read words inside a finished picture. Write down what stands there: the check of your facts, the search and the warning about repeats read it. No words in it? Write one line about what happens.",
  "ff.cut": "New words from here", "ff.cuthow": "Stop the film at the moment the words change, then press this.", "ff.play": "Play from {t}", "ff.part": "Words of part {n}", "ff.partph0": "What stands there, or what happens", "ff.partph": "Empty when no words stand there", "ff.drop": "Join with the part before",
  "ff.title": "Title", "ff.yt": "Text on YouTube", "ff.ig": "Text on Instagram, Facebook and TikTok", "ff.own": "Only music and pictures you may publish", "ff.rights": "A network can mute or remove a film over music or pictures that belong to somebody else.", "exe.k.shown": "Part",
});
Object.assign(I18N.ja, {
  "ff.have": "完成した動画がありますか？", "ff.head": "完成した動画を使う", "ff.sub": "どの編集アプリの動画でも使えます。縦9:16、3分まで。チェック、確認、投稿予定は、ほかの動画と同じです。", "ff.pick": "動画を選ぶ", "ff.taking": "取り込み中：{p}%",
  "ff.type": "動画ファイルではありません。MP4、MOV、WebM、MKVが使えます。", "ff.lost": "動画が届きませんでした。スタジオが動いているか確かめて、もう一度選んでください。", "ff.gone": "動画のファイルが見つかりません。新しい動画の最初のページで、もう一度選んでください。",
  "ff.words": "動画に出てくる言葉", "ff.wordswhy": "完成した映像の中の文字は、スタジオには読めません。画面に出る言葉を書いてください。事実のチェック、検索、くり返しの注意に使います。文字がなければ、何が起きるかを1行で書きます。",
  "ff.cut": "ここから次の言葉", "ff.cuthow": "言葉が変わるところで動画を止めてから、押してください。", "ff.play": "{t}から再生", "ff.part": "{n}番目の言葉", "ff.partph0": "画面の言葉、または起きること", "ff.partph": "言葉がなければ空欄", "ff.drop": "前とつなげる",
  "ff.title": "タイトル", "ff.yt": "YouTubeの文章", "ff.ig": "Instagram・Facebook・TikTokの文章", "ff.own": "公開してよい音楽と映像だけ", "ff.rights": "ほかの人の音楽や映像が入っていると、SNSで消音や削除になることがあります。", "exe.k.shown": "部分",
});
