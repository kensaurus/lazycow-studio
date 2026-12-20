/* ---------- Backups and the setup report (20 Dec 2026, the outside audit) ----------
   Backups (Settings › General & AI › Everyday): the studio makes one a day by itself (server/review.mjs tickBackup,
   py/studio/backup.py). The row says when the last one was made and whether it would survive this disk, and holds the
   switch, the folder and "Back up now". Putting one back is a command with the studio closed (docs/user-guide.md).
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
function backupRow(row) {
  loadBackup();
  const v = backupView;
  if (!v || v.error) return row("download", tr("bk.h"), esc(v?.error || "…"));
  const on = v.settings.on !== false, newest = v.backups[0], bad = on && v.last && v.last.ok === false;
  const said = !on ? tr("bk.off") : bad ? tr("bk.failed", { e: v.last.error || "" })
    : newest ? tr("bk.last", { t: whenText(newest.at), s: Math.max(1, Math.round(newest.bytes / 1e6)), n: v.backups.length }) : tr("bk.none");
  const ctl = `<label class="switch"><input type="checkbox" data-bkon="1" ${on ? "checked" : ""}><span>${esc(tr("bk.daily"))}</span></label>
    <button type="button" data-bknow="1" ${backupBusy ? "disabled" : ""} data-kind="do">${backupBusy ? `<span class="spin"></span> ${esc(tr("bk.busy"))}` : `${ico("download", "sm")}${esc(tr("bk.now"))}`}</button>`;
  return row("download", tr("bk.h"), `<span title="${esc(tr("bk.what"))}">${bad ? `${ico("alert", "sm")} ` : ""}${esc(said)}</span>`, ctl)
    + `<li class="ev-row ev-sub"><span></span><b>${esc(tr("bk.folder"))}</b><span class="ev-val">${esc(tr(on && v.sameDisk ? "bk.same" : "bk.what"))}</span><span class="ev-ctl"><input type="text" id="bkFolder" value="${esc(backupDraft ?? v.settings.folder ?? "")}" placeholder="${esc(tr("bk.folderph"))}" aria-label="${esc(tr("bk.folder"))}"><button type="button" data-bksave="1" data-kind="do">${ico("check", "sm")}${esc(tr("bk.save"))}</button></span></li>`;
}
async function backupSave(change) {
  let ok = true;
  try { backupView = await post("/api/backup/settings", change); if ("folder" in change) backupDraft = null; toast(`${ico("check", "sm")} ${esc(tr("bk.saved"))}`, 4000); }
  catch (e) { ok = false; toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); }
  renderHome(true);
  return ok;
}
document.addEventListener("input", (e) => { if (e.target.id === "bkFolder") backupDraft = e.target.value; });
document.addEventListener("change", (e) => { if (e.target.matches?.("[data-bkon]")) backupSave({ on: e.target.checked }); });
document.addEventListener("click", async (e) => {
  if (e.target.closest?.("[data-bksave]")) { backupSave({ folder: $("#bkFolder")?.value.trim() || "" }); return; }
  if (e.target.closest?.("[data-srcopy]")) {
    try { await navigator.clipboard.writeText(setupReport()); toast(`${ico("copy", "sm")} ${esc(tr("sr.copied"))}`, 4000); } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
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
  if (!overviewLoaded) return "";
  return `<h3 class="ev-h">${esc(tr("sr.h"))}</h3><p class="meta">${esc(tr("sr.note"))}</p>
    <p><button type="button" data-srcopy="1" data-kind="do">${ico("copy", "sm")}${esc(tr("sr.copy"))}</button></p><details><summary>${esc(tr("sr.show"))}</summary><pre class="doc">${esc(setupReport())}</pre></details>`;
}
