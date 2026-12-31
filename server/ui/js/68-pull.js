/* ---------- Will people stay, and press? (29 Dec 2026, py/studio/pull.py) ----------
   1. A new script starts from a question: a recipe, five short lines, one press (GET /api/pulls, POST /api/pulls/script).
      The questions people asked stand beside it; one that a video answers already says so.
   2. Above the storyboard, up to twelve marks say whether people have a reason to stay and one thing to press. A mark that
      needs a look opens its scene. They advise; Save works either way.
   3. In Review a reel's headline has the same two marks beside the first second (js/62-share.js).
   The words of the marks and the recipes are in shared/pulls.json, in both languages. Keys pl.*, styles css/39-pull.css. */
Object.assign(I18N.en, {
  "pl.t": "Start from a question", "pl.sub": "Five short lines, and the script is written.", "pl.empty": "Start with a blank script", "pl.go": "Write the script", "pl.busy": "Looking for a clip that moves…",
  "pl.asked": "What people ask", "pl.asknone": "Write down what people ask you: at the counter, on the phone, by message.", "pl.add": "Add", "pl.addph": "What did somebody ask?", "pl.used": "Has a video", "pl.off": "Take it off",
  "pl.from.comment": "Comment", "pl.from.you": "You", "pl.from.answers": "Your answers", "pl.look": "What should the first picture show?", "pl.lookwhy": "The studio looks for a moving clip of it in your footage. Leave it empty to search with the question.",
  "pl.lookph": "steam over a cup", "pl.need": "Write the first line, and the rest can follow.", "pl.why": "Ask what people really ask, answer at once, then give the reason that surprises. People pass on what is useful or surprising. No recipe can promise views.",
  "pl.strip": "Will people stay and press?", "pl.stripwhy": "Up to twelve things that give people a reason to stay and one thing to do. Press a mark to go to its scene. This is advice: you can save as it is.",
  "pl.m.hook": "Hook", "pl.m.short": "Short", "pl.m.moves": "Moves", "pl.m.flat": "Pictures", "pl.m.shown": "Shown", "pl.m.whole": "Whole screen", "pl.m.own": "One of a kind", "pl.m.answer": "Answer", "pl.m.why": "Reason", "pl.m.brand": "Name last", "pl.m.press": "Next step", "pl.m.fresh": "Different", "pl.src": "Source: {s}",
  "pl.r.hookok": "A headline that makes you curious", "pl.r.hooklook": "The headline only states something", "pl.r.freshok": "Opens differently", "pl.r.freshlook": "Opens like your last ones",
});
Object.assign(I18N.ja, {
  "pl.t": "質問から始める", "pl.sub": "短い文を5つ書くと、台本ができます。", "pl.empty": "白紙から始める", "pl.go": "台本を作る", "pl.busy": "動きのあるクリップを探しています…",
  "pl.asked": "よく聞かれること", "pl.asknone": "お店や電話、メッセージで聞かれたことを書きとめておきましょう。", "pl.add": "追加", "pl.addph": "どんなことを聞かれましたか？", "pl.used": "動画あり", "pl.off": "外す",
  "pl.from.comment": "コメント", "pl.from.you": "自分", "pl.from.answers": "あなたの答え", "pl.look": "最初の画面に映したいもの", "pl.lookwhy": "素材の中から、それが動いて映っているクリップを探します。空のままなら、質問の言葉で探します。",
  "pl.lookph": "カップから立つ湯気", "pl.need": "まず1行目を書いてください。残りはあとでも書けます。", "pl.why": "よく聞かれることを聞き、すぐに答え、「へえ」と思う理由を話します。役に立つ話や意外な話は、人に伝わりやすくなります。再生数を約束する型はありません。",
  "pl.strip": "続きを見て、動いてもらえる？", "pl.stripwhy": "見続ける理由と、次にすることがあるかを最大12の点で見ます。印を押すと、その場面が開きます。助言なので、このまま保存もできます。",
  "pl.m.hook": "引き", "pl.m.short": "短さ", "pl.m.moves": "動き", "pl.m.flat": "映像", "pl.m.shown": "絵で伝える", "pl.m.whole": "画面が全部見える", "pl.m.own": "ほかと違う作り", "pl.m.answer": "答え", "pl.m.why": "理由", "pl.m.brand": "名前は最後", "pl.m.press": "次の一歩", "pl.m.fresh": "いつもと違う", "pl.src": "出典：{s}",
  "pl.r.hookok": "続きが気になる見出し", "pl.r.hooklook": "見出しが説明だけ", "pl.r.freshok": "いつもと違う始まり方", "pl.r.freshlook": "最近のリールと同じ始まり方",
});

const PL = { view: null, asking: false, recipe: "question", f: {}, look: "", q: "", busy: "", err: "", open: "" };
const plLang = () => (lang === "ja" ? "ja" : "en");
const plIn = (w) => String(w?.[plLang()] || w?.en || "");
function plLoad(fresh = false) {
  if ((PL.view && PL.lang === plLang() && !fresh) || PL.asking) return;
  PL.asking = true;
  api(`/api/pulls?lang=${plLang()}`).then((v) => { PL.view = v; PL.lang = plLang(); }).catch((e) => { PL.view = PL.view || { recipes: [], marks: {}, questions: [], error: e.message }; PL.lang = plLang(); })
    .finally(() => { PL.asking = false; if (page === "explainer" && atHome()) renderHome(true); });
}
/** The panel a new script opens with. */
function plStartHtml() {
  plLoad();
  if (!PL.view) return loadingHtml(tr("pl.t"));
  const v = PL.view, group = lsGroup(), cards = v.recipes.filter((x) => lsGroupOf(x) === group), r = cards.find((x) => x.id === PL.recipe) || cards[0];
  if (r) PL.recipe = r.id;  // another tab was opened by its address
  if (!r && group !== "picture") return `<div class="empty"><b>${ico("alert", "sm")} ${esc(v.error || "?")}</b><button type="button" data-plretry="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("sys.retry"))}</button></div>`;
  const field = ([k, f]) => `<label for="pl-${k}"><span>${esc(plIn(f.label))}</span><input id="pl-${k}" data-plf="${k}" maxlength="120" value="${esc(PL.f[k] || "")}" placeholder="${esc(plIn(f.hint))}" autocomplete="off"></label>`;
  const row = (q, i) => `<li class="${q.used ? "used" : ""}"><button type="button" data-plq="${i}" title="${esc(q.answer || q.q)}"><b>${esc(q.q)}</b><span class="meta">${esc(q.used ? tr("pl.used") : tr(`pl.from.${q.from}`))}</span></button>${q.from === "you" ? `<button type="button" class="icon" data-pldrop="${i}" title="${esc(tr("pl.off"))}" aria-label="${esc(tr("pl.off"))}" data-kind="drop">${ico("x", "sm")}</button>` : ""}</li>`;
  return `<div class="pl-start"><div class="pl-head"><h2>${esc(plIn(lsGroups().find((g) => g.id === group)?.name) || tr("pl.t"))} ${group === "ask" ? why("pl.why") : ""}</h2><p class="meta">${esc(tr(group === "ask" ? "pl.sub" : `ls.lead.${group}`))}</p><a class="btn" href="#/explainer" data-kind="open">${ico("grid", "sm")}${esc(tr("wl.back"))}</a>${ffPickHtml()}<button type="button" data-plblank="1" data-kind="open">${ico("type", "sm")}${esc(tr("pl.empty"))}</button></div>
    ${lsTabsHtml(group)}${group === "picture" ? `${tkIdeasHtml()}</div>` : `<div class="pl-recipes${cards.length === 8 ? " eight" : ""}" role="radiogroup" aria-label="${esc(tr("pl.t"))}">${cards.map((x) => `<button type="button" role="radio" aria-checked="${x.id === r.id}" class="${x.id === r.id ? "on" : ""}" data-plr="${x.id}">${ico(x.icon || "info")}<b>${esc(plIn(x.name))}</b><span>${esc(plIn(x.about))}</span></button>`).join("")}</div>
    ${group === "ask" ? "" : `${lsFormHtml(r)}</div>`}${group !== "ask" ? "" : `<div class="pl-two"><form class="pl-form" data-plform="1">${Object.entries(r.fields).map(field).join("")}
        <label for="pl-look"><span>${esc(tr("pl.look"))} ${why("pl.lookwhy")}</span><input id="pl-look" data-pllook maxlength="160" value="${esc(PL.look)}" placeholder="${esc(tr("pl.lookph"))}" autocomplete="off"></label>
        ${PL.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(PL.err)}</p>` : ""}
        <button type="submit" class="primary" ${PL.busy ? "disabled" : ""} data-kind="make">${PL.busy === "go" ? `<span class="spin sm"></span>${esc(tr("pl.busy"))}` : `${ico("clapper", "sm")}${esc(tr("pl.go"))}`}</button></form>
      <aside class="pl-asked" aria-label="${esc(tr("pl.asked"))}"><h3>${esc(tr("pl.asked"))}</h3>
        <form class="row-tight" data-pladd="1"><input id="pl-new" data-plnew maxlength="120" value="${esc(PL.q)}" placeholder="${esc(tr("pl.addph"))}" aria-label="${esc(tr("pl.addph"))}" autocomplete="off"><button type="submit" ${PL.busy ? "disabled" : ""} data-kind="do">${ico("plus", "sm")}${esc(tr("pl.add"))}</button></form>
        ${v.questions.length ? `<ul>${v.questions.map(row).join("")}</ul>` : `<p class="meta">${esc(tr("pl.asknone"))}</p>`}</aside></div>${ffAddHtml()}${exAddHtml()}</div>`}`}`;
}
/** The marks above the storyboard; the one that is open says what it means and where that comes from. */
function plStripHtml() {
  plLoad();
  const parts = EX.res?.pull?.parts || [], marks = PL.view?.marks || {};
  if (!parts.length) return `<div class="pl-strip" id="plStrip" hidden></div>`;
  const good = parts.filter((p) => p.verdict === "ok").length, open = parts.find((p) => p.id === PL.open), m = open && marks[open.id];
  const said = m ? plIn(open.verdict === "ok" ? m.ok : m.look).replace("{n}", open.n ?? "") : "";
  return `<div class="pl-strip" id="plStrip"><div class="pl-bar"><b>${esc(tr("pl.strip"))}</b>${why("pl.stripwhy")}<span class="pl-n">${good}/${parts.length}</span>
      <div class="pl-marks">${parts.map((p) => `<button type="button" class="${p.verdict}${p.id === PL.open ? " on" : ""}" data-plm="${p.id}" aria-expanded="${p.id === PL.open}">${ico(p.verdict === "ok" ? "check" : "alert", "sm")}${esc(tr(`pl.m.${p.id}`))}</button>`).join("")}</div></div>
    ${m ? `<p class="pl-say ${open.verdict}"><b>${esc(said)}</b> ${esc(plIn(m.why))}${m.source ? ` <span class="meta">${m.source.url ? `<a href="${escUrl(m.source.url)}" target="_blank" rel="noopener">${esc(tr("pl.src", { s: m.source.name }))} ↗</a>` : esc(tr("pl.src", { s: m.source.name }))}</span>` : ""}</p>` : ""}</div>`;
}
/** A reel's headline in Review: its two marks (GET /api/opening, pull). */
function plReelMarks(parts) {
  return (parts || []).filter((p) => p.id === "hook" || p.verdict !== "ok").map((p) => {
    const good = p.verdict === "ok";
    return `<span class="op-m ${good ? "ok" : "look"}">${ico(good ? "check" : "alert", "sm")}${esc(tr(`pl.r.${p.id}${good ? "ok" : "look"}`))}${good ? "" : why("pl.why")}</span>`;
  }).join("");
}

document.addEventListener("input", (e) => {
  const t = e.target;
  if (t.matches?.("[data-plf]")) PL.f[t.dataset.plf] = t.value;
  else if (t.matches?.("[data-pllook]")) PL.look = t.value;
  else if (t.matches?.("[data-plnew]")) PL.q = t.value;
});
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-plr],[data-plq],[data-pldrop],[data-plblank],[data-plm],[data-plretry]");
  if (!t || page !== "explainer") return;
  const d = t.dataset;
  if (d.plretry) { PL.view = null; plLoad(true); renderHome(true); return; }
  if (d.plr) { PL.recipe = d.plr; PL.err = ""; renderHome(true); return; }
  if (d.plblank) { EX.start = false; renderHome(true); return; }
  if (d.plq != null) {
    const q = PL.view.questions[+d.plq];
    PL.f.question = q.q; if (q.answer && !PL.f.answer) PL.f.answer = q.answer.slice(0, 120);
    renderHome(true); document.getElementById(PL.f.answer ? "pl-why" : "pl-answer")?.focus(); return;
  }
  if (d.pldrop != null) { await plKeep(PL.view.questions[+d.pldrop].q, true); return; }
  const p = EX.res?.pull?.parts?.find((x) => x.id === d.plm);
  PL.open = PL.open === d.plm ? "" : d.plm;
  if (PL.open && p?.verdict !== "ok" && p?.scene != null) { EXE.scene = p.scene; EXE.view = ""; }
  renderHome(true);
});
async function plKeep(q, remove = false) {
  PL.busy = "keep"; PL.err = "";
  try { PL.view = await post("/api/pulls/question", { q, remove, lang: plLang() }); if (!remove) PL.q = ""; } catch (err) { PL.err = err.message; }
  PL.busy = ""; if (page === "explainer" && atHome()) renderHome(true);
}
document.addEventListener("submit", async (e) => {
  if (e.target.matches?.("[data-pladd]")) { e.preventDefault(); if (PL.q.trim() && !PL.busy) plKeep(PL.q.trim()); return; }
  if (!e.target.matches?.("[data-plform]")) return;
  e.preventDefault();
  if (PL.busy) return;
  if (!String(PL.f.question || "").trim() && !String(PL.f.answer || "").trim()) { PL.err = tr("pl.need"); renderHome(true); return; }
  PL.busy = "go"; PL.err = ""; renderHome(true);
  const at = EX.at;  // another script may be opened while the clip is looked for
  try {
    const v = await post("/api/pulls/script", { recipe: PL.recipe, fields: PL.f, look: PL.look, lang: plLang() });
    if (EX.sel === "new" && EX.at === at && EX.start) { EX.start = false; EX.res = null; EXE.scene = 0; EXE.view = "live"; EXE.tab = "board"; PL.f = {}; PL.look = ""; PL.open = ""; exCommit(v.script, false); }
  } catch (err) { PL.err = err.message; }
  PL.busy = ""; if (page === "explainer" && atHome()) renderHome(true);
});
