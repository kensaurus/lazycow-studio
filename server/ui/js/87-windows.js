/* Windows over the page, drawn: a theme beside the first picture it makes, the reasons to reject as small pictures,
   and the three steps from a phone. */
Object.assign(I18N.en, { "mw.th.pv": "This is how it opens" });
Object.assign(I18N.ja, { "mw.th.pv": "始まりの画面" });
/** The theme form's picture: the headline where the layout puts it, then the lines one after another, on a clip of this project. */
function mwThemePaint() {
  const box = document.getElementById("mwThemePv"), f = document.getElementById("themeForm"); if (!box || !f) return;
  const own = [...f.querySelectorAll("[name=lineJa]")].map((x) => x.value.trim()).filter(Boolean), head = f.hookJa.value.trim(), pic = pcAll().find((i) => i.thumbs?.[0] && (i.height || 0) >= (i.width || 1)) || pcAll().find((i) => i.thumbs?.[0]), style = f.style.value || "column";
  box.innerHTML = `<div class="ph l-${esc(style)}">${pic ? pcImg(pic.thumbs[0], 480) : pxScene(2)}<b class="${head ? "" : "ex"}">${esc(head || f.hookJa.placeholder).replace(/\n/g, "<br>")}</b>${f.hookEn.value.trim() ? `<small>${esc(f.hookEn.value.trim())}</small>` : ""}</div>
    <div class="ln">${Array.from({ length: Math.max(3, own.length) }, (_, i) => `<i class="${own[i] ? "on" : ""}">${esc(own[i] || "")}</i>`).join("")}</div><small class="mw-cap">${esc(tr("mw.th.pv"))}</small>`;
  const sel = document.getElementById("mwThemeStyle"); let tiles = document.getElementById("mwThemeLays");
  if (!tiles) { sel.insertAdjacentHTML("afterend", '<span id="mwThemeLays" class="mw-thlays"></span>'); tiles = document.getElementById("mwThemeLays"); sel.classList.add("sr-only"); }
  tiles.innerHTML = Object.entries(STYLE_LABEL).map(([k, [, label]]) => `<button type="button" class="${k === style ? "on" : ""}" aria-pressed="${k === style}" data-mwlay="${k}" data-kind="quiet" title="${esc(tr(label))}" aria-label="${esc(tr(label))}">${mwLayPic(k)}</button>`).join("");
}
document.addEventListener("input", (e) => { if (e.target.closest?.("#themeForm")) mwThemePaint(); });
document.addEventListener("change", (e) => { if (e.target.id === "mwThemeStyle") mwThemePaint(); });
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-mwlay]"); if (b) { e.preventDefault(); document.getElementById("mwThemeStyle").value = b.dataset.mwlay; mwThemePaint(); document.querySelector(`[data-mwlay="${b.dataset.mwlay}"]`)?.focus(); return; }
  if (e.target.closest?.("[data-th-rmline], #themeAddLine")) setTimeout(mwThemePaint, 0);
});
/* ---- Reject: what was wrong, as a picture ---- */
const MW_REJ = {
  "weak-hook": '<path fill="#fff" d="M4 5h32v12H4z"/><path fill="#14120d" d="M4 5h3v12H4z"/><path fill="var(--fire)" d="M4 5h9v12H4z"/><path fill="#fff" d="M7 9h1v1H7zM9 9h1v1H9zM7 13h3v1H7z"/><path fill="#14120d" d="M13 3h1v16h-1z"/>',
  "wrong-clip": '<path fill="#fff" d="M3 6h10v10H3zM15 6h10v10H15zM27 6h10v10H27z"/><path fill="var(--grass)" d="M3 12h10v4H3zM27 12h10v4H27z"/><path fill="var(--fire)" d="M15 6h10v10H15z"/><path fill="#fff" d="M17 8h2v2h-2zM21 8h2v2h-2zM19 10h2v2h-2zM17 12h2v2h-2zM21 12h2v2h-2z"/>',
  repeats: '<path fill="#8f8b7e" d="M7 4h11v11H7z"/><path fill="#fff" d="M12 6h11v11H12z"/><path fill="var(--fire)" d="M17 8h11v11H17z"/><path fill="#fff" d="M20 11h5v1h-5zM20 13h5v1h-5zM20 15h3v1h-3z"/>',
  "wrong-words": '<path fill="var(--sky2)" d="M4 4h15v14H4z"/><path fill="var(--sun)" d="M13 6h3v3h-3z"/><path fill="var(--grass)" d="M4 14h15v4H4z"/><path fill="var(--fire)" d="M22 7h14v8H26v3h-2v-3h-2z"/><path fill="#fff" d="M24 9h10v1H24zM24 12h7v1h-7z"/>'
};
const mwRejPic = (k) => `<svg viewBox="0 0 40 22" preserveAspectRatio="xMidYMid slice" shape-rendering="crispEdges" aria-hidden="true">${MW_REJ[k] || ""}</svg>`;
/* ---- From my phone: same Wi-Fi, point, send ---- */
const MW_PHONE = '<path fill="#14120d" d="M10 2h12v20H10z"/><path fill="#fff" d="M11 4h10v15H11z"/>';
const MW_STEP = [
  `${MW_PHONE}<path fill="var(--grass)" d="M15 13h2v2h-2zM13 10h6v1h-6zM12 7h8v1h-8z"/><path fill="#14120d" d="M28 8h14v10H28zM26 19h18v2H26z"/><path fill="var(--sky2)" d="M29 9h12v8H29z"/><path fill="#fff" d="M34 14h2v2h-2zM32 11h6v1h-6z"/>`,
  `${MW_PHONE}<path fill="var(--sun)" d="M13 6h6v6h-6z"/><path fill="#14120d" d="M14 7h1v1h-1zM17 7h1v1h-1zM14 10h1v1h-1zM16 9h2v2h-2z"/><path fill="#14120d" d="M28 5h14v14H28z"/><path fill="#fff" d="M29 6h12v12H29z"/><path fill="#14120d" d="M30 7h4v4h-4zM36 7h4v4h-4zM30 13h4v4h-4zM36 13h2v2h-2zM38 15h2v2h-2z"/><path fill="#fff" d="M31 8h2v2h-2zM37 8h2v2h-2zM31 14h2v2h-2z"/>`,
  `${MW_PHONE}<path fill="var(--nose)" d="M12 5h4v6h-4z"/><path fill="var(--sky2)" d="M17 5h3v6h-3z"/><path fill="var(--grass)" d="M12 12h8v5h-8z"/><path fill="#14120d" d="M25 10h7v2h-7zM30 8h2v6h-2zM32 9h1v4h-1z"/><path fill="var(--sun)" d="M35 6h5v2h5v11H35z"/><path fill="#14120d" d="M35 18h10v1H35z"/>`
];
const mwPhonePic = (i) => `<svg viewBox="4 0 44 24" shape-rendering="crispEdges" aria-hidden="true">${MW_STEP[i - 1]}</svg>`;
