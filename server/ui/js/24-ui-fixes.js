/* ---------- UI fixes from the 30 Nov 2026 screenshot audit (1440 px and 390 px) ----------
   New labels use the u_ prefix, so they never collide with the main I18N block (test/i18n.test.mjs reads only that
   block); an existing key assigned here replaces its wording on purpose. */
Object.assign(I18N.en, {
  
  // 30 Nov 2026: "The studio's code changed on disk" was a developer's sentence. Same Restart button.
  "sys.stale": "A newer version of the studio is ready. Restart to use it.",
  // About: Remotion's own licence, in the words of README.md and NOTICE.
  "u_about.remotion": "Remotion",
  "u_about.remotionv": "The studio renders reels and product videos with <a href=\"https://www.remotion.dev\" target=\"_blank\" rel=\"noopener\">Remotion</a>, which has its own licence. It is free for individuals, non-profits and for-profit companies with up to 3 employees. A company with more than 3 employees needs a <a href=\"https://www.remotion.dev/license\" target=\"_blank\" rel=\"noopener\">Remotion company licence</a> to render with the studio. That licence is between you and Remotion.",
});
Object.assign(I18N.ja, {
  
  "sys.stale": "スタジオの新しい版の準備ができました。再起動すると使えます。",
  "u_about.remotion": "Remotion",
  "u_about.remotionv": "リールとプロダクト動画の書き出しには <a href=\"https://www.remotion.dev\" target=\"_blank\" rel=\"noopener\">Remotion</a> を使っています。Remotion には独自のライセンスがあります。個人、非営利団体、従業員3人までの営利企業なら無料です。従業員が4人以上の会社がこのスタジオで書き出すには、<a href=\"https://www.remotion.dev/license\" target=\"_blank\" rel=\"noopener\">Remotion の会社向けライセンス</a>が必要です。これはあなたと Remotion の間の契約です。",
});

/* 30 Nov 2026: a booked Short's YouTube picture 404s until the video is public (i.ytimg.com/vi/<id>/mqdefault.jpg).
   The drawer's "View post" card then shows the reel's own cover (data-fallback), or nothing. YouTube sometimes answers
   a missing picture with its 120 px grey placeholder instead of an error, so a 120 px wide picture counts as missing. */
function ytThumbMiss(img) {
  const f = img.dataset.fallback;
  img.dataset.fallback = "";  // once: a cover that fails too is removed, not retried
  if (f) img.src = f; else img.remove();
}
function ytThumbCheck(img) {
  if (img.naturalWidth === 120 && img.src.includes("i.ytimg.com")) ytThumbMiss(img);
}
/* The page runs no script written inside its HTML (the server's Content-Security-Policy, 24 Dec 2026), so what a picture
   does when it is missing is said here, by its data- mark. load and error do not bubble: heard on the way down. */
document.addEventListener("error", (e) => {
  const img = e.target;
  if (!(img instanceof HTMLImageElement)) return;
  if (img.dataset.ytthumb) ytThumbMiss(img); else if (img.dataset.hidemissing) img.style.visibility = "hidden";
}, true);
document.addEventListener("load", (e) => { if (e.target instanceof HTMLImageElement && e.target.dataset.ytthumb) ytThumbCheck(e.target); }, true);
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-reload]")) location.reload(); });

/* 30 Nov 2026: About was reachable only through the palette's search: the header's version chip is hidden below
   1760 px and the status bar's "About & credits" below 760 px. Help (the ? in the header, at every width now) carries
   an "About & credits" button in its footer. */
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-palabout]")) return;
  palClose(); openAbout();
});

/* Back with a window open closes the window, and the page stays where the browser allows it (Chrome, Edge): the page changed behind it and the window stayed (2 Jan 2027). The studio's
   own questions ("leave without saving?") stay: they are asked because of that step back. */
window.navigation?.addEventListener("navigate", (e) => {
  if (e.navigationType !== "traverse") return;
  const open = [.../** @type {NodeListOf<HTMLDialogElement>} */ (document.querySelectorAll("dialog[open]:not(.ask)"))], old = [...document.querySelectorAll(".modal.on")];
  if (!open.length && !old.length && !wsPanel) return;
  if (e.cancelable) e.preventDefault();
  for (const d of open) d.close();
  if (wsPanel) { wsPanel = false; paintWs(); }  // the list of projects
  for (const d of old) if (d.id === "themeModal") closeThemeEditor(); else d.classList.remove("on");
});
