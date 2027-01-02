/* ---------- Plugins, and the two networks you bring yourself (28 Dec 2026, docs/plugins.md) ----------
   Settings › Accounts › Plugins: what is in <STUDIO_HOME>/plugins, each off until a person has looked at its files and
   pressed Turn on. The press sends the fingerprint of the files that were shown (GET/POST /api/plugins), so a file that
   changed in between is refused. A plugin adds a network, and the lists of networks are written into the page by the
   server: after a press the page loads again.
   Also here: the button that writes a signing secret for the webhook. Keys pg_n.*, styles css/34-plugins.css. */
Object.assign(I18N.en, {
  "pg_n.t": "Plugins", "pg_n.why": "A plugin adds a network that somebody else wrote. Put its folder in the plugins folder, look at its files, then turn it on. If a file changes, it goes off again.",
  "pg_n.none": "No plugin yet. Put one in this folder:", "pg_n.where": "Folder", "pg_n.docs": "How to add or write one", "pg_n.again": "Look again",
  "pg_n.look": "Look and turn on", "pg_n.on": "Turn on", "pg_n.off": "Turn off", "pg_n.ison": "On", "pg_n.isoff": "Off", "pg_n.bad": "Needs a fix",
  "pg_n.warn": "A plugin is a program. It can do everything the studio can on this computer. Turn it on only if you trust who wrote it.",
  "pg_n.turned": "{n} is on. Now choose Use for this project.", "pg_n.offed": "{n} is off.",
  "pg_n.changed": "A file changed since you turned it on, so it is off. Look again, then turn it on.", "pg_n.make": "Make a key", "pg_n.made": "Copied. Put the same key into the other program.",
});
Object.assign(I18N.ja, {
  "pg_n.t": "プラグイン", "pg_n.why": "プラグインは、ほかの人が作った投稿先です。フォルダーに入れて、中のファイルを確かめてからオンにします。ファイルが変わると自動でオフに戻ります。",
  "pg_n.none": "まだありません。このフォルダーに入れてください：", "pg_n.where": "フォルダー", "pg_n.docs": "入れ方・作り方", "pg_n.again": "もう一度見る",
  "pg_n.look": "確かめてオンにする", "pg_n.on": "オンにする", "pg_n.off": "オフにする", "pg_n.ison": "オン", "pg_n.isoff": "オフ", "pg_n.bad": "直しが必要",
  "pg_n.warn": "プラグインはプログラムです。このパソコンでスタジオと同じことができます。作った人を信頼できるときだけオンにしてください。",
  "pg_n.turned": "{n}をオンにしました。次に「このプロジェクトで使う」を選んでください。", "pg_n.offed": "{n}をオフにしました。",
  "pg_n.changed": "オンにしたあとでファイルが変わったため、オフにしました。もう一度確かめてからオンにしてください。", "pg_n.make": "キーを作る", "pg_n.made": "コピーしました。同じキーを相手のプログラムにも入れてください。",
});
const PLUG_SAID = "studio.plugSaid";  // what to say after the page has loaded again
let plugView = null, plugErr = "", plugOpen = "", plugBusy = false, plugSaid = "";
function plugLoad() {
  if (plugBusy) return;
  plugBusy = true; plugErr = "";
  api("/api/plugins").then((v) => { plugView = v; }, (e) => { plugErr = e.message; }).then(() => { plugBusy = false; if (page === "accounts" && atHome()) renderHome(true); });
}
function plugRow(p) {
  const about = (lang === "ja" && p.aboutJa) || p.about, open = plugOpen === p.id && !p.on && p.hash;
  const pill = p.on ? mp("check", tr("pg_n.ison"), "s-posted") : p.problem ? mp("alert", tr("pg_n.bad"), "s-topost") : mp("eye", tr("pg_n.isoff"), "");
  const use = p.on && chanOf(p.id)?.off ? `<label class="switch"><input type="checkbox" data-neton="${esc(p.id)}"><span>${esc(tr("acc.use"))}</span></label>` : "";  // the next step, right here
  const act = p.on ? `${use}<button type="button" data-plugoff="${esc(p.id)}" data-kind="drop">${ico("x", "sm")}${esc(tr("pg_n.off"))}</button>`
    : p.hash ? `<button type="button" data-pluglook="${esc(p.id)}" aria-expanded="${!!open}" data-kind="bring">${ico("eye", "sm")}${esc(tr(open ? "acc.r.close" : "pg_n.look"))}</button>` : "";
  return `<li class="acrow pg-row" style="--nc:${/^#[0-9a-f]{6}$/i.test(p.channel?.color || "") ? p.channel.color : "var(--line)"}"><span class="pg-mark" aria-hidden="true">${esc(p.channel?.mark || "?")}</span>
    <div class="acr-main"><div class="acr-top"><b>${esc(p.name)}</b>${p.version ? `<span class="meta">${esc(p.version)}</span>` : ""}${pill}</div>
      ${about ? `<p class="acr-line">${esc(about)}</p>` : ""}${p.problem ? `<p class="acr-line bad">${esc(p.changed ? tr("pg_n.changed") : p.problem)}</p>` : ""}</div>
    <div class="acr-acts">${act}</div>
    ${open ? `<div class="acr-panel"><p class="pg-warn">${ico("alert", "sm")} ${esc(tr("pg_n.warn"))}</p>
      <ul class="pg-files">${p.files.map((f) => `<li><code>${esc(f.name)}</code><span class="meta">${esc(f.bytes < 1000 ? `${f.bytes} B` : `${(f.bytes / 1000).toFixed(1)} KB`)}</span></li>`).join("")}</ul>
      <button type="button" class="primary" data-plugon="${esc(p.id)}" data-kind="do">${ico("check", "sm")}${esc(tr("pg_n.on"))}</button></div>` : ""}</li>`;
}
/** The Plugins part of Settings › Accounts: folded, with how many there are. Open when one needs a look. */
function pluginsHtml() {
  if (!plugView && !plugErr) plugLoad();
  const list = plugView?.plugins || [], ask = list.some((p) => p.problem) || !!plugOpen || !!plugSaid;
  return `<details class="accsec accfold" id="plugins" ${ask ? "open" : ""}><summary><h2>${ico("layers", "sm")}${esc(tr("pg_n.t"))}<span class="count">${list.length}</span></h2>${whySum("pg_n.why")}</summary>
    ${plugErr ? `<p class="meta bad">${ico("alert", "sm")} ${esc(plugErr)}</p>` : ""}
    ${list.length ? `<ul class="acrows">${list.map(plugRow).join("")}</ul>` : ""}
    <div class="pg-foot">${list.length ? "" : `<span class="hx-plug" aria-hidden="true">${ico("folder")}${ico("chev-r")}<img src="/favicon.svg" alt=""></span>`}${plugView ? `<span class="meta">${esc(tr(list.length ? "pg_n.where" : "pg_n.none"))}</span><code>${esc(plugView.folder)}</code>` : ""}
      <button type="button" class="linkish" data-plugagain="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("pg_n.again"))}</button>
      <a class="linkish" href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/plugins.md" target="_blank" rel="noopener">${esc(tr("pg_n.docs"))} ↗</a></div></details>`;
}
async function plugTurn(id, on) {
  const p = plugView?.plugins.find((x) => x.id === id); if (!p) return;
  try {
    await post("/api/plugins", { id, on, hash: p.hash });
    try { sessionStorage.setItem(PLUG_SAID, tr(on ? "pg_n.turned" : "pg_n.offed", { n: p.name })); } catch { /* private window */ }
    location.reload();
  } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 10000); plugLoad(); }
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-plugon],[data-plugoff],[data-pluglook],[data-plugagain],[data-accmake]"); if (!b) return;
  const d = b.dataset;
  if (d.plugagain) { plugLoad(); return; }
  if (d.pluglook) { plugOpen = plugOpen === d.pluglook ? "" : d.pluglook; renderHome(true); return; }
  if (d.accmake) {  // the signing secret: 32 random bytes, made here, shown so it can be put into the other program too
    const box = b.closest("form").elements[d.accmake];
    box.value = "whsec_" + btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
    box.type = "text"; box.dispatchEvent(new Event("input", { bubbles: true }));
    navigator.clipboard?.writeText(box.value).then(() => toast(`${ico("copy", "sm")} ${esc(tr("pg_n.made"))}`, 7000), () => box.select());
    return;
  }
  b.disabled = true;
  plugTurn(d.plugon || d.plugoff, !!d.plugon);
});
try { plugSaid = sessionStorage.getItem(PLUG_SAID) || ""; sessionStorage.removeItem(PLUG_SAID); } catch { /* private window */ }
if (plugSaid) setTimeout(() => { toast(`${ico("check", "sm")} ${esc(plugSaid)}`, 9000); $("#plugins")?.scrollIntoView({ block: "center" }); }, 1500);
