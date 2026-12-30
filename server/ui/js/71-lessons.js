/* ---------- Templates that play and that teach a language (30 Dec 2026, py/studio/templates.py) ----------
   1. The page of a new script has three tabs: a question, play, teach a language (#/explainer/new/play, …/language). A
      taught word is three short boxes: its letters, its sound, its meaning; its tones are pressed as the lines they draw.
   2. Beside the form stands the word as the film shows it, and the scenes the template makes.
   3. In the editor a lesson scene has the same boxes, and every line can be recorded in the person's own voice
      (POST /api/explainers/lines, /voice). A recorded line is used wherever the same words are said.
   Keys ls.*, styles css/42-lessons.css. The words of the templates are in shared/templates.json. */
Object.assign(I18N.en, {
  "ls.tongue": "Which language do you teach?", "ls.t": "In its own letters", "ls.read": "How it sounds", "ls.means": "What it means", "ls.tone": "Tones, one for each syllable", "ls.toneoff": "Take the last one off",
  "ls.ex": "Fill in an example", "ls.exnote": "Example words were checked by AI, not by a teacher. Read them before you teach from them.", "ls.maybe": "if you like", "ls.scenes": "What it makes", "ls.busy": "Writing the scenes…",
  "ls.lead.play": "Fill in a few short lines.", "ls.lead.language": "Write the words you teach.", "ls.voicewhy": "Record a line and your own voice is used, here and in every later video with the same words. Lines without a recording use the computer's voice when it has one for that language.",
  "ls.rec": "{n} of {m} recorded", "ls.novoice": "No {l} voice on this computer: these lines are silent until you record them.", "ls.hear": "Hear it", "ls.drop": "Remove the recording", "ls.learnvoice": "Voice for {l}", "ls.nolv": "Only what I record",
  "ls.paid": "{n} · about ${p} per 1,000 letters", "ls.hearpaid": "Hear one line (costs less than a cent, paid once)", "ls.keep": "Start new {l} lessons with this voice", "ls.addv": "Add a voice by its ID", "ls.vid": "{n} voice ID", "ls.vname": "What to call it", "ls.vsave": "Add", "ls.vidwhy": "In ElevenLabs open the voice, press the three dots and choose Copy voice ID. Pick one whose first language is the one you teach: it has no foreign accent.", "ls.getv": "Get a {l} voice ({n})", "ls.cost": "The computer reads the rest for about ${p}, paid once",
  "ls.answer": "The right one", "ls.who": "Who", "ls.a": "Left", "ls.b": "Right", "ls.lines": "Record your voice", "ls.err": "Could not read the lines.",
  "exe.k.word": "Word", "exe.k.tones": "Words in a row", "exe.k.turn": "Your turn", "exe.k.quiz": "Quiz", "exe.k.talk": "Conversation", "exe.k.build": "This + that", "exe.k.rank": "Countdown",
  "exe.f.word": "The word", "exe.f.words": "Words", "exe.f.options": "Answers", "exe.f.answer": "Which one is right", "exe.f.lines.talk": "What they say", "exe.f.parts": "Parts", "exe.f.whole": "Together",
});
Object.assign(I18N.ja, {
  "ls.tongue": "教える言語", "ls.t": "その言語の文字で", "ls.read": "読み方", "ls.means": "意味", "ls.tone": "声調（音節ごとにひとつ）", "ls.toneoff": "最後のひとつを消す",
  "ls.ex": "例を入れてみる", "ls.exnote": "例のことばはAIが確認したもので、先生の確認は受けていません。教える前に読んでみてください。", "ls.maybe": "なくてもOK", "ls.scenes": "できあがる場面", "ls.busy": "場面を書いています…",
  "ls.lead.play": "短い文をいくつか書くだけ。", "ls.lead.language": "教えたいことばを書きましょう。", "ls.voicewhy": "録音した行は自分の声になり、同じことばが出てくる次の動画でも使われます。録音のない行は、その言語の声がこのパソコンにあれば、その声が読みます。",
  "ls.rec": "{m}行のうち{n}行を録音済み", "ls.novoice": "このパソコンには{l}の声がありません。録音するまで、次の行は無音です。", "ls.hear": "聞く", "ls.drop": "録音を消す", "ls.learnvoice": "{l}の声", "ls.nolv": "自分の録音だけ",
  "ls.paid": "{n}・1,000文字で約${p}", "ls.hearpaid": "1行だけ聞く（1セント未満、支払いは1回だけ）", "ls.keep": "これからの{l}レッスンはこの声で始める", "ls.addv": "IDで声を追加", "ls.vid": "{n}の声のID", "ls.vname": "呼び名", "ls.vsave": "追加", "ls.vidwhy": "ElevenLabsで声を開き、「…」から「Copy voice ID」を選びます。教える言語が母語の声なら、外国語なまりがありません。", "ls.getv": "{l}の声を使う（{n}）", "ls.cost": "残りの行はコンピューターが約${p}で読みます（支払いは1回だけ）",
  "ls.answer": "これが正解", "ls.who": "話す人", "ls.a": "左", "ls.b": "右", "ls.lines": "声を録音する", "ls.err": "セリフを読み込めませんでした。",
  "exe.k.word": "ことば", "exe.k.tones": "続けて聞く", "exe.k.turn": "あなたの番", "exe.k.quiz": "クイズ", "exe.k.talk": "会話", "exe.k.build": "たし算", "exe.k.rank": "カウントダウン",
  "exe.f.word": "ことば", "exe.f.words": "ことば", "exe.f.options": "答えの候補", "exe.f.answer": "正解の番号", "exe.f.lines.talk": "セリフ", "exe.f.parts": "部品", "exe.f.whole": "合わせると",
});

const LS = { group: "", learn: "", words: {}, at: "", lines: null, linesFor: "", rec: null, err: "", play: null };
const LS_INK = ["#2f80ed", "#8a5cf6", "#e5484d", "#f0a020", "#18a058", "#d6409f"];  // the tones' colours in the film (src/lesson.tsx)
const lsGroups = () => PL.view?.groups || [];
const lsTongue = (id) => (PL.view?.tongues || []).find((x) => x.id === id);
const lsGroupOf = (r) => r?.group || "ask";
/** The tab the address names (#/explainer/new/language), else the one that is open. */
function lsGroup() {
  const named = (/^#\/explainer\/new\/([a-z]+)/.exec(location.hash) || [])[1] || "";
  if (LS.from !== location.hash) { LS.from = location.hash; if (named) LS.group = named; }
  return lsGroups().some((g) => g.id === LS.group) ? LS.group : "ask";
}
function lsLearn() {
  if (lsTongue(LS.learn)) return LS.learn;
  try { LS.learn = localStorage.getItem("lsLearn") || ""; } catch { /* a private window keeps nothing */ }
  return lsTongue(LS.learn) ? LS.learn : "";
}
/** The path a tone draws, in a w × h box. */
function lsCurve(levels, w, h, from = 0) {
  const p = 4, xy = levels.map((v, j) => [from + p + (j / (levels.length - 1)) * (w - 2 * p), p + ((5 - v) / 4) * (h - 2 * p)]);
  return xy.map(([x, y], j) => (j ? `C${(xy[j - 1][0] + x) / 2} ${xy[j - 1][1]} ${(xy[j - 1][0] + x) / 2} ${y} ${x} ${y}` : `M${x} ${y}`)).join("");
}
function lsTones(names, all, h = 26, each = 34) {
  const keys = Object.keys(all || {});
  return names?.length ? `<svg class="ls-curve" viewBox="0 0 ${each * names.length} ${h}" width="${each * names.length}" height="${h}" aria-hidden="true">${names.map((n, i) => (all[n] ? `<path d="${lsCurve(all[n], each, h, i * each)}" stroke="${LS_INK[keys.indexOf(n) % LS_INK.length]}"/>` : "")).join("")}</svg>` : "";
}
const lsToneKeys = (attr, names, all) => `<span class="ls-tones" role="group" aria-label="${esc(tr("ls.tone"))}">${Object.keys(all).map((n) => `<button type="button" ${attr}="${esc(n)}" data-kind="quiet" title="${esc(n)}" aria-label="${esc(n)}">${lsTones([n], all, 22, 30)}</button>`).join("")}<span class="ls-now">${names?.length ? `${lsTones(names, all, 22, 24)}<button type="button" class="icon" ${attr}="-" title="${esc(tr("ls.toneoff"))}" aria-label="${esc(tr("ls.toneoff"))}">${ico("x", "sm")}</button>` : ""}</span></span>`;

/* ---------- the start page ---------- */
function lsTabsHtml(now) {
  return lsGroups().length < 2 ? "" : `<div class="ls-tabs" role="tablist">${lsGroups().map((g) => `<button type="button" role="tab" aria-selected="${g.id === now}" class="${g.id === now ? "on" : ""}" data-lsgroup="${g.id}">${ico(g.icon)}<b>${esc(plIn(g.name))}</b><span>${esc(plIn(g.about))}</span></button>`).join("")}</div>`;
}
/** What stands under the recipe cards for a playful template or a lesson. */
function lsFormHtml(r) {
  const teach = r.group === "language", learn = teach ? lsLearn() : "", T = lsTongue(learn), w = LS.words, rtl = learn === "ar" ? ' dir="rtl"' : "";
  const opt = (f) => (f.optional ? ` <i class="meta">${esc(tr("ls.maybe"))}</i>` : "");
  const row = ([k, f]) => {
    if (f.type !== "word") return `<label class="ls-line" for="ls-${k}"><span>${esc(plIn(f.label))}${opt(f)}</span><input id="ls-${k}" data-lsf="${k}" maxlength="120" value="${esc(typeof w[k] === "string" ? w[k] : "")}" placeholder="${esc(plIn(f.hint))}" autocomplete="off"></label>`;
    const v = w[k] || {}, box = (p, ph, max, extra = "") => `<input id="ls-${k}-${p}" data-lsf="${k}.${p}" maxlength="${max}" value="${esc(v[p] || "")}" placeholder="${esc(ph)}" aria-label="${esc(`${plIn(f.label)}: ${ph}`)}" autocomplete="off"${extra}>`;
    return `<div class="ls-line word"><span>${esc(plIn(f.label))}${opt(f)}</span><div class="ls-word">${box("t", tr("ls.t"), 60, ` lang="${esc(learn)}" class="ls-own"${rtl}`)}${box("read", tr("ls.read"), 60)}${box("ja", tr("ls.means"), 60)}
      ${f.tones && T?.tones ? lsToneKeys(`data-lstone="${k}" data-v`, v.tones, T.tones) : ""}</div></div>`;
  };
  const has = !!r.examples?.[learn];
  return `<div class="pl-two ls-two"><form class="pl-form" data-lsform="1">
      ${teach ? `<label class="ls-line" for="lsLearn"><span>${esc(tr("ls.tongue"))}</span><select id="lsLearn"><option value="">…</option>${(PL.view.tongues || []).map((x) => `<option value="${x.id}" ${x.id === learn ? "selected" : ""}>${esc(plIn(x.name))}${x.say ? ` · ${esc(x.say)}` : ""}</option>`).join("")}</select></label>` : ""}
      ${teach && !learn ? "" : `${Object.entries(r.fields).map(row).join("")}
      ${teach ? "" : `<label class="ls-line" for="pl-look"><span>${esc(tr("pl.look"))} ${why("pl.lookwhy")}</span><input id="pl-look" data-pllook maxlength="160" value="${esc(PL.look)}" placeholder="${esc(tr("pl.lookph"))}" autocomplete="off"></label>`}
      ${LS.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(LS.err)}</p>` : ""}
      <div class="ls-go"><button type="submit" class="primary" ${PL.busy ? "disabled" : ""} data-kind="make">${PL.busy === "go" ? `<span class="spin sm"></span>${esc(tr("ls.busy"))}` : `${ico("clapper", "sm")}${esc(tr("pl.go"))}`}</button>${has ? `<button type="button" data-lsex="1" data-kind="quiet">${ico("sparkle", "sm")}${esc(tr("ls.ex"))}</button>${teach ? why("ls.exnote") : ""}` : ""}</div>`}</form>
    <aside class="ls-side" id="lsSide">${lsSideHtml(r, T)}</aside></div>${exAddHtml()}`;
}
/** The word as the film shows it, and the scenes in a row. */
function lsSideHtml(r, T) {
  const keys = Object.entries(r.fields).filter(([, f]) => f.type === "word").map(([k]) => k), k = keys.includes(LS.at) ? LS.at : keys.find((x) => LS.words[x]?.t) || keys[0], v = LS.words[k] || {};
  const lines = Object.entries(r.fields).filter(([x, f]) => f.type !== "word" && !/why$|^(press|question|answer)$/.test(x) && LS.words[x]).map(([x]) => LS.words[x]);
  const card = keys.length ? `<div class="ls-card"><b lang="${esc(LS.learn)}">${esc(v.t || T?.say || "…")}</b>${v.read ? `<i>${esc(v.read)}</i>` : ""}<span>${lsTones(v.tones, T?.tones, 40, 52)}${esc(v.ja || tr("ls.means"))}</span></div>`
    : `<div class="ls-card tiles"><b>${esc(LS.words.question || plIn(r.name))}</b>${lines.slice(0, 4).map((x) => `<span>${esc(x)}</span>`).join("")}</div>`;
  const kinds = (r.scenes || []).map((s) => s.make?.kind || s.kinds?.[0]).filter((x) => EXE_KIND[x]);
  return `${card}<h3>${esc(tr("ls.scenes"))}</h3><ol class="ls-scenes">${kinds.map((x) => `<li style="--k:${EXE_KIND[x][1]}">${ico(EXE_KIND[x][0])}<span>${esc(tr(`exe.k.${x}`))}</span></li>`).join("")}</ol>`;
}
const lsRecipe = () => (PL.view?.recipes || []).find((x) => x.id === PL.recipe);
function lsSide() { const box = document.getElementById("lsSide"), r = lsRecipe(); if (box && r) box.innerHTML = lsSideHtml(r, lsTongue(LS.learn)); }

/* ---------- a lesson scene in the editor ---------- */
const LS_KINDS = new Set(["word", "tones", "turn", "quiz", "talk", "build", "rank"]);
function lsVoicePick(taught, v, pick, opt) {
  if (!PL.view) plLoad();
  const all = (EX.list?.voices || []).filter((x) => x.lang.toLowerCase().startsWith(taught)), T = lsTongue(taught), id = lsVoiceId(taught, v);
  const paid = lsPaid(taught), name = T ? plIn(T.name) : taught, own = paid.find((s) => s.key && s.add), ask = !paid.some((s) => s.key) && !all.length && paid[0], liked = id && EX.list?.liked?.[taught] === id;
  const tool = (k, icon, text, on) => `<button type="button" class="icon ls-vt${on ? " on" : ""}" data-kind="${{ hear: "ai", like: "do", add: "bring" }[k]}" data-lsv="${k}" title="${esc(text)}" aria-label="${esc(text)}" ${k === "like" || k === "add" ? `aria-pressed="${!!on}"` : ""} ${LS.hearing ? "disabled" : ""}>${ico(icon, "sm")}</button>`;
  return pick("learn", tr("ls.learnvoice", { l: name }), (all.length ? all.map((x) => opt(x.id, x.natural ? vcFull(x) : x.name, x.id === id)).join("") : opt("", tr("ls.nolv"), !id)) + lsPaidOpts(taught, id, opt))
    + `<span class="ls-vts">${id ? tool("hear", LS.hearing ? "refresh" : "volume", tr(id.startsWith("paid:") ? "ls.hearpaid" : "ls.hear"), false) + tool("like", "check", tr("ls.keep", { l: name }), liked) : ""}${own ? tool("add", "plus", tr("ls.addv"), !!LS.adding) : ""}${ask ? `<a class="btn small" data-kind="open" href="#/keys/keys" data-aipkey="${esc(ask.id.split(":")[1])}">${ico("gear", "sm")}<span>${esc(tr("ls.getv", { l: name, n: ask.through }))}</span></a>` : ""}</span>
    ${LS.adding && own ? `<form class="ls-addv" data-lsaddv="${esc(own.id)}"><input name="voice" required maxlength="80" autocomplete="off" placeholder="${esc(tr("ls.vid", { n: own.name }))}" aria-label="${esc(tr("ls.vid", { n: own.name }))}"><input name="name" maxlength="40" autocomplete="off" placeholder="${esc(tr("ls.vname"))}" aria-label="${esc(tr("ls.vname"))}"><button type="submit" data-kind="bring">${esc(tr("ls.vsave"))}</button>${why("ls.vidwhy")}</form>` : ""}${LS.verr ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(LS.verr)}</p>` : ""}`;
}
/** The services with voices for a language; those that need a key are in the list too (s.key is false). */
const lsPaid = (lang) => (EX.list?.paid || []).filter((s) => s.langs.includes(lang));
const lsPaidOpts = (lang, id, opt) => lsPaid(lang).filter((s) => s.key).sort((a, b) => Number(b.add) - Number(a.add)).map((s) => `<optgroup label="${esc(tr("ls.paid", { n: s.name, p: s.usd }))}">${s.speakers.map((x) => opt(`${s.id}:${x.v}`, x.name, `${s.id}:${x.v}` === id)).join("")}</optgroup>`).join("");
const lsVoiceId = (taught, v) => { const id = v?.learn?.id || "", free = (EX.list?.voices || []).filter((x) => x.lang.toLowerCase().startsWith(taught)); return id.startsWith("paid:") || free.some((x) => x.id === id) ? id : free[0]?.id || ""; };
/** What the lines that are not recorded cost in a voice that costs; "" when nothing does. */
function lsCost(doc) {
  const v = doc?.voice || {}, price = (id) => (String(id || "").startsWith("paid:") ? (EX.list?.paid || []).find((s) => id.startsWith(`${s.id}:`))?.usd || 0 : 0);
  const usd = (LS.lines?.lines || []).filter((x) => !x.recorded).reduce((n, x) => n + (x.line.length / 1000) * price(x.learn ? lsVoiceId(x.lang, v) : v.kind === "computer" ? v.id : ""), 0);
  return usd ? tr("ls.cost", { p: Math.max(0.01, Math.ceil(usd * 100) / 100).toFixed(2) }) : "";
}
/** One line of this lesson in the chosen voice, at the speed the film uses. */
async function lsHear() {
  const doc = exDoc(), taught = doc?.learn?.lang, id = lsVoiceId(taught, doc?.voice), line = (LS.lines?.lines || []).find((x) => x.learn)?.line || lsTongue(taught)?.say || "";
  if (!id || LS.hearing) return;
  LS.hearing = true; LS.verr = ""; renderHome(true);
  try {
    const res = await sendRaw("/api/voice/sample", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id, lang: taught, line: line.slice(0, 300), speed: doc.voice?.learn?.speed || 0.85, paid: id.startsWith("paid:") }) });
    if (!res.ok) throw new Error(plainError((await res.json().catch(() => ({}))).error, res.status));
    LS.play?.pause(); LS.play = new Audio(URL.createObjectURL(await res.blob())); LS.play.play().catch(() => {});
  } catch (err) { LS.verr = err.message; }
  LS.hearing = false; renderHome(true);
}
async function lsVoiceDo(k) {
  const doc = exDoc(), taught = doc?.learn?.lang;
  if (k === "hear") return lsHear();
  if (k === "add") { LS.adding = !LS.adding; LS.verr = ""; renderHome(true); document.querySelector("[data-lsaddv] input")?.focus(); return; }
  const id = lsVoiceId(taught, doc?.voice);
  try { const r = await post("/api/voice/like", { lang: taught, id: EX.list?.liked?.[taught] === id ? "" : id }); EX.list.liked = r.liked; LS.verr = ""; } catch (err) { LS.verr = err.message; }
  renderHome(true);
}
/** A voice of the service's own library: kept under its name, and chosen for this lesson. */
async function lsAddVoice(form) {
  const f = new FormData(form), service = form.dataset.lsaddv, voice = String(f.get("voice") || "").trim(), name = String(f.get("name") || "").trim();
  try {
    const { id } = await post("/api/voice/add", { service, voice, name }), s = EX.list?.paid?.find((x) => x.id === service);
    if (s) s.speakers = [{ v: voice, name: name || `${voice.slice(0, 6)}…`, added: true }, ...s.speakers.filter((x) => x.v !== voice)];
    LS.adding = false; LS.verr = "";
    const doc = exClone(exDoc()); doc.voice = { ...(typeof doc.voice === "object" ? doc.voice : { kind: "computer" }), learn: { ...doc.voice?.learn, id } }; exCommit(doc);
  } catch (err) { LS.verr = err.message; renderHome(true); }
}
function lsWordHtml(i, path, sc, { who = false, plain = false } = {}) {
  const doc = exDoc(), T = lsTongue(doc?.learn?.lang), v = exGet(sc, path) || {};
  return `<div class="ls-word ed">${who ? `<select data-exf="scenes.${i}.${path}.who" data-sel="1" aria-label="${esc(tr("ls.who"))}"><option value="a" ${v.who === "a" ? "selected" : ""}>${esc(tr("ls.a"))}</option><option value="b" ${v.who === "b" ? "selected" : ""}>${esc(tr("ls.b"))}</option></select>` : ""}
    ${doc?.learn ? exInput(i, `${path}.t`, { label: tr("ls.t"), sc, lang: doc.learn.lang }) + exInput(i, `${path}.read`, { label: tr("ls.read"), sc }) : ""}${exInput(i, `${path}.ja`, { label: tr(doc?.learn ? "ls.means" : "exe.f.ja"), sc })}${doc?.learn ? "" : exInput(i, `${path}.en`, { label: tr("exe.f.en"), sc, lang: "en" })}
    ${T?.tones && !plain && doc?.learn ? lsToneKeys(`data-lsedit="scenes.${i}.${path}" data-v`, v.tones, T.tones) : ""}</div>`;
}
/** The form's part for word, words, options, parts, whole, answer and a talk's lines; "" for any other field. */
function lsFieldHtml(i, k, sc) {
  const kind = sc.kind, name = k === "lines" ? "exe.f.lines.talk" : `exe.f.${k}`;
  if (!["word", "words", "options", "parts", "whole", "answer"].includes(k) && !(kind === "talk" && k === "lines")) return "";
  if (!PL.view) plLoad();
  if (k === "answer") return " ";  // chosen beside each answer
  if (k === "word" || k === "whole") return `<fieldset class="exobj"><legend>${esc(tr(name))}</legend>${lsWordHtml(i, k, sc)}</fieldset>`;
  const list = Array.isArray(sc[k]) ? sc[k] : [], lim = EXE_LIST[kind === "talk" ? "talk" : k], full = `scenes.${i}.${k}`, msgs = exFieldMsgs(i, k);
  return `<fieldset class="exlistf${msgs.some((m) => m.lv === "err") ? " bad" : ""}"><legend>${esc(tr(name))} <span class="meta">${list.length} / ${lim.lo}–${lim.hi}</span></legend>
    <ol class="exli">${list.map((_, j) => `<li><span class="exli-n">${k === "options" ? `<input type="radio" name="lsans${i}" data-lsans="${i}" value="${j + 1}" ${sc.answer === j + 1 ? "checked" : ""} aria-label="${esc(`${tr("ls.answer")}: ${j + 1}`)}" title="${esc(tr("ls.answer"))}">` : j + 1}</span><div class="exli-f">${lsWordHtml(i, `${k}.${j}`, sc, { who: kind === "talk", plain: k !== "words" })}</div>
      <span class="exli-a"><button type="button" class="icon sm" data-exlist="${full}" data-op="del" data-j="${j}" ${list.length <= lim.lo ? "disabled" : ""} aria-label="${esc(tr("exe.remove"))}">${ico("x", "sm")}</button></span></li>`).join("")}</ol>
    ${list.length < lim.hi ? `<button type="button" class="sm" data-exlist="${full}" data-op="add">${ico("plus", "sm")}${esc(tr("exe.additem"))}</button>` : ""}${msgs.length ? `<span class="exfmsg">${msgs.map((m) => esc(m.text)).join(" · ")}</span>` : ""}</fieldset>`;
}
/** The live preview of a lesson scene: its words, big. */
function lsMockHtml(s) {
  const T = lsTongue(exDoc()?.learn?.lang), w = s.word || s.whole || {}, line = (x) => `${x?.t ? `<b>${esc(x.t)}</b> ` : ""}${x?.read ? `<i>${esc(x.read)}</i> ` : ""}<span>${esc(x?.ja || "")}</span>`;
  const list = s.words || s.options || s.parts || (s.kind === "talk" ? s.lines : null) || (s.kind === "rank" ? s.items : []) || [];
  return `<div class="ls-mock k-${esc(s.kind)}">${w.t || w.ja ? `<div class="ls-card">${`<b>${esc(w.t || w.ja)}</b>`}${w.read ? `<i>${esc(w.read)}</i>` : ""}${w.t && s.kind !== "quiz" ? `<span>${lsTones(w.tones, T?.tones, 16, 22)}${esc(w.ja || "")}</span>` : ""}</div>` : ""}
    ${list.length ? `<ul>${list.map((x, j) => `<li class="${s.kind === "talk" ? x.who || "a" : ""}${s.kind === "quiz" && s.answer === j + 1 ? " right" : ""}">${line(x)}</li>`).join("")}</ul>` : ""}</div>`;
}

/* ---------- the person's own voice, one line at a time ---------- */
const lsKey = (doc) => JSON.stringify([doc?.lang, doc?.learn, doc?.voice, (doc?.scenes || []).map((s) => [s.kind, s.ja, s.say, s.word, s.words, s.options, s.answer, s.lines, s.parts, s.whole, s.items])]);
async function lsLoad(doc) {
  const key = lsKey(doc);
  if (LS.linesFor === key) return;
  LS.linesFor = key;
  try { const v = await post("/api/explainers/lines", { script: doc }); if (LS.linesFor === key) LS.lines = v; } catch (e) { if (LS.linesFor === key) LS.lines = { lines: [], error: e.message }; }
  lsPaint();
}
function lsPaint() { const box = document.getElementById("lsRec"), doc = page === "explainer" ? exDoc() : null; if (box && doc) box.innerHTML = lsRecHtml(doc); }
function lsVoiceHtml(doc) {
  if (!doc?.learn && doc?.voice !== "own" && doc?.voice?.kind !== "own" && !LS.open) return `<div class="ls-voice"><button type="button" class="linkbtn" data-lsopen="1">${ico("mic", "sm")}${esc(tr("ls.lines"))}</button></div>`;
  return `<details class="ls-voice" ${LS.shut ? "" : "open"} id="lsVoice"><summary>${ico("mic", "sm")}<b>${esc(tr("ls.lines"))}</b>${why("ls.voicewhy")}</summary><div id="lsRec">${lsRecHtml(doc)}</div></details>`;
}
function lsRecHtml(doc) {
  setTimeout(() => lsLoad(doc), 0);
  const v = LS.lines;
  if (!v) return `<div class="skel"><i></i></div>`;
  if (v.error) return `<p class="warnline">${ico("alert", "sm")} ${esc(tr("ls.err"))} <button type="button" data-lsagain="1" data-kind="quiet">${esc(tr("sys.retry"))}</button></p>`;
  const r = LS.rec, got = v.lines.filter((x) => x.recorded).length, silent = v.lines.filter((x) => !x.recorded && !x.voice), T = lsTongue(silent[0]?.lang), cost = lsCost(doc);
  return `<p class="ls-count"><span class="meta">${esc(tr("ls.rec", { n: got, m: v.lines.length }))}</span>${silent.length ? `<span class="ls-need">${ico("info", "sm")} ${esc(tr("ls.novoice", { l: T ? plIn(T.name) : silent[0].lang }))}</span>` : ""}${cost ? `<span class="meta">${esc(cost)}</span>` : ""}</p>${r?.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(r.err)}</p>` : ""}
    <ol>${v.lines.map((x, j) => { const on = r && r.line === x.line && !r.err; return `<li class="${x.recorded ? "ok" : x.voice ? "" : "need"}${on ? " on" : ""}"><span lang="${esc(x.lang)}">${esc(x.line)}</span><span class="pf-recs">${x.recorded && !on ? `<button type="button" class="icon" data-lshear="${j}" title="${esc(tr("ls.hear"))}" aria-label="${esc(tr("ls.hear"))}">${ico("play", "sm")}</button><button type="button" class="icon" data-lsdrop="${j}" title="${esc(tr("ls.drop"))}" aria-label="${esc(tr("ls.drop"))}">${ico("x", "sm")}</button>` : ""}
      <button type="button" data-lsrec="${j}" data-kind="quiet" ${(r && !on && !r.err) || r?.saving ? "disabled" : ""} aria-label="${esc(`${tr(on ? "pf_a.saving" : x.recorded ? "pf_a.again" : "pf_a.rec")}: ${x.line}`)}">${ico(on ? "pause" : "mic", "sm")}<span ${on ? 'id="lsClock"' : ""}>${esc(on ? (r.saving ? tr("pf_a.saving") : tr("pf_a.stop", { s: 0 })) : tr(x.recorded ? "pf_a.again" : "pf_a.rec"))}</span></button></span></li>`; }).join("")}</ol>`;
}
async function lsSend(line, blob) {
  const res = await sendRaw(`/api/explainers/voice?${new URLSearchParams({ line })}`, { method: "POST", headers: { "content-type": "application/octet-stream" }, ...(blob ? { body: blob } : {}) }), v = await res.json();
  if (!res.ok) throw new Error(plainError(v.error, res.status));
  const x = LS.lines?.lines.find((l) => l.line === line);
  if (x) { delete x.recorded; delete x.file; Object.assign(x, blob ? { recorded: true, file: v.file, v: Date.now() } : {}); }
}
async function lsRecord(line) {
  if (LS.rec?.line === line && LS.rec.media) { LS.rec.media.stop(); return; }
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) { LS.rec = { err: tr("pf_a.mic.old") }; lsPaint(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: true, autoGainControl: true } }); }
  catch (err) { LS.rec = { err: tr(err.name === "NotFoundError" ? "pf_a.mic.none" : "pf_a.mic.no") }; lsPaint(); return; }
  const media = new MediaRecorder(stream), parts = [], r = LS.rec = { line, media }, t0 = performance.now();
  const clock = setInterval(() => {
    const s = Math.floor((performance.now() - t0) / 1000), el = document.getElementById("lsClock");
    if (el && !r.saving) el.textContent = tr("pf_a.stop", { s });
    if (s >= 20 && media.state === "recording") media.stop();  // one line is a few seconds
  }, 250);
  media.ondataavailable = (e) => parts.push(e.data);
  media.onstop = async () => {
    clearInterval(clock); stream.getTracks().forEach((t) => t.stop());
    r.saving = true; lsPaint();
    try { await lsSend(line, new Blob(parts)); LS.rec = null; } catch (err) { LS.rec = { err: err.message }; }
    lsPaint();
  };
  media.start();
  lsPaint();
}

/* ---------- what the presses do ---------- */
document.addEventListener("input", (e) => {
  const d = e.target.dataset;
  if (!d?.lsf || page !== "explainer") return;
  const [k, p] = d.lsf.split(".");
  if (p) { LS.words[k] = { ...(typeof LS.words[k] === "object" ? LS.words[k] : {}), [p]: e.target.value }; LS.at = k; } else LS.words[k] = e.target.value;
  LS.err = ""; lsSide();
});
document.addEventListener("focusin", (e) => { const k = e.target.dataset?.lsf; if (k?.includes(".") && page === "explainer") { LS.at = k.split(".")[0]; lsSide(); } });
document.addEventListener("change", (e) => {
  if (page !== "explainer") return;
  if (e.target.id === "lsLearn") { LS.learn = e.target.value; LS.words = {}; LS.err = ""; try { localStorage.setItem("lsLearn", LS.learn); } catch { /* a private window keeps nothing */ } renderHome(true); return; }
  if (e.target.dataset?.lsans != null) { const doc = exClone(exDoc()); exSetPath(doc, `scenes.${e.target.dataset.lsans}.answer`, Number(e.target.value)); exCommit(doc); }
});
document.addEventListener("toggle", (e) => { if (e.target.id === "lsVoice") LS.shut = !e.target.open; }, true);
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-lsgroup],[data-lsex],[data-lstone],[data-lsedit],[data-lsrec],[data-lshear],[data-lsdrop],[data-lsagain],[data-lsopen],[data-lsv]");
  if (!t || page !== "explainer") return;
  const d = t.dataset, line = (j) => LS.lines?.lines[+j];
  if (d.lsgroup) {
    LS.group = d.lsgroup; LS.err = ""; PL.err = "";
    const first = PL.view.recipes.find((x) => lsGroupOf(x) === d.lsgroup);
    if (first) PL.recipe = first.id;
    LS.words = {}; LS.at = ""; renderHome(true);
  } else if (d.lsex) { LS.words = exClone(lsRecipe()?.examples?.[lsRecipe().group === "language" ? LS.learn : ""] || {}); LS.err = ""; LS.at = ""; renderHome(true); }
  else if (d.lstone) { const v = LS.words[d.lstone] = { ...(LS.words[d.lstone] || {}) }; v.tones = d.v === "-" ? (v.tones || []).slice(0, -1) : [...(v.tones || []), d.v].slice(0, 8); LS.at = d.lstone; renderHome(true); }
  else if (d.lsedit) { const doc = exClone(exDoc()), was = exGet(doc, `${d.lsedit}.tones`) || [], next = d.v === "-" ? was.slice(0, -1) : [...was, d.v].slice(0, 8); exSetPath(doc, `${d.lsedit}.tones`, next.length ? next : undefined); exCommit(doc); }
  else if (d.lsrec != null) lsRecord(line(d.lsrec).line);
  else if (d.lshear != null) { const x = line(d.lshear); LS.play?.pause(); LS.play = new Audio(`/api/explainers/voice?file=${encodeURIComponent(x.file)}&v=${x.v || 0}`); LS.play.play().catch(() => {}); }
  else if (d.lsdrop != null) { try { await lsSend(line(d.lsdrop).line, null); } catch (err) { LS.rec = { err: err.message }; } lsPaint(); }
  else if (d.lsagain) { LS.linesFor = ""; LS.lines = null; lsPaint(); }
  else if (d.lsv) lsVoiceDo(d.lsv);
  else if (d.lsopen) { LS.open = true; renderHome(true); }
});
document.addEventListener("submit", async (e) => {
  if (e.target.matches?.("[data-lsaddv]")) { e.preventDefault(); lsAddVoice(e.target); return; }
  if (!e.target.matches?.("[data-lsform]")) return;
  e.preventDefault();
  if (PL.busy) return;
  PL.busy = "go"; LS.err = ""; renderHome(true);
  const at = EX.at, r = lsRecipe();
  try {
    const v = await post("/api/pulls/script", { recipe: r.id, fields: LS.words, look: PL.look, learn: r.group === "language" ? LS.learn : "", lang: plLang() });
    if (EX.sel === "new" && EX.at === at && EX.start) { EX.start = false; EX.res = null; EXE.scene = 0; EXE.view = "live"; EXE.tab = "board"; LS.words = {}; LS.at = ""; LS.shut = false; PL.look = ""; PL.open = ""; exCommit(v.script, false); }
  } catch (err) { LS.err = err.message; }
  PL.busy = ""; if (page === "explainer" && atHome()) renderHome(true);
});
