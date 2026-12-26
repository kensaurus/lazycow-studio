/* ---------- Keep, hand over, merge a project; move an app (22 Dec 2026) ----------
   Behind a project's dots in the Projects window: Save as a file, Invite someone, Back up now, Merge into another. On an
   app's page: Move or copy it to another project, or give it its own. Each one copies first, so a step that fails
   changes nothing (server/routes/projects.mjs, py/studio/bundle.py). */
Object.assign(I18N.en, {
  "wm.none": "Nothing in it yet", "wm.longs": "long videos: {n}", "wm.photos": "photo posts: {n}", "wm.apps1": "1 app: {l}", "wm.appsn": "{n} apps: {l}", "wm.set": "Name, colour and folder", "wm.src": "Footage folder", "wm.more": "+{n}", "wm.reels": "reel plans: {n}", "wm.save": "Save as a file", "wm.invite": "Invite someone", "wm.backup": "Back up now", "wm.merge": "Merge into another…",
  "wm.saved": "Saved: {f} ({m} MB).", "wm.working": "Working… large projects take a minute.", "wm.backed": "Backed up: {f}", "wm.folderset": "Footage folder changed.",
  "wm.savenote": "Reel plans, words, apps and their videos. Not footage, sign-ins or keys.",
  "wm.inv1": "Send them this file", "wm.inv2": "and this message", "wm.file": "Download the project file", "wm.copy": "Copy the message", "wm.copied": "Copied.",
  "wm.invnote": "They get their own copy: later changes are not shared, and they connect their own accounts. To let a team watch app videos in one place, use Send to Mushi.",
  "wm.msg": "I am sharing the project \"{n}\" with you.\n1. Install Lazycow Studio (free): run  npx lazycow  or see https://github.com/kensaurus/lazycow-studio\n2. Press the project's name at the top left, then Import a project file.\n3. Choose the file I sent with this message.",
  "wm.into": "Copy everything from {n} into", "wm.mnote": "Adds its apps, reel plans, words and footage folders. Nothing there is replaced, and {n} stays as it is. Accounts, bookings and finished reels do not move.", "wm.mgo": "Merge", "wm.cancel": "Cancel",
  "wm.mdone": "{to} now has everything from {from}: {l}.", "wm.nothing": "nothing new, it was all there", "wm.dapps": "apps {n}", "wm.dreels": "reel plans {n}", "wm.dex": "explainers {n}", "wm.dwords": "words {n}",
  "wm.nobackup": "No backup was made first: {e}", "wm.close": "Close",
  "wm.move": "Move or copy…", "wm.where": "Put {n} in", "wm.own": "a new project of its own", "wm.mv": "Move", "wm.cp": "Copy", "wm.with": "Its pictures, videos and explainers go with it.",
  "wm.moved": "{n} is now in {p}.", "wm.cped": "{n} is now in {p} too.", "wm.stayed": "Explainers that were posted stay here.", "wm.open": "Open {p}", "wm.importedn": "{n} is on the list, with {l}.",
});
Object.assign(I18N.ja, {
  "wm.none": "まだ何もありません", "wm.longs": "長い動画{n}本", "wm.photos": "写真投稿{n}件", "wm.apps1": "アプリ1個：{l}", "wm.appsn": "アプリ{n}個：{l}", "wm.set": "名前・色・フォルダー", "wm.src": "素材フォルダー", "wm.more": "ほか{n}個", "wm.reels": "リールの計画{n}本", "wm.save": "ファイルに保存", "wm.invite": "人を招待", "wm.backup": "今すぐバックアップ", "wm.merge": "ほかのプロジェクトにまとめる…",
  "wm.saved": "保存しました：{f}（{m} MB）", "wm.working": "処理中です。大きなプロジェクトは1分ほどかかります。", "wm.backed": "バックアップしました：{f}", "wm.folderset": "素材フォルダーを変えました。",
  "wm.savenote": "リールの計画、言葉、アプリとその動画が入ります。素材、ログイン、キーは入りません。",
  "wm.inv1": "このファイルと", "wm.inv2": "このメッセージを送ってください", "wm.file": "プロジェクトファイルをダウンロード", "wm.copy": "メッセージをコピー", "wm.copied": "コピーしました。",
  "wm.invnote": "相手には別のコピーが渡ります。あとからの変更は共有されず、アカウントは相手が自分でつなぎます。アプリ動画をチームで見るなら「Mushiに送る」を使ってください。",
  "wm.msg": "プロジェクト「{n}」を共有します。\n1. Lazycow Studio（無料）を入れます： npx lazycow を実行するか、https://github.com/kensaurus/lazycow-studio を見てください。\n2. 左上のプロジェクト名を押し、「プロジェクトファイルを読み込む」を選びます。\n3. このメッセージと一緒に送ったファイルを選びます。",
  "wm.into": "{n}の中身をすべてコピーする先", "wm.mnote": "アプリ、リールの計画、言葉、素材フォルダーを足します。コピー先のものは置き換えず、{n}もそのまま残ります。アカウント、予約、完成したリールは移りません。", "wm.mgo": "まとめる", "wm.cancel": "やめる",
  "wm.mdone": "{from}の中身を{to}に入れました：{l}。", "wm.nothing": "新しいものはなく、すべて入っていました", "wm.dapps": "アプリ{n}個", "wm.dreels": "リールの計画{n}本", "wm.dex": "解説動画{n}本", "wm.dwords": "言葉{n}件",
  "wm.nobackup": "先にバックアップできませんでした：{e}", "wm.close": "閉じる",
  "wm.move": "移動・コピー…", "wm.where": "{n}の入れ先", "wm.own": "新しい専用プロジェクト", "wm.mv": "移動", "wm.cp": "コピー", "wm.with": "画像、動画、解説動画も一緒に移ります。",
  "wm.moved": "{n}を{p}に移しました。", "wm.cped": "{n}を{p}にもコピーしました。", "wm.stayed": "投稿済みの解説動画はここに残しました。", "wm.open": "{p}を開く", "wm.importedn": "{n}を追加しました（{l}）。",
});
/* One open box at a time. show: "", "invite" or "merge"; said: the last result, in words. */
const WM = { id: "", show: "", busy: false, err: "", said: "", file: null, app: "", appErr: "", appDone: null };
const wmReset = (id = "") => Object.assign(WM, { id, show: "", err: "", said: "", file: null });
function wmHolds(w) {
  // One app may be here more than once (a release each, a language each): named once.
  const a = [...new Set(w.apps || [])], names = a.slice(0, 3).join(", ") + (a.length > 3 ? ` ${tr("wm.more", { n: a.length - 3 })}` : "");
  return [a.length ? tr(a.length === 1 ? "wm.apps1" : "wm.appsn", { n: a.length, l: names }) : "", w.reels ? tr("wm.reels", { n: w.reels }) : "", w.longs ? tr("wm.longs", { n: w.longs }) : "", w.photos ? tr("wm.photos", { n: w.photos }) : ""].filter(Boolean).join(" · ") || (w.main ? "" : tr("wm.none"));
}
const wmGot = (r) => [["wm.dapps", r.apps?.length], ["wm.dreels", r.reels], ["wm.dex", r.explainers], ["wm.dwords", r.words]].filter(([, n]) => n).map(([k, n]) => tr(k, { n })).join(", ") || tr("wm.nothing");
const wmPick = (id, not, own = "") => `<select id="${id}">${own ? `<option value="">${esc(own)}</option>` : ""}${wsView.list.filter((x) => x.id !== not).map((x) => `<option value="${esc(x.id)}">${esc(x.name)}</option>`).join("")}</select>`;
function wmHtml(w) {
  const mine = WM.id === w.id, off = WM.busy ? "disabled" : "", many = wsView.list.length > 1;
  const btn = (what, icon, key) => `<button type="button" data-wmdo="${what}" ${off} data-kind="${what === "merge" || what === "invite" ? "open" : "do"}">${ico(icon, "sm")}${esc(tr(key))}</button>`;
  const box = !mine ? "" : WM.show === "invite" ? `<div class="wmbox"><p><b>1.</b> ${esc(tr("wm.inv1"))}</p><p><button type="button" class="primary" data-wmdo="save" ${off} data-kind="do">${ico("download", "sm")}${esc(tr("wm.file"))}</button></p>
      <p><b>2.</b> ${esc(tr("wm.inv2"))}</p><textarea id="wmMsg" rows="6" readonly aria-label="${esc(tr("wm.inv2"))}">${esc(tr("wm.msg", { n: w.name }))}</textarea>
      <p><button type="button" data-wmdo="copy" data-kind="do">${ico("copy", "sm")}${esc(tr("wm.copy"))}</button></p><p class="meta">${esc(tr("wm.invnote"))}</p></div>`
    : WM.show === "merge" ? `<div class="wmbox"><label><span>${esc(tr("wm.into", { n: w.name }))}</span>${wmPick("wmTo", w.id)}</label><p class="meta">${esc(tr("wm.mnote", { n: w.name }))}</p>
      <div class="row"><button type="button" class="primary" data-wmdo="mergego" ${off} data-kind="do">${esc(tr("wm.mgo"))}</button><button type="button" data-wmdo="cancel" ${off} data-kind="quiet">${esc(tr("wm.cancel"))}</button></div></div>` : "";
  return `<div class="wmacts">${btn("save", "download", "wm.save")}${btn("invite", "send", "wm.invite")}${btn("backup", "refresh", "wm.backup")}${many ? btn("merge", "layers", "wm.merge") : ""}</div>
    ${mine && WM.busy ? `<p class="meta" role="status">${ico("hourglass", "sm")} ${esc(tr("wm.working"))}</p>` : ""}
    ${mine && WM.err ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(WM.err)}</p>` : ""}
    ${mine && WM.said ? `<p class="wmsaid" role="status">${ico("check", "sm")} ${esc(WM.said)}</p>` : ""}${box || `${why("wm.savenote")}`}`;
}
const wmPaint = () => { wsForce = true; paintWs(); };
async function wmDo(what, id) {
  if (WM.busy) return;
  if (WM.id !== id) wmReset(id);
  if (what === "copy") { try { await navigator.clipboard.writeText($("#wmMsg").value); toast(`${ico("copy", "sm")} ${esc(tr("wm.copied"))}`, 2500); } catch { $("#wmMsg").select(); } return; }
  if (["invite", "merge", "cancel"].includes(what)) { Object.assign(WM, { show: what === "cancel" || WM.show === what ? "" : what, err: "", said: "" }); wmPaint(); return; }
  const to = $("#wmTo")?.value;
  Object.assign(WM, { busy: true, err: "", said: "" }); wmPaint();
  try {
    if (what === "save") {
      const r = await post("/api/workspaces/pack", { id });
      WM.said = tr("wm.saved", { f: r.name, m: Math.max(0.1, r.bytes / 1e6).toFixed(1) });
      const a = document.createElement("a"); a.href = r.url; a.download = r.name; a.click();
    } else if (what === "backup") WM.said = tr("wm.backed", { f: (await post("/api/workspaces/backup", { id })).name });
    else {
      const r = await post("/api/workspaces/merge", { from: id, to });
      Object.assign(WM, { show: "", said: [tr("wm.mdone", { from: r.from, to: r.to, l: wmGot(r) }), r.backup?.error ? tr("wm.nobackup", { e: r.backup.error }) : ""].filter(Boolean).join(" ") });
      wsView = await api("/api/workspaces");
      if (to === wsView.running && PV.view) { PV.view = null; if (page === "product") renderHome(true); }
    }
  } catch (err) { WM.err = err.message; }
  WM.busy = false; wmPaint();
}
/** A project file from someone: the new kind holds apps and videos too, the older one is JSON. */
async function wmImport(file) {
  if (/\.json$/i.test(file.name)) return post("/api/workspaces/import", { bundle: JSON.parse(await file.text()) });
  const r = await api("/api/workspaces/unpack", { method: "POST", headers: { "Content-Type": "application/zip" }, body: file });
  return { ...await api("/api/workspaces"), ...r, zip: true };
}
/* On an app's page. */
function wmAppHtml(k) {
  const d = WM.appDone;
  if (d) return `<div class="wmapp" role="status"><span>${ico("check", "sm")} ${esc(tr(d.copied ? "wm.cped" : "wm.moved", { n: d.app, p: d.to }))}${d.stayed ? ` ${esc(tr("wm.stayed"))}` : ""}</span>
    ${wsView?.pinned ? "" : `<button type="button" data-wmopen="${esc(d.id)}" data-kind="open">${esc(tr("wm.open", { p: d.to }))}</button>`}<button type="button" class="linkbtn" data-wmapp="close">${esc(tr("wm.close"))}</button></div>`;
  if (!k || WM.app !== k.name || !wsView) return "";
  const off = WM.busy ? "disabled" : "";
  return `<div class="wmapp"><label><span>${esc(tr("wm.where", { n: k.app.name }))}</span>${wmPick("wmAppTo", wsView.running, tr("wm.own"))}</label>
    <button type="button" class="primary" data-wmapp="move" ${off} data-kind="do">${esc(tr("wm.mv"))}</button><button type="button" data-wmapp="copy" ${off} data-kind="do">${esc(tr("wm.cp"))}</button><button type="button" class="linkbtn" data-wmapp="close" ${off}>${esc(tr("wm.cancel"))}</button>
    <p class="meta">${WM.busy ? `${ico("hourglass", "sm")} ${esc(tr("wm.working"))}` : esc(tr("wm.with"))}</p>${WM.appErr ? `<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(WM.appErr)}</p>` : ""}</div>`;
}
async function wmApp(what) {
  const k = PV.kit;
  if (what === "close" || what === "ask") {
    Object.assign(WM, { app: what === "ask" ? k?.name || "" : "", appErr: "", appDone: null });
    if (what === "ask") wsView = await api("/api/workspaces").catch(() => wsView);
    return renderHome(true);
  }
  const to = $("#wmAppTo")?.value;
  Object.assign(WM, { busy: true, appErr: "" }); renderHome(true);
  try {
    const r = await post("/api/workspaces/move-app", { from: wsView.running, app: k.name, copy: what === "copy", ...(to ? { to } : { name: k.app.name }) });
    Object.assign(WM, { app: "", appDone: { ...r, app: k.app.name } });
    wsView = await api("/api/workspaces");
    if (!r.copied) { Object.assign(PV, { kit: null, kitName: "", view: null }); if (/^#\/product\//.test(location.hash)) window.history.replaceState(null, "", "#/product"); }
  } catch (err) { WM.appErr = err.message; }
  WM.busy = false; renderHome(true);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-wmdo], [data-wmapp], [data-wmopen]");
  if (!b) return;
  if (b.dataset.wmdo) return void wmDo(b.dataset.wmdo, wsMore);
  if (b.dataset.wmapp) return void wmApp(b.dataset.wmapp);
  const w = wsView?.list.find((x) => x.id === b.dataset.wmopen), there = wsView?.elsewhere?.[w?.id];
  if (there) window.open(there, "_blank", "noopener"); else if (w) switchProject(w.id, w.name).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000));
});
document.addEventListener("change", async (e) => {
  const n = e.target.closest?.("[data-wmsource]");
  if (!n) return;
  const id = n.dataset.wmsource, was = wsView.list.find((x) => x.id === id)?.source || "";
  try {
    wsView = await post("/api/workspaces/edit", { id, source: n.value.trim() });
    toast(`${ico("check", "sm")} ${esc(tr("wm.folderset"))}`, 3000);
    if (id === wsView.running && !wsView.pinned) await switchProject(id, wsView.list.find((x) => x.id === id)?.name || "");  // opened again, on its new folder
  } catch (err) { n.value = was; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
});
