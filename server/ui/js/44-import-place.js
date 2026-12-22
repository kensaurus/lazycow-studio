/* ---------- Were these taken here? (BL-199, 23 Dec 2026) ----------
   Google removes the location from the photos it hands over. In a project with a home place, a new Google Photos import
   waits for one answer on Make › Footage before a reel uses it: press the ones from elsewhere, then the button. The
   pressed ones are set aside (POST /api/veto), the rest are used (POST /api/gphotos/place, py/studio/gphotos.py). */
Object.assign(I18N.en, {
  "ipl.h1": "Was this one taken here?", "ipl.h": "Were these {n} taken here?", "ipl.why": "Google Photos does not say where a photo was taken. Press any that are from somewhere else. Reels use none of them until you answer.",
  "ipl.all": "Yes, all of them", "ipl.rest": "Yes, except the {n} I pressed", "ipl.no": "No, none of them", "ipl.done": "{n} ready for reels.", "ipl.away": "Kept out of reels.", "ipl.out": "from elsewhere", "ipl.more": "Show all {n}",
});
Object.assign(I18N.ja, {
  "ipl.h1": "これはここで撮ったものですか？", "ipl.h": "この{n}点はここで撮ったものですか？", "ipl.why": "Googleフォトは撮影場所を教えてくれません。別の場所のものがあれば押してください。答えるまで、リールには使いません。",
  "ipl.all": "はい、全部ここです", "ipl.rest": "はい、押した{n}点以外はここです", "ipl.no": "いいえ、全部別の場所です", "ipl.done": "{n}点をリールに使えます。", "ipl.away": "リールには使いません。", "ipl.out": "別の場所", "ipl.more": "{n}点すべて表示",
});
var IPL = { all: false, busy: false }, IPL_SHOWN = 18;

function importPlaceHtml() {
  const a = foot.g?.ask?.[0]; if (!a) return "";
  const n = a.items.length, out = a.items.filter((i) => i.out).length, list = IPL.all ? a.items : a.items.slice(0, IPL_SHOWN);
  return `<section class="panel ipl" aria-labelledby="iplH"><div class="fh-head"><h3 id="iplH">${ico("pin")} ${esc(n === 1 ? tr("ipl.h1") : tr("ipl.h", { n }))}</h3>${why("ipl.why")}</div>
    <ul class="ipl-grid">${list.map((i) => `<li><button type="button" class="ipl-pic ${i.out ? "out" : ""}" data-iplpic="${i.id}" data-kind="quiet" aria-pressed="${i.out}" aria-label="${esc(i.file)}${i.out ? ` (${esc(tr("ipl.out"))})` : ""}">
      ${i.thumb ? `<img src="${file(i.thumb)}" alt="" loading="lazy">` : ico(i.kind === "video" ? "film" : "image")}${i.out ? `<span>${esc(tr("ipl.out"))}</span>` : ""}</button></li>`).join("")}</ul>
    <div class="row">${out < n ? `<button type="button" class="primary" data-iplsay="here" data-kind="do" ${IPL.busy ? "disabled" : ""}>${ico("check", "sm")}${esc(out ? tr("ipl.rest", { n: out }) : tr("ipl.all"))}</button>` : ""}
      <button type="button" data-iplsay="away" data-kind="quiet" ${IPL.busy ? "disabled" : ""}>${esc(tr("ipl.no"))}</button>
      ${list.length < n ? `<button type="button" data-iplall="1" data-kind="quiet">${esc(tr("ipl.more", { n }))}</button>` : ""}</div></section>`;
}
document.addEventListener("click", async (e) => {
  const pic = e.target.closest?.("[data-iplpic]"), say = e.target.closest?.("[data-iplsay]"), a = foot.g?.ask?.[0];
  if (!a || page !== "footage") return;
  if (e.target.closest?.("[data-iplall]")) { IPL.all = true; return renderHome(true); }
  if (pic) {
    const it = a.items.find((i) => i.id === +pic.dataset.iplpic); if (!it) return;
    it.out = !it.out; renderHome(true);
    try { await post("/api/veto", { id: it.id, on: it.out, note: "taken elsewhere" }); }
    catch (err) { it.out = !it.out; renderHome(true); toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (!say || IPL.busy) return;
  IPL.busy = true; renderHome(true);
  try {
    const r = await post("/api/gphotos/place", { folder: a.folder, answer: say.dataset.iplsay });
    foot.g = { ...foot.g, ask: r.ask }; IPL.all = false; foot.loadedKey = null; foot.h = null;
    toast(`${ico("check", "sm")} ${esc(say.dataset.iplsay === "here" ? tr("ipl.done", { n: a.items.filter((i) => !i.out).length }) : tr("ipl.away"))}`, 6000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  IPL.busy = false; renderHome(true);
});
