/* ---------- Two things around "yes" (28 Dec 2026, docs/gtm/plan-gtm.md) ----------
   1. The first second: beside Approve, two marks say whether the words stand on the first frame and whether the picture
      moves at once (GET /api/opening, py/studio/opening.py). They advise; Approve works either way. A video that starts
      still has a key for the same video opening on a clip that moves; one whose words come late has a key that makes it again.
   2. Show us your reel: after an approval, once, a card opens a GitHub discussion with the words ready. The person adds
      the link and sends it; the studio sends nothing, and nothing of the project is in the words. Settings › This project
      keeps the same key, and the one-line credit under posts (GET/POST /api/credit), which is off until turned on.
   Keys op_f.* and sh_c.*, styles css/33-share.css. */
Object.assign(I18N.en, {
  "op_f.wok": "Words on the first frame", "op_f.wlook": "No words on the first frame", "op_f.mok": "Moves at once", "op_f.mlook": "Starts almost still",
  "op_f.wwhy": "The words come after {s} s. Make the video again and they stand there from the start.",
  "op_f.wlate": "The words come after {s} s. Open the video and let the headline start at 0.",
  "op_f.again": "Make it again", "op_f.againh": "Makes this same video again, with the words on the first frame. It comes back here for your yes.", "op_f.againd": "{s} is being made again and comes back here when it is ready.",
  "op_f.mwhy": "People decide in the first second whether to stay. Open on a clip where something moves. You can approve it as it is.",
  "op_f.go": "Open on movement", "op_f.goh": "Makes a second video from this one that opens on a clip that moves. This one stays here.", "op_f.busy": "Looking for a clip that moves…", "op_f.made": "{s} is being made. It opens on {f} and comes here when it is ready.",
  "sh_c.t": "Show us your reel", "sh_c.sub": "We would love to see what you made.", "sh_c.go": "Write it on GitHub", "sh_c.no": "Not now",
  "sh_c.why": "This opens a new discussion on GitHub with the words ready. You add your link and send it; it is public. You need a free GitHub account. The studio itself sends nothing.",
  "sh_c.title": "My reel: ", "sh_c.body": "**My reel** (paste the link here):\n\n**What it is about:**\n\n**What was hard:**\n\nMade with Lazycow Studio {v}",
  "sh_c.copied": "The words are copied too. If the form is empty, paste them there.",
  "sh_c.set": "Tell others about Lazycow", "sh_c.credit": "Add one line under my posts", "sh_c.cwhy": "It goes under the words of your next videos on {n}. It is never on the picture, and posts already written stay as they are.",
  "sh_c.on": "On. Your next videos carry the line.", "sh_c.off": "Off. Your next videos do not carry the line.",
});
Object.assign(I18N.ja, {
  "op_f.wok": "最初の画面に文字あり", "op_f.wlook": "最初の画面に文字なし", "op_f.mok": "すぐに動く", "op_f.mlook": "出だしがほぼ静止",
  "op_f.wwhy": "文字は{s}秒後に出ます。作り直すと、最初から表示されます。",
  "op_f.wlate": "文字は{s}秒後に出ます。動画を開いて、見出しを0秒から始めてください。",
  "op_f.again": "作り直す", "op_f.againh": "同じ動画を、最初の画面から文字が出るように作り直します。できたらここに戻り、あなたの承認を待ちます。", "op_f.againd": "{s}を作り直しています。できたらここに戻ります。",
  "op_f.mwhy": "見続けるかどうかは、最初の1秒で決まります。動きのあるクリップで始めるのがおすすめです。このまま承認もできます。",
  "op_f.go": "動きのある出だしに", "op_f.goh": "動きのあるクリップで始まる動画をもう1本作ります。この動画はそのまま残ります。", "op_f.busy": "動きのあるクリップを探しています…", "op_f.made": "{s}を作っています。{f}で始まり、できあがるとここに表示されます。",
  "sh_c.t": "作ったリールを見せてください", "sh_c.sub": "どんな動画ができたか、ぜひ教えてください。", "sh_c.go": "GitHubに書く", "sh_c.no": "今はしない",
  "sh_c.why": "GitHubの新しい投稿画面が、文章入りで開きます。リンクを足して送信するのはあなたです。投稿は公開されます。無料のGitHubアカウントが必要です。スタジオからは何も送りません。",
  "sh_c.title": "作ったリール：", "sh_c.body": "**リール**（ここにリンクを貼ってください）：\n\n**内容：**\n\n**むずかしかったところ：**\n\nLazycow Studio {v} で作りました",
  "sh_c.copied": "文章はコピーもしてあります。入力欄が空なら、貼り付けてください。",
  "sh_c.set": "Lazycowを紹介する", "sh_c.credit": "投稿文の最後に1行入れる", "sh_c.cwhy": "次に作る動画から、{n}の投稿文の最後に入ります。映像には入りません。作成済みの投稿文は変わりません。",
  "sh_c.on": "オンにしました。次の動画から入ります。", "sh_c.off": "オフにしました。次の動画からは入りません。",
});

/* ---- The first second ---- */
const opSaid = {};  // slug -> {v: when its video was made, parts} | "asking"
let opBusy = "";
/** The marks of a video, asked once for each version of it. */
function opLoad(r) {
  const at = r.updated || 0, was = opSaid[r.slug];
  if (!r.rendered || (was && was.v === at)) return;
  opSaid[r.slug] = { v: at, parts: null };
  api("/api/opening?slug=" + encodeURIComponent(r.slug)).then((x) => { opSaid[r.slug] = { v: at, parts: x.parts || [], pull: x.pull || [] }; opFill(r); }).catch(() => {});  // no marks: Approve does not wait for them
}
/* The marks fill their own place: nothing else on the page has to be drawn again for them. */
function opFill(r) { document.querySelectorAll("[data-opslot]").forEach((el) => { if (el.dataset.opslot === r.slug) el.innerHTML = opMarks(r); }); }
const opHtml = (r) => `<div class="op-slot" data-opslot="${esc(r.slug)}" aria-live="polite">${opMarks(r)}</div>`;
function opMarks(r) {
  const parts = opSaid[r.slug]?.parts; if (!parts?.length) return "";
  const mark = (p) => {
    const good = p.verdict === "ok", w = p.id === "words";
    return `<span class="op-m ${good ? "ok" : "look"}">${ico(good ? "check" : "alert", "sm")}${esc(tr(`op_f.${w ? "w" : "m"}${good ? "ok" : "look"}`))}${good ? "" : whyText(tr(w ? (p.fix ? "op_f.wwhy" : "op_f.wlate") : "op_f.mwhy", { s: p.value }))}</span>`;
  };
  const still = parts.some((p) => p.id === "moves" && p.verdict !== "ok") && r.theme && !r.house && vxType(r) === "reel" && r.status !== "approved";
  const key = still ? `<button type="button" class="mini" data-opgo="${esc(r.slug)}" title="${esc(tr("op_f.goh"))}" ${opBusy ? "disabled" : ""} data-kind="make">${opBusy === r.slug ? `<span class="spin sm"></span>${esc(tr("op_f.busy"))}` : `${ico("clapper", "sm")}${esc(tr("op_f.go"))}`}</button>` : "";
  const late = parts.some((p) => p.id === "words" && p.fix === "again") && !r.house && r.status !== "approved";
  const again = late ? `<button type="button" class="mini" data-opagain="${esc(r.slug)}" title="${esc(tr("op_f.againh"))}" ${opBusy ? "disabled" : ""} data-kind="make">${ico("refresh", "sm")}${esc(tr("op_f.again"))}</button>` : "";
  return `<div class="op-row">${parts.map(mark).join("")}${opSaid[r.slug].pull?.length ? plReelMarks(opSaid[r.slug].pull) : ""}${again}${key}</div>`;
}

/* ---- Show us your reel ---- */
const SH_DONE = "lc.share.done", SH_ASK = "lc.share.ask";
/** After a post of their own is written down: the card is asked for once, on this browser, and never in the sample. Asked
    right after Approve it was the brightest thing on the page, before the video had gone anywhere (1 Jan 2027). */
function shAsk() { if (!inSample() && !lsGet(SH_DONE, "")) lsSet(SH_ASK, "1"); }
const shBody = () => tr("sh_c.body", { v: about?.version || "" }).trim();
const shUrl = () => "https://github.com/kensaurus/lazycow-studio/discussions/new?" + new URLSearchParams({ category: "show-and-tell", title: tr("sh_c.title"), body: shBody() });
const shKey = (label) => `<a class="btn" href="${escUrl(shUrl())}" target="_blank" rel="noopener" data-shgo="1" data-kind="open">${ico("chat", "sm")}${esc(tr(label))} ↗</a>`;
function shHtml() {
  if (!lsGet(SH_ASK, "") || lsGet(SH_DONE, "") || inSample()) return "";
  return `<section class="sh-card" aria-labelledby="shT">${kenji("thumbs")}<div><h3 id="shT">${esc(tr("sh_c.t"))}</h3><p>${esc(tr("sh_c.sub"))} ${why("sh_c.why")}</p></div>${shKey("sh_c.go")}<button type="button" class="linkish" data-shno="1">${esc(tr("sh_c.no"))}</button></section>`;
}
let shCredit = null, shErr = "";
function shSetHtml() {
  if (!shCredit) { if (!shErr) api("/api/credit").then((v) => { shCredit = v; if (page === "keys") renderHome(true); }).catch((e) => { shErr = e.message; }); return ""; }
  return `<section class="sheet sh-set"><h2>${ico("chat", "sm")} ${esc(tr("sh_c.set"))}</h2>
    <label class="chk"><input type="checkbox" data-shcredit="1" ${shCredit.on ? "checked" : ""}> ${esc(tr("sh_c.credit"))}</label> ${why("sh_c.cwhy", { n: (shCredit.networks || []).map((n) => NET_NAME[n] || n).join(lang === "ja" ? "・" : ", ") })}
    <p class="sh-line${shCredit.on ? " on" : ""}">${esc(shCredit.line[lang === "ja" ? "ja" : "en"])}</p>
    <p class="row">${shKey("sh_c.t")} ${why("sh_c.why")}</p></section>`;
}
document.addEventListener("click", async (e) => {
  const sh = e.target.closest?.("[data-shgo],[data-shno]");
  if (sh) {
    // The words are copied too: GitHub fills its form from the address, but does not promise to.
    if (sh.dataset.shgo) navigator.clipboard?.writeText(shBody()).then(() => toast(`${ico("copy", "sm")} ${esc(tr("sh_c.copied"))}`, 7000), () => {});
    lsSet(SH_DONE, "1"); setTimeout(() => renderHome(true), 0); return;  // after the link has opened
  }
  const go = e.target.closest?.("[data-opgo],[data-opagain]"); if (!go || opBusy) return;
  const same = go.dataset.opagain;
  opBusy = same || go.dataset.opgo; renderHome(true);
  if (same) {
    try { await post("/api/render", { slug: same }); toast(`${ico("clapper", "sm")} ${esc(tr("op_f.againd", { s: same }))}`, 7000); await loadOverview(); }
    catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 10000); }
    opBusy = ""; renderHome(true); return;
  }
  try {
    const made = await post("/api/alternate", { slug: opBusy, moving: true });
    toast(`${ico("clapper", "sm")} ${esc(tr("op_f.made", { s: made.slug, f: made.opening }))}`, 9000);
    await loadOverview();
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 10000); }
  opBusy = ""; renderHome(true);
});
document.addEventListener("change", async (e) => {
  const c = e.target.closest?.("[data-shcredit]"); if (!c) return;
  c.disabled = true;
  try { shCredit = await post("/api/credit", { on: c.checked }); toast(`${ico("check", "sm")} ${esc(tr(shCredit.on ? "sh_c.on" : "sh_c.off"))}`, 5000); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  renderHome(true);
});
