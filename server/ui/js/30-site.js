/* ---------- Research › For your website and Post › Comments › Mentions ----------
   For your website (py/studio/website.py, studio/searchconsole.py, BL-253): each reel on YouTube as an embed with its
   VideoObject data to paste into a page, an llms.txt draft, and what people searched on Google before they found the
   site. Mentions (py/studio/mentions.py, BL-251): other people's Bluesky posts and YouTube videos that name the project.
   All read-only: the person copies or opens; nothing is posted. Master–detail, one switch row: no long page.
   GET /api/site/videos, /api/site/llms, /api/site/searches, /api/mentions. Prefix ws_. ---------- */
const site = { seg: "videos", videos: null, llms: null, searches: null, speed: null, kind: "web", pick: 0, mn: null, mnBusy: false, mnKind: "all" };
async function siteLoad(what) {
  if (site.busy === what) return;
  site.busy = what; if (page === "ideas") renderHome(true);
  const path = { videos: "/api/site/videos", llms: "/api/site/llms", searches: `/api/site/searches?kind=${site.kind}&days=28`, speed: "/api/site/speed" }[what];
  try { site[what] = await api(path); } catch (e) { site[what] = { error: e.message }; }
  site.busy = null; if (page === "ideas") renderHome(true);
}
const wsWait = (t) => `<div class="loading-block" role="status"><span class="spin"></span><span>${esc(t)}</span></div>`;
const wsCopy = (key, label) => `<button data-wscopy="${esc(key)}" data-kind="send">${ico("copy", "sm")}${esc(label)}</button>`;
function webHtml() {
  const segs = [["videos", "ws_x.videos"], ["llms", "ws_x.llms"], ["searches", "ws_x.searches"], ["speed", "ws_x.speed"]];
  const s = site.seg, v = site[s];
  if (v === null && site.busy !== s) setTimeout(() => siteLoad(s), 0);
  let body;
  if (!v || site.busy === s) body = wsWait(tr("ws_x.reading"));
  else if (v.error) {
    const allow = s === "searches" && /allowed yet|Connect Google/.test(v.error);
    const nokey = s === "speed" && /with a key/.test(v.error);
    body = `<p class="meta warnline">${ico("alert", "sm")} ${esc(v.error)}</p>${allow ? `<a class="btn primary" href="/api/youtube/connect?extra=search" data-kind="bring">${ico("link", "sm")}${esc(tr("ws_x.allow"))}</a>` : ""}
      ${nokey ? `<form class="vi-form" data-psiform="1"><label>${esc(tr("ws_x.psikey"))}<input name="key" type="password" autocomplete="off" data-lyfocus="psi-key"></label><div class="row"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${esc(tr("ws_x.psisave"))}</button></div></form>` : ""}`;
  } else if (s === "speed") {
    const names = { performance: tr("ws_x.s.perf"), accessibility: tr("ws_x.s.a11y"), "best-practices": tr("ws_x.s.bp"), seo: "SEO" };
    body = `<p><b>${esc(v.sentence)}</b></p>${v.pages.map((p) => `<article class="sheet ws-page"><p><a href="${escUrl(p.url)}" target="_blank" rel="noopener">${esc(p.url)}</a></p>
      ${p.error ? `<p class="meta warnline">${ico("alert", "sm")} ${esc(p.error)}</p>` : `<p class="ws-scores">${Object.entries(p.scores).map(([k, n]) => `<span class="chip ${n < 50 ? "warn" : n >= 90 ? "ok" : ""}">${esc(names[k] || k)} <b>${n}</b></span>`).join("")}</p>
        <p class="meta">${esc(tr("ws_x.nums", { l: p.numbers.lcp || "–", c: p.numbers.cls || "–", t: p.numbers.tbt || "–" }))}</p>
        ${p.fixes.length ? `<ul class="idealist">${p.fixes.map((f) => `<li>${esc(f.title)} <span class="meta">${esc(tr("ws_x.save", { s: (f.ms / 1000).toFixed(1) }))}</span></li>`).join("")}</ul>` : ""}`}</article>`).join("")}
      <p class="meta"><button class="linkbtn" data-wsrun="1">${esc(tr("idea.again"))}</button>${why("ws_x.speedwhy")}</p>`;
  } else if (s === "videos") {
    const list = v.videos || [], cur = list[Math.min(site.pick, list.length - 1)];
    body = !list.length ? "" : `<div class="ws-md">
      <ol class="ws-list" role="listbox" aria-label="${esc(tr("ws_x.videos"))}">${list.map((x, i) => `<li><button role="option" aria-selected="${x === cur}" class="${x === cur ? "on" : ""}" data-wspick="${i}">${vzImg(shCover(x.slug, 120) || x.jsonld?.thumbnailUrl?.[0])}<span>${esc(x.title)}</span></button></li>`).join("")}</ol>
      <div class="ws-detail"><section class="rd-site"><h3>${esc(tr("rd.look"))}</h3><div class="rd-web big" aria-hidden="true"><s></s><u></u><u></u><span>${vzImg(shCover(cur.slug, 480) || cur.jsonld?.thumbnailUrl?.[0])}${ico("play")}</span><u></u><u></u><u></u></div></section>
        <section><h3>${esc(tr("rd.paste"))} <a href="${escUrl(cur.url || "")}" target="_blank" rel="noopener" aria-label="YouTube: ${esc(cur.title)}">${ico("link", "sm")}</a>${why("ws_x.howpaste")}</h3><p><b>${esc(cur.title)}</b></p>
        <textarea readonly rows="12" class="ws-code" aria-label="${esc(tr("ws_x.snippet"))}">${esc(cur.snippet)}</textarea>
        <div class="row">${wsCopy("video", tr("ws_x.copy"))}</div></section></div></div>`;
  } else if (s === "llms") {
    body = `${why("ws_x.llmswhy")}${(v.missing || []).length ? `<p class="meta warnline">${ico("alert", "sm")} ${esc(tr("ws_x.missing", { list: v.missing.join("; ") }))}</p>` : ""}
      <textarea readonly rows="14" class="ws-code" aria-label="llms.txt">${esc(v.text)}</textarea><div class="row">${wsCopy("llms", tr("ws_x.copy"))}</div>`;
  } else {
    const kinds = `<div class="seg" role="radiogroup">${["web", "video"].map((k) => `<button role="radio" aria-checked="${site.kind === k}" class="${site.kind === k ? "on" : ""}" data-wskind="${k}">${esc(tr("ws_x.k." + k))}</button>`).join("")}</div>`;
    body = `${kinds}<p><b>${esc(v.sentence)}</b></p>${v.next ? `<p class="meta">${ico("clapper", "sm")} ${esc(v.next)}</p>` : ""}${(v.rows || []).length ? `<div class="tablewrap"><table class="ly-table"><thead><tr><th>${esc(tr("ws_x.query"))}</th><th>${esc(tr("rc_x.clicks"))}</th><th>${esc(tr("ws_x.shown"))}</th><th>${esc(tr("ws_x.pos"))}</th></tr></thead><tbody>
      ${v.rows.slice(0, 25).map((r) => `<tr><td>${esc(r.query)}</td><td>${r.clicks}</td><td>${r.impressions}</td><td>${r.position}</td></tr>`).join("")}</tbody></table></div>` : ""}
      ${why("ws_x.searchwhy")}`;
  }
  if (s === "videos" && v && !v.error && !(v.videos || []).length && site.busy !== s) body = rdNone("w", "#/posting");
  return `<section class="rtool ion" id="tool-website"><div class="rtool-head">${kTile({ icon: "globe", hue: 160 })}<div><h2>${esc(tr("ws_x.h"))}${why("ws_x.hint")}</h2></div></div>
    <div class="seg ws-seg" role="tablist">${segs.map(([k, l]) => `<button role="tab" aria-selected="${s === k}" class="${s === k ? "on" : ""}" data-wsseg="${k}">${esc(tr(l))}</button>`).join("")}</div>
    <div class="toolout" aria-live="polite">${body}</div></section>`;
}
async function mnLoad(fresh) {
  if (site.mnBusy) return;
  site.mnBusy = true; if (page === "comments") renderHome(true);
  try { site.mn = await api("/api/mentions" + (fresh ? "?fresh=1" : "")); } catch (e) { site.mn = { error: e.message }; }
  site.mnBusy = false; if (page === "comments") renderHome(true);
}
function mnHtml() {
  if (site.mn === null && !site.mnBusy) setTimeout(() => mnLoad(false), 0);
  const v = site.mn, busy = site.mnBusy || v === null;
  if (v?.items && !busy && !v.items.length) return peopleEmptyHtml("mentions", false, `<button data-mnfresh="1" data-kind="bring">${ico("refresh", "sm")}${esc(tr("bsr.refresh"))}</button>`);
  const head = `<div class="rtool-head">${kTile({ icon: "chat", hue: 330 })}<div><h2>${esc(tr("ws_x.mn.h"))}${whyText(`${tr("ws_x.mn.hint")} ${tr("ws_x.mn.ro", { t: (v?.terms || []).join(", ") })}`)}</h2></div>
    <button data-mnfresh="1" ${busy ? "disabled" : ""} data-kind="bring">${busy ? `<span class="spin sm"></span>${esc(tr("ws_x.reading"))}` : `${ico("refresh", "sm")}${esc(tr("bsr.refresh"))}`}</button></div>`;
  let body;
  if (busy && !v?.items) body = wsWait(tr("ws_x.reading"));
  else if (v.error) body = `<p class="meta warnline">${ico("alert", "sm")} ${esc(v.error)}</p>`;
  else {
    const kinds = ["all", "question", "complaint", "visit", "praise", "mention"].filter((k) => k === "all" || v.count?.[k]);
    const items = v.items.filter((m) => site.mnKind === "all" || m.kind === site.mnKind);
    body = `<p><b>${esc(tr(v.items.length === 1 ? "ws_x.mn.n1" : "ws_x.mn.n", { n: v.items.length, d: v.days || 14 }))}</b>${v.cached ? ` <span class="chip">${ico("clock", "sm")}${esc(tr("idea.cached"))}</span>` : ""}</p>
      ${rdMentDays(v.items, v.days || 14)}
      ${kinds.length > 1 ? `<div class="seg" role="radiogroup">${kinds.map((k) => `<button role="radio" aria-checked="${site.mnKind === k}" class="${site.mnKind === k ? "on" : ""}" data-mnkind="${k}">${esc(tr("ws_x.mk." + k))}${k !== "all" ? ` ${v.count[k]}` : ""}</button>`).join("")}</div>` : ""}
      ${!v.sorted && v.items.length ? `<p class="meta">${esc(tr("ws_x.mn.unsorted"))}</p>` : ""}
      ${(v.failed || []).map((f) => `<p class="meta warnline">${ico("alert", "sm")} ${esc(f)}</p>`).join("")}
      ${items.length ? `<ol class="bsr-list">${items.slice(0, 30).map((m) => `<li class="bsr-post k-${esc(m.kind || "")}"><div class="bsr-who">${netLogo(chOf(m.network))}<b>${esc(m.who || m.handle || "")}</b>${m.kind ? `<span class="chip">${esc(tr("ws_x.mk." + m.kind))}</span>` : ""}</div>
        <p class="bsr-text">${esc(m.text)}</p>${m.todo && m.todo !== "nothing" ? `<p class="meta">${ico("check", "sm")} ${esc(m.todo)}</p>` : ""}
        <div class="bsr-foot"><span class="meta">${esc(m.at ? ago(m.at) : "")}</span><a class="btn" href="${escUrl(m.url)}" target="_blank" rel="noopener" data-kind="open">${ico("link", "sm")}${esc(tr("ws_x.open"))}</a></div></li>`).join("")}</ol>`
        : v.items.length ? `<div class="iempty"><p>${esc(tr("ws_x.mn.none"))}</p></div>` : ""}
      ${(v.terms || []).length ? `<p class="rd-terms"><b>${esc(tr("rd.terms"))}</b>${v.terms.map((t) => `<span>${ico("search", "sm")}${esc(t)}</span>`).join("")}</p>` : ""}`;
  }
  return `<section class="rtool ion" id="tool-mentions">${head}<div class="toolout" aria-live="polite">${body}</div></section>`;
}
document.addEventListener("click", async (e) => {
  const t = e.target;
  const seg = t.closest?.("[data-wsseg]"); if (seg) { site.seg = seg.dataset.wsseg; return renderHome(true); }
  const pk = t.closest?.("[data-wspick]"); if (pk) { site.pick = Number(pk.dataset.wspick); return renderHome(true); }
  const kd = t.closest?.("[data-wskind]"); if (kd) { site.kind = kd.dataset.wskind; site.searches = null; return renderHome(true); }
  const mk = t.closest?.("[data-mnkind]"); if (mk) { site.mnKind = mk.dataset.mnkind; return renderHome(true); }
  if (t.closest?.("[data-mnfresh]")) return mnLoad(true);
  if (t.closest?.("[data-wsrun]")) { site.speed = null; return renderHome(true); }
  const cp = t.closest?.("[data-wscopy]");
  if (cp) {
    const text = cp.dataset.wscopy === "llms" ? site.llms?.text : site.videos?.videos?.[site.pick]?.snippet;
    try { await navigator.clipboard.writeText(text || ""); toast(`${ico("copy", "sm")} ${esc(tr("ws_x.copied"))}`, 3000); } catch (err) { toast(esc(err.message)); }
  }
});
document.addEventListener("submit", (e) => {
  const f = e.target.closest?.("[data-psiform]");
  if (!f) return;
  e.preventDefault();
  const key = String(new FormData(f).get("key") || "").trim();
  if (!key) return;
  post("/api/settings", { pagespeed_key: key }).then(() => { toast(`${ico("check", "sm")} ${esc(tr("ws_x.psisaved"))}`, 4000); site.speed = null; renderHome(true); })
    .catch((err) => toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000));
});
Object.assign(I18N.en, {
  "ws_x.tab": "For your website", "ws_x.tabhint": "Embeds, video data, llms.txt and Google searches for your own site.",
  "ws_x.h": "For your website", "ws_x.hint": "Copy these into your own site. Nothing here is posted.",
  "ws_x.videos": "Video embeds", "ws_x.llms": "llms.txt", "ws_x.searches": "Google searches", "ws_x.reading": "Reading…",

  "ws_x.howpaste": "Paste this into the page the video belongs on. The second part tells Google what the video is, so the page can show as a video result.",
  "ws_x.snippet": "Embed and video data", "ws_x.copy": "Copy", "ws_x.copied": "Copied",
  "ws_x.llmswhy": "llms.txt is a short file at your website's root (yoursite/llms.txt) that AI assistants read to learn what your place is. Built only from your own name, link, facts with sources and videos.",
  "ws_x.missing": "It would say more with: {list}.",
  "ws_x.allow": "Allow Search Console", "ws_x.k.web": "Web search", "ws_x.k.video": "Video search",
  "ws_x.query": "What people searched", "ws_x.shown": "Shown", "ws_x.pos": "Position",
  "ws_x.searchwhy": "From your site's own Search Console, the last 28 days up to 2 days ago. The words people use are good words for your titles.",
  "ws_x.mn.h": "Who talks about you", "ws_x.mn.hint": "Other people's Bluesky posts and YouTube videos that name your place, sorted so questions and complaints come first.",
  "ws_x.mn.tab": "Mentions", "ws_x.mn.unsorted": "No writing model answered, so these are not sorted.", "ws_x.mn.none": "Nobody else named you in the last 14 days.",
  "ws_x.mn.ro": "Searched for: {t}. Read-only: the studio never answers or likes; open the post to reply.", "ws_x.open": "Open",
  "ws_x.speed": "Page speed", "ws_x.s.perf": "Speed", "ws_x.s.a11y": "Accessibility", "ws_x.s.bp": "Good practice",
  "ws_x.nums": "Main picture shows after {l} · layout shift {c} · blocked for {t}", "ws_x.save": "(saves about {s} s)",
  "ws_x.speedwhy": "Google's Lighthouse on a phone, for your home and booking pages: people who come from a reel leave a slow page.",
  "ws_x.psikey": "Google API key for page checks", "ws_x.psisave": "Save and check", "ws_x.psisaved": "Key saved: checking the pages now.",
  "ws_x.mk.all": "All", "ws_x.mk.question": "Questions", "ws_x.mk.complaint": "Complaints", "ws_x.mk.visit": "Visits", "ws_x.mk.praise": "Praise", "ws_x.mk.mention": "Mentions",
});
Object.assign(I18N.ja, {
  "ws_x.tab": "自分のサイト用", "ws_x.tabhint": "自分のサイトに貼る埋め込み・動画データ・llms.txtと、Google検索の言葉。",
  "ws_x.h": "自分のサイト用", "ws_x.hint": "自分のサイトにコピーして使います。ここから投稿はされません。",
  "ws_x.videos": "動画の埋め込み", "ws_x.llms": "llms.txt", "ws_x.searches": "Google検索", "ws_x.reading": "読み込み中…",

  "ws_x.howpaste": "動画を載せたいページに貼ってください。後半はGoogleに動画の内容を伝え、動画として検索結果に出やすくします。",
  "ws_x.snippet": "埋め込みと動画データ", "ws_x.copy": "コピー", "ws_x.copied": "コピーしました",
  "ws_x.llmswhy": "llms.txtはサイトの一番上（サイト/llms.txt）に置く短いファイルで、AIアシスタントが場所について読むものです。自分の名前・リンク・出典つきの事実・動画だけで作ります。",
  "ws_x.missing": "次があるともっと伝わります：{list}",
  "ws_x.allow": "Search Consoleを許可", "ws_x.k.web": "ウェブ検索", "ws_x.k.video": "動画検索",
  "ws_x.query": "検索された言葉", "ws_x.shown": "表示", "ws_x.pos": "掲載順位",
  "ws_x.searchwhy": "自分のサイトのSearch Consoleから、2日前までの28日間。ここに出る言葉はタイトルに使える言葉です。",
  "ws_x.mn.h": "あなたについての投稿", "ws_x.mn.hint": "あなたの場所の名前を出している他の人のBlueskyの投稿とYouTube動画。質問と苦情を先に並べます。",
  "ws_x.mn.tab": "言及", "ws_x.mn.unsorted": "文章のモデルが答えなかったため、分類していません。", "ws_x.mn.none": "この14日間、他の人からの言及はありません。",
  "ws_x.mn.ro": "検索した言葉：{t}。読むだけで、スタジオは返信もいいねもしません。返信は投稿を開いてどうぞ。", "ws_x.open": "開く",
  "ws_x.speed": "ページの速さ", "ws_x.s.perf": "速さ", "ws_x.s.a11y": "アクセシビリティ", "ws_x.s.bp": "良い作り",
  "ws_x.nums": "メインの画像が出るまで{l}・レイアウトのずれ{c}・操作できない時間{t}", "ws_x.save": "（約{s}秒短縮）",
  "ws_x.speedwhy": "スマホでのGoogle Lighthouseの結果（トップと予約ページ）。リールから来た人は遅いページを閉じてしまいます。",
  "ws_x.psikey": "ページ確認用のGoogle APIキー", "ws_x.psisave": "保存して確認", "ws_x.psisaved": "キーを保存しました。ページを確認しています。",
  "ws_x.mk.all": "すべて", "ws_x.mk.question": "質問", "ws_x.mk.complaint": "苦情", "ws_x.mk.visit": "訪問", "ws_x.mk.praise": "称賛", "ws_x.mk.mention": "言及",
});
