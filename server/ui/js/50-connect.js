/* ---------- Settings › Claude & API (24 Dec 2026) ----------
   Is the line from an AI app to the studio working, and if not, which part: the app, its MCP server, the studio, the
   project. Test starts the same command the page tells people to copy (POST /api/agent/test) and ticks four things. Below
   it: the settings to copy, one tab per app, and the last calls that arrived (GET /api/agent/calls). The API token is never
   shown: a snippet that needs it has the setting's name in its place. docs/mcp.md has the same in words. */
var cn = { app: lsGet("lc.cn.app", "claude"), all: true, js: false, bad: false, test: null, busy: false, v: null, open: 0, timer: 0 };  // var: 11-settings-accounts.js draws connectCard()
const CN_APPS = [["claude", "Claude Code"], ["desktop", "Claude Desktop"], ["cursor", "Cursor"], ["vscode", "VS Code"], ["other", ""], ["script", ""]];
const CN_FIX = ["no_start", "ended", "not_mcp", "timeout", "bad_port", "not_running", "other_program", "no_token", "wrong_token", "no_tools"];
const CN_CODES = ["bad_input", "bad_json", "no_token", "forbidden", "not_found", "wrong_method", "conflict", "busy", "locked", "too_big", "rate_limited"];
const cnHere = () => page === "keys" && keysSec === "connect";
/** What an app has to be given: the command, its arguments and the settings the MCP server cannot find by itself. */
function cnServer() {
  const c = CONNECT, win = /Windows/.test(navigator.userAgent);
  // In a container the paths are the container's own, and Windows starts nothing out of a Store program's folder for another
  // app: there the app starts the published package instead.
  const [command, args] = !c.docker && !c.store ? [c.node, [c.mcp]] : win ? ["cmd", ["/c", "npx", "-y", "lazycow", "mcp"]] : ["npx", ["-y", "lazycow", "mcp"]];
  const env = { ...(c.env || (c.port !== 4317 ? { STUDIO_PORT: String(c.port) } : {})), ...(c.token && (c.tokenByHand || c.docker) ? { STUDIO_API_TOKEN: tr("cn_v.token") } : {}) };
  return { name: c.port === 4317 ? "lazycow" : `lazycow-${c.port}`, command, args, env, hasEnv: Object.keys(env).length > 0 };
}
/** The text one tab copies. */
function cnSnippet(app) {
  const c = CONNECT, s = cnServer(), q = (x) => (/[\s\\]/.test(x) ? `"${x}"` : x);
  const entry = { command: s.command, args: s.args, ...(s.hasEnv ? { env: s.env } : {}) };
  if (app === "claude") return `claude mcp add ${cn.all ? "--scope user " : ""}${s.name}${Object.entries(s.env).map(([k, v]) => ` -e ${k}=${q(v)}`).join("")} -- ${[s.command, ...s.args].map(q).join(" ")}`;
  if (app === "vscode") return JSON.stringify({ servers: { [s.name]: { type: "stdio", ...entry } } }, null, 2);
  if (app === "other") return `claude mcp add ${s.name} -- ssh ${tr("cn_v.host")} ${c.docker ? "docker exec -i lazycow-studio-1 node server/mcp.mjs" : `node ${q(c.mcp)}`}`;
  if (app === "script") {
    const url = `${location.origin}/api/about`, token = tr("cn_v.token");
    return cn.js ? `const r = await fetch("${url}"${c.token ? `, {\n  headers: { authorization: "Bearer ${token}" },\n}` : ""});\nconsole.log(await r.json());` : `curl ${c.token ? `-H "Authorization: Bearer ${token}" ` : ""}${url}`;
  }
  return JSON.stringify({ mcpServers: { [s.name]: entry } }, null, 2);
}
/* The line itself: four boxes, each with its state in a word. */
function cnLine() {
  const c = CONNECT, app = cn.v?.app, steps = cn.test?.steps || [], bad = steps.find((s) => s.state === "bad");
  const old = app?.version && c.version && app.version !== c.version;
  const box = (icon, name, state, word, sub = "") => `<li class="cn-box ${state}"><span class="cn-mark">${ico(icon, "sm")}</span><b>${esc(name)}</b><em>${ico(state === "ok" ? "check" : state === "bad" || state === "warn" ? "alert" : "clock", "sm")}${esc(word)}</em><span class="meta">${sub}</span></li>`;
  const st = !bad || ["server", "tools"].includes(bad.id) ? ["ok", tr("cn_v.s.ok")] : ["bad", tr(bad.id === "token" ? "cn_v.s.token" : "cn_v.s.bad")];
  const server = bad?.id === "server" ? ["bad", tr("cn_v.s.bad")] : old ? ["warn", tr("cn_v.s.old")] : steps.length || app ? ["ok", tr("cn_v.s.ok")] : ["wait", tr("cn_v.s.untested")];
  return `<ol class="cn-line">
    ${box("robot", tr("cn_v.l.app"), app ? "ok" : "wait", app ? tr("cn_v.s.seen") : tr("cn_v.s.none"), app ? `${esc(app.client)} · ${ago(new Date(app.at).toISOString())}` : "")}
    ${box("link", tr("cn_v.l.mcp"), server[0], server[1], app?.version || cn.test?.version ? `v${esc(old ? app.version : cn.test?.version || app.version)}` : "")}
    ${box("home", tr("cn_v.l.studio"), st[0], st[1], `${c.version ? `v${esc(c.version)} · ` : ""}${tr("cn_v.port", { n: c.port })}`)}
    ${box("folder", tr("cn_v.l.project"), "ok", tr("cn_v.s.open"), `<a href="#/projects">${esc(WORKSPACE || tr("nav.projects"))}</a>`)}
  </ol>${old ? `<p class="cn-fix warn">${ico("alert", "sm")}<span>${esc(tr("cn_v.oldfix", { a: app.client, v: app.version, s: c.version }))}</span></p>` : ""}`;
}
/* The four ticks: outlines until Test has run. */
function cnTicks() {
  const T = cn.test, steps = T?.steps || ["server", "studio", "token", "tools"].map((id) => ({ id, state: "wait", why: "" })), bad = steps.find((s) => s.state === "bad");
  const fix = T?.error || (bad ? tr(CN_FIX.includes(bad.why) ? "cn_v.fix." + bad.why : "cn_v.fix.other", { p: CONNECT.port }) : "");
  return `<ul class="cn-ticks${cn.busy ? " busy" : ""}" aria-live="polite">${steps.map((s) => `<li class="${s.state}"><i>${s.state === "ok" ? ico("check", "sm") : s.state === "bad" ? ico("x", "sm") : ""}</i>${esc(tr("cn_v.t." + s.id))}${s.id === "tools" && s.n ? ` <b>${s.n}</b>` : ""}</li>`).join("")}${T?.ok ? `<li class="cn-ms meta">${(T.ms / 1000).toFixed(1)} s</li>` : ""}</ul>
    ${fix ? `<p class="cn-fix bad" role="status">${ico("alert", "sm")}<span>${esc(fix)}</span></p>` : ""}`;
}
/** Who called, the busiest first: the red end of a bar is what failed. */
function cnWho(V) {
  const by = {}; for (const r of V?.calls || []) { const w = (by[r.client] ||= [0, 0]); w[0]++; if (r.bad) w[1]++; }
  const rows = Object.entries(by).sort((a, b) => b[1][0] - a[1][0]).slice(0, 4), top = rows[0]?.[1][0] || 1;
  return rows.length ? `<ul class="st-rows st-callers" aria-label="${esc(tr("sd.who"))}">${rows.map(([name, [n, bad]]) => `<li>${sdTile(name, "xs")}<b>${esc(name)}</b><i class="st-bar t-good" aria-hidden="true"><u style="width:${((100 * (n - bad)) / top).toFixed(1)}%"></u>${bad ? `<u class="bad" style="width:${((100 * bad) / top).toFixed(1)}%"></u>` : ""}</i><em>${n}${bad ? ` · ${ico("alert", "sm")}${bad}` : ""}</em></li>`).join("")}</ul>` : "";
}
function cnCalls() {
  const V = cn.v, rows = (V?.calls || []).filter((r) => !cn.bad || r.bad).slice(0, 40);
  const time = (at) => new Date(at).toLocaleTimeString(lang === "ja" ? "ja-JP" : "en-GB", { hour: "2-digit", minute: "2-digit" });
  const body = V?.error ? `<p class="cn-none meta">${esc(V.error)}</p>` : !V ? `<div class="skel skel-line"></div>` : !rows.length ? `<p class="cn-none meta">${esc(tr(cn.bad ? "cn_v.noerr" : "cn_v.nocall"))}</p>`
    : `<ul class="cn-calls" tabindex="0" aria-label="${esc(tr("cn_v.calls"))}">${rows.map((r) => {
      const cells = `<time>${time(r.at)}</time><b>${esc(r.client)}</b><code>${esc(r.tool || `${r.method} ${r.path}`)}</code><em>${r.bad ? `${r.status || "–"}` : tr("cn_v.ok")}</em><span class="meta">${r.ms < 1000 ? `${r.ms} ms` : `${(r.ms / 1000).toFixed(1)} s`}</span>`;
      if (!r.bad) return `<li><div class="cn-row">${cells}</div></li>`;
      return `<li class="bad"><button type="button" class="cn-row" data-cncall="${r.id}" aria-expanded="${cn.open === r.id}">${cells}</button>${cn.open === r.id ? `<p class="cn-why"><span>${esc(tr(CN_CODES.includes(r.code) ? "cn_v.c." + r.code : r.status ? "cn_v.c.other" : "cn_v.c.gone"))}</span><code>${esc(`${r.method} ${r.path}`)}${r.code ? ` · ${esc(r.code)}` : ""}</code></p>` : ""}</li>`;
    }).join("")}</ul>`;
  return `<h2>${ico("clock", "sm")} ${tr("cn_v.calls")}${why("cn_v.callswhy")}</h2>
    <div class="seg" role="group"><button type="button" data-cnbad="0" class="${!cn.bad ? "on" : ""}" aria-pressed="${!cn.bad}">${tr("cn_v.all")} <span>${V?.count ?? "–"}</span></button><button type="button" data-cnbad="1" class="${cn.bad ? "on" : ""}" aria-pressed="${cn.bad}">${tr("cn_v.errs")} <span>${V?.errors ?? "–"}</span></button></div>${cnWho(V)}${body}`;
}
function connectCard() {
  if (!CONNECT) return "";
  cnLoad();
  const app = CN_APPS.some((a) => a[0] === cn.app) ? cn.app : "claude";
  const opts = app === "claude" ? `<label class="cn-opt"><input type="checkbox" data-cnall ${cn.all ? "checked" : ""}> ${tr("cn_v.every")}</label>`
    : app === "script" ? `<div class="seg" role="group"><button type="button" data-cnjs="0" class="${!cn.js ? "on" : ""}" aria-pressed="${!cn.js}">curl</button><button type="button" data-cnjs="1" class="${cn.js ? "on" : ""}" aria-pressed="${cn.js}">JavaScript</button></div>` : "";
  // Over SSH the MCP server runs here, so it can only read the studio's own .env.
  const file = [CONNECT.env?.STUDIO_PORT ? `STUDIO_PORT=${CONNECT.port}` : "", CONNECT.tokenByHand ? "STUDIO_API_TOKEN" : ""].filter(Boolean).join(lang === "ja" ? "・" : " + ");
  const byHand = app === "other" ? (!CONNECT.docker && file ? tr("cn_v.infile", { s: file }) : "") : CONNECT.token && (app === "script" || CONNECT.tokenByHand || CONNECT.docker) ? tr("cn_v.byhand") : "";
  return `<div class="cn">
    <section class="sheet cn-top" data-anchor="connect"><h2>${ico("chat", "sm")} ${tr("cc.h")}${why("cc.lead")}<button type="button" class="primary" data-cntest data-kind="bring" ${cn.busy ? "disabled" : ""}>${ico("refresh", "sm")}${tr(cn.busy ? "cn_v.testing" : "cn_v.test")}</button></h2>
      <div id="cnLine">${cnLine()}</div><div id="cnTicks">${cnTicks()}</div></section>
    <section class="sheet"><h2>${ico("copy", "sm")} ${tr("cn_v.add")}${why("cn_v.addwhy")}</h2>
      <div class="st-apps" role="group" aria-label="${esc(tr("cn_v.add"))}">${CN_APPS.map(([id, name]) => `<button type="button" data-cnapp="${id}" class="${id === app ? "on" : ""}" aria-pressed="${id === app}" data-kind="do">${id === "other" ? `<span class="st-tile">${ico("wifi")}</span>` : id === "script" ? `<span class="st-tile">${ico("type")}</span>` : sdTile({ claude: "CC", desktop: "CD" }[id] || name || id)}<b>${esc(name || tr("cn_v.a." + id))}</b></button>`).join("")}</div>
      <p class="cn-where">${esc(tr("cn_v.w." + app))}</p>${app === "script" ? opts : ""}
      <div class="codecopy"><pre id="cnCode" tabindex="0">${esc(cnSnippet(app))}</pre><button type="button" data-copy="cnCode" data-kind="send">${ico("copy", "sm")}${tr("cc.copy")}</button></div>
      ${app === "script" ? "" : opts}${byHand ? `<p class="cn-fix warn">${ico("shield", "sm")}<span>${esc(byHand)}</span></p>` : ""}
      <p class="cn-docs"><a href="#/assistant">${tr("nav.assistant")} ›</a><a href="/docs/mcp.md" target="_blank" rel="noopener">${tr("cn_v.guide")} ↗</a><a href="/docs/api.md" target="_blank" rel="noopener">${tr("cn_v.api")} ↗</a><a href="${escUrl(CONNECT.api)}" target="_blank" rel="noopener">openapi.yaml ↗</a></p></section>
    <section class="sheet" id="cnCalls">${cnCalls()}</section></div>`;
}
/* The calls are asked for every five seconds while the page is open and in front; only what changed is redrawn. */
async function cnLoad() {
  clearTimeout(cn.timer);
  cn.timer = setTimeout(() => { if (cnHere()) cnLoad(); }, 5000);
  if (document.hidden && cn.v) return;
  try { cn.v = await api("/api/agent/calls"); }
  catch (e) { cn.v = { error: /no such route|^(not found|no|404)$/i.test(e.raw || e.message) ? tr("cn_v.restart") : e.message }; }
  if (cnHere()) cnPaint();
}
function cnPaint() {
  for (const [id, html] of [["cnLine", cnLine()], ["cnTicks", cnTicks()], ["cnCalls", cnCalls()]]) {
    const el = document.getElementById(id);
    if (!el || el.cnHtml === html) continue;
    const at = el.contains(document.activeElement) ? document.activeElement.dataset : null, y = el.querySelector(".cn-calls")?.scrollTop || 0;
    el.innerHTML = html; el.cnHtml = html;
    const list = el.querySelector(".cn-calls"); if (list) list.scrollTop = y;
    if (at) el.querySelector(at.cncall ? `[data-cncall="${at.cncall}"]` : at.cnbad ? `[data-cnbad="${at.cnbad}"]` : "none")?.focus();
  }
}
document.addEventListener("change", (e) => { if (e.target.matches("[data-cnall]")) { cn.all = e.target.checked; renderHome(true); document.querySelector("[data-cnall]")?.focus(); } });
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-cnapp], [data-cnjs], [data-cnbad], [data-cncall], [data-cntest]");
  if (!b) return;
  const d = b.dataset, again = (sel) => { renderHome(true); document.querySelector(sel)?.focus(); };
  if (d.cnapp) { cn.app = d.cnapp; lsSet("lc.cn.app", cn.app); return again(`[data-cnapp="${cn.app}"]`); }
  if (d.cnjs) { cn.js = d.cnjs === "1"; return again(`[data-cnjs="${d.cnjs}"]`); }
  if (d.cnbad) { cn.bad = d.cnbad === "1"; return cnPaint(); }
  if (d.cncall) { cn.open = cn.open === Number(d.cncall) ? 0 : Number(d.cncall); return cnPaint(); }
  cn.busy = true; cn.test = null; renderHome(true);
  try { cn.test = await post("/api/agent/test", {}); }
  catch (err) { cn.test = { error: /no such route|^(not found|no|404)$/i.test(err.raw || err.message) ? tr("cn_v.restart") : err.message }; }
  cn.busy = false;
  if (cnHere()) again("[data-cntest]");
});
Object.assign(I18N.en, {
  "cn_v.l.app": "Your AI app", "cn_v.l.mcp": "MCP server", "cn_v.l.studio": "Studio", "cn_v.l.project": "Project",
  "cn_v.s.ok": "Working", "cn_v.s.bad": "Not working", "cn_v.s.token": "Wants its token", "cn_v.s.old": "Older version", "cn_v.s.untested": "Not tested", "cn_v.s.none": "No call yet", "cn_v.s.seen": "Has called", "cn_v.s.open": "Open",
  "cn_v.port": "port {n}", "cn_v.oldfix": "{a} still runs MCP server {v}; the studio is {s}. Restart {a}.",
  "cn_v.test": "Test", "cn_v.testing": "Testing…", "cn_v.t.server": "MCP server starts", "cn_v.t.studio": "Finds the studio", "cn_v.t.token": "Is let in", "cn_v.t.tools": "Tools answer",
  "cn_v.fix.no_start": "The MCP server did not start. Restart the studio, then test again.", "cn_v.fix.ended": "The MCP server stopped early. Restart the studio, then test again.", "cn_v.fix.not_mcp": "Something else answered. Update the studio, then test again.",
  "cn_v.fix.timeout": "No answer in 20 seconds. The computer may be busy: try again in a minute.", "cn_v.fix.bad_port": "STUDIO_PORT in the studio's .env is not a port. Write a number such as 4317.", "cn_v.fix.not_running": "The MCP server looked at another port. Copy the settings below again: this studio is on {p}.",
  "cn_v.fix.other_program": "Another program answers on that port. Copy the settings below again: this studio is on {p}.", "cn_v.fix.no_token": "The studio asks for its token and the app has none. Put STUDIO_API_TOKEN from the studio's .env in the app's settings.",
  "cn_v.fix.wrong_token": "The token is not this studio's. Copy STUDIO_API_TOKEN from the studio's .env again.", "cn_v.fix.no_tools": "The MCP server listed no tools. Update the studio, then test again.", "cn_v.fix.other": "The studio answered with an error. The last calls show which one.",
  "cn_v.add": "Add it to your app", "cn_v.addwhy": "Copy, paste, then restart the app and ask it: “Is the studio running?” The studio has to be running. The paths are this computer's own.",
  "cn_v.a.other": "Another computer", "cn_v.a.script": "Script", "cn_v.every": "In every folder",
  "cn_v.w.claude": "Run once in a terminal", "cn_v.w.desktop": "Settings › Developer › Edit Config", "cn_v.w.cursor": ".cursor/mcp.json", "cn_v.w.vscode": ".vscode/mcp.json", "cn_v.w.other": "Run on the other computer. It reaches this one over SSH.", "cn_v.w.script": "Any program on this computer can call the studio",
  "cn_v.token": "PASTE-THE-TOKEN", "cn_v.host": "you@studio-computer", "cn_v.byhand": "Put STUDIO_API_TOKEN from the studio's .env where it says PASTE-THE-TOKEN.", "cn_v.infile": "The studio's .env has to hold {s}: SSH does not pass them on.",
  "cn_v.guide": "Guide", "cn_v.api": "API guide",
  "cn_v.calls": "Last calls", "cn_v.callswhy": "The last 200 calls from AI apps and scripts, kept until the studio stops. Only the time, name, address and result are kept, never what was sent. A call that never reached the studio is not here: use Test.",
  "cn_v.all": "All", "cn_v.errs": "Errors only", "cn_v.ok": "OK", "cn_v.nocall": "No calls yet", "cn_v.noerr": "No errors", "cn_v.restart": "Restart the studio to use this.",
  "cn_v.c.bad_input": "A value was missing or not right.", "cn_v.c.no_token": "The token was missing or wrong. Copy STUDIO_API_TOKEN from the studio's .env.", "cn_v.c.forbidden": "The studio does not take this call from there.", "cn_v.c.not_found": "There is no such address, reel or file. openapi.yaml lists every address.",
  "cn_v.c.wrong_method": "The address is right, the method is not (GET or POST).", "cn_v.c.conflict": "The studio could not do it in its present state.", "cn_v.c.busy": "The studio was already doing it. Try again when it is done.", "cn_v.c.locked": "The video is approved, so it cannot be changed.",
  "cn_v.c.bad_json": "What was sent is not JSON.", "cn_v.c.too_big": "Too much was sent at once.", "cn_v.c.rate_limited": "Too many wrong tokens. Wait a minute, then use the right one.", "cn_v.c.other": "The studio had an error. The log has more.", "cn_v.c.gone": "The app stopped waiting before the answer.",
});
Object.assign(I18N.ja, {
  "cn_v.l.app": "AIアプリ", "cn_v.l.mcp": "MCPサーバー", "cn_v.l.studio": "スタジオ", "cn_v.l.project": "プロジェクト",
  "cn_v.s.ok": "動いています", "cn_v.s.bad": "動いていません", "cn_v.s.token": "トークンが必要です", "cn_v.s.old": "古い版です", "cn_v.s.untested": "未テスト", "cn_v.s.none": "まだ呼び出しなし", "cn_v.s.seen": "呼び出しあり", "cn_v.s.open": "開いています",
  "cn_v.port": "ポート {n}", "cn_v.oldfix": "{a} のMCPサーバーは {v}、スタジオは {s} です。{a} を再起動してください。",
  "cn_v.test": "テスト", "cn_v.testing": "テスト中…", "cn_v.t.server": "MCPサーバーが起動", "cn_v.t.studio": "スタジオが見つかる", "cn_v.t.token": "トークンが通る", "cn_v.t.tools": "ツールが応答",
  "cn_v.fix.no_start": "MCPサーバーが起動しませんでした。スタジオを再起動して、もう一度テストしてください。", "cn_v.fix.ended": "MCPサーバーが途中で止まりました。スタジオを再起動して、もう一度テストしてください。", "cn_v.fix.not_mcp": "別のものが応答しました。スタジオを更新して、もう一度テストしてください。",
  "cn_v.fix.timeout": "20秒以内に応答がありませんでした。1分ほど待ってから、もう一度お試しください。", "cn_v.fix.bad_port": "スタジオの .env の STUDIO_PORT がポート番号ではありません。4317 のような数字にしてください。", "cn_v.fix.not_running": "MCPサーバーが別のポートを見ています。このスタジオは {p} です。下の設定をコピーし直してください。",
  "cn_v.fix.other_program": "そのポートでは別のプログラムが応答しています。このスタジオは {p} です。下の設定をコピーし直してください。", "cn_v.fix.no_token": "スタジオはトークンが必要ですが、アプリに設定がありません。スタジオの .env の STUDIO_API_TOKEN をアプリの設定に入れてください。",
  "cn_v.fix.wrong_token": "このスタジオのトークンではありません。スタジオの .env から STUDIO_API_TOKEN をコピーし直してください。", "cn_v.fix.no_tools": "MCPサーバーにツールがありません。スタジオを更新して、もう一度テストしてください。", "cn_v.fix.other": "スタジオがエラーを返しました。「最近の呼び出し」で確認できます。",
  "cn_v.add": "アプリに追加", "cn_v.addwhy": "コピーして貼り付け、アプリを再起動したら「スタジオは動いている？」と聞いてください。スタジオは起動しておきます。パスはこのパソコンのものです。",
  "cn_v.a.other": "別のパソコン", "cn_v.a.script": "スクリプト", "cn_v.every": "すべてのフォルダで使う",
  "cn_v.w.claude": "ターミナルで一度だけ実行", "cn_v.w.desktop": "設定 › 開発者 › 設定を編集", "cn_v.w.cursor": ".cursor/mcp.json", "cn_v.w.vscode": ".vscode/mcp.json", "cn_v.w.other": "もう一方のパソコンで実行します。SSHでこのパソコンにつなぎます。", "cn_v.w.script": "このパソコンのどのプログラムからも呼び出せます",
  "cn_v.token": "PASTE-THE-TOKEN", "cn_v.host": "you@studio-computer", "cn_v.byhand": "PASTE-THE-TOKEN のところに、スタジオの .env の STUDIO_API_TOKEN を入れてください。", "cn_v.infile": "スタジオの .env に {s} を書いておいてください。SSHでは渡されません。",
  "cn_v.guide": "使い方", "cn_v.api": "APIの使い方",
  "cn_v.calls": "最近の呼び出し", "cn_v.callswhy": "AIアプリとスクリプトからの直近200件です。スタジオを止めると消えます。残すのは時刻・名前・アドレス・結果だけで、送られた内容は残しません。スタジオに届かなかった呼び出しは出ないので、テストで確かめてください。",
  "cn_v.all": "すべて", "cn_v.errs": "エラーのみ", "cn_v.ok": "OK", "cn_v.nocall": "まだ呼び出しはありません", "cn_v.noerr": "エラーはありません", "cn_v.restart": "スタジオを再起動すると使えます。",
  "cn_v.c.bad_input": "値が足りないか、正しくありません。", "cn_v.c.no_token": "トークンがないか、違っています。スタジオの .env の STUDIO_API_TOKEN をコピーしてください。", "cn_v.c.forbidden": "この場所からの呼び出しは受け付けません。", "cn_v.c.not_found": "そのアドレス・リール・ファイルはありません。アドレスは openapi.yaml にすべてあります。",
  "cn_v.c.wrong_method": "アドレスは合っていますが、メソッド（GET・POST）が違います。", "cn_v.c.conflict": "いまの状態ではできませんでした。", "cn_v.c.busy": "すでに実行中でした。終わってからもう一度お試しください。", "cn_v.c.locked": "承認済みの動画なので変更できません。",
  "cn_v.c.bad_json": "送られた内容がJSONではありません。", "cn_v.c.too_big": "一度に送る量が多すぎました。", "cn_v.c.rate_limited": "違うトークンが続きました。1分待ってから、正しいトークンでお試しください。", "cn_v.c.other": "スタジオでエラーが起きました。詳しくは記録にあります。", "cn_v.c.gone": "応答の前に、アプリが待つのをやめました。",
});
