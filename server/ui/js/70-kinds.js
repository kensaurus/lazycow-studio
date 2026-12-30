/* ---------- What kind of video (29 Dec 2026, py/studio/kinds.py) ----------
   The owner: "video types could be better categorized … advertisement, explainer, viral video, teaching, animation … because it
   affects the pipeline and reel generation later". So Make asks the same first question as the setup chat: up to three broad
   kinds, as pictures. They are a setting of the project; new videos take turns at them, and the cut, pace, sound and words
   follow. Some kinds are made best on a page of their own, and that is said with the way there.
   Twenty-four kinds since 30 Dec 2026, in four groups of six: one group open at a time, the chosen ones in sight whatever is open.
   The setup chat draws the same tabs (67-canvas.js cvKindsHtml). */
const VK = { v: /** @type {any} */ (null), open: false, busy: false, err: "", tab: { make: "", chat: "" }, slid: "" };
const VK_PAGE = { explainers: "#/explainer", products: "#/product" };
async function vkLoad() {
  if (VK.v || VK.busy) return;
  VK.busy = true;
  try { VK.v = await api("/api/kinds"); } catch { VK.v = null; }
  VK.busy = false; if (VK.v && atHome()) renderHome(true);
}
const vkName = (id) => spSay(VK.v?.kinds.find((k) => k.id === id)?.name);
/** Kinds that are made best on a page of their own (drawn scenes need no footage at all): the way there. */
function vkOwnHtml(on, cls = "") {
  return (VK.v?.kinds || []).filter((k) => on.includes(k.id) && k.page).map((k) => `<a${cls ? ` class="${cls}" data-kind="open"` : ""} href="${k.go || (cls && k.page === "explainers" ? "#/explainer/new" : VK_PAGE[k.page])}">${cls ? esc(tr("vk.go." + k.id)) : `${esc(tr("vk.own." + k.id))} ›`}</a>`).join(" ");
}
/** The groups with their kinds. A list without groups (an older server) is one group, and then there are no tabs. */
const vkGroups = (kinds = [], groups = []) => { const gs = groups.map((g) => ({ ...g, kinds: kinds.filter((k) => k.group === g.id) })).filter((g) => g.kinds.length); return gs.length ? gs : [{ id: "", name: { en: "", ja: "" }, kinds }]; };
/** The open group: the one pressed last, else the one with the first choice in it. */
const vkOpen = (gs, on, where) => gs.find((g) => g.id === VK.tab[where]) || gs.find((g) => g.kinds.some((k) => k.id === on[0])) || gs[0];
/** The tabs, each with how many of the choices are inside. */
const vkTabs = (gs, at, on, where) => gs.length < 2 ? "" : `<div class="vk-tabs" role="tablist" aria-label="${esc(tr("vk.h"))}">${gs.map((g) => { const n = g.kinds.filter((k) => on.includes(k.id)).length;
  return `<button type="button" role="tab" id="vkt-${where}-${g.id}" class="vk-g-${g.id}" data-vktab="${g.id}" data-vkin="${where}" data-kind="quiet" aria-selected="${g === at}" aria-controls="vkp-${where}" tabindex="${g === at ? 0 : -1}"><span>${esc(spSay(g.name))}</span>${n ? `<i>${n}</i>` : ""}</button>`; }).join("")}</div>`;
/** What the panel under the tabs carries: its name, its colour and the side it comes in from. */
const vkPanel = (gs, at, where) => gs.length < 2 ? `role="group" aria-label="${esc(tr("vk.h"))}"` : `role="tabpanel" id="vkp-${where}" aria-labelledby="vkt-${where}-${at.id}"${VK.slid ? ` data-slid="${VK.slid}"` : ""}`;
/** The three places for a choice, always in sight; a press takes one out again. `more` is what a cell needs to be pressed on its page. */
const vkSlots = (on, kinds, most, more, empty = true) => { const has = on.map((id) => kinds.find((k) => k.id === id)).filter(Boolean);
  return `<div class="vk-slots">${has.map((k) => `<button type="button" class="on" ${more(k)} data-slot="1" data-kind="quiet" aria-label="${esc(tr("vk.out", { k: spSay(k.name) }))}">${cvScene(k.id)}<b>${esc(spSay(k.name))}</b>${ico("x", "sm")}</button>`).join("")}${empty ? Array.from({ length: Math.max(0, most - has.length) }, (_, i) => `<span aria-hidden="true">${has.length + i + 1}</span>`).join("") : ""}</div>`; };
function vkHtml() {
  if (!VK.v) { vkLoad(); return ""; }
  const on = VK.v.chosen, open = VK.open || !on.length, gs = vkGroups(VK.v.kinds, VK.v.groups), at = vkOpen(gs, on, "make");
  const own = vkOwnHtml(on);
  return `<div class="mk-step vk-h"><b>${esc(tr("vk.h"))}</b> <span class="meta">${esc(on.length > 1 ? tr("vk.turns") : on.length ? spSay(VK.v.kinds.find((k) => k.id === on[0]).about) : tr("vk.none"))}</span>${why("vk.why")}<span class="grow"></span>
      ${on.length ? `<button type="button" class="linkbtn" data-vkopen aria-expanded="${open}">${esc(tr(open ? "vk.done" : "vk.change"))}</button>` : ""}</div>
    ${vkSlots(on, VK.v.kinds, VK.v.most, (k) => `data-vk="${k.id}"`, open)}
    ${open ? `${vkTabs(gs, at, on, "make")}<div class="vk vk-g-${at.id}" ${vkPanel(gs, at, "make")}>${at.kinds.map((k) => `<button type="button" class="${on.includes(k.id) ? "on" : ""}" data-vk="${k.id}" data-kind="quiet" aria-pressed="${on.includes(k.id)}">${cvScene(k.id)}<span><b>${esc(spSay(k.name))}</b><small>${esc(spSay(k.about))}</small></span>${on.includes(k.id) ? ico("check", "sm") : ""}</button>`).join("")}</div>` : ""}
    ${VK.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(VK.err)}</p>` : ""}
    ${own ? `<p class="meta vk-own">${own}</p>` : ""}`;
}
async function vkPick(id) {
  if (VK.busy) return;
  const was = VK.v, on = was.chosen.includes(id) ? was.chosen.filter((x) => x !== id) : [...was.chosen, id].slice(-was.most);  // a fourth takes the place of the first
  Object.assign(VK, { busy: true, err: "", open: true, v: { ...was, chosen: on } }); renderHome(true);
  try { VK.v = await post("/api/kinds", { kinds: on }); } catch (e) { VK.v = was; VK.err = e.message; }
  VK.busy = false; renderHome(true);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-vk], [data-vkopen], [data-vktab]"); if (!b) return;
  if ("vktab" in b.dataset) return vkTurn(b);
  if (b.dataset.vk) return void vkPick(b.dataset.vk);
  VK.open = !(VK.open || !VK.v.chosen.length); renderHome(true);
});
/** Open another group; the pictures come in from the side of its tab. */
function vkTurn(b) {
  const where = b.dataset.vkin, all = [...b.parentElement.children], from = all.findIndex((x) => x.getAttribute("aria-selected") === "true"), to = all.indexOf(b), id = b.id;
  if (from === to) return;
  VK.tab[where] = b.dataset.vktab; VK.slid = to > from ? "r" : "l";
  if (where === "chat") cvPaint(); else renderHome(true);
  VK.slid = ""; document.getElementById(id)?.focus({ preventScroll: true });
}
document.addEventListener("keydown", (e) => {
  const b = e.target.closest?.("[data-vktab]"), all = b && [...b.parentElement.children], i = all?.indexOf(b); if (!b || e.altKey || e.ctrlKey || e.metaKey) return;
  const to = { ArrowRight: (i + 1) % all.length, ArrowLeft: (i - 1 + all.length) % all.length, Home: 0, End: all.length - 1 }[e.key]; if (to === undefined) return;
  e.preventDefault(); e.stopPropagation(); vkTurn(all[to]);
}, true);
Object.assign(I18N.en, {
  "vk.h": "What kind of video?", "vk.none": "Pick up to three. Until then, any kind is made.", "vk.turns": "New videos take turns.", "vk.change": "Change", "vk.done": "Done", "vk.out": "Take out: {k}",
  "vk.why": "The kind decides how a video is cut, how fast it goes, what you hear and how the words sit. A cut or mood you choose yourself below always counts first. When your footage cannot carry a part, a plainer one is used, and the video says so in Review.",
  "vk.go.explainer": "Make an explainer with drawings", "vk.go.animation": "Make a drawn video, no filming", "vk.go.product": "Make a film of the app", "vk.go.language": "Make a language lesson",
  "vk.own.explainer": "Explainers with a voice and drawings have their own page", "vk.own.animation": "Drawn animations are made in Explainers", "vk.own.product": "Films of an app or a website have their own page", "vk.own.language": "Language lessons with a voice and word cards have their own page",
});
Object.assign(I18N.ja, {
  "vk.h": "どんな種類の動画？", "vk.none": "3つまで選べます。選ぶまでは、いろいろな種類を作ります。", "vk.turns": "新しい動画は、順番にこの種類で作ります。", "vk.change": "変える", "vk.done": "閉じる", "vk.out": "外す：{k}",
  "vk.why": "種類によって、つなぎ方、テンポ、音、文字の出し方が変わります。下でご自分が選んだ長さや雰囲気が優先です。素材が足りないときは、ひかえめな形に変え、確認ページにそう書きます。",
  "vk.go.explainer": "絵で説明する動画を作る", "vk.go.animation": "撮影なしで、絵の動画を作る", "vk.go.product": "アプリの動画を作る", "vk.go.language": "語学レッスンを作る",
  "vk.own.explainer": "声と絵の解説動画は、専用のページで作れます", "vk.own.animation": "絵のアニメーションは「解説」で作れます", "vk.own.product": "アプリやサイトの動画は、専用のページで作れます", "vk.own.language": "声と単語カードの語学レッスンは、専用のページで作れます",
});
