/* ---------- An app's own films, scene by scene (22 Dec 2026) ----------
   The short intro shows an app; a story explains it: what is pressed, and what comes of it (py/studio/film_story.py). The
   row above the video holds the intro and every story; a story's tab shows its scenes as pictures. A person presses the
   picture where the app is pressed, and the next picture where the result is. PV.story: the open one, "" for the intro. */
Object.assign(I18N.en, {
  "st.row": "Videos of this app", "st.intro": "Intro", "st.new": "New video", "st.newtip": "A new video from your pictures: a tour, or one feature step by step.", "st.tab": "Scenes", "st.tour": "Tour",
  "st.look": "Show", "st.tap": "Press", "st.type": "Type", "st.does": "What happens", "st.at": "Press the picture where the app is pressed", "st.lookat": "Press the picture where to look", "st.pic": "Picture", "st.after": "Then", "st.none": "No picture",
  "st.words": "On the screen", "st.say": "The voice says", "st.name": "Name", "st.scene": "Scene {n}: {w}", "st.left": "Move earlier", "st.right": "Move later", "st.drop": "Remove this scene", "st.add": "Add a scene", "st.dropall": "Delete this video", "st.sure": "Press again to delete it", "st.saved": "Saved.", "st.names": "How names are said", "st.nameswhy": "A Japanese voice reads names in Latin letters badly. Write them in kana. The words on the screen stay as they are.", "st.reads": "in kana", "st.need": "\"{w}\" needs a picture for after the press.",
});
Object.assign(I18N.ja, {
  "st.row": "このアプリの動画", "st.intro": "紹介", "st.new": "新しい動画", "st.newtip": "画像から新しい動画を作ります。ひととおりの紹介でも、機能ひとつの説明でも。", "st.tab": "場面", "st.tour": "ひととおり",
  "st.look": "見せる", "st.tap": "押す", "st.type": "入力", "st.does": "すること", "st.at": "押す場所をクリック", "st.lookat": "見せたい場所をクリック", "st.pic": "画像", "st.after": "その後", "st.none": "画像なし",
  "st.words": "画面の言葉", "st.say": "ナレーション", "st.name": "名前", "st.scene": "場面{n}：{w}", "st.left": "前へ", "st.right": "後ろへ", "st.drop": "この場面を削除", "st.add": "場面を追加", "st.dropall": "この動画を削除", "st.sure": "もう一度押すと削除します", "st.saved": "保存しました。", "st.names": "名前の読み方", "st.nameswhy": "日本語の声は、アルファベットの名前をうまく読めません。カタカナで書いてください。画面の言葉は変わりません。", "st.reads": "カタカナで", "st.need": "「{w}」には、押した後の画像が必要です。",
});
PV.story = ""; PV.st = null; PV.drafts = {};  // drafts: what was typed and is not saved yet, by app and story, kept while the page is open
/** The format, and the story when one is open: the key of fits, renders, versions and jobs. */
const pvKey = () => (PV.preset ? PV.preset + (PV.story ? `--${PV.story}` : "") : "");
const stFind = (id) => (PV.kit?.stories || []).find((s) => s.id === id);
/** The open story as it is being edited: a copy, until it is saved. */
function stNow() {
  if (!PV.story || !stFind(PV.story)) { PV.st = null; return null; }
  const key = `${PV.kit.name}|${PV.story}`;
  if (PV.st?.key !== key) PV.st = PV.drafts[key] || { key, id: PV.story, sel: 0, dirty: false, edits: 0, s: structuredClone(stFind(PV.story)) };
  return PV.st;
}
const stPics = () => [...(PV.kit?.screens || []).filter((x) => x.after).map((x) => ({ id: x.id, name: x.caption || x.surface || x.id, thumb: x.after.thumb, w: x.after.width, h: x.after.height })), ...(PV.kit?.recordings || []).map((r) => ({ id: r.id, name: r.caption || r.surface || r.id, thumb: r.file?.thumb, w: r.file?.width, h: r.file?.height, clip: true }))];
const stImg = (id) => { const p = stPics().find((x) => x.id === id); return p?.thumb ? `<img src="${pvFile(PV.kit.name, p.thumb)}" alt="" loading="lazy">` : ico("type", "sm"); };
function stFilmsHtml(k) {
  const one = (id, name, pic) => {
    const made = Object.keys(k.renders || {}).find((x) => (id ? x.endsWith(`--${id}`) : !x.includes("--"))), fit = k.fits?.[id ? `${PV.preset}--${id}` : PV.preset];
    return `<button type="button" role="radio" aria-checked="${PV.story === id}" data-stopen="${esc(id)}" class="${made ? "made" : ""}">${pic}<b>${esc(name)}</b>${fit?.ok ? `<small>${esc(tr("pf_a.sec", { n: Math.round(fit.seconds) }))}</small>` : ""}</button>`;
  };
  return `<div class="ve-films" role="radiogroup" aria-label="${esc(tr("st.row"))}">${one("", tr("st.intro"), ico("sparkle", "sm"))}${(k.stories || []).map((s) => one(s.id, s.title || s.id, stImg(s.scenes.find((x) => x.pic)?.pic))).join("")}
    ${stPics().length && (k.stories || []).length < 8 ? `<button type="button" class="ve-newfilm" data-stnew="1" title="${esc(tr("st.newtip"))}" data-kind="make">${ico("plus", "sm")}<b>${esc(tr("st.new"))}</b></button>` : ""}</div>`;
}
/** One picture to press on. what: "at" (where it is pressed) or "look" (where the result is). */
function stPicHtml(field, what, s) {
  const p = stPics().find((x) => x.id === s[field]), b = s[what], opt = (v, t) => `<option value="${esc(v)}" ${(s[field] || "") === v ? "selected" : ""}>${esc(t)}</option>`;
  return `<div class="st-pic">${p ? `<button type="button" class="st-hit" data-sthit="${what}" title="${esc(tr(what === "at" ? "st.at" : "st.lookat"))}" aria-label="${esc(tr(what === "at" ? "st.at" : "st.lookat"))}" style="aspect-ratio:${p.w || 9} / ${p.h || 16}"><img src="${pvFile(PV.kit.name, p.thumb)}" alt="">${b ? `<i class="${what}" style="left:${b.x * 100}%;top:${b.y * 100}%;width:${b.w * 100}%;height:${b.h * 100}%"></i>` : ""}</button>` : `<div class="st-hit empty">${ico("type")}</div>`}
    <select data-stset="${field}" aria-label="${esc(tr(field === "to" ? "st.after" : "st.pic"))}">${opt("", tr(field === "to" ? "st.after" : "st.none"))}${stPics().filter((x) => field === "pic" || !x.clip).map((x) => opt(x.id, x.name)).join("")}</select></div>`;
}
function stHtml() {
  const st = stNow();
  if (!st) return "";
  const all = st.s.scenes, n = Math.min(st.sel, all.length - 1), s = all[n], does = s.do || "look", clip = stPics().find((x) => x.id === s.pic)?.clip;
  const act = (id, icon, key, off) => `<button type="button" class="icon" data-stdo="${id}" ${off ? "disabled" : ""} title="${esc(tr(key))}" aria-label="${esc(tr(key))}">${ico(icon)}</button>`;
  return `<div class="st" id="stBox"><ol class="st-row">${all.map((x, i) => `<li><button type="button" data-stsel="${i}" ${i === n ? 'aria-current="step"' : ""} aria-label="${esc(tr("st.scene", { n: i + 1, w: x.words || x.say || "" }))}">${stImg(x.pic)}<i>${i + 1}</i></button></li>`).join("")}
      ${all.length < 16 ? `<li><button type="button" class="add icon" data-stdo="add" title="${esc(tr("st.add"))}" aria-label="${esc(tr("st.add"))}">${ico("plus")}</button></li>` : ""}</ol>
    <div class="st-tools">${pfSeg("stdo", "tap", tr("st.does"), [["look", tr("st.look"), ico("eye", "sm")], ["tap", tr("st.tap"), ico("tap", "sm")], ["type", tr("st.type"), ico("type", "sm")]], does).replace("pf-row", "pf-row st-does")}${act("left", "left", "st.left", !n)}${act("right", "right", "st.right", n === all.length - 1)}${act("drop", "trash", "st.drop", all.length < 2)}</div>
    <div class="st-pics">${stPicHtml("pic", does === "look" ? "look" : "at", s)}${does === "look" || clip ? "" : `${ico("right")}${stPicHtml("to", "look", s)}`}</div>
    <label><span>${esc(tr("st.words"))}</span><input data-stset="words" maxlength="60" autocomplete="off" value="${esc(s.words || "")}"></label>
    <label><span>${esc(tr("st.say"))}</span><textarea data-stset="say" maxlength="220" rows="3">${esc(s.say || "")}</textarea></label>
    <div class="ve-save"><button type="button" class="primary" data-stdo="save" data-kind="do" ${st.dirty ? "" : "disabled"}>${ico("check", "sm")}${esc(tr("pv_a.save"))}</button><input class="st-name" data-stset="title" maxlength="60" value="${esc(st.s.title || "")}" aria-label="${esc(tr("st.name"))}" title="${esc(tr("st.name"))}">${act("dropall", "trash", st.sure ? "st.sure" : "st.dropall")}</div></div>`;
}
function stPaint(keep = "") {
  const box = document.getElementById("stBox");
  if (!box) return;
  const at = box.querySelector(".st-row")?.scrollLeft || 0;
  box.outerHTML = stHtml();
  const now = document.getElementById("stBox"), row = now.querySelector(".st-row");
  row.scrollLeft = at;
  row.querySelector("[aria-current]")?.scrollIntoView({ block: "nearest", inline: "nearest" });
  if (keep) now.querySelector(keep)?.focus();
}
function stDirty() { PV.st.dirty = true; PV.st.edits++; PV.drafts[PV.st.key] = PV.st; const b = document.querySelector('[data-stdo="save"]'); if (b) b.disabled = false; }
/** Every story goes in one request, so what the page shows is what is kept. */
async function stSave(list) {
  const name = PV.kit.name, kit = await post("/api/product/kit", { name, stories: list });
  if (PV.kit?.name === name) PV.kit = { ...PV.kit, ...kit }; PV.plan = null; PV.planOf = "";
}
/** Before a video is made: what was typed is kept first. false: it could not be. */
async function stKeep() {
  const st = stNow();
  if (!st?.dirty) return true;
  const bad = st.s.scenes.find((s) => ["tap", "type"].includes(s.do) && !s.to && !stPics().find((p) => p.id === s.pic)?.clip);
  if (bad) { st.sel = st.s.scenes.indexOf(bad); stPaint('[data-stset="to"]'); toast(`${ico("alert", "sm")} ${esc(tr("st.need", { w: bad.words || bad.say || st.sel + 1 }))}`, 7000); return false; }
  const sent = st.edits;
  try {
    await stSave(PV.kit.stories.map((x) => (x.id === st.id ? st.s : x)));
    if (st.edits === sent) { st.dirty = false; delete PV.drafts[st.key]; }  // typed while it was being kept: still to save
    return true;
  }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); return false; }
}
function stOpen(id) {
  Object.assign(PV, { story: id, st: null, plan: null, planOf: "", old: null });
  if (id && PV.view?.presets?.[PV.preset]?.frame === "none") PV.preset = "social-9x16";
  if (id) PV.tab = "words"; else if (PV.tab === "words") PV.tab = "video";
  renderHome(true); pvPlan();
}
async function stNew() {
  const had = PV.kit.stories || []; let n = had.length + 1;
  while (had.some((s) => s.id === `film-${n}`) || (PV.kit.versions || []).some((v) => String(v.preset).endsWith(`--film-${n}`))) n++;
  const shots = stPics().slice(0, 6), ja = PV.kit.filmChoices?.lang === "ja";
  try { await stSave([...had, { id: `film-${n}`, kind: "tour", title: ja ? I18N.ja["st.tour"] : I18N.en["st.tour"], scenes: shots.map((p) => { const w = PV.kit.screens.find((x) => x.id === p.id)?.caption || PV.kit.reads?.[p.id] || ""; return { pic: p.id, ...(w ? { words: w.slice(0, 60) } : {}) }; }) }]); stOpen(`film-${n}`); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
}
async function stDo(what) {
  const st = stNow(), all = st?.s.scenes;
  if (!st) return;
  if (what === "save") { if (await stKeep()) { toast(`${ico("check", "sm")} ${esc(tr("st.saved"))}`, 3000); renderHome(true); pvPlan(); } return; }
  if (what === "dropall") {
    if (!st.sure) { st.sure = true; toast(esc(tr("st.sure")), 4000); setTimeout(() => { st.sure = false; }, 5000); return; }
    try { await stSave(PV.kit.stories.filter((x) => x.id !== st.id)); delete PV.drafts[st.key]; stOpen(""); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    return;
  }
  const n = st.sel;
  if (what === "add") { all.splice(n + 1, 0, { pic: all[n].to || all[n].pic || stPics()[0]?.id, words: "" }); st.sel = n + 1; }
  if (what === "drop") { all.splice(n, 1); st.sel = Math.max(0, n - 1); }
  if (what === "left" || what === "right") { const to = n + (what === "left" ? -1 : 1); [all[n], all[to]] = [all[to], all[n]]; st.sel = to; }
  stDirty(); stPaint(what === "add" ? '[data-stset="words"]' : "");
}
/** Names a voice may get wrong, each with a box for how it is said. n: the settings now. */
function stNamesHtml(n) {
  const say = n.voice.say || {}, rows = (PV.plan?.names || []).filter((x) => !x.sure || x.own || say[x.word]);
  return n.voice.kind !== "computer" || !rows.length ? "" : `<div class="pf-more st-names"><p><b>${esc(tr("st.names"))}</b> ${why("st.nameswhy")}</p>${rows.map((x) => `<label class="${say[x.word] || x.sure ? "" : "ask"}"><span>${esc(x.word)}</span><input data-stread="${esc(x.word)}" maxlength="60" autocomplete="off" placeholder="${esc(tr("st.reads"))}" value="${esc(say[x.word] || x.say || "")}"></label>`).join("")}</div>`;
}
document.addEventListener("click", (e) => {
  if (page !== "product" || !PV.kit) return;
  const hit = (k) => e.target.closest?.(`[data-${k}]`);
  if (hit("stopen")) { const id = hit("stopen").dataset.stopen; if (id !== PV.story) stKeep().then(() => stOpen(id)); return; }  // what could not be kept waits as a draft
  if (hit("stnew")) { stKeep().then((ok) => { if (ok) stNew(); }); return; }
  if (hit("stsel")) { stNow().sel = Number(hit("stsel").dataset.stsel); stPaint(); return; }
  if (hit("stdo")) { stDo(hit("stdo").dataset.stdo); return; }
  const pic = hit("sthit");
  if (pic && e.detail) {  // a press with the mouse or a finger; the box lands around it
    const r = pic.getBoundingClientRect(), s = stNow().s.scenes[stNow().sel], what = pic.dataset.sthit, had = s[what] || (what === "at" ? { w: 0.3, h: 0.06 } : { w: 0.8, h: 0.3 });
    const put = (at, size) => Math.round(Math.min(Math.max(at - size / 2, 0), 1 - size) * 1e4) / 1e4;
    s[what] = { x: put((e.clientX - r.left) / r.width, had.w), y: put((e.clientY - r.top) / r.height, had.h), w: had.w, h: had.h };
    stDirty(); stPaint(`[data-sthit="${what}"]`);
  }
});
document.addEventListener("input", (e) => {
  const f = e.target.closest?.("input[data-stset], textarea[data-stset]"); if (!f || !stNow()) return;
  const st = stNow(), k = f.dataset.stset, on = k === "title" ? st.s : st.s.scenes[st.sel];
  if (f.value.trim()) on[k] = f.value; else delete on[k];
  stDirty();
});
document.addEventListener("change", (e) => {
  if (page !== "product") return;
  const read = e.target.closest?.("[data-stread]"), pick = e.target.closest?.("select[data-stset]"), does = e.target.closest?.('[data-pfseg="stdo"]');
  if (read) { const say = { ...(pfNow().voice.say || {}) }; if (read.value.trim()) say[read.dataset.stread] = read.value.trim(); else delete say[read.dataset.stread]; pfSet({ voice: { say } }); return; }
  if (!(pick || does) || !stNow()) return;
  const s = stNow().s.scenes[stNow().sel];
  if (does) {
    if (does.value === "look") { delete s.do; delete s.at; delete s.to; } else { s.do = does.value; s.at = s.at || { x: 0.35, y: 0.82, w: 0.3, h: 0.06 }; }
  } else if (pick.value) { s[pick.dataset.stset] = pick.value; delete s[pick.dataset.stset === "to" || !s.do ? "look" : "at"]; if (s.do && !s.at) s.at = { x: 0.35, y: 0.82, w: 0.3, h: 0.06 }; } else delete s[pick.dataset.stset];
  stDirty(); stPaint();
});
