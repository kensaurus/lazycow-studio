/* ---------- Make › Assistant (24 Dec 2026) ----------
   Hand a job to the Claude Code on this computer (server/assistant.mjs): three jobs as three cards, how many, one wish, Start.
   While it works the page shows each step as it happens; when it ends, what it made with a way to it and its own short
   report. At the right: whose sign-in is used and how much of the plan is gone. It never approves or posts. */
var as = { v: null, job: lsGet("lc.as.job", "reels"), n: {}, where: "", wish: "", busy: false, open: 0, days: null, set: false };  // var: 02-nav-tools.js opens renderAssistant()
const AS_JOBS = [["reels", "clapper"], ["pictures", "image"], ["lines", "type"], ["check", "eye"]];
const AS_START = { reels: 2, pictures: 1, lines: 8, check: 4 };
const AS_ICON = { find_happenings: "cal", look_at_pictures: "image", make_happening: "film", render_reel: "clapper", reel_storyboard: "layers", word_bank: "type", picture_ideas: "sparkle", check_script: "check", save_script: "clapper", add_lines: "type", check_words: "check", check_plan: "check", list_reels: "list", reel_details: "film", studio_status: "home" };
const asKey = (name) => String(name || "failed").replaceAll("_", "");  // a tool or a window as the end of its label
const asHere = () => page === "assistant" && atHome();
async function asLoad(fresh = false) {
  try { as.v = await api("/api/assistant" + (fresh ? "?fresh=1" : "")); }
  catch (e) { as.v = { error: /no such route|^(not found|no|404)$/i.test(e.raw || e.message) ? tr("cn_v.restart") : e.message }; }
  if (asHere()) asPaint();
}
/** A job event from the server (00-core.js): the running job's state is asked for once a second at most. */
var asTimer = 0;
function asJob(j) {
  if (j.status !== "running") {
    clearTimeout(asTimer); asTimer = 0; asLoad();
    if (j.status === "done") { loadOverview().catch(() => {}); if (!asHere()) toast(`${ico("check", "sm")} ${esc(tr("as_v.ended"))} <a href="#/assistant">${esc(tr("as_v.see"))}</a>`, 9000); }
    return;
  }
  if (asHere() && !asTimer) asTimer = setTimeout(() => { asTimer = 0; asLoad(); }, 1000);
}
async function asDays() {
  if (as.days) return;
  as.days = [];
  try { as.days = (await api("/api/happenings?limit=80&each=4")).happenings.filter((d) => d.new >= 6).slice(0, 30); } catch { /* any day still works */ }
  if (asHere()) asPaint();
}
const asWhen = (ms) => new Date(ms).toLocaleString(lang === "ja" ? "ja-JP" : "en-GB", { weekday: "short", hour: "2-digit", minute: "2-digit" });
/** Whose sign-in, and what is left of the plan. */
function asWho() {
  const V = as.v, bad = { missing: "as_v.missing", signed_out: "as_v.signedout", docker: "as_v.docker", unknown: "as_v.unknown" }[V.state];
  const week = (V.limits || []).filter((l) => ["seven_day", "five_hour"].includes(l.window) && l.ends > Date.now());
  const bar = (l) => `<div class="as-bar"><span>${esc(tr("as_v.w." + asKey(l.window)))}</span><i style="--p:${Math.min(100, l.used)}%"></i><b>${l.used}%</b><span class="meta">${esc(tr("as_v.until", { t: asWhen(l.ends) }))}</span></div>`;
  const line = V.state === "docker" ? "" : V.state === "missing" ? `<a href="https://code.claude.com/docs/en/setup" target="_blank" rel="noopener">${esc(tr("as_v.install"))} ↗</a>` : V.state === "signed_out" ? `<div class="codecopy"><pre id="asLogin" tabindex="0">${esc(asLogin())}</pre><button type="button" data-copy="asLogin" data-kind="send">${ico("copy", "sm")}${tr("cc.copy")}</button></div>` : "";
  return `<h2>${ico("robot", "sm")} ${esc(tr("as_v.who"))}${why("as_v.whowhy")}<button type="button" class="icon" data-asfresh data-kind="bring" title="${esc(tr("as_v.again"))}" aria-label="${esc(tr("as_v.again"))}">${ico("refresh", "sm")}</button></h2>
    <p class="as-state ${bad ? "bad" : "ok"}">${ico(bad ? "alert" : "check", "sm")}<b>${esc(tr(bad || "as_v.ready"))}</b>${V.who ? `<span class="meta">${esc(V.who)}${V.plan ? ` · ${esc(V.plan)}` : ""}</span>` : ""}</p>${line}
    ${week.map(bar).join("")}
    <details class="as-set"${as.set ? " open" : ""}><summary>${esc(tr("as_v.set"))}</summary>
      <label>${esc(tr("as_v.model"))}<select data-asmodel>${V.models.map((m) => `<option value="${esc(m)}" ${m === V.model ? "selected" : ""}>${esc(m ? m[0].toUpperCase() + m.slice(1) : tr("as_v.own"))}</option>`).join("")}</select></label>
      <label>${esc(tr("as_v.folder"))}${why("as_v.folderwhy")}<input data-asfolder value="${esc(V.folder)}" placeholder="${esc(tr("as_v.usual"))}" spellcheck="false"></label></details>`;
}
const asLogin = () => (as.v?.folder ? (/Windows/.test(navigator.userAgent) ? `$env:CLAUDE_CONFIG_DIR="${as.v.folder}"; claude auth login` : `CLAUDE_CONFIG_DIR="${as.v.folder}" claude auth login`) : "claude auth login");
/** The three jobs and what to say to the chosen one. */
function asAsk() {
  const V = as.v, job = as.job, J = V.jobs[job], n = Math.min(as.n[job] || AS_START[job], J.most), off = V.busy || as.busy || !["ready", "unknown"].includes(V.state);
  if (job === "reels") asDays();
  const card = ([id, icon]) => `<button type="button" class="as-job${id === job ? " on" : ""}" data-asjob="${id}" aria-pressed="${id === job}">${ico(icon)}${pcJobArt(id)}<b>${esc(tr("as_v.j." + id))}</b><span>${esc(tr("as_v.s." + id))}</span></button>`;
  return `<h2>${ico("sparkle", "sm")} ${esc(tr("as_v.what"))}${why("as_v.whatwhy")}</h2><div class="as-jobs" role="group" aria-label="${esc(tr("as_v.what"))}">${AS_JOBS.map(card).join("")}</div>
    <div class="as-form"><label>${esc(tr("as_v.n." + job))}<select data-asn>${Array.from({ length: J.most }, (_, i) => `<option ${i + 1 === n ? "selected" : ""}>${i + 1}</option>`).join("")}</select></label>
      ${job === "reels" ? `<label>${esc(tr("as_v.day"))}<select data-asday><option value="">${esc(tr("as_v.anyday"))}</option>${(as.days || []).map((d) => `<option value="${esc(d.where)}" ${d.where === as.where ? "selected" : ""}>${esc(hapWhen(d.where))} · ${esc(tr("as_v.newn", { n: d.new }))}</option>`).join("")}</select></label>` : ""}
      ${job === "check" ? "" : `<label class="grow">${esc(tr("as_v.wish"))}<input data-aswish maxlength="400" value="${esc(as.wish)}" placeholder="${esc(tr("as_v.wish." + job))}"></label>`}
      <button type="button" class="primary" data-asgo data-kind="make" ${off ? "disabled" : ""}>${as.busy ? `<span class="spin"></span>` : ico("play", "sm")}${esc(tr("as_v.go"))}</button></div>
    <p class="as-safe">${ico("shield", "sm")} ${esc(tr("as_v.safe"))}</p>`;
}
/** Its report, one card for each reel (with its picture) or line. */
function asItems(x) {
  const tone = { made: "ok", keep: "ok", mend: "warn", "leave out": "bad" };
  return x.items?.length ? `<ul class="as-cards">${x.items.map((it) => {
    const r = (overview.reels || []).find((y) => y.slug === it.name || `story-${y.slug}` === it.name), v = tone[it.verdict] ? it.verdict : "made";
    const head = r ? `<a href="#/reel/${esc(r.slug)}">${esc(r.title || r.slug)}</a>` : x.job === "pictures" && x.made.includes(it.name) ? `<a href="#/explainer/${esc(it.name)}">${esc(it.name)}</a>` : `<b>${esc(it.name)}</b>`;
    return `<li class="${tone[v]}">${r ? `<a class="as-pic" href="#/reel/${esc(r.slug)}" tabindex="-1" aria-hidden="true">${r.hook ? `<img src="${thumb(r.hook, 240)}&v=${r.updated || 0}" alt="" loading="lazy">` : `<span class="ve-ph">${ico("film", "sm")}</span>`}</a>` : ""}<div>${head}<em>${ico(tone[v] === "ok" ? "check" : "alert", "sm")}${esc(tr("as_v.v." + v))}</em>${it.points.length ? `<ul>${it.points.map((p) => `<li>${esc(p)}</li>`).join("")}</ul>` : ""}</div></li>`;
  }).join("")}</ul>` : "";
}
/** Its steps, the same one after another as one line: "Looked at pictures ×4, 56 pictures". */
function asSteps(steps) {
  const out = [];
  for (const s of steps) {
    const last = out.at(-1), n = s.tool === "look_at_pictures" && /^\d+$/.test(s.about) ? Number(s.about) : 0;
    const about = /^\d{4}-?\d\d-?\d\d$/.test(s.about) ? hapWhen(s.about) : s.about;
    if (last && last.tool === s.tool && !last.bad && !s.bad && (n > 0 || last.about === about) && Boolean(last.n) === n > 0) Object.assign(last, { times: last.times + 1, n: last.n + n, done: s.done });
    else out.push({ ...s, about, n, times: 1 });
  }
  return out.map((s) => (s.n ? { ...s, about: tr("as_v.pics", { n: s.n }) } : s));
}
/** What it is doing now, or what the last jobs brought. */
function asRuns() {
  const V = as.v, r = V.now;
  const made = (x) => x.made.map((s) => { const row = (overview.reels || []).find((y) => y.slug === s); return `<a class="as-made" href="#/${row || x.job !== "pictures" ? "reel" : "explainer"}/${esc(s)}">${ico("film", "sm")}<span>${esc(row?.title || s)}</span></a>`; }).join("") + (x.lines ? `<a class="as-made" href="#/words/waiting">${ico("type", "sm")}<span>${esc(tr("as_v.linesn", { n: x.lines }))}</span></a>` : "");
  if (r) {
    const min = Math.max(1, Math.round((Date.now() - r.at) / 60000));
    // Finished reels it reads show their covers; library pictures show themselves. The last look decides which.
    const cover = (s) => ["look_at_pictures", "reel_storyboard", "reel_details"].includes(s.tool) && (overview.reels || []).find((y) => y.slug === s.about && y.hook);
    const reels = [...new Set(r.steps.map(cover).filter(Boolean))].reverse(), onReels = Boolean(cover(r.steps.findLast((s) => s.tool === "look_at_pictures" || s.tool === "make_happening" || cover(s)) || {}));
    return `<h2><span class="spin"></span> ${esc(tr("as_v.j." + r.job))}<span class="meta">${esc(tr("as_v.min", { n: min }))}</span><button type="button" data-asstop data-kind="drop">${ico("x", "sm")}${esc(tr("as_v.stop"))}</button></h2>
      <div class="as-live"><div class="as-eye"><h3>${ico(!onReels && r.sees?.tool === "make_happening" ? "film" : "eye", "sm")} ${esc(tr(onReels ? "as_v.seesreels" : r.sees ? (r.sees.tool === "make_happening" ? "as_v.chose" : "as_v.sees") : r.steps.length ? "as_v.seeswork" : "as_v.seesnone"))}</h3>
        <div class="as-film${onReels ? " covers" : r.sees?.tool === "make_happening" ? " cut" : ""}">${onReels ? reels.map((y) => `<a href="#/reel/${esc(y.slug)}" title="${esc(y.title || y.slug)}"><img src="${thumb(y.hook, 240)}&v=${y.updated || 0}" alt="${esc(y.title || y.slug)}" loading="lazy"></a>`).join("") : (r.sees?.pics || []).slice(0, 18).map((p) => `<img src="${thumb(p, 240)}" alt="" loading="lazy">`).join("")}</div>${made(r) ? `<div class="as-out">${made(r)}</div>` : ""}</div>
      <ol class="as-steps" data-keepscroll="as">${asSteps(r.steps).map((s) => `<li class="${s.bad ? "bad" : s.done ? "ok" : "on"}">${ico(AS_ICON[s.tool] || "gear", "sm")}<b>${esc(tr("as_v.t." + asKey(s.tool)))}${s.times > 1 ? ` ×${s.times}` : ""}</b><span class="meta">${esc(s.about)}</span>${s.done || s.bad ? ico(s.bad ? "alert" : "check", "sm") : `<span class="spin"></span>`}</li>`).join("") || `<li class="on">${ico("hourglass", "sm")}<b>${esc(tr("as_v.starting"))}</b></li>`}</ol></div>`;
  }
  if (!V.runs.length) return `<h2>${ico("clock", "sm")} ${esc(tr("as_v.last"))}</h2><p class="meta">${esc(tr("as_v.none"))}</p>`;
  const open = V.runs.find((x) => x.id === as.open) || V.runs.find((x) => (x.said || x.made.length) && Date.now() - x.at < 864e5);  // yesterday's report is opened by a press
  // Each job as what came of it: the videos it made or looked at, or the lines it wrote.
  const reelOf = (s) => (overview.reels || []).find((y) => (y.slug === s || `story-${y.slug}` === s) && y.hook);
  const shows = (x) => { const l = [...new Set([...x.made, ...(x.items || []).map((i) => i.name)].map(reelOf).filter(Boolean))], words = x.job === "lines" ? (x.items || []).slice(0, 3) : [];
    return l.length ? `<span class="as-shot n${Math.min(4, l.length)}">${l.slice(0, 4).map((r) => `<img src="${thumb(r.hook, 200)}&v=${r.updated || 0}" alt="" loading="lazy">`).join("")}</span>` : words.length ? `<span class="as-shot words">${words.map((w) => `<q>${esc(w.name)}</q>`).join("")}</span>` : `<span class="as-shot none">${ico(AS_JOBS.find((j) => j[0] === x.job)?.[1] || "robot")}</span>`; };
  const brought = (x) => (x.state === "error" ? tr("as_v.e." + asKey(x.why)) : x.made.length ? `${tr("pc.made")} ${x.made.length}` : x.lines ? tr("pc.wrote", { n: x.lines }) : x.items?.length ? `${tr("pc.looked")} ${x.items.length}` : tr("pc.nothing"));
  const state = (x) => (x.state === "done" ? "ok" : x.state === "stopped" ? "wait" : "bad");
  const report = (x) => (x !== open ? "" : `<li class="as-rep"><div class="as-said">${open.state === "error" ? `<p class="cn-fix bad">${ico("alert", "sm")}<span>${esc(tr("as_v.e." + asKey(open.why)))}${open.ends ? ` ${esc(tr("as_v.until", { t: asWhen(open.ends) }))}` : ""}</span></p>` : open.state === "stopped" ? `<p class="meta">${esc(tr("as_v.stopped"))}</p>` : ""}
      ${made(open) && !open.items?.length ? `<div class="as-out">${made(open)}</div>` : ""}${open.said ? `<div class="as-text${open.items?.length ? " short" : ""}">${esc(open.said.replace(/\*\*|^#+ /gm, ""))}</div>` : ""}${asItems(open)}</div></li>`);
  return `<h2>${ico("clock", "sm")} ${esc(tr("as_v.last"))}</h2><ul class="as-list">${V.runs.slice(0, 12).map((x) => `<li><button type="button" class="${x === open ? "on" : ""} ${state(x)}" data-asrun="${x.id}" aria-pressed="${x === open}">${shows(x)}<span class="as-cap"><b>${ico(AS_JOBS.find((j) => j[0] === x.job)?.[1] || "robot", "sm")}${esc(tr("as_v.j." + x.job))}</b><small>${esc(x.state === "stopped" && !x.made.length ? tr("pc.stop") : brought(x))}</small><small>${esc(ago(new Date(x.at).toISOString()))}</small></span></button></li>${report(x)}`).join("")}</ul>`;
}
function asPaint() {
  const box = document.getElementById("asBox");
  if (!box) return renderHome(true);
  const V = as.v;
  if (!V || V.error) { box.innerHTML = V ? `<p class="cn-fix bad">${ico("alert", "sm")}<span>${esc(V.error)}</span></p>` : `<div class="skel skel-line"></div>`; return; }
  if (!document.getElementById("asAsk")) box.innerHTML = `<section class="sheet" id="asAsk"></section><section class="sheet" id="asWho"></section><section class="sheet" id="asRuns"></section>`;
  document.getElementById("asRuns").classList.toggle("on", Boolean(V.now));  // on a phone the job that runs comes first
  for (const [id, html] of [["asAsk", asAsk()], ["asWho", asWho()], ["asRuns", asRuns()]]) {
    const el = document.getElementById(id);
    if (el.asHtml === html) continue;
    const held = el.contains(document.activeElement) ? focusHeld() : null;
    const typing = el.contains(document.activeElement) && document.activeElement.matches("input"), list = el.querySelector("[data-keepscroll]")?.scrollTop;
    if (typing && el.asHtml) continue;  // never under somebody's fingers; the next change draws it
    el.innerHTML = html; el.asHtml = html;
    focusBack(held);
    const again = el.querySelector("[data-keepscroll]");
    if (again) again.scrollTop = V.now ? again.scrollHeight : list || 0;
  }
}
function renderAssistant() {
  $("#home").innerHTML = `<div class="pagehead">${crumbs([tr("nav.reels"), "#/"], [tr("nav.assistant")])}</div><div class="as" id="asBox"><div class="skel skel-line"></div></div>`;
  asPaint();
  if (!as.asked) { as.asked = true; asLoad(); }
}
async function asDo(what, sel) {
  as.busy = true; asPaint();
  try { as.v = await post("/api/assistant", what); if (what.action === "start") as.wish = ""; }
  catch (e) { toast(`${ico("alert", "sm")} ${esc(e.message)}`, 12000); await asLoad(); }
  as.busy = false; asPaint();
  if (sel) document.querySelector(sel)?.focus();
}
document.addEventListener("click", (e) => {
  const b = e.target.closest?.("[data-asjob], [data-asgo], [data-asstop], [data-asrun], [data-asfresh]");
  if (!b) return;
  const d = b.dataset;
  if (d.asjob) { as.job = d.asjob; lsSet("lc.as.job", as.job); asPaint(); return document.querySelector(`[data-asjob="${as.job}"]`)?.focus(); }
  if (d.asrun) { as.open = Number(d.asrun); asPaint(); document.querySelector(`[data-asrun="${d.asrun}"]`)?.focus({ preventScroll: true }); return document.querySelector(".as-rep")?.scrollIntoView({ block: "nearest", behavior: moCalm() ? "auto" : "smooth" }); }
  if ("asfresh" in d) return asLoad(true);
  if ("asstop" in d) return asDo({ action: "stop" });
  asDo({ action: "start", job: as.job, n: as.n[as.job] || AS_START[as.job], lang, ...(as.job === "reels" && as.where ? { where: as.where } : {}), ...(as.job !== "check" && as.wish.trim() ? { wish: as.wish.trim() } : {}) });
});
document.addEventListener("input", (e) => { if (e.target.matches?.("[data-aswish]")) as.wish = e.target.value; });
document.addEventListener("toggle", (e) => { if (e.target.matches?.(".as-set")) as.set = e.target.open; }, true);
document.addEventListener("change", (e) => {
  const t = e.target;
  if (t.matches?.("[data-asn]")) as.n[as.job] = Number(t.value);
  else if (t.matches?.("[data-asday]")) as.where = t.value;
  else if (t.matches?.("[data-asmodel]")) asDo({ action: "save", model: t.value }, "[data-asmodel]");
  else if (t.matches?.("[data-asfolder]")) { t.blur(); asDo({ action: "save", folder: t.value }); }
});
Object.assign(I18N.en, {
  "nav.assistant": "Assistant", "sub.assistant": "Assistant", "ft.assistant": "Your own Claude Code looks at your footage and makes drafts",
  "as_v.what": "What should it do?", "as_v.whatwhy": "The studio starts the Claude Code on this computer with your own sign-in. It sees your pictures through the studio, so they go to Claude, as when you show it a picture yourself. It uses your plan's usage, or your API key if you have set one.",
  "as_v.j.reels": "Make reels", "as_v.s.reels": "Looks at a day, tells what happened", "as_v.j.pictures": "Picture ideas", "as_v.s.pictures": "A small stage, your pictures, new words", "as_v.j.lines": "Write lines", "as_v.s.lines": "New words from your approved ones", "as_v.j.check": "Look at drafts", "as_v.s.check": "Says what to keep, mend or drop",
  "as_v.n.reels": "Reels", "as_v.n.pictures": "Films", "as_v.n.lines": "Lines", "as_v.n.check": "Drafts", "as_v.day": "Day", "as_v.anyday": "It chooses", "as_v.newn": "{n} new", "as_v.wish": "A wish", "as_v.wish.reels": "Something funny, or only the evening", "as_v.wish.pictures": "Only food, or very dry humour", "as_v.wish.lines": "About winter mornings",
  "as_v.go": "Start", "as_v.safe": "It makes drafts. Only you approve and post.", "as_v.who": "Claude Code", "as_v.whowhy": "The studio never sees your sign-in. When your plan's limit is reached, the job stops and says when it ends.",
  "as_v.again": "Check again", "as_v.ready": "Signed in", "as_v.missing": "Not installed", "as_v.signedout": "Not signed in", "as_v.docker": "Not from a container: connect it in Settings › Claude & API", "as_v.unknown": "Sign-in not known",
  "as_v.install": "Install Claude Code", "as_v.w.sevenday": "This week", "as_v.w.fivehour": "5 hours", "as_v.until": "until {t}", "as_v.set": "Model and account", "as_v.model": "Model", "as_v.own": "Its own choice", "as_v.folder": "Account folder", "as_v.usual": "The usual one",
  "as_v.folderwhy": "Two accounts on one computer? Claude Code keeps each in a folder of its own (CLAUDE_CONFIG_DIR). Write the folder of the one the studio should use.",
  "as_v.min": "{n} min", "as_v.stop": "Stop", "as_v.starting": "Starting", "as_v.last": "Last jobs", "as_v.none": "Nothing yet. A job takes 5 to 20 minutes.", "as_v.linesn": "{n} lines to approve", "as_v.stopped": "Stopped. What was made stays.", "as_v.ended": "The assistant is done.", "as_v.see": "See",
  "as_v.t.findhappenings": "Went through the days", "as_v.t.lookatpictures": "Looked at pictures", "as_v.t.makehappening": "Planned a reel", "as_v.t.renderreel": "Sent it to render", "as_v.t.reelstoryboard": "Read words beside pictures", "as_v.t.pictureideas": "Looked for picture ideas", "as_v.t.checkscript": "Checked the script", "as_v.t.savescript": "Kept a film as a draft", "as_v.t.wordbank": "Read your words", "as_v.t.addlines": "Saved lines",
  "as_v.t.checkplan": "Checked the plan", "as_v.t.checkwords": "Checked its words", "as_v.t.listreels": "Read the list of reels", "as_v.t.reeldetails": "Read a reel", "as_v.t.studiostatus": "Said hello to the studio",
  "as_v.sees": "What it looks at now", "as_v.chose": "The pictures it chose, in order", "as_v.seesnone": "It opens the studio", "as_v.seeswork": "At work", "as_v.seesreels": "The reels it looks at", "as_v.pics": "{n} pictures",
  "as_v.v.made": "New", "as_v.v.keep": "Keep", "as_v.v.mend": "Mend", "as_v.v.leave out": "Leave out",
  "as_v.e.limit": "Your plan's limit is reached.", "as_v.e.signedout": "Claude Code is not signed in any more.", "as_v.e.long": "It took too long and was stopped. Ask for less at once.", "as_v.e.failed": "It ended with an error.",
});
Object.assign(I18N.ja, {
  "nav.assistant": "アシスタント", "sub.assistant": "アシスタント", "ft.assistant": "お使いのClaude Codeが素材を見て、下書きを作ります",
  "as_v.what": "何を頼みますか？", "as_v.whatwhy": "このパソコンのClaude Codeを、あなたのサインインのまま起動します。写真はスタジオを通してClaudeに送られます（ご自分で見せるときと同じです）。プランの利用枠を使います（APIキーを設定している場合はその料金）。",
  "as_v.j.reels": "リールを作る", "as_v.s.reels": "その日を見て、出来事を伝えます", "as_v.j.pictures": "絵のアイデア", "as_v.s.pictures": "小さな舞台に、あなたの写真と新しい言葉", "as_v.j.lines": "言葉を書く", "as_v.s.lines": "承認済みの文から新しい一行を", "as_v.j.check": "下書きを見る", "as_v.s.check": "残す・直す・やめるを伝えます",
  "as_v.n.reels": "本数", "as_v.n.pictures": "本数", "as_v.n.lines": "行数", "as_v.n.check": "本数", "as_v.day": "日", "as_v.anyday": "おまかせ", "as_v.newn": "未公開 {n}", "as_v.wish": "希望", "as_v.wish.reels": "楽しい感じ、夜だけ、など", "as_v.wish.pictures": "食べ物だけ、まじめな顔の笑い、など", "as_v.wish.lines": "冬の朝について、など",
  "as_v.go": "始める", "as_v.safe": "作るのは下書きだけです。承認と投稿はあなたがします。", "as_v.who": "Claude Code", "as_v.whowhy": "サインインの情報をスタジオが見ることはありません。プランの上限に達すると止まり、いつ戻るかをお知らせします。",
  "as_v.again": "もう一度確認", "as_v.ready": "サインイン済み", "as_v.missing": "入っていません", "as_v.signedout": "サインインしていません", "as_v.docker": "コンテナからは使えません。設定 › Claude & API でつないでください", "as_v.unknown": "サインインの状態が分かりません",
  "as_v.install": "Claude Codeを入れる", "as_v.w.sevenday": "今週", "as_v.w.fivehour": "5時間", "as_v.until": "{t} まで", "as_v.set": "モデルとアカウント", "as_v.model": "モデル", "as_v.own": "おまかせ", "as_v.folder": "アカウントのフォルダ", "as_v.usual": "いつものフォルダ",
  "as_v.folderwhy": "1台で2つのアカウントを使う場合、Claude Codeはそれぞれを別のフォルダ（CLAUDE_CONFIG_DIR）に保存します。スタジオで使うほうのフォルダを書いてください。",
  "as_v.min": "{n}分", "as_v.stop": "止める", "as_v.starting": "準備中", "as_v.last": "これまでの仕事", "as_v.none": "まだありません。1回に5〜20分かかります。", "as_v.linesn": "承認待ちの言葉 {n}行", "as_v.stopped": "止めました。できた分は残っています。", "as_v.ended": "アシスタントの仕事が終わりました。", "as_v.see": "見る",
  "as_v.t.findhappenings": "日ごとの素材を確認", "as_v.t.lookatpictures": "写真を見ました", "as_v.t.makehappening": "リールを組み立て", "as_v.t.renderreel": "書き出しへ", "as_v.t.reelstoryboard": "言葉と映像を照合", "as_v.t.pictureideas": "絵のアイデアを探しました", "as_v.t.checkscript": "台本を点検", "as_v.t.savescript": "動画を下書きに", "as_v.t.wordbank": "言葉を読みました", "as_v.t.addlines": "言葉を保存",
  "as_v.t.checkplan": "構成を点検", "as_v.t.checkwords": "言葉を点検", "as_v.t.listreels": "リール一覧を確認", "as_v.t.reeldetails": "リールを確認", "as_v.t.studiostatus": "スタジオに接続",
  "as_v.sees": "いま見ている写真", "as_v.chose": "選んだ写真（この順に流れます）", "as_v.seesnone": "スタジオを開いています", "as_v.seeswork": "作業中", "as_v.seesreels": "いま見ているリール", "as_v.pics": "{n}枚",
  "as_v.v.made": "新しい", "as_v.v.keep": "このまま", "as_v.v.mend": "直す", "as_v.v.leave out": "使わない",
  "as_v.e.limit": "プランの上限に達しました。", "as_v.e.signedout": "Claude Codeのサインインが切れています。", "as_v.e.long": "時間がかかりすぎたため止めました。数を減らしてお試しください。", "as_v.e.failed": "エラーで終わりました。",
});
// A picture without a small copy leaves the strip (no handler in the page: the browser would not run it).
document.addEventListener("error", (e) => { if (e.target?.closest?.(".as-film")) e.target.remove(); }, true);
