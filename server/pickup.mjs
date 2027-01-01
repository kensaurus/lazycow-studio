/**
 * FILE: server/pickup.mjs
 * PURPOSE: Send a reel to your phone (BL-239, 30 Nov 2026: an outside review asked for the first post to be "send this
 *          reel to my phone" by QR, so a person can post by hand from the phone, on networks the studio does not post
 *          to). The page shows the post's words with a copy button and a download of the reel's file.
 * OVERVIEW: The same rules as the drop box (server/dropbox.mjs): a small second web server on the local network, one
 *           item at a time under a secret path (/p/<token>), private-network addresses only, closed by itself after
 *           PICKUP_MINUTES. It only reads the one file the studio handed it; nothing is uploaded anywhere.
 * DEPENDENCIES: node:http, node:fs, node:crypto; server/dropbox.mjs (isPrivate, lanAddress).
 */
import { createServer } from "node:http";
import { createReadStream, statSync } from "node:fs";
import { basename } from "node:path";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { isPrivate, lanAddress, listenFree } from "./dropbox.mjs";

export const PICKUP_PORT = Number(process.env.STUDIO_PICKUP_PORT || 4320);
export const PICKUP_MINUTES = 30;
let state = null, server = null;
let port = PICKUP_PORT, opening = /** @type {Promise<any> | null} */ (null);

const HEAD = { "x-content-type-options": "nosniff", "referrer-policy": "no-referrer", "cache-control": "no-store",
  "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src 'self' data:; form-action 'none'; frame-ancestors 'none'" };
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
function send(res, code, body, type = "text/plain; charset=utf-8") { res.writeHead(code, { ...HEAD, "content-type": type }); res.end(body); }

/** The phone's page: the words to paste, one button to copy them, one to save the video. */
export function pickupPage({ title = "", text = "", network = "", file = "" }) {
  return `<!doctype html><html lang="ja"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title || "Lazycow")}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;margin:0;padding:18px;background:#faf7ef;color:#222}h1{font-size:19px;margin:0 0 4px}p{margin:6px 0}
textarea{width:100%;min-height:9em;font:inherit;padding:8px;box-sizing:border-box}a,button{display:block;width:100%;box-sizing:border-box;margin:10px 0;padding:14px;font:600 16px system-ui;border:0;border-radius:8px;text-align:center;text-decoration:none}
a{background:#2f7d4f;color:#fff}button{background:#e8e1cc;color:#222}.m{color:#666;font-size:13px}</style></head><body>
<h1>${esc(title)}</h1><p class="m">${esc(network ? `${network} に投稿 · Post on ${network}` : "")}</p>
<a href="file" download="${esc(file)}">動画を保存 · Save the video</a>
<textarea id="t" readonly>${esc(text)}</textarea>
<button type="button" id="c">文章をコピー · Copy the words</button>
<p class="m">iPhone：保存した動画は「ファイル」アプリの「ダウンロード」にあります。開いて、共有ボタン、「ビデオを保存」で写真アプリに入ります。 · iPhone: the saved video is in the Files app, in Downloads. Open it, press Share, then Save Video, and it is in Photos.</p>
<p class="m">保存して、文章を貼って、アプリから投稿してください。このページは${PICKUP_MINUTES}分で閉じます。 · Save it, paste the words, post from the app. This page closes in ${PICKUP_MINUTES} minutes.</p>
<script>
// navigator.clipboard is only there on https pages, and this one is http on the home network: the button did nothing (1 Jan 2027).
var t=document.getElementById("t"),c=document.getElementById("c");
c.onclick=function(){var ok=false;t.focus();t.setSelectionRange(0,t.value.length);try{ok=document.execCommand("copy")}catch(e){}
c.textContent=ok?"コピーしました · Copied":"選びました。文章を長押しして「コピー」 · Selected: press and hold the words, then Copy"};
</script>
</body></html>`;
}

/** What is being handed over now: {open, url, until} (the url only while open). */
export function pickupState() {
  if (!state) return { open: false };
  return { open: true, url: `http://${state.host}:${port}/p/${state.token}/`, until: new Date(state.until).toISOString(), name: state.name };
}

/** Hand one file to a phone: {file, title, text, network}. A new one replaces the last (a new link). */
export async function openPickup({ file, title = "", text = "", network = "", minutes = PICKUP_MINUTES, host = lanAddress() }) {
  if (!host) throw Object.assign(new Error("This computer is not on a local network (Wi-Fi or cable), so a phone cannot reach it."), { status: 409 });
  const size = statSync(file).size;  // throws when the file is gone
  if (!server && !opening) {
    const s = createServer((req, res) => handle(req, res).catch(() => { if (!res.headersSent) send(res, 500, "error"); }));
    opening = listenFree(s, PICKUP_PORT).then((p) => { port = p; server = s; s.on("error", () => closePickup()); }).finally(() => { opening = null; });
  }
  await opening;
  const until = Date.now() + Math.max(1, Math.min(120, minutes)) * 60e3;
  if (state) clearTimeout(state.timer);
  state = { token: randomBytes(12).toString("base64url"), until, host, file, size, name: basename(file),
    page: pickupPage({ title, text, network, file: basename(file) }) };
  state.timer = setTimeout(closePickup, until - Date.now());
  return pickupState();
}

export function closePickup() {
  if (state) clearTimeout(state.timer);
  state = null;
  try { server?.close(); server?.closeAllConnections?.(); } catch { /* already closed */ }
  server = null;
  return pickupState();
}

async function handle(req, res) {
  if (!state || !isPrivate(req.socket.remoteAddress)) return send(res, 403, "Only for a phone on the same Wi-Fi.");
  const m = /^\/p\/([A-Za-z0-9_-]{8,40})\/(file)?$/.exec(new URL(req.url, "http://pickup").pathname);
  if (req.method !== "GET" || !m || !same(m[1], state.token)) return send(res, 404, "Not found. Ask for a new QR code.");
  if (!m[2]) return send(res, 200, state.page, "text/html; charset=utf-8");
  res.writeHead(200, { ...HEAD, "content-type": "video/mp4", "content-length": state.size,
    "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(state.name)}` });
  createReadStream(state.file).pipe(res);
}
