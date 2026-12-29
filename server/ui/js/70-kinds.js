/* ---------- What kind of video (29 Dec 2026, py/studio/kinds.py) ----------
   The owner: "video types could be better categorized … advertisement, explainer, viral video, teaching, animation … because it
   affects the pipeline and reel generation later". So Make asks the same first question as the setup chat: up to three broad
   kinds, as pictures. They are a setting of the project; new videos take turns at them, and the cut, pace, sound and words
   follow. Two kinds are made best on a page of their own, and that is said with the way there. */
const VK = { v: /** @type {any} */ (null), open: false, busy: false, err: "" };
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
  return (VK.v?.kinds || []).filter((k) => on.includes(k.id) && k.page).map((k) => `<a${cls ? ` class="${cls}" data-kind="open"` : ""} href="${cls && k.page === "explainers" ? "#/explainer/new" : VK_PAGE[k.page]}">${cls ? esc(tr("vk.go." + k.id)) : `${esc(tr("vk.own." + k.id))} ›`}</a>`).join(" ");
}
function vkHtml() {
  if (!VK.v) { vkLoad(); return ""; }
  const on = VK.v.chosen, open = VK.open || !on.length, show = VK.v.kinds.filter((k) => open || on.includes(k.id));
  const own = vkOwnHtml(on);
  return `<div class="mk-step vk-h"><b>${esc(tr("vk.h"))}</b> <span class="meta">${esc(on.length > 1 ? tr("vk.turns") : on.length ? spSay(VK.v.kinds.find((k) => k.id === on[0]).about) : tr("vk.none"))}</span>${why("vk.why")}<span class="grow"></span>
      ${on.length ? `<button type="button" class="linkbtn" data-vkopen aria-expanded="${open}">${esc(tr(open ? "vk.done" : "vk.change"))}</button>` : ""}</div>
    <div class="vk${open ? " open" : ""}" role="group" aria-label="${esc(tr("vk.h"))}">${show.map((k) => `<button type="button" class="${on.includes(k.id) ? "on" : ""}" data-vk="${k.id}" data-kind="quiet" aria-pressed="${on.includes(k.id)}" title="${esc(spSay(k.about))}">${cvScene(k.id)}<b>${esc(spSay(k.name))}</b>${on.includes(k.id) ? ico("check", "sm") : ""}</button>`).join("")}</div>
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
  const b = e.target.closest?.("[data-vk], [data-vkopen]"); if (!b) return;
  if (b.dataset.vk) return void vkPick(b.dataset.vk);
  VK.open = !(VK.open || !VK.v.chosen.length); renderHome(true);
});
Object.assign(I18N.en, {
  "vk.h": "What kind of video?", "vk.none": "Pick up to three. Until then, any kind is made.", "vk.turns": "New videos take turns.", "vk.change": "Change", "vk.done": "Done",
  "vk.why": "The kind decides how a video is cut, how fast it goes, what you hear and how the words sit. A cut or mood you choose yourself below always counts first. When your footage cannot carry a part, a plainer one is used, and the video says so in Review.",
  "vk.go.explainer": "Make an explainer with drawings", "vk.go.animation": "Make a drawn video, no filming", "vk.go.product": "Make a film of the app",
  "vk.own.explainer": "Explainers with a voice and drawings have their own page", "vk.own.animation": "Drawn animations are made in Explainers", "vk.own.product": "Films of an app or a website have their own page",
});
Object.assign(I18N.ja, {
  "vk.h": "どんな種類の動画？", "vk.none": "3つまで選べます。選ぶまでは、いろいろな種類を作ります。", "vk.turns": "新しい動画は、順番にこの種類で作ります。", "vk.change": "変える", "vk.done": "閉じる",
  "vk.why": "種類によって、つなぎ方、テンポ、音、文字の出し方が変わります。下でご自分が選んだ長さや雰囲気が優先です。素材が足りないときは、ひかえめな形に変え、確認ページにそう書きます。",
  "vk.go.explainer": "絵で説明する動画を作る", "vk.go.animation": "撮影なしで、絵の動画を作る", "vk.go.product": "アプリの動画を作る",
  "vk.own.explainer": "声と絵の解説動画は、専用のページで作れます", "vk.own.animation": "絵のアニメーションは「解説」で作れます", "vk.own.product": "アプリやサイトの動画は、専用のページで作れます",
});
