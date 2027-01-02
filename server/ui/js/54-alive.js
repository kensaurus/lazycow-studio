/* ---------- Alive (docs/room.md, "It answers") ----------
   The owner, 25 Dec 2026: "on hover effect, on click event effect, popup, modals, tips, tooltip, search - everything should
   be more animated … the uiux need to stop being dead". What CSS can do alone is in css/22-alive.css. Here is the rest: the
   mark a press leaves, the video that flies to its next step, the tile that leans to the pointer, figures that count up
   once, and the studio's own question box in place of the browser's grey one.
   Nothing here runs with the motion switch on Reduced; the question box works the same, only still. */

/** The cow's face, from the corner of the page: the same animal everywhere. */
function roomFace(cls) {
  const c = document.querySelector("header .brand .herd")?.cloneNode(true); if (!c) return "";
  c.setAttribute("class", `herd ${cls}`); return c.outerHTML;
}

/* ---- Ask: a question before something that cannot be taken back ---- */
/** Opens the box; resolves with the answer (text for a field, true for yes) or null for no. The yes key carries the words
    and the kind of the button that was pressed, so "Remove" is answered with "Remove", not with "OK"; `opt.yes` and
    `opt.kind` say it where the button has no words of its own (an X) or no button was pressed (the browser's Back).
    The page behind stands still, as it did under the browser's box: no shortcut of a page reaches past the question, one
    question at a time, a key held down answers nothing, and another page in the address is a no. */
let pressed = null;  // the last button pressed: by the time the question opens it can be disabled and have lost the focus
window.addEventListener("click", (e) => { pressed = e.target.closest?.("button, a.btn, label") || null; }, true);
let asking = null;  // the open question
window.addEventListener("keydown", (e) => {
  if (!asking?.open) return;
  e.stopImmediatePropagation();
  if (e.repeat && (e.key === "Enter" || e.key === " ")) e.preventDefault();
  else if (e.key === "Enter" && e.target.matches?.(".ask textarea") && !e.shiftKey && !e.isComposing) { e.preventDefault(); asking.close("yes"); }
}, true);
// Another page in the address answers no, but not to the question that this very change of address asked ("Leave without saving?").
window.addEventListener("hashchange", (e) => { const d = asking; if (d && d.askedAt < e.timeStamp) { asking = null; d.close("no"); } }, true);
function askOpen(text, opt = {}) {
  if (asking?.open) return Promise.resolve(null);  // one that was just closed does not swallow the next
  const b = pressed, own = (b?.textContent || "").replace(/\s+/g, " ").trim(), { field } = opt;
  const kind = opt.kind || b?.dataset.kind || "do", yes = opt.yes || (own && own.length <= 26 ? own : tr("ask.yes")), soft = kind === "drop" && !field;
  const [, head, rest] = /^([^?？]*[?？]|[^\n]*)([\s\S]*)$/.exec(String(text).trim()) || [null, String(text), ""];
  const d = document.createElement("dialog"), at = performance.now();
  d.className = "ask"; d.dataset.tone = kind; d.tabIndex = -1; d.setAttribute("aria-labelledby", "askT");
  d.innerHTML = `<form method="dialog">${roomFace("ask-cow")}<h2 id="askT">${esc(head)}</h2>${rest.trim() ? `<p>${esc(rest.trim())}</p>` : ""}
    ${field ? `<textarea rows="2" aria-labelledby="askT"></textarea>` : ""}
    <div class="ask-row"><button value="no" data-kind="quiet" ${soft ? "autofocus" : ""}>${esc(opt.no || tr("ask.no"))}</button><button value="yes" class="primary" data-kind="${esc(kind)}" ${soft || field ? "" : "autofocus"}>${esc(yes)}</button></div></form>`;
  document.body.appendChild(d); asking = d; d.askedAt = at;
  return new Promise((done) => {
    // Outside is outside the box itself (its padding is inside), from the press to the release; the second half of a double click is neither yes nor no.
    const out = (e) => { const r = d.getBoundingClientRect(); return e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom); };
    let from = false;
    d.addEventListener("pointerdown", (e) => { from = out(e) && performance.now() - at > 300; });
    d.addEventListener("click", (e) => { if (e.detail && performance.now() - at < 300) e.preventDefault(); else if (from && out(e)) d.close("no"); });
    d.addEventListener("close", () => {
      if (asking === d) asking = null;
      const yesPressed = d.returnValue === "yes";
      done(yesPressed ? (field ? d.querySelector("textarea").value : true) : null);
      setTimeout(() => d.remove(), 320); setTimeout(() => { if (b?.isConnected && !asking) b.focus({ preventScroll: true }); });  // after the caller has given the button back
    });
    d.showModal(); d.querySelector("textarea")?.focus();
  });
}
const askYes = async (text, opt) => (await askOpen(text, opt)) === true;
/** The same for something that goes away: Cancel has the focus. `yes`: the words of the red key. */
const askDrop = (text, yes, no) => askYes(text, { kind: "drop", yes, no });
const askText = (text) => askOpen(text, { field: true });

/* ---- A press leaves a mark: a patch of the cow, in the colour of what was pressed ---- */
const PATCH = "M28 6C46-4 78 0 88 16C98 32 84 44 92 60C98 78 74 92 56 84C44 78 38 92 22 86C4 78 8 60 6 44C4 26 14 12 28 6Z";
function aliveMark(x, y, colour, big) {
  if (moCalm()) return;
  const put = (size, dx, dy, ms) => {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    s.setAttribute("viewBox", "0 0 98 92"); s.setAttribute("aria-hidden", "true"); s.setAttribute("class", "al-mark");
    s.style.cssText = `left:${x - size / 2}px;top:${y - size / 2}px;width:${size}px;height:${size}px;color:${colour}`;
    s.innerHTML = `<path d="${PATCH}" fill="currentColor"/>`;
    document.body.appendChild(s);
    const turn = (dx || 1) * 2;
    s.animate([{ transform: "scale(0)", opacity: 0.9 }, { transform: `translate(${dx}px, ${dy}px) rotate(${turn}deg) scale(1)`, opacity: dx || dy ? 1 : 0.45, offset: 0.55 }, { transform: `translate(${dx * 1.25}px, ${dy * 1.25 + (dy ? 46 : 0)}px) rotate(${turn * 1.6}deg) scale(${dx || dy ? 0.3 : 1.25})`, opacity: 0 }], { duration: ms, easing: "cubic-bezier(.15,.8,.3,1)" }).onfinish = () => s.remove();
  };
  put(big ? 120 : 64, 0, 0, 420);
  if (big) for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2 + 0.3, r = 70 + (i % 3) * 26; put(16 + (i % 4) * 7, Math.cos(a) * r, Math.sin(a) * r - 24, 620 + (i % 3) * 90); }
}
const ALIVE_COLOUR = { make: "var(--nose)", send: "var(--sky2)", drop: "#ff6b57", ai: "var(--iris)", do: "var(--grass)", bring: "var(--sky2)", open: "var(--sun)", quiet: "var(--sun)" };
document.addEventListener("pointerdown", (e) => {
  if (e.button || !e.isPrimary) return;
  const b = e.target.closest?.("button, a.btn, .subtabs a, .tabs a, .jp-st, [role=menuitem], [role=option], .switch"); if (!b || b.disabled || b.closest(".popwin, #aboutModal")) return;
  aliveMark(e.clientX, e.clientY, ALIVE_COLOUR[b.dataset.kind] || "var(--sun)", !!b.closest(".primary, .rp-key"));
}, { passive: true });

/** The picture flies to the step it goes to next, and that step takes it with a hop. `from` is read before the page is redrawn. */
const alivePic = () => { const v = document.querySelector("#home .rvfocus :is(.rvvid, .rvposter)"); return v && { r: v.getBoundingClientRect(), src: v.poster || v.querySelector?.("img")?.src || "" }; };
function aliveFly(from, sec) {
  const to = document.querySelector(`.topnav [data-sec="${sec}"]`); if (!from?.src || !to || moCalm()) return;
  const r = from.r, t = to.getBoundingClientRect(), k = 30 / r.width, el = document.createElement("img");
  el.src = from.src; el.alt = ""; el.className = "al-fly"; el.style.cssText = `left:${r.left}px;top:${r.top}px;width:${r.width}px;height:${r.height}px`;
  document.body.appendChild(el);
  const dx = t.left + t.width / 2 - (r.left + r.width / 2), dy = t.top + t.height / 2 - (r.top + r.height / 2);
  el.animate([{ transform: "none", borderRadius: "26px" }, { transform: `translate(${dx * 0.35}px, ${dy * 0.2 + 40}px) rotate(-9deg) scale(.62)`, offset: 0.4 }, { transform: `translate(${dx}px, ${dy}px) rotate(14deg) scale(${k})`, borderRadius: "90px", opacity: 0.9 }], { duration: 720, easing: "cubic-bezier(.5,0,.3,1)" }).onfinish = () => {
    el.remove(); aliveMark(t.left + t.width / 2, t.bottom, "var(--sky2)", true);
    to.animate([{ transform: "none" }, { transform: "translateY(5px) scale(1.08, .9)" }, { transform: "translateY(-6px) scale(.97, 1.06)" }, { transform: "none" }], { duration: 420, easing: "ease-out" });
  };
}

/** What closes leaves with a small move: a still copy plays it, so the page itself is free at once. */
function aliveBye(el) {
  if (!el || moCalm()) return;
  const g = el.cloneNode(true); for (const x of [g, ...g.querySelectorAll("[id]")]) x.removeAttribute("id");
  g.inert = true; g.setAttribute("aria-hidden", "true"); g.classList.remove("opening"); g.classList.add("al-bye");
  document.body.appendChild(g); setTimeout(() => g.remove(), 180);
}

/* ---- What lies under the pointer leans towards it ---- */
let leanEl = null;
document.addEventListener("pointermove", (e) => {
  if (e.pointerType !== "mouse") return;
  const el = e.target.closest?.(".jp-st, .rp-phone, .rcard, .al-lean") || null;
  if (leanEl && leanEl !== el) { leanEl.style.removeProperty("--lx"); leanEl.style.removeProperty("--ly"); }
  leanEl = el; if (!el || moCalm()) return;
  const r = el.getBoundingClientRect();
  el.style.setProperty("--lx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); el.style.setProperty("--ly", ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
}, { passive: true });

/** After each drawing of a page: a window over the page springs up the first time it is there, not at every repaint. */
function aliveDrawn() {
  const box = document.querySelector("#home .lightbox"); box?.classList.toggle("al-new", !aliveDrawn.box); aliveDrawn.box = !!box;
  aliveCount();
}

/* ---- Figures count up once, when their room opens ---- */
const counted = new Set(); let countedIn = "";
function aliveCount() {
  if (moCalm()) return;
  if (countedIn !== page) { countedIn = page; counted.clear(); }
  document.querySelectorAll("#home :is(.jp-big b, .stat b, .tile-stat b)").forEach((el, i) => {
    const t = el.textContent.trim(); if (counted.has(i) || !/^\d{1,3}(,?\d{3})*$/.test(t) || el.children.length) return;
    counted.add(i); const n = Number(t.replace(/,/g, "")); if (n < 5) return;
    const from = performance.now(), step = (now) => {
      const p = Math.min(1, (now - from) / 700); if (!el.isConnected) return;
      el.textContent = p === 1 ? t : Math.round(n * (1 - (1 - p) ** 4)).toLocaleString("en-GB"); if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  });
}

Object.assign(I18N.en, {
  "ask.yes": "Yes", "ask.no": "Cancel", "ask.stop": "Stop", "ask.goon": "Keep going", "ask.del": "Delete", "ask.go": "Leave", "ask.reload": "Reload", "ask.leave": "Leave without saving? Your edits are kept as a draft.", "ins.liveurl": "Where is it live? Paste the link, or leave this empty.",
});
Object.assign(I18N.ja, {
  "ask.yes": "はい", "ask.no": "やめる", "ask.stop": "止める", "ask.goon": "続ける", "ask.del": "削除", "ask.go": "離れる", "ask.reload": "読み込み直す", "ask.leave": "保存せずに離れますか？編集は下書きとして残ります。", "ins.liveurl": "公開された場所のリンクは？空のままでもかまいません。",
});

/* ---- The cutting room (css/23-cutting-room.css): the clip under the playhead is lit ---- */
let cutEl = null, cutT = -1;
function cutNow() {
  if (t === cutT && cutEl?.isConnected) return;
  const st = starts(); let i = 0; while (st[i + 1] <= t + 0.001) i++;
  const el = document.querySelector(`#trVideo [data-shot="${i}"]`); cutT = t;
  if (el !== cutEl) { cutEl?.classList.remove("now"); el?.classList.add("now"); cutEl = el; }
}
