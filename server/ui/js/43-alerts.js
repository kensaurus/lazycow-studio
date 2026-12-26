/* ---------- Alerts away from the computer (server/notify.mjs, 22 Dec 2026) ----------
   Settings › General › Everyday: one row under Backups. Off until someone gives an address: an ntfy topic (a push on
   the phone) or a webhook. The row holds the switch and "Send a test"; "Set up" opens the address and the five switches,
   which stay closed the rest of the time. The address is a secret: it goes to the studio once and only its host comes back. */
Object.assign(I18N.en, {
  "al.h": "Alerts", "al.off": "Off", "al.on": "On, to {h}", "al.what": "Tells you when something needs you while you are away from the computer. This computer must be on, and it covers the open project. Sent: what happened, the reel's name, the network, the project's name. Never sent: keys, sign-ins, e-mail addresses, folders.",
  "al.last": "Last one {t}", "al.failed": "The last one did not go: {e}", "al.turn": "On", "al.test": "Send a test", "al.sending": "Sending…", "al.setup": "Set up", "al.close": "Close", "al.sent": "Sent. Look at your phone or your webhook.",
  "al.to": "Send to", "al.ntfy": "My phone (ntfy)", "al.webhook": "A webhook", "al.ntfyhow": "Install the free ntfy app, add a topic there, and put the same name here.", "al.ntfywhy": "Anyone who knows the topic's name can read it, so use a name nobody can guess. With your own ntfy server, give its full address.",
  "al.hookhow": "The address from Zapier, Make, n8n or your own program.", "al.hookwhy": "Each alert is one JSON message. With a signing secret, your program can check that it came from this studio. The format is in docs/integrations.md.",
  "al.address": "Address", "al.topicph": "Topic name", "al.hookph": "https://…", "al.saved": "Saved ({h}). Type a new one to change it.", "al.random": "Make a name", "al.copied": "Copied. Add this topic in the ntfy app, then press Save.", "al.key": "Key", "al.token": "Access token (if needed)", "al.secret": "Signing secret (if wanted)", "al.keyset": "Key saved", "al.save": "Save", "al.remove": "Remove", "al.removed": "Address removed. Alerts are off.",
  "al.about": "Tell me about", "al.e.post.failed": "Post failed", "al.e.post.missed": "Post missed", "al.e.signin": "Sign-in ending", "al.e.reel.ready": "Reel to review", "al.e.film.plan": "Your filming day", "al.e.film.next": "What to film, every", "al.day": "Day of the filming list", "al.ok": "Alerts saved",
});
Object.assign(I18N.ja, {
  "al.h": "お知らせ", "al.off": "オフ", "al.on": "オン（送り先：{h}）", "al.what": "パソコンの前にいないときに、対応が必要なことをお知らせします。このパソコンがオンの間、開いているプロジェクトについて送ります。送るもの：起きたこと、リール名、ネットワーク名、プロジェクト名。送らないもの：キー、サインイン情報、メールアドレス、フォルダの場所。",
  "al.last": "前回 {t}", "al.failed": "前回は送れませんでした：{e}", "al.turn": "オン", "al.test": "テストを送る", "al.sending": "送信中…", "al.setup": "設定する", "al.close": "閉じる", "al.sent": "送りました。スマホかWebhookを確認してください。",
  "al.to": "送り先", "al.ntfy": "スマホ（ntfy）", "al.webhook": "Webhook", "al.ntfyhow": "無料のntfyアプリを入れてトピックを追加し、同じ名前をここに入れます。", "al.ntfywhy": "トピック名を知っている人は誰でも読めます。推測されない名前にしてください。自分のntfyサーバーを使う場合は、完全なアドレスを入れます。",
  "al.hookhow": "Zapier、Make、n8n、または自分のプログラムのアドレスです。", "al.hookwhy": "お知らせ1件につきJSONを1通送ります。署名用の秘密の文字列を入れると、このスタジオから届いたことを確かめられます。形式はdocs/integrations.mdにあります。",
  "al.address": "アドレス", "al.topicph": "トピック名", "al.hookph": "https://…", "al.saved": "保存済み（{h}）。変えるときは新しく入力します。", "al.random": "名前を作る", "al.copied": "コピーしました。ntfyアプリでこのトピックを追加してから、保存を押してください。", "al.key": "キー", "al.token": "アクセストークン（必要な場合）", "al.secret": "署名用の秘密の文字列（任意）", "al.keyset": "キーは保存済み", "al.save": "保存", "al.remove": "削除", "al.removed": "アドレスを削除しました。お知らせはオフです。",
  "al.about": "知らせること", "al.e.post.failed": "投稿の失敗", "al.e.post.missed": "投稿もれ", "al.e.signin": "サインイン切れ", "al.e.reel.ready": "確認待ちのリール", "al.e.film.plan": "撮影の日", "al.e.film.next": "次に撮るもの（毎週）", "al.day": "撮影リストの曜日", "al.ok": "お知らせの設定を保存しました",
});
/* AL: what the studio said, what is typed and not saved yet (a redraw keeps it), and whether the set-up is open. */
const AL = { v: null, asked: 0, open: false, busy: false, kind: null, address: "", key: "" };
const alDraw = () => { if (page === "keys" && atHome()) renderHome(true); };
async function loadAlerts() {
  if (Date.now() - AL.asked < 30_000) return;
  AL.asked = Date.now();
  AL.v = await api("/api/alerts").catch((e) => ({ error: e.message }));
  alDraw();
}
function alertsRow(row) {
  loadAlerts();
  const v = AL.v;
  if (!v || v.error) return row("bell", tr("al.h"), esc(v?.error || "…"));
  const bad = v.last && !v.last.ok, why1 = bad ? (lang === "ja" && v.last.ja?.error) || v.last.error || "" : "";
  const said = [v.on ? tr("al.on", { h: v.address.host }) : tr("al.off"), bad ? tr("al.failed", { e: why1 }) : v.last ? tr("al.last", { t: whenText(v.last.at) }) : ""].filter(Boolean).join(" · ");
  const ctl = (v.address.set ? `<label class="switch"><input type="checkbox" data-alon="1" ${v.on ? "checked" : ""}><span>${esc(tr("al.turn"))}</span></label>
      <button type="button" data-altest="1" ${AL.busy ? "disabled" : ""} data-kind="send">${AL.busy ? `<span class="spin"></span> ${esc(tr("al.sending"))}` : `${ico("send", "sm")}${esc(tr("al.test"))}`}</button>` : "")
    + `<button type="button" data-alopen="1" data-kind="${AL.open ? "quiet" : "open"}" aria-expanded="${AL.open}">${ico("gear", "sm")}${esc(tr(AL.open ? "al.close" : "al.setup"))}</button>`;
  return row("bell", tr("al.h"), `${bad ? `${ico("alert", "sm")} ` : ""}${esc(said)}${why("al.what")}`, ctl) + (AL.open ? alertsSetup(v) : "");
}
function alertsSetup(v) {
  const kind = AL.kind || v.kind, phone = kind === "ntfy", same = kind === v.kind, set = same && v.address.set;
  const sub = (label, value, ctl) => `<li class="ev-row ev-sub"><span></span><b>${esc(label)}</b><span class="ev-val">${value}</span><span class="ev-ctl">${ctl}</span></li>`;
  const day = (d) => new Date(Date.UTC(2026, 10, 15 + d)).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "long", timeZone: "UTC" });  // 15 Nov 2026 is a Sunday
  const tick = (e) => `<label class="switch"><input type="checkbox" data-alevent="${e}" ${v.events[e] ? "checked" : ""}><span>${esc(tr(`al.e.${e}`))}</span></label>`;
  return sub(tr("al.to"), `${esc(tr(phone ? "al.ntfyhow" : "al.hookhow"))}${why(phone ? "al.ntfywhy" : "al.hookwhy")}`,
    `<select data-alkind="1" aria-label="${esc(tr("al.to"))}">${["ntfy", "webhook"].map((k) => `<option value="${k}" ${k === kind ? "selected" : ""}>${esc(tr(`al.${k}`))}</option>`).join("")}</select>`)
    + sub(tr("al.address"), esc(set ? tr("al.saved", { h: v.address.host }) : ""), `<input type="text" id="alAddress" value="${esc(AL.address)}" placeholder="${esc(tr(phone ? "al.topicph" : "al.hookph"))}" aria-label="${esc(tr("al.address"))}" autocomplete="off" spellcheck="false">${phone ? `<button type="button" data-alrandom="1" data-kind="do">${ico("sparkle", "sm")}${esc(tr("al.random"))}</button>` : ""}`)
    + sub(tr("al.key"), esc(set && v.key.set ? tr("al.keyset") : ""), `<input type="password" id="alKey" value="${esc(AL.key)}" placeholder="${esc(tr(phone ? "al.token" : "al.secret"))}" aria-label="${esc(tr(phone ? "al.token" : "al.secret"))}" autocomplete="new-password">
      <button type="button" data-alsave="1" data-kind="do">${ico("check", "sm")}${esc(tr("al.save"))}</button>${set ? `<button type="button" data-alremove="1" data-kind="drop">${esc(tr("al.remove"))}</button>` : ""}`)
    + `<li class="ev-row ev-sub al-what"><span></span><b>${esc(tr("al.about"))}</b><span class="ev-ctl">${Object.keys(v.events).slice(0, -1).map(tick).join("")}<span class="al-film">${tick("film.next")}<select data-alday="1" aria-label="${esc(tr("al.day"))}">${[1, 2, 3, 4, 5, 6, 0].map((d) => `<option value="${d}" ${d === v.filmDay ? "selected" : ""}>${esc(day(d))}</option>`).join("")}</select></span></span></li>`;
}
async function alSave(change, said = "al.ok") {
  try { AL.v = await post("/api/alerts", { lang, ...change }); toast(`${ico("check", "sm")} ${esc(tr(said))}`, 4000); return true; }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); return false; }
  finally { alDraw(); }
}
/** A topic name nobody can guess: 100 random bits, in letters and digits that are easy to type on a phone. */
const alName = () => `studio-${[...crypto.getRandomValues(new Uint8Array(20))].map((n) => "abcdefghjkmnpqrstuvwxyz23456789ab"[n & 31]).join("")}`;
document.addEventListener("input", (e) => { if (e.target.id === "alAddress") AL.address = e.target.value; else if (e.target.id === "alKey") AL.key = e.target.value; });
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches?.("[data-alon]")) alSave({ on: t.checked });
  else if (t.matches?.("[data-alevent]")) alSave({ events: { [t.dataset.alevent]: t.checked } });
  else if (t.matches?.("[data-alday]")) alSave({ filmDay: Number(t.value) });
  else if (t.matches?.("[data-alkind]")) { AL.kind = t.value; AL.address = AL.key = ""; alDraw(); }
});
document.addEventListener("click", async (e) => {
  const on = (/** @type {string} */ s) => e.target.closest?.(s);
  if (on("[data-alopen]")) { AL.open = !AL.open; alDraw(); return; }
  if (on("[data-alrandom]")) {
    AL.address = alName(); alDraw();
    try { await navigator.clipboard.writeText(AL.address); toast(`${ico("copy", "sm")} ${esc(tr("al.copied"))}`, 9000); } catch { /* the name stands in the box */ }
    return;
  }
  if (on("[data-alremove]")) { if (await alSave({ address: "" }, "al.removed")) { AL.address = AL.key = ""; AL.kind = null; alDraw(); } return; }
  if (on("[data-alsave]")) {
    const address = AL.address.trim(), key = AL.key.trim();
    // The first address also turns alerts on: that is what it was typed for.
    const change = { ...(AL.kind && (address || AL.kind !== AL.v.kind) ? { kind: AL.kind } : {}), ...(address ? { address, ...(AL.v.address.set ? {} : { on: true }) } : {}), ...(key ? { key } : {}) };
    if (await alSave(change)) { AL.address = AL.key = ""; AL.kind = null; alDraw(); }
    return;
  }
  if (!on("[data-altest]") || AL.busy) return;
  AL.busy = true; alDraw();
  try {
    const r = await post("/api/alerts/test", {});
    AL.v = r.settings;
    toast(`${ico(r.ok ? "check" : "alert", "sm")} ${esc(r.ok ? tr("al.sent") : (lang === "ja" && r.ja) || r.error)}`, 9000);
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
  AL.busy = false; alDraw();
});
