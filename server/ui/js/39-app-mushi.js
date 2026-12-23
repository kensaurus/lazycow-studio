/* ---------- A finished app video, in the app's Mushi project (22 Dec 2026) ----------
   One quiet row under a finished video. Not connected: "Send to Mushi" opens the window that connects every app at once
   (45-mushi-connect.js); from there, a box for the code Mushi's App videos page gives for one app (a key, so only a
   person pastes it; py/studio/mushi_link.py keeps it sealed). Connected: it says the video is
   there, with a link to watch it, and new videos follow by themselves unless that is switched off. */
Object.assign(I18N.en, {
  "pm.send": "Send to Mushi", "pm.why": "Your team can watch it in the app's Mushi project.", "pm.in": "In Mushi: {p}", "pm.not": "Not in Mushi yet: {p}", "pm.open": "Watch it there", "pm.again": "Send again",
  "pm.how": "In Mushi, open the project's App videos, press Connect Lazycow, and copy the code. Paste it here.", "pm.code": "Connect code", "pm.connect": "Connect and send", "pm.cancel": "Cancel",
  "pm.auto": "Send new videos by themselves", "pm.forget": "Disconnect", "pm.gone": "Disconnected. Videos already in Mushi stay there. To end the key too, revoke \"Lazycow videos\" in Mushi.", "pm.busy": "Sending…", "pm.done": "The video is in Mushi.",
});
Object.assign(I18N.ja, {
  "pm.send": "Mushiに送る", "pm.why": "アプリのMushiプロジェクトで、チームのみんなが見られます。", "pm.in": "Mushiに保存済み：{p}", "pm.not": "Mushiにはまだありません：{p}", "pm.open": "Mushiで見る", "pm.again": "もう一度送る",
  "pm.how": "Mushiでプロジェクトの「App videos」を開き、「Connect Lazycow」を押してコードをコピーし、ここに貼り付けてください。", "pm.code": "接続コード", "pm.connect": "つないで送る", "pm.cancel": "やめる",
  "pm.auto": "新しい動画は自動で送る", "pm.forget": "接続を解除", "pm.gone": "接続を解除しました。Mushiに送った動画はそのまま残ります。キーも無効にするには、Mushiで「Lazycow videos」を取り消してください。", "pm.busy": "送信中…", "pm.done": "Mushiに送りました。",
});
const PM = { open: false, busy: false, err: "", code: "" };
/** The way in, before a Mushi project is connected: one small button beside Download. */
const pmIcon = (k, r) => (r.ok && !k.mushi && !PM.open && !PM.busy ? `<button type="button" class="icon" data-mcopen="1" title="${esc(`${tr("pm.send")}. ${tr("pm.why")}`)}" aria-label="${esc(tr("pm.send"))}">${ico("send")}</button>` : "");
function pmHtml(k, preset, r) {
  const link = k.mushi, sent = link && Object.values(link.sent || {}).some((x) => x.preset === preset && String(x.at) >= String(r.made));
  const err = PM.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(PM.err)}</p>` : "";
  if (PM.busy) return `<div class="pm"><p class="meta" role="status">${ico("hourglass", "sm")} ${esc(tr("pm.busy"))}</p></div>`;
  if (link) return `<div class="pm"><div class="pm-row"><span>${ico(sent ? "check" : "info", "sm")} ${esc(sent ? tr("pm.in", { p: link.name || "Mushi" }) : tr("pm.not", { p: link.name || "Mushi" }))}</span>
      ${sent ? (link.view ? `<a href="${escUrl(link.view)}" target="_blank" rel="noopener">${esc(tr("pm.open"))}</a>` : "") + `<button type="button" class="linkbtn" data-pmsend="1">${esc(tr("pm.again"))}</button>` : `<button type="button" data-pmsend="1" data-kind="send">${esc(tr("pm.send"))}</button>`}</div>${err}
      <div class="pm-row meta"><label><input type="checkbox" id="pmAuto" ${link.auto ? "checked" : ""}> ${esc(tr("pm.auto"))}</label><button type="button" class="linkbtn" data-pmforget="1">${esc(tr("pm.forget"))}</button></div></div>`;
  if (!PM.open) return "";  // its button is one of the row's: pmIcon
  return `<div class="pm open"><p>${esc(tr("pm.how"))}</p>
      <div class="pm-row"><input id="pmCode" aria-label="${esc(tr("pm.code"))}" placeholder="mushi1.…" autocomplete="off" spellcheck="false" value="${esc(PM.code)}">
      <button type="button" class="primary" data-pmconnect="1" data-kind="send">${esc(tr("pm.connect"))}</button><button type="button" class="linkbtn" data-mcopen="1">${esc(tr("mc.open"))}</button><button type="button" class="linkbtn" data-pmcancel="1">${esc(tr("pm.cancel"))}</button></div>${err}</div>`;
}
async function pmDo(what, more = {}) {
  const name = PV.kit?.name, preset = pvKey();
  if (!name || PM.busy) return;
  const kitNow = (kit) => { if (PV.kit?.name === name && kit?.name === name) PV.kit.mushi = kit.mushi; };
  Object.assign(PM, { busy: true, err: "" }); pvPaintAct();
  try {
    if (what !== "send") kitNow(await post("/api/product/mushi", { name, do: what, ...more }));
    if (what === "connect") Object.assign(PM, { open: false, code: "" });
    if (what === "connect" || what === "send") {
      await post("/api/product/mushi", { name, do: "send", preset });
      kitNow(await api(`/api/product/kit?name=${encodeURIComponent(name)}`));
      toast(`${ico("check", "sm")} ${esc(tr("pm.done"))}`);
    } else if (what === "forget") toast(esc(tr("pm.gone")), 9000);
  } catch (err) {
    PM.err = err.message;
    if (err.code === "not_connected" && PV.kit?.name === name) { PV.kit.mushi = null; PM.open = true; }  // the key is gone or refused: ask for a new code here
  }
  PM.busy = false; pvPaintAct();
}
/** An explainer that shows a connected app, sent from the explainer's own page. */
async function pmExplainer(b) {
  b.disabled = true; b.textContent = tr("pm.busy");
  try {
    await post("/api/product/mushi", { name: b.dataset.pmapp, do: "send", explainer: b.dataset.pmexplainer });
    EX.list = await api("/api/explainers");
    toast(`${ico("check", "sm")} ${esc(tr("pm.done"))}`);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  if (page === "explainer" && atHome()) renderHome(true);
}
document.addEventListener("click", (e) => {
  const x = e.target.closest?.("[data-pmexplainer]");
  if (x) return void pmExplainer(x);
  const b = e.target.closest?.("[data-pmcancel], [data-pmconnect], [data-pmsend], [data-pmforget]");
  if (!b) return;
  const d = b.dataset;
  if (d.pmcancel) { Object.assign(PM, { open: false, err: "", code: "" }); pvPaintAct(); return; }
  if (d.pmconnect) { PM.code = document.getElementById("pmCode")?.value.trim() || ""; return void pmDo("connect", { code: PM.code }); }
  pmDo(d.pmsend ? "send" : "forget");
});
document.addEventListener("change", (e) => { if (e.target.id === "pmAuto") pmDo("auto", { auto: e.target.checked }); });
