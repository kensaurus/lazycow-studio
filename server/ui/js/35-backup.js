/* ---------- Backups and the setup report (20 Dec 2026, the outside audit) ----------
   Backups (Settings › General › Everyday): the studio makes one a day by itself (server/review.mjs tickBackup,
   py/studio/backup.py). The row says when the last one was made and whether it would survive this disk, and holds the
   switch, the folder and "Back up now". A press on a day puts that copy back: the studio restarts for it (server/put-back.mjs).
   Setup report (Settings › About and usage): how far setup got and how long each step took, as text a person may paste
   into an issue. Kept in this browser; the studio sends it nowhere. */
let backupView = null, backupBusy = false, backupAsked = 0;
let backupDraft = null;  // a folder typed and not saved yet: a redraw keeps it, and "Back up now" saves it first
async function loadBackup() {
  if (Date.now() - backupAsked < 30_000) return;
  backupAsked = Date.now();
  backupView = await api("/api/backup").catch((e) => ({ error: e.message }));
  if (page === "keys" && atHome()) renderHome(true);
}
async function backupSave(change) {
  let ok = true;
  try { backupView = await post("/api/backup/settings", change); if ("folder" in change) backupDraft = null; toast(`${ico("check", "sm")} ${esc(tr("bk.saved"))}`, 4000); }
  catch (e) { ok = false; toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); }
  renderHome(true);
  return ok;
}
async function putBack(b) {
  if (backupBusy || !await askYes(b.dataset.bkundo ? tr("sd.bkundoask") : tr("sd.bkask", { d: b.dataset.bkday }), { kind: "do", yes: tr(b.dataset.bkundo ? "sd.bkundo" : "sd.bkput") })) return;
  backupBusy = true;
  const asked = Date.now();
  try { await post("/api/backup/restore", { name: b.dataset.bkback }); }
  catch (err) { backupBusy = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 12000); return; }
  toast(`<span class="spin"></span> ${esc(tr("sd.bkputting"))}`, 180_000);
  for (let n = 0; n < 90; n++) {
    await new Promise((r) => setTimeout(r, 2000));
    try { const h = await (await fetch("/api/health", { cache: "no-store" })).json(); if (Date.parse(h.started) > asked) return location.reload(); } catch { /* still restarting */ }
  }
  backupBusy = false; toast(`${ico("alert", "sm")} ${esc(tr("sd.bkslow"))}`, 60_000);
}
document.addEventListener("input", (e) => { if (e.target.id === "bkFolder") backupDraft = e.target.value; });
document.addEventListener("change", async (e) => {
  if (e.target.matches?.("[data-bkon]")) backupSave({ on: e.target.checked });
  if (!e.target.matches?.("[data-ckuse]")) return;
  e.target.disabled = true;
  try { await post("/api/settings", { computer_keys: e.target.checked }); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  loadKeys();
});
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-bksave]")) { backupSave({ folder: $("#bkFolder")?.value.trim() || "" }); return; }
  if (e.target.closest?.("[data-srcopy]")) {
    try { await navigator.clipboard.writeText(setupReport()); toast(`${ico("copy", "sm")} ${esc(tr("sr.copied"))}`, 4000); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  const day = e.target.closest?.("[data-bkback]");
  if (day) return putBack(day);
  if (!e.target.closest?.("[data-bknow]") || backupBusy) return;
  if (backupDraft !== null && backupDraft.trim() !== (backupView?.settings?.folder || "") && !(await backupSave({ folder: backupDraft.trim() }))) return;
  backupBusy = true; renderHome(true);
  try { const m = await post("/api/backup", {}); toast(`${ico("check", "sm")} ${esc(tr("bk.done", { f: m.name }))}`, 8000); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 12000); }
  backupBusy = false; backupAsked = 0;
  if (page === "keys" && atHome()) renderHome(true);
});

/* When each setup step was first seen done, in this browser: {start, <step key>: ISO}. A step that was already done the
   first time the page looked has no time (null): the report must not pretend it took a second. */
function setupLog() { try { return JSON.parse(lsGet("lc.setup", "")) || {}; } catch { return {}; } }
function setupSeen() {
  const was = setupLog(), log = { ...was }, first = !log.start;
  if (first) log.start = new Date().toISOString();
  for (const s of startSteps()) if (s.ok && log[s.key] === undefined) log[s.key] = first ? null : new Date().toISOString();
  if (Object.keys(log).length !== Object.keys(was).length) lsSet("lc.setup", JSON.stringify(log));
}
function setupReport() {
  const log = setupLog(), m = sys.health?.machine || {}, own = overview.reels.filter((r) => !r.house);
  const step = (s) => {
    const min = log[s.key] && log.start ? Math.round((Date.parse(log[s.key]) - Date.parse(log.start)) / 60_000) : null;
    return `- [${s.ok ? "x" : " "}] ${s.key.replace("setup.", "")}${s.optional ? " (optional)" : ""}${s.ok && min != null ? `, ${min} min after the first open` : ""}`;
  };
  return [`Lazycow Studio ${about?.version || "?"}${about?.build ? ` (build ${about.build})` : ""}`,
    `${m.platform || "?"}, ${m.threads || "?"} threads, ${m.ramGb || "?"} GB memory, check: ${sys.health?.verdict || "?"}`,
    "Setup:", ...startSteps().map(step),
    `Reels: ${own.length} made, ${own.filter((r) => r.status === "approved").length} approved`].join("\n");
}
function setupReportHtml() {
  // The steps as squares, and the text of it a press away.
  const steps = overviewLoaded ? startSteps() : [];
  return sdCard("st-rep", "list", tr("sr.h"), why("sr.note"), !overviewLoaded ? `<p class="st-say2">–</p>` : `<ol class="st-did">${steps.map((s) => `<li class="${s.ok ? "on" : ""}">${ico(s.ok ? "check" : "clock", "sm")}${esc(tr(s.key))}</li>`).join("")}</ol>
    <p class="st-acts"><button type="button" data-srcopy="1" data-kind="do">${ico("copy", "sm")}${esc(tr("sr.copy"))}</button></p><details><summary>${esc(tr("sr.show"))}</summary><pre class="doc">${esc(setupReport())}</pre></details>`);
}
