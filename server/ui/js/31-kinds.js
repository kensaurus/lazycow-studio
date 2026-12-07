/* ---------- Button kinds (docs/button-kinds.md): one short move per press ----------
   The look is all CSS (css/11-kinds.css). A press adds .kp, which plays that kind's move once; :active alone would cut
   the move off on a quick click. One listener on the document, because the pages redraw their buttons. */
function kindPress(target) {
  const b = target?.closest?.("[data-kind]");
  if (!b || b.disabled || moCalm()) return;
  b.classList.remove("kp"); void b.offsetWidth;  // a second press plays it again
  b.classList.add("kp"); setTimeout(() => b.classList.remove("kp"), 240);
}
document.addEventListener("pointerdown", (e) => { if (e.button === 0) kindPress(e.target); });
document.addEventListener("keydown", (e) => { if (!e.repeat && (e.key === "Enter" || e.key === " ")) kindPress(document.activeElement); });
