/* ---------- The next page's numbers, read before it is opened (24 Dec 2026) ----------
   Most pages painted in 0.1 s and then waited 0.5 to 2 s for one read that starts a Python process. Those reads are
   asked for when the pointer or the keyboard reaches a page's tab, and one at a time while the studio is idle. apiWarm()
   (00-core.js) keeps each answer until the page asks for it, a write or news from the studio forgets it, or it is old.
   Each row: the page, what it reads first, and whether it still lacks it. */
const READY = [
  ["comments", () => cmView === null, ["/api/comments"]],
  ["review", () => !scoreMap, ["/api/perf/scores"]],
  ["results", () => insView === null, ["/api/perf/insights"]],
  ["words", () => !wordsView, ["/api/words", "/api/perf/table?days=120"]],
  ["reels", () => !vxPerfAt, ["/api/perf/table?days=365"]],
  ["product", () => !PV.view, ["/api/product"]],
  ["keys", () => !wfView, ["/api/workflow", "/api/ai/providers"]],
  ["ideas", () => !researchView, ["/api/research"]],
  ["footage", () => foot.places === null, ["/api/footage/places", "/api/sources"]],
  ["photos", () => !phView, ["/api/stills"]],
  ["explainer", () => !EX.list, ["/api/explainers"]],
  ["log", () => !logData, ["/api/log"]],
  ["projects", () => !projView, ["/api/projects/summary"]],
];
const readyPage = (href) => /^#\/([a-z]+)/.exec(href || "")?.[1] || "";
/** Reads one page's numbers now; done when they are in. */
function readyFor(pg) {
  const row = READY.find(([p]) => p === pg);
  return row && pg !== page && row[1]() ? Promise.all(row[2].map(apiWarm)) : null;
}
let readyT = 0;
/* 60 ms on a tab is on the way to a click; a pointer crossing the bar asks for nothing. */
function readySoon(e) {
  const t = e.target.closest?.(".topnav [data-page], #setBtn, .subtabs a, a[href^='#/']"); clearTimeout(readyT);
  if (t) readyT = setTimeout(() => readyFor(t.dataset.page || readyPage(t.getAttribute("href"))), 60);
}
document.addEventListener("pointerover", readySoon, { passive: true });
document.addEventListener("focusin", readySoon);
/* While nothing else happens: the pages this person's tabs show, one after another. A render needs the processor more. */
async function readyIdle() {
  for (const [pg] of READY) {
    if (pg === "projects" || !ftShown(pg)) continue;  // Projects follows live work: only when it is about to be opened
    while (document.hidden || sys.down || reelOpening() || [...board.jobs.values()].some(isActive)) await new Promise((ok) => setTimeout(ok, 5000));
    await readyFor(pg);
    await new Promise((ok) => setTimeout(ok, 250));
  }
}
setTimeout(readyIdle, 3500);
