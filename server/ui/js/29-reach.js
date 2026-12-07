/* ---------- Results › Where views come from › where people went: one card, three switches (no longer page) ----------
   Website visits (27-visits.js, BL-209), Short links (py/studio/shortlinks.py, BL-249: the project's own Shlink counts
   each reel's clicks, bots apart) and the Google Maps listing (py/studio/gbp.py, BL-248: the listing's own numbers, the
   week after each update against the week before). GET/POST /api/shortlinks, GET /api/shortlinks/visits,
   GET /api/gbp/performance. Prefix rc_. ---------- */
const reach = { seg: "visits", sl: null, slv: null, gbp: null, busy: {} };
const slDraft = {};
document.addEventListener("input", (e) => { const f = e.target.closest?.("[data-slform] [name]"); if (f) slDraft[f.name] = f.value; });
async function reachLoad(what) {
  if (reach.busy[what]) return;
  reach.busy[what] = true;
  try {
    if (what === "sl") { reach.sl = await api("/api/shortlinks"); reach.slv = reach.sl.ready ? await api("/api/shortlinks/visits").catch((e) => ({ error: e.message })) : null; }
    if (what === "gbp") {
      reach.gbp = await api("/api/gbp/performance?days=90").catch((e) => ({ error: e.message }));
      if (/pick the one/.test(reach.gbp.error || "")) reach.gbpList = (await api("/api/gbp/listings").catch(() => ({ listings: [] }))).listings;
    }
  } catch (e) { reach[what] = { error: e.message }; }
  reach.busy[what] = false;
  if (page === "results") renderHome(true);
}
function reachHtml() {
  const segs = [["visits", "rc_x.visits"], ["short", "rc_x.short"], ["gbp", "rc_x.gbp"]];
  const seg = `<div class="seg rc-seg" role="tablist" aria-label="${esc(tr("rc_x.where"))}">${segs.map(([k, l]) => `<button role="tab" aria-selected="${reach.seg === k}" class="${reach.seg === k ? "on" : ""}" data-rcseg="${k}">${esc(tr(l))}</button>`).join("")}</div>`;
  const body = reach.seg === "short" ? shortHtml() : reach.seg === "gbp" ? gbpHtml() : visitsHtml();
  return `${seg}${body}`;
}
const rcWait = () => `<div class="loading-block" role="status"><span class="spin"></span><span>${esc(tr("res.reading"))}</span></div>`;
function shortHtml() {
  if (!reach.sl) { reachLoad("sl"); return `<section class="sheet">${rcWait()}</section>`; }
  const C = reach.sl, head = `<h2>${ico("link", "sm")} ${esc(tr("rc_x.short.h"))}</h2>`;
  if (C.error) return `<section class="sheet">${head}<p class="meta warnline">${ico("alert", "sm")} ${esc(C.error)}</p></section>`;
  if (C.ready && !reach.edit) {
    const V = reach.slv;
    const rows = V && !V.error ? V.links.slice(0, 20).map((l) => `<tr><td><a href="#/reel/${esc(l.reel)}">${esc(l.reel)}</a></td><td>${netLogo(chOf(l.network), "sm")} ${esc(l.network)}</td><td>${l.clicks}</td><td>${l.day1 ?? "–"}</td><td>${l.week1 ?? "–"}</td><td class="meta">${esc([...(l.from || []).map((f) => f.name === "none" ? tr("rc_x.noref") : f.name), ...(l.countries || []).slice(0, 1).map((c) => c.name)].join(" · ") || "–")}</td></tr>`).join("") : "";
    return `<section class="sheet">${head}${!V ? rcWait() : V.error ? `<p class="meta warnline">${ico("alert", "sm")} ${esc(V.error)}</p>`
      : `<p><b>${esc(V.sentence)}</b></p>${rows ? `<div class="tablewrap"><table class="ly-table"><thead><tr><th>${esc(tr("vi_r.reel"))}</th><th>${esc(tr("rc_x.net"))}</th><th>${esc(tr("rc_x.clicks"))}</th><th>${esc(tr("rc_x.day1"))}</th><th>${esc(tr("rc_x.week1"))}</th><th>${esc(tr("rc_x.from"))}</th></tr></thead><tbody>${rows}</tbody></table></div>` : ""}`}
      <p class="meta">${esc(tr("rc_x.short.how", { u: C.url }))} <button class="linkbtn" data-rcedit="1">${esc(tr("rc_x.change"))}</button> <button class="linkbtn" data-rcslon="0">${esc(tr("rc_x.off"))}</button></p></section>`;
  }
  const f = (name, label, val, ph, type = "text") => `<label>${esc(label)}<input name="${name}" type="${type}" autocomplete="off" data-lyfocus="sl-${name}" value="${esc(slDraft[name] ?? val ?? "")}" placeholder="${esc(ph)}"></label>`;
  return `<section class="sheet">${head}<p class="meta">${esc(tr("rc_x.short.why"))}</p>
    <form class="vi-form" data-slform="1"><p class="note">${esc(tr("rc_x.short.steps"))}</p>
      ${f("url", tr("rc_x.short.url"), C.url, "https://s.example.com")}
      ${f("key", tr("vi_r.keyl"), "", C.keySet ? tr("vi_r.kept", { a: "" }) : "", "password")}
      <div class="row"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${esc(tr("rc_x.short.save"))}</button>${C.ready ? `<button type="button" class="linkbtn" data-rcedit="0">${esc(tr("wz.cancel"))}</button>` : ""}</div></form></section>`;
}
function gbpHtml() {
  if (!reach.gbp) { reachLoad("gbp"); return `<section class="sheet">${rcWait()}</section>`; }
  const G = reach.gbp, head = `<h2>${ico("pin", "sm")} ${esc(tr("rc_x.gbp.h"))}</h2>`;
  if (G.error) {
    const allow = /allowed yet|Connect Google/.test(G.error);
    return `<section class="sheet">${head}<p class="meta">${esc(tr("rc_x.gbp.why"))}</p><p class="meta warnline">${ico("alert", "sm")} ${esc(G.error)}</p>
      ${allow ? `<a class="btn primary" href="/api/youtube/connect?extra=gbp" data-kind="bring">${ico("link", "sm")}${esc(tr("rc_x.gbp.allow"))}</a>` : ""}
      ${/Basic API Access/.test(G.error) ? `<a class="btn primary" href="https://support.google.com/business/contact/api_default" target="_blank" rel="noopener" data-kind="open">${ico("link", "sm")}${esc(tr("rc_x.gbp.apply"))}</a>
        <form class="vi-form" data-rcapplied="1"><label>${esc(tr("rc_x.gbp.case"))}<input name="case" autocomplete="off" maxlength="40" pattern="[A-Za-z0-9-]*" placeholder="2-1234567890123"></label>
        <button type="submit" data-kind="do">${ico("check", "sm")}${esc(tr("rc_x.gbp.done"))}</button></form>` : ""}
      ${/you applied on/.test(G.error) ? `<button class="linkbtn" data-rcunapply="1">${esc(tr("rc_x.gbp.undo"))}</button>` : ""}
      ${(reach.gbpList || []).length && !allow ? `<div class="seg" role="radiogroup" aria-label="${esc(tr("rc_x.gbp.pick"))}">${reach.gbpList.map((l) => `<button role="radio" aria-checked="false" data-rcgbp="${esc(l.id)}">${esc(l.title || l.id)}</button>`).join("")}</div>` : ""}</section>`;
  }
  const T = G.totals || {}, max = Math.max(1, ...G.days.map((d) => d.seen));
  const marks = new Set(G.updateDays || []);
  // A small bar per day (seen on Search and Maps); a dot under the days an update went out.
  const bars = G.days.map((d, i) => `<rect x="${i * 6}" y="${60 - Math.round(56 * d.seen / max)}" width="5" height="${Math.round(56 * d.seen / max)}" class="rc-bar"><title>${esc(d.day)}: ${d.seen}</title></rect>${marks.has(d.day) ? `<circle cx="${i * 6 + 2.5}" cy="66" r="2.5" class="rc-up"><title>${esc(tr("rc_x.gbp.update"))} ${esc(d.day)}</title></circle>` : ""}`).join("");
  return `<section class="sheet">${head}<p><b>${esc(G.sentence)}</b></p>
    <svg class="rc-chart" viewBox="0 0 ${Math.max(6, G.days.length * 6)} 70" preserveAspectRatio="none" role="img" aria-label="${esc(tr("rc_x.gbp.chart"))}">${bars}</svg>
    <p class="meta">${esc(tr("rc_x.gbp.tot", { s: T.seen ?? 0, w: T.website ?? 0, c: T.calls ?? 0, d: T.directions ?? 0, m: T.messages ?? 0 }))}</p>
    ${G.updates.length ? `<div class="tablewrap"><table class="ly-table"><thead><tr><th>${esc(tr("rc_x.gbp.update"))}</th><th>${esc(tr("rc_x.gbp.before"))}</th><th>${esc(tr("rc_x.gbp.after"))}</th></tr></thead><tbody>
      ${G.updates.slice(-10).reverse().map((u) => `<tr><td>${esc(u.day)}</td><td>${u.before.seen} · ${u.before.website}</td><td>${u.after.seen} · ${u.after.website}</td></tr>`).join("")}</tbody></table></div>
      <p class="meta">${esc(tr("rc_x.gbp.cols"))}</p>` : ""}</section>`;
}
document.addEventListener("click", (e) => {
  const s = e.target.closest?.("[data-rcseg]");
  if (s) { reach.seg = s.dataset.rcseg; return renderHome(true); }
  const ed = e.target.closest?.("[data-rcedit]");
  if (ed) { reach.edit = ed.dataset.rcedit === "1"; return renderHome(true); }
  if (e.target.closest?.("[data-rcunapply]")) return post("/api/gbp/applied", { remove: true }).then(() => { reach.gbp = null; reachLoad("gbp"); }).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
  const pick = e.target.closest?.("[data-rcgbp]");
  if (pick) post("/api/gbp/listing", { location: pick.dataset.rcgbp }).then(() => { reach.gbp = null; reach.gbpList = null; reachLoad("gbp"); }).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
  const on = e.target.closest?.("[data-rcslon]");
  if (on) post("/api/shortlinks", { on: on.dataset.rcslon === "1" }).then((v) => { reach.sl = v; reach.slv = null; reachLoad("sl"); }).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
});
document.addEventListener("submit", (e) => {
  const ap = e.target.closest?.("[data-rcapplied]");
  if (ap) {
    e.preventDefault();
    return post("/api/gbp/applied", { case: (ap.elements.case?.value || "").trim() }).then(() => { reach.gbp = null; reachLoad("gbp"); toast(esc(tr("rc_x.gbp.saved")), 6000); }).catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
  }
  const f = e.target.closest?.("[data-slform]");
  if (!f) return;
  e.preventDefault();
  const d = new FormData(f), change = { url: String(d.get("url") || "").trim(), on: true };
  if (String(d.get("key") || "").trim()) change.key = String(d.get("key")).trim();
  for (const k of Object.keys(slDraft)) delete slDraft[k];
  post("/api/shortlinks", change).then((v) => { reach.sl = v; reach.slv = null; reach.edit = false; toast(`${ico("check", "sm")} ${esc(tr("rc_x.short.saved"))}`, 5000); reachLoad("sl"); })
    .catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
});
Object.assign(I18N.en, {
  "rc_x.where": "Where people went", "rc_x.visits": "Website visits", "rc_x.short": "Short links", "rc_x.gbp": "Google Maps listing",
  "rc_x.short.h": "Clicks on each reel's links", "rc_x.net": "Network", "rc_x.clicks": "Clicks", "rc_x.day1": "First day", "rc_x.week1": "First week", "rc_x.from": "From", "rc_x.noref": "an app (no referrer)",
  "rc_x.short.how": "Short links through your Shlink at {u}: each reel's link on each network is its own short link, so every click is counted, bots apart.",
  "rc_x.change": "Change", "rc_x.off": "Turn off",
  "rc_x.short.why": "Count the clicks on every link the studio posts, even in apps your website's analytics never sees (a LINE message, a Pin). It needs your own Shlink server (free, open source).",
  "rc_x.short.steps": "1. Run Shlink (shlink.io: one Docker container, or a host that offers it). 2. Make an API key there (shlink api-key:generate). 3. Paste its address and the key here. New posts get short links from then on; old posts keep theirs.",
  "rc_x.short.url": "Your Shlink address", "rc_x.short.save": "Save and turn on", "rc_x.short.saved": "Short links are on: the next reels' posts use them.",
  "rc_x.gbp.h": "Your Google Maps listing around each update", "rc_x.gbp.why": "How often your listing was seen on Google Search and Maps, and how often people pressed Website, Call or Directions, the week after each update against the week before.",
  "rc_x.gbp.allow": "Allow Google Business Profile", "rc_x.gbp.apply": "Apply on Google's form", "rc_x.gbp.case": "Applied already? Google's case id (optional)", "rc_x.gbp.done": "I've applied", "rc_x.gbp.undo": "Forget the application (offer the form again)", "rc_x.gbp.saved": "Saved: the studio waits for Google's answer.", "rc_x.gbp.pick": "Which listing", "rc_x.gbp.update": "Update", "rc_x.gbp.chart": "Times seen each day, with a dot under the days an update went out",
  "rc_x.gbp.tot": "Last 90 days: seen {s} times; website {w}, calls {c}, directions {d}, messages {m}.", "rc_x.gbp.before": "Week before", "rc_x.gbp.after": "Week after",
  "rc_x.gbp.cols": "Each cell: times seen · website presses.",
});
Object.assign(I18N.ja, {
  "rc_x.where": "見た人がどこへ行ったか", "rc_x.visits": "サイトへの訪問", "rc_x.short": "短縮リンク", "rc_x.gbp": "Googleマップの掲載",
  "rc_x.short.h": "リールごとのリンクのクリック数", "rc_x.net": "SNS", "rc_x.clicks": "クリック", "rc_x.day1": "初日", "rc_x.week1": "最初の1週間", "rc_x.from": "どこから", "rc_x.noref": "アプリ（参照元なし）",
  "rc_x.short.how": "{u} のShlinkで短縮しています。リール×SNSごとに別の短縮リンクなので、ボットを除いたクリックが数えられます。",
  "rc_x.change": "変更", "rc_x.off": "オフにする",
  "rc_x.short.why": "スタジオが投稿するリンクのクリックを数えます。サイトの解析に出ないアプリ内（LINEのメッセージやピン）も含みます。自分のShlinkサーバー（無料・オープンソース）が必要です。",
  "rc_x.short.steps": "1. Shlinkを動かす（shlink.io：Dockerコンテナ1つ、または対応ホスト）。2. そこでAPIキーを作る（shlink api-key:generate）。3. アドレスとキーをここに貼る。以後の投稿から短縮リンクになり、過去の投稿はそのままです。",
  "rc_x.short.url": "Shlinkのアドレス", "rc_x.short.save": "保存してオンにする", "rc_x.short.saved": "短縮リンクをオンにしました。次のリールの投稿から使われます。",
  "rc_x.gbp.h": "更新の前後のGoogleマップ掲載", "rc_x.gbp.why": "Google検索とマップで掲載が表示された回数と、ウェブサイト・電話・経路のボタンが押された回数を、更新後の1週間と前の1週間で比べます。",
  "rc_x.gbp.allow": "Googleビジネスプロフィールを許可", "rc_x.gbp.apply": "Googleのフォームで申し込む", "rc_x.gbp.case": "申し込み済み？ Googleのケース ID（任意）", "rc_x.gbp.done": "申し込みました", "rc_x.gbp.undo": "申し込みの記録を消す（フォームをまた出す）", "rc_x.gbp.saved": "保存しました。Googleの返事を待ちます。", "rc_x.gbp.pick": "どの掲載か", "rc_x.gbp.update": "更新", "rc_x.gbp.chart": "日ごとの表示回数（更新した日に点）",
  "rc_x.gbp.tot": "直近90日：表示{s}回、ウェブサイト{w}、電話{c}、経路{d}、メッセージ{m}。", "rc_x.gbp.before": "前の1週間", "rc_x.gbp.after": "後の1週間",
  "rc_x.gbp.cols": "各欄：表示回数・ウェブサイトのボタン",
});
