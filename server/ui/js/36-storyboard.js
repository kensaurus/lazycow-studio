/* ---------- The storyboard in Review (0.45.0): each line under the picture it is read over ----------
   Most reels sent back had a line over a picture that does not show it, and the words and the pictures stood in two
   separate rows. Here each shot carries its own line. Press a shot: three other clips from the library that suit the
   line (GET /api/storyboard/others), and one press puts a clip in and renders the reel again (POST /api/storyboard/swap,
   py/studio/storyboard.py). An approved or booked reel only shows; Review › Better versions makes a new cut of it. */
const sbBoards = {}, sbOthers = {};
let sbOpen = null, sbBusy = false, sbTyped = null;  // sbOpen: {slug, shot}; sbTyped: words being written, kept over a redraw
const sbKey = (slug, shot) => `${slug}|${shot}`;
function sbLoad(slug) {
  if (sbBoards[slug]) return;
  sbBoards[slug] = "loading";
  api("/api/storyboard?slug=" + encodeURIComponent(slug)).then((v) => { sbBoards[slug] = v; }).catch(() => { sbBoards[slug] = { error: true }; })
    .finally(() => { if (page === "review") renderHome(true); });
}
/** A reel that was made again (here, in the editor or by an agent) is read again. */
function sbForget(slug) { delete sbBoards[slug]; for (const k of Object.keys(sbOthers)) if (k.startsWith(`${slug}|`)) delete sbOthers[k]; }
/** The shots with their lines, or "" until the board is here (the plain strip stands in). */
function sbHtml(slug, shots) {
  sbLoad(slug);
  const v = sbBoards[slug];
  if (!v || v === "loading" || v.error || !v.shots?.length) return "";
  let last = "";
  const cards = v.shots.map((x, i) => {
    const line = x.lines.map((l) => l.ja || l.en).join(" / "), same = line && line === last;
    last = line;
    const on = sbOpen?.slug === slug && sbOpen.shot === x.shot, m = shots?.[i];
    const tip = [tr("sb.shot", { n: x.shot, s: x.sec }), x.shows, x.missing ? tr("sb.missing") : "", x.wrong ? tr("sb.wrong", { w: x.wrong }) : "", v.locked ? "" : tr("sb.tip")].filter(Boolean).join("\n");
    return `<button type="button" class="sbcard${on ? " sel" : ""}${x.wrong || x.missing ? " bad" : ""}" data-sbshot="${x.shot}" data-sbslug="${esc(slug)}" ${v.locked ? "disabled" : ""} aria-expanded="${on}" title="${esc(tip)}" data-kind="open">
      <span class="rvshot" style="background-image:url('${thumb(m?.thumb || x.thumb || "", 120)}&v=${revCache[slug]?.v || 0}')">${x.wrong || x.missing ? `<i class="rvface">${ico("alert", "sm")}</i>` : m?.faces > 0 ? `<i class="rvface" title="${esc(tr("rv.face"))}">${ico("user", "sm")}</i>` : ""}</span>
      <span class="sbline${same ? " same" : ""}" lang="ja">${same ? esc(tr("sb.same")) : esc(line) || `<i>${esc(tr("sb.nowords"))}</i>`}</span></button>`;
  }).join("");
  return `<div class="sbrow" ${v.locked ? `tabindex="0"` : ""} role="group" aria-label="${esc(tr("sb.h"))}">${cards}</div>${sbPanel(slug, v)}`;
}
function sbPanel(slug, v) {
  if (sbOpen?.slug !== slug || v.locked) return "";
  const x = v.shots.find((s) => s.shot === sbOpen.shot), o = sbOthers[sbKey(slug, sbOpen.shot)];
  if (!x) return "";
  const body = !o || o === "loading" ? `<p class="meta"><span class="spin sm"></span> ${esc(tr("sb.looking"))}</p>` : o.error ? `<p class="meta">${esc(o.error)}</p>`
    : !o.others.length ? `<p class="meta">${esc(tr("sb.none"))}</p>`
      : `<div class="sbothers">${o.others.map((p) => `<button type="button" data-sbuse="${p.id}" ${sbBusy ? "disabled" : ""} title="${esc([p.file, p.shows, p.usedIn ? tr("sb.used", { n: p.usedIn }) : ""].filter(Boolean).join("\n"))}" data-kind="make">
        <span class="rvshot" style="background-image:url('${thumb(p.thumb || "", 240)}')"></span><span>${esc(tr("sb.use"))}</span></button>`).join("")}</div>`;
  const line = x.lines[0]?.ja;
  // The words first (26 Dec 2026): the first thing a person wants to change, and it was only possible in the editor.
  const words = line ? `<form class="sbsay" data-sbsay="1"><label for="sbWords">${esc(tr("sb.words"))}</label><textarea id="sbWords" rows="2" maxlength="80" data-lyfocus="sbw">${esc(sbTyped ?? line)}</textarea>
    <button type="submit" class="primary" ${sbBusy ? "disabled" : ""} data-kind="make">${ico("check", "sm")}${esc(tr("sb.say"))}</button><span class="meta">${esc(tr("sb.saycost"))}</span></form>` : "";
  const look = lookWords(slug, sbOpen.shot - 1);  // why Review asks for a look at this clip, in words (80-way-on.js)
  return `<div class="sbpanel">${look ? `<p class="wo-look">${ico("alert", "sm")}<span>${esc(look)}</span><button type="button" data-wofine="${sbOpen.shot - 1}" data-slug="${esc(slug)}" data-kind="do">${ico("check", "sm")}${esc(tr("wo.fine"))}</button></p>` : ""}${words}<div class="row-tight"><b>${esc(tr("sb.others", { n: x.shot }))}</b><button type="button" class="mini" data-sbclose="1" data-kind="open">${esc(tr("sb.keep"))}</button></div>
    ${x.missing ? `<p class="meta">${esc(tr("sb.missing"))}</p>` : ""}${x.wrong ? `<p class="meta">${esc(tr("sb.wrong", { w: x.wrong }))}</p>` : ""}${body}${why("sb.after")}</div>`;
}
async function sbAsk(slug, shot) {
  const k = sbKey(slug, shot);
  if (sbOthers[k] && !sbOthers[k].error) return;
  sbOthers[k] = "loading"; renderHome(true);
  sbOthers[k] = await api(`/api/storyboard/others?slug=${encodeURIComponent(slug)}&shot=${shot}`).catch((e) => ({ error: e.message }));
  if (page === "review") renderHome(true);
}
document.addEventListener("input", (e) => { if (e.target.id === "sbWords") sbTyped = e.target.value; });
document.addEventListener("submit", async (e) => {
  if (!e.target.closest?.("[data-sbsay]")) return;
  e.preventDefault();
  if (!sbOpen || sbBusy) return;
  const { slug, shot } = sbOpen, words = document.getElementById("sbWords").value;
  sbTyped = words; sbBusy = true; renderHome(true);
  try {
    await post("/api/storyboard/say", { slug, shot, words });
    sbOpen = sbTyped = null;
    await loadOverview();
    sbForget(slug); delete revCache[slug]; delete rvPlan[slug];
    toast(`${ico("check", "sm")} ${esc(tr("sb.said"))}`, 7000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  sbBusy = false; renderHome(true);
});
document.addEventListener("click", async (e) => {
  const card = e.target.closest?.("[data-sbshot]");
  if (card) {
    const slug = card.dataset.sbslug, shot = Number(card.dataset.sbshot);
    const closing = sbOpen?.slug === slug && sbOpen.shot === shot;
    sbOpen = closing ? null : { slug, shot }; sbTyped = null;
    renderHome(true);
    document.querySelector(`[data-sbshot="${shot}"]`)?.focus();  // the redraw made a new button: the keyboard stays on it
    if (!closing) document.querySelector(".sbsay, .sbpanel")?.scrollIntoView({ block: "nearest" });  // its button lay under the edge of a small window (27 Dec 2026)
    if (!closing) sbAsk(slug, shot);
    return;
  }
  if (e.target.closest?.("[data-sbclose]")) { const at = sbOpen?.shot; sbOpen = null; renderHome(true); document.querySelector(`[data-sbshot="${at}"]`)?.focus(); return; }
  const use = e.target.closest?.("[data-sbuse]");
  if (!use || !sbOpen || sbBusy) return;
  const { slug, shot } = sbOpen;
  sbBusy = true; renderHome(true);
  try {
    await post("/api/storyboard/swap", { slug, shot, id: Number(use.dataset.sbuse) });
    sbOpen = null;
    await loadOverview();  // it is being made again, so it leaves Review until the new picture is in
    sbForget(slug); delete revCache[slug]; delete rvPlan[slug];
    toast(`${ico("check", "sm")} ${esc(tr("sb.done", { n: shot }))}`, 7000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  sbBusy = false; renderHome(true);
});
