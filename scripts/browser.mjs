/**
 * FILE: scripts/browser.mjs
 * PURPOSE: How the studio gets in front of the person, on every system: an app window where there is Chrome or Edge, else a tab in
 *          whatever browser the computer uses (Safari, Firefox). And when the studio does not start, a page that says so.
 * NOTES: 1 Jan 2027: app.mjs printed "Open http://127.0.0.1:4317/ in your browser" when it found neither Chrome nor Edge. On a Mac
 *        with only Safari, and from a Linux applications menu, nobody sees that line: the studio ran and no window ever came.
 */
import { spawn } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

/** The programs that can open a window without an address bar, by system. */
export function appBrowsers(platform = process.platform, env = process.env) {
  if (platform === "win32") {
    const places = [env.PROGRAMFILES || "C:/Program Files", env["PROGRAMFILES(X86)"] || "C:/Program Files (x86)", env.LOCALAPPDATA].filter(Boolean);
    return ["Google/Chrome/Application/chrome.exe", "Microsoft/Edge/Application/msedge.exe"].flatMap((exe) => places.map((p) => join(/** @type {string} */ (p), exe)));
  }
  if (platform === "darwin") {
    const at = (/** @type {string} */ n) => `${n}.app/Contents/MacOS/${n}`, home = env.HOME ? [`${env.HOME}/Applications`] : [];
    return ["Google Chrome", "Microsoft Edge"].flatMap((n) => ["/Applications", ...home].map((d) => `${d}/${at(n)}`));
  }
  return ["/usr/bin/google-chrome", "/usr/bin/google-chrome-stable", "/opt/google/chrome/chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser", "/snap/bin/chromium", "/usr/bin/microsoft-edge"];
}

/** What to run to show `url`, in the order to try. The last one is the computer's own way to open an address. */
export function openers(url, { platform = process.platform, env = process.env, exists = existsSync } = {}) {
  const app = appBrowsers(platform, env).find((p) => exists(p));
  const own = platform === "win32" ? ["rundll32.exe", ["url.dll,FileProtocolHandler", url]] : platform === "darwin" ? ["/usr/bin/open", [url]] : ["xdg-open", [url]];
  return /** @type {[string, string[]][]} */ ([...(app && /^http/.test(url) ? [[app, [`--app=${url}`, "--window-size=1440,900"]]] : []), own, ...(platform === "linux" ? [["gio", ["open", url]]] : [])]);
}

/** Opens `url`; returns the program that took it, or "" when none could be started. */
export async function show(url, list = openers(url)) {
  for (const [cmd, args] of list) {
    const ok = await new Promise((done) => {
      const p = spawn(cmd, args, { detached: true, stdio: "ignore" });
      const long = setTimeout(() => end(true), 2500);  // not unref'd: with nothing else to wait for, Node would leave in the middle (exit code 13)
      const end = (/** @type {boolean} */ yes) => { clearTimeout(long); done(yes); };
      p.once("error", () => end(false));
      // An app window stays open and never "ends" here; a helper that cannot do it (xdg-open without a browser) ends with an error at once.
      p.once("exit", (code) => end(code === 0));
      p.unref();
    });
    if (ok) return cmd;
  }
  return "";
}

const WORDS = {
  en: { h: "The studio did not start", p: "Your videos and reels are safe. Try these, in this order.",
    steps: ["Restart this computer, then open Lazycow Studio again.", "Still this page? Open the folder you unpacked and double-click Start Lazycow.", "Still stuck? Copy the text below and send it to us."],
    ask: "Ask for help", what: "What the studio said" },
  ja: { h: "スタジオが起動しませんでした", p: "動画とリールは無事です。上から順に試してください。",
    steps: ["このパソコンを再起動して、Lazycow Studio をもう一度開く。", "まだこの画面が出るとき: 展開したフォルダーの Start Lazycow をダブルクリックする。", "それでも開かないとき: 下の文章をコピーして送ってください。"],
    ask: "質問する", what: "スタジオの記録" },
};
/** The page for a studio that did not start, in both languages (which one the person reads is not known yet). `said` is from a log: it is only ever text. */
export function problemPage(said, lang = "en") {
  const esc = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
  const part = (/** @type {"en" | "ja"} */ l) => { const w = WORDS[l]; return `<section lang="${l}"><h1>${w.h}</h1><p>${w.p}</p><ol>${w.steps.map((s) => `<li>${s}</li>`).join("")}</ol><p><a href="https://github.com/kensaurus/lazycow-studio/issues/new/choose">${w.ask}</a></p></section>`; };
  const both = lang === "ja" ? ["ja", "en"] : ["en", "ja"];
  return `<!doctype html><html lang="${both[0]}"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Lazycow Studio</title>
<style>body{margin:0;background:#ffd23f;color:#111;font:18px/1.6 system-ui,sans-serif}main{max-width:880px;margin:auto;padding:32px 20px;display:grid;gap:28px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}h1{font-size:28px;line-height:1.2;margin:0 0 8px}li{margin:8px 0}a{color:#111;font-weight:700}aside{grid-column:1/-1}pre{background:#111;color:#fff;padding:16px;white-space:pre-wrap;overflow-wrap:anywhere;font-size:13px;user-select:all}</style>
<main>${both.map((l) => part(/** @type {"en" | "ja"} */ (l))).join("")}<aside><b>${WORDS.en.what} / ${WORDS.ja.what}</b><pre>${esc(said)}</pre></aside></main></html>`;
}

/** Writes that page beside the log and returns its address. Only the end of the log, and never a token. */
export function writeProblem(home, log) {
  let said = "";
  try { said = readFileSync(log, "utf8").slice(-4000).split(/\r?\n/).slice(-25).join("\n"); } catch { /* no log: the page still says what to do */ }
  said = said.replace(/(token|key|secret|password)([=: ]+)\S+/gi, "$1$2…");
  mkdirSync(home, { recursive: true });
  const to = join(home, "did-not-start.html");
  writeFileSync(to, problemPage(said || "-", Intl.DateTimeFormat().resolvedOptions().locale.startsWith("ja") ? "ja" : "en"));
  return pathToFileURL(to).href;
}
