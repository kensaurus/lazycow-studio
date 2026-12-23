/* ---------- Connect Mushi: every app at once (23 Dec 2026) ----------
   One window for all apps, so nobody copies a code for each. It asks Mushi for a sign-in (POST /api/product/mushi/signin,
   py/studio/mushi_signin.py), shows the page to approve it on and its code, and looks every few seconds. After the approval: every app beside
   the Mushi project it seems to be, to correct, and one button that connects them and sends the videos they have. An
   older Mushi, or one app with a code: the code box of 39-app-mushi.js. Keys mc.*. */
Object.assign(I18N.en, {
  "mc.open": "Connect Mushi", "mc.title": "Connect Mushi", "mc.close": "Close", "mc.why": "Your team can watch the app videos in Mushi. Lazycow gets the list of your apps there and a place for their videos, nothing else.",
  "mc.go": "Approve in Mushi", "mc.code": "Mushi shows this code", "mc.wait": "Waiting for your approval…", "mc.ask": "Asking Mushi…", "mc.denied": "It was denied in Mushi. Nothing was connected.", "mc.ended": "Time is up. Start again.", "mc.retry": "Start again",
  "mc.paste": "Use a code instead", "mc.own": "I run my own Mushi", "mc.ownurl": "Its API address", "mc.use": "Use it",
  "mc.pick": "Is each app beside its project?", "mc.none": "Leave out", "mc.stays": "Stays with {p}", "mc.site": "Opens {s}", "mc.to": "Mushi project of {a}", "mc.is": "Connected", "mc.no": "No Mushi projects there yet. Make one in Mushi, then start again.",
  "mc.send": "Send the {n} finished videos too", "mc.do": "Connect {n} apps", "mc.do1": "Connect 1 app", "mc.doing": "Connecting…", "mc.sending": "Sending video {i} of {n}…", "mc.keep": "Leave this page open until it is done.",
  "mc.done": "Connected: {n}", "mc.sent": "Videos sent: {n}", "mc.not": "{a}: {e}", "mc.watch": "Watch in Mushi", "mc.ok": "Done",
});
Object.assign(I18N.ja, {
  "mc.open": "Mushiとつなぐ", "mc.title": "Mushiとつなぐ", "mc.close": "閉じる", "mc.why": "アプリの動画をMushiでチームのみんなが見られます。Lazycowが受け取るのは、アプリの一覧と動画の置き場所だけです。",
  "mc.go": "Mushiで承認する", "mc.code": "Mushiに同じコードが出ます", "mc.wait": "承認を待っています…", "mc.ask": "Mushiに問い合わせ中…", "mc.denied": "Mushiで拒否されました。何も接続していません。", "mc.ended": "時間切れです。もう一度始めてください。", "mc.retry": "もう一度始める",
  "mc.paste": "コードでつなぐ", "mc.own": "自分のMushiを使っている", "mc.ownurl": "APIのアドレス", "mc.use": "これを使う",
  "mc.pick": "アプリとプロジェクトの組み合わせは合っていますか？", "mc.none": "つながない", "mc.stays": "{p}のまま", "mc.site": "開くサイト：{s}", "mc.to": "{a}のMushiプロジェクト", "mc.is": "接続済み", "mc.no": "Mushiにプロジェクトがまだありません。Mushiで作ってから、もう一度始めてください。",
  "mc.send": "できている動画{n}本も送る", "mc.do": "{n}個のアプリをつなぐ", "mc.do1": "1個のアプリをつなぐ", "mc.doing": "接続中…", "mc.sending": "動画を送信中（{i}/{n}）…", "mc.keep": "終わるまでこのページを開いておいてください。",
  "mc.done": "接続したアプリ：{n}", "mc.sent": "送った動画：{n}", "mc.not": "{a}：{e}", "mc.watch": "Mushiで見る", "mc.ok": "完了",
});
const MC = { at: "ask", got: null, want: {}, send: true, err: "", bad: [], done: [], sent: 0, i: 0, n: 0, run: 0, api: "" };
try { MC.api = localStorage.getItem("studio.mushiApi") || ""; } catch { /* private mode */ }  // the Mushi this person runs, as they typed it
const mcBox = () => document.getElementById("mcBox");
const mcAsk = (what, more = {}) => post("/api/product/mushi/signin", { do: what, ...more });
/** The button under the list of apps. It stays when all are connected: a key can be taken back in Mushi. */
const mcButton = (kits) => (kits.length ? `<button type="button" class="ve-add" data-mcopen="1" data-kind="open" title="${esc(tr("mc.open"))}">${ico("send", "sm")}${esc(tr("mc.open"))}</button>` : "");
function mcOpen() {
  let box = mcBox();
  if (!box) {
    box = Object.assign(document.createElement("dialog"), { id: "mcBox", className: "vc mc" });
    box.setAttribute("aria-labelledby", "mcTitle");
    document.body.append(box);
    box.addEventListener("close", () => { if (MC.at === "wait" || MC.at === "ask") MC.run++; });
    box.addEventListener("click", mcClick);
    box.addEventListener("change", mcChange);
    box.addEventListener("submit", (e) => { e.preventDefault(); MC.api = String(new FormData(e.target).get("api") || "").trim(); mcStart(true); });
  }
  if (!box.open) box.showModal();
  if (MC.at === "doing") return mcPaint();
  mcStart();
}
async function mcStart(again = false) {
  const run = ++MC.run;
  Object.assign(MC, { at: "ask", got: null, err: "", bad: [], done: [], sent: 0 }); mcPaint();
  try {
    if (again) await mcAsk("stop");
    const got = await mcAsk("start", MC.api ? { api: MC.api } : {});
    if (run !== MC.run) return;
    Object.assign(MC, { at: "wait", got }); mcPaint();
    try { if (MC.api) localStorage.setItem("studio.mushiApi", MC.api); else localStorage.removeItem("studio.mushiApi"); } catch { /* private mode */ }
    let next = got.state === "ready" ? 0 : got.every;
    while (run === MC.run && mcBox()?.open) {
      await new Promise((ok) => setTimeout(ok, next * 1000));
      if (run !== MC.run || !mcBox()?.open) return;
      next = got.every;
      let now;
      try { now = await mcAsk("check"); } catch (err) { if (err.code !== "unreachable") throw err; continue; }  // the net went away for a moment
      if (run !== MC.run) return;
      if (now.state === "waiting") {
        if (now.code !== MC.got.code) { MC.got = now; mcPaint(); }  // begun again in another tab
        continue;
      }
      if (now.state !== "ready") Object.assign(MC, { at: "over", err: tr(now.state === "denied" ? "mc.denied" : "mc.ended") });
      else Object.assign(MC, { at: "pick", got: now, want: Object.fromEntries(now.apps.filter((a) => !a.connected).map((a) => [a.name, a.project])) });
      return mcPaint();
    }
  } catch (err) { if (run === MC.run) { Object.assign(MC, { at: "over", err: err.message }); mcPaint(); } }
}
const mcChosen = () => (MC.got?.apps || []).filter((a) => a.connected ? a.videos.length : MC.want[a.name]);
async function mcGo() {
  const apps = Object.fromEntries(Object.entries(MC.want).filter(([, p]) => p));
  const had = MC.send ? mcChosen().filter((a) => a.connected).flatMap((a) => a.videos) : [];
  Object.assign(MC, { at: "doing", n: 0, i: 0, bad: [], done: [], sent: 0 }); mcPaint();
  try {
    if (Object.keys(apps).length) {
      const r = await mcAsk("choose", { apps });
      Object.assign(MC, { done: r.connected, bad: r.failed.map((f) => tr("mc.not", { a: f.app, e: f.why })) });
    }
    const films = MC.send ? [...had, ...MC.done.flatMap((d) => d.videos)] : [];
    MC.n = films.length;
    for (const f of films) {
      MC.i++; mcPaint();
      try { await post("/api/product/mushi", { do: "send", ...f }); MC.sent++; } catch (err) { MC.bad.push(tr("mc.not", { a: f.name, e: err.message })); }
    }
  } catch (err) { MC.bad.push(err.message); }
  MC.at = "done"; mcPaint();
  try {  // the list and the open app say it too
    const [view, kit] = await Promise.all([api("/api/product"), PV.kit ? api(`/api/product/kit?name=${encodeURIComponent(PV.kit.name)}`) : null]);
    PV.view = view;
    if (kit && PV.kit?.name === kit.name) PV.kit.mushi = kit.mushi;
    if (page !== "product") return;
    pvPaintAct();
  } catch { /* shown the next time the page is opened */ }
}
function mcClick(e) {
  const hit = (s) => e.target.closest?.(s);
  if (e.target === mcBox() || hit("[data-mcclose]")) return mcBox().close();
  if (hit("[data-mcretry]")) return mcStart(true);
  if (hit("[data-mcgo]")) return mcGo();
  if (hit("[data-mcpaste]")) { mcBox().close(); Object.assign(PM, { open: true, err: "" }); pvPaintAct(); document.getElementById("pmCode")?.focus(); }
}
function mcChange(e) {
  if (e.target.id === "mcSend") MC.send = e.target.checked;
  else if (e.target.dataset.mcapp) MC.want[e.target.dataset.mcapp] = e.target.value;
  else return;
  mcPaint();
}
function mcRow(a) {
  const kit = (PV.view?.kits || []).find((k) => k.name === a.name), pic = kit?.logo || kit?.thumb, p = MC.want[a.name] || "";
  return `<li class="${a.connected || a.elsewhere || p ? "on" : ""}">${pic ? `<img src="${pvFile(a.name, pic)}" alt="" width="36" height="36">` : `<span class="ve-ph">${ico("phone", "sm")}</span>`}<b>${esc(a.app)}</b><i aria-hidden="true">→</i>
    ${a.connected ? `<span class="mc-is">${ico("check", "sm")} ${esc(a.connected)}<span class="sr"> ${esc(tr("mc.is"))}</span></span>`
      : `<select data-mcapp="${esc(a.name)}" aria-label="${esc(tr("mc.to", { a: a.app }))}"><option value="">${esc(a.elsewhere ? tr("mc.stays", { p: a.elsewhere }) : tr("mc.none"))}</option>${MC.got.projects.map((x) => `<option value="${esc(x.id)}" ${x.id === p ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select>`}</li>`;
}
function mcPaint() {
  const box = mcBox(), g = MC.got || {};
  if (!box?.open) return;
  const had = document.activeElement, back = had?.closest?.("#mcBox") && (had.dataset.mcapp ? `[data-mcapp="${CSS.escape(had.dataset.mcapp)}"]` : had.id ? `#${had.id}` : ""), top = box.querySelector(".mc-body")?.scrollTop || 0;
  const say = (key, more = {}) => `<p class="mc-say" role="status"><span class="spin"></span> ${esc(tr(key, more))}</p>`;
  const pair = `<div class="mc-pair" aria-hidden="true"><span>${ico("clapper")}</span><i class="${MC.at === "wait" ? "run" : ""}"></i><span>${ico("send")}</span></div>`;
  const paste = PV.kit && !PV.kit.mushi && PV.kit.renders?.[pvKey()] ? `<button type="button" class="linkbtn" data-mcpaste="1">${esc(tr("mc.paste"))}</button>` : "";
  const own = `<details class="mc-own" ${MC.api ? "open" : ""}><summary>${esc(tr("mc.own"))}</summary><form class="pm-row"><input name="api" type="url" aria-label="${esc(tr("mc.ownurl"))}" placeholder="https://…/functions/v1/api" autocomplete="off" value="${esc(MC.api)}"><button type="submit" class="small" data-kind="do">${esc(tr("mc.use"))}</button></form></details>`;
  const bad = MC.bad.length ? `<ul class="mc-bad" role="alert">${MC.bad.map((x) => `<li class="warnline">${ico("alert", "sm")} ${esc(x)}</li>`).join("")}</ul>` : "";
  let main = "", foot = "";
  if (MC.at === "ask") main = pair + say("mc.ask");
  if (MC.at === "wait") {
    main = `${pair}<p class="mc-code"><small>${esc(tr("mc.code"))}</small><b>${esc(g.code)}</b></p><a class="btn primary big" data-kind="open" id="mcGo" href="${escUrl(g.url)}" target="_blank" rel="noopener">${esc(tr("mc.go"))}</a>${g.site ? `<p class="meta">${esc(tr("mc.site", { s: g.site }))}</p>` : ""}${say("mc.wait")}`;
    foot = `<span class="mc-links">${paste}${why("mc.why")}</span>${own}`;
  }
  if (MC.at === "over") { main = `${pair}<p class="warnline" role="alert">${ico("alert", "sm")} ${esc(MC.err)}</p><button type="button" class="primary" data-mcretry="1" data-kind="do" id="mcRetry">${ico("refresh", "sm")}${esc(tr("mc.retry"))}</button>`; foot = `<span class="mc-links">${paste}</span>${own}`; }
  if (MC.at === "pick") {
    const n = Object.values(MC.want).filter(Boolean).length, films = mcChosen().reduce((t, a) => t + a.videos.length, 0);
    main = g.projects.length ? `<p class="mc-q">${esc(tr("mc.pick"))}</p><ul class="mc-apps">${g.apps.map(mcRow).join("")}</ul>` : `<p class="warnline">${ico("info", "sm")} ${esc(tr("mc.no"))}</p>`;
    foot = `${films ? `<label><input type="checkbox" id="mcSend" ${MC.send ? "checked" : ""}> ${esc(tr("mc.send", { n: films }))}</label>` : "<span></span>"}<button type="button" class="primary" data-mcgo="1" id="mcDo" data-kind="send" ${n || (films && MC.send) ? "" : "disabled"}>${esc(n ? tr(n === 1 ? "mc.do1" : "mc.do", { n }) : tr("pm.send"))}</button>`;
  }
  if (MC.at === "doing") main = `${pair}${MC.n ? `<progress max="${MC.n}" value="${MC.i - 1}" aria-label="${esc(tr("mc.sending", { i: MC.i, n: MC.n }))}"></progress>${say("mc.sending", { i: MC.i, n: MC.n })}<p class="meta">${esc(tr("mc.keep"))}</p>` : say("mc.doing")}${bad}`;
  if (MC.at === "done") {
    main = `${MC.done.length || MC.sent ? `<p class="mc-ok">${ico("check")}</p>` : ""}${MC.done.length ? `<p><b>${esc(tr("mc.done", { n: MC.done.length }))}</b></p>` : ""}${MC.sent ? `<p>${esc(tr("mc.sent", { n: MC.sent }))}</p>` : ""}${bad}`;
    const view = MC.done.find((d) => d.view)?.view;
    foot = `${view ? `<a class="btn" data-kind="open" href="${escUrl(view)}" target="_blank" rel="noopener">${esc(tr("mc.watch"))}</a>` : "<span></span>"}<button type="button" class="primary" data-mcclose="1" data-kind="do">${ico("check", "sm")}<span>${esc(tr("mc.ok"))}</span></button>`;
  }
  box.innerHTML = `<h3 id="mcTitle">${ico("send")}<span>${esc(tr("mc.title"))}</span><button type="button" class="icon" data-kind="quiet" data-mcclose="1" aria-label="${esc(tr("mc.close"))}">${ico("x", "sm")}</button></h3><div class="mc-body ${MC.at === "pick" ? "" : "mid"}">${main}</div>${foot ? `<div class="vc-foot">${foot}</div>` : ""}`;
  box.querySelector(".mc-body").scrollTop = top;
  if (back) box.querySelector(back)?.focus();
}
document.addEventListener("click", (e) => { if (e.target.closest?.("[data-mcopen]")) mcOpen(); });
