/* ---------- Ask, then answer, and three openings (28 Dec 2026, docs/gtm/plan-gtm.md) ----------
   1. A reel can end on a question with a one-word answer; a later reel answers it (GET/POST /api/asks, py/studio/asking.py).
      Make › Words › Questions holds the approved questions and what is still owed; in Review a reel takes one or answers one.
      Off until chosen: per reel here, per run with the switch in Make (autoAsks).
   2. Three openings of one reel, side by side in Review (/api/openings, py/studio/openings.py). One press uses one; the
      three go along as a zip for YouTube's own test. What YouTube says about it comes with its date from the server.
   Both fill their own place in Review ([data-aqslot], [data-o3slot]). Keys aq.* and o3.*, styles css/35-asks.css. */
Object.assign(I18N.en, {
  "ly_w.t.questions": "Questions", "aq.make": "Ask, then answer", "aq.maketip": "Each new reel answers a question that waits, when its footage shows the answer, and ends on a new one.",
  "aq.why": "A reel ends on a short question. A later reel shows the answer. People who want to know come back.",
  "aq.owed": "Waiting for an answer", "aq.none": "No question yet", "aq.nonesub": "Write one that your own footage can answer in one word.", "aq.asked": "Asked in", "aq.answered": "Answered in",
  "aq.find": "Find a reel that shows it", "aq.finding": "Looking at the reels…", "aq.nofind": "No reel in Review shows it yet. Film it, then make a reel.", "aq.makekey": "Make a reel",
  "aq.use": "Answer with this", "aq.add": "Add a question", "aq.q": "Question", "aq.a": "Answer, one word", "aq.series": "Series name", "aq.shows": "What the picture shows then, in English",
  "aq.showswhy": "The answer only goes over a shot that shows this. Example: a mountain in clear weather.", "aq.showsph": "a mountain in clear weather", "aq.second": "In a second language", "aq.free": "Free", "aq.wait": "Suggested",
  "aq.end": "End on a question", "aq.on": "Asks", "aq.ans": "Answers", "aq.pick": "Choose…", "aq.gask": "Ask", "aq.gans": "Answer", "aq.go": "Use it, make it again", "aq.off": "Take it off",
  "aq.made": "{s} is being made again.", "aq.anyway": "I looked: a shot shows it", "aq.saved": "Saved.",
  "o3.job": "Three openings", "o3.go": "Compare three openings", "o3.why": "Three files that differ only in the first shot or the headline. You choose the one that is posted.", "o3.again": "Make them again", "o3.stale": "The reel changed since these were made.",
  "o3.same": "As it is", "o3.shot": "Other first shot", "o3.words": "Other headline", "o3.play": "Play all three", "o3.use": "Use this one", "o3.uselock": "Use and approve this one", "o3.has": "The reel has this one", "o3.zip": "Download all three",
  "o3.yt": "YouTube: a test of up to three cuts of one video, {s} (read {d})", "o3.soon": "coming soon", "o3.made": "The reel is being made again with this opening.", "o3.redo": "The reel is changing to this opening. Its bookings follow.",
});
Object.assign(I18N.ja, {
  "ly_w.t.questions": "問い", "aq.make": "問いと答えでつなぐ", "aq.maketip": "新しいリールが、待っている問いに答え（素材に答えが映っているとき）、最後に次の問いを出します。",
  "aq.why": "リールの最後に短い問いを出し、次のリールで答えを見せます。答えが気になる人が、また見に来ます。",
  "aq.owed": "答えを待っている問い", "aq.none": "問いはまだありません", "aq.nonesub": "自分の素材が一言で答えられる問いを書いてください。", "aq.asked": "問い", "aq.answered": "答え",
  "aq.find": "答えが映るリールを探す", "aq.finding": "リールを調べています…", "aq.nofind": "答えが映るリールは、まだ確認待ちにありません。撮影してからリールを作ってください。", "aq.makekey": "リールを作る",
  "aq.use": "これで答える", "aq.add": "問いを追加", "aq.q": "問い", "aq.a": "答え（一言）", "aq.series": "シリーズ名", "aq.shows": "答えのとき何が映るか（英語で）",
  "aq.showswhy": "答えは、これが映っている場面にだけ重ねます。例：a mountain in clear weather（晴れた日の山）", "aq.showsph": "a mountain in clear weather", "aq.second": "2つ目の言語", "aq.free": "未使用", "aq.wait": "提案",
  "aq.end": "問いで終わる", "aq.on": "問い", "aq.ans": "答え", "aq.pick": "選ぶ…", "aq.gask": "問いを出す", "aq.gans": "答える", "aq.go": "使って作り直す", "aq.off": "外す",
  "aq.made": "{s}を作り直しています。", "aq.anyway": "確認した：答えが映っている", "aq.saved": "保存しました。",
  "o3.job": "3つの出だし", "o3.go": "出だしを3つ比べる", "o3.why": "最初の映像か見出しだけが違う動画を3本作ります。投稿する1本はあなたが選びます。", "o3.again": "3本を作り直す", "o3.stale": "3本を作ったあとに、リールが変わりました。",
  "o3.same": "今のまま", "o3.shot": "別の最初の映像", "o3.words": "別の見出し", "o3.play": "3本を同時に再生", "o3.use": "これを使う", "o3.uselock": "これを使って承認", "o3.has": "今のリールの出だし", "o3.zip": "3本をダウンロード",
  "o3.yt": "YouTube：1本の動画につき3つまでの編集を比べるテスト、{s}（{d}に確認）", "o3.soon": "近日公開", "o3.made": "この出だしでリールを作り直しています。", "o3.redo": "この出だしに切り替えています。予約もこちらに変わります。",
});

/* ---- Questions ---- */
var autoAsks = false;  // Make: each new reel of the run answers one question and asks the next (js/03-loop-reels.js, 17-footage.js)
let aqView = null, aqAsking = false, aqFormOpen = false, aqBusy = "", aqErr = {}, aqFound = {};
const aqFlat = (t) => String(t || "").replace(/\n/g, "");
const aqWho = (slug) => `<a href="#/reel/${esc(slug)}" lang="ja">${esc(reelName(slug))}</a>`;
function aqLoad(fresh = false) {
  if ((aqView && !fresh) || aqAsking) return;
  aqAsking = true;
  api("/api/asks").then((v) => { aqView = v; }).catch((e) => { aqView = aqView || { questions: [], ledger: [], error: e.message }; })
    .finally(() => { aqAsking = false; if (page === "words" && wTab === "questions") renderHome(true); aqFill(); });
}
function aqTabHtml() {
  aqLoad();
  if (!aqView) return loadingHtml(tr("ly_w.t.questions"));
  const owed = aqView.ledger.filter((r) => r.state === "owed" || r.state === "open"), qs = aqView.questions.filter((q) => q.status !== "retired"), byId = Object.fromEntries(aqView.ledger.map((r) => [r.id, r]));
  const field = (name, label, max, extra = "") => `<label><span>${label}</span><input name="${name}" maxlength="${max}" ${extra}></label>`;
  const form = aqFormOpen || !qs.length ? `<form class="aq-form" data-aqform="1">
      <label class="wide">${esc(tr("aq.q"))}<textarea name="ja" rows="2" maxlength="80" required></textarea></label>
      ${field("answerJa", esc(tr("aq.a")), 24, "required")}${field("seriesJa", esc(tr("aq.series")), 40, "required")}
      ${field("shows", `${esc(tr("aq.shows"))} ${why("aq.showswhy")}`, 120, `required placeholder="${esc(tr("aq.showsph"))}"`)}
      <details class="wide"><summary>${esc(tr("aq.second"))}</summary><div class="aq-form">${field("en", esc(tr("aq.q")), 120)}${field("answerEn", esc(tr("aq.a")), 24)}${field("seriesEn", esc(tr("aq.series")), 60)}</div></details>
      ${aqErr.form ? `<p class="warnline wide" role="alert">${ico("alert", "sm")} ${esc(aqErr.form)}</p>` : ""}
      <div class="row wide"><button class="primary" type="submit" ${aqBusy ? "disabled" : ""} data-kind="do">${ico("check", "sm")}${esc(tr("w.save"))}</button>${qs.length ? `<button type="button" data-aqopen="1" data-kind="quiet">${esc(tr("w.cancel"))}</button>` : ""}</div></form>` : "";
  const owedRow = (r) => {
    const f = aqFound[r.slug];
    return `<li><div><b lang="ja">${esc(aqFlat(r.ja))}</b><span class="meta">${esc(tr("aq.asked"))}: ${aqWho(r.slug)}</span></div>
      ${f === "asking" ? `<span class="meta"><span class="spin sm"></span> ${esc(tr("aq.finding"))}</span>` : !f ? `<button data-aqfind="${esc(r.slug)}" data-kind="open">${ico("search", "sm")}${esc(tr("aq.find"))}</button>`
        : f.length ? `<div class="aq-can">${f.map((x) => `<span>${aqWho(x.slug)}<button class="mini" data-aquse="${esc(x.slug)}" data-of="${esc(r.slug)}" ${aqBusy ? "disabled" : ""} data-kind="make">${esc(tr("aq.use"))}</button></span>`).join("")}</div>`
        : `<div class="aq-can"><span class="meta">${esc(tr("aq.nofind"))}</span><button data-openmaker="1" data-kind="make">${ico("clapper", "sm")}${esc(tr("aq.makekey"))}</button></div>`}${aqErr[r.slug] ? `<p class="warnline" role="alert">${esc(aqErr[r.slug])}</p>` : ""}</li>`;
  };
  const row = (q) => {
    const L = byId[q.id] && byId[q.id].state !== "closed" ? byId[q.id] : null;
    return `<tr><td><div class="wja">${esc(q.ja)}</div><div class="meta">${esc(q.en || "")}</div></td><td><b lang="ja">${esc(q.answerJa)}</b> <span class="meta">${esc(q.answerEn || "")}</span></td><td>${esc(q.seriesJa)}</td>
      <td class="meta">${L ? `${esc(tr("aq.asked"))}: ${aqWho(L.slug)}${L.answer ? `<br>${esc(tr("aq.answered"))}: ${aqWho(L.answer)}` : ""}` : esc(tr(q.status === "approved" ? "aq.free" : "aq.wait"))}</td>
      <td>${q.status === "suggested" ? `<button class="primary" data-aqst="approved" data-id="${esc(q.id)}" data-kind="do">${ico("check", "sm")}${esc(tr("w.approve"))}</button> <button data-aqst="retired" data-id="${esc(q.id)}" data-kind="drop">${esc(tr("w.reject"))}</button>` : L ? "" : `<button class="linkbtn" data-aqst="retired" data-id="${esc(q.id)}">${esc(tr("w.retire"))}</button>`}</td></tr>`;
  };
  return `${aqView.error ? `<div class="accerr" role="alert">${ico("alert", "sm")}<span>${esc(aqView.error)}</span></div>` : ""}
    ${owed.length ? `<section class="panel"><h3>${ico("hourglass")} ${esc(tr("aq.owed"))}</h3><ul class="aq-owed">${owed.map(owedRow).join("")}</ul></section>` : ""}
    <section class="panel"><div class="row"><h3>${ico("chat")} ${esc(tr(qs.length ? "ly_w.t.questions" : "aq.none"))}${why("aq.why")}</h3><span class="grow"></span>${qs.length && !aqFormOpen ? `<button class="primary" data-aqopen="1" data-kind="do">${ico("plus", "sm")}${esc(tr("aq.add"))}</button>` : ""}</div>
      ${qs.length ? "" : `<p>${esc(tr("aq.nonesub"))}</p>`}${form}
      ${qs.length ? `<div class="tablewrap"><table class="wtable ly-table aq-table"><thead><tr><th>${esc(tr("aq.q"))}</th><th>${esc(tr("aq.a"))}</th><th>${esc(tr("aq.series"))}</th><th>${esc(tr("w.usedh"))}</th><th></th></tr></thead><tbody>${qs.map(row).join("")}</tbody></table></div>` : ""}</section>`;
}
/* In Review: what this reel asks or answers, or one list to choose from. */
const aqMay = (r) => !r.house && vxType(r) === "reel" && r.status !== "approved";
function aqInner(r) {
  const has = (what, text) => `<span class="aq-has"><b>${esc(tr(what === "ask" ? "aq.on" : "aq.ans"))}</b><span lang="ja">${esc(aqFlat(text))}</span><button type="button" class="linkbtn" data-aqoff="${what}" data-slug="${esc(r.slug)}" ${aqBusy ? "disabled" : ""}>${esc(tr("aq.off"))}</button></span>`;
  const err = aqErr[r.slug], set = `${r.answer ? has("answer", r.answer) : ""}${r.ask ? has("ask", r.ask) : ""}`;
  const free = r.ask || !aqView ? [] : aqView.questions.filter((q) => q.status === "approved" && !q.in);
  const wait = r.answer || !aqView ? [] : aqView.ledger.filter((x) => ["open", "owed"].includes(x.state) && x.slug !== r.slug);
  const opts = (label, list) => (list.length ? `<optgroup label="${esc(tr(label))}">${list.map(([v, t]) => `<option value="${esc(v)}">${esc(t)}</option>`).join("")}</optgroup>` : "");
  const pick = free.length || wait.length ? `<select data-aqpick="${esc(r.slug)}" aria-label="${esc(tr("aq.end"))}"><option value="">${esc(tr("aq.pick"))}</option>${opts("aq.gans", wait.map((x) => ["answer:" + x.slug, aqFlat(x.ja)]))}${opts("aq.gask", free.map((q) => ["ask:" + q.id, aqFlat(q.ja)]))}</select><button type="button" class="mini" data-aqgo="${esc(r.slug)}" ${aqBusy ? "disabled" : ""} data-kind="make">${aqBusy === r.slug ? `<span class="spin sm"></span>` : ico("clapper", "sm")}${esc(tr("aq.go"))}</button>`
    : aqView && !set ? `<a class="btn mini" href="#/words/questions" data-kind="open">${ico("plus", "sm")}${esc(tr("aq.add"))}</a>` : "";
  return `<details class="aq-box"${set || err || aqOpen === r.slug ? " open" : ""} data-aqbox="${esc(r.slug)}"><summary>${ico("chat", "sm")}${esc(tr("aq.end"))} ${why("aq.why")}</summary><div class="aq-row">${set}${pick}</div>
    ${err ? `<div class="aq-row"><p class="warnline" role="alert">${ico("alert", "sm")} ${esc(err.text)}</p>${err.of ? `<button type="button" class="mini" data-aqanyway="${esc(err.of)}" data-slug="${esc(r.slug)}" data-kind="make">${esc(tr("aq.anyway"))}</button>` : ""}</div>` : ""}</details>`;
}
let aqOpen = "";
const aqHtml = (r) => (aqMay(r) ? (aqLoad(), `<div data-aqslot="${esc(r.slug)}">${aqInner(r)}</div>`) : "");
function aqFill() { document.querySelectorAll("[data-aqslot]").forEach((el) => { const r = overview.reels.find((x) => x.slug === el.dataset.aqslot); if (r) el.innerHTML = aqInner(r); }); }
async function aqReel(slug, what) {
  aqBusy = slug; delete aqErr[slug]; if (what.answer) delete aqErr[what.answer]; renderHome(true);
  try { await post("/api/asks/reel", { slug, ...what, render: true }); aqFound = {}; toast(`${ico("clapper", "sm")} ${esc(tr("aq.made", { s: reelName(slug) }))}`, 6000); await loadOverview(); }
  catch (e) { aqErr[slug] = { text: e.message, of: what.answer && !what.anyway && /no shot/.test(e.message) ? what.answer : "" }; if (what.answer) aqErr[what.answer] = e.message; }
  aqBusy = ""; aqLoad(true); renderHome(true);
}
document.addEventListener("toggle", (e) => { const s = e.target.dataset?.aqbox; if (s) aqOpen = e.target.open ? s : aqOpen === s ? "" : aqOpen; }, true);
document.addEventListener("submit", async (e) => {
  const f = e.target.closest?.("[data-aqform]"); if (!f) return;
  e.preventDefault();
  const kept = Object.fromEntries(new FormData(f)), open = f.querySelector("details")?.open;
  aqBusy = "form"; delete aqErr.form;
  try { await post("/api/asks", { action: "save", ...kept }); aqFormOpen = false; toast(`${ico("check", "sm")} ${esc(tr("aq.saved"))}`, 4000); aqLoad(true); }
  catch (err) { aqErr.form = err.message; }
  aqBusy = ""; renderHome(true);
  if (aqErr.form) { const g = document.querySelector("[data-aqform]"); for (const [k, v] of Object.entries(kept)) if (g?.elements[k]) g.elements[k].value = v; const d = g?.querySelector("details"); if (d) d.open = open; }  // what was typed stays
});

/* ---- Three openings ---- */
const o3 = {}, o3Drawn = {};  // slug -> the server's answer; what stands on the page now
let o3Timer = null, o3Busy = "";
function o3Load(slug, fresh = false) {
  if (o3[slug] && !fresh) return;
  o3[slug] ||= { wait: true };
  api("/api/openings?slug=" + encodeURIComponent(slug)).then((v) => { o3[slug] = v; o3Fill(slug); if (["queued", "running"].includes(v.job?.status)) o3Again(slug); }).catch((e) => { o3[slug] = { error: e.message, items: [] }; o3Fill(slug); });
}
function o3Again(slug) { clearTimeout(o3Timer); o3Timer = setTimeout(() => { if (document.querySelector(`[data-o3slot="${CSS.escape(slug)}"]`)) o3Load(slug, true); }, 3000); }  // only while it is on the page
function o3Inner(slug) {
  const v = o3[slug];
  if (!v || v.wait) return "";
  const j = v.job || {}, on = ["queued", "running"].includes(j.status), many = v.items?.length === 3;
  if (v.cannot && !many) return "";
  const key = (label, cls = "mini") => `<button type="button" class="${cls}" data-o3go="${esc(slug)}" ${o3Busy ? "disabled" : ""} data-kind="make">${ico("layers", "sm")}${esc(tr(label))}</button>`;
  const busy = on ? `<span class="meta" role="status"><span class="spin sm"></span> ${esc(jobLabel(j.label))} ${j.pct ? `${j.pct}%` : ""}</span>` : "";
  const err = v.error || (j.status === "error" ? (j.cause ? j.cause[lang === "ja" ? 1 : 0] : String((j.lines || []).slice(-1)[0] || "").replace(/^\w+Error: /, "")) : "");
  const fail = err && !on ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(err)}</p>` : "";
  if (!many) return `<div class="o3-row">${on ? busy : `${key("o3.go")}${why("o3.why")}`}</div>${fail}`;
  const src = (i, kind) => `/api/versions/file?slug=${encodeURIComponent(slug)}&n=${i.n}&kind=${kind}`;
  const one = (i) => `<figure class="o3-one${i.current ? " on" : ""}"><video src="${src(i, "master")}" poster="${src(i, "hook")}" preload="none" muted playsinline controls aria-label="${esc(`${i.letter}: ${aqFlat(i.ja)}`)}"></video>
      <figcaption><b>${esc(i.letter)}</b> ${esc(i.changes.length ? i.changes.map((c) => tr("o3." + c)).join(" + ") : tr("o3.same"))}<span lang="ja">${esc(aqFlat(i.ja))}</span>
      ${i.current ? `<span class="okline">${ico("check", "sm")}${esc(tr("o3.has"))}</span>` : `<button type="button" class="mini" data-o3use="${i.n}" data-slug="${esc(slug)}" ${o3Busy || v.stale || on ? "disabled" : ""} data-kind="do">${esc(tr(v.locked ? "o3.uselock" : "o3.use"))}</button>`}</figcaption></figure>`;
  return `<section class="o3"><div class="o3-row"><button type="button" class="mini" data-o3play="1" data-kind="open">${ico("play", "sm")}${esc(tr("o3.play"))}</button><a class="btn mini" href="/api/openings/zip?slug=${encodeURIComponent(slug)}" download data-kind="open">${ico("download", "sm")}${esc(tr("o3.zip"))}</a>${whyText(`${tr("o3.why")} ${tr("o3.yt", { s: v.youtube.status === "coming soon" ? tr("o3.soon") : v.youtube.status, d: v.youtube.read })}`)}<span class="grow"></span>${on ? busy : v.cannot ? "" : key("o3.again", v.stale ? "mini primary" : "linkbtn")}</div>
    ${v.stale ? `<p class="warnline">${ico("alert", "sm")} ${esc(tr("o3.stale"))}</p>` : ""}${fail}<div class="o3-three">${v.items.map(one).join("")}</div></section>`;
}
const o3Html = (r) => { if (r.house || vxType(r) !== "reel" || !r.rendered) return ""; o3Load(r.slug); return `<div data-o3slot="${esc(r.slug)}">${o3Drawn[r.slug] = o3Inner(r.slug)}</div>`; };
/* Drawn again only when something changed: the three may be playing. */
function o3Fill(slug) { const now = o3Inner(slug); document.querySelectorAll("[data-o3slot]").forEach((el) => { if (el.dataset.o3slot === slug && (o3Drawn[slug] !== now || !el.innerHTML)) el.innerHTML = now; }); o3Drawn[slug] = now; }
async function o3Do(slug, path, body, said) {
  o3Busy = slug; o3Fill(slug);
  try { await post(path, body); if (said) { toast(`${ico("clapper", "sm")} ${esc(tr(said))}`, 7000); await loadOverview(); } }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 10000); }
  o3Busy = ""; o3Load(slug, true); if (said) renderHome(true);
}
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-aqopen],[data-aqst],[data-aqfind],[data-aquse],[data-aqgo],[data-aqoff],[data-aqanyway],[data-o3go],[data-o3use],[data-o3play]"); if (!t) return;
  const d = t.dataset;
  if (d.aqopen) { aqFormOpen = !aqFormOpen; delete aqErr.form; return renderHome(true); }
  if (d.aqst) { try { await post("/api/asks", { action: "status", id: d.id, status: d.aqst }); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); } return aqLoad(true); }
  if (d.aqfind) {
    aqFound[d.aqfind] = "asking"; renderHome(true);
    try { aqFound[d.aqfind] = (await api("/api/asks?could=" + encodeURIComponent(d.aqfind))).reels; } catch (err) { delete aqFound[d.aqfind]; aqErr[d.aqfind] = err.message; }
    return renderHome(true);
  }
  if (d.aquse) return aqReel(d.aquse, { answer: d.of });
  if (d.aqoff) return aqReel(d.slug, { off: d.aqoff });
  if (d.aqanyway) return aqReel(d.slug, { answer: d.aqanyway, anyway: true });
  if (d.aqgo) { const [k, v] = (document.querySelector(`[data-aqpick="${CSS.escape(d.aqgo)}"]`)?.value || "").split(/:(.*)/); return v ? aqReel(d.aqgo, { [k]: v }) : document.querySelector(`[data-aqpick="${CSS.escape(d.aqgo)}"]`)?.focus(); }
  if (d.o3go) return o3Do(d.o3go, "/api/openings", { slug: d.o3go });
  if (d.o3use) return o3Do(d.slug, "/api/openings/pick", { slug: d.slug, n: Number(d.o3use) }, o3[d.slug]?.locked ? "o3.redo" : "o3.made");
  const all = [...t.closest(".o3").querySelectorAll("video")];  // together, from the first frame
  all.forEach((v) => { v.currentTime = 0; v.play().catch(() => {}); });
});
