/* ---------- Footage › By subject (BL-247): the footage map ----------
   Every clip as a dot, placed by what it shows (py/studio/footmap.py: the search's CLIP embeddings laid out in 2D), so
   clips of the same kind of thing sit together. Coloured by how often each was used in reels (or by season), with each
   group named by its commonest tag, and "Film next": what is used up or missing. A dot opens a small card with the
   picture and a way to find the clip in the Library. GET /api/footage/map?over=. One screen: the map and a side list. */
var fmap = { v: null, busy: false, color: "use", group: null, dot: null, over: 3, eyes: null };  // var: 17-footage.js draws footMapHtml()
const FM_W = 1000, FM_H = 560, FM_PAD = 18;
async function fmLoad() {
  if (fmap.busy) return;
  fmap.busy = true;
  try { fmap.v = await api(`/api/footage/map?over=${fmap.over}`); } catch (e) { fmap.v = { error: e.message }; }
  try { fmap.eyes = await api("/api/eyes"); } catch { fmap.eyes = null; }
  fmap.busy = false;
  if (page === "footage" && footTabNow() === "map") renderHome(true);
  if (fmap.v?.reading) lookAgain("map", fmLoad);
}
/** The answer was the last one kept and a new one is being read (server/shared-reads.mjs lastAnswers): ask once more. */
function lookAgain(tab, load) { setTimeout(() => { if (page === "footage" && footTabNow() === tab && !document.hidden) load(); }, 10e3); }
const fmX = (x) => FM_PAD + x * (FM_W - 2 * FM_PAD), fmY = (y) => FM_PAD + y * (FM_H - 2 * FM_PAD);
/* "1886 photos and 299 videos in 12 groups · 1555 not used yet": the tab line and the heading say the same. */
const fmSum = (V) => tr("fm_m.sum", { p: V.points.filter((x) => x.kind === "photo").length, v: V.points.filter((x) => x.kind !== "photo").length,
  g: V.groups.length, f: V.points.filter((x) => x.use === "unused").length });
const fmLabel = (g) => (lang === "ja" ? g.labelJa || g.label : g.label);
function fmNext(f) {
  if (f.kind === "season") return tr("fm_m.n.season", { s: tr("fm_m.s." + f.season), n: f.n, t: f.total });
  if (f.kind === "worn") return tr("fm_m.n.worn", { g: lang === "ja" ? f.labelJa : f.label, f: f.fresh, n: f.n, o: f.over, a: f.at });
  return tr("fm_m.n.most", { g: lang === "ja" ? f.labelJa : f.label, n: f.n, o: f.over, a: f.at });
}
function footMapHtml() {
  if (!fmap.v) { fmLoad(); return `<section class="panel fm"><div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("fm_m.loading"))}</span></div></section>`; }
  const V = fmap.v;
  if (V.error) return `<section class="panel fm"><p class="meta warnline">${ico("alert", "sm")} ${esc(V.error)}</p><button data-fmreload="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("fm_m.retry"))}</button></section>`;
  if (!V.count) return `<section class="panel fm"><p>${esc(tr("fm_m.empty"))}</p></section>`;
  const cls = (p) => (fmap.color === "use" ? `u-${p.use}` : `s-${p.season || "none"}`);
  const dim = (p) => fmap.group !== null && p.group !== fmap.group;
  const dots = V.points.map((p) => `<circle class="fm-dot ${cls(p)}${dim(p) ? " dim" : ""}${fmap.dot === p.id ? " on" : ""}" cx="${fmX(p.x).toFixed(1)}" cy="${fmY(p.y).toFixed(1)}" r="${fmap.dot === p.id ? 7 : 4}" data-fmdot="${p.id}"><title>${esc(p.file)} · ${esc(tr("fm_m.uses", { n: p.uses }))}</title></circle>`).join("");
  const labels = V.groups.map((g) => `<text class="fm-lbl${fmap.group !== null && g.id !== fmap.group ? " dim" : ""}" x="${fmX(g.x).toFixed(1)}" y="${fmY(g.y).toFixed(1)}" text-anchor="middle">${esc(fmLabel(g))}</text>`).join("");
  const keyUse = [["unused", "fm_m.k.unused"], ["used", "fm_m.k.used"], ["over", "fm_m.k.over"]].map(([k, l]) => `<span class="fm-key"><i class="fm-sw u-${k}"></i>${esc(tr(l, { a: V.over }))} <b>${V.points.filter((p) => p.use === k).length}</b></span>`).join("");
  const keySeason = ["spring", "summer", "autumn", "winter"].map((s) => `<span class="fm-key"><i class="fm-sw s-${s}"></i>${esc(tr("fm_m.s." + s))} <b>${V.seasons[s] || 0}</b></span>`).join("");
  const P = fmap.dot !== null ? V.points.find((p) => p.id === fmap.dot) : null;
  const card = P ? `<div class="fm-card"><img src="${file(P.thumb)}" alt="" loading="lazy"><div><b>${esc(P.file)}</b>
      <span class="meta">${esc(P.uses ? tr("fm_m.uses", { n: P.uses }) : tr("fm_m.k.unused"))}${P.season ? " · " + esc(tr("fm_m.s." + P.season)) : ""}</span>
      <button data-fmfind="${esc(P.file)}" data-kind="open">${ico("search", "sm")}${esc(tr("fm_m.find"))}</button></div></div>` : `<p class="meta">${esc(tr("fm_m.pick"))}</p>`;
  const groups = [...V.groups].sort((a, b) => b.n - a.n).map((g) => `<li><button class="fm-g${fmap.group === g.id ? " on" : ""}" data-fmgroup="${g.id}" aria-pressed="${fmap.group === g.id}">
      <b>${esc(fmLabel(g))}</b><span class="meta">${esc(tr("fm_m.g", { n: g.n, f: g.fresh, o: g.over }))}</span></button></li>`).join("");
  return `<section class="panel fm">
    <div class="row"><h2>${ico("grid", "sm")} ${esc(tr("fm_m.h"))}${why("fm_m.why")}</h2><span class="meta">${esc(fmSum(V))}</span><span class="grow"></span>
      <div class="seg" role="radiogroup" aria-label="${esc(tr("fm_m.colour"))}">${[["use", "fm_m.byuse"], ["season", "fm_m.byseason"]].map(([k, l]) => `<button role="radio" aria-checked="${fmap.color === k}" class="${fmap.color === k ? "on" : ""}" data-fmcolor="${k}">${esc(tr(l))}</button>`).join("")}</div></div>
    ${eyesLine()}
    <div class="fm-body">
      <div class="fm-mapwrap"><svg class="fm-map" viewBox="0 0 ${FM_W} ${FM_H}" role="img" aria-label="${esc(tr("fm_m.aria", { n: V.count }))}">${dots}${labels}</svg>
        <div class="fm-keys">${fmap.color === "use" ? keyUse : keySeason}</div></div>
      <div class="fm-side">
        ${V.filmNext.length ? `<h3>${ico("camera", "sm")} ${esc(tr("fm_m.next"))}</h3><ul class="fm-next">${V.filmNext.map((f) => `<li>${esc(fmNext(f))}</li>`).join("")}</ul>` : ""}
        ${card}
        <h3>${esc(tr("fm_m.groups"))}${fmap.group !== null ? ` <button class="linkbtn" data-fmgroup="">${esc(tr("fm_m.all"))}</button>` : ""}</h3><ul class="fm-gl">${groups}</ul>
      </div>
    </div></section>`;
}
/* A closer look on the project's own vision model (py/studio/eyes.py, BL-246): one line, off by default, never paid. */
function eyesLine() {
  const E = fmap.eyes;
  if (!E) return "";
  if (!E.model) return `<p class="fm-eyes meta">${ico("eye", "sm")} ${esc(tr("fm_e.nomodel"))} <a href="#/keys/llm">${esc(tr("fm_e.setup"))} ›</a></p>`;
  if (!E.on) return `<p class="fm-eyes">${ico("eye", "sm")} ${esc(tr("fm_e.off", { m: E.model }))} <button data-eyeson="1" data-kind="do">${ico("check", "sm")}${esc(tr("fm_e.turnon"))}</button></p>`;
  return `<p class="fm-eyes">${ico("eye", "sm")} ${esc(tr("fm_e.on", { m: E.model, n: E.looked, l: E.left }))}${E.noAnswer ? ` <span class="meta">${esc(tr("fm_e.noans", { n: E.noAnswer }))}</span>` : ""}
    ${E.left ? `<button data-eyesrun="1" data-kind="ai">${ico("chat", "sm")}${esc(tr("fm_e.run", { n: Math.min(E.left, E.perRun) }))}</button>` : ""} <button class="linkbtn" data-eyesoff="1">${esc(tr("fm_e.turnoff"))}</button></p>`;
}
async function eyesSet(change) {
  try { fmap.eyes = await post("/api/eyes/settings", change); } catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); }
  renderHome(true);
}
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-eyeson]")) return eyesSet({ on: true });
  if (e.target.closest?.("[data-eyesoff]")) return eyesSet({ on: false });
  if (e.target.closest?.("[data-eyesrun]")) {
    post("/api/eyes/run", {}).then(() => toast(`${ico("eye", "sm")} ${esc(tr("fm_e.started"))}`, 5000)).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
    return;
  }
});
document.addEventListener("click", (e) => {
  const d = e.target.closest?.("[data-fmdot]");
  if (d) { fmap.dot = Number(d.dataset.fmdot); return renderHome(true); }
  const g = e.target.closest?.("[data-fmgroup]");
  if (g) { const id = g.dataset.fmgroup === "" ? null : Number(g.dataset.fmgroup); fmap.group = fmap.group === id ? null : id; return renderHome(true); }
  const c = e.target.closest?.("[data-fmcolor]");
  if (c) { fmap.color = c.dataset.fmcolor; return renderHome(true); }
  const f = e.target.closest?.("[data-fmfind]");
  if (f) { foot.q = f.dataset.fmfind; foot.f = "all"; footTabGo("lib"); return; }
  if (e.target.closest?.("[data-fmreload]")) { fmap.v = null; renderHome(true); }
});
Object.assign(I18N.en, {
  "fm_m.tab": "By subject", "fm_m.tabinfo": "a map of your clips", "fm_m.h": "What you filmed",
  "fm_m.why": "Each dot is a photo or video, placed by what it shows: ones of the same kind of thing sit together. The colour says how often reels used it.",
  "fm_m.sum": "{p} photos and {v} videos in {g} groups · {f} not used yet", "fm_m.loading": "Laying out your clips (the first time takes a few seconds)…",
  "fm_m.retry": "Try again", "fm_m.empty": "No clips catalogued yet: add footage first.", "fm_m.colour": "Colour by",
  "fm_m.byuse": "How often used", "fm_m.byseason": "Season", "fm_m.aria": "Map of {n} clips",
  "fm_m.k.unused": "not used yet", "fm_m.k.used": "used", "fm_m.k.over": "used in {a}+ reels",
  "fm_m.s.spring": "spring", "fm_m.s.summer": "summer", "fm_m.s.autumn": "autumn", "fm_m.s.winter": "winter",
  "fm_m.uses": "used in {n} reels", "fm_m.find": "Find in Library", "fm_m.pick": "Point at a dot to see the clip.",
  "fm_m.next": "Film next", "fm_m.groups": "Groups", "fm_m.all": "show all", "fm_m.g": "{n} clips · {f} fresh · {o} used a lot",
  "fm_m.n.season": "{s}: only {n} of your {t} photos and videos. Film some in {s}.",
  "fm_m.n.worn": "{g}: {f} of {n} clips not used yet ({o} used in {a}+ reels). Film more of it.",
  "fm_m.n.most": "{g}: {o} of {n} clips already used in {a}+ reels, the most of any group. New angles of it keep reels from looking alike.",
  "fm_e.nomodel": "A closer look can read signs and say what happens in each clip, on your own vision model only (free, nothing leaves this computer).",
  "fm_e.setup": "Set up your own model", "fm_e.off": "Closer look on {m}: off.", "fm_e.turnon": "Turn on",
  "fm_e.on": "Closer look on {m}: {n} clips looked at, {l} to go. It runs after each footage check.", "fm_e.noans": "({n} gave no answer)",
  "fm_e.run": "Look at {n} now", "fm_e.turnoff": "Turn off", "fm_e.started": "Looking at the next clips: Footage shows the progress.",
  "fm_e.words": "words in it:",
});
Object.assign(I18N.ja, {
  "fm_m.tab": "写っているもの", "fm_m.tabinfo": "クリップの地図", "fm_m.h": "撮ったもの",
  "fm_m.why": "点ひとつがクリップです。写っているものが近いクリップほど近くに並びます。色はリールで使われた回数です。",
  "fm_m.sum": "写真{p}枚と動画{v}本・{g}グループ・未使用{f}", "fm_m.loading": "クリップを並べています（初回は数秒かかります）…",
  "fm_m.retry": "もう一度", "fm_m.empty": "まだクリップが登録されていません。素材を追加してください。", "fm_m.colour": "色分け",
  "fm_m.byuse": "使われた回数", "fm_m.byseason": "季節", "fm_m.aria": "{n}本のクリップの地図",
  "fm_m.k.unused": "未使用", "fm_m.k.used": "使用済み", "fm_m.k.over": "{a}本以上で使用",
  "fm_m.s.spring": "春", "fm_m.s.summer": "夏", "fm_m.s.autumn": "秋", "fm_m.s.winter": "冬",
  "fm_m.uses": "{n}本のリールで使用", "fm_m.find": "ライブラリで探す", "fm_m.pick": "点を選ぶとクリップが見られます。",
  "fm_m.next": "次に撮るもの", "fm_m.groups": "グループ", "fm_m.all": "すべて表示", "fm_m.g": "{n}本 · 未使用{f} · 多用{o}",
  "fm_m.n.season": "{s}：{t}の写真と動画のうち{n}だけ。{s}にも撮っておきましょう。",
  "fm_m.n.worn": "{g}：{n}本中、未使用は{f}本（{a}本以上で使用{o}本）。もっと撮りましょう。",
  "fm_m.n.most": "{g}：{n}本中{o}本がすでに{a}本以上のリールで使われ、どのグループより多い状態です。別の角度で撮るとリールが似通いません。",
  "fm_e.nomodel": "自分の画像モデルを使うと、看板の文字や何が起きているかをクリップごとに読み取れます（無料・このPCの外に出ません）。",
  "fm_e.setup": "自分のモデルを設定", "fm_e.off": "{m}での詳しい読み取り：オフ", "fm_e.turnon": "オンにする",
  "fm_e.on": "{m}での詳しい読み取り：{n}本済み、残り{l}本。素材の確認のたびに進みます。", "fm_e.noans": "（{n}本は答えなし）",
  "fm_e.run": "今{n}本読む", "fm_e.turnoff": "オフにする", "fm_e.started": "次のクリップを読み取っています。進み具合は素材のページに出ます。",
  "fm_e.words": "写っている文字：",
});
