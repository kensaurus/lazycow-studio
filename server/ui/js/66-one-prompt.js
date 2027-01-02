/* ---------- One prompt setup, on top of Settings › Overview (29 Dec 2026, docs/one-prompt-setup.md) ----------
   The owner: "let user connect it to their ai agent of their choice, write in natural language, and let the agent configure
   the console for them". One sentence here opens the canvas (67-canvas.js), where the chat goes on and the studio builds up
   piece by piece; any connected agent fills the same plan. One press sets it, one press undoes it. The rules are
   server/setup.mjs. This part keeps the plan's state, says a value as a person reads it, and sends the presses. */
var sp = { v: null, wish: lsGet("lc.sp.wish", ""), off: new Set(), busy: "", err: "", seen: "", again: false, asking: null, n: 0, has: [], hasAt: "" };
/** What a press or an answer gave back. A reading that was still on its way is older than this, and is thrown away. */
function spKeep(v) { sp.v = v; sp.n++; sp.seen = v.waiting?.id || ""; }
const spHere = () => page === "setup" && atHome();
/** Read the plan again. Pieces may come ten a second: one question at a time, and once more when news came meanwhile. */
function spLoad() {
  if (sp.asking) { sp.again = true; return sp.asking; }
  sp.asking = (async () => {
    do {
      sp.again = false; const n = sp.n;
      try { const v = await api(`/api/setup?plan=1&lang=${lang}`); if (n !== sp.n) { sp.again = true; continue; } sp.v = v; } catch (e) { sp.v = { waiting: null, last: null, groups: {}, ...sp.v, gone: e.message }; }  // while the studio starts again, what was known stays
      const w = sp.v.waiting, id = w?.id || "";
      if (id !== sp.seen) { if (id && w.by !== "chat" && !spHere() && !cvIsOpen()) toast(`${ico("check", "sm")} ${esc(tr("sp.come"))} <button type="button" class="linkish" data-cvopen data-kind="open">${esc(tr("as_v.see"))}</button>`, 12000); Object.assign(sp, { seen: id, off: new Set(), err: "" }); }
      spPaint(); spHas();
    } while (sp.again);
  })().finally(() => { sp.asking = null; });
  return sp.asking;
}
/** What a project that is set up has already. It takes half a second to read, so only the page that shows it asks, once after each change. */
function spHas() {
  const at = JSON.stringify([sp.v?.last?.id, sp.v?.last?.rows?.map((r) => r.state)]); if (!spHere() || sp.hasAt === at) return;
  sp.hasAt = at; api("/api/setup").then((o) => { sp.has = o.has || []; spPaint(); }, () => { sp.hasAt = ""; });
}
// Today is opened first, and it depends on this: is the project set up, and what is its first video? Asked before the page's other questions;
// at the back of their line a busy computer took over ten seconds, and a finished setup was offered once more (filmed, 30 Dec 2026).
if (/^(#\/?(home)?)?$/.test(location.hash)) spLoad();
const spSay = (x) => (x ? (lang === "ja" ? x.ja : x.en) || x.en || "" : "");
/** The words to paste into any other agent. */
const spPrompt = () => tr(cvSet() ? "sp.prompt2" : "sp.prompt", { w: sp.wish.trim() || tr("sp.promptw") });

/** A network's name, from the id its files go by (youtube-shorts). */
const spNet = (n) => NET_NAME[n] || NET_NAME[NETS.find((x) => chOf(x.id) === n)?.id] || n;
/** One value as a person reads it. */
function spVal(r, v) {
  const word = (s) => `<span>${esc(s)}</span>`, none = (k) => `<i>${esc(tr(k))}</i>`;
  if (r.set === "project.noPrices") return word(tr(v ? "sp.hidden" : "sp.shown"));  // "No prices in videos: Off > On" said no twice
  if (r.type === "switch") return word(tr(v ? "sp.on" : "sp.off"));
  if (r.set.startsWith("goals.") && v == null) return none(r.type === "filmday" ? "sp.none" : "sp.pace");
  if (v == null || v === "" || (Array.isArray(v) && !v.length)) return none("sp.none");
  if (r.type === "networks") return `<span class="sp-nets">${v.map((n) => `<span title="${esc(spNet(n))}">${netLogo(chOf(n))}<span class="sr">${esc(spNet(n))}</span></span>`).join("")}</span>`;
  if (r.type === "kinds") return word(v.map((k) => spSay(r.show?.names?.[k]) || k).join(", "));
  if (r.type === "choice") return word(tr("sp.l." + v));
  if (r.type === "place") return word(`${v.names?.[0] || `${v.lat.toFixed(3)}, ${v.lon.toFixed(3)}`} · ${v.radiusKm} km`);
  if (r.type === "filmday") return word([v.day, v.time, v.what].filter(Boolean).join(" · "));
  if (r.type === "preset") return word(spSay(r.show?.title) || String(v).replace(/-/g, " "));
  if (r.type === "theme") return `<span class="sp-theme"><b>${esc(v.title)}</b><q>${esc(v.hook)}</q>${v.lines.map((l) => `<span>${esc(l)}</span>`).join("")}</span>`;
  if (r.set === "plan.hour") return word(`${String(v).padStart(2, "0")}:00`);
  return word(Array.isArray(v) ? v.join(", ") : r.type === "timezone" ? v.replace(/_/g, " ") : String(v));
}
const SP_STATE = { set: ["check", "ok"], back: ["refresh", "wait"], failed: ["alert", "bad"], changed: ["alert", "wait"], kept: ["alert", "wait"], out: ["x", "wait"] };
function spRow(r, ask) {
  const st = SP_STATE[r.state], change = `<span class="sp-ch">${r.adds || r.was === "" || r.was === null && !r.set.startsWith("goals.") || r.was?.length === 0 ? "" : `<s>${spVal(r, r.was)}</s>${ico("chev-r", "sm")}`}<b class="sp-to">${spVal(r, r.to)}</b></span>`;
  const body = `<span class="sp-what">${esc(spSay(r.what))}</span>${change}${r.why && ask ? `<small>${esc(r.why)}</small>` : ""}${st && r.state !== "set" ? `<small class="${st[1]}">${esc(tr("sp.r." + r.state))}${r.problem ? ` ${esc(r.problem)}` : ""}</small>` : ""}`;
  return ask ? `<li><label><input type="checkbox" data-sprow="${esc(r.key)}" ${sp.off.has(r.key) ? "" : "checked"}>${body}</label></li>` : `<li class="${st?.[1] || ""}"><div>${ico(st?.[0] || "x", "sm")}${body}</div></li>`;
}
const spRows = (p, ask) => Object.entries(sp.v.groups).map(([g, name]) => { const rows = p.rows.filter((r) => r.group === g); return rows.length ? `<section><h3>${esc(spSay(name))}</h3><ul>${rows.map((r) => spRow(r, ask)).join("")}</ul></section>` : ""; }).join("");
const spLeft = (p) => (p.left.length ? `<div class="sp-left"><b>${esc(tr("sp.left"))}</b>${p.left.map((l) => `<a class="btn" href="${escUrl(l.page)}" data-kind="open" title="${esc(l.why)}">${esc(spSay(l.what))}</a>`).join("")}</div>` : "");
const spErr = () => (sp.err ? `<p class="cn-fix bad" role="alert">${ico("alert", "sm")}<span>${esc(sp.err)}</span></p>` : "");

/** A plan with something in it. Opening "Ask me" and closing it again leaves a talk with no rows: the box stays as it was (1 Jan 2027). */
const spWaits = () => (sp.v?.waiting?.rows?.length ? sp.v.waiting : null);
/** A plan that waits: how far it is, and the way back to it. */
const spPlan = (p) => `<h2>${esc(p.summary || tr("sp.plan"))}</h2>${spErr()}<p class="sp-wish">${esc(tr(p.rows.length === 1 ? "sp.n1" : "sp.nn", { n: p.rows.length }))}</p>
    <div class="sp-do"><button type="button" class="primary big" data-cvopen data-kind="open">${ico("sparkle", "sm")}${esc(tr("sp.carry"))}</button><button type="button" data-spdrop="${esc(p.id)}" data-kind="drop">${esc(tr("sp.drop"))}</button></div>`;
/** What the last plan did, with its undo, until it is two weeks old. */
function spLast(p) {
  if (!p || Date.now() - p.done > 14 * 864e5) return "";
  const set = p.rows.filter((r) => r.state === "set").length, bad = p.rows.filter((r) => ["failed", "changed", "kept"].includes(r.state)).length;
  return `<details class="sp-last"${bad ? " open" : ""}><summary>${ico(p.undone ? "refresh" : bad ? "alert" : "check", "sm")}<b>${esc(p.undone ? tr("sp.undone") : tr(set === 1 ? "sp.done1" : "sp.donen", { n: set }))}</b>${bad ? `<em>${esc(tr("sp.badn", { n: bad }))}</em>` : ""}<span class="meta">${esc(ago(new Date(p.undone || p.done).toISOString()))}</span></summary><div class="sp-rows">${spRows(p, false)}</div></details>
    ${p.undone ? "" : `<div class="sp-do">${spLeft(p)}${set ? `<button type="button" data-spundo="${esc(p.id)}" data-kind="quiet" ${sp.busy ? "disabled" : ""}>${sp.busy === "undo" ? `<span class="spin"></span>` : ico("undo", "sm")}${esc(tr("sp.undo"))}</button>` : ""}</div>`}`;
}
function spStart() {
  const a = sp.v.away;
  return `${a?.n ? `<p class="sp-wish">${esc(tr("sp.away", { n: a.n }))} <button type="button" class="linkish" data-spback="${esc(a.id)}">${esc(tr("sp.bring"))}</button></p>` : ""}<h2><label for="spWish">${esc(tr(cvIs().length ? "sp.t2" : "sp.t"))}</label>${why("sp.why")}</h2>${spErr()}
    <form data-spform="1"><textarea id="spWish" rows="2" maxlength="600" placeholder="${esc(tr(cvIs().length ? "sp.ph2" : "sp.ph"))}">${esc(sp.wish)}</textarea>
      <div class="sp-do"><button type="submit" class="primary big" data-kind="ai">${ico("sparkle", "sm")}${esc(tr("sp.make"))}</button><button type="button" data-copy="spPrompt" data-kind="send">${ico("copy", "sm")}${esc(tr("sp.copy"))}</button><a href="#/keys/connect">${esc(tr("sp.connect"))} ›</a></div></form>
    <pre id="spPrompt" hidden>${esc(spPrompt())}</pre><p class="as-safe">${ico("shield", "sm")} ${esc(tr("sp.safe"))}</p>`;
}
const spHtml = () => (!sp.v ? `<p class="meta" role="status"><span class="spin"></span> ${esc(tr("sp.look"))}</p>` : spWaits() ? spPlan(sp.v.waiting) : spStart() + spLast(sp.v.last));
/** The box on Settings › Overview (56-setup.js). It draws itself again on its own news and keeps what is being typed. */
function spBox() {
  if (sp.v) spHas(); else spLoad();
  return `<section class="sp${spWaits() ? " has" : ""}" id="spBox" aria-live="polite">${spHtml()}</section>`;
}
function spPaint() {
  cvPaint();
  const box = spHere() && document.getElementById("spBox");
  if (!box) return;
  const html = spHtml();
  if (box.spHtml === html) return;
  const held = focusHeld();
  box.innerHTML = html; box.spHtml = html;
  box.classList.toggle("has", Boolean(spWaits()));
  focusBack(held);
}
async function spDo(action, id, more = {}) {
  sp.busy = action === "apply" ? "go" : action; sp.err = ""; spPaint();
  let zone = false;
  try {
    const was = sp.v;
    spKeep(await post("/api/setup", { action, id, ...more }));
    if (action === "drop" || action === "back") { sp.busy = ""; if (action === "drop" && cvIsOpen()) cvBox().close(); if (action === "drop") toast(`${esc(tr("sp.gone"))} <button type="button" class="linkish" data-spback="${esc(sp.v.away?.id || "")}">${esc(tr("sp.bring"))}</button>`, 12000); else cvOpen(); return spPaint(); }
    zone = (action === "apply" ? sp.v.last : was.last)?.rows.some((r) => r.set === "project.timezone" && ["set", "back"].includes(sp.v.last.rows.find((x) => x.set === r.set)?.state));
    if (action === "apply") { sp.wish = ""; lsSet("lc.sp.wish", ""); }
  } catch (e) { sp.err = e.message; sp.busy = ""; spPaint(); return spLoad(); }
  const since = sp.v.last.undone || sp.v.last.done;
  // Name, networks, level, themes: most of the page follows them, so it is read again whole; after a new time zone, once the studio is back.
  if (action === "apply") await cvEnd();
  if (!zone) return location.reload();
  spPaint(); toast(`${ico("clock", "sm")} ${esc(tr("sys.restarting"))}`, 20000);
  for (let n = 0; n < 40; n++) {
    await new Promise((r) => setTimeout(r, 2000));
    try { const a = await (await fetch("/api/health", { cache: "no-store" })).json(); if (Date.parse(a.started) > since) { await cvWarm(); return location.reload(); } } catch { /* still restarting */ }
  }
  sp.busy = ""; sp.err = tr("sys.restartfail"); spPaint();
}
document.addEventListener("input", (e) => {
  if (e.target.id !== "spWish") return;
  sp.wish = e.target.value; lsSet("lc.sp.wish", sp.wish);
  const p = document.getElementById("spPrompt"); if (p) p.textContent = spPrompt();
});
document.addEventListener("change", (e) => {
  const t = e.target; if (!t.matches?.("[data-sprow]")) return;
  sp.off[t.checked ? "delete" : "add"](t.dataset.sprow); spPaint();
});
document.addEventListener("submit", (e) => {
  if (!e.target.matches?.("[data-spform]")) return;
  e.preventDefault(); cvOpen(sp.wish.trim());
});
document.addEventListener("click", (e) => {
  const d = e.target.closest?.("[data-spgo], [data-spdrop], [data-spback], [data-spundo]")?.dataset; if (!d) return;
  if (d.spdrop) return spDo("drop", d.spdrop);
  if (d.spback) return spDo("back", d.spback);
  if (d.spundo) return spDo("undo", d.spundo);
  spDo("apply", d.spgo, { only: sp.v.waiting.rows.map((r) => r.key).filter((k) => !sp.off.has(k)) });
});
Object.assign(I18N.en, {
  "sp.t2": "Change it in a chat", "sp.ph2": "Post on LinkedIn too, three videos a week.",
  "sp.t": "Set it up in a chat", "sp.why": "Say what you do and how you would like it. With each answer, your studio builds up in front of you. It never signs in, spends, approves or posts.",
  "sp.ph": "I run a small bakery in Lyon. Two short videos a week, on Instagram and TikTok, no prices.", "sp.make": "Start", "sp.copy": "Copy for my own agent", "sp.connect": "Connect an agent", "sp.safe": "Nothing changes until you press. One press undoes it.",
  "sp.prompt2": "Help me with my Lazycow Studio. It is in use already. Read setup_options, then ask me what I want to change or cannot find, and keep all the rest. Send a change with propose_setup and add: true: I see it in the studio. Do not change anything yourself: I press the button there. Here is what I want: {w}",
  "sp.prompt": "Set up Lazycow Studio for me. Read setup_options, then ask me short questions, one at a time, at most four. After each answer send what you learned with propose_setup and add: true: I watch the plan grow in the studio. Do not change anything yourself: I press the button there. Here is what I want: {w}", "sp.promptw": "(say what you do and how you would like it)", "sp.plan": "Your plan", "sp.come": "A setup plan waits for you.", "sp.go1": "Set it up: 1 change", "sp.gon": "Set it up: {n} changes", "sp.drop": "Throw this plan away", "sp.gone": "The plan is thrown away.", "sp.bring": "Bring it back", "sp.away": "You threw away a plan with {n} changes.", "sp.zone": "The new time zone restarts the studio. The page comes back by itself.", "sp.left": "Yours to do", "sp.undo": "Undo all", "sp.undone": "Undone", "sp.done1": "1 setting changed", "sp.donen": "{n} settings changed", "sp.badn": "{n} not",
  "sp.on": "On", "sp.off": "Off", "sp.hidden": "Not shown", "sp.shown": "Shown", "sp.none": "None", "sp.pace": "Your own pace", "sp.l.simple": "The few you need", "sp.l.full": "Every tool",
  "sp.r.back": "Put back.", "sp.r.failed": "Not set.", "sp.r.changed": "You changed this meanwhile, so it stays.", "sp.r.kept": "You changed this since, so it stays.", "sp.r.out": "Left out.",
  "sp.look": "Looking",
  "sp.carry": "Carry on",
  "sp.n1": "1 change waits for you.",
  "sp.nn": "{n} changes wait for you.",
});
Object.assign(I18N.ja, {
  "sp.t2": "話しながら設定を変える", "sp.ph2": "LinkedInにも投稿したい。週に3本で。",
  "sp.t": "話しながら設定する", "sp.why": "お仕事や希望を書いてください。短い質問に答えるたびに、スタジオが目の前で組み上がります。サインイン、支払い、承認、投稿はしません。",
  "sp.ph": "金沢で小さなパン屋をしています。週2本の短い動画をInstagramとTikTokに。値段は出しません。", "sp.make": "始める", "sp.copy": "自分のエージェント用にコピー", "sp.connect": "エージェントをつなぐ", "sp.safe": "押すまで何も変わりません。一度で元に戻せます。",
  "sp.prompt2": "使っているLazycow Studioのことで、手伝ってください。setup_optionsを読み、変えたいことや見つからないものを私に聞いてください。ほかの設定はそのままにしてください。変更は、propose_setupをadd: trueで送ってください。スタジオの画面に出ます。自分では何も変えないでください（ボタンは私が押します）。希望はこちらです：{w}",
  "sp.prompt": "Lazycow Studioを設定してください。setup_optionsを読み、短い質問を一つずつ、4つまでしてください。答えるたびに、propose_setupをadd: trueで送ってください。計画はスタジオの画面で組み上がります。自分では何も変えないでください（ボタンは私が押します）。希望はこちらです：{w}", "sp.promptw": "（お仕事と希望を書いてください）", "sp.plan": "設定の計画", "sp.come": "設定の計画ができました。", "sp.go1": "1件を設定する", "sp.gon": "{n}件を設定する", "sp.drop": "この計画をやめる", "sp.gone": "計画をやめました。", "sp.bring": "元に戻す", "sp.away": "{n}件の計画をやめました。", "sp.zone": "時間帯が変わるとスタジオが再起動します。ページは自動で戻ります。", "sp.left": "ご自分ですること", "sp.undo": "すべて元に戻す", "sp.undone": "元に戻しました", "sp.done1": "1件を変更しました", "sp.donen": "{n}件を変更しました", "sp.badn": "{n}件は未設定",
  "sp.on": "オン", "sp.off": "オフ", "sp.hidden": "出さない", "sp.shown": "出す", "sp.none": "なし", "sp.pace": "自分のペース", "sp.l.simple": "必要なものだけ", "sp.l.full": "すべての道具",
  "sp.r.back": "元に戻しました。", "sp.r.failed": "設定できませんでした。", "sp.r.changed": "その間に変更されたため、そのままです。", "sp.r.kept": "その後に変更されたため、そのままです。", "sp.r.out": "外しました。",
  "sp.look": "読み込んでいます",
  "sp.carry": "続きをする",
  "sp.n1": "1件の変更があなたを待っています。",
  "sp.nn": "{n}件の変更があなたを待っています。",
});
