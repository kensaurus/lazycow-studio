/* ---------- The keyboard keeps its place (2 Jan 2027) ----------
   Somebody with the keyboard alone lost it after nearly every press: the page draws itself again, the button under them is
   gone, and Tab starts at the top menu. focusHeld (02-nav-tools.js) finds a control again by its id or data; this finds the
   rest (links, windows, what is gone for good), lets the page keys scroll a fresh page, and keeps Tab inside the list of projects. */
const KB = { on: false, last: null, lost: 0 };
/** What lies on top: an open window, else the page. */
const kbTop = () => document.querySelector("dialog[open]") || (wsPanel && document.getElementById("wsModal")) || [...document.querySelectorAll(".lightbox [role=dialog]")].find((x) => x.getClientRects().length) || document.getElementById("home");
/** A button that does something and does not say for what ("Approve", data-yes="1"): the next video has the same one. */
const kbBlind = (x) => /^(do|make|send|ai|drop)$/.test(x.dataset.kind || "") && !x.id && !Object.entries(x.dataset).some(([k, v]) => k !== "kind" && k !== "tip" && v.length > 1);
/** Where the keyboard stood: how to find the same control again after the page was drawn again. */
function kbNote(el) {
  const top = kbTop(); if (!top?.contains(el)) return null;
  // Its data counts too: Approve of one video is never taken for Approve of the next (a tip moves its words to data-tip while it shows).
  const name = (x) => [x.tagName, x.id, x.getAttribute("href"), ...Object.entries(x.dataset).filter(([k]) => k !== "tip").flat(), x.getAttribute("aria-label") || x.textContent.trim().slice(0, 60)].join("|");
  return { el, top: top.id || top.className, tag: el.tagName.toLowerCase(), key: name(el), blind: kbBlind(el), name };
}
/** The same control, else the window or page it stood in: never the top of everything. */
function kbBack() {
  const was = KB.last; if (!KB.on || !was || was.el.isConnected && was.el.offsetParent || document.activeElement && document.activeElement !== document.body || !document.hasFocus()) { KB.lost = 0; return; }
  // The page's own code has the first word: a window that closes gives the keyboard back a moment later (2 Jan 2027, seen on a Mac).
  if (!KB.lost) KB.lost = performance.now(); if (performance.now() - KB.lost < 300) return; KB.lost = 0;
  const top = kbTop(); if (!top) return;
  const same = !was.blind && (top.id || top.className) === was.top ? [...top.querySelectorAll(was.tag)].find((x) => x.offsetParent && was.name(x) === was.key) : null;
  if (!same) top.tabIndex = -1;
  (same || top).focus({ preventScroll: true });
}
document.addEventListener("pointerdown", () => { KB.on = false; }, true);
/* A press has answered: the hint about the button goes, or it lies over what the press opened. */
document.addEventListener("click", (e) => { if (KB.on && !e.target.closest?.(".why")) setTimeout(() => { if (!tipFor?.matches(".why")) tipHide(true); }, 450); });
document.addEventListener("focusin", (e) => { KB.last = kbNote(e.target) || KB.last; });
setInterval(kbBack, 100);
document.addEventListener("keydown", (e) => {
  KB.on = true;
  if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
  if (e.key === "Tab" && moreOpen) return moreClose(true);  // the open menu closes, and Tab goes on from its button
  if (e.key === "Tab" && wsPanel && !document.querySelector("dialog[open]")) {
    const all = [...document.querySelectorAll("#wsModal :is(button, a[href], input, select, summary)")].filter((x) => x.offsetParent && !x.disabled), at = all.indexOf(document.activeElement);
    const to = at < 0 ? all[0] : e.shiftKey ? (at === 0 ? all.at(-1) : null) : at === all.length - 1 ? all[0] : null;
    if (to) { e.preventDefault(); to.focus(); } return;
  }
  const by = { PageDown: 0.85, PageUp: -0.85, Home: -1e6, End: 1e6 }[e.key], home = document.getElementById("home");
  if (by && document.activeElement === document.body && home?.offsetParent && !document.querySelector("dialog[open]")) { e.preventDefault(); home.scrollBy({ top: by * home.clientHeight }); }
});
/* The list of projects takes the keyboard when it opens, and gives it back to the button that opened it. */
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-wsopen], #wsBtn")) setTimeout(() => { if (wsPanel) document.querySelector("#wsModal .wsmain:is(button, a), #wsModal button")?.focus({ preventScroll: true }); }, 60);
  else if (e.target.closest?.("[data-wsclose]") && KB.on) document.getElementById("wsBtn")?.focus({ preventScroll: true });
});
