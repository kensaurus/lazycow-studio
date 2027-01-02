/* The script of an explainer (23-explainer.js), drawn: Read as the film's own pictures one under the other, the post
   texts beside the picture they go out with, and each fact as a card with the page it comes from. */
Object.assign(I18N.en, { "mw.sc.says": "Voice", "mw.sc.src": "Sources", "mw.sc.read": "Read on {d}", "mw.sc.copy": "As text", "mw.sc.scenes": "Scene {n}", "mw.sc.nofacts": "No fact in this script needs a source." });
Object.assign(I18N.ja, { "mw.sc.says": "読み上げ", "mw.sc.src": "出典", "mw.sc.read": "{d}に確認", "mw.sc.copy": "文字でコピー", "mw.sc.scenes": "シーン{n}", "mw.sc.nofacts": "この台本に、出典が必要な事実はありません。" });
/** The rendered film of the open script, while the script is the one that was rendered. */
function mwScVid() { const r = overview.reels.find((x) => x.slug === EX.sel); return r?.rendered && !busyJob(r) && EX.text === EXE.loaded ? reelVid(r) : ""; }
const mwScMark = (s) => esc(String(s || "")).replace(/\*([^*]+)\*/g, "<mark>$1</mark>").replace(/\n/g, "<br>");
function mwReadHtml(doc) {
  const sc = doc?.scenes || [], times = exeTimes(sc), all = Math.max(1, times.at(-1)?.b || 1), vid = mwScVid(), cited = exeCited(doc), fm = exFactMap();
  const parts = (s) => [...["items", "steps", "hours", "bars", "pins"].flatMap((k) => (s[k] || []).map((x) => [k === "hours" ? x.at : k === "bars" ? x.value : "", x.ja || x.en])), ...["from", "to", "left", "right", "label", "myth", "fact"].filter((k) => s[k] && typeof s[k] === "object").map((k) => [s[k].value || "", s[k].ja || s[k].en]), ...(s.lines || []).map((x) => ["", x])].filter(([a, b]) => a || b);
  return `<div class="mw-read"><div class="mw-rbar"><div class="strip" aria-hidden="true">${sc.map((s, i) => `<i style="flex:${times[i].d};--k:${(EXE_KIND[s.kind] || [])[1] || "#555"}"></i>`).join("")}</div><b>${exeClock(all)}</b>${why("exe.readhint")}<button type="button" data-excopyread="1" data-kind="send">${ico("copy", "sm")}${esc(tr("mw.sc.copy"))}</button></div>
    <ol>${sc.map((s, i) => `<li style="--k:${(EXE_KIND[s.kind] || [])[1] || "#555"}"><button type="button" class="pic" data-exgo="${i}" data-kind="quiet" aria-label="${esc(tr("mw.sc.scenes", { n: i + 1 }))}"><span class="sh"${vid ? mkShot(vid, (times[i].a + times[i].b) / 2) : ""}>${ico((EXE_KIND[s.kind] || ["info"])[0])}</span><i>${i + 1}</i></button>
      <div class="w"><p class="t"><b>${exeClock(times[i].a)}</b><span>${ico((EXE_KIND[s.kind] || ["info"])[0], "sm")}${esc(tr(`exe.k.${s.kind}`))}</span>${(s.facts || []).map((f) => cited.indexOf(f) + 1).filter(Boolean).map((n) => `<i>${n}</i>`).join("")}</p>
        ${s.kicker ? `<small lang="ja">${esc(s.kicker)}</small>` : ""}<p class="ja" lang="ja">${s.big ? `<strong>${esc(s.big)}</strong> ` : ""}${mwScMark(s.ja)}</p>${s.en ? `<p class="en">${mwScMark(s.en)}</p>` : ""}${parts(s).length ? `<ul>${parts(s).map(([a, b]) => `<li>${a !== "" && a != null ? `<b>${esc(a)}</b>` : ""}${mwScMark(b)}</li>`).join("")}</ul>` : ""}${s.say ? `<p class="say" lang="ja" aria-label="${esc(tr("mw.sc.says"))}">${ico("volume", "sm")}<span>${esc(s.say)}</span></p>` : ""}</div></li>`).join("")}</ol>
    ${cited.length ? `<h3>${ico("shield", "sm")}${esc(tr("mw.sc.src"))}</h3><div class="mw-fcards">${cited.map((id, k) => mwFactCard(id, k, fm[id], doc)).join("")}</div>` : ""}</div>`;
}
/** One fact: its number, what it says, the page it was read on and when, and the scenes that use it. */
function mwFactCard(id, k, f, doc) {
  const old = f?.expires && f.expires < new Date().toISOString().slice(0, 10), rep = (EX.res?.repeats?.facts || []).find((x) => x.id === id), whole = Array.isArray(doc?.facts) && doc.facts.includes(id), src = f?.source;
  const scenes = (doc?.scenes || []).map((s, i) => (Array.isArray(s?.facts) && s.facts.includes(id) ? i + 1 : 0)).filter(Boolean);
  return `<article class="mw-factc ${!f || old ? "bad" : ""}"><b class="n" title="${esc(id)}">${k + 1}</b><div><p lang="ja">${f ? esc(f.ja || f.en) : EXE.facts?.available ? esc(tr("exe.factunknown")) : esc(id)}</p>${f?.ja && f.en && lang !== "ja" ? `<p class="en">${esc(f.en)}</p>` : ""}${old ? `<p class="badline">${ico("alert", "sm")} ${esc(tr("exe.expired", { d: f.expires }))}</p>` : ""}
    <p class="from">${src?.url ? `<a href="${escUrl(src.url)}" target="_blank" rel="noopener" title="${esc(src.title || src.url)}">${ico("globe", "sm")}${esc(src.publisher || src.title || src.url)} ↗</a>` : src ? `<span>${esc(src.publisher || src.title || "")}</span>` : ""}${src?.read ? `<span title="${esc(tr("mw.sc.read", { d: src.read }))}">${ico("cal", "sm")}${esc(src.read)}</span>` : ""}${whole ? `<span>${ico("film", "sm")}${esc(tr("exe.fx.whole"))}</span>` : ""}${scenes.map((n) => `<button type="button" data-exgo="${n - 1}" data-kind="quiet" aria-label="${esc(tr("mw.sc.scenes", { n }))}">${n}</button>`).join("")}${rep ? `<span class="again">${ico("loop", "sm")}${esc(tr("exe.fx.used", { n: rep.count }))}</span>` : ""}</p></div></article>`;
}
/** The picture a post goes out with, beside its text. */
const mwScCover = (title) => { const c = shCover(EX.sel, 300); return `<span class="mw-pv">${c ? vzImg(c) : mkPaper(title || "")}<i>${ico("play")}</i></span>`; };
/** How much of a network's room a text takes. */
const mwCount = (n, max) => `<span class="mw-cnt ${n > max ? "over" : ""}" title="${n} / ${max}"><i style="width:${Math.min(100, (100 * n) / max)}%"></i><b>${n} / ${max}</b></span>`;
