/**
 * FILE: server/api-page.mjs
 * PURPOSE: The front door for a programmer: http://127.0.0.1:4317/api says what the API is, the five calls from a folder to
 *          a reel, and every route with a search box. It answered "no" until 27 Dec 2026.
 * OVERVIEW: apiIndex() reads the routes out of docs/openapi.yaml and the five calls out of docs/api.md, so the page cannot
 *           say something else than they do. apiHtml() draws it for a person; a program that does not ask for HTML gets
 *           the index itself.
 * USAGE: import { apiHtml, apiIndex, wantsHtml } from "./api-page.mjs"  (server/review.mjs, GET /api)
 * NOTES: Pure: test/api-page.test.mjs checks it without a server. The list opens and closes without any script; the
 *        script only filters it, copies a call and asks /api/health.
 */
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
const plain = (s) => s.trim().replace(/^(["'])(.*)\1$/, "$2");

/**
 * What the API offers.
 * @param {string} spec docs/openapi.yaml
 * @param {string} guide docs/api.md
 * @param {string} origin where this studio answers
 */
export function apiIndex(spec, guide, origin) {
  const groups = new Map(), about = new Map();
  let path = "", route = null, tag = "", at = "";
  for (const line of spec.split(/\r?\n/)) {
    if (/^\S/.test(line)) { at = /^(\w+):/.exec(line)?.[1] || at; continue; }
    let m;
    if (at === "tags") {
      if ((m = /^ {2}- name: (.+)$/.exec(line))) tag = plain(m[1]);
      else if ((m = /^ {4}description: (.+)$/.exec(line))) about.set(tag, plain(m[1]));
    } else if (at === "paths") {
      if ((m = /^ {2}(\/[^\s:]*):\s*$/.exec(line))) { path = m[1]; route = null; }
      else if ((m = /^ {4}(get|post|put|patch|delete):\s*$/.exec(line))) route = { method: m[1].toUpperCase(), path, does: "" };
      else if (/^ {4}\S/.test(line)) route = null;  // "options" is for browsers only
      else if (route && (m = /^ {6}tags: \[([^\],]+)/.exec(line))) { const g = plain(m[1]); if (!groups.has(g)) groups.set(g, []); groups.get(g).push(route); }
      else if (route && !route.does && (m = /^ {6}summary: (.+)$/.exec(line))) route.does = plain(m[1]);
    }
  }
  const steps = guide.replaceAll("\r\n", "\n").split(/^(?=\*\*\d\. )/m).map((part) => /^\*\*(\d)\. ([^*]+?)\.?\*\*[\s\S]*?\n```\n([\s\S]*?)\n```/.exec(part)).filter(Boolean)
    .map((m) => ({ n: Number(m[1]), title: m[2], call: m[3].replaceAll("http://127.0.0.1:4317", origin) }));
  return { name: "Lazycow Studio API", base: `${origin}/api/v1`, spec: `${origin}/api/openapi.yaml`, guide: "docs/api.md", mcp: "docs/mcp.md", steps,
    groups: [...groups].map(([name, routes]) => ({ name, about: about.get(name) || "", routes })) };
}

/** A browser asks for HTML by name; curl and every script take anything. */
export const wantsHtml = (accept) => /\btext\/html\b/.test(String(accept || ""));

const WORDS = {
  en: { title: "Talk to your studio.", sub: "The page, your AI assistant and your own scripts all use these same calls.", ask: "Asking the studio…", ok: "The studio answers", bad: "The studio does not answer",
    five: "From a folder to a reel, in five calls", copy: "Copy", copied: "Copied", all: "Every call", find: "Search the calls", none: "No call has these words.", back: "Back to the studio", spec: "Download openapi.yaml", ai: "Connect an AI assistant",
    person: "Then a person watches the reel and presses Approve. A script should not: until then, posting answers 409.", token: "This studio asks for its token: add the header Authorization: Bearer <STUDIO_API_TOKEN>." },
  ja: { title: "スタジオと、コードで話す。", sub: "画面もAIアシスタントも、あなたのスクリプトも、同じAPIを使います。", ask: "スタジオに確認中…", ok: "スタジオは動いています", bad: "スタジオから返事がありません",
    five: "フォルダからリールまで、5回の呼び出し", steps: ["動いているか確かめる", "動画のフォルダを追加する", "テーマを見る", "テーマごとにリールを作る", "できるまで待つ"], copy: "コピー", copied: "コピーしました", all: "すべての呼び出し", find: "呼び出しを検索", none: "この言葉の呼び出しはありません。", back: "スタジオに戻る", spec: "openapi.yamlをダウンロード", ai: "AIアシスタントをつなぐ",
    person: "そのあと、人がリールを見て「承認」を押します。スクリプトでは押さないでください。承認前の投稿には409が返ります。", token: "このスタジオにはトークンが必要です。Authorization: Bearer <STUDIO_API_TOKEN> を付けてください。" },
};

/**
 * The page.
 * @param {ReturnType<typeof apiIndex>} index
 * @param {{ nonce: string, lang?: string, token?: boolean }} o
 */
export function apiHtml(index, { nonce, lang = "en", token = false }) {
  const w = WORDS[lang === "ja" ? "ja" : "en"], count = index.groups.reduce((n, g) => n + g.routes.length, 0);
  const step = (s) => `<li><h3><b>${s.n}</b>${esc(w.steps?.[s.n - 1] || s.title)}</h3><div class="call"><pre><code>${esc(s.call)}</code></pre><button type="button" data-copy>${esc(w.copy)}</button></div></li>`;
  const route = (r) => `<li><code><b class="m-${r.method.toLowerCase()}">${r.method}</b> ${esc(r.path)}</code><span>${esc(r.does)}</span></li>`;
  const group = (g) => `<details><summary><b>${esc(g.name)}</b><span>${esc(g.about)}</span><i>${g.routes.length}</i></summary><ul>${g.routes.map(route).join("")}</ul></details>`;
  return `<!doctype html>
<html lang="${lang === "ja" ? "ja" : "en"}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>API · Lazycow Studio</title><link rel="icon" href="/favicon.svg">
<style>
@font-face { font-family: "Dela Gothic One"; src: url(/fonts/DelaGothicOne-Regular.ttf); font-display: swap; } @font-face { font-family: "DM Sans"; src: url(/fonts/DMSans.ttf); font-weight: 100 1000; font-display: swap; }
:root { color-scheme: light dark; --room: #c9b6ff; --ink: #111; --panel: #fff; --soft: #55544c; --line: #d9d6cb; } @media (prefers-color-scheme: dark) { :root { --room: #1b1626; --ink: #f4f1e8; --panel: #26212f; --soft: #cfcdc4; --line: #473f56; } }
* { box-sizing: border-box; } body { margin: 0; background: var(--room); color: var(--ink); font: 500 16px/1.5 "DM Sans", system-ui, sans-serif; } a { color: inherit; } :focus-visible { outline: 3px solid var(--ink); outline-offset: 3px; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 10px 22px; padding: 12px clamp(16px, 3vw, 44px); background: #111; color: #f4f1e8; font-weight: 700; } header img { width: 34px; height: 34px; } header a { min-height: 44px; display: inline-flex; align-items: center; gap: 10px; text-decoration: none; } header a:hover { text-decoration: underline; } header a:first-child { margin-right: auto; } header :focus-visible { outline-color: #ffd23f; }
main { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 26px clamp(20px, 3vw, 48px); padding: clamp(20px, 3vw, 44px); max-width: 1800px; margin: auto; } .say { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: end; justify-content: space-between; gap: 14px 40px; }
h1, h2 { font-family: "Dela Gothic One", "DM Sans", sans-serif; font-weight: 400; margin: 0; text-wrap: balance; } h1 { font-size: clamp(34px, 5vw, 76px); line-height: 1.05; letter-spacing: -.02em; } h2 { font-size: 22px; margin-bottom: 14px; } .say p { margin: 10px 0 0; font-size: 19px; max-width: 60ch; text-wrap: balance; }
.live { margin: 0; padding: 12px 20px; border-radius: 99px; background: var(--panel); font-weight: 700; } .live::before { content: ""; display: inline-block; width: 12px; height: 12px; margin-right: 10px; border-radius: 50%; background: #b8b4a6; } .live.ok::before { background: #1f9d55; } .live.bad::before { background: #d92d20; }
ol, ul { list-style: none; margin: 0; padding: 0; } ol { display: grid; gap: 12px; } ol > li, .note, details, .find { background: var(--panel); border-radius: 18px; } ol > li { padding: 14px 16px; } h3 { display: flex; align-items: center; gap: 10px; margin: 0 0 10px; font-size: 17px; } h3 b { display: grid; place-items: center; width: 28px; height: 28px; border-radius: 50%; background: #111; color: #ffd23f; font-size: 14px; }
.call { display: flex; align-items: stretch; gap: 8px; } pre { flex: 1; min-width: 0; margin: 0; padding: 12px 14px; border-radius: 12px; background: #111; color: #f4f1e8; white-space: pre-wrap; overflow-wrap: anywhere; } code { font: 500 14px/1.5 ui-monospace, Consolas, monospace; } button { min-width: 84px; min-height: 44px; border: 0; border-radius: 12px; background: #ffd23f; color: #111; font: 700 14px "DM Sans", sans-serif; cursor: pointer; } button:hover { background: #ffe07a; }
.note { margin: 12px 0 0; padding: 14px 18px; } .find { display: block; width: 100%; min-height: 52px; margin-bottom: 12px; padding: 0 18px; border: 2px solid transparent; color: var(--ink); font: 600 16px "DM Sans", sans-serif; } .find:focus { border-color: var(--ink); outline: 0; } .find::placeholder { color: var(--soft); opacity: 1; }
.list { display: grid; gap: 8px; } summary { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 0 12px; padding: 12px 18px; cursor: pointer; border-radius: 18px; } summary span { grid-column: 1; color: var(--soft); font-size: 14px; } summary i { grid-column: 2; grid-row: 1 / span 2; align-self: center; font: 800 14px "DM Sans"; } summary:hover b { text-decoration: underline; } details li { display: grid; gap: 2px; padding: 10px 18px; border-top: 1px solid var(--line); } details li span { color: var(--soft); font-size: 14px; } details code { overflow-wrap: anywhere; } details code b { display: inline-block; min-width: 50px; } [hidden] { display: none !important; }
@media (max-width: 900px) { main { grid-template-columns: minmax(0, 1fr); } .call { flex-direction: column; } }
</style></head><body>
<header><a href="/"><img src="/favicon.svg" alt="">${esc(w.back)}</a><a href="/#/keys/connect">${esc(w.ai)}</a><a href="/api/openapi.yaml" download="openapi.yaml">${esc(w.spec)}</a><a href="/api?lang=${lang === "ja" ? "en" : "ja"}" lang="${lang === "ja" ? "en" : "ja"}">${lang === "ja" ? "English" : "日本語"}</a></header>
<main><div class="say"><div><h1>${esc(w.title)}</h1><p>${esc(w.sub)}</p></div><p class="live" id="live" role="status">${esc(w.ask)}</p></div>
<section aria-labelledby="five"><h2 id="five">${esc(w.five)}</h2><ol>${index.steps.map(step).join("")}</ol><p class="note">${esc(w.person)}</p>${token ? `<p class="note">${esc(w.token)}</p>` : ""}</section>
<section aria-labelledby="all"><h2 id="all">${esc(w.all)} · ${count}</h2><input class="find" id="find" type="search" placeholder="${esc(w.find)}" aria-label="${esc(w.find)}"><div class="list" id="list">${index.groups.map(group).join("")}</div><p class="note" id="none" hidden>${esc(w.none)}</p></section></main>
<script nonce="${nonce}">
const words = ${JSON.stringify({ ok: w.ok, bad: w.bad, copy: w.copy, copied: w.copied }).replaceAll("<", "\\u003c")}, live = document.getElementById("live");
const say = (ok) => { live.textContent = ok ? words.ok : words.bad; live.className = "live " + (ok ? "ok" : "bad"); };
fetch("/api/health", { cache: "no-store" }).then((r) => say(r.ok), () => say(false));
document.addEventListener("click", async (e) => {
  const b = e.target.closest("[data-copy]"); if (!b) return;
  try { await navigator.clipboard.writeText(b.parentElement.querySelector("code").textContent); b.textContent = words.copied; setTimeout(() => { b.textContent = words.copy; }, 1600); }
  catch { getSelection().selectAllChildren(b.parentElement.querySelector("code")); }  // no clipboard here: it stands selected, ready for Ctrl C
});
document.getElementById("find").addEventListener("input", (e) => {
  const q = e.target.value.toLowerCase().split(/\\s+/).filter(Boolean); let any = false;
  for (const d of document.querySelectorAll("#list details")) {
    const head = d.querySelector("summary").textContent.toLowerCase(); let n = 0;
    for (const li of d.querySelectorAll("li")) { const t = head + " " + li.textContent.toLowerCase(); li.hidden = !q.every((x) => t.includes(x)); if (!li.hidden) n++; }
    d.hidden = !n; d.open = q.length > 0 && n > 0; any ||= n > 0;
  }
  document.getElementById("none").hidden = any;
});
</script></body></html>`;
}
