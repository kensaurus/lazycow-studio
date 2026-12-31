/* The film's mix and its wording. Mix (py/studio/mix.py): typeface, places and motion, drawn with a seed so that films do not look
   like one template; one press draws again, and any part can be fixed. Wording (py/studio/tells.py): lines that read as
   machine-written, and the same line as a person would say it, to take or to leave. */
const MX = { key: "", got: null, busy: false, open: false, hzBusy: false, hzErr: "", hz: null, hzFor: "" };
const mxKey = (doc) => JSON.stringify([doc.slug, doc.trick, doc.skin, doc.mix, doc.voice, (doc.scenes || []).map((s) => [s.kind, s.src, s.ja, s.big, s.kicker])]);
/** Ask how this film is drawn now; the answer repaints only this row. */
function mxAsk(doc) {
  const key = mxKey(doc); if (MX.key === key) return;
  MX.key = key; clearTimeout(MX.timer);
  MX.timer = setTimeout(async () => {
    try {
      const r = await post("/api/explainers/mix", { script: doc }); if (MX.key !== key) return;
      // With parts fixed by hand another draw can come out the same: then the one after it.
      if (MX.shown && JSON.stringify(r.mix) === MX.shown.mix && MX.shown.left > 0 && exDoc()?.slug === doc.slug) { MX.shown.left--; const next = exClone(exDoc()); next.mix = { ...next.mix, turn: ((next.mix?.turn || 0) + 1) % 100 }; MX.key = ""; MX.got = r; return exCommit(next); }
      MX.only = !!MX.shown && JSON.stringify(r.mix) === MX.shown.mix; MX.shown = null; MX.got = r;
    } catch { if (MX.key === key) MX.got = null; }
    mxPaint();
  }, MX.got ? 350 : 0);
}
function mxPaint() {
  const doc = page === "explainer" && atHome() ? exDoc() : null, box = document.querySelector("#home [data-mx]"), said = document.querySelector("#home [data-hz]"); if (!doc) return;
  if (box?.contains(document.activeElement?.closest?.("select"))) {  // an open list would close: only what it says about the film changes
    const next = document.createElement("div"); next.innerHTML = mxInner(doc);
    for (const q of [".mx-line", ".mx-screen"]) { const a = box.querySelector(q), b = next.querySelector(q); if (a && b) a.replaceWith(b); }
    next.querySelectorAll("select").forEach((b) => { const a = box.querySelector(`[data-mxpart="${b.dataset.mxpart}"]`); if (a) { a.options[0].text = b.options[0].text; a.value = b.value; } });
  } else if (box) { const had = document.activeElement?.closest?.("[data-mxgo]")?.dataset.mxgo; box.innerHTML = mxInner(doc); if (had) box.querySelector(`[data-mxgo="${had}"]`)?.focus(); }
  if (said) said.innerHTML = hzInner(doc);
}
const mxName = (axis, v) => tr(`mx.${axis}.${v}`);
/** The mix as a little screen: where the title stands and on which side, the way through the film, the typeface's weight. */
function mxScreen(m, trick) {
  const place = { top: "top", high: "top", middle: "middle", low: "low", lowright: "low" }[m.cover || m.place] || (trick ? "middle" : "top"), side = m.side || (["left", "center", "right"].includes(m.place) ? m.place : m.place === "lowright" ? "right" : "left");
  return `<i class="mx-screen ${place} ${side} f-${esc(m.face || "")} b-${esc(m.bar || "none")} k-${esc(m.kicker || "plain")}" aria-hidden="true"><b></b><u></u><u></u></i>`;
}
function mxInner(doc) {
  const g = MX.got, off = doc.mix === "off" || (g && !g.mix), axes = Object.entries(g?.axes || {}), own = doc.mix && typeof doc.mix === "object" ? doc.mix : {}, locked = axes.map(([k]) => k).filter((k) => own[k]); // the script says what is chosen: the last answer may be older
  const line = g?.mix ? ["craft", "face", "cover", "place", "side", "size", "frame", "enter", "words", "bar", "kicker"].filter((k) => g.mix[k] && !["1", "none", "plain", "still"].includes(g.mix[k])).map((k) => mxName(k, g.mix[k])).join(" · ") : g ? tr("mx.plain") : "";
  return `<div class="sk-row mx-row"><span class="meta">${esc(tr("mx.mix"))}</span>${g?.mix ? mxScreen(g.mix, doc.trick) : ""}
    <button type="button" class="mx-again" data-mxgo="again" data-kind="do">${ico("refresh", "sm")}${esc(tr(off ? "mx.first" : "mx.again"))}</button>
    <span class="mx-line" role="status">${esc(line)}${MX.only && g?.mix ? ` <b>${esc(tr(locked.length ? "mx.onlyfixed" : "mx.only"))}</b>` : ""}</span>
    ${axes.length ? `<button type="button" class="linkbtn" data-mxgo="open" aria-expanded="${MX.open}">${esc(tr("mx.parts"))}${locked.length ? ` (${locked.length})` : ""}</button>` : ""}
    ${g?.mix ? `<button type="button" class="linkbtn" data-mxgo="off">${esc(tr("mx.off"))}</button>` : ""}${why("mx.why")}</div>
    ${MX.open && axes.length ? `<div class="mx-parts">${axes.map(([k, vs]) => `<label><span class="meta">${esc(tr(`mx.a.${k}`))}</span><select data-mxpart="${k}"><option value="">${esc(g.mix && !g.own[k] ? tr("sk.autoNow", { s: mxName(k, g.mix[k]) }) : tr("sk.auto"))}</option>${vs.map((v) => `<option value="${esc(v)}" ${own[k] === v ? "selected" : ""}>${esc(mxName(k, v))}</option>`).join("")}</select></label>`).join("")}</div>` : ""}`;
}
/** The row on both boards. A lesson, a drawn film and a finished one are set by hand. */
function mxHtml(doc) {
  if (!doc || doc.film || doc.learn || (doc.scenes || []).some((s) => s?.kind === "draw")) return "";
  mxAsk(doc);
  return `<div data-mx="1">${mxInner(doc)}</div>`;
}
/* ---------- wording ---------- */
const hzAt = (path) => (path?.[0] === "scenes" ? tr("exe.sceneat", { n: path[1] + 1 }) : path?.length ? tr(`hz.at.${path[0]}`) : tr("hz.film"));
function hzInner(doc) {
  const signs = EX.res?.signs || [], mine = MX.hzFor === doc.slug ? MX.hz : null, rows = mine?.lines || [];
  if (!signs.length && !rows.length) return "";
  const at = (x) => { const v = exGet(doc, x.path.join(".")); return v === x.before; }, left = rows.filter(at), n = new Set(signs.map((s) => JSON.stringify(s.path))).size || left.length;
  return `<section class="hz" aria-label="${esc(tr("hz.title"))}"><div class="hz-top">${ico("info", "sm")}<b>${esc(tr(n === 1 ? "hz.one" : "hz.n", { n }))}</b>${why("hz.why")}
      <span class="hz-do">${left.length > 1 ? `<button type="button" class="primary" data-hzgo="all" data-kind="do">${esc(tr("hz.all", { n: left.length }))}</button>` : ""}<button type="button" data-hzgo="ask" ${MX.hzBusy ? "disabled" : ""} data-kind="make">${MX.hzBusy ? `<span class="spin"></span>${esc(tr("hz.busy"))}` : `${ico("sparkle", "sm")}${esc(tr(mine ? "hz.again" : "hz.ask"))}`}</button></span></div>
    ${MX.hzErr ? `<p class="warnline">${ico("alert", "sm")} ${esc(MX.hzErr)}</p>` : ""}
    <ul>${left.length ? rows.map((x, i) => (at(x) ? `<li><span class="meta">${esc(hzAt(x.path))}</span><div><del>${esc(x.before)}</del><ins>${esc(x.after)}</ins></div><button type="button" data-hzuse="${i}" data-kind="do">${esc(tr("hz.use"))}</button></li>` : "")).join("")
      : signs.slice(0, 8).map((s) => `<li><button type="button" class="linkbtn meta" ${s.path?.[0] === "scenes" ? `data-exgo="${s.path[1]}"` : "disabled"}>${esc(hzAt(s.path))}</button><div>${s.text ? `<span>${esc(s.text).replace(esc(s.found), `<mark>${esc(s.found)}</mark>`)}</span>` : `<mark>${esc(s.found)}</mark>`}<small>${esc(s.fix)}</small></div></li>`).join("")}</ul>
    ${mine && !left.length && mine.left?.length ? `<p class="meta">${esc(tr("hz.left", { n: mine.left.length }))}</p>` : ""}</section>`;
}
const hzHtml = (doc) => `<div data-hz="1" aria-live="polite">${hzInner(doc)}</div>`;
document.addEventListener("change", (e) => {
  const k = e.target.dataset?.mxpart; if (!k || !exDoc()) return;
  const doc = exClone(exDoc()), ask = typeof doc.mix === "object" && doc.mix ? doc.mix : { turn: 0 };
  if (e.target.value) ask[k] = e.target.value; else delete ask[k];
  doc.mix = ask; exCommit(doc); document.querySelector(`#home [data-mxpart="${k}"]`)?.focus();
});
document.addEventListener("click", async (e) => {
  const t = e.target.closest?.("[data-mxgo],[data-hzgo],[data-hzuse]"); if (!t || t.disabled || !exDoc()) return;
  const doc = exClone(exDoc()), { mxgo, hzgo, hzuse } = t.dataset;
  if (mxgo === "open") { MX.open = !MX.open; return mxPaint(); }
  if (mxgo) {
    const own = typeof doc.mix === "object" && doc.mix ? doc.mix : {};
    doc.mix = mxgo === "off" ? "off" : { ...own, turn: MX.got?.mix ? ((own.turn || 0) + 1) % 100 : own.turn || 0 };
    MX.shown = mxgo === "again" && MX.got?.mix ? { mix: JSON.stringify(MX.got.mix), left: 6 } : null;
    exCommit(doc); return document.querySelector(`#home [data-mxgo="again"]`)?.focus();
  }
  if (hzgo === "ask") {
    Object.assign(MX, { hzBusy: true, hzErr: "", hz: null }); mxPaint();
    try { const r = await post("/api/explainers/humanize", { script: doc }); Object.assign(MX, { hz: r, hzFor: doc.slug }); }
    catch (err) { MX.hzErr = err.message; }
    MX.hzBusy = false; return mxPaint();
  }
  const take = hzgo === "all" ? MX.hz.lines : [MX.hz.lines[+hzuse]];
  for (const x of take) if (exGet(doc, x.path.join(".")) === x.before) exSetPath(doc, x.path.join("."), x.after);  // changed by hand meanwhile: the hand wins
  exCommit(doc);
});
