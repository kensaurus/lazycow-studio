/* ---------- Story boxes (docs/story-boxes.md, py/studio/storybox.py) ----------
   A box is a small file with stories to film. Make reels opens one beside the ready-made stories: choose the file, see what
   is in it, tick, add; the stories are then this project's own themes and stand in What to film next. The same window
   writes a box from this project's themes. The server reads the file and says what it takes; the page only shows it, and
   every word of it is somebody else's (esc). Keys bx.*. */
Object.assign(I18N.en, {
  "bx.open": "Open a story box", "bx.lead": "A small file with stories to film. You see what is in it first, and nothing is made or posted.",
  "bx.pick": "Choose a file", "bx.mine": "Comes with Lazycow", "bx.n": "{n} stories", "bx.n1": "1 story", "bx.reading": "Reading the box…",
  "bx.dates": "Made for {a} to {b}.", "bx.over": "This box is made for {a} to {b}. You can still add its stories.",
  "bx.tip": "Hold the phone upright and still, and count to ten for each shot.",
  "bx.all": "Tick all", "bx.noneticked": "Untick all", "bx.shots": "{n} things to film", "bx.lines": "Words on the video", "bx.around": "Around {d}",
  "bx.as": "Its name is taken here, so it will be called “{t}”.", "bx.here": "Already in this project", "bx.nr": "Story {n}",
  "bx.add": "Add {n} stories", "bx.add1": "Add 1 story", "bx.add0": "Tick a story", "bx.other": "Another file",
  "bx.done": "{n} stories added", "bx.done1": "1 story added", "bx.done0": "Nothing was added",
  "bx.next": "They are your own themes now. Film their scenes, bring the clips in, then press Make reels. You can change any word.",
  "bx.have": "A story you already have clips for is not on that list. It is ready in Make reels.",
  "bx.film": "See what to film", "bx.need": "{n} of them need a new clip first.", "bx.need1": "One of them needs a new clip first.", "bx.left": "Left out",
  "bx.save": "Save my stories as a box", "bx.savelead": "For a friend, or for another project of yours.",
  "bx.savewhy": "Only words go into the file: headlines, lines, what to film, hashtags. No video, no picture, not your project's name.",
  "bx.name": "Name of the box", "bx.nameph": "Winter, for cafes", "bx.place": "For what kind of place? (optional)", "bx.season": "For when? (optional)", "bx.which": "Stories in it",
  "bx.savego": "Save the file", "bx.saved": "Saved as {f} ({n}). Look in your downloads. Whoever gets it presses Open a story box.", "bx.back": "Back",
  "bx.no.not_box": "That is not a story box, or the file is damaged. A story box usually ends in .storybox.json.",
  "bx.no.project": "That is a whole project, not a story box. Press your project's name at the top, then Import a project file.",
  "bx.no.newer": "This box was made for a newer Lazycow. Update Lazycow, then open it again. Nothing was added.",
  "bx.no.too_big": "That file is too large for a story box.", "bx.no.empty": "There is no story in this box.", "bx.no.too_many": "A box holds at most 40 stories.",
  "bx.no.none": "Tick at least one story.", "bx.no.no_name": "Give the box a name.",
  "bx.no.shape": "It has no headline, or a part of it is not text.", "bx.no.long": "{field} is longer than {most} characters.", "bx.no.lines": "It has more than six lines.",
  "bx.no.shots": "It needs 4 to 12 things to film.", "bx.no.tags": "It has more than six hashtags, or one with a space in it.", "bx.no.link": "It has a link in it.",
  "bx.no.path": "It has a folder or file path in it.", "bx.no.marks": "It has invisible or broken characters in it.", "bx.no.word": "Your project does not use the words “{word}”.",
  "bx.no.price": "Your project shows no prices.", "bx.no.rule": "It breaks your project's word rules.", "bx.no.same": "This story is in the box twice.",
  "bx.f.hook": "The headline", "bx.f.line": "A line", "bx.f.title": "The name", "bx.f.shot": "A thing to film", "bx.f.tag": "A hashtag", "bx.f.about": "A note",
});
Object.assign(I18N.ja, {
  "bx.open": "ストーリーボックスを開く", "bx.lead": "撮るストーリーが入った小さなファイルです。先に中身を見られます。動画の作成や投稿はされません。",
  "bx.pick": "ファイルを選ぶ", "bx.mine": "Lazycowに付属", "bx.n": "ストーリー{n}本", "bx.n1": "ストーリー1本", "bx.reading": "ボックスを読み込み中…",
  "bx.dates": "{a}から{b}向けです。", "bx.over": "このボックスは{a}から{b}向けです。今でも追加できます。",
  "bx.tip": "スマホは縦に持って動かさず、1カットごとに10まで数えます。",
  "bx.all": "すべて選ぶ", "bx.noneticked": "すべて外す", "bx.shots": "撮るもの{n}つ", "bx.lines": "動画に出る言葉", "bx.around": "{d}ごろ",
  "bx.as": "同じ名前がすでにあるため、「{t}」になります。", "bx.here": "このプロジェクトに追加済み", "bx.nr": "ストーリー{n}",
  "bx.add": "{n}本を追加", "bx.add1": "1本を追加", "bx.add0": "選んでください", "bx.other": "別のファイル",
  "bx.done": "ストーリーを{n}本追加しました", "bx.done1": "ストーリーを1本追加しました", "bx.done0": "追加したものはありません",
  "bx.next": "あなたのテーマになりました。場面を撮って素材に追加し、「リールを作る」を押してください。言葉はあとから変えられます。",
  "bx.have": "素材がもうあるストーリーは、その一覧に出ません。「リールを作る」ですぐ使えます。",
  "bx.film": "撮るものを見る", "bx.need": "そのうち{n}本は、先に新しい素材が必要です。", "bx.need1": "そのうち1本は、先に新しい素材が必要です。", "bx.left": "追加しなかったもの",
  "bx.save": "自分のストーリーをボックスに保存", "bx.savelead": "友だちや、自分の別のプロジェクトのために。",
  "bx.savewhy": "ファイルに入るのは言葉だけです：見出し、行、撮るもの、ハッシュタグ。動画も写真も、プロジェクト名も入りません。",
  "bx.name": "ボックスの名前", "bx.nameph": "冬のカフェ", "bx.place": "どんな場所向け？（任意）", "bx.season": "いつ向け？（任意）", "bx.which": "入れるストーリー",
  "bx.savego": "ファイルを保存", "bx.saved": "{f}（{n}）を保存しました。ダウンロードを見てください。受け取った人は「ストーリーボックスを開く」で開けます。", "bx.back": "戻る",
  "bx.no.not_box": "ストーリーボックスではないか、ファイルが壊れています。ふつうは「.storybox.json」で終わるファイルです。",
  "bx.no.project": "これはプロジェクト全体のファイルです。上のプロジェクト名を押して「プロジェクトファイルを読み込む」から開いてください。",
  "bx.no.newer": "新しいLazycow用のボックスです。Lazycowを更新してから、もう一度開いてください。何も追加していません。",
  "bx.no.too_big": "ストーリーボックスには大きすぎるファイルです。", "bx.no.empty": "このボックスにはストーリーがありません。", "bx.no.too_many": "1つのボックスに入るのは40本までです。",
  "bx.no.none": "ストーリーを1本以上選んでください。", "bx.no.no_name": "ボックスに名前を付けてください。",
  "bx.no.shape": "見出しがないか、文字でない部分があります。", "bx.no.long": "{field}が{most}文字を超えています。", "bx.no.lines": "行が6つを超えています。",
  "bx.no.shots": "撮るものは4つから12個必要です。", "bx.no.tags": "ハッシュタグが6つを超えているか、空白が入っています。", "bx.no.link": "リンクが入っています。",
  "bx.no.path": "フォルダやファイルの場所が入っています。", "bx.no.marks": "見えない文字か、壊れた文字が入っています。", "bx.no.word": "このプロジェクトでは「{word}」という言葉を使いません。",
  "bx.no.price": "このプロジェクトでは価格を出しません。", "bx.no.rule": "このプロジェクトの言葉のルールに合いません。", "bx.no.same": "同じストーリーがボックスに2つあります。",
  "bx.f.hook": "見出し", "bx.f.line": "行", "bx.f.title": "名前", "bx.f.shot": "撮るもの", "bx.f.tag": "ハッシュタグ", "bx.f.about": "メモ",
});
const BX = { at: "start", run: 0, busy: false, err: "", text: "", seen: null, ours: false, ticks: new Set(), out: null, need: 0, boxes: null, made: null, form: {} };
const BX_MOST = 256 * 1024;  // py/studio/storybox.py MAX_BYTES
const bxBox = () => document.getElementById("bxBox");
/** The two ways in: a button in the gallery's head and a chip beside "Start from a story". */
const bxChip = () => `<button type="button" class="chip" data-bxopen="1" aria-haspopup="dialog">${ico("folder", "sm")}${esc(tr("bx.open"))}</button>`;
const bxMine = () => Object.entries(themes || {}).filter(([, t]) => t.own && t.edit);
/** A drawing of one shot of the winter box: [story, shot] is its place on the sheet (server/brand/story-shots.png). Only the
 *  studio says which shot has one; without, a plain tile. A drawing is never a clip of anybody's: it is always small, in squares. */
const bxPic = (at) => (at ? `<i class="bx-pic" style="--n:${+at[0]};--k:${+at[1]}"></i>` : `<i class="bx-pic none">${ico("film", "sm")}</i>`);
const bxCount = (n, k = "bx.n") => tr(n === 1 ? `${k}1` : k, { n });
const bxDay = (d) => new Date(2024, +d.slice(0, 2) - 1, +d.slice(3)).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "long" });
function bxSays(w) {
  const key = `bx.no.${w?.code}`;
  return I18N.en[key] ? tr(key, { word: w.word, most: w.most, field: w.field ? tr(`bx.f.${w.field}`) : "" }) : w?.says || "";
}
/** Is today outside the box's weeks? A winter box goes over the new year. */
function bxOver(s) {
  if (!s.from || !s.to) return false;
  const t = new Date(), d = `${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
  return s.from <= s.to ? d < s.from || d > s.to : d < s.from && d > s.to;
}
function bxOpen() {
  let box = bxBox();
  if (!box) {
    box = Object.assign(document.createElement("dialog"), { id: "bxBox", className: "modal" });
    box.setAttribute("aria-labelledby", "bxTitle");
    document.body.append(box);
    box.addEventListener("close", () => {
      box.classList.remove("on"); BX.run++; BX.busy = false;
      // Adding stories draws the page again: the button that opened this window is a new one then.
      setTimeout(() => { const at = document.activeElement; if (at === document.body || at?.id === "home" || box.contains(at)) document.querySelector("#home [data-bxopen]")?.focus({ preventScroll: true }); }, 0);
    });
    box.addEventListener("click", bxClick);
    box.addEventListener("change", bxChange);
    box.addEventListener("submit", (e) => { e.preventDefault(); bxSave(); });
  }
  Object.assign(BX, { at: "start", err: "", text: "", seen: null, out: null, made: null, form: {} });
  if (!box.open) { box.classList.add("on"); box.showModal(); }
  bxPaint(true);
  if (!BX.boxes) api("/api/themes/box").then((r) => { BX.boxes = r.boxes || []; if (BX.at === "start" && !BX.busy) bxPaint(); }, () => { /* the file button is enough */ });
}
/** Draws the window. to: a new view, so the keyboard and the screen reader go to its heading; else they stay on the button they were on. */
function bxPaint(to = false) {
  const box = bxBox(); if (!box) return;
  const view = { start: bxStartHtml, in: bxInHtml, done: bxDoneHtml, save: bxSaveHtml }[BX.at], was = to ? "" : document.activeElement?.dataset?.bxdo;
  box.innerHTML = `<div class="dialog bx${BX.at === "in" ? " wide" : ""}${to ? " new" : ""}">${view()}</div>`;  // new: the lid lifts on arrival, not each time the window is drawn
  if (!box.open) return;
  const at = was && box.querySelector(`[data-bxdo="${was}"]:not(:disabled)`);
  (at || box.querySelector("#bxTitle")).focus({ preventScroll: !to });
}
const bxHead = (t) => `<h3 id="bxTitle" tabindex="-1">${ico("folder")}<span>${esc(t)}</span></h3>`;
const bxErr = () => (BX.err ? `<p class="warnline bx-err" role="alert">${ico("alert", "sm")}<span>${esc(BX.err)}</span></p>` : "");
const bxClose = () => `<button type="button" data-bxdo="close" data-kind="quiet">${esc(tr("src.close"))}</button>`;
const bxFile = (key, cls = "") => `<button type="button" class="${cls}" data-bxdo="file" data-kind="bring" ${BX.busy ? "disabled" : ""}>${ico("folder", "sm")}${esc(tr(key))}</button><input type="file" id="bxFile" accept=".json,application/json" hidden aria-label="${esc(tr("bx.pick"))}">`;
/* The winter box itself, in squares: pictures look out behind its front, and the lid lifts once when it is opened. */
const BX_WOOD = { k: "#111", a: "#f1c27a", b: "#d99f51", c: "#8a5426", w: "#fff", p: "#ff9eb8", v: "#7cc4ff" };
const bxBlocks = (list) => list.split("|").map((r) => { const [c, x, y, w, h] = r.split(" "); return `<path fill="${BX_WOOD[c]}" d="M${x} ${y}h${w}v${h}h-${w}z"/>`; }).join("");
const BX_LID = bxBlocks("k 0 0 48 9|a 1 1 46 7|b 1 6 46 2|p 21 1 6 7|k 20 0 1 9|k 27 0 1 9|w 23 2 2 5|w 22 3 4 1|w 22 5 4 1");
const BX_FRONT = bxBlocks("k 3 0 42 26|a 4 1 40 24|b 4 1 40 3|b 4 12 40 1|b 4 20 40 1|k 14 7 20 11|w 15 8 18 9|v 23 9 2 7|v 20 12 8 1|v 21 10 1 1|v 26 10 1 1|v 21 14 1 1|v 26 14 1 1");
const bxCrate = (open) => `<span class="bx-crate${open ? " up" : ""}" aria-hidden="true"><svg class="in" viewBox="0 0 48 9" shape-rendering="crispEdges">${bxBlocks("k 3 0 42 9|c 4 1 40 8")}</svg>${
  [[0, 0], [4, 4], [6, 1]].map((at) => bxPic(at)).join("")}<svg class="front" viewBox="0 0 48 26" shape-rendering="crispEdges">${BX_FRONT}</svg><svg class="lid" viewBox="0 0 48 9" shape-rendering="crispEdges">${BX_LID}</svg></span>`;
function bxStartHtml() {
  const ours = BX.boxes || [], say = (x) => (typeof x === "string" ? x : x?.[lang === "ja" ? "ja" : "en"] || x?.en || "");
  return `${bxHead(tr("bx.open"))}<p>${esc(tr("bx.lead"))}</p>${bxErr()}
    <div class="row">${bxFile("bx.pick", "primary")}${BX.busy ? `<span class="meta" role="status"><span class="spin sm"></span>${esc(tr("bx.reading"))}</span>` : ""}</div>
    ${ours.length ? `<h4>${esc(tr("bx.mine"))}</h4><div class="mk-st-grid">${ours.map((b, i) => `<button type="button" class="mk-sc bx-ours" data-bxours="${i}" ${BX.busy ? "disabled" : ""}>
        ${bxCrate(false)}<b class="mk-sc-h">${esc(say(b.name))}</b><span class="meta">${esc([bxCount(b.stories), say(b.season)].filter(Boolean).join(" · "))}</span></button>`).join("")}</div>` : ""}
    <div class="row bx-foot">${bxMine().length ? `<button type="button" class="linkbtn" data-bxdo="save">${esc(tr("bx.save"))}</button>` : ""}<span class="grow"></span>${bxClose()}</div>`;
}
function bxStory(s) {
  const off = !!(s.why || s.here), id = `bxs${s.n}`, L = lang === "ja" ? "ja" : "en";
  const why = s.why ? `<span class="bx-no" id="${id}w">${ico("alert", "sm")}${esc(bxSays(s.why))}</span>` : s.here ? `<span class="bx-is" id="${id}w">${ico("check", "sm")}${esc(tr("bx.here"))}</span>` : "";
  // The picture is part of the label: a press on it ticks the story. The five small ones become the list with their words.
  const pics = s.drawn && s.shots?.length === s.drawn.length ? s.drawn : null;
  return `<li class="bx-s${off ? " off" : ""}${pics ? " pics" : ""}">${pics ? `<label class="bx-top" for="${id}" aria-hidden="true">${bxPic(pics.find(Boolean))}</label>` : ""}<input type="checkbox" id="${id}" value="${s.n}" ${BX.ticks.has(s.n) ? "checked" : ""} ${off ? "disabled" : ""} aria-describedby="${why ? `${id}w` : `${id}a`}">
    <div><label for="${id}"><b>${esc(s.title || tr("bx.nr", { n: s.n + 1 }))}</b>${s.date ? `<span class="meta">${esc(tr("bx.around", { d: bxDay(s.date) }))}</span>` : ""}</label>${why}
      ${s.as ? `<span class="meta">${esc(tr("bx.as", { t: s.as }))}</span>` : ""}
      ${s.about ? `<p id="${id}a">${esc(s.about)}</p>` : ""}</div>
    ${s.shots ? `<details><summary><span>${esc(tr("bx.shots", { n: s.shots.length }))}</span>${pics ? `<span class="bx-five" aria-hidden="true">${pics.map(bxPic).join("")}</span>` : ""}</summary><ol>${s.shots.map((x, i) => `<li>${pics ? bxPic(pics[i]) : ""}<span>${esc(x)}</span></li>`).join("")}</ol>
        <p class="bx-say"><b>${esc(tr("bx.lines"))}</b>${[mkLine(s.hook, L), ...s.lines].map((x) => `<span>${esc(x)}</span>`).join("")}</p></details>` : ""}</li>`;
}
const bxFree = () => BX.seen.stories.filter((s) => !s.why && !s.here);
const bxAddLabel = () => (BX.busy ? `<span class="spin sm"></span>` : ico("plus", "sm")) + esc(BX.ticks.size ? bxCount(BX.ticks.size, "bx.add") : tr("bx.add0"));
function bxInHtml() {
  const s = BX.seen, days = s.from ? { a: bxDay(s.from), b: bxDay(s.to) } : null, free = bxFree().length;
  return `${bxHead(s.name || tr("bx.open"))}${BX.ours ? bxCrate(true) : ""}
    <p class="bx-of">${esc([s.place, s.season, bxCount(s.stories.length)].filter(Boolean).join(" · "))}</p>
    ${bxOver(s) ? `<p class="bx-note">${ico("clock", "sm")}<span>${esc(tr("bx.over", days))}</span></p>` : days && !s.season ? `<p class="meta">${esc(tr("bx.dates", days))}</p>` : ""}
    ${s.note ? `<p class="bx-note">${ico("info", "sm")}<span>${esc(s.note)}</span></p>` : ""}
    <p class="bx-note">${ico("phone", "sm")}<span>${esc(tr("bx.tip"))}</span></p>${bxErr()}
    ${free > 1 ? `<button type="button" class="chip" data-bxdo="all">${esc(tr(BX.ticks.size === free ? "bx.noneticked" : "bx.all"))}</button>` : ""}
    <ul class="bx-list">${s.stories.map(bxStory).join("")}</ul>
    <div class="row bx-foot stay"><button type="button" class="primary" data-bxdo="add" data-kind="bring" ${BX.ticks.size && !BX.busy ? "" : "disabled"}>${bxAddLabel()}</button>${bxFile("bx.other")}<span class="grow"></span>${bxClose()}</div>`;
}
const bxLeft = (rows) => (rows.length ? `<h4>${esc(tr("bx.left"))}</h4><ul class="bx-left">${rows.map((x) => `<li><b>${esc(x.title || tr("bx.nr", { n: (x.n ?? 0) + 1 }))}</b> ${esc(x.here ? tr("bx.here") : bxSays(x.why))}</li>`).join("")}</ul>` : "");
function bxDoneHtml() {
  const { added, left } = BX.out;
  return `${bxHead(added.length ? bxCount(added.length, "bx.done") : tr("bx.done0"))}
    ${added.length ? `<ul class="bx-got">${added.map((a) => `<li>${ico("check", "sm")}${esc(a.title)}</li>`).join("")}</ul><p>${esc(tr("bx.next"))}${footNone() ? "" : ` ${esc(tr("bx.have"))}`}</p>
      <p class="meta" id="bxNeed" role="status">${BX.need ? esc(bxCount(BX.need, "bx.need")) : ""}</p>` : ""}${bxLeft(left)}
    <div class="row bx-foot">${added.length ? `<a class="btn primary" href="#/footage/health" data-bxdo="close" data-kind="open">${esc(tr("bx.film"))}</a>` : ""}<span class="grow"></span>${bxClose()}</div>`;
}
function bxSaveHtml() {
  const f = BX.form, box = (k, ph = "") => `<label class="tf"><b>${esc(tr(`bx.${k}`))}</b><input name="${k}" maxlength="60" value="${esc(f[k] || "")}"${ph ? ` placeholder="${esc(ph)}" required aria-required="true"` : ""}></label>`;
  return `${bxHead(tr("bx.save"))}<form class="themeform" novalidate><p>${esc(tr("bx.savelead"))}${whyText(tr("bx.savewhy"))}</p>${bxErr()}
    ${box("name", tr("bx.nameph"))}${box("place")}${box("season")}
    <fieldset class="tf"><legend><b>${esc(tr("bx.which"))}</b></legend><ul class="bx-mine">${bxMine().map(([k, t]) => `<li><label><input type="checkbox" name="key" value="${esc(k)}" ${!f.keys || f.keys.includes(k) ? "checked" : ""}> ${esc(mkLine(thName(t), lang) || k)}</label></li>`).join("")}</ul></fieldset>
    ${BX.made ? `${BX.made.stories ? `<p class="bx-note" role="status">${ico("check", "sm")}<span>${esc(tr("bx.saved", { f: BX.made.name, n: bxCount(BX.made.stories) }))}</span></p>` : ""}${bxLeft(BX.made.left)}` : ""}
    <div class="row bx-foot"><button type="submit" class="primary" data-kind="send" ${BX.busy ? "disabled" : ""}>${ico("download", "sm")}${esc(tr("bx.savego"))}</button><button type="button" data-bxdo="back" data-kind="quiet">${esc(tr("bx.back"))}</button><span class="grow"></span>${bxClose()}</div></form>`;
}
/** Looks into a box: a file's words, or those of a box that comes with the studio. */
async function bxLook(text, ours = false) {
  const run = ++BX.run, lost = () => run !== BX.run || !bxBox()?.open;
  Object.assign(BX, { busy: true, err: "" }); bxPaint();
  try {
    const seen = await post("/api/themes/box", { text, lang });
    if (lost()) return;
    Object.assign(BX, { at: "in", busy: false, text, seen, ours, ticks: new Set() });
    bxPaint(true);
  } catch (err) { if (!lost()) { Object.assign(BX, { at: "start", busy: false, err: err.said?.code ? bxSays(err.said) || err.message : err.message }); bxPaint(); } }
}
async function bxRead(file) {
  if (file.size > BX_MOST) { Object.assign(BX, { at: "start", err: tr("bx.no.too_big") }); return bxPaint(); }
  let text;
  try { text = await file.text(); } catch { text = ""; }  // moved or locked since it was chosen
  return bxLook(text);
}
async function bxAdd() {
  if (BX.busy || !BX.ticks.size) return;
  const run = ++BX.run;
  Object.assign(BX, { busy: true, err: "", need: 0 }); bxPaint();
  try {
    const out = await post("/api/themes/box", { text: BX.text, picks: [...BX.ticks], lang });
    if (out.added.length) {  // also when the window was closed meanwhile: the page shows them
      themes = await api("/api/themes"); foot.h = null; MK.gallery = false; mkAllThemes = true;
      loadOverview().then(() => {
        renderHome(true);
        const need = out.added.filter((a) => (footageOf(a.key)?.left ?? 1) === 0).length;
        BX.need = need < out.added.length ? need : 0;  // all of them: the line above says it already
        const at = document.getElementById("bxNeed"); if (at && BX.out === out && BX.need) at.textContent = bxCount(BX.need, "bx.need");
      }, () => { /* the list is read again by itself */ });
      renderHome(true);
    }
    if (run !== BX.run) return;
    Object.assign(BX, { at: "done", busy: false, out }); bxPaint(true);
  } catch (err) { if (run === BX.run) { Object.assign(BX, { busy: false, err: err.said?.code ? bxSays(err.said) || err.message : err.message }); bxPaint(); } }
}
async function bxSave() {
  if (BX.busy) return;
  const f = new FormData(bxBox().querySelector("form")), run = ++BX.run;
  BX.form = { name: String(f.get("name")).trim(), place: String(f.get("place")).trim(), season: String(f.get("season")).trim(), keys: f.getAll("key").map(String) };
  Object.assign(BX, { busy: true, err: "", made: null }); bxPaint();
  try {
    const made = await post("/api/themes/box/save", BX.form);
    if (run !== BX.run) return;
    if (made.stories) {
      const url = URL.createObjectURL(new Blob([made.text], { type: "application/json" }));
      const a = document.createElement("a"); a.href = url; a.download = made.name; a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    }
    BX.made = made;
  } catch (err) { if (run === BX.run) BX.err = err.said?.code ? bxSays(err.said) || err.message : err.message; }
  if (run !== BX.run) return;
  BX.busy = false; bxPaint();
  bxBox().querySelector(BX.err ? "input[name=name]" : "[type=submit]")?.focus();
}
function bxClick(e) {
  if (e.target === bxBox()) return bxBox().close();  // the dark around it
  const ours = e.target.closest("[data-bxours]"); if (ours) return void bxLook(BX.boxes[+ours.dataset.bxours].text, true);
  const b = e.target.closest("[data-bxdo]"); if (!b) return;
  const go = b.dataset.bxdo;
  if (go === "close") return bxBox().close();
  if (go === "file") return document.getElementById("bxFile").click();
  if (go === "add") return void bxAdd();
  if (go === "save" || go === "back") { Object.assign(BX, { at: go === "save" ? "save" : "start", err: "", made: null }); return bxPaint(true); }
  const free = bxFree().map((s) => s.n);  // all, or none when all are ticked
  BX.ticks = new Set(BX.ticks.size === free.length ? [] : free);
  for (const x of bxBox().querySelectorAll(".bx-s input:not(:disabled)")) x.checked = BX.ticks.has(+x.value);
  bxTicked();
}
/** The ticks changed: the button and the chip follow, the list and the keyboard stay where they are. */
function bxTicked() {
  const add = bxBox().querySelector('[data-bxdo="add"]'), all = bxBox().querySelector('[data-bxdo="all"]');
  add.innerHTML = bxAddLabel(); add.disabled = !BX.ticks.size;
  if (all) all.textContent = tr(BX.ticks.size === bxFree().length ? "bx.noneticked" : "bx.all");
}
function bxChange(e) {
  if (e.target.id === "bxFile") { const f = e.target.files?.[0]; e.target.value = ""; if (f) bxRead(f); return; }
  if (!e.target.closest(".bx-s")) return;
  BX.ticks[e.target.checked ? "add" : "delete"](+e.target.value); bxTicked();
}
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-bxopen]")) bxOpen(); });
