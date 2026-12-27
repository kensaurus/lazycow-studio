/* ---------- Words › Plain words (BL-244): copy that reads as machine-written ----------
   Every line on the Words page carries the signs py/studio/tells.py found in it (a chip on the line). This tab is where a
   project chooses how strict to be (warn, strict, off), switches off a pattern that is right for its trade, adds its own
   phrases, and checks any text before it goes out. GET/POST /api/words/tells, POST /api/words/check. */
var plainView = null, plainBusy = false, plainChecked = null;  // var: 09-ideas-words.js reads them
// What a person is typing survives a redraw (a job finishing redraws the page): kept here, focus kept by lyKeepFocus.
const plainDraft = { t: "", phrase: "", why: "" };
document.addEventListener("input", (e) => { const f = e.target.closest?.("[data-pldraft]"); if (f) plainDraft[f.dataset.pldraft] = f.value; });
async function plainLoad() {
  if (plainBusy) return;
  plainBusy = true;
  try { plainView = await api("/api/words/tells"); } catch (e) { plainView = { error: e.message }; } finally { plainBusy = false; }
  if (page === "words") renderHome(true);
}
function plainChip(l) {
  if (!l.tells?.length) return "";
  const t = l.tells[0], more = l.tells.length > 1 ? ` +${l.tells.length - 1}` : "";
  return `<span class="chip warn pl-chip" title="${esc(l.tells.map((x) => `“${x.found}”: ${x.why} ${x.fix}`).join("\n"))}">${ico("alert", "sm")}${esc(tr("pl_w.chip", { w: t.found }))}${more}</span>`;
}
function plainGroup(g) { return plainView?.groups?.[g]?.[lang === "ja" ? "ja" : "en"] || (g === "own" ? tr("pl_w.own") : g); }
function plainTabHtml(kept) {
  if (!plainView) { plainLoad(); return `<p class="note">${ico("hourglass", "sm")} ${esc(tr("w.loading"))}</p>`; }
  if (plainView.error) return `<div class="accerr" role="alert">${ico("alert", "sm")}<span>${esc(plainView.error)}</span></div>`;
  const V = plainView, flagged = kept.filter((l) => l.tells?.length && l.status !== "retired");
  const seg = `<div class="seg" role="radiogroup" aria-label="${esc(tr("pl_w.level"))}">${V.levels.map((v) =>
    `<button role="radio" aria-checked="${V.level === v}" class="${V.level === v ? "on" : ""}" data-pllevel="${v}">${esc(tr("pl_w.l." + v))}</button>`).join("")}</div>`;
  const checked = plainChecked ? (plainChecked.items[0].tells.length
    ? `<ul class="pl-found">${plainChecked.items[0].tells.map((t) => `<li><b>“${esc(t.found)}”</b> <span class="meta">${esc(plainGroup(t.group))}</span><br>${esc(t.why)} <i>${esc(t.fix)}</i></li>`).join("")}</ul>`
    : `<p class="meta">${ico("check", "sm")} ${esc(tr("pl_w.clean"))}</p>`) : "";
  const pats = V.tells.map((t) => `<tr><td><label class="pl-sw"><input type="checkbox" data-pltog="${esc(t.id)}" ${t.on ? "checked" : ""}> ${esc(plainGroup(t.group))}</label></td>
      <td>${t.examples.map((x) => `<code>${esc(x)}</code>`).join(" ")}</td><td class="meta">${esc(t.why)}</td></tr>`).join("");
  const own = V.extra.map((e, i) => `<li><code>${esc(e.phrase)}</code>${e.why ? ` <span class="meta">${esc(e.why)}</span>` : ""} <button class="linkbtn" data-plrm="${i}">${esc(tr("pl_w.remove"))}</button></li>`).join("");
  return `<section class="panel pl"><div class="row"><h3>${ico("type")} ${esc(tr("pl_w.h"))}</h3><span class="grow"></span>${seg}</div>
      <p class="note">${esc(tr("pl_w.l." + V.level + ".hint"))}</p>
      <form class="pl-try" data-pltry="1"><label>${esc(tr("pl_w.try"))}<textarea name="t" rows="2" maxlength="2000" data-pldraft="t" data-lyfocus="plt" placeholder="${esc(tr("pl_w.tryph"))}">${esc(plainDraft.t)}</textarea></label>
        <button type="submit" data-kind="do">${ico("search", "sm")}${esc(tr("pl_w.check"))}</button></form>${checked}
      <h4>${esc(tr("pl_w.flagged", { n: flagged.length }))}</h4>
      ${flagged.length ? `<ul class="pl-found">${flagged.slice(0, 30).map((l) => `<li><span class="wja">${esc(l.ja.replace(/\n/g, " "))}</span> ${plainChip(l)}<br><span class="meta">${esc(l.tells[0].fix)}</span></li>`).join("")}</ul>`
        : `<p class="meta">${ico("check", "sm")} ${esc(tr("pl_w.none"))}</p>`}
      <details class="pl-more"><summary>${esc(tr("pl_w.patterns", { n: V.tells.filter((t) => t.on).length, of: V.tells.length }))}</summary>
        <div class="tablewrap"><table class="ly-table"><tbody>${pats}</tbody></table></div></details>
      <details class="pl-more" ${V.extra.length ? "open" : ""}><summary>${esc(tr("pl_w.ownh", { n: V.extra.length }))}</summary>
        ${own ? `<ul class="pl-own">${own}</ul>` : ""}
        <form class="row wrap" data-pladd="1"><input name="phrase" maxlength="60" required data-pldraft="phrase" data-lyfocus="plp" value="${esc(plainDraft.phrase)}" placeholder="${esc(tr("pl_w.phrase"))}" aria-label="${esc(tr("pl_w.phrase"))}">
          <input name="why" maxlength="200" data-pldraft="why" data-lyfocus="plw" value="${esc(plainDraft.why)}" placeholder="${esc(tr("pl_w.why"))}" aria-label="${esc(tr("pl_w.why"))}"><button type="submit" data-kind="do">${ico("plus", "sm")}${esc(tr("pl_w.add"))}</button></form></details>
    </section>${planSetHtml()}`;
}
async function plainSave(change) {
  try { plainView = await post("/api/words/tells", change); wordsView = null; toast(`${ico("check", "sm")} ${esc(tr("pl_w.saved"))}`, 2500); }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 8000); }
  renderHome(true);
}
document.addEventListener("click", (e) => {
  const lv = e.target.closest?.("[data-pllevel]");
  if (lv && plainView && lv.dataset.pllevel !== plainView.level) return plainSave({ level: lv.dataset.pllevel });
  const rm = e.target.closest?.("[data-plrm]");
  if (rm && plainView) return plainSave({ extra: plainView.extra.filter((_, i) => i !== Number(rm.dataset.plrm)) });
});
document.addEventListener("change", (e) => {
  const tg = e.target.closest?.("[data-pltog]");
  if (!tg || !plainView) return;
  const off = new Set(plainView.off);
  if (tg.checked) off.delete(tg.dataset.pltog); else off.add(tg.dataset.pltog);
  plainSave({ off: [...off] });
});
document.addEventListener("submit", async (e) => {
  const tryF = e.target.closest?.("[data-pltry]"), addF = e.target.closest?.("[data-pladd]");
  if (!tryF && !addF) return;
  e.preventDefault();
  const d = new FormData(e.target);
  if (addF) { plainDraft.phrase = plainDraft.why = ""; return plainSave({ extra: [...plainView.extra, { phrase: String(d.get("phrase") || ""), why: String(d.get("why") || "") }] }); }
  const text = String(d.get("t") || "").trim();
  if (!text) return;
  try { plainChecked = await post("/api/words/check", { texts: [text] }); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  renderHome(true);
});
/* The plan check's reading limits (py/studio/plancheck.py, Words › Plain words): the reel editor's issue list times each
   caption against them while a person edits, so the editor and the render log apply one rule. */
var planCfg = null;
function planCfgLoad() {
  if (planCfg) return;
  planCfg = { loading: true };
  api("/api/plan-check/settings").then((v) => {
    planCfg = v;
    if (page === "words") renderHome(true);  // the settings card on Words › Plain words
    else if (typeof edit !== "undefined" && edit && !atHome()) renderTimeline();  // the editor's issue list
  }).catch(() => { planCfg = null; });
}
function planTooFast(b, d) {
  planCfgLoad();
  if (!planCfg?.ja_cps || planCfg.level === "off") return null;
  for (const text of [b.ja, b.en]) {
    const s = String(text || ""), n = s.replace(/\s/g, "").length, lim = /[぀-ヿ㐀-鿿]/.test(s) ? planCfg.ja_cps : planCfg.latin_cps;
    if (n && n / d > lim) return { n, lim };
  }
  return null;
}
/* The saved plan's other findings in the editor's issue list (GET /api/plan-check): shots repeating an earlier picture,
   an even rhythm, machine-written lines. Shown only while the edit matches the saved plan; fetched again when it changes. */
const planRev = { key: "", v: null };
function planIssues() {
  if (!edit || isDirty()) return [];
  const key = `${edit.slug}|${edit.shots.map((s) => `${s.file}:${s.sec}`).join(",")}|${edit.beats.map((b) => `${b.ja}/${b.en || ""}`).join("|")}`;
  if (planRev.key !== key) {
    planRev.key = key; planRev.v = null;
    api("/api/plan-check?slug=" + encodeURIComponent(edit.slug)).then((v) => { if (planRev.key === key) { planRev.v = v; if (!atHome()) renderTimeline(); } }).catch(() => {});
  }
  const v = planRev.v, out = [];
  if (!v) return out;
  const st = starts(), T = total();
  for (const p of v.parts) {
    if (p.verdict === "ok") continue;
    if (p.id === "same") for (const it of p.items) { const i = it.shot - 1; out.push({ t: [st[i] ?? 0, (st[i] ?? 0) + (edit.shots[i]?.sec || 0)], sev: "look", kind: "look", text: tr("pl_c.same", { a: it.shot, b: it.like }), shot: i }); }
    else if (p.id === "rhythm") out.push({ t: [0, T], sev: "note", kind: "look", text: tr("pl_c.even") });
    else if (p.id === "words") for (const it of p.items) {
      const b = edit.beats.findIndex((x) => [x.ja, x.en].some((s) => String(s || "").replace(/\n/g, " ") === it.text));
      out.push({ t: b >= 0 ? [edit.beats[b].startSec, edit.beats[b].endSec] : [0, T], sev: p.verdict === "fix" ? "block" : "look", kind: "words", text: tr("pl_c.tell", { w: it.tells[0].found, f: it.tells[0].fix }), beat: b >= 0 ? b : undefined });
    }
  }
  return out;
}
/* The plan check's sentences come in English from Python; in Japanese they are said again here from its numbers. */
function planSays(p) {
  const n = (p.items || []).length;
  if (lang !== "ja") return p.says;
  if (p.id === "reading" && n) return tr("rv_p.reading", { n });
  if (p.id === "same" && n) return tr("rv_p.same", { n });
  if (p.id === "rhythm" && p.verdict === "look") return tr("rv_p.even");
  if (p.id === "words" && n) return tr("rv_p.words", { n });
  return p.says;
}
const planLine = (i) => (lang === "ja" && i.sec ? tr("rv_p.line", { s: i.sec.toFixed(1), c: i.cps, l: i.limit, n: (i.cps * i.sec / i.limit).toFixed(1) }) : i.says);
/* The plan check in Review, beside Approve (GET /api/plan-check): the decision is made there, so what is worth fixing
   shows there too. Lines too fast to read name the line and the time it needs. Loaded for the reel in focus. */
const rvPlan = {};
function loadRvPlan(slug) {
  if (rvPlan[slug]) return;
  rvPlan[slug] = "loading";
  api("/api/plan-check?slug=" + encodeURIComponent(slug)).then((v) => { rvPlan[slug] = v; }).catch(() => { rvPlan[slug] = { error: true }; })
    .finally(() => { if (page === "review") renderHome(true); });
}
function rvPlanHtml(slug) {
  const v = rvPlan[slug];
  if (!v || v === "loading" || v.error || !v.parts) return "";
  if (v.verdict === "ok") return `<p class="meta rvplan">${ico("check", "sm")} ${esc(tr("rv_p.ok"))}</p>`;
  const lines = v.parts.filter((p) => p.verdict !== "ok").map((p) => {
    const worst = p.id === "reading" ? (p.items || []).find((it) => it.verdict === "fix") || (p.items || [])[0] : null;
    return `<li class="${p.verdict === "fix" ? "bad" : ""}">${esc(planSays(p))}${worst ? ` <span class="meta" lang="ja">「${esc(worst.text)}」 ${esc(planLine(worst))}</span>` : ""}</li>`;
  }).join("");
  // Captions over the wrong picture: the re-cut (py/studio/versions.py) searches those shots again with each caption's
  // own words, beside this reel; the new version waits in Review › Better versions to compare (2 Dec 2026: the hint pointed
  // there, but only booked reels could be re-cut).
  const pic = v.parts.find((p) => p.id === "picture" && p.verdict === "fix" && p.recut !== "none");  // "none": a re-cut found nothing better
  const recut = pic ? `<button class="mini" data-rvrecut="${esc(slug)}" data-kind="make">${ico("scissors", "sm")}${esc(tr("rv_p.recut"))}</button>` : "";
  return `<div class="rvplan rvplan-${v.verdict}"><b>${ico("alert", "sm")} ${esc(tr(v.verdict === "fix" ? "rv_p.fix" : "rv_p.look"))}</b><ul>${lines}</ul>${recut}</div>`;
}
/* Lines too fast to read have one press of their own (25 Dec 2026: "Fix it" opened the whole editor, with nothing there
   that says what to do): the pictures under them stay longer and the reel is made again (POST /api/storyboard/slower). */
const rvFast = (slug) => (rvPlan[slug]?.parts || []).some((p) => p.id === "reading" && p.verdict === "fix");
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-rvslower]"); if (!b || b.disabled) return;
  const slug = b.dataset.rvslower;
  b.disabled = true; b.innerHTML = `<span class="spin sm"></span>${esc(tr("rv_p.slowing"))}`;
  try {
    const r = await post("/api/storyboard/slower", { slug });
    await loadOverview();  // it is being made again, so it leaves Review until then
    sbForget(slug); delete revCache[slug]; delete rvPlan[slug];
    toast(`${ico("check", "sm")} ${esc(tr(r.stillFast.length ? "rv_p.slowpart" : "rv_p.slowed", { a: r.from, b: r.to, n: r.stillFast.length }))}`, 8000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  renderHome(true);
});
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-rvrecut]"); if (!b) return;
  b.disabled = true;
  try {
    await post("/api/versions/recut", { slug: b.dataset.rvrecut });
    delete rvPlan[b.dataset.rvrecut];  // asked again after: a re-cut that finds nothing says so in place of the button
    if (typeof verView !== "undefined") verView = null;
    toast(`${ico("scissors", "sm")} ${esc(tr("rv_p.recutting"))} <a href="#/versions">${esc(tr("nav.versions"))}</a>`, 9000);
  } catch (err) { b.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
});
/* Settings for the plan check, on the Plain words tab: what a render does with a plan's findings, and the limits. */
function planSetHtml() {
  if (!planCfg || planCfg.loading) { planCfgLoad(); return ""; }
  const C = planCfg, num = (k, step) => `<label>${esc(tr("pl_p." + k))} <input type="number" step="${step}" min="${C.limits[k][0]}" max="${C.limits[k][1]}" value="${C[k]}" data-plnum="${k}" style="width:6em"></label>`;
  return `<section class="panel pl"><div class="row"><h3>${ico("clapper")} ${esc(tr("pl_p.h"))}${why("pl_p.src")}</h3><span class="grow"></span>
      <div class="seg" role="radiogroup" aria-label="${esc(tr("pl_p.h"))}">${C.levels.map((v) => `<button role="radio" aria-checked="${C.level === v}" class="${C.level === v ? "on" : ""}" data-plplevel="${v}">${esc(tr("pl_p.l." + v))}</button>`).join("")}</div></div>
      <p class="note">${esc(tr("pl_p.l." + C.level + ".hint"))}</p>
      <div class="row wrap pl-nums">${num("ja_cps", 0.5)}${num("latin_cps", 1)}</div>
      <details class="pl-more"><summary>${esc(tr("pl_p.more"))}${whySum("pl_p.morehint")}</summary><div class="row wrap pl-nums">${num("same_look", 0.05)}${num("same_fix", 0.05)}${num("even_cv", 0.01)}</div></details></section>`;
}
async function planSave(change) {
  try { planCfg = await post("/api/plan-check/settings", change); planRev.key = ""; toast(`${ico("check", "sm")} ${esc(tr("pl_w.saved"))}`, 2500); }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 8000); }
  renderHome(true);
}
document.addEventListener("click", (e) => {
  const lv = e.target.closest?.("[data-plplevel]");
  if (lv && planCfg && lv.dataset.plplevel !== planCfg.level) planSave({ level: lv.dataset.plplevel });
});
document.addEventListener("change", (e) => {
  const n = e.target.closest?.("[data-plnum]");
  if (n && n.value !== "") planSave({ [n.dataset.plnum]: Number(n.value) });
});
Object.assign(I18N.en, {
  "rv_p.slower": "Give the lines time", "rv_p.slowertip": "The pictures under these lines stay longer. No word and no picture changes.", "rv_p.slowing": "Making room…", "rv_p.slowed": "Every line can be read now: {b} s instead of {a} s. The reel is being made again and comes back here.", "rv_p.slowpart": "{b} s instead of {a} s. {n} line(s) still need fewer words. The reel is being made again.",
  "rv_p.reading": "{n} line(s) too fast to read.", "rv_p.same": "{n} shot(s) repeat an earlier picture.", "rv_p.even": "All shots run about the same time: vary a few.", "rv_p.words": "{n} line(s) read as machine-written.", "rv_p.line": "{s} s, {c} characters a second (limit {l}): give it {n} s or cut words.",
  "rv_p.ok": "Plan check: every line can be read in its time, every shot shows something new.",
  "rv_p.fix": "Plan check: worth fixing before you approve", "rv_p.recut": "Re-cut the wrong pictures", "rv_p.recutting": "Re-cutting: the shots under the wrong caption are searched again (a few minutes). Compare the new version in", "rv_p.look": "Plan check: worth a look (fine to approve)",
  "ly_w.t.plain": "Wording check",
  "pl_w.h": "Copy that reads as machine-written",
  "pl_w.level": "How strict",
  "pl_w.l.warn": "Warn", "pl_w.l.strict": "Strict", "pl_w.l.off": "Off",
  "pl_w.l.warn.hint": "AI-suggested lines with a sign never reach the bank. Lines you write are kept and marked, so you can look again.",
  "pl_w.l.strict.hint": "As Warn, and a line you add with a sign is not saved until you rewrite it.",
  "pl_w.l.off.hint": "No checks. AI suggestions still pass the fact guard and your banned phrases.",
  "pl_w.chip": "reads as AI: {w}",
  "pl_w.try": "Check a caption, a line or a reply",
  "pl_w.tryph": "Paste text here",
  "pl_w.check": "Check",
  "pl_w.clean": "No signs found.",
  "pl_w.flagged": "Lines in the bank with a sign ({n})",
  "pl_w.none": "None of your lines reads as machine-written.",
  "pl_w.patterns": "Patterns checked ({n} of {of})",
  "pl_w.ownh": "Your own phrases ({n})",
  "pl_w.own": "Your list",
  "pl_w.phrase": "A phrase to flag",
  "pl_w.why": "Why (optional)",
  "pl_w.add": "Add",
  "pl_w.remove": "Remove",
  "pl_w.saved": "Saved.",
  "pl_bt.model": "With each post's other choices held apart: {s} ({z})",
  "pl_c.same": "Shot {a} shows what shot {b} shows: a repeat reads as a slideshow",
  "pl_c.even": "Every shot runs the same length: vary a few, unless the recipe cuts on a fixed beat",
  "pl_c.tell": "“{w}” reads as machine-written: {f}",
  "pl_p.h": "Before a render: the plan check",
  "pl_p.l.warn": "Warn", "pl_p.l.refuse": "Refuse", "pl_p.l.off": "Off",
  "pl_p.l.warn.hint": "Every render notes lines too fast to read, repeated pictures, an even rhythm and machine-written words in its log and in the editor. It still renders.",
  "pl_p.l.refuse.hint": "As Warn, and a plan with something to fix does not render until it is changed.",
  "pl_p.l.off.hint": "No plan check. The render rules (length, hook, photos) still apply.",
  "pl_p.ja_cps": "Japanese characters a second",
  "pl_p.latin_cps": "Other characters a second",
  "pl_p.src": "Defaults: 4 and 20 a second, from Netflix's Japanese and English timed-text guides. Over 1.5 times the limit is a fix; over the limit, a look. The sign-off card is not timed.",
  "pl_p.more": "Repeated pictures and rhythm",
  "pl_p.same_look": "Share of repeated shots for a look",
  "pl_p.same_fix": "Share for a fix",
  "pl_p.even_cv": "Even rhythm below (variation)",
  "pl_p.morehint": "A repeat is a shot whose picture description matches an earlier one's. Shots without a description are not compared.",
});
Object.assign(I18N.ja, {
  "rv_p.slower": "読む時間をとる", "rv_p.slowertip": "この字幕の映像を長くします。言葉も映像も変わりません。", "rv_p.slowing": "長さを調整しています…", "rv_p.slowed": "どの字幕も読めるようになりました（{a}秒→{b}秒）。作り直して、できたらここに戻ります。", "rv_p.slowpart": "{a}秒→{b}秒にしました。まだ{n}行は言葉を減らす必要があります。作り直しています。",
  "rv_p.reading": "速すぎて読めない文字が{n}つあります。", "rv_p.same": "{n}カットが前と同じ絵です。", "rv_p.even": "どのカットもほぼ同じ長さです。いくつか変えてください。", "rv_p.words": "{n}つの文が機械的に読めます。", "rv_p.line": "{s}秒で毎秒{c}文字（上限{l}）。{n}秒にするか、文字を減らしてください。",
  "rv_p.ok": "プランチェック：どの字幕も時間内に読めて、どのショットも新しい絵です。",
  "rv_p.fix": "プランチェック：承認の前に直す価値があります", "rv_p.recut": "合わない映像を作り直す", "rv_p.recutting": "作り直しています。字幕に合わない映像を探し直します（数分）。新しい版を比べる場所：", "rv_p.look": "プランチェック：一度見てください（承認してもかまいません）",
  "ly_w.t.plain": "素直な言葉",
  "pl_w.h": "機械が書いたように読める言葉",
  "pl_w.level": "厳しさ",
  "pl_w.l.warn": "注意", "pl_w.l.strict": "厳しく", "pl_w.l.off": "オフ",
  "pl_w.l.warn.hint": "兆候のあるAIの提案は言葉の一覧に入りません。自分で書いた文は残し、印を付けます。",
  "pl_w.l.strict.hint": "「注意」に加えて、自分で足す文も兆候があれば書き直すまで保存しません。",
  "pl_w.l.off.hint": "チェックしません。AIの提案は事実チェックと禁止語のチェックだけを通ります。",
  "pl_w.chip": "AIっぽい：{w}",
  "pl_w.try": "キャプション・文・返信をチェック",
  "pl_w.tryph": "ここに貼り付け",
  "pl_w.check": "チェック",
  "pl_w.clean": "兆候は見つかりませんでした。",
  "pl_w.flagged": "兆候のある文（{n}）",
  "pl_w.none": "機械が書いたように読める文はありません。",
  "pl_w.patterns": "チェックするパターン（{of}中{n}）",
  "pl_w.ownh": "自分のリスト（{n}）",
  "pl_w.own": "自分のリスト",
  "pl_w.phrase": "印を付けたい言い回し",
  "pl_w.why": "理由（任意）",
  "pl_w.add": "追加",
  "pl_w.remove": "外す",
  "pl_w.saved": "保存しました。",
  "pl_bt.model": "ほかの条件を差し引くと：{s}（{z}）",
  "pl_c.same": "ショット{a}はショット{b}と同じ絵です。繰り返しはスライドショーに見えます",
  "pl_c.even": "どのショットも同じ長さです。決まった拍で切るレシピでなければ、いくつか長さを変えましょう",
  "pl_c.tell": "「{w}」は機械が書いたように読めます：{f}",
  "pl_p.h": "書き出しの前に：プランチェック",
  "pl_p.l.warn": "注意", "pl_p.l.refuse": "止める", "pl_p.l.off": "オフ",
  "pl_p.l.warn.hint": "読み切れない速さの文、繰り返しの絵、一定すぎるリズム、機械っぽい言葉を、書き出しのログとエディターに示します。書き出しは続けます。",
  "pl_p.l.refuse.hint": "「注意」に加えて、直すべき点のあるプランは直すまで書き出しません。",
  "pl_p.l.off.hint": "プランチェックをしません。書き出しのルール（長さ・見出し・写真）はそのままです。",
  "pl_p.ja_cps": "日本語：1秒あたりの文字数",
  "pl_p.latin_cps": "その他：1秒あたりの文字数",
  "pl_p.src": "初期値は1秒4文字と20文字（Netflixの日本語・英語字幕ガイド）。上限の1.5倍を超える文は「直す」、上限を超える文は「確認」です。締めのカードは数えません。",
  "pl_p.more": "繰り返しの絵とリズム",
  "pl_p.same_look": "「確認」になる繰り返しの割合",
  "pl_p.same_fix": "「直す」になる割合",
  "pl_p.even_cv": "一定すぎるリズムの基準（ばらつき）",
  "pl_p.morehint": "繰り返しとは、絵の説明が前のショットと一致するショットです。説明のないショットは比べません。",
});
