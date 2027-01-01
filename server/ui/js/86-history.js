/* ---------- History, By type and the calls as pictures (docs/room.md, "A colour means one thing") ----------
   The owner, 1 Jan 2027: "make sure you enhance fully and thoroughly all other pages too". Everything the studio did was a
   table of jobs: now each video stands there once, with its picture and what was done to it, and the jobs without a video stand
   together by their kind. A press opens what happened, step by step. Looks css/56-drawn.css, words hx.*. */
Object.assign(I18N.en, {
  "hx.quiet": "Quiet checks", "hx.quietwhy": "Every half hour the studio looks for new footage and checks that what went out is still there. They stay in one row while all is well; a failed one is always shown by itself.",
  "hx.unfold": "Show each quiet check", "hx.fold": "Fold the quiet checks",
  "hx.fail": "{n} failed", "hx.fail0": "All went well", "hx.only": "Only {k}", "hx.runs": "{n} times", "hx.done": "Went well", "hx.booked": "Booked for {t}", "hx.bad": "Failed", "hx.stop": "Stopped",
  "hx.gone": "This clip is no longer in the library", "hx.goneall": "These clips are no longer in the library", "hx.lines": "What the render said", "hx.longest": "The longest bar is the slowest step.", "hx.nolines": "No lines were kept.",
  "hx.fits": "The bar under a shot shows how well it fits what was looked for, next to the best fits there are. Shots chosen by hand have no bar.", "hx.openvid": "Open the video",
  "hx.type.kept": "Watched longest", "hx.type.n": "{n} out", "hx.type.none": "nothing out yet", "hx.type.forms": "Made in different ways",
  "hx.calls.each": "Each square is one call, newest on the right.", "hx.calls.slow": "The taller, the longer it took.", "hx.calls.pick": "Press a square to read it.",
});
Object.assign(I18N.ja, {
  "hx.quiet": "いつもの確認", "hx.quietwhy": "30分ごとに、新しい素材と、公開した動画が残っているかを確かめています。問題がなければ1行にまとめ、失敗したものだけを別に出します。",
  "hx.unfold": "確認を1件ずつ表示", "hx.fold": "確認をまとめる",
  "hx.fail": "失敗 {n}件", "hx.fail0": "すべて正常", "hx.only": "{k}だけ", "hx.runs": "{n}回", "hx.done": "成功", "hx.booked": "{t}に予約", "hx.bad": "失敗", "hx.stop": "中止",
  "hx.gone": "この素材は、もうライブラリにありません", "hx.goneall": "これらの素材は、もうライブラリにありません", "hx.lines": "書き出しの記録", "hx.longest": "いちばん長い棒が、いちばん時間のかかった作業です。", "hx.nolines": "記録は残っていません。",
  "hx.fits": "カットの下の棒は、探した内容にどれだけ合っているかを、いちばん合うものと比べて表します。手で選んだカットに棒はありません。", "hx.openvid": "動画を開く",
  "hx.type.kept": "いちばん長く見られた", "hx.type.n": "{n}本公開", "hx.type.none": "まだ公開なし", "hx.type.forms": "作り方の違い",
  "hx.calls.each": "四角1つが1回の呼び出しです。右端が最新です。", "hx.calls.slow": "高いほど時間がかかっています。", "hx.calls.pick": "四角を押すと内容が出ます。",
});

/* ---- One window for the details of a picture ---- */
let hxBack = "";  // what to give the focus back to: the page may have been drawn again meanwhile
function hxOpen(title, body, { cls = "", back = "", say = "" } = {}) {
  document.getElementById("hxBox")?.remove(); hxBack = back;
  document.body.insertAdjacentHTML("beforeend", `<dialog id="hxBox" class="hx-box ${cls}" aria-labelledby="hxT"><div class="hx-bh"><h2 id="hxT">${esc(title)}</h2>${say}<button type="button" class="icon" data-hxclose="1" data-kind="quiet" autofocus aria-label="${esc(tr("src.close"))}">${ico("x", "sm")}</button></div><div class="hx-bb">${body}</div></dialog>`);
  const box = /** @type {HTMLDialogElement} */ (document.getElementById("hxBox")); box.showModal();
  box.addEventListener("close", () => { box.remove(); if (hxBack) document.querySelector(hxBack)?.focus(); });
  return box;
}
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-hxclose]") || e.target.id === "hxBox" || e.target.closest?.("#hxBox a[href^='#/']")) /** @type {any} */ (document.getElementById("hxBox"))?.close(); });
window.addEventListener("hashchange", () => /** @type {any} */ (document.getElementById("hxBox"))?.close());

/* ---- Learn › History › Everything the studio did ---- */
/** The video a job worked on, and the network when it was a post: "post-loud-1108-bluesky" is the video loud-1108. */
function hxJobOf(slug, have) {
  const s = String(slug || ""), m = /^(?:ai|ready|openings)-(.+)$/.exec(s) || /^(?:post|helper)-(.+)-([a-z]+(?:-[a-z]+)?)$/.exec(s);
  return have.has(s) ? { slug: s, net: "" } : m && have.has(m[1]) ? { slug: m[1], net: m[2] || "" } : null;
}
/** The app, the store format and the film of an app video's job: "pv-glot-it--social-9x16--ask". */
const hxApp = (slug) => { const m = /^pv-(.+?)--(.+?)(?:--(.+))?$/.exec(String(slug || "")); return m ? { name: m[1], preset: m[2] } : null; };
const hxKit = (name) => PV.view?.kits?.find((k) => k.name === name);
/** The apps' names and pictures, read once for the list of jobs. */
function hxKits() { if (PV.view || hxKits.asked) return; hxKits.asked = true; api("/api/product").then((v) => { PV.view ||= v; if (page === "log" && atHome()) renderHome(true); }, () => {}); }
const hxKitPic = (name) => { const k = hxKit(name), f = k && (k.pics?.[0]?.thumb || k.thumb || k.logo); return f ? vzImg(pvFile(k.name, f)) : ""; };
const hxEnd = (s) => (s === "done" ? "good" : s === "error" ? "bad" : "none");
/** When the post goes out that a job booked, or "" when it went out there and then. "Went well" beside a network read as "it is out". */
const hxLater = (j, v) => { const t = Date.parse(j.ended || j.started); if (j.status !== "done" || !j.net || !v) return "";
  const own = postsLog.filter((p) => p.slug === v && p.network === j.net && Date.parse(p.at) > t - 36e5).sort((a, b) => Date.parse(a.at) - Date.parse(b.at))[0];
  return own && Date.parse(own.at) > t + 36e5 ? whenText(own.at) : ""; };
const hxDid = (j, v) => { const t = hxLater(j, v); return t ? tr("hx.booked", { t }) : tr(j.status === "done" ? "hx.done" : j.status === "error" ? "hx.bad" : "hx.stop"); };
const hxDay = (iso) => (iso ? wallOf(Date.parse(iso)).slice(0, 10) : "");
const hxAt = (iso) => (iso && !isNaN(Date.parse(iso)) ? wallOf(Date.parse(iso)).slice(11, 16) : "");
/** The jobs as cards: one for each video and day, one for each kind of work and day. */
function hxCards(jobs) {
  const have = new Set(overview.reels.map((r) => r.slug)), by = new Map();
  for (const j of jobs) {
    const v = hxJobOf(j.slug, have), app = v ? null : hxApp(j.slug), day = hxDay(j.ended || j.started), quiet = !rdRoutine && logKind === "all" && !logQ && rdIsRoutine(j), k = `${day}|${v ? v.slug : app ? `app|${app.name}` : quiet ? "quiet" : `${j.kind}|${j.slug}`}`;
    const c = by.get(k) || { k, day, v: v?.slug || "", app: app?.name || "", quiet: !v && quiet, kind: j.kind, slug: j.slug, jobs: [], bad: 0 };
    if (app) hxKits();
    c.jobs.push({ ...j, net: v?.net || "" }); if (j.status === "error") c.bad++; by.set(k, c);
  }
  return [...by.values()];
}
const hxCardName = (c) => (c.v ? vxTitle(overview.reels.find((r) => r.slug === c.v) || { slug: c.v }) || reelName(c.v) : c.quiet ? tr("hx.quiet") : c.app ? hxKit(c.app)?.app || c.app.replace(/-/g, " ") : jobName(c.slug));
/** One card: the video (or the sign of the work), and each job as a small square with its sign, green or red. */
function hxCard(c, day = false) {
  const last = c.jobs[0], tone = c.bad ? "bad" : "good", name = hxCardName(c), many = c.jobs.length;
  // The oldest first, the way it happened; the same work three times is one square with a number.
  const marks = new Map(); for (const j of [...c.jobs].reverse()) { const k = `${j.kind}|${j.net}|${j.status}`; marks.set(k, { j, n: (marks.get(k)?.n || 0) + 1 }); }
  const sq = [...marks.values()].map(({ j, n }) => { const say = `${jobKind(j.kind)}${j.net ? ` · ${NET_NAME[j.net] || j.net}` : ""}: ${hxDid(j, c.v)}`;
    return `<i class="t-${hxEnd(j.status)}${hxLater(j, c.v) ? " bk" : ""}" title="${esc(say)}">${j.net ? netLogo(chOf(j.net), "sm") : ico(RD_JOB[j.kind] || "layers", "sm")}${n > 1 ? `<em>${n}</em>` : ""}${j.status === "error" ? ico("alert", "sm") : ""}</i>`; }).join("");
  const dots = `<span class="hx-runs">${[...c.jobs].reverse().slice(-40).map((j) => `<i class="t-${hxEnd(j.status)}"></i>`).join("")}</span>`;
  const sec = c.jobs.reduce((n, j) => n + (j.seconds || 0), 0);
  return `<li><button type="button" class="hx-b hx-job t-${tone}${c.v || c.app ? "" : " plain"}" data-hxjob="${esc(c.k)}" data-kind="open" aria-haspopup="dialog">
    <span class="hx-jp" aria-hidden="true">${c.v ? vzImg(shCover(c.v, 160)) : c.app && hxKitPic(c.app) || ico(c.quiet ? "refresh" : RD_JOB[c.kind] || "layers")}${c.bad ? `<u>${ico("alert", "sm")}</u>` : ""}</span>
    <span class="hx-js"><b${c.v ? ' lang="ja"' : ""}>${esc(name)}</b><span class="hx-jm">${c.v ? sq : dots}</span><small>${esc(`${day ? `${shortDay(c.day, true).replace(/,? ?\d{4}$/, "")}, ` : ""}${hxAt(last.ended)}`)} · ${esc(many > 1 && !c.v ? tr("hx.runs", { n: many }) : sec ? span(sec) : jobKind(c.kind))}${c.bad ? ` · <strong>${esc(tr("hx.fail", { n: c.bad }))}</strong>` : ""}</small></span></button></li>`;
}
/** The page under the day strip: cards of one day under its date. */
function hxActivity(jobs, pager, PAGE) {
  const cards = hxCards(jobs); hxActivity.cards = cards;
  const at = cards.length, foot = pager(at), here = cards.slice(logPage * PAGE, logPage * PAGE + PAGE), days = [...new Set(here.map((c) => c.day))];
  return `<div class="hx-wall">${days.map((d) => { const l = here.filter((c) => c.day === d), bad = jobs.filter((j) => hxDay(j.ended || j.started) === d && j.status === "error").length, n = jobs.filter((j) => hxDay(j.ended || j.started) === d).length;
    return `<section><h3>${esc(d ? shortDay(d, true) : "–")}<small>${vzN(n)}</small>${sdSign(bad ? "bad" : "good", bad ? tr("hx.fail", { n: bad }) : tr("hx.fail0"))}</h3><ul class="hx-jobs">${l.map((c) => hxCard(c)).join("")}</ul></section>`; }).join("")}</div>${foot}`;
}
/** The window of one card: its jobs in the order they ran, each with how long it took. */
function hxJobWindow(c) {
  const list = [...c.jobs].reverse(), top = Math.max(1, ...list.map((j) => j.seconds || 0));
  const row = (j) => { const bad = j.status === "error", cause = bad ? plainFail(j.last) : "", says = String(j.last || ""), render = ["build", "remix"].includes(j.kind) && c.v;
    return `<li class="t-${hxEnd(j.status)}"><span class="hx-si" aria-hidden="true">${j.net ? netLogo(chOf(j.net)) : ico(RD_JOB[j.kind] || "layers")}</span><div><p><b>${esc(j.net ? NET_NAME[j.net] || j.net : c.app ? PV.view?.presets?.[hxApp(j.slug)?.preset || ""]?.label || jobKind(j.kind) : jobKind(j.kind))}</b>${sdSign(hxEnd(j.status), hxDid(j, c.v))}<time>${hxAt(j.ended || j.started)}</time></p>
      <span class="hx-sb"><i style="width:${Math.max(1, (100 * (j.seconds || 0)) / top).toFixed(1)}%"></i><em>${esc(span(j.seconds))}</em></span>
      ${says && !/^finished$/i.test(says) ? `<small>${esc(cause && cause !== says ? `${cause} (${says})` : says)}</small>` : ""}
      ${render ? `<details data-hxlines="${esc(c.v)}"><summary>${esc(tr("hx.lines"))}</summary><pre class="doc">…</pre></details>` : ""}</div></li>`; };
  const few = list.length > 24 ? [...list.filter((j) => j.status !== "done"), ...list.filter((j) => j.status === "done").slice(-24)] : list;
  const vid = c.app && hxKitPic(c.app) ? `<a class="hx-bp" href="#/product/${esc(c.app)}" aria-label="${esc(tr("nav.product"))}">${hxKitPic(c.app)}</a>` : c.v ? `<a class="hx-bp" href="${vzHref(c.v)}" aria-label="${esc(tr("hx.openvid"))}"${vzPlay(c.v)}>${vzImg(shCover(c.v, 480))}</a>` : "";
  hxOpen(hxCardName(c), `${vid}<div><ol class="hx-steps">${few.map(row).join("")}</ol>${c.v ? `<p class="st-acts"><a class="btn" href="${vzHref(c.v)}" data-kind="open">${ico("film", "sm")}${esc(tr("hx.openvid"))}</a></p>` : ""}</div>`, { cls: vid ? "pic" : "", back: `[data-hxjob="${CSS.escape(c.k)}"]`, say: whyText(tr(c.quiet ? "hx.quietwhy" : "hx.longest")) });
}
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-hxjob]"), c = b && hxActivity.cards?.find((x) => x.k === b.dataset.hxjob); if (c) hxJobWindow(c); });
document.addEventListener("toggle", async (e) => {
  const d = e.target, s = d.dataset?.hxlines; if (!s || !d.open || d.dataset.on) return;
  d.dataset.on = "1"; const pre = d.querySelector("pre");
  try { const r = await api("/api/log/lines?slug=" + encodeURIComponent(s)); pre.textContent = (r.lines || []).join("\n") || tr("hx.nolines"); } catch (err) { pre.textContent = err.message; }
}, true);

/* ---- Learn › History › Why each clip was picked ---- */
/** A picture that is not there yet moves; one that will not come says so. */
const hxPic = (html, reading, say = "") => (/vz-nopic/.test(html) ? (reading ? '<span class="skel hx-wait"></span>' : `<span class="hx-gone"${say ? ` title="${esc(say)}"` : ""}>${ico("image", "sm")}</span>`) : html);
const hxFit = (c) => (c?.match != null ? Math.max(4, Math.min(100, c.match * 250)) : 0);  // the best picks fit about 34%: the bar is full at 40

/* ---- Learn › By type: each kind by its best picture, with how it does on each network ---- */
function hxTypes(rows, { best, ahead }) {
  const all = rows.flatMap((r) => [r, ...(r.forms || [])]), most = (f) => Math.max(1, ...all.map((r) => r[f] || 0));
  // The bar carries its network's colour; under five videos it is striped, and says on how few it rests.
  const line = (net, v, n, top, unit = "") => `<span class="hx-tl${v == null ? " nil" : n < 5 ? " few" : ""}" style="--kc:${vzCol(net)}" title="${esc(v == null ? `${NET_NAME[net]}: ${tr("bty.none")}` : `${NET_NAME[net]}: ${tr("bty.med", { n })}${n < 5 ? ` · ${tr("bty.few", { n })}` : ""}`)}">${netLogo(net, "sm")}<i><u style="width:${v == null ? 0 : Math.max(2, (100 * v) / top).toFixed(0)}%"></u></i><b>${v == null ? "–" : vzN(v) + unit}</b></span>`;
  // A kind with no video of its own on the page (a form of explainer, an upload from elsewhere) stands as its sign, never as an empty box.
  const ph = (globalThis.PH_SETS || [])[0], pic = (t) => { const own = t === "photo" && ph?.slides?.[0] ? `<span class="vz-kpic">${vzImg(phFile(ph, ph.slides[0]))}</span>` : vzKindPic(t); return /<img/.test(own) ? own : `<span class="hx-ts">${ico(VX_ICON[t] || "film")}</span>`; };
  if (!globalThis.PH_SETS && !hxTypes.asked) { hxTypes.asked = true; loadPhotos().then(() => { if (page === "results" && atHome()) renderHome(true); }, () => {}); }
  const card = (r) => `<li class="hx-type${r.posted ? "" : " nil"}${best === r.type ? " best" : ""}"><span class="hx-tp">${pic(r.type)}${best === r.type ? `<em>${esc(tr("hx.type.kept"))}</em>` : ""}</span><div><p>${vxTag(r.type)}<small>${esc(r.posted ? tr("hx.type.n", { n: r.posted }) : tr("hx.type.none"))}</small></p>
    ${r.posted ? `${line("youtube", r.eng ?? r.views, r.engN ?? r.ytN, most("eng"))}${r.out ? "" : line("instagram", r.plays, r.igN, most("plays"))}${r.out ? "" : line("facebook", r.fb ?? null, r.fbN || 0, most("fb"))}
    <span class="hx-stay${r.kept == null ? " nil" : ""}" title="${esc(`${tr("bty.kept")}${r.kept == null ? `: ${tr("bty.none")}` : ""}`)}"><i>${ico("user", "sm")}</i><span class="vz-film"><i><u style="width:${r.kept == null ? 0 : Math.min(100, r.kept)}%"></u></i></span><b>${r.kept == null ? "–" : `${vzN(r.kept)}%`}</b></span>` : ""}${ahead(r)}</div></li>`;
  const forms = rows.flatMap((r) => (r.forms || []).map((f) => ({ ...f, of: r.type })));
  return `<ul class="hx-types">${rows.map(card).join("")}</ul>${forms.length ? `<h3 class="hx-forms">${vxTag(forms[0].of)}<span>${esc(tr("hx.type.forms"))}</span></h3><ul class="hx-types sub">${forms.map(card).join("")}</ul>` : ""}`;
}
