/* ---------- The way a video goes (docs/journey.md) ----------
   The owner, 24 Dec 2026: "lazycow studio is a mess and hard to understand what is what". The same steps had three sets of
   names (the menu, Today's loop, the Workflow map) and the one step only a person can do, Review, was a filter inside Make.
   Now there is one way, with one name for each step, everywhere: 1 Footage, 2 Make, 3 Review, 4 Post, 5 Learn.
   This file draws what is in each step: the numbers in the menu, Today's path, and the bar of the AI pages. */

/** What is in each step now: one count each, the same one the step's own page shows. */
function jnCount(step) {
  if (!overviewLoaded) return 0;
  if (step === "make") return overview.reels.filter((r) => !r.house && busyJob(r)).length;
  if (step === "review") return postsLogIn ? needsReview().length : 0;
  if (step === "post") return postsLoaded ? upcomingPosts(1e6).length : 0;
  return 0;
}
let jnWas = null;
/** The numbers in the menu (Review's own is #homeCount, painted with the list; Footage's is what came in since the last visit). */
function jnCounts() {
  const now = { make: jnCount("make"), review: jnCount("review"), post: jnCount("post") };
  for (const [step, key] of [["make", "jn_m.making"], ["post", "jn_m.booked"]]) {
    const c = document.querySelector(`.topnav [data-jc="${step}"]`); if (!c) continue;
    c.hidden = !now[step]; c.textContent = now[step] || ""; c.title = now[step] ? tr(key, { n: now[step] }) : "";
  }
  // A video that moves on is seen moving: the step it reached lights up once.
  if (jnWas && !moCalm()) for (const step of ["review", "post"]) if (now[step] > jnWas[step] && jnWas.ready) {
    const b = document.querySelector(`.topnav [data-sec="${step}"]`); if (!b) continue;
    b.classList.remove("jn-in"); void b.offsetWidth; b.classList.add("jn-in"); setTimeout(() => b.classList.remove("jn-in"), 1400);
  }
  jnWas = { ...now, ready: overviewLoaded && postsLogIn };
}

/** A few videos as small upright pictures, and how many more there are. */
function jnPics(reels, more, go) {
  const xs = reels.filter((r) => r.hook).slice(0, 4), rest = more - xs.length;
  return xs.length ? `<span class="jp-pics">${xs.map((r) => `<a href="${go(r)}" title="${esc(vxTitle(r))}" aria-label="${esc(vxTitle(r))}"><img src="${thumb(r.hook, 120)}&v=${r.updated || 0}" alt="" loading="lazy"></a>`).join("")}${rest > 0 ? `<b>+${rest}</b>` : ""}</span>` : `<span class="jp-none">${ico("film")}</span>`;
}
/** One small square per story, filled when it has a scene nobody has seen. */
const jnDots = (n, all, tip) => `<span class="jp-dots" role="img" aria-label="${esc(tip)}" title="${esc(tip)}">${Array.from({ length: Math.min(all, 48) }, (_, i) => `<i class="${i < n ? "on" : ""}"></i>`).join("")}</span>`;

/** Today's path: the five steps with what is in each, a picture of it, and the one next press. */
function lpaStripHtml() {
  lpaLoad();
  if (!overviewLoaded || !postsLoaded) return `<div class="skel hm-loopwait" role="status" aria-label="${esc(tr("jn_p.h"))}"></div>`;
  const num = (n) => Math.round(n || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  const own = overview.reels.filter((r) => !r.house), keys = Object.keys(themes || {}), ready = keys.filter((k) => footageOf(k)?.left !== 0).length;
  const making = jnCount("make"), wait = needsReview(), booked = bookedAhead(), last = booked.map((p) => p.at).sort().pop();
  const week = own.filter((r) => r.rendered && r.updated && Date.now() / 1000 - r.updated < 7 * 86400).sort((a, b) => b.updated - a.updated);
  const wk = lpaWeek(), nets = (reachView?.networks || []).filter((n) => n.views > 0), perDay = {};
  for (const p of booked) perDay[dayOf(p.at)] = (perDay[dayOf(p.at)] || 0) + 1;
  const days = Array.from({ length: 14 }, (_, i) => { const d = wallOf(Date.now() + i * 864e5).slice(0, 10); return { n: perDay[d] || 0, tip: `${postDayLabel(d)}: ${perDay[d] || 0}` }; });
  // What the steps know besides their number, behind each "?": the runway, the last drafts, the lesson in use, the next test hour.
  // They come later (4 s after a start): the steps themselves do not wait for them (24 Dec 2026).
  const L = LPA.loop, dr = L?.drafts || {}, ln = L?.learn || {}, nt = lpaTests()[0], m = lpaMeasured(), paused = ln.paused?.looks || [];
  const drafts = !L ? "" : dr.perDayNow > 0 ? (dr.last ? tr("lpa_a.d.auto", { n: dr.lastN || 0, d: postDayLabel(dayOf(dr.last)) }) : tr("lpa_a.d.autonone")) : tr("lpa_a.d.autooff");
  const learned = !L ? [] : [m != null ? tr("lpa_a.c.measured", { n: m }) : "", learnProven() ? "" : tr("t43_none.short"), paceLessonText(L.lesson), paused.length ? tr("lpa_a.a.pausedtip", { list: paused.join(", "), n: ln.paused.after, d: ln.paused.days }) : "",
    nt ? tr("lpa_a.a.next", { net: NET_NAME[chOf(nt.network)] || nt.network, h: nt.hm, u: nt.usual, d: postDayLabel(dayOf(nt.at)) }) : ""];
  const view = (r) => (vxType(r) === "explainer" ? `#/explainer/${r.slug}` : `#/reel/${r.slug}`);
  const big = (n, words) => `<p class="jp-big"><b>${esc(String(n))}</b><span>${esc(words)}</span></p>`, skel = `<div class="skel skel-line"></div>`;
  const act = (href, icon, words, kind, main) => `<a class="btn jp-go${main ? " primary" : ""}" href="${href}" data-kind="${kind}">${ico(icon, "sm")}${esc(words)}</a>`;
  const step = (id, i, icon, body, pic, go, cls = "", more = []) => `<li class="jp-st s-${id} ${cls}"><h3><i class="jn" aria-hidden="true">${i}</i>${ico(icon, "sm")}<a href="#/${id === "make" ? "reels" : id === "post" ? "posting" : id === "learn" ? "results" : id}">${esc(tr("nav." + id))}</a>${more.filter(Boolean).length ? whyText(more.filter(Boolean).join(" · ")) : ""}</h3>${body}<div class="jp-pic">${pic}</div>${gmStepHtml(id)}${go}</li>`;
  return `<section class="jp" aria-label="${esc(tr("jn_p.h"))}">
    <div class="jp-head"><b>${esc(tr("jn_p.h"))}</b>${L ? whyText(jnRuns()) : ""}${dr.quiet ? `<span class="meta">${esc(tr("lpa_a.quiet"))}</span>` : ""}</div>
    <ol class="jp-row">
      ${step("footage", 1, "camera", themes ? big(`${ready}/${keys.length}`, tr("jn_p.stories")) : skel, themes ? jnDots(ready, keys.length, tr("jn_p.storiestip", { n: ready, all: keys.length })) : "",
        act(ready < keys.length ? "#/footage/health" : "#/footage/library", "camera", tr(ready < keys.length ? "jn_p.film" : "jn_p.look"), "open"), "", [footLeftWords()])}
      ${step("make", 2, "clapper", making ? big(making, tr("jn_p.making")) : big(week.length, tr("jn_p.made")), jnPics(week, week.length, view),
        `<button type="button" class="btn jp-go" data-jnnew="1" data-kind="make">${ico("plus", "sm")}${esc(tr("vx.new"))}</button>`, "", L ? [drafts, paceDraftsLine(dr)] : [])}
      ${step("review", 3, "eye", big(wait.length, tr(wait.length ? "jn_p.wait" : "jn_p.nowait")), jnPics(wait, wait.length, () => "#/review"),
        act("#/review", "eye", tr(wait.length ? "jn_p.review" : "jn_p.look"), "open", wait.length > 0), wait.length ? "you" : "")}
      ${step("post", 4, "send", big(jnCount("post"), tr("jn_p.booked")), daysHtml(days, last ? tr("jn_p.until", { d: postDayLabel(dayOf(last)) }) : tr("lpa_a.d.nobook")),
        act("#/posting", "cal", tr("lpa_a.d.week"), "open"))}
      ${step("learn", 5, "wave", wk ? `<p class="jp-big"><b>${num(wk.now)}</b><span>${esc(tr("jn_p.views"))}${wk.pct != null ? ` <em class="${wk.tone || ""}" title="${esc(wk.label || "")}">${wk.pct >= 0 ? "▲" : "▼"}${Math.abs(wk.pct)}%</em>` : ""}</span></p>` : skel, netShareHtml(nets),
        act("#/results", "wave", tr("lpa_a.c.go"), "open"), "", learned)}
    </ol></section>`;
}
/** What the studio does by itself, for the "?" beside the path. */
function jnRuns() {
  const dr = LPA.loop.drafts || {}, ln = LPA.loop.learn || {}, plan = autoView?.settings?.plan, m = lpaSteered(), need = lpaNeed(), x = lpaExplore();
  const make = dr.perDayNow > 0 ? tr("lpa_a.make.on", { n: dr.perDayNow, last: dr.last ? tr("t43_last", { n: dr.lastN || 0, d: postDayLabel(dayOf(dr.last)) }) : tr("t43_lastnone") }) : tr("lpa_a.make.off");
  const book = plan && !plan.on ? tr("lpa_a.book.off") : tr("lpa_a.book.on", { h: `${String(plan?.hour ?? 9).padStart(2, "0")}:00` });
  const learn = ln.steer === false ? tr("lpa_a.learn.off") : m != null && m < need ? tr("lpa_a.learn.wait", { need, m, on: lpaOn() }) : tr(learnProven() ? "lpa_a.learn.on" : "t43_learn.none", { m: m ?? "…", x, n: learnProven() });
  return `${tr("lpa_a.say", { make, book, learn })} ${tr("jn_p.back")}`;
}
document.addEventListener("click", (e) => {
  if (!e.target.closest?.("[data-jnnew]")) return;
  vxNewOpen = true; if (page === "reels" && atHome()) renderHome(true); else location.hash = "#/reels";
});

/** Learn's first line: the week in one sentence, before the tiles. */
function jnLearnSay() {
  const wk = lpaWeek(); if (!wk) return "";
  const nets = (reachView?.networks || []).filter((n) => n.views > 0).sort((a, b) => b.views - a.views), tot = nets.reduce((a, n) => a + n.views, 0), top = nets[0];
  const n = Math.round(wk.now || 0).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB");
  return `<p class="jn-say">${esc(tr("jn_l.week", { n }))}${wk.pct == null ? "" : esc(tr(wk.pct >= 0 ? "jn_l.up" : "jn_l.down", { p: Math.abs(wk.pct) }))}${esc(tr("jn_l.stop"))}${top ? ` ${esc(tr("jn_l.net", { net: NET_NAME[chOf(top.network)] || NET_NAME[top.network] || top.network, p: Math.round(100 * top.views / tot) }))}` : ""}</p>`;
}

/* What to film: how long the unseen scenes last, then one card a story with a picture of it, so the card shows what to
   point the camera at. It listed the stories' file names ("connect", "myth", "nightsound"). */
const jnScenes = new Set();  // the cards whose scenes are open, kept while the page repaints
document.addEventListener("toggle", (e) => { const k = e.target.dataset?.jfall; if (k) jnScenes[e.target.open ? "add" : "delete"](k); }, true);
function jnFilmHtml(h) {
  const days = runwayOf(h)?.days, d = days == null ? null : Math.round(days), all = h.shoot, shown = foot.shootAll ? all : all.slice(0, 8);
  const pic = (t) => overview.reels.filter((r) => r.theme === t.theme && r.hook).sort((a, b) => (b.updated || 0) - (a.updated || 0))[0];
  const cam = (t) => (/dji|drone|mavic/i.test(t.camera) ? "drone" : /iphone|phone|pixel|xiaomi|galaxy/i.test(t.camera) ? "phone" : "camera");
  const scenes = (t) => (t.shots?.length > 1 ? `<details class="jf-all" data-jfall="${esc(t.theme)}" ${jnScenes.has(t.theme) ? "open" : ""}><summary>${esc(tr("jn_f.all", { n: t.shots.length }))}</summary><ol>${t.shots.map((s, i) => `<li>${esc((lang === "ja" && t.shotsJa?.[i]) || s)}</li>`).join("")}</ol></details>` : "");
  // The person's own picture first: a video made from this story, then a clip that is there. A drawing of the shot only while there is none.
  const shows = (t, p) => (p || t.clip ? `<img src="${p ? `${thumb(p.hook, 240)}&v=${p.updated || 0}` : thumb(t.clip, 240)}" alt="" loading="lazy">`
    : t.drawn && !t.left ? `${bxPic(t.drawn)}<em>${esc(tr("jn_f.drawn"))}</em>` : ico(THEME_ICON[t.theme] || "film"));
  const card = (t) => { const p = pic(t), need = lang === "ja" && !t.needJa ? "" : mkNeed(t); return `<li class="jf-card">
      <span class="jf-pic${!p && !t.clip && t.drawn && !t.left ? " drawn" : ""}" aria-hidden="true">${shows(t, p)}</span>
      <span class="jf-txt"><b lang="${t.names ? lang : "ja"}">${esc(thName(t) || t.theme)}</b>${need ? `<span>${esc(need)}</span>` : ""}
        <span class="jf-meta"><em class="${t.left ? "" : "bad"}">${esc(t.left ? tr("f.left", { n: t.left }) : tr("f.noneleft"))}</em>${t.camera && !/^unknown/i.test(t.camera) ? `<i>${ico(cam(t), "sm")}${esc(t.camera)}</i>` : ""}</span>${scenes(t)}</span></li>`; };
  const some = d == null && !h.reelsLeft ? (autoFaces ? h.withPeople?.fresh ?? h.fresh : h.fresh) || 0 : 0;  // a bare 0 with unused clips there was not true
  return `${woCanHtml(h)}<div class="jf-top"><div class="jf-days${d != null && d < 21 ? " low" : ""}"><b>${d ?? (some || h.reelsLeft)}</b><span>${esc(some ? tr(some === 1 ? "t43_foot.clip1" : "t43_foot.clips", { n: some }).replace(/^\d+ |：?\d+本$/g, "") : tr(d == null ? "fh.reels" : "jn_f.days"))}</span></div>
      <span class="jf-gauge" role="img" aria-label="${esc(tr("jn_f.gauge", { n: d ?? 0 }))}" title="${esc(tr("jn_f.gauge", { n: d ?? 0 }))}">${Array.from({ length: 60 }, (_, i) => `<i class="${i < (d ?? 0) ? "on" : ""}${(i + 1) % 30 === 0 ? " m" : ""}"></i>`).join("")}<em>${esc(tr("jn_f.month1"))}</em><em>${esc(tr("jn_f.month2"))}</em></span></div>
    <h4 id="fhShoot" tabindex="-1">${esc(tr("jn_f.h"))} <span class="count">${all.length}</span>${why("jn_f.why")}</h4>
    ${all.length ? `<ul class="jf-cards">${shown.map(card).join("")}</ul>${all.length > 8 ? `<button class="rg-more" data-shootall="1">${tr(foot.shootAll ? "grp.showless" : "fh.shootall", { n: all.length })}</button>` : ""}` : `<p class="okline">${ico("check", "sm")} ${esc(tr("fh.allgood"))}</p>`}`;
}

/* Post: one Filter button for the networks and the kinds, naming what is chosen; the two rows open under it. */
/** What a page with nothing on it yet will do: three pictures in a row, a few words under each. */
const jnSteps = (list) => `<ol class="jn-3">${list.map(([icon, key]) => `<li>${ico(icon)}<span>${esc(tr(key))}</span></li>`).join("")}</ol>`;
let jnFilterOpen = false;
function jnFilter(nets, kinds) {
  if (!nets && !kinds) return "";
  const said = [postNet !== "all" ? NET_NAME[postNet] || postNet : "", vxPostSel !== "all" ? tr(`vx.${vxPostSel}`) : ""].filter(Boolean).join(" · ");
  return `<details class="jn-filter${said ? " on" : ""}" ${jnFilterOpen ? "open" : ""}><summary>${ico("layers", "sm")}${esc(tr("jn_post.filter"))}${said ? `: ${esc(said)}` : ""}</summary><div class="pfilters">${nets}${kinds}</div></details>`;
}
document.addEventListener("toggle", (e) => { if (e.target.matches?.(".jn-filter")) jnFilterOpen = e.target.open; }, true);
document.addEventListener("click", (e) => { if (jnFilterOpen && !e.target.closest?.(".jn-filter")) document.querySelector(".jn-filter")?.removeAttribute("open"); });

/* Review's own small filter: it followed the kind chosen on the Videos page, so videos that waited were missing here. */
let rvKind = "all";
function rvKinds(list) {
  const c = vxTypeCounts(list); if (c.length < 2) { rvKind = "all"; return ""; }
  if (rvKind !== "all" && !c.some(([t]) => t === rvKind)) rvKind = "all";
  return `<span class="rv-kinds" role="group" aria-label="${esc(tr("jn_r.kind"))}">${[["all", list.length], ...c].map(([t, n]) => `<button type="button" class="${rvKind === t ? "on" : ""}" aria-pressed="${rvKind === t}" data-rvkind="${t}">${esc(tr(`vx.${t}`))} ${n}</button>`).join("")}</span>`;
}
document.addEventListener("click", (e) => { const b = e.target.closest?.("[data-rvkind]"); if (b) { rvKind = b.dataset.rvkind; renderHome(true); } });

/* The AI pages (Settings › AI): one bar over the map of what AI does and the pages that set it up. */
const AI_SECS = ["keys", "caps", "blocks", "llm", "fallback"];
function aiBar() {
  const on = page === "workflow" ? "map" : keysSec;
  return `<nav class="tabs aibar" aria-label="AI">${[...(ftShown("workflow") ? [["map", "#/workflow", "jn_ai.map"]] : []), ...AI_SECS.map((s) => [s, `#/keys/${s}`, `ly_ks.t.${s}`])].map(([k, href, t]) => `<a href="${href}" class="${k === on ? "on" : ""}" ${k === on ? 'aria-current="page"' : ""}>${esc(tr(t))}</a>`).join("")}</nav>`;
}

Object.assign(I18N.en, {
  "ln.askr": "Set a reminder for “{s}”?", "ln.bookr": "Set the reminder", "plan.gor": "Set {n} reminders", "plan.surer": "Yes, set {n} reminders", "plan.doner": "{n} reminders set: you post them",
  "jn_post.earn": "{net} paused: almost no views", "jn_post.earnr": "{net} paused: almost nobody reacted", "jn_post.earnviews": "{n} posts in {d} days got about {p} views each. Tick it to book anyway.",
  "jn_post.earnlikes": "{n} posts in {d} days got about {p} likes, reposts or replies each. Tick it to book anyway.", "jn_post.prevearn": "Paused, not booked: {list}. The last posts got almost nothing",
  "jn_v.1": "Choose how many parts", "jn_v.2": "The studio picks the shots, chapters and music", "jn_v.3": "You watch it, then approve", "jn_v.a1": "Paste a link to your app", "jn_v.a2": "The studio writes the scenes and words",
  "jn_l.lookup": "Look things up", "jn_l.each": "each used {p}×", "jn_l.lines": "{n} lines", "jn_l.all": "Read all", "jn_l.anystage": "Any stage", "jn_p.squares": "Each square is one network. Press it to open that network's file and text.",
  "ws_x.mn.n": "{n} mentions in {d} days", "ws_x.mn.n1": "1 mention in {d} days",
  "jn_m.allthemes": "Show all {n} stories", "jn_f.all": "All {n} scenes", "jn_f.drawn": "Drawing", "jn_f.next": "Film this next: {t}", "jn_a.stories": "{n} booked · {s} Stories", "jn_a.igon": "Stories go out through your Facebook Page.",
  "jn_a.ighow": "For Stories, connect your Facebook Page: the Instagram account linked to it gets them.", "jn_r.fix": "Fix it",
  "jn_m.making": "{n} being made now", "jn_m.booked": "{n} posts booked",
  "jn_p.h": "Your videos, step by step", "jn_p.back": "What did well in step 5 shapes the next videos in step 2.",
  "jn_p.stories": "stories have a fresh scene", "jn_p.storiestip": "{n} of your {all} stories have a scene nobody has seen yet", "jn_p.film": "What to film", "jn_p.look": "Open",
  "jn_p.making": "being made now", "jn_p.made": "made this week", "jn_p.wait": "wait for your yes", "jn_p.nowait": "Nothing waits for you", "jn_p.review": "Review them",
  "jn_p.booked": "posts booked", "jn_p.until": "Booked until {d}", "jn_p.views": "views this week",
  "jn_f.days": "days until the scenes nobody has seen run out", "jn_f.gauge": "Enough for {n} days at the pace of your bookings", "jn_f.month1": "1 month", "jn_f.month2": "2 months",
  "jn_f.h": "Film these next", "jn_f.why": "Stories with the fewest scenes nobody has seen come first. The picture is from an earlier video of the same story.",
  "jn_l.week": "{n} views this week", "jn_l.up": ", {p}% more than the week before", "jn_l.down": ", {p}% fewer than the week before", "jn_l.stop": ".", "jn_l.net": "{net} brings most of them ({p}%).",
  "jn_ai.map": "What AI does", "ft.connect": "Let Claude, Cursor or your own script use the studio",
  "jn_r.kind": "Which kind", "jn_post.filter": "Filter", 
});
Object.assign(I18N.ja, {
  "ln.askr": "「{s}」のリマインダーを設定しますか？", "ln.bookr": "リマインダーを設定", "plan.gor": "リマインダーを{n}件設定", "plan.surer": "はい、リマインダーを{n}件設定する", "plan.doner": "リマインダーを{n}件設定しました（投稿は手動です）",
  "jn_post.earn": "{net}は休止中：ほとんど再生なし", "jn_post.earnr": "{net}は休止中：反応がほとんどありません", "jn_post.earnviews": "{d}日間の{n}件は、1件あたり約{p}再生でした。それでも予約するときはチェックを入れてください。",
  "jn_post.earnlikes": "{d}日間の{n}件は、1件あたりの反応が約{p}件でした。それでも予約するときはチェックを入れてください。", "jn_post.prevearn": "予約しないもの：{list}（最近の投稿に再生や反応がほとんどないため休止中）",
  "jn_v.1": "何本に分けるか選ぶ", "jn_v.2": "場面・章・音楽はスタジオが選ぶ", "jn_v.3": "見てから承認する", "jn_v.a1": "アプリのリンクを貼る", "jn_v.a2": "場面と言葉はスタジオが作る",
  "jn_l.lookup": "調べる", "jn_l.each": "1文を{p}回使用", "jn_l.lines": "{n}文", "jn_l.all": "全文を読む", "jn_l.anystage": "すべての段階", "jn_p.squares": "1マスが1つのSNSです。押すと、そのSNS用のファイルと文を開きます。",
  "ws_x.mn.n": "{d}日間で{n}件の言及", "ws_x.mn.n1": "{d}日間で1件の言及",
  "jn_m.allthemes": "{n}の物語をすべて表示", "jn_f.all": "場面{n}つをすべて見る", "jn_f.drawn": "イラスト", "jn_f.next": "次に撮るもの：{t}", "jn_a.stories": "予約{n}件・ストーリーズ{s}件", "jn_a.igon": "ストーリーズはFacebookページから投稿されます。",
  "jn_a.ighow": "ストーリーズを使うには、Facebookページをつなぎます。ページに連携したInstagramに投稿されます。", "jn_r.fix": "直す",
  "jn_m.making": "{n}本を制作中", "jn_m.booked": "予約 {n}件",
  "jn_p.h": "動画の流れ", "jn_p.back": "ステップ5で反応がよかったものが、次のステップ2に生かされます。",
  "jn_p.stories": "の話に新しい場面あり", "jn_p.storiestip": "{all}の話のうち{n}に、まだだれも見ていない場面があります", "jn_p.film": "次に撮るもの", "jn_p.look": "開く",
  "jn_p.making": "本を制作中", "jn_p.made": "本を今週作成", "jn_p.wait": "本があなたのOK待ち", "jn_p.nowait": "確認待ちはありません", "jn_p.review": "確認する",
  "jn_p.booked": "件を予約済み", "jn_p.until": "{d}まで予約済み", "jn_p.views": "回再生（今週）",
  "jn_f.days": "日で、まだ見せていない場面がなくなります", "jn_f.gauge": "今の予約のペースで{n}日分", "jn_f.month1": "1か月", "jn_f.month2": "2か月",
  "jn_f.h": "次に撮るもの", "jn_f.why": "まだ見せていない場面が少ない話から並びます。写真は、同じ話の前の動画のものです。",
  "jn_l.week": "今週の再生は{n}回", "jn_l.up": "、前の週より{p}%増えました", "jn_l.down": "、前の週より{p}%減りました", "jn_l.stop": "。", "jn_l.net": "いちばん多いのは{net}（{p}%）です。",
  "jn_ai.map": "AIの役割", "ft.connect": "Claude・Cursor・自分のスクリプトからスタジオを使う",
  "jn_r.kind": "種類", "jn_post.filter": "しぼり込み", 
});

/* Ctrl K finds a place by its name, by the word a person would type, and by the name it had before 0.53. */
const JN_WORDS = {
  footage: "fresh footage library sources clips films", reels: "reels make reels themes", versions: "versions 直し", assistant: "claude code ai agent robot helper おまかせ", review: "to review approve check",
  posting: "schedule book calendar week", results: "results reach numbers views", ideas: "ideas trends competitors", log: "activity log",
  workflow: "workflow steps switches map ワークフロー", connect: "mcp api token agent claude cursor codex vscode connect", accounts: "sign in login networks", keys: "settings options",
};
const JN_FOOT = [["health", "camera", "fs.health", "fresh footage film next shoot ideas"], ["sources", "plus", "ly_f.src", "sources folders import drop box phone google drive"], ["library", "layers", "ly_f.lib", "clips films search"],
  ["days", "cal", "hp_v.tab", "calendar dates"], ["map", "grid", "fm_m.tab", "what you filmed subjects"], ["seen", "eye", "sn_v.tab", "seen again repeated twice"]];
const JN_SETS = { general: "everyday runs by itself level", studio: "look dark light motion", brand: "voice tone hashtags", chrome: "extension", google: "youtube", about: "version",
  keys: "api keys fal gemini openai pexels", caps: "budget spend cost money", blocks: "ai blocks helpers", llm: "ollama lm studio local model", fallback: "automatic switching provider down" };
function jnPlaces() {
  return [...JN_FOOT.map(([k, icon, key, kw]) => ["jf:" + k, icon, key, tr("nav.footage"), `#/footage/${k}`, `${k} ${kw}`]),
    ...KEYS_SECS.filter((s) => JN_SETS[s[0]]).map(([k, icon, key, g]) => ["js:" + k, icon, key, `${tr("nav.settings")}${g === "ai" ? " › AI" : ""}`, `#/keys/${k}`, `${k} settings ${JN_SETS[k]}`])];
}
