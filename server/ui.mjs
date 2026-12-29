/**
 * FILE: server/ui.mjs
 * PURPOSE: The page the studio serves, put together from its parts (BL-121). server/editor.html is the shell: the head,
 *          the header markup and one line `<!--ui:css/…-->` or `<!--ui:js/…-->` where each part goes. The parts live in
 *          server/ui/css (the styles, in order) and server/ui/js (the script, one file per page or tool, in order).
 *          They are joined into ONE <style> and ONE <script>, exactly as the single file was, so every part shares one
 *          script scope: a function in one part may call one in a later part, as before.
 * DEPENDENCIES: node:fs, node:path
 * USAGE: import { assemblePage, pageFiles } from "./ui.mjs";
 *        assemblePage(ROOT) -> the page's HTML; pageFiles(ROOT) -> the shell and every part, in order (the build id).
 *        linkedPage(ROOT) -> what the studio sends: the same page, with its big style and script as files of their own.
 * NOTES: Read fresh on every page load (no restart needed for a page change). test/ui-parts.test.mjs checks that every
 *        include names a part and every part is included once.
 */
import { createHash } from "node:crypto";
import { readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { brotliCompress, constants, gzipSync } from "node:zlib";

export const INCLUDE = /^<!--ui:([a-z0-9/._-]+)-->\r?\n/gm;

/** The shell's include names, in order. */
export function includes(root) {
  const shell = readFileSync(join(root, "server", "editor.html"), "utf8");
  return [...shell.matchAll(INCLUDE)].map((m) => m[1]);
}

/** The page: the shell with each include line replaced by its part. */
export function assemblePage(root) {
  const shell = readFileSync(join(root, "server", "editor.html"), "utf8");
  return shell.replace(INCLUDE, (_, part) => {
    if (part.includes("..")) throw new Error(`bad include: ${part}`);
    return readFileSync(join(root, "server", "ui", part), "utf8");
  });
}

/* ---------- The page as it is sent: a small page, and two big files the browser keeps ----------
   The style and the script are 3 MB, and they were sent again on every opening (1 MB packed: 10 seconds on a slow phone).
   Now each is a file named after its own content: the browser keeps it for good, and a changed part has a new name. The
   order and the shared script scope are those of the joined page. */
const KEEP_FILES = 6;  // the last versions, for a page that was opened just before a part changed
/** @type {Map<string, {type: string, raw: Buffer, gz?: Buffer, br?: Buffer}>} */
const files = new Map();
let made = { key: "", html: "" };
function fileOf(text, ext) {
  const raw = Buffer.from(text, "utf8"), name = `/ui/${createHash("sha256").update(raw).digest("hex").slice(0, 20)}.${ext}`;
  const had = files.get(name);
  if (had) { files.delete(name); files.set(name, had); }  // in use again: the last to go, or a page could name a style that is gone
  else {
    const f = { type: ext === "js" ? "text/javascript; charset=utf-8" : "text/css; charset=utf-8", raw };
    files.set(name, f);
    while (files.size > KEEP_FILES) files.delete(files.keys().next().value);
    // Packed once, beside the work, and kept: until it is ready the file goes out with gzip.
    brotliCompress(raw, { params: { [constants.BROTLI_PARAM_QUALITY]: 9, [constants.BROTLI_PARAM_SIZE_HINT]: raw.length } }, (err, out) => { if (!err) /** @type {any} */ (f).br = out; });
  }
  return name;
}
/** The page with its big style and its script as files (served by pageFile). Made again only when a part changed. */
export function linkedPage(root) {
  const key = root + pageFiles(root).map((f) => { const s = statSync(f); return `${s.mtimeMs}-${s.size}`; }).join();
  if (made.key === key) return made.html;
  const html = assemblePage(root)
    .replace(/^<style>\r?\n([\s\S]*?)^\s*<\/style>/gm, (all, css) => (css.length < 20_000 ? all : `<link rel="stylesheet" href="${fileOf(css, "css")}">`))
    .replace(/^<script>\r?\n([\s\S]*?)^<\/script>/gm, (all, js) => (js.length < 20_000 ? all : `<script src="${fileOf(js, "js")}"></script>`));
  made = { key, html };
  return html;
}
/** One of those files, packed the best way the browser takes: {type, body, encoding}, or null. */
export function pageFile(name, accepts = "") {
  const f = files.get(name);
  if (!f) return null;
  if (/\bbr\b/.test(accepts) && f.br) return { type: f.type, body: f.br, encoding: "br" };
  if (/\bgzip\b/.test(accepts)) return { type: f.type, body: (f.gz ||= gzipSync(f.raw, { level: 6 })), encoding: "gzip" };
  return { type: f.type, body: f.raw, encoding: "" };
}

/** @type {Map<string, Promise<Buffer | null>>} */
const packs = new Map();
/** A file that does not change, packed once and kept (the fonts); null when it cannot be read. */
export function packed(path) {
  let p = packs.get(path);
  if (!p) { p = new Promise((ok) => { try { brotliCompress(readFileSync(path), { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } }, (err, out) => ok(err ? null : out)); } catch { ok(null); } }); packs.set(path, p); }
  return p;
}

const MUSHI_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MUSHI_KEY = /^mushi_[A-Za-z0-9]{16,64}$/;

/**
 * The optional Mushi Mushi report button (docs/integrations.md): the script tag Mushi's setup page gives, when .env has
 * both MUSHI_PROJECT_ID and MUSHI_API_KEY. Empty otherwise, so a clone sends nothing anywhere. Both values must be well
 * formed: they are written into the page, so anything else is refused rather than escaped.
 */
export function reportButton(env) {
  const id = String(env?.MUSHI_PROJECT_ID || "").trim(), key = String(env?.MUSHI_API_KEY || "").trim();
  if (!MUSHI_ID.test(id) || !MUSHI_KEY.test(key)) return "";
  return `<script async src="https://cdn.jsdelivr.net/npm/@mushi-mushi/web@1/dist/mushi.loader.global.js" data-project="${id}" data-key="${key}"></script>\n`;
}

/**
 * The page with the report button in its head (unchanged when it is off): before </head>, or, as editor.html leaves
 * the head implicit, right after </title>.
 */
export function withReportButton(html, env) {
  const tag = reportButton(env);
  if (!tag) return html;
  const head = html.indexOf("</head>"), title = html.indexOf("</title>");
  if (head >= 0) return html.slice(0, head) + tag + html.slice(head);
  if (title >= 0) return html.slice(0, title + 8) + "\n" + tag + html.slice(title + 8);
  return html;
}

/** The page with what it knows about each network (server/networks.mjs pageNets), in the place editor.html keeps for it. */
export const withNets = (html, json) => html.replace(/(<script type="application\/json" id="nets">)[\s\S]*?(<\/script>)/, (_, a, b) => a + json + b);

/** Every file the page is made of: the shell first, then the parts in the order they are included. */
export function pageFiles(root) {
  return [join(root, "server", "editor.html"), ...includes(root).map((p) => join(root, "server", "ui", p))];
}
