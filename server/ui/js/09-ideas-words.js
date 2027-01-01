/* ---------- Ideas: research on the web (Firecrawl), for a person to read. Nothing here is posted. ---------- */
let researchView = null; const ideasRes = {}, ideasBusy = {};
const IDEA_TOOLS = [
  ["own", "film", "idea.own", "idea.ownhint"],  // your own footage (py/studio/research.py own_angles): no key needed
  ["ideas", "search", "idea.ideas", "idea.ideashint"], ["events", "cal", "idea.events", "idea.eventshint"],
  ["site-check", "check", "idea.site", "idea.sitehint"], ["page", "globe", "idea.page", "idea.pagehint"], ["links", "link", "idea.links", "idea.linkshint"],
  ["website", "globe", "ws_x.tab", "ws_x.tabhint"],  // 30-site.js: no Firecrawl key needed
];
const IDEA_OWN = { website: () => webHtml() };  // a tab drawn by its own part
async function loadResearch() { try { researchView = await api("/api/research"); } catch { researchView = { ready: false }; } if (page === "ideas") renderHome(true); }
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; } };
const srcChip = (u) => `<a class="src" href="${escUrl(u)}" target="_blank" rel="noopener" title="${esc(u)}">${ico("globe", "sm")}${esc(host(u))}</a>`;
function ideaDate(d) {
  const t = new Date(String(d) + "T12:00:00");
  if (isNaN(t)) return `<span class="edate"><b>?</b></span>`;
  return `<span class="edate"><small>${esc(t.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { month: "short" }))}</small><b>${t.getDate()}</b><small>${esc(t.toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short" }))}</small></span>`;
}
function ideaResult(tool, r) {
  if (!r) return "";
  if (r.error) return `<div class="accerr" role="alert">${ico("alert", "sm")}<div><b>${tr(tool === "page" ? "idea.pagefail" : "idea.fail")}</b><span>${esc(r.error)}</span></div></div>`;
  const head = `<p class="ilead">${esc(r.summary || "")}${r.cached ? ` <span class="chip">${ico("clock", "sm")}${tr("idea.cached")}</span>` : ""}</p>`;
  if (tool === "ideas" || tool === "own") return (tool === "own" ? `<p class="ilead">${esc(tr(r.angles?.length ? "idea.ownlead" : "idea.ownnone"))}</p>` : head)
    + (r.angles?.length ? `<h3 class="ih">${tr("idea.angles")}</h3><div class="icards">${r.angles.map((a) => `<article class="icard">
        <b>${esc(lang === "ja" && a.titleJa || a.title)}</b><p>${esc(lang === "ja" && a.whyJa || a.why)}</p>
        ${a.footage?.some((f) => f.thumb) ? `<ul class="sn-pics">${a.footage.map((f) => `<li class="sn-pic">${f.thumb ? `<img src="${file(f.thumb)}" alt="${esc(f.file)}" title="${esc(f.file)}" loading="lazy">` : ""}</li>`).join("")}</ul>` : ""}
        ${(a.guard || []).length ? `<p class="warnline">${ico("alert", "sm")}${esc(a.guard.join(" · "))}</p>` : ""}
        <div class="srcs">${(a.sources || []).map(srcChip).join("")}</div></article>`).join("")}</div>` : "")
    + (r.hashtags?.length ? `<h3 class="ih">${ico("type", "sm")} ${tr("idea.tags")}</h3><p class="taglist">${r.hashtags.map((h) => `<span class="chip">${esc(h.tag)} <b>${h.count}</b></span>`).join("")}</p>` : "")
    + (r.items?.length ? `<details class="ifold"><summary>${ico("globe", "sm")} ${tr("idea.read")} <span class="chip">${r.items.length}</span></summary><div class="ipages">${r.items.map((i) => `<a class="ipage" href="${escUrl(i.url)}" target="_blank" rel="noopener"><b class="clamp2">${esc(i.title)}</b><span class="meta">${esc(i.source || host(i.url))}${i.date ? " · " + esc(i.date) : ""}</span></a>`).join("")}</div></details>` : "")
    + (r.note ? `<p class="meta">${esc(r.note)}</p>` : "");
  if (tool === "events") return head
    + ((r.events || []).length ? `<div class="ievents">${r.events.map((e) => `<article class="ievent">${ideaDate(e.first)}<div><a href="${escUrl(e.url)}" target="_blank" rel="noopener"><b class="clamp2">${esc(e.title)}</b></a><p class="meta">${esc(e.why || "")}</p>${e.postBy ? `<span class="chip warn">${ico("send", "sm")}${tr("idea.postby", { d: esc(e.postBy) })}</span>` : ""}</div></article>`).join("")}</div>`
      : `<div class="iempty">${ico("cal")}<p>${tr("idea.noevents")}</p></div>`)
    + ((r.undated || []).length ? `<details class="ifold"><summary>${ico("search", "sm")} ${tr("idea.undated")} <span class="chip">${r.undated.length}</span></summary><div class="ipages">${r.undated.map((e) => `<a class="ipage" href="${escUrl(e.url)}" target="_blank" rel="noopener"><b class="clamp2">${esc(e.title)}</b><span class="meta">${esc(e.why || host(e.url))}</span></a>`).join("")}</div></details>` : "");
  if (tool === "site-check") {
    const facts = r.facts || [], bad = facts.filter((f) => f.status === "mismatch").length;
    return head + `<div class="notice ${bad ? "warn" : "ok"}">${ico(bad ? "alert" : "check", "sm")}<span>${tr(bad ? "idea.sitebad" : "idea.siteok", { n: bad })}</span></div>`
      + `<table class="facts"><tbody>${facts.map((f) => `<tr class="f-${esc(f.status)}"><td><span class="tag t-${esc(f.status)}">${esc(tr({ match: "idea.match", mismatch: "idea.mismatch", unsure: "idea.unsure", not_on_site: "idea.notonsite" }[f.status] || "idea.unsure"))}</span></td><td>${esc(f.message || "")}</td></tr>`).join("")}</tbody></table>`;
  }
  if (tool === "page") return head
    + `<div class="icols">${r.sellingPoints?.length ? `<section><h3 class="ih">${tr("idea.points")}</h3><ul class="ibullets">${r.sellingPoints.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}
      ${r.theySayWeDont?.length ? `<section><h3 class="ih">${tr("idea.theysay")}</h3><ul class="ibullets">${r.theySayWeDont.map((x) => `<li>${esc(x)}</li>`).join("")}</ul></section>` : ""}</div>`
    + (r.note ? `<p class="meta">${esc(r.note)}</p>` : "");
  if (tool === "links") {
    const bad = [...(r.broken || []), ...(r.unsure || [])];
    return head + (bad.length ? `<div class="ipages">${bad.map((l) => `<div class="ipage"><span class="tag t-${l.status === "broken" ? "mismatch" : "unsure"}">${esc(l.status)}</span> ${srcChip(l.url)}<span class="meta">${esc(l.why || "")}</span></div>`).join("")}</div>`
      : `<div class="notice ok">${ico("check", "sm")}<span>${tr("idea.linksok")}</span></div>`);
  }
  return head;
}
/* Make › Words: the approved lines every reel draws from, how often each is used, lines the owner adds,
   AI suggestions waiting for a yes, and the reels that repeat another reel's words. */
let wordsView = null, wordsBusy = "", wordsAdd = false;
let wordsLoading = false, wordsAsk = 0, wordsSaving = 0;
/* `again`: something changed. The page stays as it is until the new count is in (25 Dec 2026: every Yes or No to a
   suggestion emptied it for two seconds, and the next press was lost). Only the newest answer counts. */
async function loadWords(again = false) {
  if (wordsLoading && !again) return;
  const n = ++wordsAsk; wordsLoading = true;
  let got; try { got = await api("/api/words"); } catch (e) { got = { error: e.message }; }
  if (n !== wordsAsk) return;
  wordsLoading = false; wordsView = got;
  if (page === "words") renderHome(true);
}
/* Yes or No to one line: shown at once, saved behind it, counted again when the last one is saved. */
async function answerLine(ja, status) {
  const l = wordsView?.lines?.find((x) => x.ja === ja), was = l?.status, ap = wordsView?.approved;
  const set = (from, to) => { if (!l) return; l.status = to; if (ap) ap[l.kind] = (ap[l.kind] || 0) + (to === "approved") - (from === "approved"); };
  set(was, status); wordsSaving++; wordsAsk++; wordsLoading = false; renderHome(true);
  try { await post("/api/words", { action: "status", ja, status }); }
  catch (err) { set(status, was); renderHome(true); toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  if (!--wordsSaving) loadWords(true);
}
/* 7 Dec 2026: how deep the bank is per topic (py/studio/wording.py depth): the thin and worn topics, five at most. */
function wDepth(depth) {
  if (!Array.isArray(depth)) return "";
  const thin = depth.filter((d) => d.thin).slice(0, 5);
  return `<div class="wdepth" data-wdepth="1"><h4>${esc(tr("w_d.h"))}${why("w_d.hint")}</h4>${thin.length
    ? `<ul class="jw-bars">${thin.map((d) => `<li title="${esc(tr("w_d.row", { t: tr(`w_d.t.${d.topic}`), h: d.hooks, l: d.lines, p: d.perLine }))}"><b>${esc(tr(`w_d.t.${d.topic}`))}</b><span class="jw-bar" aria-hidden="true"><i style="width:${Math.round(100 * d.perLine / Math.max(...thin.map((x) => x.perLine)))}%"></i></span><span>${esc(tr("jn_l.each", { p: d.perLine }))}</span><span class="meta">${esc(tr("jn_l.lines", { n: d.hooks + d.lines }))}</span></li>`).join("")}</ul>`
    : `<p class="meta">${esc(tr("w_d.none"))}</p>`}</div>`;
}
function renderWords() {
  const head = `<div class="pagehead">${crumbs([tr("nav.reels"), "#/"], [tr("nav.words")])}</div>`;
  if (!wordsView) { loadWords(); $("#home").innerHTML = head + `<p class="note">${ico("hourglass", "sm")} ${tr("w.loading")}</p>`; return; }
  if (wordsView.error) { $("#home").innerHTML = head + `<div class="accerr" role="alert">${ico("alert", "sm")}<div><b>${tr("idea.fail")}</b><span>${esc(wordsView.error)}</span></div></div>`; return; }
  const W = wordsView, ap = W.approved || { hook: 0, line: 0 };
  const repeats = overview.reels.filter((r) => mayPost(r) && r.sameWords > 0).sort((a, b) => b.sameWords - a.sameWords);
  const pending = overview.reels.filter((r) => !r.house && r.wordsPending && !busyJob(r));
  const perHook = W.reels && ap.hook ? Math.round(W.reels / ap.hook) : 0;
  const waiting = W.lines.filter((l) => l.status === "suggested");
  const tile = (n, label, tone = "") => `<div class="wtile ${tone}"><b>${n}</b><span>${label}</span></div>`;
  const lineRow = (l) => `<tr class="w-${esc(l.status)}">
      <td><span class="chip ${l.kind === "hook" ? "ok" : ""}">${tr(l.kind === "hook" ? "w.hook" : "w.line")}</span></td>
      <td title="${esc(`${l.ja.replace(/\n/g, " ")}\n${l.en || ""}`)}"><div class="wja">${esc(l.ja)}</div><div class="meta">${esc(l.en || "")}</div>${plainChip(l)}</td>
      <td class="meta">${l.reels ? tr("w.used", { n: l.reels }) : tr("w.unused")}${l.months ? ` · ${tr("w.months", { m: esc([l.months].flat().join(", ")) })}` : ""}</td>
      <td class="meta" title="${esc([l.source, l.why].filter(Boolean).join("\n"))}">${esc(/\.(ts|tsx|js|json|md)\b/.test(l.source || "") ? tr("w.src.site") : l.source || "")}</td>
      <td>${l.status === "retired" ? `<button data-wstatus="approved" data-ja="${esc(l.ja)}" data-kind="do">${ico("check", "sm")}${tr("w.use")}</button>` : `<button class="linkbtn" data-wstatus="retired" data-ja="${esc(l.ja)}">${tr("w.retire")}</button>`}</td></tr>`;
  const kept = W.lines.filter((l) => l.status !== "suggested");
  const plainN = kept.filter((l) => l.tells?.length && l.status !== "retired").length;
  const tabN = { headlines: kept.filter((l) => l.kind === "hook").length, lines: kept.length, waiting: waiting.length, same: repeats.length, plain: plainN, questions: aqView ? aqView.questions.filter((q) => q.status !== "retired").length : "" };
  aqLoad();  // its number on the tab (64-asks.js)
  const tabWarn = { waiting: waiting.length > 0, same: repeats.length > 0, plain: plainN > 0 };
  const tabs = `<nav class="tabs posttabs ly-tabs" role="tablist" aria-label="${esc(tr("nav.words"))}">${W_TABS.map((t) => `<a role="tab" href="#/words/${t}" aria-selected="${wTab === t}" class="${wTab === t ? "on" : ""}">${esc(tr("ly_w.t." + t))}<span class="ly-n${tabWarn[t] ? " warn" : ""}">${tabN[t]}</span></a>`).join("")}</nav>`;
  const growHtml = `<section class="panel"><div class="row"><h3>${ico("type")} ${tr("w.grow")}${why("w.growhint")}</h3></div>
      ${wDepth(W.depth)}
      ${ap.hook + ap.line ? "" : `<p class="note warnline">${ico("info", "sm")} ${tr("w.needfirst")}</p>`}
      <div class="row"><button class="${ap.hook + ap.line ? "primary" : ""}" data-wsug="1" ${wordsBusy || !(ap.hook + ap.line) ? "disabled" : ""} data-kind="ai">${ico("type", "sm")}${wordsBusy === "suggest" ? tr("w.thinking") : tr("w.suggest")}</button><span class="meta price">${esc(tr("w.growcost"))}</span><button class="${ap.hook + ap.line ? "" : "primary"}" data-waddopen="1" data-kind="do">${ico("plus", "sm")}${tr("w.add")}</button></div>
      ${wordsAdd ? `<form class="wadd" data-waddform="1"><label>${tr("w.kind")} <select name="kind"><option value="hook">${tr("w.hook")}</option><option value="line" selected>${tr("w.line")}</option></select></label>
        <label>${tr("w.ja")}<textarea name="ja" rows="2" maxlength="100" required></textarea></label><label>${tr("w.en")}<input name="en" maxlength="200"></label>
        <div class="row"><button class="primary" type="submit" data-kind="do">${ico("check", "sm")}${tr("w.save")}</button><button type="button" data-waddopen="1" data-kind="quiet">${tr("w.cancel")}</button></div>${why("w.addhint")}</form>` : ""}
      ${waiting.length ? `<h4>${tr("w.waiting", { n: waiting.length })}</h4><div class="wwait">${waiting.map((l) => `<div class="wsug"><div><div class="wja">${esc(l.ja)}</div><div class="meta">${esc(l.en)}</div>${l.why ? `<div class="meta">${tr("w.from")}: ${esc(l.why)}</div>` : ""}</div>
        <div class="row"><button class="primary" data-wstatus="approved" data-ja="${esc(l.ja)}" data-kind="do">${ico("check", "sm")}${tr("w.approve")}</button><button data-wstatus="retired" data-ja="${esc(l.ja)}" data-kind="drop">${ico("x", "sm")}${tr("w.reject")}</button></div></div>`).join("")}</div>` : `<p class="meta">${esc(tr("ly_w.nowaiting"))}</p>`}
    </section>`;
  const sameHtml = repeats.length || pending.length ? `<section class="panel"><div class="row"><h3>${ico("alert")} ${tr("w.dups", { n: repeats.length })}${why("w.dupshint")}</h3><span class="grow"></span>
        ${repeats.length ? `<button class="primary" data-rewordall="1" ${wordsBusy ? "disabled" : ""} data-kind="do">${ico("type", "sm")}${wordsBusy === "all" ? tr("w.working") : tr("w.rewordall", { n: repeats.length })}</button>` : ""}
        ${pending.length ? `<button data-renderall="1" ${wordsBusy ? "disabled" : ""} data-kind="make">${ico("clapper", "sm")}${tr("w.renderall", { n: pending.length, t: span(pending.length * 6 * 60) })}</button>` : ""}</div>
      <div class="wdups">${repeats.slice(0, 40).map((r) => `<div class="wdup"><a href="#/reel/${esc(r.slug)}"><b>${esc(r.slug)}</b></a><span class="meta clamp">${esc(r.hookText || "")}</span><span class="warnline meta">${tr("w.same", { n: r.sameWords })}</span><button class="linkbtn" data-reword="${esc(r.slug)}" data-kind="do">${ico("type", "sm")}${tr("w.reword")}</button></div>`).join("")}</div>
      ${repeats.length > 40 ? `<p class="meta">${esc(tr("rv.more", { n: repeats.length - 40 }))}</p>` : ""}</section>`
    : `<div class="empty">${ico("check")}<b>${esc(tr("ly_w.nosame"))}${why("w.dupshint")}</b></div>`;
  // Lines: every kept line, filtered by kind and words, a page at a time.
  const lq = lQ.trim().toLowerCase();
  const lines = kept.filter((l) => (lKind === "all" || (lKind === "retired" ? l.status === "retired" : l.kind === lKind)) && (!lq || `${l.ja} ${l.en || ""} ${l.source || ""}`.toLowerCase().includes(lq)));
  const LP = 20, lAt =Math.min(lPage, Math.max(0, Math.ceil(lines.length / LP) - 1));
  const linesHtml = `<section class="panel"><div class="row wrap ly-filters"><div class="seg" role="toolbar" aria-label="${esc(tr("ly_w.kind"))}">${["all", "hook", "line", "retired"].map((k) => `<button class="${lKind === k ? "on" : ""}" aria-pressed="${lKind === k}" data-wlkind="${k}">${esc(tr("ly_w.k." + k))}<span>${k === "all" ? kept.length : kept.filter((l) => (k === "retired" ? l.status === "retired" : l.kind === k)).length}</span></button>`).join("")}</div>
      <label class="ly-find">${ico("search", "sm")}<input type="search" data-lq="1" data-lyfocus="lq" value="${esc(lQ)}" placeholder="${esc(tr("ly_w.find"))}" aria-label="${esc(tr("ly_w.find"))}"></label><span class="grow"></span>${lyPager(lAt, lines.length, LP, "data-wlpage")}</div>
      ${lines.length ? `<div class="tablewrap"><table class="wtable ly-table"><thead><tr><th></th><th>${tr("w.text")}</th><th>${tr("w.usedh")}</th><th>${tr("w.src")}</th><th></th></tr></thead>
      <tbody>${lines.slice(lAt * LP, lAt * LP + LP).map(lineRow).join("")}</tbody></table></div>` : `<p class="note">${tr(kept.length ? "ly_w.nomatch" : "w.nolines")}</p>`}</section>`;
  if (!kept.length && !waiting.length && !["same", "plain", "questions"].includes(wTab)) { lyKeepFocus(() => { $("#home").innerHTML = head + tabs + wordsEmptyHtml(wTab); }); return; }
  if (wTab === "same" && !repeats.length && !pending.length) { $("#home").innerHTML = head + tabs + wordsSameEmpty(); return; }
  const body = { headlines: () => wHeadlinesHtml(), lines: () => linesHtml, waiting: () => growHtml, same: () => sameHtml, plain: () => plainTabHtml(kept), questions: () => aqTabHtml() }[wTab] || (() => wHeadlinesHtml());
  lyKeepFocus(() => { $("#home").innerHTML = `${head}
    <p class="intro">${tr("w.intro")}</p>
    <div class="wtiles ly-tiles" ${W.reels || kept.length ? "" : "hidden"}>${tile(W.reels, tr("w.reels"))}${tile(W.wordSets, tr("w.sets"), W.wordSets < W.reels / 2 ? "warn" : "")}${tile(W.hooksUsed, tr("w.hooks"))}${tile(repeats.length, tr("w.repeat"), repeats.length ? "warn" : "ok")}</div>
    ${perHook > 4 && wTab !== "questions" ? `<div class="notice warn">${ico("alert", "sm")}<span>${tr("w.low", { n: W.reels, k: perHook })}</span>${wTab === "waiting" ? "" : `<a class="btn" href="#/words/waiting" data-kind="open">${ico("plus", "sm")}${esc(tr("w.add"))}</a>`}</div>` : ""}
    ${tabs}${body()}`; });
}
/* ---------- layout pass (18 Nov): Words in four tabs (#/words/headlines · lines · waiting · same). Headlines is a compact
   sortable table with the wear bar, a page at a time; a headline's reels, dates and networks open in the side panel
   beside it instead of folding open inside the list (the page was 13 screens). ---------- */
const W_TABS = ["headlines", "lines", "waiting", "questions", "same", "plain"];
let wTab = "headlines", wSel = "", wSort = "wear", wPage = 0, lPage = 0, lKind = "all", lQ = "";
function lyPager(at, total, per, attr) {
  if (total <= per) return "";
  const pages = Math.ceil(total / per);
  return `<div class="ly-pager"><span class="meta">${esc(tr("ly_p.range", { a: at * per + 1, b: Math.min(total, (at + 1) * per), n: total }))}</span>
    <button type="button" class="icon" ${attr}="${at - 1}" ${at <= 0 ? "disabled" : ""} aria-label="${esc(tr("ly_p.prev"))}" title="${esc(tr("ly_p.prev"))}">${ico("chev-l", "sm")}</button>
    <button type="button" class="icon" ${attr}="${at + 1}" ${at >= pages - 1 ? "disabled" : ""} aria-label="${esc(tr("ly_p.next"))}" title="${esc(tr("ly_p.next"))}">${ico("chev-r", "sm")}</button></div>`;
}
/* A redraw keeps the caret in a search box the person is typing in (the boxes carry data-lyfocus). */
function lyKeepFocus(draw) {
  const a = document.activeElement, key = a?.dataset?.lyfocus, at = key ? [a.selectionStart, a.selectionEnd] : null;
  draw();
  if (!key) return;
  const b = document.querySelector(`[data-lyfocus="${key}"]`); b?.focus(); try { b?.setSelectionRange(at[0], at[1]); } catch { /* not a text box */ }
}
function wHeadlinesHtml() {
  if (!postsLoaded) return `<section class="panel"><div class="skel skel-line"></div><div class="skel skel-line"></div><div class="skel skel-line" style="width:70%"></div></section>`;
  const all = cWearData();
  if (!all.length) return `<p class="note">${tr("w.nolines")}</p>`;
  const by = { wear: () => 0, uses: (a, b) => (b.out + b.booked) - (a.out + a.booked), last: (a, b) => (b.last || 0) - (a.last || 0),
    result: (a, b) => (b.ratio ?? -1) - (a.ratio ?? -1), text: (a, b) => a.l.ja.localeCompare(b.l.ja, "ja") };
  const rows = [...all].sort(by[wSort] || by.wear);
  const PER = 20, at = Math.min(wPage, Math.ceil(rows.length / PER) - 1);
  const top = Math.max(1, ...rows.map((x) => x.out + x.booked)), worn = rows.filter((x) => x.worn).length, L = lang === "ja" ? "ja-JP" : "en-GB";
  const day = (t) => new Date(t).toLocaleDateString(L, { day: "numeric", month: "short", timeZone: audTz() });
  const sel = rows.find((x) => x.l.ja === wSel) || rows[0];
  const fresh = !moCalm() && !moState().shown.has("c:wear");
  if (fresh) moState().shown.add("c:wear");
  const res = (x) => x.ratio == null ? `<span class="cw-res none">${esc(tr(x.measured ? "c_wr.few" : "c_wr.nonum"))}</span>`
    : `<span class="cw-res ${x.ratio >= 1.15 ? "up" : x.ratio <= 0.85 ? "down" : "even"}" title="${esc(tr("c_wr.restip", { n: x.measured }))}">${x.ratio >= 1.15 ? "▲" : x.ratio <= 0.85 ? "▼" : "＝"} ${esc(tr("c_wr.ratio", { r: x.ratio.toFixed(1) }))}</span>`;
  const act = (x) => x.l.status === "retired" ? `<button data-wstatus="approved" data-ja="${esc(x.l.ja)}" data-kind="do">${ico("check", "sm")}${tr("w.use")}</button>` : x.worn ? `<button data-wstatus="retired" data-ja="${esc(x.l.ja)}" data-kind="drop">${ico("x", "sm")}${tr("w.retire")}</button>` : "";
  const mark = (x) => x.worn ? `<b class="cw-worn">${esc(tr("c_wr.worn"))}</b>` : !x.out && !x.booked ? `<b class="cw-fresh">${esc(tr("c_wr.fresh"))}</b>` : "";
  const th = (k, label) => `<th${wSort === k ? ' aria-sort="descending"' : ""}><button type="button" class="ly-sort${wSort === k ? " on" : ""}" data-wsort="${k}">${esc(label)}${wSort === k ? ico("chev-u", "sm") : ""}</button></th>`;
  const row = (x, i) => `<tr class="${x.worn ? "worn" : ""}${x === sel ? " on" : ""}" data-wsel="${esc(x.l.ja)}" tabindex="0" aria-selected="${x === sel}" style="--i:${i}">
      <td class="wt-mark">${mark(x)}</td>
      <td class="wt-text"><span class="wja" lang="ja">${esc(x.l.ja.replace(/\n/g, " "))}</span><span class="meta">${esc(x.l.en || "")}</span></td>
      <td class="wt-bar"><span class="cw-track" role="img" aria-label="${esc(tr("c_wr.bararia", { o: x.out, b: x.booked, n: x.near, m: x.nets }))}"><i class="o" style="--w:${(x.out / top).toFixed(3)}"></i><i class="b" style="--w:${(x.booked / top).toFixed(3)}"></i></span><span class="cw-num"><b>${x.out}</b> · <b>${x.booked}</b></span></td>
      <td class="meta wt-nets" title="${esc(tr("c_wr.netstip"))}">${x.near}/${x.nets}</td>
      <td class="meta">${x.last ? esc(day(x.last)) : "—"}</td>
      <td>${res(x)}</td><td class="wt-act">${act(x)}</td></tr>`;
  // The side panel: the selected headline's numbers, its reels and every post that carries it.
  const slugs = new Set(sel.reels.map((r) => r.slug));
  const posts = postsLog.filter((p) => slugs.has(p.slug) && p.network !== "all" && (isLive(p) || stillToGo(p))).sort((a, b) => new Date(b.at) - new Date(a.at));  // a booking taken back is neither out nor booked
  const side = `<aside class="ly-side panel" aria-label="${esc(tr("ly_w.detail"))}">
      <div class="ly-sh">${mark(sel)}<b class="wja" lang="ja">${esc(sel.l.ja.replace(/\n/g, " "))}</b><span class="meta">${esc(sel.l.en || "")}</span></div>
      <dl class="ly-kv"><dt>${esc(tr("c_wr.out"))}</dt><dd>${sel.out}</dd><dt>${esc(tr("c_wr.booked"))}</dt><dd>${sel.booked}</dd>
        <dt>${esc(tr("ly_w.near"))}</dt><dd>${esc(tr("c_wr.nets", { n: sel.near, m: sel.nets }))}</dd>
        <dt>${esc(tr("ly_w.when"))}</dt><dd>${esc([sel.last ? tr("c_wr.last", { d: day(sel.last) }) : tr("c_wr.never"), sel.next ? tr("c_wr.next", { d: day(sel.next) }) : ""].filter(Boolean).join(" · "))}</dd>
        <dt>${esc(tr("ly_w.result"))}</dt><dd>${res(sel)}</dd></dl>
      ${act(sel) ? `<div class="row">${act(sel)}</div>` : ""}
      <h4 aria-level="2">${esc(tr("ly_w.reels", { n: sel.reels.length }))}</h4>
      <div class="cw-reels ly-reels">${sel.reels.length ? sel.reels.slice(0, 24).map((r) => `<a href="#/reel/${esc(r.slug)}" title="${esc(reelName(r.slug))}" style="background-image:url('${r.hook ? thumb(r.hook, 120) + "&v=" + (r.updated || 0) : ""}')"><span>${esc(stateLine(r, reelState(r)))}</span></a>`).join("") + (sel.reels.length > 24 ? `<span class="meta">+${sel.reels.length - 24}</span>` : "") : `<span class="meta">${esc(tr("c_wr.noreels"))}</span>`}</div>
      <h4 aria-level="2">${esc(tr("ly_w.posts", { n: posts.length }))}</h4>
      ${posts.length ? `<ul class="ly-posts">${posts.slice(0, 40).map((p) => `<li><b>${esc(NET_NAME[p.network] || p.network)}</b><span class="meta">${esc(new Date(p.at).toLocaleDateString(L, { day: "numeric", month: "short", weekday: "short", timeZone: audTz() }))}</span><span class="ly-pst ${isLive(p) ? "o" : "b"}">${esc(tr(isLive(p) ? "c_wr.out" : "c_wr.booked"))}</span></li>`).join("")}</ul>` : `<p class="meta">${esc(tr("ly_w.noposts"))}</p>`}</aside>`;
  return `<div class="ly-md"><section class="panel cw ly-wt${fresh ? " in" : ""}"><div class="row wrap">${worn ? `<span class="chip warn">${esc(tr("c_wr.nworn", { n: worn }))}</span>` : `<span class="chip ok">${esc(tr("c_wr.noworn"))}</span>`}
      <span class="cw-key meta"><i class="o"></i>${esc(tr("c_wr.out"))} <i class="b"></i>${esc(tr("c_wr.booked"))}</span>${why("c_wr.how", { k: Math.max(2, Math.ceil(Math.max(1, netsInUse().length) * 0.6)), m: netsInUse().length })}<span class="grow"></span>${lyPager(at, rows.length, PER, "data-wpage")}</div>
    <div class="tablewrap"><table class="ly-table wt"><thead><tr><th></th>${th("text", tr("w.text"))}${th("uses", tr("ly_w.used"))}<th>${esc(tr("ly_w.nets"))}</th>${th("last", tr("ly_w.last"))}${th("result", tr("ly_w.result"))}<th></th></tr></thead>
      <tbody>${rows.slice(at * PER, at * PER + PER).map(row).join("")}</tbody></table></div>
    ${wSort !== "wear" ? `<p class="meta"><button type="button" class="linkbtn" data-wsort="wear">${esc(tr("ly_w.bywear"))}</button></p>` : ""}</section>${side}</div>`;
}
document.addEventListener("click", (e) => {
  const t = e.target;
  const so = t.closest?.("[data-wsort]"); if (so) { wSort = so.dataset.wsort; wPage = 0; renderHome(true); return; }
  const wp = t.closest?.("[data-wpage]"); if (wp) { wPage = Math.max(0, +wp.dataset.wpage); renderHome(true); return; }
  const lp = t.closest?.("[data-wlpage]"); if (lp) { lPage = Math.max(0, +lp.dataset.wlpage); renderHome(true); return; }
  const lk = t.closest?.("[data-wlkind]"); if (lk) { lKind = lk.dataset.wlkind; lPage = 0; renderHome(true); return; }
  const r = t.closest?.("tr[data-wsel]"); if (r && !t.closest("button, a")) { wSel = r.dataset.wsel; renderHome(true); document.querySelector(`tr[data-wsel="${CSS.escape(wSel)}"]`)?.focus({ preventScroll: true }); }
});
document.addEventListener("keydown", (e) => {
  const r = e.target.closest?.("tr[data-wsel]"); if (!r) return;
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); r.click(); return; }
  if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); const n = e.key === "ArrowDown" ? r.nextElementSibling : r.previousElementSibling; if (n) { n.focus(); n.click(); } }
});
document.addEventListener("input", (e) => { const q = e.target.closest?.("[data-lq]"); if (!q) return; lQ = q.value; lPage = 0; renderHome(true); });
document.addEventListener("click", async (e) => {
  const rw = e.target.closest("[data-reword]");
  if (rw) {
    e.stopPropagation(); e.preventDefault(); rw.disabled = true;
    try { const r = await post("/api/words/reword", { slug: rw.dataset.reword }); const again = !r.same && atHome() && page === "review"; if (again) await post("/api/render", { slug: rw.dataset.reword });  // Review has no button to make it again: the new words go straight into the video, like your own
      if (r.same && atHome() && page === "review") { sbOpen = { slug: rw.dataset.reword, shot: 1 }; sbTyped = null; sbAsk(rw.dataset.reword, 1); renderHome(true); document.getElementById("sbWords")?.focus(); }  // none left: the box to write your own, opened
      toast(`${ico("type", "sm")} ${r.same ? tr("w.nomore") : tr(again ? "w.going" : "w.done", { h: esc(r.beats.find((b) => b.kind === "hook")?.ja.replace(/\n/g, " ") || "") })}`, 8000); wordsView = null; await loadOverview(); renderHome(true); }
    catch (err) { rw.disabled = false; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    return;
  }
  if (e.target.closest("[data-rewordall]")) {
    const list = overview.reels.filter((r) => mayPost(r) && r.sameWords > 0);
    wordsBusy = "all"; renderHome(true);
    let ok = 0;
    for (const r of list) { try { await post("/api/words/reword", { slug: r.slug }); ok++; } catch { /* a reel without a theme keeps its words */ } }
    wordsBusy = ""; wordsView = null; await loadOverview(); renderHome(true);
    toast(`${ico("type", "sm")} ${tr("w.alldone", { n: ok })}`, 7000);
    return;
  }
  if (e.target.closest("[data-renderall]")) {
    const list = overview.reels.filter((r) => !r.house && r.wordsPending && !busyJob(r));
    wordsBusy = "render"; renderHome(true);
    for (const r of list) { try { const pj = await api("/api/project?slug=" + encodeURIComponent(r.slug)); await post("/api/project", { project: pj, render: true }); } catch { /* shown on its card */ } }
    wordsBusy = ""; await loadOverview(); renderHome(true);
    toast(`${ico("clapper", "sm")} ${tr("w.queued", { n: list.length })}`, 7000);
    return;
  }
  if (e.target.closest("[data-wsug]")) {
    wordsBusy = "suggest"; renderHome(true);
    try { const r = await post("/api/words", { action: "suggest", n: 8 }); toast(`${ico("check", "sm")} ${tr("w.sugdone", { n: r.suggested.length, d: r.dropped.length })}`, 7000); }
    catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
    wordsBusy = ""; await loadWords(true);
    return;
  }
  if (e.target.closest("[data-waddopen]")) { wordsAdd = !wordsAdd; renderHome(true); return; }
  const ws = e.target.closest("[data-wstatus]");
  if (ws) {
    const next = ws.closest(".wsug") && document.activeElement === ws ? `.wsug [data-wstatus="${ws.dataset.wstatus}"]` : "";
    answerLine(ws.dataset.ja, ws.dataset.wstatus);
    if (next) document.querySelector(next)?.focus({ preventScroll: true });  // on to the next suggestion, for the keyboard too
    return;
  }
  if (e.target.closest("#drawWords") && edit) {
    const b = e.target.closest("#drawWords"); b.disabled = true;
    try {
      const r = await post("/api/words/reword", { slug: edit.slug, preview: true });
      commit(() => {
        let k = 0;
        const lines = r.beats.filter((x) => x.kind !== "end");
        edit.beats = edit.beats.map((x) => (x.kind === "end" ? x : { ...x, ja: lines[k]?.ja ?? x.ja, en: lines[k++]?.en ?? x.en }));
        edit.style = r.style; edit.yt_title = r.yt_title; edit.tags = r.tags; edit.posts = r.posts; edit.keep = { ...(edit.keep || {}), words: r.words };
      }, tr("w.drawn"));
    } catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
    b.disabled = false;
    return;
  }
});
document.addEventListener("submit", async (e) => {
  const f = e.target.closest("[data-waddform]");
  if (!f) return;
  e.preventDefault();
  const d = new FormData(f);
  try { await post("/api/words", { action: "add", kind: d.get("kind"), ja: String(d.get("ja") || ""), en: String(d.get("en") || "") }); wordsAdd = false; toast(`${ico("check", "sm")} ${tr("w.added")}`); renderHome(true); loadWords(true); }
  catch (err) { toast(`${ico("alert", "sm")} ${esc(err.message)}`, 9000); }
});
let ideaTab = "ideas";
const ideaStarted = {};
/* Make › Review: every reel waiting for a person, one row each: its shots, its words and checks, a player, and the
   three decisions (approve, new words, open in the editor). Rows load their details as they come into view. */
const rvMade = (slug) => overview.reels.find((x) => x.slug === slug)?.updated || 0;
const revCache = {}; let revBusy = "", revPlay = "";
async function loadRev(slug) { if (revCache[slug]) return; const of = rvMade(slug); revCache[slug] = "loading"; try { revCache[slug] = { ...await api("/api/reel?slug=" + encodeURIComponent(slug)), v: Date.now(), of }; } catch { revCache[slug] = { error: true, of }; } if (page === "review") renderHome(true); }
/* The same reels the "To review" count says (it listed shelved ones too: "To review 0" over "1 waiting", 15 Dec 2026). */
function reviewList() { return needsReview(); }
/* What Approve leads to, in one sentence that follows the Runs by itself switch (fresh-user review: "the user can't
   tell if Approve posts now"). */
function afterApprove() {
  rvFresh();
  const w = rvWhere(), manual = autoView?.settings?.plan?.on === false;
  if (w && !w.ready.length) return tr(manual ? "rv.after.nonemanual" : "rv.after.none");
  return tr(manual ? "rv.after.manual" : "rv.after.auto");
}
/* Where an approved reel is booked: the project's posting networks, and Instagram Stories when they are connected.
   Shown on each review row so Approve says what it leads to (17 Nov design pass). */
function goesNets() { return [...netsInUse(), ...(connections?.["instagram-story"]?.connected ? ["instagram-story"] : [])]; }
/* ---------- BL-132 (first-run walk 26 Nov): what Approve does with no network connected ----------
   Approve (POST /api/approve, py/studio/review_actions.approve) marks the reel approved and copies its files to the
   ready folder; it books nothing. The daily plan (server/review.mjs autoPlan) then books approved reels only on the
   networks it can post to now (autoReady: connected, or Chrome linked for the networks Chrome posts; GET /api/autopost
   "ready"). With none ready nothing is booked, and the page said "Approving means it will be posted" and "Would land on
   TikTok / X Thu 19:00". Now it says the reel is kept, and the first approval asks where it should go: Connect (Settings
   › Accounts, at that network) or Not now (it stays approved; asked again next visit). */
function rvSplit(nets, ready) {
  if (!ready || typeof ready !== "object") return null;  // an older server, or not read yet: say what it said before
  return { ready: nets.filter((n) => n === "instagram-story" || ready[n] === true), missing: nets.filter((n) => n in ready && ready[n] !== true) };
}
const rvWhere = () => rvSplit(goesNets(), autoView?.ready);
/* The plan's view goes stale once a network is connected elsewhere: read it again on Review at most every 30 s. */
function rvFresh() {
  if (autoLoading || (autoView !== null && Date.now() - (rvFresh.at || 0) < 30e3)) return;
  rvFresh.at = Date.now(); loadAuto();
}
let rvAsk = null;  // {slug}: the approval that asked "Where should this go?"
const rvNotNow = () => { try { return sessionStorage.getItem("rv.notnow") === "1"; } catch { return false; } };
const rvConnectLinks = (nets) => nets.map((n) => `<a class="btn rv-conn" href="#/accounts" data-rvconnect="${esc(n)}" data-kind="bring">${netLogo(chOf(n), "sm")}${esc(tr("rv.ask.connect", { n: NET_NAME[n] || n }))}</a>`).join("");
/* A row's "where it goes" line when no network can take it: kept, not booked, and where to connect. */
function rvNoNetHtml(r, w) {
  const held = cHeldHtml(r); if (held) return held;  // booked already: "Not booked anywhere yet" was not true
  return `<div class="rvgoes rv-nonet"><span class="meta">${ico("info", "sm")} ${esc(tr(r.status === "approved" ? "rv.nonet.kept" : "rv.nonet"))}</span>${w.missing.map((n) => netLogo(chOf(n), "sm")).join("")}
    <a class="rv-nonet-go" href="#/accounts" data-rvconnect="${esc(w.missing[0] || "")}">${esc(tr("rv.nonet.go"))} ›</a></div>`;
}
/* The ask, right after an approval that nothing can book: inline at the top of Review, never a pop-up. */
function rvAskHtml() {
  const w = rvWhere();
  if (!rvAsk || !w || w.ready.length || (uiLevel === "simple" && fjState()?.at === "ok")) return "";  // the first reel's card asks this itself
  return `<section class="rv-ask panel" role="region" aria-labelledby="rvAskT" tabindex="-1"><h3 id="rvAskT">${ico("send", "sm")} ${esc(tr("rv.ask.h"))}</h3>
    <p class="meta">${esc(tr(autoView?.settings?.plan?.on === false ? "rv.ask.bodymanual" : "rv.ask.body", { s: reelName(rvAsk.slug) }))}</p>
    <div class="rv-ask-acts"><button type="button" class="primary" data-fjphone="${esc(rvAsk.slug)}" data-kind="open">${ico("phone", "sm")}${esc(tr("fj_c.ok.phone"))}</button><button type="button" data-phhere="${esc(rvAsk.slug)}" data-kind="open">${ico("send", "sm")}${esc(tr("phr.btn"))}</button>${w.missing.length ? rvConnectLinks(w.missing) : `<a class="btn" href="#/accounts" data-kind="open">${esc(tr("rv.nonet.go"))}</a>`}
      <button type="button" class="linkish" data-rvnotnow="1">${esc(tr("rv.ask.notnow"))}</button></div></section>`;
}
document.addEventListener("click", (e) => {
  if (e.target.closest?.("[data-rvnotnow]")) { rvAsk = null; try { sessionStorage.setItem("rv.notnow", "1"); } catch { /* private window */ } toast(`${ico("check", "sm")} ${esc(tr("rv.ask.kept"))}`, 5000); renderHome(true); return; }
  const c = e.target.closest?.("[data-rvconnect]"); if (!c) return;
  rvAsk = null;
  // Settings › Accounts, at that network's row (or the Chrome box that holds the networks your Chrome posts).
  const n = c.dataset.rvconnect;
  let tries = 0;
  const show = () => {
    const el = page === "accounts" && ((n && document.getElementById("acc-" + n)) || document.querySelector("#home [data-chromeconnect]")?.closest(".helpnote"));
    if (!el) { if (++tries < 15) setTimeout(show, 300); return; }  // the page draws once its accounts are read
    el.closest("details")?.setAttribute("open", "");
    el.scrollIntoView({ block: "center", behavior: moCalm() ? "auto" : "smooth" });
    el.classList.remove("flash"); void el.offsetWidth; el.classList.add("flash");
  };
  setTimeout(show, 300);
});
function renderReview() {
  const one = revOnly && overviewLoaded ? overview.reels.find((r) => r.slug === revOnly) : null;
  const known = overviewLoaded && (one || postsLogIn || postsFailed);  // until the posting log is in, a shelved reel would be offered for approval
  const waiting = one ? [one] : reviewList(), kinds = one || !known ? "" : rvKinds(waiting), list = one ? [one] : vxFilter(waiting, rvKind);
  const faces = list.some((r) => r.faces > 0 && !r.blurFaces);
  const head = `<div class="pagehead">${crumbs([tr("nav.review")])}<span class="meta">${known ? tr("rv.count", { n: list.filter((r) => r.status !== "approved").length }) : "…"}</span>${known && list.length && !(uiLevel === "simple" && rvWhere()?.ready.length === 0) ? whyText(`${tr("rv.intro")} ${afterApprove()}`) : ""}${kinds}<span class="grow"></span>${known && (faces || consentAll()) ? `<label class="chk rvconsent" title="${esc(tr("rv.consentall.why"))}"><input type="checkbox" data-consentall="1" ${consentAll() ? "checked" : ""}> ${tr("rv.consentall")}</label>` : ""}</div>` + (rvAskHtml() || shHtml());  // one question at a time: where it goes out first
  if (!known) { $("#home").innerHTML = head + loadingHtml(tr("nav.review")); return; }
  const where = rvWhere();
  if (!list.length) {
    const any = upcomingPosts(1).length > 0;  // nothing booked: the key makes a video, it does not open an empty week
    const fj = one ? null : fjState();  // the first reel, being made or just approved: that card, not "Nothing is waiting"
    if (fj) { $("#home").innerHTML = head + fjHtml(fj); return; }
    const making = overview.reels.find((r) => !r.house && busyJob(r));
    if (making) { $("#home").innerHTML = head + `<div class="empty mascot">${kenji("lounge")}<b>${esc(tr("fj_c.rv.making"))}</b><span>${esc(tr("fj_c.rv.makingsub"))}</span>${psStrip(making)}</div>`; return; }
    $("#home").innerHTML = head + stageHtml({ say: tr("rv.none"), sub: tr("rv.nonehint"), soon: true, act: footNone() ? ctNextKey() : any ? `<a class="btn rp-key" href="#/posting" data-kind="open">${ico("play")}${tr("rv.toposting").replace(/[.。]?\s*›$/, "")}</a>` : `<button class="rp-key" data-openmaker="1" data-kind="make">${ico("clapper")}${tr("act.make")}</button>` });
    return;
  }
  // Master-detail (layout pass, 18 Nov): the queue on the left, one reel in focus on the right. A reel that left the
  // queue (approved) hands the focus to the one now in its place.
  let at = list.findIndex((r) => r.slug === revFocus);
  if (at < 0) at = Math.min(rvAt, list.length - 1);
  rvAt = at; revFocus = list[at].slug;
  list.slice(at, at + 3).forEach((r) => { const had = revCache[r.slug]; if (had?.of != null && had.of !== (r.updated || 0)) { delete revCache[r.slug]; sbForget(r.slug); }  // made again while the page stood open
    if (!revCache[r.slug]) loadRev(r.slug); if (vxType(r) !== "explainer") loadRvPlan(r.slug); opLoad(r); });  // the one in focus and the next two (an explainer has no cut plan to check)
  // The plan check says "worth fixing first": then Fix it leads, and no score of 100 stands beside it (24 Dec 2026).
  const fixFirst = (r) => rvPlan[r.slug]?.verdict === "fix" && vxType(r) !== "explainer" && !one;
  const row = (r) => {
    const m = revCache[r.slug];
    const ready = m && m !== "loading" && !m.error;
    const words = ready ? (m.beats || []).filter((b) => b.kind !== "end") : [];
    const isEx = vxType(r) === "explainer";  // an explainer shows its scenes, not clips (py/studio/explainer.py)
    const strip = ready && isEx ? `<span class="rvkinds">${(m.explainer?.scenes || []).filter((k) => k !== "cover" && k !== "end").map((k) => `<span class="tag">${esc(k)}</span>`).join("")}</span>`
      : ready ? (m.shots || []).map((x) => `<span class="rvshot" style="background-image:url('${thumb(x.thumb, 120)}')" title="${esc(`${x.file} · ${x.sec}s`)}">${x.faces > 0 ? `<i class="rvface" title="${esc(tr("rv.face"))}">${ico("user", "sm")}</i>` : ""}</span>`).join("") : `<div class="skel"><i></i></div>`;
    const board = ready && !isEx ? sbHtml(r.slug, m.shots) : "";  // each line under its picture (36-storyboard.js)
    const flags = [isEx ? `<span class="tag rv-cut">${ico("info", "sm")}${esc(tr("vx.one.explainer"))}</span>` : `<span class="tag rv-cut" title="${esc(tr(cutKey(r.variant) + "hint"))}">${ico(r.variant === "site-walk" ? "camera" : r.variant === "b-explainer" ? "list" : "film", "sm")}${esc(cutKey(r.variant) === "make.cutshort" ? tr("rv.cutshort") : tr(cutKey(r.variant)))}</span>`, tdAutoTag(r),
      (m?.layers || []).length ? `<span class="tag" title="${esc(tr("rv.layerstip"))}">${ico("layers", "sm")}${tr((m.layers || []).length === 1 ? "rv.layers1" : "rv.layers", { n: (m.layers || []).length })}</span>` : "",
      r.sameWords > 0 ? "" : `<span class="tag t-match">${tr("rv.unique")}</span>`].join("");
    // What asks for a look before Yes; the rest says how the reel came about (simple mode folds it, 22 Dec 2026).
    const check = [r.faces > 0 && !r.consent && !r.blurFaces && !consentAll() ? `<span class="tag t-unsure">${ico("user", "sm")}${tr("rv.faces", { n: r.faces })}</span>` : "",
      lookChecks(r).length ? `<button type="button" class="tag t-unsure" data-wolook="${esc(r.slug)}" data-kind="open" title="${esc(lookChecks(r).map((c) => `${c.file}: ${c.flags.join(", ")}`).join("\n"))}">${ico("alert", "sm")}${tr(lookChecks(r).length === 1 ? "card.check1" : "card.checkn", { n: lookChecks(r).length })}</button>` : "",
      r.sameWords > 0 ? `<span class="tag t-mismatch">${tr("w.same", { n: r.sameWords })}</span>` : ""].join("");
    const openBtn = one ? `<span class="meta">${tr("rv.phoneedit")}</span>` : isEx ? `<a class="btn" href="#/explainer/${esc(r.slug)}" data-kind="open">${ico("type", "sm")}${tr("ex.edit")}</a>` : `<a class="btn${fixFirst(r) && !rvFast(r.slug) ? " primary" : ""}" href="#/reel/${esc(r.slug)}" data-kind="open">${ico("film", "sm")}${tr(fixFirst(r) && !rvFast(r.slug) ? "jn_r.fix" : "rv.open")}</a>`;  // first when the plan check says fix it, last otherwise
    const fast = fixFirst(r) && rvFast(r.slug) && r.status !== "approved";
    const slowBtn = `<button class="primary" data-rvslower="${esc(r.slug)}" title="${esc(tr("rv_p.slowertip"))}" data-kind="make">${ico("clock", "sm")}${esc(tr("rv_p.slower"))}</button>`;
    const how = `${scoreMap?.[r.slug] && !fixFirst(r) ? `<div class="meta">${esc(scoreTitle(scoreMap[r.slug]))}</div>` : ""}${tdWhyChip(r.slug)}`;
    const video = ready && revPlay === r.slug ? `<video class="rvvid" src="${file(m.outputs["9x16"])}&v=${r.updated || 0}" controls autoplay playsinline></video>`
      : `<button class="rvposter" data-revplay="${esc(r.slug)}" data-vid="${esc(reelVid(r))}" style="background-image:url('${r.hook ? thumb(r.hook, 240) + "&v=" + (r.updated || 0) : ""}')" aria-label="${esc(tr("rv.play"))}">${ico("play")}</button>`;
    return `<article class="rvrow rvfocus panel" data-of="${esc(r.slug)}|${r.updated || 0}" aria-label="${esc(reelName(r.slug))}">${video}
      <div class="rvbody"><div class="row-tight"><a href="#/reel/${esc(r.slug)}" title="${esc(r.slug)}"><b lang="ja">${esc(reelName(r.slug))}</b></a>${uiLevel === "simple" || fixFirst(r) ? "" : scoreBadge(r.slug, true)}<span class="meta">${rvMeta(r)}</span></div>
        ${uiLevel === "simple" ? "" : how}${paceAiHtml(ready ? m : null)}
        ${board ? "" : `<div class="rvwords">${words.map((b) => `<span class="${b.kind === "hook" ? "rvhook" : ""}">${esc(b.ja.replace(/\n/g, " "))}</span>`).join("")}</div>`}
        ${board || `<div class="rvstrip">${strip}</div>`}
        ${isEx || (uiLevel === "simple" && rvPlan[r.slug]?.verdict === "look") ? "" : rvPlanHtml(r.slug)}
        ${opHtml(r)}${o3Html(r)}${aqHtml(r)}
        ${uiLevel === "simple" ? `${check ? `<div class="row-tight">${check}</div>` : ""}<details class="fj-how"${rvHow ? " open" : ""}><summary>${esc(tr("fj_c.how"))}</summary>${!isEx && rvPlan[r.slug]?.verdict === "look" ? rvPlanHtml(r.slug) : ""}${how}<div class="row-tight">${flags}</div></details>` : `<div class="row-tight">${check}${flags}</div>`}
        ${where && !where.ready.length ? rvNoNetHtml(r, where) : cLandsHtml(r)}</div>
      <div class="rvacts">${fixFirst(r) ? (fast ? slowBtn : openBtn) : ""}${r.status === "approved" ? `<span class="okline">${ico("check", "sm")}${tr("ed.st.approved")}</span>`
          : rvWrongPic(r.slug) ? rvCheckedBtn(r.slug, !fixFirst(r)) : rvWords[r.slug] ? rvWordsHtml(r.slug) : `<button class="${fixFirst(r) ? "" : "primary"}" data-revok="${esc(r.slug)}" ${revBusy ? "disabled" : ""} data-kind="do">${ico("check", "sm")}${revBusy === r.slug ? `<span class="spin sm"></span>${esc(tr("rv.approving"))}` : tr("rv.approve")}</button>`}
        ${tdRejHtml(r)}
        ${isEx ? "" : `<button data-reword="${esc(r.slug)}" data-kind="do">${ico("type", "sm")}${tr("w.reword")}</button>`}
        ${fixFirst(r) && !fast ? "" : openBtn}
        <span class="meta rvkeys">${esc(tr("rvk.short"))}${whyText([tr("ly_rv.keys"), tr("td_rv.key"), tr("rr.keys")].join(" · "))}</span></div></article>`;
  };
  const qflags = (r) => [r.faces > 0 && !r.consent && !r.blurFaces && !consentAll() ? `<i class="rvq-f warn" title="${esc(tr("rv.faces", { n: r.faces }))}">${ico("user", "sm")}</i>` : "",
    lookChecks(r).length ? `<i class="rvq-f warn" title="${esc(tr(lookChecks(r).length === 1 ? "card.check1" : "card.checkn", { n: lookChecks(r).length }))}">${ico("alert", "sm")}</i>` : "",
    r.sameWords > 0 ? `<i class="rvq-f bad" title="${esc(tr("w.same", { n: r.sameWords }))}">${ico("type", "sm")}</i>` : ""].join("");
  const queue = `<aside class="rv-queue panel" aria-label="${esc(tr("ly_rv.queue"))}"><div class="rvq-head"><b>${esc(tr("ly_rv.queue"))}</b><span class="meta">${esc(tr("ly_rv.pos", { i: at + 1, n: list.length }))}</span></div>
    <ol class="rvq-list">${list.map((r, i) => `<li><button type="button" class="rvq${i === at ? " sel" : ""}" data-rvq="${esc(r.slug)}" ${i === at ? 'aria-current="true"' : ""}>
      <span class="rvq-th" style="background-image:url('${r.hook ? thumb(r.hook, 120) + "&v=" + (r.updated || 0) : ""}')"></span>
      <span class="rvq-txt"><b lang="ja">${esc(reelName(r.slug))}</b><span class="meta">${rvMeta(r)}</span><span class="rvq-meta">${uiLevel === "simple" || fixFirst(r) ? "" : scoreBadge(r.slug)}${tdAutoQ(r)}${qflags(r)}</span></span></button></li>`).join("")}</ol>${tdRvSum()}</aside>`;
  // Simple mode with one reel waiting: a list of one repeats it, and on a phone pushed the video under the fold.
  const alone = one || (uiLevel === "simple" && list.length === 1);
  $("#home").innerHTML = `${head}
    <div class="rv-md${alone ? " alone" : ""}">${alone ? "" : queue}${row(list[at])}</div>`;
  paintRevFocus();
  rvqInView();
}
const rvMeta = (r) => tr(vxType(r) === "explainer" ? "rv.metascenes" : r.look ? "rv.meta" : "rv.metaplain", { s: r.seconds, n: r.clips, look: esc(nameOf("looks", r.look || "") || "") });
let rvAt = 0, rvHow = false;  // rvHow: "How it was made" is open (simple mode), kept from one reel to the next
document.addEventListener("toggle", (e) => { if (e.target.matches?.(".fj-how")) rvHow = e.target.open; }, true);
/* ===== Track D (24 Nov 2026, UX audit BL-106/110/111/112): inputs and a review that teaches the loop.
   Reject with a one-tap reason (kept in the catalog's rejections table, GET /api/review/reasons), "why this look" and
   "made by itself" from the reel's made data (Track A writes it; the overview carries it as r.made), footage new since
   the last visit, photo posts that say when they went out. Styles .td-*, labels td_* (EN and JA below). ===== */
Object.assign(I18N.en, {
  "td_rv.reject": "Reject", "td_rv.rejecttip": "Reject this reel with a reason (R)", "td_rv.why": "Why reject it?",
  "td_rv.r.weak-hook": "The start is weak", "td_rv.r.wrong-clip": "Wrong clip", "td_rv.r.repeats": "Repeats another reel", "td_rv.r.note": "a note only",
  "td_rv.note": "Note (optional)", "td_rv.go": "Reject", "td_rv.cancel": "Cancel", "td_rv.pick": "Pick a reason or write a note.",
  "td_rv.done": "Rejected: {r}. The reason is kept with the reel.", "td_rv.key": "R reject",
  "td_rv.sum": "Why reels were rejected (30 days)", "td_rv.sumnone": "No reel rejected in the last 30 days.",
  "td_rv.auto": "made by itself", "td_rv.autotip": "The studio made this reel by itself from new footage.",
  "td_rv.whyh": "Why this look", "td_rv.random": "The look was drawn at random.",
  "w_d.h": "Where the reels repeat themselves", "w_d.hint": "Topics whose approved lines are few, or each used many times. Suggest lines aims at these first.", "w_d.row": "{t}: {h} headlines, {l} lines, each used {p}× on average", "w_d.none": "Every topic has enough lines.",
  "w_d.t.work": "work", "w_d.t.view": "the view", "w_d.t.fire": "fire and food", "w_d.t.car": "the car", "w_d.t.field": "the field", "w_d.t.warm": "warmth", "w_d.t.night": "night", "w_d.t.loud": "noise", "w_d.t.people": "people", "w_d.t.autumn": "autumn", "w_d.t.sleep": "sleep",
  "td_kind.h": "Kind of reel", "td_kind.fb": "the footage could not carry: {p} (set back to the plain one)", "td_kind.left": "{n} line place(s) left empty: no approved line suits those shots",
  "td_kind.p.format": "format", "td_kind.p.sound": "sound", "td_kind.p.cut": "cut", "td_kind.p.text": "text",
  "td_cut.h": "How it is cut", "td_cut.calm": "Calm", "td_cut.steady": "Steady", "td_cut.lively": "Lively",
  "td_cut.build": "shots get shorter", "td_cut.settle": "quick cuts, then longer shots", "td_cut.pulse": "short and long shots in turn", "td_cut.even": "an even pace",
  "td_cut.t.reverse": "a reversed shot", "td_cut.t.slow": "a slow-motion shot", "td_cut.t.fast": "a sped-up shot", "td_cut.t.punch": "a push-in shot",
  "td_cut.t.reverses": "{n} reversed shots", "td_cut.t.slows": "{n} slow-motion shots", "td_cut.t.fasts": "{n} sped-up shots", "td_cut.t.punchs": "{n} push-in shots",
  "td_cut.t.ramp": "a shot easing into slow motion", "td_cut.t.ramps": "{n} shots easing into slow motion",
  "td_cut.shots": "{n} shots", "td_cut.moments": "{n} from the middle of a clip",
  "td_ed.random": "New reels draw these at random, and rarely repeat what the last few reels used. Change any of them here; Save & render to apply.",
  "td_ed.steer": "Why this look: {w} Change any of them here; Save & render to apply.",
  "td_f.new": "New", "td_f.newsince": "{n} new since {d}", "td_f.navnew": "{n} new clips since your last visit to Footage",
  "td_ph.out": "out {d}", "td_ph.views": "{n} views", "td_ph.booked": "booked {d}", "td_ph.next": "Next Story {d}", "td_ph.nonext": "No Story booked",
});
Object.assign(I18N.ja, {
  "td_rv.reject": "却下", "td_rv.rejecttip": "理由を選んでこのリールを却下（R）", "td_rv.why": "却下する理由は？",
  "td_rv.r.weak-hook": "つかみが弱い", "td_rv.r.wrong-clip": "クリップが合わない", "td_rv.r.repeats": "ほかのリールと重なる", "td_rv.r.note": "メモのみ",
  "td_rv.note": "メモ（任意）", "td_rv.go": "却下する", "td_rv.cancel": "やめる", "td_rv.pick": "理由を選ぶか、メモを書いてください。",
  "td_rv.done": "却下しました（{r}）。理由はリールと一緒に記録しました。", "td_rv.key": "R 却下",
  "td_rv.sum": "却下した理由（30日）", "td_rv.sumnone": "この30日に却下したリールはありません。",
  "td_rv.auto": "自動で作成", "td_rv.autotip": "新しい素材から、スタジオが自動で作ったリールです。",
  "td_rv.whyh": "この見た目の理由", "td_rv.random": "見た目はランダムに選ばれました。",
  "w_d.h": "リールが同じ言葉をくり返している話題", "w_d.hint": "承認済みの文が少ない、または一文あたりの使用回数が多い話題です。「文を提案」はまずここを狙います。", "w_d.row": "{t}：見出し{h}・文{l}、平均{p}回ずつ使用", "w_d.none": "どの話題も文が足りています。",
  "w_d.t.work": "仕事", "w_d.t.view": "景色", "w_d.t.fire": "火と食事", "w_d.t.car": "車", "w_d.t.field": "フィールド", "w_d.t.warm": "暖かさ", "w_d.t.night": "夜", "w_d.t.loud": "音", "w_d.t.people": "人", "w_d.t.autumn": "秋", "w_d.t.sleep": "眠り",
  "td_kind.h": "リールの種類", "td_kind.fb": "素材に合わず通常に戻した部分：{p}", "td_kind.left": "合う承認済みの文がなく、{n}か所のテロップを空けました",
  "td_kind.p.format": "形式", "td_kind.p.sound": "音", "td_kind.p.cut": "尺", "td_kind.p.text": "文字",
  "td_cut.h": "編集のしかた", "td_cut.calm": "ゆったり", "td_cut.steady": "ふつうのテンポ", "td_cut.lively": "テンポよく",
  "td_cut.build": "だんだん短いカットに", "td_cut.settle": "速いカットから長いカットへ", "td_cut.pulse": "短いカットと長いカットを交互に", "td_cut.even": "一定のテンポ",
  "td_cut.t.reverse": "逆再生1カット", "td_cut.t.slow": "スローモーション1カット", "td_cut.t.fast": "早送り1カット", "td_cut.t.punch": "ズームイン1カット",
  "td_cut.t.reverses": "逆再生{n}カット", "td_cut.t.slows": "スローモーション{n}カット", "td_cut.t.fasts": "早送り{n}カット", "td_cut.t.punchs": "ズームイン{n}カット",
  "td_cut.t.ramp": "スローに変わる1カット", "td_cut.t.ramps": "スローに変わる{n}カット",
  "td_cut.shots": "{n}カット", "td_cut.moments": "{n}カットは動画の途中の場面",
  "td_ed.random": "新しいリールはこれらをランダムに選び、直近のリールと重なりにくくしています。ここで変えたら「保存して書き出す」で反映されます。",
  "td_ed.steer": "この見た目の理由：{w} ここで変えたら「保存して書き出す」で反映されます。",
  "td_f.new": "新着", "td_f.newsince": "{d}以降の新着 {n}点", "td_f.navnew": "前回「素材」を開いてから新しく{n}点入りました",
  "td_ph.out": "{d}に投稿", "td_ph.views": "再生{n}", "td_ph.booked": "{d}に予約", "td_ph.next": "次のストーリーズ {d}", "td_ph.nonext": "予約中のストーリーズはありません",
});
const TD_REASONS = ["weak-hook", "wrong-clip", "repeats", "wrong-words"];  // server/trust.mjs REJECT_REASONS, py/studio/review_actions.py REASONS
var tdRej = { slug: "", reason: "", note: "", busy: false };  // var, not let: a render can run before this line on a slow start
var tdReasons = null;
const tdMade = (slug) => overview?.reels?.find((r) => r.slug === slug)?.made || null;
/* The steer's own words in the page's language; a look drawn at random says so; no made data, nothing (older reels). */
function tdWhy(made) {
  if (!made) return "";
  const w = lang === "ja" ? made.whyJa || made.why : made.why || made.whyJa;
  return w || (made.mode === "random" ? tr("td_rv.random") : "");
}
/* 7 Dec 2026: how the reel was cut (py/studio/arcs.py): "Calm · shots get shorter · 1 reversed shot". */
function tdCut(made) {
  const c = made?.cut; if (!c?.mood) return "";
  const n = {}; for (const t of c.treat || []) n[t] = (n[t] || 0) + 1;
  return [tr(`td_cut.${c.mood}`), c.shots ? tr("td_cut.shots", { n: c.shots }) : "", c.arc ? tr(`td_cut.${c.arc}`) : "",
    ...Object.entries(n).map(([t, k]) => tr(`td_cut.t.${t}${k > 1 ? "s" : ""}`, { n: k })),
    c.moments ? tr("td_cut.moments", { n: c.moments }) : ""].filter(Boolean).join(" · ");
}
/* 7 Dec 2026: what kind of reel it was drawn as (py/studio/premise.py), what its footage could not carry, and line
   places left empty because no approved line suited the shots under them. */
function tdKind(made) {
  const k = made?.kind; if (!k && !made?.leftOut) return "";
  const parts = (k?.fellBack || []).map((p) => tr(`td_kind.p.${p}`)).join(lang === "ja" ? "・" : ", ");
  return [k?.video ? (lang === "ja" ? k.video.ja : k.video.en) : "", k ? (lang === "ja" ? k.wordsJa || k.words : k.words) : "", parts ? tr("td_kind.fb", { p: parts }) : "",
    made.leftOut ? tr("td_kind.left", { n: made.leftOut }) : ""].filter(Boolean).join(" · ");
}
function tdWhyChip(slug) {
  const made = tdMade(slug), w = tdWhy(made), cut = tdCut(made), kind = tdKind(made);
  return (w ? `<p class="td-why">${ico("flow", "sm")}<b>${esc(tr("td_rv.whyh"))}</b><span>${esc(w)}</span></p>` : "")
    + (kind ? `<p class="td-why" data-tdkind="1" title="${esc((made.kind?.fellBackWhy || []).join(" · "))}">${ico("layers", "sm")}<b>${esc(tr("td_kind.h"))}</b><span>${esc(kind)}</span></p>` : "")
    + (cut ? `<p class="td-why" data-tdcut="1">${ico("film", "sm")}<b>${esc(tr("td_cut.h"))}</b><span>${esc(cut)}</span></p>` : "");
}
const tdAutoTag = (r) => r?.made?.by === "auto" ? `<span class="tag td-auto" title="${esc(tr("td_rv.autotip"))}">${ico("loop", "sm")}${esc(tr("td_rv.auto"))}</span>` : "";
const tdAutoQ = (r) => r?.made?.by === "auto" ? `<i class="rvq-f td-autoq" title="${esc(tr("td_rv.auto"))}">${ico("loop", "sm")}</i>` : "";
/* Reject: a button beside Approve; open, three one-tap reasons, an optional note, and Reject. */
function tdRejHtml(r) {
  if (r.status !== "rendered") return "";
  const open = tdRej.slug === r.slug, off = revBusy || tdRej.busy ? "disabled" : "";
  const btn = `<button type="button" class="td-rejbtn" data-tdrej="${esc(r.slug)}" aria-expanded="${open}" title="${esc(tr("td_rv.rejecttip"))}" ${off} data-kind="drop">${ico("x", "sm")}${esc(tr("td_rv.reject"))}</button>`;
  if (!open) return btn;
  return btn + `<div class="td-rej" role="group" aria-label="${esc(tr("td_rv.why"))}"><span class="meta">${esc(tr("td_rv.why"))}</span>
    ${TD_REASONS.map((k) => `<button type="button" class="td-r${tdRej.reason === k ? " on" : ""}" data-tdreason="${k}" aria-pressed="${tdRej.reason === k}">${esc(tr("td_rv.r." + k))}</button>`).join("")}
    <input type="text" data-tdrejnote="1" maxlength="500" placeholder="${esc(tr("td_rv.note"))}" aria-label="${esc(tr("td_rv.note"))}" value="${esc(tdRej.note)}">
    <div class="td-rejacts"><button type="button" class="td-go" data-tdrejgo="${esc(r.slug)}" ${off} data-kind="drop">${ico("x", "sm")}${esc(tr("td_rv.go"))}</button><button type="button" data-tdrejno="1" data-kind="quiet">${esc(tr("td_rv.cancel"))}</button></div></div>`;
}
function tdLoadReasons() {
  tdReasons = "loading";
  api("/api/review/reasons?days=30").then((v) => { tdReasons = v; }).catch(() => { tdReasons = { error: true }; })
    .finally(() => { if (page === "review" && atHome()) renderHome(true); });
}
/* Check data in the review queue itself: why reels went back lately (Results can show the same, GET /api/review/reasons). */
function tdRvSum() {
  if (tdReasons === null) tdLoadReasons();
  const v = tdReasons && typeof tdReasons === "object" && !tdReasons.error ? tdReasons : null;
  if (!v) return "";
  if (!v.total) return `<p class="meta td-sum">${esc(tr("td_rv.sumnone"))}</p>`;
  const parts = [...TD_REASONS, "note"].filter((k) => v.by?.[k]).map((k) => `${esc(tr(k === "note" ? "td_rv.r.note" : "td_rv.r." + k))} <b>${v.by[k]}</b>`);
  return `<p class="meta td-sum"><b>${esc(tr("td_rv.sum"))}</b><br>${parts.join(" · ")}</p>`;
}
async function tdSendBack(slug) {
  const r = overview.reels.find((x) => x.slug === slug);
  const note = String(document.querySelector("[data-tdrejnote]")?.value ?? tdRej.note).trim();
  if (!tdRej.reason && !note) { toast(`${ico("alert", "sm")} ${esc(tr("td_rv.pick"))}`, 4000); return; }
  tdRej.busy = true; tdRej.note = note; renderHome(true);
  try {
    await post("/api/reject", { slug: "story-" + slug, note, ...(tdRej.reason ? { reason: tdRej.reason } : {}), ...(r?.look ? { look: r.look } : {}) });
    toast(`${ico("check", "sm")} ${esc(tr("td_rv.done", { r: tdRej.reason ? tr("td_rv.r." + tdRej.reason) : note }))}`, 5000);
  } catch (err) { tdRej.busy = false; toast(`${ico("alert", "sm")} ${esc(err.message.trim().split("\n").pop())}`, 8000); renderHome(true); return; }
  tdRej = { slug: "", reason: "", note: "", busy: false }; tdReasons = null;
  delete revCache[slug]; if (revPlay === slug) revPlay = "";
  await loadOverview(); renderHome(true);
}
/* Brings the Reject form that just opened onto the screen. On a phone the bar sticks to the bottom once its card fills
   the screen, so the card is scrolled; on wider screens the form is an ordinary row and is scrolled to itself. */
function tdRejShow() {
  const bar = document.querySelector(".rvacts");
  if (bar && getComputedStyle(bar).position !== "sticky") bar.querySelector(".td-rej")?.scrollIntoView({ block: "nearest" });
  else if (bar?.getBoundingClientRect().bottom > $("#home").getBoundingClientRect().bottom) bar.closest(".rvfocus").scrollIntoView();
  document.querySelector("[data-tdreason]")?.focus({ preventScroll: true });
}
document.addEventListener("click", (e) => {
  const open = e.target.closest?.("[data-tdrej]"), why = e.target.closest?.("[data-tdreason]"), go = e.target.closest?.("[data-tdrejgo]"), no = e.target.closest?.("[data-tdrejno]");
  if (!open && !why && !go && !no) return;
  const note = document.querySelector("[data-tdrejnote]"); if (note) tdRej.note = note.value;
  if (open) { const s = open.dataset.tdrej; tdRej = tdRej.slug === s ? { slug: "", reason: "", note: "", busy: false } : { slug: s, reason: "", note: "", busy: false }; renderHome(true); if (tdRej.slug) tdRejShow(); }
  else if (why) { tdRej.reason = tdRej.reason === why.dataset.tdreason ? "" : why.dataset.tdreason; renderHome(true); document.querySelector(`[data-tdreason="${why.dataset.tdreason}"]`)?.focus(); }
  else if (go) tdSendBack(go.dataset.tdrejgo);
  else { tdRej = { slug: "", reason: "", note: "", busy: false }; renderHome(true); }
});
document.addEventListener("input", (e) => { if (e.target.matches?.("[data-tdrejnote]")) tdRej.note = e.target.value; });
document.addEventListener("keydown", (e) => {
  if (!e.target.matches?.("[data-tdrejnote]")) return;
  if (e.key === "Enter") { e.preventDefault(); document.querySelector("[data-tdrejgo]")?.click(); }
  else if (e.key === "Escape") { e.preventDefault(); document.querySelector("[data-tdrejno]")?.click(); }
});
/* Editor › Properties: the note under Type, colours and motion says why this reel looks the way it does when the
   studio recorded it (made.steer); older reels keep the plain "drawn at random" line. */
function tdDressNote() { const w = tdWhy(tdMade(reel?.slug)); return `<p class="note">${esc(w ? tr("td_ed.steer", { w }) : tr("td_ed.random"))}</p>`; }
/* Footage: what came in since the last visit. Catalog ids only grow, so the newest ids (overview.library.recentIds) and
   the top id seen at the last visit (this browser) say how many are new, with no extra request. */
var tdFoot = { base: null, baseAt: null, inside: false };
function tdSeen() { try { return JSON.parse(localStorage.getItem("td.foot.seen") || "null"); } catch { return null; } }
const tdTopId = () => overview?.library?.recentIds?.[0] ?? null;
const tdNewCount = (since) => (since == null ? 0 : (overview?.library?.recentIds || []).filter((i) => i > since).length);
const tdNewLabel = (n) => (n >= 300 ? "300+" : String(n));
function tdFootVisit() {
  if (tdFoot.inside) return;
  const top = tdTopId(); if (top == null) return;  // the overview is not in yet: the next paint tries again
  tdFoot.inside = true;
  const seen = tdSeen();
  tdFoot.base = seen ? seen.id : top; tdFoot.baseAt = seen ? seen.at : Date.now();  // a first visit: nothing counts as new
  try { localStorage.setItem("td.foot.seen", JSON.stringify({ id: top, at: Date.now() })); } catch { /* private window: this visit only */ }
  tdNavPaint();
}
const tdDay = (ms) => new Date(ms || Date.now()).toLocaleDateString(lang === "ja" ? "ja-JP" : "en-GB", { day: "numeric", month: "short" });
function tdLibNew() {
  if (tdFoot.base == null) return "";
  const n = tdNewCount(tdFoot.base);
  return n ? ` · <em class="td-new">${esc(tr("td_f.newsince", { n: tdNewLabel(n), d: tdDay(tdFoot.baseAt) }))}</em>` : "";
}
/* The nav: a count on Footage when clips came in since the last visit; at phone width (≤420 px, CSS .td-*) the nav is
   icons only, so each button keeps its name (and counts) as its accessible name and tooltip. */
function tdNavPaint() {
  if (!tdFoot) return;  // painted before this block ran (start-up): the next paint fills it
  if (page !== "footage") tdFoot.inside = false;
  const fb = document.querySelector('.topnav [data-sec="footage"]');
  if (fb) {
    const seen = tdSeen(), n = page === "footage" || !seen ? 0 : tdNewCount(seen.id);
    let c = fb.querySelector(".td-navnew");
    if (n > 0) { if (!c) { c = document.createElement("span"); c.className = "chip td-navnew"; fb.appendChild(c); } c.textContent = tdNewLabel(n); c.title = tr("td_f.navnew", { n: tdNewLabel(n) }); }
    else c?.remove();
  }
  document.querySelectorAll(".topnav [data-page]").forEach((b) => {
    const label = b.querySelector("[data-t]")?.textContent?.trim(); if (!label) return;
    const extra = [...b.querySelectorAll(".chip:not([hidden])")].map((c) => c.title || c.textContent).filter(Boolean);
    const name = [label, ...extra].join(", ");
    if (b.getAttribute("aria-label") !== name) b.setAttribute("aria-label", name);
    if (b.title !== label) b.title = label;
  });
}
/* Photo posts: when each set went out (and its views) or is booked, and the next booked Story, in the audience's zone. */
const tdPhWall = (iso) => wallOf(Date.parse(iso));
const tdPhWhen = (iso) => { const w = tdPhWall(iso); return `${shortDay(w.slice(0, 10))} ${w.slice(11, 16)}`; };
function tdPhOut(x) {
  if (x.storyPosted) {
    const v = x.storyResult?.views;
    return `<span class="td-phout">${esc(tr("td_ph.out", { d: shortDay(tdPhWall(x.storyPosted.at).slice(0, 10)) }))}${v != null ? ` · ${esc(tr("td_ph.views", { n: Number(v).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB") }))}` : ""}</span>`;
  }
  return x.storyQueued ? `<span class="td-phout td-phbooked">${esc(tr("td_ph.booked", { d: tdPhWhen(x.storyQueued.at) }))}</span>` : "";
}
function tdPhNext(sets) {
  const q = (sets || []).filter((x) => x.storyQueued && !x.storyPosted).map((x) => x.storyQueued.at).sort((a, b) => Date.parse(a) - Date.parse(b))[0];
  return `<span class="meta td-phnext">${ico("cal", "sm")} ${esc(q ? tr("td_ph.next", { d: tdPhWhen(q) }) : tr("td_ph.nonext"))}</span>`;
}
/* ===== end Track D block ===== */
/* The queue scrolls by itself (never the page) to keep the reel in focus in view. */
function rvqInView() {
  const q = document.querySelector(".rvq-list"), on = q?.querySelector(".rvq.sel")?.parentElement; if (!on) return;
  if (on.offsetTop < q.scrollTop || on.offsetTop + on.offsetHeight > q.scrollTop + q.clientHeight) q.scrollTop = on.offsetTop - (q.clientHeight - on.offsetHeight) / 2;
}
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-rvq]"); if (!b) return; revFocus = b.dataset.rvq; revPlay = ""; renderHome(true); });
document.addEventListener("change", async (e) => {
  const c = e.target.closest?.("[data-consentall]");
  if (!c) return;
  try {
    wsView = await post("/api/workspaces/edit", { id: wsView?.running || "main", consentAll: c.checked });
    toast(`${ico("check", "sm")} ${tr(c.checked ? "rv.consentall.on" : "rv.consentall.off")}`, 5000);
  } catch (err) { c.checked = !c.checked; toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000); }
  renderHome(true);
});
document.addEventListener("click", async (e) => {
  const pl = e.target.closest("[data-revplay]");
  if (pl) { revPlay = pl.dataset.revplay; renderHome(true); return; }
  const ok = e.target.closest("[data-revok]");
  if (!ok) return;
  const slug = ok.dataset.revok, r = overview.reels.find((x) => x.slug === slug);
  const seen = r && rrSeen(r);  // read at the press: the page is drawn again below, maybe with a newer version
  // faces -1: never counted (said nothing, "faces in -1 clip"); the approve still records consent below, as the server asks
  if (r?.faces > 0 && !r.consent && !r.blurFaces && !consentAll() && !(await askYes(tr("rv.consentask", { n: r.faces })))) return;
  const pic = alivePic();  // the picture that flies to Post, read before the page goes on to the next video
  revBusy = slug; renderHome(true);
  try {
    if (r?.faces > 0 && !r.consent && !r.blurFaces) await post("/api/consent", { slug: "story-" + slug });
    // Its booking holds the old video: the swap goes with the yes, as the button says.
    const swap = rrAsksSwap(r);
    const sent = swap ? await post("/api/reels/approve", { slugs: [slug], ...(ok.dataset.words ? { words: [slug] } : {}), seen: { [slug]: seen } })
      : await post("/api/approve", { slug: "story-" + slug, ...(ok.dataset.words ? { wordsChecked: true } : {}), ...(r ? { seen } : {}) });
    delete rvWords[slug]; aliveFly(pic, "post");
    if (r) { r.status = "approved"; revBusy = ""; if (revPlay === slug) revPlay = ""; renderHome(true); }  // on to the next reel now: reading the whole list again took three seconds, and Approve seemed to do nothing
    // Nothing can book it (no network ready): it is approved and kept; the first time, ask where it should go (BL-132).
    if (swap && (rrSwaps(r) || sent?.swapError || sent?.swaps?.length || sent?.byHand?.length || sent?.tooLate?.length)) { toast(`${ico("check", "sm")} ${esc(tr("rr.yes", { s: reelName(slug) }))}`, 4000); rrSwapped(slug, sent); }
    else if (!rvKept(slug)) toast(`${ico("check", "sm")} ${tr("rv.done", { s: esc(reelName(slug)) })}`, 4000);
  } catch (err) {
    // Words over the wrong picture (server/trust.mjs wordsRefusal): the reel stays here with the place named and two ways on.
    if (/wrong picture/.test(err.raw || err.message)) rvWords[slug] = err.message; else toast(`${ico("alert", "sm")} ${esc(err.message)}`, 8000);
  }
  revBusy = ""; delete revCache[slug]; if (revPlay === slug) revPlay = "";
  await loadOverview(); renderHome(true);
  if (rvAsk) requestAnimationFrame(() => { const a = document.querySelector("#home .rv-ask"); a?.scrollIntoView({ block: "start", behavior: moCalm() ? "auto" : "smooth" }); a?.focus({ preventScroll: true }); });
});
/** After an approval: true when no network can book it. Then it asks where it should go, or says that it is kept. */
function rvKept(slug) {
  const w = rvWhere();
  if (w && !w.ready.length) { if (rvNotNow()) toast(`${ico("check", "sm")} ${esc(tr("rv.done.kept", { s: reelName(slug) }))}`, 6000); else rvAsk = { slug }; }
  return !!w && !w.ready.length;
}
function renderIdeas() {
  if (researchView === null) { researchView = undefined; loadResearch(); }
  const left = researchView?.credits?.remaining, spentOut = !!researchView?.ready && left != null && Number(left) <= 0;
  const ready = researchView?.ready && !spentOut;  // 15 Dec 2026: "Research is ready. 0 credits left" with the button on
  const tool = IDEA_TOOLS.find((t) => t[0] === ideaTab) || IDEA_TOOLS[0];
  const [k, icon, title] = tool;
  const hue = { own: 90, ideas: 45, events: 200, "site-check": 145, page: 265, links: 15, website: 160 };
  const busy = ideasBusy[k], res = ideasRes[k], can = (t) => ready || (["links", "own"].includes(t) && !!researchView);  // checking links and your own footage need no credits
  const LOOK = IDEA_TOOLS.filter((t) => !IDEA_OWN[t[0]]), own = IDEA_TOOLS.filter((t) => IDEA_OWN[t[0]]);
  const waited = busy ? Math.round((Date.now() - (ideaStarted[k] || Date.now())) / 1000) : 0;
  $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.posting"), "#/posting"], [tr("nav.ideas")])}<span class="meta">${esc(spentOut ? "" : lang === "ja" && researchView?.ready && researchView?.credits?.remaining != null ? tr("d_id.ready", { n: Math.max(0, Number(researchView.credits.remaining)).toLocaleString("ja-JP") }) : (researchView?.summary || "").replace(/Firecrawl credits/, tr("idea.credits")))}</span></div>
    <p class="intro">${trA("idea.intro")}</p>
    ${spentOut && !IDEA_OWN[k] ? `<div class="helpnote">${ico("clock", "sm")}<div><b>${esc(tr("t43_credits"))}</b><p class="meta">${esc(creditsBack(researchView.credits.periodEnd))}</p></div></div>` : ""}
    ${researchView && !ready && !spentOut && !IDEA_OWN[k] ? `<div class="helpnote">${ico("shield", "sm")}<div><b>${tr("idea.nokey")}</b><p class="meta">${tr("idea.nokeyhint")}</p></div><a class="btn primary" href="#/keys/keys" data-kind="open">${tr("sub.keys")}</a></div>` : ""}
    <nav class="itabs" role="tablist"><a role="tab" href="#/ideas/${IDEA_OWN[k] ? LOOK[0][0] : k}" class="${IDEA_OWN[k] ? "" : "on"}" aria-selected="${!IDEA_OWN[k]}"><span>${esc(tr("jn_l.lookup"))}</span></a>${own.map(([t, , ti]) => `<a role="tab" href="#/ideas/${t}" class="${t === k ? "on" : ""}" aria-selected="${t === k}"><span>${tr(ti)}</span></a>`).join("")}</nav>
    ${IDEA_OWN[k] ? IDEA_OWN[k]() : `<ul class="jl-cards">${LOOK.map(([t, ic, ti, hi]) => `<li class="jl-card${t === k && (busy || res) ? " on" : ""}" id="look-${t}">
        <h2><a href="#/ideas/${t}">${ico(ic)}${tr(ti)}</a>${ideasRes[t] && !ideasRes[t].error ? `<span class="okline">${ico("check", "sm")}</span>` : ""}</h2><p>${trA(hi)}</p>
        ${t === "page" ? `<input id="ideaUrl" type="url" placeholder="https://…" aria-label="${esc(tr("idea.urllabel"))}" value="${esc(ideasRes.page?.url || "")}">` : ""}
        <button data-idea="${t}" ${!can(t) || ideasBusy[t] ? "disabled" : ""} data-kind="ai">${ideasBusy[t] ? `<span class="spin sm"></span>${tr("idea.working")}` : `${ico("search", "sm")}${tr(ideasRes[t] ? "idea.again" : "idea.run")}`}</button></li>`).join("")}</ul>
    ${!busy && !res ? "" : `<section class="rtool ion" id="tool-${k}">
      <div class="rtool-head">${kTile({ icon, hue: hue[k] })}<div><h2>${tr(title)}</h2></div></div>
      <div class="toolout" aria-live="polite">${busy
        ? `<div class="loading-block" role="status"><span class="spin"></span><span>${tr("idea.busy", { s: waited })}</span></div><div class="skel"><i></i><i></i><i></i></div>`
        : ideaResult(k, res)}</div>
    </section>`}`}`;
}
Object.assign(I18N.en, { "idea.own": "Your own footage", "idea.ownhint": "This week in an earlier year, and good shots never posted. Free.", "idea.ownlead": "From your library and what viewers have seen.", "idea.ownnone": "Nothing yet: no footage from this week in an earlier year, and no good shot left unposted." });
Object.assign(I18N.ja, { "idea.own": "自分の素材から", "idea.ownhint": "何年か前の今週の映像と、まだ投稿していないきれいな素材。無料です。", "idea.ownlead": "素材と、これまでの投稿から選びました。", "idea.ownnone": "まだありません。以前の今週に撮った素材も、未投稿のきれいな素材も見つかりませんでした。" });
let ideaTick = null;
document.addEventListener("click", async (e) => {
  const b = e.target.closest?.("[data-idea]"); if (!b) return;
  const k = b.dataset.idea, body = { ...(k === "own" ? { own: true } : {}), ...(k === "page" ? { url: ($("#ideaUrl")?.value || "").trim() } : {}), ...(ideasRes[k]?.cached ? { fresh: true } : {}) };
  if (k === "page" && !/^https?:\/\//.test(body.url)) { toast(`${ico("alert", "sm")} ${tr("idea.needurl")}`, 4000); return; }
  ideasBusy[k] = true; ideaStarted[k] = Date.now(); ideaTab = k; window.history.replaceState(null, "", "#/ideas/" + k); renderHome(true);
  clearInterval(ideaTick); ideaTick = setInterval(() => { if (page === "ideas" && Object.values(ideasBusy).some(Boolean)) renderHome(true); else clearInterval(ideaTick); }, 1000);
  try { ideasRes[k] = { ...(await post("/api/research/" + (k === "own" ? "ideas" : k), body)), url: body.url }; toast(`${ico("check", "sm")} ${tr("idea.done", { t: tr(IDEA_TOOLS.find((t) => t[0] === k)[2]) })}`, 3500); }
  catch (err) { ideasRes[k] = { error: err.message.replace(/^\w*Error: /, "") }; }
  ideasBusy[k] = false; renderHome(true); loadResearch();
});
/* ---------- Reply to these today (BL-100): Post › Comments › Find people. Recent Japanese Bluesky posts in the project's
   topics worth a real reply by hand, and accounts worth following (GET /api/engage/bluesky, py/studio/engage.py,
   cached an hour). Read-only: the owner opens each post on Bluesky and answers there; the studio never posts, likes
   or follows. Prefix bsr-. ---------- */
let bsrView = null, bsrBusy = false;
async function bsrLoad(fresh = false) {
  if (bsrBusy) return;
  bsrBusy = true; if (page === "comments") renderHome(true);
  try {
    const r = await fetch("/api/engage/bluesky" + (fresh ? "?fresh=1" : ""));
    const j = await r.json().catch(() => ({}));
    bsrView = r.ok ? j : { error: plainError(j.error, r.status), code: j.code || "error" };
  } catch (err) { bsrView = { error: plainError(err.message), code: "offline" }; }
  bsrBusy = false; if (page === "comments") renderHome(true);
}
const bsrNum = (n) => Number(n || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
function bsrHtml() {
  if (bsrView === null && !bsrBusy) setTimeout(() => bsrLoad(false), 0);
  const v = bsrView, busy = bsrBusy || bsrView === null;
  const again = `<button data-bsr="fresh" ${busy ? "disabled" : ""} data-kind="bring">${ico("refresh", "sm")}${tr("bsr.refresh")}</button>`;
  if (v && !busy && (v.code === "connect" || (!v.error && !v.posts?.length && !v.follow?.length))) return peopleEmptyHtml("find", v.code === "connect", v.code === "connect" ? "" : again);
  const head = `<div class="rtool-head">${kTile({ icon: "chat", hue: 210 })}<div><h2>${tr("bsr.title")}${why("bsr.advice")}</h2></div>
    <button data-bsr="fresh" ${busy ? "disabled" : ""} data-kind="bring">${busy ? `<span class="spin sm"></span>${tr("bsr.reading")}` : `${ico("refresh", "sm")}${tr("bsr.refresh")}`}</button></div>`;
  let body;
  if (busy && !v?.posts) body = `<div class="loading-block" role="status"><span class="spin"></span><span>${tr("bsr.reading")}</span></div><div class="skel"><i></i><i></i><i></i></div>`;
  else if (v.error) body = v.code === "connect"
    ? `<div class="helpnote">${ico("user", "sm")}<div><b>${tr("bsr.connect")}</b><p class="meta">${esc(v.error)}</p></div><a class="btn primary" href="#/accounts" data-kind="open">${tr("bsr.accounts")}</a></div>`
    : `<div class="accerr" role="alert">${ico("alert", "sm")}<div><b>${tr("bsr.fail")}</b><span>${esc(v.error)}</span></div></div>`;
  else {
    const posts = v.posts || [], follow = v.follow || [];
    body = `<p class="meta bsr-meta">${tr("bsr.meta", { n: posts.length, s: bsrNum(v.seen), t: v.searched || 0, a: ago(v.generatedAt) })}${v.stale ? ` <span class="chip warn">${ico("alert", "sm")}${tr("bsr.stale")}</span>` : ""}</p>`
      + (posts.length ? `<ol class="bsr-list">${posts.map((p) => `<li class="bsr-post">
          <div class="bsr-who"><b>@${esc(p.handle)}</b>${p.name ? `<span class="meta bsr-one">${esc(p.name)}</span>` : ""}${p.followers != null ? `<span class="chip">${tr("bsr.followers", { n: bsrNum(p.followers) })}</span>` : ""}</div>
          <p class="bsr-text" lang="ja">${esc(p.text)}</p>
          <div class="bsr-foot"><span class="meta">${esc(ago(p.at))} · ${tr("bsr.counts", { l: p.likes || 0, r: p.replies || 0 })} · ${esc((p.topics || []).join(" · "))}</span>
            <a class="btn" href="${escUrl(p.url)}" target="_blank" rel="noopener" data-kind="open">${ico("link", "sm")}${tr("bsr.open")}</a></div></li>`).join("")}</ol>`
        : `<div class="iempty"><p>${tr("bsr.none")}</p></div>`)
      + (follow.length ? `<h3 class="ih">${ico("users", "sm")} ${tr("bsr.follow")}</h3><div class="bsr-follow">${follow.map((a) => `<a class="bsr-acct" href="${escUrl(a.url)}" target="_blank" rel="noopener"><b>@${esc(a.handle)}</b><span class="meta">${tr("bsr.followers", { n: bsrNum(a.followers) })} · ${tr("bsr.posts", { n: a.posts })}</span>${a.about ? `<span class="meta bsr-one" lang="ja">${esc(a.about)}</span>` : ""}</a>`).join("")}</div>` : "")
      + `${why("bsr.readonly")}`;
  }
  return `<section class="rtool ion" id="tool-bluesky">${head}<div class="toolout" aria-live="polite">${body}</div></section>`;
}
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-bsr]")) bsrLoad(true); });

