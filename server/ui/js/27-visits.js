/* ---------- Results › Website visits (BL-209): which reels bring people to the website ----------
   Every link the studio posts carries utm_campaign=<reel> and utm_source=<network>. This card reads the project's own
   analytics for them (py/studio/visits.py: Umami, Plausible or GA4). Not set up: the setup in three plain steps here,
   where the question is asked, instead of a settings page somewhere else. GET/POST /api/visits/settings, POST
   /api/visits/test, GET /api/visits/reels. */
var visCfg = null, visView = null, visBusy = false, visEdit = false;  // var: 10-results.js draws visitsHtml()
// The setup fields keep what is typed through a redraw (Results redraws as each reading arrives); focus via lyKeepFocus.
const visDraft = {};
document.addEventListener("input", (e) => { const f = e.target.closest?.("[data-visform] [name]"); if (f) visDraft[f.name] = f.value; });
async function visLoad() {
  if (visBusy) return;
  visBusy = true;
  try {
    visCfg = await api("/api/visits/settings");
    visView = visCfg.source === "none" ? null : await api("/api/visits/reels?days=30").catch((e) => ({ error: e.message }));
  } catch (e) { visCfg = { error: e.message }; }
  visBusy = false;
  if (page === "results") renderHome(true);
}
function visitsHtml() {
  if (!visCfg) { visLoad(); return ""; }
  if (visCfg.error) return "";
  const C = visCfg, on = C.source !== "none" && !visEdit;
  const head = `<div class="row"><h2>${ico("link", "sm")} ${esc(tr("vi_r.h"))}</h2><span class="grow"></span>${C.source !== "none" ? `<button class="linkbtn" data-visedit="1">${esc(tr(visEdit ? "vi_r.done" : "vi_r.change"))}</button>` : ""}</div>`;
  if (on) {
    const V = visView;
    const body = !V ? `<div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("res.reading"))}</span></div>`
      : V.error ? `<p class="meta warnline">${ico("alert", "sm")} ${esc(V.error)}</p>`
      : `<p><b>${esc(V.sentence)}</b></p>${V.reels.length ? `<div class="tablewrap"><table class="ly-table"><thead><tr><th>${esc(tr("vi_r.reel"))}</th><th>${esc(tr("vi_r.visits"))}</th>${C.source === "ga4" ? `<th>${esc(tr("vi_r.key"))}</th>` : ""}<th>${esc(tr("vi_r.from"))}</th></tr></thead><tbody>
        ${V.reels.slice(0, 20).map((r) => `<tr><td><a href="#/reel/${esc(r.slug)}">${esc(r.slug)}</a></td><td>${r.visits}</td>${C.source === "ga4" ? `<td>${r.keyEvents}</td>` : ""}
          <td>${Object.entries(r.networks).map(([n, c]) => `${netLogo(chOf(n), "sm")} ${c}`).join(" ") || `<span class="meta">${esc(tr("vi_r.nonet"))}</span>`}</td></tr>`).join("")}</tbody></table></div>` : ""}
        ${V.none.length ? `<p class="meta">${esc(tr("vi_r.none", { list: V.none.slice(0, 8).join(", ") + (V.none.length > 8 ? " …" : "") }))}</p>` : ""}`;
    return `<section class="sheet vi">${head}${body}<p class="meta">${esc(tr("vi_r.how", { s: tr("vi_r.s." + C.source) }))}</p></section>`;
  }
  // Set up: pick the tool, then only the fields it needs.
  const src = C.source === "none" ? "" : C.source;
  const pick = `<div class="seg" role="radiogroup" aria-label="${esc(tr("vi_r.where"))}">${["umami", "plausible", "ga4"].map((s) => `<button role="radio" aria-checked="${src === s}" class="${src === s ? "on" : ""}" data-vissrc="${s}">${esc(tr("vi_r.s." + s))}</button>`).join("")}</div>`;
  const field = (name, label, val, ph = "") => `<label>${esc(label)}<input name="${name}" data-lyfocus="vi-${name}" value="${esc(visDraft[name] ?? val ?? "")}" placeholder="${esc(ph)}" autocomplete="off"></label>`;
  const form = !src ? "" : `<form class="vi-form" data-visform="1"><p class="note">${esc(C.help[src])}</p>
      ${src !== "ga4" ? field("url", tr("vi_r.url"), C.url, C.defaults[src]) + field("site", tr(src === "umami" ? "vi_r.siteid" : "vi_r.domain"), C.site) : field("property", tr("vi_r.prop"), C.property, "123456789")}
      <label>${esc(tr(src === "ga4" ? "vi_r.json" : "vi_r.keyl"))}${src === "ga4" ? `<textarea name="key" rows="3" data-lyfocus="vi-key" placeholder="${esc(C.keySet ? tr("vi_r.kept", { a: C.account || "" }) : "{ \"type\": \"service_account\", … }")}"></textarea>` : `<input name="key" type="password" data-lyfocus="vi-key" autocomplete="off" placeholder="${esc(C.keySet ? tr("vi_r.kept", { a: "" }) : "")}">`}</label>
      <div class="row"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${esc(tr("vi_r.save"))}</button>${C.keySet ? `<button type="button" data-vistest="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("vi_r.test"))}</button>` : ""}
        <button type="button" class="linkbtn" data-vissrc="none">${esc(tr("vi_r.off"))}</button></div></form>`;
  return `<section class="sheet vi">${head}<p class="meta">${esc(tr("vi_r.why"))}</p><p>${esc(tr("vi_r.where"))}</p>${pick}${form}</section>`;
}
async function visSave(change, after) {
  try { visCfg = await post("/api/visits/settings", change); visView = null; if (after) await after(); else toast(`${ico("check", "sm")} ${esc(tr("pl_w.saved"))}`, 2500); }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 9000); }
  visCfg = null; renderHome(true);
}
async function visTest() {
  try { const r = await post("/api/visits/test", {}); toast(`${ico("check", "sm")} ${esc(tr("vi_r.works", { n: r.visits, c: r.campaigns }))}`, 6000); visEdit = false; }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 10000); }
}
document.addEventListener("click", (e) => {
  const s = e.target.closest?.("[data-vissrc]");
  if (s && visCfg) { visEdit = s.dataset.vissrc !== "none"; return visSave({ source: s.dataset.vissrc }); }
  if (e.target.closest?.("[data-visedit]")) { visEdit = !visEdit; return renderHome(true); }
  if (e.target.closest?.("[data-vistest]")) { visTest().then(() => { visCfg = null; renderHome(true); }); }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-visform]");
  if (!f) return;
  e.preventDefault();
  const d = new FormData(f), change = {};
  for (const k of ["url", "site", "property", "key"]) if (d.has(k) && (k !== "key" || String(d.get(k)).trim())) change[k] = String(d.get(k)).trim();
  for (const k of Object.keys(visDraft)) delete visDraft[k];
  visSave(change, change.key || visCfg.keySet ? visTest : null);
});
Object.assign(I18N.en, {
  "vi_r.h": "Website visits from each reel",
  "vi_r.why": "Every link the studio posts is tagged with the reel and the network. Connect the tool that counts your website's visits to see which reels bring people.",
  "vi_r.where": "Where does your website count visits?",
  "vi_r.s.umami": "Umami", "vi_r.s.plausible": "Plausible", "vi_r.s.ga4": "Google Analytics 4", "vi_r.s.none": "nothing",
  "vi_r.url": "Address", "vi_r.siteid": "Website ID", "vi_r.domain": "Site domain", "vi_r.prop": "Property ID (digits)",
  "vi_r.keyl": "API key", "vi_r.json": "Service account JSON key (paste the whole file)", "vi_r.kept": "a key is saved {a} (leave empty to keep it)",
  "vi_r.save": "Save and check", "vi_r.test": "Check it works", "vi_r.off": "Turn off", "vi_r.change": "Change", "vi_r.done": "Done",
  "vi_r.works": "It works: {n} tagged visits in {c} campaigns over the last 7 days.",
  "vi_r.reel": "Reel", "vi_r.visits": "Visits", "vi_r.key": "Key events", "vi_r.from": "From", "vi_r.nonet": "no network in the link",
  "vi_r.none": "Posted with a link, no visits yet: {list}",
  "vi_r.how": "Last 30 days, read from {s} for the tags on the studio's links.",
});
Object.assign(I18N.ja, {
  "vi_r.h": "リールごとのサイト訪問",
  "vi_r.why": "スタジオが投稿するリンクには、リールとSNSの印が付いています。サイトの訪問を数えているツールをつなぐと、どのリールが人を連れてきたかが分かります。",
  "vi_r.where": "サイトの訪問は何で数えていますか？",
  "vi_r.s.umami": "Umami", "vi_r.s.plausible": "Plausible", "vi_r.s.ga4": "Googleアナリティクス4", "vi_r.s.none": "なし",
  "vi_r.url": "アドレス", "vi_r.siteid": "ウェブサイトID", "vi_r.domain": "サイトのドメイン", "vi_r.prop": "プロパティID（数字）",
  "vi_r.keyl": "APIキー", "vi_r.json": "サービスアカウントのJSONキー（ファイルの中身をすべて貼り付け）", "vi_r.kept": "キーは保存済み {a}（空のままなら変わりません）",
  "vi_r.save": "保存して確認", "vi_r.test": "動くか確認", "vi_r.off": "オフにする", "vi_r.change": "変更", "vi_r.done": "完了",
  "vi_r.works": "つながりました：直近7日で印付きの訪問{n}件（{c}キャンペーン）。",
  "vi_r.reel": "リール", "vi_r.visits": "訪問", "vi_r.key": "キーイベント", "vi_r.from": "経路", "vi_r.nonet": "リンクにSNSの記録なし",
  "vi_r.none": "リンク付きで投稿済み、まだ訪問なし：{list}",
  "vi_r.how": "直近30日。スタジオのリンクの印を{s}から読んでいます。",
});
