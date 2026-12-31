/*
FILE: server/helper.mjs
PURPOSE: The browser helper. For networks the studio cannot post to by itself (LinkedIn, Threads,
         TikTok, X, Pinterest, Google Maps, LINE...), it opens the network's upload page in a Chrome
         window the studio drives, puts the reel's video in, and writes the post text, so the person
         only checks and presses Post.
OVERVIEW: One Chrome window with its own profile (STUDIO_HOME/browser), so sign-ins are remembered
          after the first time. `prepare({network, url, file, text})` opens a tab, catches the site's
          file picker (no dialog appears) and gives it the file straight from disk, then fills the
          first text box it can find and also leaves the text on the clipboard.
          In `prepare()` the final Post / Schedule press is left to the person.
          `schedule({network, file, text, at})` goes further for X, TikTok and Google Maps (the owner's
          standing approval, approved reels only): it sets the date and time, checks what the site shows
          against what was asked, and only then presses Schedule, then checks the site took it.
          The pure parts (time conversion, the week planner, the refusal rules) are exported for tests.
DEPENDENCIES: playwright-core (npm), an installed Chrome or Edge.
USAGE: import { helperStatus, prepare, schedule, planWeek, scheduleRefusal } from "./helper.mjs";
NOTES: Each step that fails returns a plain sentence with what to do, never a stack trace.
       docs/helper.md says what each network's recipe does and its limits.
*/
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { defaultProjectsDir, isRanch, ranchOverlay } from "../shared/ranch.mjs";
import { onNetwork } from "./trust.mjs";
import { CHROME, CHROME_LIMITS, SHARED } from "./networks.mjs";
import { ChromeBridge, chromeExecutable, chromeWindows, closeChromeWindows, EXTENSION_STORE, findExtensionProfile, openInChrome } from "./chrome-bridge.mjs";

/* Where to sign in, and the cookie a signed-in visitor carries (only its presence is read, never its value). */
export const SIGNIN = {
  pinterest: { url: "https://www.pinterest.com/login/", host: "pinterest.", cookie: null }, // its _auth cookie exists signed out too
  x: { url: "https://x.com/login", host: "x.com", cookie: "auth_token" },
  threads: { url: "https://www.threads.com/login", host: "threads.", cookie: "sessionid" },
  linkedin: { url: "https://www.linkedin.com/login", host: "linkedin.com", cookie: "li_at" },
  tiktok: { url: "https://www.tiktok.com/login", host: "tiktok.com", cookie: "sessionid" },
  facebook: { url: "https://www.facebook.com/login", host: "facebook.com", cookie: "c_user" },
  gbp: { url: "https://business.google.com/locations", host: "google.com", cookie: "SID" },
  "line-voom": { url: "https://manager.line.biz/", host: "line.biz", cookie: null },
  "line-oa": { url: "https://manager.line.biz/", host: "line.biz", cookie: null },
};

/* Per network: where the composer is, what to click to get a file picker, and where the text goes.
   Anything missing falls back to the generic search below, so a site redesign degrades to
   "the page is open, the text is on the clipboard" instead of breaking. */
export const RECIPES = {
  bluesky: { url: (text) => `https://bsky.app/intent/compose?text=${encodeURIComponent(text)}`, textInUrl: true,
    pick: [/メディアを追加|Add media/i], signin: /bsky\.app\/?$|\/login/ },
  // X's composer since 27 Nov 2026: a <textarea> and an unnamed file input in the dialog (scheduleX); the old names stay as a fallback.
  x: { url: () => "https://x.com/compose/post", text: '[role="dialog"] :is(textarea, [data-testid="tweetTextarea_0"])',
    input: '[role="dialog"] input[type="file"], [data-testid="fileInput"]', signin: /\/login|\/i\/flow|\/i\/jf\/onboarding/ },
  threads: { url: () => "https://www.threads.com/", open: [/^(作成|Create|新しいスレッド|New thread)$/], pick: [/メディアを添付|Attach media/i], signin: /login/ },
  linkedin: { open: [/^(投稿を開始|Start a post|Create)$/], pick: [/動画|メディアを追加|Add media|Video/i], signin: /\/login|\/uas\/|authwall/ },
  tiktok: { url: () => "https://www.tiktok.com/tiktokstudio/upload", text: '[contenteditable="true"]', signin: /\/login/ },
  pinterest: { url: () => "https://www.pinterest.com/pin-creation-tool/", signin: /\/login|\/signup/ },
  facebook: { url: () => "https://business.facebook.com/latest/reels_composer", pick: [/^Add Video$|^動画を追加$/], signin: /login/ },
  youtube: { url: () => "https://www.youtube.com/upload", signin: /accounts\.google\.com/ },
  gbp: { url: () => "https://business.google.com/locations", signin: /accounts\.google\.com/ },
  "line-voom": { url: () => "https://manager.line.biz/", signin: /access\.line\.me|account\.line\.biz\/login/ },
  /* LINE broadcast: open the account's "create message" page, write the text in the first bubble, add a second
     bubble, switch it to video and open LINE's upload box; the file box inside that box takes the video. Nothing
     is sent: the person checks it and presses 配信 (or sets a time) there. */
  "line-oa": { url: () => "https://manager.line.biz/", text: "textarea", signin: /access\.line\.me|account\.line\.biz\/login/,
    before: async (page, text, expected = "") => {
      const links = page.locator('a[href*="/account/@"]');
      await links.first().waitFor({ state: "attached", timeout: 8000 }).catch(() => {});
      const { id, stop, note } = lineAccount(await links.evaluateAll((all) => all.map((a) => a.getAttribute("href"))).catch(() => []), expected);
      if (stop || !id) return { stop };
      await page.goto(`https://manager.line.biz/account/${id}/broadcast/create`, { waitUntil: "domcontentloaded", timeout: 45000 });
      await page.locator("textarea").first().waitFor({ timeout: 15000 });
      await page.locator("textarea").first().fill(text);
      // "追加" (add a bubble) does not answer a pointer click from the helper; a direct click on the visible one does.
      const added = await page.evaluate(() => { const b = [...document.querySelectorAll("button")].find((x) => x.innerText.trim() === "追加" && x.offsetParent); b?.click(); return !!b; });
      if (!added) throw Object.assign(new Error("LINE: the 追加 button to add the video bubble was not found."), { plain: true });
      await page.waitForTimeout(800);
      // The type buttons carry their name as a tooltip (title / data-original-title), not as text.
      await page.evaluate(() => [...document.querySelectorAll("button")]
        .filter((b) => (b.title || b.getAttribute("aria-label") || b.getAttribute("data-original-title")) === "動画").pop()?.click());
      await page.waitForTimeout(800);
      await page.getByText("動画をアップロード", { exact: true }).last().click({ timeout: 5000 });
      await page.waitForTimeout(1200);
      return { note };
    } },
};
const GENERIC_PICK = /^(Upload|Select (video|file)s?|Add (video|media|photo)s?|Choose file|動画を(選択|追加|アップロード)|ファイルを選択|アップロード|メディアを追加)$/i;
const GENERIC_OPEN = /^(Create|New post|Post|作成|投稿|新規投稿)$/i;

let ctx = null, opening = null, lib = null;

async function loadLib() {
  if (lib) return lib;
  try { lib = await import("playwright-core"); return lib; }
  catch { return null; }
}

/* ---------- which browser: the owner's own Chrome (through the Playwright extension) or the helper's own window ----------
   STUDIO_HELPER_BROWSER: "extension" (your Chrome), "own" (a separate window, signed in to nothing until you sign in
   there), or empty = your Chrome when the extension is installed. PLAYWRIGHT_MCP_EXTENSION_TOKEN (copied from the
   extension's connect page) skips the one "Allow" click. server/chrome-bridge.mjs is the relay; docs/helper.md. */
const browserMode = { want: "auto", token: "", using: null, note: "", bridge: null, anchors: new Set(), pending: null, lastError: null };
/* How long a connect window waits for "Allow & select" before the helper gives up (jobs wait as long). */
const CONNECT_WAIT_MS = 10 * 60e3;
const PENDING_MESSAGE = {
  click: "A Chrome window titled \"Welcome\" opened (Playwright Extension). Press \"Allow & select\" next to its own tab, once. The helper then works in that window, beside your signed-in sessions. To skip this click next time, copy the PLAYWRIGHT_MCP_EXTENSION_TOKEN line shown there into the studio's .env.",
  token: "Connecting to your Chrome (no click needed: the token in .env is used).",
};
/** Called once by the server with its settings. The token is kept in memory only and never returned. */
export function configureHelper({ browser, token, own } = {}) {
  if (own) ownBrowser.urls = own;
  const b = String(browser || "").trim().toLowerCase();
  browserMode.want = b === "own" || b === "extension" ? b : "auto";
  if (typeof token === "string") browserMode.token = token.trim();
}
/* A browser of its own for one network: STUDIO_BROWSER_TIKTOK=http://127.0.0.1:9444 is a Chrome opened with a debugging
   port, on this computer or at the far end of an SSH tunnel. TikTok notes the country a video is uploaded from, so an
   account for Japan can be served from a computer in Japan while the studio runs elsewhere (docs/helper.md). */
const ownBrowser = { urls: {}, open: new Map(), contexts: new WeakSet() };
/** {tiktok: "http://127.0.0.1:9444"} from the settings. Only addresses on this computer: a debugging port gives full
    control of a signed-in browser and has no password, so it is never read over a network. */
export function ownBrowsers(read, networks = SCHEDULERS) {
  const out = {};
  for (const n of networks) {
    const v = String(read(`STUDIO_BROWSER_${n.toUpperCase().replace(/-/g, "_")}`) || "").trim();
    if (/^http:\/\/(127\.0\.0\.1|localhost):\d{2,5}\/?$/.test(v)) out[n] = v.replace(/\/$/, "");
  }
  return out;
}
/** The networks whose own browser answers right now. */
export async function ownBrowsersReady() {
  const up = await Promise.all(Object.entries(ownBrowser.urls).map(([n, url]) =>
    fetch(`${url}/json/version`, { signal: AbortSignal.timeout(4000) }).then((r) => (r.ok ? n : null), () => null)));
  return up.filter(Boolean);
}
/** The browser for this network: its own one when it has one, else the helper's. It never falls back to the other
    browser: the wrong one would upload from the wrong country without a word. */
async function contextFor(home, network) {
  const url = ownBrowser.urls[network];
  if (!url) return context(home);
  const known = ownBrowser.open.get(network);
  if (known?.browser()?.isConnected()) return known;
  const pw = await loadLib();
  if (!pw) throw Object.assign(new Error("The browser helper is not installed yet: press Install helper (one time, about 10 MB)."), { status: 400 });
  const browser = await pw.chromium.connectOverCDP(url, { timeout: 20000 }).catch(() => null);
  const c = browser?.contexts()[0];
  if (!c) throw Object.assign(new Error(`${NAMES[network] || network} has a browser of its own, and it does not answer at ${url}. Start that Chrome (and its tunnel). If it is running, close its tabs: one that hangs holds up the rest. Then try again`), { status: 409, plain: true });
  ownBrowser.contexts.add(c);
  ownBrowser.open.set(network, c);
  return c;
}
const inOwnBrowser = (page) => { try { return ownBrowser.contexts.has(page.context()); } catch { return false; } };
/** The Chrome link key, saved from Settings (kept in memory only, never returned). Empty turns auto-connect off. */
export function setExtensionToken(token) { browserMode.token = String(token || "").trim(); }
/** With the key saved, connect to Chrome with no click: at studio start and whenever the link drops. */
let reconnectTimer = null;
let linkWanted = () => true;
/** When should the link be held open by itself? (the server says: only when the open project posts through Chrome) */
export function setLinkWanted(fn) { linkWanted = fn; }
export function autoReconnect(delayMs = 4000) {
  if (!browserMode.token || ctx || browserMode.pending || reconnectTimer) return;
  try { if (!linkWanted()) return; } catch { /* unknown: link as before */ }
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    if (!browserMode.token || ctx || browserMode.pending) return;
    beginConnect().catch((e) => { browserMode.lastError = { at: new Date().toISOString(), message: String(e.message || e).split("\n")[0] }; });
  }, delayMs);
}
/* Where the person signs in, in plain words, for the browser the helper is using. */
const where = (network) => (ownBrowser.urls[network] ? "in the browser set aside for it" : browserMode.using === "extension" ? "in your Chrome (the tab is open)" : "in the helper window once (it remembers you)");
/** Is the Playwright extension usable on this computer? {ok, why, profile, exe}. */
function extensionAvailable() {
  const exe = chromeExecutable();
  if (!exe) return { ok: false, why: "Google Chrome is not installed in its usual place" };
  const profile = findExtensionProfile();
  if (!profile) return { ok: false, why: "the Playwright extension is not installed in Chrome" };
  return { ok: true, profile, exe };
}
/** What the Accounts page shows about the helper's browser (never the token). */
export function browserState() {
  const ext = extensionAvailable();
  const mode = browserMode.using || (browserMode.want !== "own" && ext.ok ? "extension" : "own");
  const p = browserMode.pending;
  return { mode, setting: browserMode.want, connected: !!ctx, extensionInstalled: ext.ok, extensionStore: EXTENSION_STORE,
    autoConnect: !!browserMode.token,
    pending: p ? { since: new Date(p.since).toISOString(), until: p.wait ? new Date(p.since + p.wait).toISOString() : null, message: p.message } : null,
    lastError: browserMode.lastError,
    error: browserMode.lastError?.message || null,
    note: browserMode.note || (browserMode.want !== "own" && !ext.ok ? `Using the helper's own window: ${ext.why}.`
      : ctx && browserMode.using === "extension" ? "Connected to your Chrome. Keep its \"Welcome\" window open (minimizing is fine): closing it disconnects the helper." : "") };
}
/** The extension to use (your Chrome), or null when the helper uses its own window. */
function wantsExtension() {
  const ext = extensionAvailable();
  return browserMode.want !== "own" && ext.ok ? ext : null;
}
/* The helper's connect windows, by window handle, kept across restarts: a new connect closes the old one, so Chrome
   does not fill up with dead "Welcome" windows (2026-11-09: eleven were open). */
const WINDOWS_FILE = join(tmpdir(), "lazycow-helper-windows.json");
function openConnectWindow(url, ext) {
  let old = [];
  try { old = JSON.parse(readFileSync(WINDOWS_FILE, "utf8")); } catch { /* none yet */ }
  try { closeChromeWindows(old); } catch { /* best effort */ }
  const before = new Set(chromeWindows().map((w) => w.hwnd));
  openInChrome(url, { profile: ext.profile, exe: ext.exe, newWindow: true });
  setTimeout(() => {
    try {
      const fresh = chromeWindows().filter((w) => !before.has(w.hwnd)).map((w) => w.hwnd);
      if (fresh.length) writeFileSync(WINDOWS_FILE, JSON.stringify(fresh));
    } catch { /* best effort */ }
  }, 3000);
}
/** Start connecting to your Chrome and return at once: a small "Welcome" window opens there for the one Allow click
    (none with the token). While it waits, browserState().pending says so; jobs wait for the same connection.
    reopen: open the window again (the person closed or missed it). Never blocks on the click. */
export async function beginConnect({ reopen = false } = {}) {
  if (ctx) return browserState();
  const ext = wantsExtension();
  if (!ext) return browserState();
  const was = browserMode.pending;
  if (was) {
    if (reopen) { try { openConnectWindow(was.bridge.connectUrl(), ext); } catch { /* the state says it is waiting */ } }
    return browserState();
  }
  const pw = await loadLib();
  if (!pw) throw Object.assign(new Error("The browser helper is not installed yet: press Install helper (one time, about 10 MB)."), { status: 400 });
  const bridge = new ChromeBridge({ token: browserMode.token, clientName: "Lazycow Studio" });
  await bridge.start();
  // No click deadline: the relay stays up until Allow or Cancel, so the Welcome page never points at a dead relay
  // ("Failed to connect to MCP relay: WebSocket error" was a page whose relay had already timed out, 2026-11-09).
  const wait = browserMode.token ? 30000 : 0;
  const pending = { since: Date.now(), wait, bridge, message: browserMode.token ? PENDING_MESSAGE.token : PENDING_MESSAGE.click };
  browserMode.pending = pending;
  browserMode.lastError = null;
  pending.promise = (async () => {
    // Its own window: a new tab in your window could land inside another client's collapsed tab group, out of sight.
    openConnectWindow(bridge.connectUrl(), ext);
    try {
      await (wait ? bridge.waitForExtension(wait) : bridge.ready);
    } catch (e) {
      if (pending.cancelled) throw Object.assign(new Error("Connecting to your Chrome was cancelled."), { status: 409, plain: true });
      throw Object.assign(new Error(browserMode.token
        ? "Your Chrome did not accept the helper within 30 seconds. The token in .env (PLAYWRIGHT_MCP_EXTENSION_TOKEN) may be old: copy it again from the Playwright \"Welcome\" window, then try again."
        : `The Welcome page let go before connecting (${String(e.message || e).split("\n")[0]}). Press Connect again; a new window opens.`), { status: 409, plain: true, cause: e });
    }
    const browser = await pw.chromium.connectOverCDP(bridge.cdpUrl(), { isLocal: true, timeout: 0, noDefaults: true });
    const c = browser.contexts()[0];
    if (!c) throw new Error("the extension gave no browser context");
    // The tab you allowed stays yours: the helper never closes or navigates a tab it did not open.
    browserMode.anchors = new Set(c.pages());
    browserMode.bridge = bridge;
    browserMode.using = "extension";
    browserMode.note = "";
    const gone = () => {
      if (ctx === c) {
        ctx = null;
        // Closing the "Welcome" window (its last tab) ends the extension's connection for this client.
        browserMode.lastError = { at: new Date().toISOString(), message: "The helper's Chrome window (\"Welcome\") was closed, so the helper let go of your Chrome. Press Connect to connect again." };
      }
      if (browserMode.bridge === bridge) browserMode.bridge = null;
      bridge.stop();
      autoReconnect();  // with the Chrome link key saved, the studio links up again on its own
    };
    browser.on("disconnected", gone);
    bridge.onclose = gone;
    ctx = c;
    return c;
  })();
  pending.promise.then(() => { browserMode.lastError = null; }, (e) => {
    bridge.stop();
    browserMode.lastError = { at: new Date().toISOString(), message: String(e.message || e).split("\n")[0] };
  }).finally(() => { if (browserMode.pending === pending) browserMode.pending = null; });
  return browserState();
}
/** Stop waiting for the Allow click (the Welcome window can be closed by hand). */
export function cancelConnect() {
  const p = browserMode.pending;
  if (p) { p.cancelled = true; p.bridge.stop(); }
  return browserState();
}

export async function helperStatus(home) {
  const pw = await loadLib();
  const browser = browserState();
  let s = home ? signins(home) : {};
  if (browser.mode === "extension") {
    // Your Chrome: only what it says right now counts; the helper's old window does not.
    s = { ...Object.fromEntries(Object.keys(SIGNIN).map((n) => [n, null])), ...(home ? seenSignedOut(lastSeen(home)) : {}) };
    if (ctx) s = { ...s, ...(await liveSignins(ctx).catch(() => ({}))) };
  }
  return { installed: !!pw, open: !!ctx, pages: ctx ? ctx.pages().map((pg) => pg.url().split("?")[0]) : [], signins: s, browser };
}

/** Sign-in state from the connected browser's cookie jar: cookie NAMES only, values are never read out. */
async function liveSignins(c) {
  const nets = Object.entries(SIGNIN).filter(([, s]) => s.cookie);
  const urls = [...new Set(nets.map(([, s]) => new URL(s.url).origin))];
  const names = (list) => list.map((k) => ({ name: k.name, domain: String(k.domain || "") }));
  let jar;
  try {
    jar = names(await c.cookies(urls));
  } catch {
    // The relay forwards browser-wide calls through one tab; if that is refused, ask a tab of our own.
    const page = await c.newPage();
    try {
      const cdp = await c.newCDPSession(page);
      jar = names((await cdp.send("Network.getCookies", { urls })).cookies || []);
      await cdp.detach().catch(() => {});
    } finally { await page.close().catch(() => {}); }
  }
  return Object.fromEntries(nets.map(([n, s]) => [n, jar.some((k) => k.name === s.cookie && k.domain.includes(s.host))]));
}

/* What the helper last saw per network (true = signed in), so sites without a known cookie still show a state. */
const stateFile = (home) => join(home, "helper-state.json");
function lastSeen(home) {
  try { return JSON.parse(readFileSync(stateFile(home), "utf8")); } catch { return {}; }
}
function remember(home, network, signedIn) {
  try {
    const s = lastSeen(home); s[network] = { signedIn, at: new Date().toISOString(), by: browserMode.using || "" };
    writeFileSync(stateFile(home), JSON.stringify(s, null, 2));
  } catch { /* the badge is a convenience; never fail a post over it */ }
}

function forget(home, network) {
  try { const s = lastSeen(home); if (s[network]?.signedIn === false) { delete s[network]; writeFileSync(stateFile(home), JSON.stringify(s, null, 2)); } } catch { /* as in remember */ }
}
/** Sites without a sign-in cookie (LINE): signed out when your Chrome was last asked to sign in there, for a day. Accounts said "Ready"
    while every hourly read ended at LINE's sign-in page (27 Dec 2026). `seen` is helper-state.json. */
export function seenSignedOut(seen, now = Date.now()) {
  return Object.fromEntries(Object.entries(seen || {}).filter(([n, v]) => SIGNIN[n] && !SIGNIN[n].cookie && v?.by === "extension" && v.signedIn === false
    && now - Date.parse(v.at) < 26 * 3600e3).map(([n]) => [n, false]));
}
/** Per network: true (signed in), false (not), or null (cannot tell yet), for the helper's own window. */
export function signins(home) {
  const out = Object.fromEntries(Object.keys(SIGNIN).map((n) => [n, null]));
  const seen = lastSeen(home);
  for (const [n, v] of Object.entries(seen)) if (n in out) out[n] = !!v.signedIn;
  const db = ["Default/Network/Cookies", "Default/Cookies"].map((p) => join(home, "browser", p)).find((p) => existsSync(p));
  if (!db) return out;
  // Chrome keeps the file open while the window is up: read a copy.
  const copy = join(tmpdir(), `lazycow-cookies-${process.pid}.db`);
  try {
    copyFileSync(db, copy);
    const { DatabaseSync } = globalThis.process.getBuiltinModule("node:sqlite");
    const sql = new DatabaseSync(copy, { readOnly: true });
    const rows = sql.prepare("SELECT host_key, name FROM cookies").all();
    sql.close();
    for (const [n, s] of Object.entries(SIGNIN)) {
      if (!s.cookie) continue;
      const has = rows.some((r) => r.name === s.cookie && String(r.host_key).includes(s.host));
      // A missing cookie means signed out; a present one wins unless the helper saw a sign-in page since.
      out[n] = has ? (seen[n]?.signedIn === false ? false : true) : false;
    }
  } catch { /* no sqlite or locked file: fall back to what the helper last saw */ }
  finally { rmSync(copy, { force: true }); }
  return out;
}

/** Open the sign-in page of each network asked for (or every one not signed in yet) in the helper window. */
/* Which sign-in tabs to open in your own Chrome. A network asked for by name gets its tab unless it is known to be signed
   in: LINE has no sign-in cookie to read, so a check-by-cookie alone never opened it ("I don't see LINE on any tab",
   12 Nov). With no names, only the networks whose cookie shows them signed out. */
export function signinTabs(table, now, networks) {
  if (networks?.length) return networks.filter((n) => table[n] && now[n] !== true);
  return Object.keys(table).filter((n) => table[n].cookie && now[n] === false);
}

export async function openSignin({ home, networks }) {
  // Your Chrome, not connected yet: start connecting and answer at once; the page polls /api/helper (browser.pending).
  if (!ctx && wantsExtension()) {
    const browser = await beginConnect({ reopen: true });
    return { opened: [], pending: true, message: browser.pending?.message || "Connecting to your Chrome.", browser };
  }
  const c = await context(home);
  // Your Chrome: connecting is the point; only sites it is really signed out of get a sign-in tab.
  const now = browserMode.using === "extension" ? { ...signins(home), ...(await liveSignins(c).catch(() => ({}))) } : signins(home);
  if (browserMode.using === "extension") {
    const out = signinTabs(SIGNIN, now, networks);
    for (const n of out) {
      forget(home, n);  // the person signs in now: "signed out" is no longer known, the next read says
      const page = await c.newPage();
      await page.goto(SIGNIN[n].url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
    }
    return { opened: out, signins: now, browser: browserState() };
  }
  const list = (networks?.length ? networks : Object.keys(SIGNIN).filter((n) => now[n] !== true && n !== "line-oa"))
    .filter((n) => SIGNIN[n]);
  for (const n of list) {
    const page = await c.newPage();
    await page.goto(SIGNIN[n].url, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
  }
  const first = c.pages().find((p) => p.url() !== "about:blank");
  await first?.bringToFront().catch(() => {});
  return { opened: list };
}

async function context(home) {
  if (ctx) return ctx;
  // Your Chrome: wait (a job may) for the one connection, started here or by the Connect button.
  if (wantsExtension()) {
    if (!browserMode.pending) await beginConnect();
    const p = browserMode.pending;
    if (ctx) return ctx;
    if (!p) throw Object.assign(new Error(browserMode.lastError?.message || "Could not connect to your Chrome."), { status: 409, plain: true });
    // A job waits up to 10 minutes for the click; the Welcome page keeps waiting after that (until Allow or Cancel).
    let t;
    const late = new Promise((_, fail) => { t = setTimeout(() => fail(Object.assign(new Error("Nobody pressed \"Allow & select\" in the Chrome window titled \"Welcome\" within 10 minutes, so this job stopped. The window still waits: press Allow there, then run the job again."), { status: 409, plain: true })), CONNECT_WAIT_MS); });
    return Promise.race([p.promise, late]).finally(() => clearTimeout(t));
  }
  if (opening) return opening;
  const pw = await loadLib();
  if (!pw) throw Object.assign(new Error("The browser helper is not installed yet: press Install helper (one time, about 10 MB)."), { status: 400 });
  opening = (async () => {
    const ext = extensionAvailable();
    // The old way, only when your Chrome cannot be used: a separate window that remembers its own sign-ins.
    browserMode.note = browserMode.want === "own" ? "" : `Using the helper's own window, because ${ext.why}. Sign in there once, or install the Playwright extension (${EXTENSION_STORE}) to use your own Chrome.`;
    browserMode.using = "own";
    return launchOwn(pw, home);
  })();
  try {
    ctx = await opening;
    ctx.on("close", () => { ctx = null; });
    return ctx;
  } finally { opening = null; }
}

/** The helper's browser context (connecting or launching it first). For readers in this file and checks. */
/** True while the helper is connected to your own Chrome (no connect page, no click needed for the next job). */
export const extensionConnected = () => !!ctx && browserMode.using === "extension";

function launchOwn(pw, home) {
  const dir = join(home, "browser");
  mkdirSync(dir, { recursive: true });
  const launch = (channel) => pw.chromium.launchPersistentContext(dir, {
    channel, headless: false, viewport: null, acceptDownloads: false,
    args: ["--start-maximized", "--no-first-run", "--no-default-browser-check"],
  });
  return launch("chrome").catch(() => launch("msedge")).catch(() => {
    throw Object.assign(new Error("Could not open Chrome or Edge for the helper. Install Google Chrome, then try again."), { status: 400 });
  });
}

/* Your Chrome (through the extension) may not read files from disk: Chrome blocks that unless the extension's
   "Allow access to file URLs" switch is on. So the bytes go to the page instead (Playwright builds the File there,
   up to 50 MB). Bigger files try the path and, if Chrome refuses, say which switch to turn on. Own window: the path. */
const MIME = { ".mp4": "video/mp4", ".mov": "video/quicktime", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
export const BUFFER_LIMIT = 48e6;
/** What to hand a file input: the path (own window, or a big file) or {name, mimeType, buffer} (your Chrome). */
export function filePayload(file, { extension, size }) {
  if (!extension || size > BUFFER_LIMIT) return file;
  const name = file.split(/[\\/]/).pop();
  const ext = (name.match(/\.[^.]+$/) || [""])[0].toLowerCase();
  return { name, mimeType: MIME[ext] || "application/octet-stream", buffer: readFileSync(file) };
}
async function attachFile(target, file) {
  const set = (v, o) => (typeof target.setInputFiles === "function" ? target.setInputFiles(v, o) : target.setFiles(v, o));
  const own = inOwnBrowser(target.page());  // perhaps another computer: a path on this one means nothing there
  const extension = own || browserMode.using === "extension";
  const v = filePayload(file, { extension, size: statSync(file).size });
  if (own && typeof v === "string") throw Object.assign(new Error("The file is over 48 MB, which is too big to hand to a browser on another computer. Export a smaller file"), { plain: true });
  if (typeof v !== "string") return set(v, { timeout: 180000 });
  if (!extension) return set(v);
  try { return await set(v, { timeout: 30000 }); }
  catch {
    throw Object.assign(new Error("The file is over 48 MB, and Chrome does not let the Playwright extension read files from disk. In Chrome open chrome://extensions, Playwright Extension, Details, turn on \"Allow access to file URLs\", then try again."), { plain: true });
  }
}

async function clickByName(page, patterns, timeout = 4000) {
  for (const rx of patterns) {
    const el = page.getByRole("button", { name: rx }).or(page.getByRole("link", { name: rx })).or(page.getByText(rx)).first();
    try { await el.click({ timeout }); return true; } catch { /* try the next name */ }
  }
  return false;
}

async function attach(page, recipe, file) {
  // 1. A file box already on the page (most composers keep one hidden).
  const sel = recipe.input || 'input[type="file"]';
  const inputs = page.locator(sel);
  const n = await inputs.count().catch(() => 0);
  for (let i = n - 1; i >= 0; i--) {
    const accept = (await inputs.nth(i).getAttribute("accept").catch(() => "")) || "";
    if (!accept || /video|\*/.test(accept)) {
      try { await attachFile(inputs.nth(i), file); return true; } catch { /* next */ }
    }
  }
  // 2. A button that opens the site's file picker: catch the picker and answer it ourselves.
  const chooser = page.waitForEvent("filechooser", { timeout: 8000 }).catch(() => null);
  const clicked = await clickByName(page, [...(recipe.pick || []), GENERIC_PICK], 2500);
  const fc = clicked ? await chooser : null;
  if (fc) { await attachFile(fc, file); return true; }
  return false;
}

async function writeText(page, recipe, text) {
  if (recipe.textInUrl) return true;
  const box = page.locator(recipe.text || '[contenteditable="true"], textarea').first();
  try {
    await box.click({ timeout: 4000 });
    const lines = text.split("\n");
    for (let i = 0; i < lines.length; i++) {
      if (lines[i]) await page.keyboard.insertText(lines[i]);
      if (i < lines.length - 1) await page.keyboard.press("Shift+Enter");
    }
    return true;
  } catch { return false; }
}

/* A sign-in page: the site sent us to its login address, or shows a password / username box. */
async function signedOut(page, recipe) {
  if (recipe.signin && recipe.signin.test(page.url())) return true;
  const box = page.locator('input[type="password"], input[autocomplete="username"], input[name="session_key"]');
  return (await box.count().catch(() => 0)) > 0 && (await box.first().isVisible().catch(() => false));
}

/** Open the composer with the file and text in place. Returns {state, message} in plain words. */
export async function prepare({ home, network, url, file, text, name, account = "" }) {
  // Your Chrome, not connected yet: start connecting and answer at once (this is a button press, not a job).
  if (!ctx && wantsExtension()) {
    const b = await beginConnect({ reopen: true });
    return { state: "connect", message: `${b.pending?.message || "Connecting to your Chrome."} Then press Open in helper again.`, browser: b };
  }
  const c = await context(home);
  const recipe = RECIPES[network] || {};
  const target = recipe.url ? recipe.url(text) : url;
  if (!target) throw Object.assign(new Error(`There is no upload page saved for ${name || network}; add one under Accounts.`), { status: 400 });
  const page = await c.newPage();
  await c.grantPermissions(["clipboard-read", "clipboard-write"], { origin: new URL(target).origin }).catch(() => {});
  await page.goto(target, { waitUntil: "domcontentloaded", timeout: 45000 });
  await page.bringToFront();
  await page.waitForTimeout(3500);
  await page.evaluate((t) => navigator.clipboard?.writeText(t).catch(() => {}), text).catch(() => {});
  const out = await signedOut(page, recipe);
  remember(home, network, !out);
  if (out) {
    return { state: "signin", message: `Sign in to ${name || network} ${where()}, then press Open in helper again.` };
  }
  if (recipe.open?.length || !recipe.url) await clickByName(page, [...(recipe.open || []), GENERIC_OPEN], 2500);
  await page.waitForTimeout(1500);
  if (recipe.before) {
    const { stop } = (await recipe.before(page, text, account).catch((e) => { console.error(`[helper] ${network} setup: ${e.message}`); return null; })) || {};
    if (stop) return { state: "stop", message: stop };  // the wrong account: nothing is written or attached
  }
  const filed = await attach(page, recipe, file);
  await page.waitForTimeout(1500);
  const texted = recipe.before ? await page.locator(recipe.text).first().inputValue().then((v) => v.trim() === text.trim()).catch(() => false) : await writeText(page, recipe, text);
  const parts = [];
  parts.push(filed ? "the video is attached" : "drag the video in (the page did not offer a file box)");
  parts.push(texted ? "the text is written" : "paste the text (Ctrl+V, it is on the clipboard)");
  return {
    state: filed && texted ? "ready" : "partial",
    message: `${name || network}: ${parts.join(", ")}. Check it in the helper window and press Post or Schedule there.`,
  };
}

/* ====================================================================================================
   Scheduling: the helper sets the date and time and presses Schedule itself (X, TikTok, Google Maps).
   ==================================================================================================== */

/** Networks the helper can schedule end to end. */
export const SCHEDULERS = CHROME;
/** Days ahead each site accepts a scheduled post (TikTok: 10 days; the others far more): `ahead` in shared/channels.json. */
/* Pinterest takes 30 days; 9 keeps at most ~9 Pins waiting there at once (third-party guides speak of a cap of 10). */
export const MAX_DAYS_AHEAD = CHROME_LIMITS;
/** A post time must carry its zone, so "19:00" never means the wrong 19:00. */
export const AT_RX = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::\d{2})?(Z|[+-]\d{2}:\d{2})$/;
/** A booked time as its audience reads it, from its own offset: "2026-11-22 19:00 JST". The network's own scheduler is
    typed in this computer's clock, which can differ (this PC runs on Singapore time): messages give both. */
export function audienceTime(at) {
  const m = AT_RX.exec(String(at));
  if (!m) return String(at);
  const off = m[6] === "Z" ? "+00:00" : m[6];
  return `${m[1]}-${m[2]}-${m[3]} ${m[4]}:${m[5]} ${off === "+09:00" ? "JST" : `UTC${off}`}`;
}
/** One clock in a message (30 Nov 2026: "on this computer's clock (… for your audience)" put two clocks in one sentence):
    the audience's time, and how the site shows it only when this computer's clock differs. `zone` is the clock of the browser
    that was used, when that is one on another computer (a network's own browser). */
export function onSite(at, shown, zone) {
  const m = AT_RX.exec(String(at)), mins = (o) => (o === "Z" ? 0 : Math.sign(+`${o[0]}1`) * (+o.slice(1, 3) * 60 + +o.slice(4, 6)));
  const here = zone ? mins(zoneOffset(new Date(String(at)), zone)) : -new Date(Date.parse(String(at))).getTimezoneOffset();
  return (m ? mins(m[6]) : here) === here ? audienceTime(at) : `${audienceTime(at)} (the site shows ${shown}, ${zone ? "its browser" : "this computer"}'s clock)`;
}
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const pad = (n) => String(n).padStart(2, "0");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/* Statuses that hold a slot in the posting log (a dropped or failed post frees it). */
const HOLDS = new Set(["planned", "queued", "scheduled", "posted"]);
/** A failed post that may be public after all (py/studio/posting.py MAYBE): the plan leaves its reel alone there until a
    person has looked. */
export const maybeOut = (/** @type {{ status: string, note?: string | null }} */ r) => r.status === "failed" && String(r.note || "").startsWith("maybe out: ");

function parts(year, month, day, hour, minute, timeZone) {
  const weekday = WD[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  return { year, month, day, hour, minute, weekday, hour12: hour % 12 || 12, ampm: hour < 12 ? "am" : "pm", timeZone };
}

/** The wall clock of an instant (ISO with an offset) in an IANA time zone, e.g. what the browser's own clock shows. */
export function localParts(at, timeZone) {
  if (!(at instanceof Date) && !AT_RX.test(String(at))) throw new Error(`The time needs a zone, e.g. 2026-11-13T19:00+09:00 (got ${at}).`);
  const d = at instanceof Date ? at : new Date(at);
  const f = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" });
  const p = Object.fromEntries(f.formatToParts(d).map((x) => [x.type, x.value]));
  return parts(+p.year, +p.month, +p.day, +p.hour % 24, +p.minute, timeZone);
}

/** "+09:00" for Asia/Tokyo at that instant. */
export function zoneOffset(date, timeZone) {
  const name = new Intl.DateTimeFormat("en-US", { timeZone, timeZoneName: "longOffset" }).formatToParts(date).find((p) => p.type === "timeZoneName")?.value || "GMT";
  return name === "GMT" ? "+00:00" : name.slice(3);
}

/** "2026-11-13" + "19:00" in Asia/Tokyo -> "2026-11-13T19:00+09:00". */
export function zonedIso(ymd, hhmm, timeZone) {
  const first = zoneOffset(new Date(`${ymd}T${hhmm}:00Z`), timeZone);
  const second = zoneOffset(new Date(`${ymd}T${hhmm}${first}`), timeZone);  // a DST edge settles on the second look
  return `${ymd}T${hhmm}${second}`;
}

/** A time that comes in without an offset is on the audience's clock, as py/studio/posting.py said() reads it; one with an
 *  offset, or no zone set, stays as it is. @param {string} at @param {string} timeZone */
export function theirTime(at, timeZone) {
  const m = /^(\d{4}-\d\d-\d\d)T(\d\d:\d\d)$/.exec(at || "");
  return m && timeZone && Number.isFinite(Date.parse(`${at}:00Z`)) ? zonedIso(m[1], m[2], timeZone) : at;
}

/** The calendar day (YYYY-MM-DD) an instant falls on in a zone. A time without a zone is this computer's. */
export function dayIn(at, timeZone) {
  const p = localParts(new Date(at instanceof Date ? at.getTime() : Date.parse(at)), timeZone);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}
const addDays = (ymd, n) => new Date(Date.parse(`${ymd}T00:00:00Z`) + n * 86400e3).toISOString().slice(0, 10);

/** What each site shows once the time is set, so the helper can check it before pressing. */
export function xLabel(p) {
  return `Will send on ${p.weekday}, ${MON[p.month - 1]} ${p.day}, ${p.year} at ${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}`;
}
export function tiktokLabels(p) {
  return { date: `${p.year}年${p.month}月${p.day}日`, time: `${pad(p.hour)}:${pad(p.minute)}` };
}
export function gbpLabels(p) {
  return { date: `${pad(p.day)}/${pad(p.month)}/${p.year}`, time: `${pad(p.hour)}:${pad(p.minute)}`, listed: `Scheduled ${p.day} ${MON[p.month - 1]}` };
}

/** Trailing lines made only of #tags, split off (TikTok wants each tag typed and closed with a space). */
export function splitTags(text) {
  const lines = String(text).replace(/\s+$/, "").split("\n");
  const tags = [];
  while (lines.length && /^\s*(#[^\s#]+\s*)+$/.test(lines[lines.length - 1])) tags.unshift(...lines.pop().trim().split(/\s+/));
  return { body: lines.join("\n").replace(/\s+$/, ""), tags };
}

/** The lines of a text a site's box does not hold, spaces aside. 30 Dec 2026: TikTok's box was still making the new line
    and dropped the second one of a caption (its question); only the first line was looked at, so it was booked like that. */
export function missingLines(typed, body) {
  const flat = (s) => String(s).replace(/[\s\u200b\ufeff]+/g, ""), all = flat(typed);
  return String(body).split("\n").map((l) => l.trim()).filter((l) => l && !all.includes(flat(l)));
}

/** The file, text and extras for one network from a reel's manifest (/api/reel): the music cut, never the
    no-music one; for Google Maps the 1200x900 cover, and the "ボタン：… → URL" line becomes the Book button. */
export function postFor(manifest, network, may = (f) => !onNetwork(f)) {
  const BORROW = { "line-oa": ["line-voom", "facebook"] };
  // Your Chrome takes a file of up to BUFFER_LIMIT from the helper: prefer a cut that fits, else the first one.
  const fits = (c) => (c.videos || []).some((v) => { try { const f = join(c.dir, v.file); return may(f) && statSync(f).size <= BUFFER_LIMIT; } catch { return false; } });
  const cands = [network, ...(BORROW[network] || [])].map((n) => (manifest?.channels || []).find((c) => c.name === n && c.dir && c.videos?.length)).filter(Boolean);
  const ch = cands.find(fits) || cands[0] || (manifest?.channels || []).find((c) => c.name === network);
  if (!ch?.dir) return null;
  let text = String(ch.post || "").replace(/utm_source=[a-z-]+/g, `utm_source=${network}`).replace(/\s+$/, "");
  const extra = {};
  let file;
  if (network === "gbp") {
    const files = ch.files || [];
    file = files.find((f) => /^cover_1200x900\.jpe?g$/i.test(f)) || files.find((f) => /^cover_.*\.jpe?g$/i.test(f));
    const lines = text.split("\n");
    const i = lines.findLastIndex((l) => /^\s*ボタン\s*[:：]/.test(l));
    if (i >= 0) {
      const u = /(https:\/\/\S+)/.exec(lines[i]);
      if (u) extra.url = u[1];
      lines.splice(i, 1);
    }
    text = lines.join("\n").replace(/\s+$/, "");
  } else {
    file = (ch.videos || []).map((v) => v.file).find((f) => /\.mp4$/i.test(f) && !/no-music/i.test(f));
  }
  if (!file) return null;
  return { file: join(ch.dir, file), text, extra, headline: headlineOf(manifest, ch) };
}
/** The line a viewer reads first: the reel's title, else the post's first line. */
export function headlineOf(manifest, ch) {
  const t = String(manifest?.title || "").trim();
  if (t) return t;
  return String(ch?.post || "").split("\n").map((l) => l.trim()).find(Boolean) || "";
}

/** Why the helper must not schedule this (a plain sentence), or null when it may.
    Approved reels only; a time with a zone, ahead of now and inside the site's window; never a second
    copy of the same reel on the same network at the same time; never while the same one is in flight. */
export function scheduleRefusal({ status, slug, network, at, posts = [], now = Date.now(), busy = false }) {
  if (!SCHEDULERS.includes(network)) return `The helper schedules on ${SCHEDULERS.map((n) => NAMES[n] || n).join(", ")} only; ${network} is not one of them.`;
  if (!status) return `There is no review record for ${slug}, so it cannot be confirmed as approved. Only approved reels are scheduled.`;
  if (status !== "approved") return `${slug} is "${status}", not approved. Approve it in the studio first; only approved reels are scheduled.`;
  if (!AT_RX.test(String(at || ""))) return "The time needs a date, a time and a zone, e.g. 2026-11-13T19:00+09:00.";
  const t = Date.parse(at);
  if (t < now + 15 * 60e3) return "That time is past or less than 15 minutes away: pick a later time.";
  const most = MAX_DAYS_AHEAD[network];
  if (t > now + most * 86400e3) return `${network === "tiktok" ? "TikTok" : network} schedules at most ${most} days ahead: pick a nearer day.`;
  const same = posts.find((r) => r.slug === slug && r.network === network && HOLDS.has(r.status) && r.at && Date.parse(r.at) === t);
  if (same) return `${slug} is already ${same.status} on ${network} at that time (post ${same.id}); it is not scheduled twice.`;
  if (busy) return `${slug} is already being scheduled on ${network}; wait for that job to finish.`;
  return null;
}

/** Spread approved reels over the next days: one post per network per day at its usual hour in the audience's zone
    (19:00, or slots[net].usual; a network with weekday slots on those days only: WEEKLY), skipping days a network already has a
    post, never the same reel twice on one network, and never the same headline on one network on two days in a row.
    reels: [{slug, headline, networks, score?, seconds?}] (approved, with files for those networks); the best score
    goes first. slots: {net: {usual, others, learned?}} from channels.json postTimesJst (autoplan.mjs postSlots; learned:
    the readings' better hour band made it the usual hour, and the booking says so); every
    EXPLORE_EVERY-th booking on a network goes to one of its other hours and is marked test: "hour".
    Returns {plan, skipped}. */
/* Per network: the fewest days between two posts (Facebook every other day), and how many days around a post no other
   post of the same theme may land (a reel's theme is the first word of its id: aerial-1108-3 is "aerial").
   16 Nov: eight near-identical Facebook reels a day apart; one was shown to people (100 plays), seven to nobody, on a
   Page with no limits. Spacing and variety are the test; the cause is not proven. */
export const GAP = { facebook: 2 };
export const THEME_DAYS = { facebook: 3 };
/* BL-055 (PDCA 21 Nov): TikTok was booked eight aerial-* reels in a row (reels came in id order and only Facebook had a
   theme rule). Every network now keeps a theme off for THEME_DAYS_ALL days around a post (a network's own THEME_DAYS
   wins; themeDays: 0 switches the general rule off), and the reels are tried best score first (reel.score, from
   /api/perf/scores), not in id order. */
export const THEME_DAYS_ALL = 3;
/* BL-056: the YouTube gate. 21 Nov, Shorts at 24 h: the four that opened with 「〜からこそ」 and ran 18 s or more got
   924-1,095 views; every 14 s Short got 202 or fewer. A Short under minSec, or opening with the same phrase as one
   within openerDays, goes after the others (the short one furthest back: its evidence is the strongest); the same
   title within titleDays is never booked. */
export const YT_GATE = { minSec: 18, openerDays: 7, titleDays: 14 };
/* 30 Nov 2026 (an outside review: "the same headline two or three times", a headline used about 5 times): no headline
   twice on one network within HEADLINE_DAYS days, on every network (YouTube's titleDays was the only such rule). */
export const HEADLINE_DAYS = 30;
/** The first clause of a title, where the hook sits (as py/studio/perf.py opener): 「静かだからこそ、よく話せる。｜Cafe Kumo」 -> 静かだからこそ. */
export const openerOf = (title) => String(title || "").split(/[｜|]/)[0].split(/[。、,，.!?！？:：]/)[0].trim();
/** A reel's theme is its name's first word; a reel about one event (ev-*, py/studio/happening.py) is a topic of its own. */
export const themeOf = (slug) => (/^ev-/.test(String(slug || "")) ? String(slug) : String(slug || "").split("-")[0]);
/* Explainers (slugs ex-*) are one format with many topics (27 Nov 2026, the owner: "schedule them for shorts and reels
   and stories"). As one theme under the 3-day rule a network took one every 4 days (4 of 38 booked in two weeks, none on
   YouTube); as a theme each they would take every free day (they rank first). So a network takes one every other day.
   The same day the owner: "no need to swap - just post them together". On a daily network that takes one post a day
   (YouTube, Instagram, X, Bluesky, Pinterest) an explainer has a slot of its own beside the day's reel, at an hour the
   network does not list (explainerHour), and the reel's slot takes reels only. Facebook (every other day), TikTok at
   several a day, Google Maps and the weekly networks keep explainers in their one slot, under the theme rule's switch. */
export const EXPLAINER_GAP = 1;
export const isExplainerSlug = (slug) => /^ex-/.test(String(slug || ""));
export const EXPLAINER_HOURS = ["21:30", "12:00", "08:00"];
/** The explainer slot's hour on a network with these hours ({usual, others}): the first of EXPLAINER_HOURS it does not list. */
export const explainerHour = (s) => EXPLAINER_HOURS.find((h) => h !== s?.usual && !(s?.others || []).includes(h)) || EXPLAINER_HOURS[0];
const dayGap = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400e3;
/** Whether `slug` on `day` breaks the theme rule against near = [[day, slug], ...] already on that network. */
export const themeClash = (slug, near, day, gap) => !(gap > 0) ? false : isExplainerSlug(slug)
  ? near.some(([d, x]) => isExplainerSlug(x) && dayGap(d, day) <= EXPLAINER_GAP)
  : near.some(([d, x]) => dayGap(d, day) <= gap && themeOf(x) === themeOf(slug));
/* BL-102 / BL-070: the learner could not tell hours apart because 48 of 57 posts went out at 18-20 JST (24 Nov). A
   daily network with more than one listed hour (slots) books every EXPLORE_EVERY-th post (counting its bookings so
   far, so it holds across runs) at one of its other hours, in turn; the rest stay at the usual hour. The weekly
   networks (LINE, LinkedIn) and Google Maps keep their fixed hours. */
export const EXPLORE_EVERY = 4;
/* 14 Dec 2026 review: the test turns only ever tried the one other listed hour (YouTube: 12:00), so 30 of 39 Shorts went
   out at 19:00 and two at 12:00: the learner still could not tell hours apart. A test turn now goes round the
   network's listed other hours and then these waking hours (each in a different band of studio.learn HOURS), skipping
   the usual hour. Three in four posts stay at the usual hour. */
export const EXPLORE_HOURS = ["12:00", "08:00", "16:00", "21:00"];
/** The hours a network's test turns go round: its listed others first, then EXPLORE_HOURS, never the usual hour. */
export const testHours = (s) => [...new Set([...(s?.others || []), ...EXPLORE_HOURS])].filter((h) => h !== (s?.usual || "19:00"));
/* BL-186 (29 Nov 2026: "the footage ... really repetitive"): a network never takes a reel whose clips overlap one it
   has the day before, that day or the day after by more than CLIP_SPACING (Jaccard of clip names) while another reel
   would do, and a worn reel (freshness under STALE_FRESH, studio.novelty) goes after the fresh ones. footage: clip
   names of reels already booked (reel.clips covers the approved ones); reel.fresh: 0-100. */
export const CLIP_SPACING = 0.34;
export const STALE_FRESH = 40;
export const clipOverlap = (a, b) => {
  if (!a?.size || !b?.size) return 0;
  let both = 0;
  for (const c of a) if (b.has(c)) both++;
  return both / (a.size + b.size - both);
};
/* What a network's viewers have seen (24 Dec 2026: "same words, same footage for the past 1-2 months"). CLIP_SPACING and
   STALE_FRESH only put a repeating reel last, so with nothing better approved it was booked anyway, and they compare file
   names: two flights over the same ridge counted as new. `seen` (py/studio/seen.py book(), {cmd: "seen"}) knows which
   clips look alike and which lines say the same. A reel is not booked where more than seen.max of it was shown on that
   network within seen.window days (shorter for a small library), nor out of its season; the plan says so. */
/** How much of a reel the reels `others` show too: {footage, lines, share}, each 0-1. The same sum as studio.seen.again. */
export function seenAgain(slug, others, seen) {
  const old = new Set(), told = new Set();
  for (const o of others) {
    if (o === slug) continue;
    for (const [k] of seen.shots?.[o] || []) { old.add(k); for (const x of seen.alike?.[k] || []) old.add(x); }
    for (const n of seen.lines?.[o] || []) told.add(n);
  }
  const mine = seen.shots?.[slug] || [], total = mine.reduce((s, [, sec]) => s + sec, 0), nos = seen.lines?.[slug] || [];
  const footage = total ? mine.reduce((s, [k, sec]) => s + (old.has(k) ? sec : 0), 0) / total : 0;
  const lines = nos.length ? nos.filter((n) => told.has(n)).length / nos.length : 0;
  const w = seen.footageWeight ?? 0.7;
  return { footage, lines, share: w * footage + (1 - w) * lines };
}
const SEASON_MONTHS = { spring: 3, summer: 6, autumn: 9, winter: 12 };  // the first month of each, as studio.library SEASON_BY_MONTH
/** Whether `day` is more than `edge` days outside the three months of `season`. */
export function outOfSeason(season, day, edge = 21) {
  const first = SEASON_MONTHS[season];
  if (!first) return false;
  const t = Date.parse(`${day}T00:00:00Z`), y = Number(day.slice(0, 4));
  return ![y - 1, y].some((at) => t >= Date.UTC(at, first - 1, 1) - edge * 86400e3 && t < Date.UTC(at, first + 2, 1) + edge * 86400e3);
}
/* PER_WEEK (30 Nov 2026, an outside review with Buffer's data: three to five posts a week per network; the studio was
   booking two a day on five networks): a network takes at most this many posts in a week (Monday to Sunday in the
   audience's zone), bookings already made included. perWeek: a number for every network, or {net: n}. */
export const PER_WEEK = 5;
/* The weekday slots (channels.json postTimesJst "Sat 10:00"): the one place that says which networks post on set days,
   which days and at what hour, in the audience's zone. A network with one such day gets one post a week, never within 7
   days of another: LINE messages land in people's chats (Saturday 10:00), LinkedIn is weekly (Sunday 19:00). Google Maps
   posts on both of its days (Friday and Saturday 12:00). BL-070: these were written in planWeek and again in the console. */
const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
/** {network: {at: {weekday 0-6: "HH:MM"}, once}} for the networks of `spec` that list weekday slots. */
export function weeklySlots(spec) {
  const out = {};
  for (const ch of spec?.channels || []) {
    const at = {};
    for (const m of (ch.postTimesJst || []).map((h) => /^(Sun|Mon|Tue|Wed|Thu|Fri|Sat) (\d{2}:\d{2})$/.exec(h))) if (m) at[WEEKDAYS.indexOf(m[1])] ??= m[2];
    if (Object.keys(at).length) out[ch.net || ch.id] = { at, once: Object.keys(at).length === 1 };
  }
  return out;
}
export const WEEKLY = weeklySlots(SHARED);
const weekOf = (day) => { const t = Date.parse(`${day}T00:00:00Z`); return new Date(t - ((new Date(t).getUTCDay() + 6) % 7) * 86400e3).toISOString().slice(0, 10); };
export function planWeek({ reels = [], networks = SCHEDULERS, posts = [], start, days = 7, timeZone = "Asia/Tokyo", now = Date.now(), limits = MAX_DAYS_AHEAD,
  themeDays = THEME_DAYS_ALL, slots = {}, perDay = {}, explainerSlot = true, footage = {}, after = {}, perWeek = Infinity, seen = null, gaps = {} }) {
  // gaps: the person's own fewest days between two posts, per network (plan.tiktokEvery); GAP is the floor.
  const gapOf = (n) => Math.max(GAP[n] || 0, Math.floor(Number(gaps[n])) || 0);
  // limits: days ahead per network; the Chrome networks by default, more (Facebook, Bluesky, YouTube) from server/autoplan.mjs.
  const nets = networks.filter((n) => n in limits);
  // Networks where explainers have their own slot beside the day's reel (EXPLAINER_GAP above); exOn: day -> its explainer.
  const ownSlot = (n) => explainerSlot && !WEEKLY[n] && gapOf(n) < 2 && Math.floor(Number(perDay[n]) || 1) <= 1;
  const exOn = Object.fromEntries(nets.map((n) => [n, new Map()]));
  const inOwnSlot = (r) => ownSlot(r.network) && isExplainerSlug(r.slug);
  const first = start || addDays(dayIn(new Date(now), timeZone), 1);
  const headlineBy = new Map(reels.map((r) => [r.slug, String(r.headline || "").trim()]));
  const off = new Set(posts.filter((r) => r.network === "all" && r.status === "skipped").map((r) => r.slug));
  const held = (r) => (HOLDS.has(r.status) || maybeOut(r)) && r.at;
  // Per network: which days hold a post (and its headline), and which reels it has already had.
  const days_ = Object.fromEntries(nets.map((n) => [n, new Map()]));
  const used = Object.fromEntries(nets.map((n) => [n, new Set()]));
  const slugOn = Object.fromEntries(nets.map((n) => [n, new Map()]));  // per network: day -> the reel booked that day
  for (const r of posts) {
    if (!nets.includes(r.network) || !held(r)) continue;
    used[r.network].add(r.slug);
    if (inOwnSlot(r)) { exOn[r.network].set(dayIn(r.at, timeZone), r.slug); continue; }  // leaves the day's reel slot free
    days_[r.network].set(dayIn(r.at, timeZone), headlineBy.get(r.slug) ?? `#${r.slug}`);
    slugOn[r.network].set(dayIn(r.at, timeZone), r.slug);
  }
  const apart = (a, b) => Math.abs(Date.parse(`${a}T00:00:00Z`) - Date.parse(`${b}T00:00:00Z`)) / 86400e3;
  const plan = [], skipped = [], count = new Map();
  const booked = Object.fromEntries(nets.map((n) => [n, posts.filter((r) => r.network === n && held(r) && !inOwnSlot(r)).length]));  // for the test-hour turn
  /* perDay (owner, 25 Nov: "tiktok is a little slow to the party, 2-3 videos a day"): a network may take up to 4 posts a
     day, each at its own hour: its listed hours (channels.json postTimesJst, usual first) and then 12:00, 19:00, 21:30.
     A reel never goes out twice; no two posts within a day apart share a headline; the theme rule is the network's
     days divided by its posts a day (3 days at 3 a day: no theme again the next day). Bookings already made count. */
  const perNet = (n) => Math.max(1, Math.min(4, Math.floor(Number(perDay[n]) || 1)));
  const clipsOf = new Map(Object.entries(footage || {}).map(([k, v]) => [k, new Set(v || [])]));
  for (const r of reels) if (Array.isArray(r.clips)) clipsOf.set(r.slug, new Set(r.clips));
  const clipClash = (r, besides) => (besides.some((x) => x !== r.slug && clipOverlap(clipsOf.get(r.slug), clipsOf.get(x)) > CLIP_SPACING) ? 1 : 0);
  const staleOf = (r) => (Number.isFinite(r.fresh) && r.fresh < STALE_FRESH ? 1 : 0);
  const freshOf = (r) => (Number.isFinite(r.fresh) ? r.fresh : 50);
  /* The reels this network shows within seen.window days of `day` (sent, booked and planned here), and which of `list` may
     go out: {keep, worn: the least worn one refused, season: one refused for its season}. */
  const newEnough = (list, net, day) => {
    if (!seen) return { keep: list };
    const near = [...posts.filter((r) => r.network === net && held(r)).map((r) => [dayIn(r.at, timeZone), r.slug]), ...plan.filter((p) => p.network === net).map((p) => [p.day, p.slug])]
      .filter(([d]) => dayGap(d, day) <= (seen.window || 60)).map(([, s]) => s);
    const keep = []; let worn = null, season = null;
    for (const r of list) {
      const its = seen.season?.[r.slug];
      if (its && outOfSeason(its, day, seen.edge)) { season ??= { slug: r.slug, season: its }; continue; }
      const a = seenAgain(r.slug, near, seen);
      if (a.share <= (seen.max ?? 0.55)) keep.push(r);
      else if (!worn || a.share < worn.share) worn = { slug: r.slug, share: a.share };
    }
    return { keep, worn, season };
  };
  /* after: {a reel that answers a question: the reel that asks it} (py/studio/asking.py). The answer waits until the
     question is on that network on an earlier day. Where the question can never go (it does not fit the network, or went
     out elsewhere only), the answer may: it shows the question again itself. */
  const asker = (r) => (Object.hasOwn(after, r.slug) ? after[r.slug] : null);
  const asked = (r, net, day) => { const q = asker(r); if (!q) return true;
    const on = [...posts.filter((p) => p.network === net && p.slug === q && held(p)).map((p) => dayIn(p.at, timeZone)), ...plan.filter((p) => p.network === net && p.slug === q).map((p) => p.day)].sort()[0];
    if (on) return on < day;
    const reel = reels.find((x) => x.slug === q);
    return reel && !off.has(q) ? !(reel.networks || []).includes(net) : posts.some((p) => p.slug === q && held(p)); };
  const waits = (net, day) => { const r = reels.find((x) => (x.networks || []).includes(net) && !used[net].has(x.slug) && !off.has(x.slug) && !asked(x, net, day));
    return r ? `. ${r.slug} waits: it answers what ${asker(r)} asks, which goes out here first` : ""; };
  const notNew = ({ worn, season }, net) => (worn ? `every approved reel left repeats what ${NAMES[net] || net} showed: the freshest, ${worn.slug}, is ${Math.round(100 * worn.share)}% seen within ${seen.window} days (at most ${Math.round(100 * (seen.max ?? 0.55))}%). Make reels from other footage`
    : season ? `every approved reel left is out of season: ${season.slug} shows ${season.season}` : "");
  const hmIn = (at) => new Date(at).toLocaleTimeString("en-GB", { timeZone, hour: "2-digit", minute: "2-digit", hour12: false });
  const add = (m, k, v) => m.set(k, [...(m.get(k) || []), v]);
  const heads = Object.fromEntries(nets.map((n) => [n, new Map()])), slugsOn = Object.fromEntries(nets.map((n) => [n, new Map()]));
  const hmsOn = Object.fromEntries(nets.map((n) => [n, new Map()]));
  for (const r of posts) {
    if (!nets.includes(r.network) || !held(r)) continue;
    const d = dayIn(r.at, timeZone);
    add(heads[r.network], d, headlineBy.get(r.slug) ?? `#${r.slug}`); add(slugsOn[r.network], d, r.slug); add(hmsOn[r.network], d, hmIn(r.at));
  }
  const weekCap = (net) => Math.max(1, Math.floor(Number(typeof perWeek === "object" && perWeek ? perWeek[net] ?? PER_WEEK : perWeek) || PER_WEEK));
  // Posts in the week: the bookings already made and the ones this plan adds, each once (an explainer in its own slot too).
  const inWeek = (net, day) => { const w = weekOf(day);
    return posts.filter((r) => r.network === net && held(r) && weekOf(dayIn(r.at, timeZone)) === w).length + plan.filter((p) => p.network === net && weekOf(p.day) === w).length; };
  /* Paced through the week (6 Dec 2026: with five a week and the days filled in order, YouTube took its five on Monday
     to Wednesday, explainers included, and had nothing Thursday to Sunday for three weeks running): by the end of the
     k-th day of the week (Monday 0) a network holds at most ceil(cap × (k + 1) / 7) posts, so five a week fall on
     Monday, Tuesday, Wednesday, Friday and Saturday rather than the first five days. */
  const upTo = (net, day) => { const w = weekOf(day);
    const inW = (d) => weekOf(d) === w && d <= day;
    return posts.filter((r) => r.network === net && held(r) && inW(dayIn(r.at, timeZone))).length + plan.filter((p) => p.network === net && inW(p.day)).length; };
  const paced = (net, day) => { const k = (new Date(`${day}T00:00:00Z`).getUTCDay() + 6) % 7, cap = weekCap(net);
    return cap < 7 && upTo(net, day) >= Math.ceil((cap * (k + 1)) / 7); };
  const full = (net, day) => Number.isFinite(weekCap(net)) && (inWeek(net, day) >= weekCap(net) || paced(net, day));
  const fullWhy = (net, day) => (inWeek(net, day) >= weekCap(net) ? `${NAMES[net] || net} has ${weekCap(net)} posts this week (${weekCap(net)} a week at most)`
    : `${NAMES[net] || net} spreads its ${weekCap(net)} posts a week over the week: ${upTo(net, day)} by this day already`);
  const several = (day, net) => {
    const n = perNet(net), headOf = (r) => String(r.headline || "").trim(), scoreOf = (r) => (Number.isFinite(r.score) ? r.score : -1);
    const times = [...new Set([slots[net]?.usual, ...(slots[net]?.others || []), "12:00", "19:00", "21:30"].filter(Boolean))].slice(0, n).sort();
    const gap = Math.ceil((THEME_DAYS[net] ?? themeDays) / n);
    for (const hm of times) {
      if ((heads[net].get(day) || []).length >= n) break;
      if (full(net, day)) { skipped.push({ day, network: net, why: fullWhy(net, day) }); break; }
      if ((hmsOn[net].get(day) || []).includes(hm)) continue;
      const at = zonedIso(day, hm, timeZone), t = Date.parse(at);
      if (t < now + 15 * 60e3) { skipped.push({ day, network: net, why: "already past" }); continue; }
      if (t > now + limits[net] * 86400e3) { skipped.push({ day, network: net, why: `too far ahead for ${net}` }); continue; }
      const onNet = [...slugsOn[net]].flatMap(([d, s]) => s.map((x) => [d, x]));
      const near = [...heads[net]].filter(([d]) => dayGap(d, day) <= HEADLINE_DAYS).flatMap(([, h]) => h).filter(Boolean);  // HEADLINE_DAYS
      const besides = [addDays(day, -1), day, addDays(day, 1)].flatMap((d) => slugsOn[net].get(d) || []);
      const can = newEnough(reels.filter((r) => !off.has(r.slug) && (r.networks || []).includes(net) && !used[net].has(r.slug) && !near.includes(headOf(r)) && !themeClash(r.slug, onNet, day, gap) && asked(r, net, day)), net, day);
      const pick = can.keep
        .map((r, k) => ({ r, k, c: clipClash(r, besides), s: staleOf(r) }))
        .sort((a, b) => (asker(b.r) ? 1 : 0) - (asker(a.r) ? 1 : 0) || (count.get(a.r.slug) || 0) - (count.get(b.r.slug) || 0) || a.c - b.c || a.s - b.s || scoreOf(b.r) - scoreOf(a.r)
          || freshOf(b.r) - freshOf(a.r) || a.k - b.k)[0]?.r;
      if (!pick && notNew(can, net)) { skipped.push({ day, network: net, repeats: true, why: notNew(can, net) }); break; }
      if (!pick) { skipped.push({ day, network: net, why: `no approved reel left that it has not had, with a headline it did not have the day before, that day or after${gap ? ` and a theme it did not have within ${gap} day${gap > 1 ? "s" : ""}` : ""} (${n} a day)${waits(net, day)}` }); break; }
      plan.push({ slug: pick.slug, network: net, at, day, headline: headOf(pick) });
      booked[net]++;
      used[net].add(pick.slug);
      add(heads[net], day, headOf(pick)); add(slugsOn[net], day, pick.slug); add(hmsOn[net], day, hm);
      days_[net].set(day, headOf(pick));
      slugOn[net].set(day, pick.slug);
      count.set(pick.slug, (count.get(pick.slug) || 0) + 1);
    }
  };
  /* The explainer slot (ownSlot networks): one explainer no closer than EXPLAINER_GAP + 1 days to the last, at
     explainerHour, whatever the reel slot does that day. Past or too far ahead: the reel slot already says so. */
  const bookExplainer = (day, net) => {
    if ([...exOn[net].keys()].some((d) => dayGap(d, day) <= EXPLAINER_GAP) || full(net, day)) return;
    const at = zonedIso(day, explainerHour(slots[net]), timeZone), t = Date.parse(at);
    if (t < now + 15 * 60e3 || t > now + limits[net] * 86400e3) return;
    const scoreOf = (r) => (Number.isFinite(r.score) ? r.score : -1);
    const pick = newEnough(reels.filter((r) => isExplainerSlug(r.slug) && !off.has(r.slug) && (r.networks || []).includes(net) && !used[net].has(r.slug)), net, day).keep
      .map((r, k) => ({ r, k }))
      .sort((a, b) => (count.get(a.r.slug) || 0) - (count.get(b.r.slug) || 0) || scoreOf(b.r) - scoreOf(a.r) || a.k - b.k)[0]?.r;
    if (!pick) return;
    plan.push({ slug: pick.slug, network: net, at, day, headline: String(pick.headline || "").trim(), slot: "explainer" });
    used[net].add(pick.slug);
    exOn[net].set(day, pick.slug);
    count.set(pick.slug, (count.get(pick.slug) || 0) + 1);
  };
  for (let i = 0; i < days; i++) {
    const day = addDays(first, i);
    const weekday = new Date(`${day}T00:00:00Z`).getUTCDay();
    for (const net of nets) {
      const weekly = WEEKLY[net];
      if (weekly && !weekly.at[weekday]) continue;
      if (weekly?.once && [...days_[net].keys()].some((d) => Math.abs(Date.parse(`${d}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) < 7 * 86400e3)) {
        skipped.push({ day, network: net, why: `${net === "linkedin" ? "LinkedIn already has a post" : "LINE already has a message"} within 7 days` }); continue;
      }
      if (perNet(net) > 1 && !weekly) { several(day, net); continue; }
      if (ownSlot(net)) bookExplainer(day, net);
      const hours = weekly ? null : slots[net];
      let hm = weekly?.at[weekday] || hours?.usual || "19:00", test = null;
      if (hours?.others?.length && (booked[net] + 1) % EXPLORE_EVERY === 0) {
        const alts = testHours(hours);
        const alt = alts[Math.floor(booked[net] / EXPLORE_EVERY) % alts.length];
        if (Date.parse(zonedIso(day, alt, timeZone)) >= now + 15 * 60e3) { hm = alt; test = "hour"; }  // today's has passed: the usual hour
      }
      const at = zonedIso(day, hm, timeZone);
      const t = Date.parse(at);
      if (t < now + 15 * 60e3) { skipped.push({ day, network: net, why: "already past" }); continue; }
      if (t > now + limits[net] * 86400e3) { skipped.push({ day, network: net, why: `too far ahead for ${net}` }); continue; }
      if (days_[net].has(day)) { skipped.push({ day, network: net, why: "already has a post that day" }); continue; }
      if (full(net, day)) { skipped.push({ day, network: net, why: fullWhy(net, day) }); continue; }
      if (gapOf(net) > 1 && [...days_[net].keys()].some((d) => apart(d, day) < gapOf(net))) {
        skipped.push({ day, network: net, why: `${NAMES[net] || net} posts every ${gapOf(net) === 2 ? "other day" : `${gapOf(net)} days`}` }); continue;
      }
      const themeGap = THEME_DAYS[net] ?? themeDays;
      const onNet = [...slugOn[net]];
      const near = [days_[net].get(addDays(day, -1)), days_[net].get(addDays(day, 1))].filter(Boolean);
      const yt = net === "youtube";
      const headsWithin = (n) => [...days_[net]].filter(([d]) => apart(d, day) <= n).map(([, h]) => h);
      const ytTitles = yt ? headsWithin(YT_GATE.titleDays) : [];
      const ytOpeners = yt ? headsWithin(YT_GATE.openerDays).map(openerOf).filter(Boolean) : [];
      const headOf = (r) => String(r.headline || "").trim();
      const penalty = (r) => (yt ? (Number(r.seconds) > 0 && Number(r.seconds) < YT_GATE.minSec ? 2 : 0) + (openerOf(headOf(r)) && ytOpeners.includes(openerOf(headOf(r))) ? 1 : 0) : 0);
      const scoreOf = (r) => (Number.isFinite(r.score) ? r.score : -1);
      const besides = [addDays(day, -1), day, addDays(day, 1)].map((d) => slugOn[net].get(d)).filter(Boolean);
      const can = newEnough(reels
        .filter((r) => !off.has(r.slug) && (r.networks || []).includes(net) && !used[net].has(r.slug) && !near.includes(headOf(r))
          && !(headOf(r) && headsWithin(HEADLINE_DAYS).includes(headOf(r)))
          && !(ownSlot(net) && isExplainerSlug(r.slug))
          && !themeClash(r.slug, onNet, day, themeGap) && !(yt && headOf(r) && ytTitles.includes(headOf(r))) && asked(r, net, day)), net, day);
      const pick = can.keep
        .map((r, k) => ({ r, k, p: penalty(r), c: clipClash(r, besides), s: staleOf(r) }))
        .sort((a, b) => (asker(b.r) ? 1 : 0) - (asker(a.r) ? 1 : 0) || a.p - b.p || (count.get(a.r.slug) || 0) - (count.get(b.r.slug) || 0) || a.c - b.c || a.s - b.s || scoreOf(b.r) - scoreOf(a.r)
          || freshOf(b.r) - freshOf(a.r) || a.k - b.k)[0]?.r;
      if (!pick && notNew(can, net)) { skipped.push({ day, network: net, repeats: true, why: notNew(can, net) }); continue; }
      if (!pick) { skipped.push({ day, network: net, why: `no approved reel left that it has not had, with a headline it did not have within ${HEADLINE_DAYS} days${themeGap ? ` and a theme it did not have within ${themeGap} days` : ""}${yt ? ` and a title it did not have within ${YT_GATE.titleDays} days` : ""}${waits(net, day)}` }); continue; }
      plan.push({ slug: pick.slug, network: net, at, day, headline: String(pick.headline || "").trim(),
        ...(test ? { test, usual: hours.usual, why: `test hour: ${hm} instead of the usual ${hours.usual}, so Results can compare hours` }
          : hours?.learned && hm === hours.usual ? { why: `${hm}: your posts at ${hours.learned} did better (Learn › best time)` } : {}) });
      booked[net]++;
      used[net].add(pick.slug);
      days_[net].set(day, String(pick.headline || "").trim());
      slugOn[net].set(day, pick.slug);
      count.set(pick.slug, (count.get(pick.slug) || 0) + 1);
    }
  }
  plan.sort((a, b) => Date.parse(a.at) - Date.parse(b.at) || a.network.localeCompare(b.network));
  return { start: first, days, timeZone, plan, skipped };
}

/* One helper job at a time: two jobs typing into the same Chrome would trip over each other. */
let lane = Promise.resolve();
/** Run fn after every helper job queued before it; returns fn's result. */
export function inLane(fn) {
  const run = lane.then(fn, fn);
  lane = run.catch(() => {});
  return run;
}
/* A time limit for read-only helper work (reading post numbers): past it the promise rejects, so the lane moves on
   and the job ends with a message instead of holding every later Chrome job (swaps, bookings) for hours. Bookings have
   their own, far longer cap (SCHEDULE_LIMIT_MS, `capped`), so a slow video upload is not cut off halfway. */
export function withLimit(work, ms, what = "the helper") {
  let timer;
  const stop = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error(`${what} took over ${Math.round(ms / 60000)} minutes and was stopped; it runs again on the next round`)), ms); });
  return Promise.race([Promise.resolve(work), stop]).finally(() => clearTimeout(timer));
}

/* ---------- browser steps shared by the recipes ---------- */
async function pageText(target) {
  return target.evaluate(() => document.body?.innerText || "").catch(() => "");
}
/* Text a page shows, or carries in an aria-label (upload states often live only there). */
async function shows(target, s) {
  return target.evaluate((s) => (document.body?.innerText || "").includes(s)
    || [...document.querySelectorAll("[aria-label]")].some((e) => (e.getAttribute("aria-label") || "").includes(s)), s).catch(() => false);
}
async function until(check, timeout, every = 1000) {
  const end = Date.now() + timeout;
  for (;;) {
    if (await Promise.resolve().then(check).catch(() => false)) return true;
    if (Date.now() >= end) return false;
    await sleep(every);
  }
}
/* A <select>: pick the option whose value or label is one of the wanted ones. */
async function chooseOption(page, sel, wants) {
  const el = page.locator(sel).first();
  const opts = await el.evaluate((s) => [...s.options].map((o) => ({ value: o.value, label: (o.textContent || "").trim() })));
  const norm = (x) => String(x).trim().toLowerCase();
  const hit = opts.find((o) => wants.some((w) => norm(o.value) === norm(w))) || opts.find((o) => wants.some((w) => norm(o.label) === norm(w)));
  if (!hit) throw Object.assign(new Error(`the time picker has no ${wants[0]}`), { plain: true });
  await el.selectOption(hit.value);
}
async function typeLines(page, lines, { closeTags = false, rest = 0 } = {}) {
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]) await page.keyboard.insertText(lines[i]);
    if (i < lines.length - 1) {
      // A line ending in #tag has a suggestion list open; a space closes it so Enter is a new line, not a pick.
      if (closeTags && /#[^\s#]+$/.test(lines[i])) await page.keyboard.insertText(" ");
      await page.keyboard.press("Enter");
      if (rest) await sleep(rest);  // the box makes its new line first
    }
  }
}
const fail = (message, proof = null) => ({ state: "failed", message, proof });
/** The last button was pressed and the site did not say what came of it: the booking may stand (handOver keeps it so). */
const unsure = (message) => ({ ...fail(message), unsure: true });
const NAMES = { facebook: "Facebook", x: "X", tiktok: "TikTok", gbp: "Google Maps", pinterest: "Pinterest", linkedin: "LinkedIn", "line-oa": "LINE" };

/* ---------- X: https://x.com/compose/post ---------- */
/* 27 Nov 2026 X changed its composer: no data-testid anywhere (every X booking stopped on "locator.waitFor"), a plain
   <textarea>, a file input with no name, "Schedule post" opening a calendar (a button per day, "Sunday, November 29,
   2026"; "Next month") and a list of times in 15-minute steps ("8:30 PM", role=option) with a time box beside it, a
   "Schedule" button that sets the time, and an upload state only in the post box's aria-labels ("<file>: Uploading",
   "<file>: Processing media", none once ready; "Remove <file>" while attached), read in the box alone because the
   timeline behind it has media labels of its own. The helper also waits for the Schedule button to be pressable. The
   old names are kept as a fallback in case X goes back. English UI, as xLabel. */
const X_BOX = ':is(textarea, [data-testid="tweetTextarea_0"])';
const WEEKDAY = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
/** X's calendar label for a day and its list label for a time: {day: "Sunday, November 29, 2026", time: "8:30 PM"}. */
export function xPicker(p) {
  return { day: `${WEEKDAY[new Date(Date.UTC(p.year, p.month - 1, p.day)).getUTCDay()]}, ${MONTH[p.month - 1]} ${p.day}, ${p.year}`,
    time: `${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}`, clock: `${pad(p.hour)}:${pad(p.minute)}` };
}
/** Whether X's post box shows `file` attached and done: the old "<name>: Ready", or the new controls ("Remove <name>",
    or a box that names no file, "Remove media") with no upload state ("<name>: Uploading", "…: Processing media"). */
export function xUploaded(labels, file) {
  const name = String(file || "").split(/[\\/]/).pop();  // X names the file, never its folder (a Windows path once never matched)
  if (labels.some((l) => l === `${name}: Ready`)) return true;
  const attached = labels.some((l) => l === `Remove ${name}` || l === "Remove media");
  const busy = labels.some((l) => l.startsWith(`${name}: `) || /(^|:\s*)(Uploading|Processing)\b/i.test(l) || /\d+%/.test(l));
  return attached && !busy;
}
async function scheduleX(page, { file, text, at, timeZone, rehearse, step }) {
  const p = localParts(at, timeZone);
  const want = xLabel(p);
  // X nests [role=dialog] elements: wait on the text box itself and use the innermost dialog that holds it.
  await page.locator(`[role="dialog"] ${X_BOX}`).first().waitFor({ state: "visible", timeout: 30000 });
  const dlg = page.locator('[role="dialog"]').filter({ has: page.locator(X_BOX) }).last();
  const box = dlg.locator(X_BOX).first();
  step("attaching the video", 2);
  await attachFile(dlg.locator('input[type="file"]').first(), file);
  step("writing the text", 3);
  await box.click();
  await typeLines(page, text.split("\n"), { closeTags: true });
  const firstLine = text.split("\n").find((l) => l.trim())?.trim().slice(0, 20) || "";
  const typed = await box.evaluate((e) => (e.tagName === "TEXTAREA" ? e.value : e.innerText)).catch(() => "");
  if (firstLine && !typed.includes(firstLine)) return fail("X: the text did not land in the post box, so nothing was scheduled. The window stays open; check it there.");
  step(`setting ${want.replace("Will send on ", "")}`, 4);
  await dlg.locator('[aria-label="Schedule post"], [data-testid="scheduleOption"]').first().dispatchEvent("click");
  const pick = xPicker(p);
  const day = page.locator(`button[aria-label="${pick.day}"]`).first();
  const old = page.locator("#SELECTOR_1");
  // Wait for the calendar, not for the day: it opens on this month, so a later month's day is not there yet (30 Nov:
  // a 13 Dec booking timed out here on the November page before the paging below could run).
  const calendar = page.locator('button[aria-label="Next month"]');
  await day.or(old).or(calendar).first().waitFor({ timeout: 15000 });
  if (await old.count()) {  // the picker before 27 Nov 2026: six <select>s and a confirm button
    await chooseOption(page, "#SELECTOR_1", [String(p.month), MONTH[p.month - 1], MON[p.month - 1]]);
    await chooseOption(page, "#SELECTOR_2", [String(p.day), pad(p.day)]);
    await chooseOption(page, "#SELECTOR_3", [String(p.year)]);
    await chooseOption(page, "#SELECTOR_4", [String(p.hour12), pad(p.hour12)]);
    await chooseOption(page, "#SELECTOR_5", [String(p.minute), pad(p.minute)]);
    await chooseOption(page, "#SELECTOR_6", [p.ampm, p.ampm.toUpperCase()]);
    await sleep(500);
    await page.locator('[data-testid="scheduledConfirmationPrimaryAction"]').first().dispatchEvent("click");
  } else {
    // A later month: page forward. A month's grid also shows the next month's first days, greyed out (27 Nov: "no
    // Wednesday, December 2" from the November page), so a greyed-out day pages forward too.
    for (let i = 0; i < 14 && (!(await day.count()) || await day.isDisabled().catch(() => true)); i++) {
      await page.locator('button[aria-label="Next month"]').first().dispatchEvent("click");
      await sleep(300);
    }
    if (!(await day.count()) || await day.isDisabled()) return fail(`X's calendar has no ${pick.day} to pick, so nothing was scheduled. The window stays open.`);
    await day.dispatchEvent("click");
    const opt = page.getByRole("option", { name: pick.time, exact: true }).first();
    if (await opt.count()) await opt.dispatchEvent("click");
    else await page.locator('input[type="time"]').first().fill(pick.clock);  // not on the 15-minute list
    await sleep(500);
    const picker = page.locator('[role="dialog"]').filter({ has: page.locator(`button[aria-label="${pick.day}"]`) }).last();
    await picker.getByRole("button", { name: "Schedule", exact: true }).first().dispatchEvent("click");
  }
  await sleep(800);
  const dialogs = async () => (await page.locator('[role="dialog"]').allInnerTexts().catch(() => [])).join("\n");
  if (!(await dialogs()).includes(want)) return fail(`X did not show "${want}" after the time was set, so nothing was scheduled. The window stays open.`);
  step("waiting for the video to upload", 5);
  const name = file.split(/[\\/]/).pop();
  // Only the post box's own labels: the timeline behind it has videos and media of its own (27 Nov: "View media").
  const labels = () => dlg.evaluate((d) => [...d.querySelectorAll("[aria-label]")].map((e) => e.getAttribute("aria-label") || "")).catch(() => []);
  const pressable = () => dlg.locator('[data-testid="tweetButton"], button').filter({ hasText: /^Schedule$/ }).last().isEnabled().catch(() => false);
  const t0 = Date.now();
  if (!(await until(async () => xUploaded(await labels(), name) && await pressable(), 5 * 60e3, 2000))) {
    const shown = (await labels()).filter((l) => !/^(More|Add (GIF|emoji|poll|location)|Generate image|Content Disclosures|Choose audience|Who can reply|Close|Drafts|Schedule post)/.test(l)).slice(0, 8).join(" · ");
    return fail(`X: the video did not finish uploading within 5 minutes, so nothing was scheduled (Schedule ${await pressable() ? "could be pressed" : "was greyed out"}). The window stays open.${shown ? ` The post box shows: ${shown}` : ""}`);
  }
  const btn = (await dlg.locator('[data-testid="tweetButton"]').count())
    ? dlg.locator('[data-testid="tweetButton"]').first() : dlg.getByRole("button", { name: "Schedule", exact: true }).last();
  const label = (await btn.innerText().catch(() => "")).trim();
  if (!/^schedule$/i.test(label)) return fail(`X's button says "${label || "nothing"}", not "Schedule", so it was not pressed (it would post now). The window stays open.`);
  if (!(await dialogs()).includes(want)) return fail(`X no longer shows "${want}", so it was not pressed. The window stays open.`);
  if (await btn.isDisabled().catch(() => false)) return fail("X's Schedule button is greyed out, so it was not pressed. The window stays open.");
  const uploadSec = Math.round((Date.now() - t0) / 1000);
  if (rehearse) return { state: "rehearsed", message: `X: ready to schedule for ${want.replace("Will send on ", "")} (your time), the video ready after ${uploadSec} s. Rehearsal: Schedule was not pressed.`, proof: { shown: want, uploadSec } };
  step("pressing Schedule", 6);
  await btn.dispatchEvent("click");
  const gone = await until(async () => (await page.locator(`[role="dialog"] ${X_BOX}`).count()) === 0, 90000);
  if (!gone) return unsure("X: Schedule was pressed but the post box is still open, so it may not have been scheduled. Check the helper window before trying again.");
  step("checking the scheduled list", 7);
  const proofUrl = "https://x.com/compose/post/unsent/scheduled";
  await page.goto(proofUrl, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
  const seen = firstLine ? await until(() => shows(page, firstLine.slice(0, 12)), 15000) : false;
  return { state: "scheduled", message: `X: scheduled for ${onSite(at, want.replace("Will send on ", ""))}.`, proof: { url: proofUrl, shown: want, seen } };
}

/* ---------- TikTok: https://www.tiktok.com/tiktokstudio/upload (Japanese UI) ---------- */
/* A new TikTok account asks twice, once each (24 Nov 2026, the owner's new account): "コンテンツの自動チェックをオンにしますか？"
   over the upload page (its overlay swallowed the helper's clicks: "locator.click: Timeout"), and "投稿予約用に動画を
   保存しますか？" when 投稿予約する is first picked (no date box until it is allowed). Both are answered yes: the checks
   warn about music and reach before a post, and scheduling needs the video kept. */
const TIKTOK_ASKS = [
  { says: /コンテンツの自動チェック|automatic content checks/i, yes: /^(オンにする|Turn on)$/ },
  { says: /投稿予約用に動画を保存|save .*video.* schedul/i, yes: /^(許可する|Allow)$/ },
];
async function dismissTour(page) {
  for (const ask of TIKTOK_ASKS) {
    const box = page.locator('[role="dialog"], [class*="modal" i]').filter({ hasText: ask.says }).last();
    if (await box.isVisible().catch(() => false)) {
      await box.getByRole("button", { name: ask.yes }).first().click({ timeout: 3000 }).catch(() => {});
      await sleep(800);
    }
  }
  for (const rx of [/^(OK|了解|わかりました|Got it|閉じる)$/]) {
    const b = page.getByRole("button", { name: rx });
    const n = await b.count().catch(() => 0);
    for (let i = 0; i < n; i++) if (await b.nth(i).isVisible().catch(() => false)) await b.nth(i).click({ timeout: 2000 }).catch(() => {});
  }
}
async function tiktokPickDay(page, p) {
  const days = page.locator(".DatePicker__day").filter({ hasText: new RegExp(`^\\s*${p.day}\\s*$`) });
  const n = await days.count();
  const ok = [];
  for (let i = 0; i < n; i++) {
    const cls = (await days.nth(i).getAttribute("class").catch(() => "")) || "";
    if (!/disabled|invalid|outside|other/i.test(cls)) ok.push(days.nth(i));
  }
  const el = ok.length > 1 ? (p.day <= 15 ? ok[0] : ok[ok.length - 1]) : ok[0];
  if (!el) return false;
  await el.click({ force: true });
  return true;
}
/** The tags a typed description does not hold as whole words ("#cafe" inside "#cafekumo" does not count). */
export function missingTags(typed, tags) {
  const words = new Set(String(typed || "").replace(/[​-‍﻿]/g, "").split(/[\s\u3000]+/).filter(Boolean));
  return (tags || []).filter((t) => !words.has(t));
}
/** Why this TikTok sign-in may not post for this project, or "" when it may. A person can have several TikTok accounts
    on one phone, and a sign-in lands on whichever is open there (30 Dec 2026: the old account instead of the new). */
export function wrongTikTok(wanted, seen) {
  const clean = (v) => (/^@?([\w.]{2,30})$/.exec(String(v || "").trim()) || [])[1]?.toLowerCase() || "";
  const want = clean(wanted), is = clean(seen);
  if (!want || want === is) return "";
  return is ? `TikTok is signed in as @${is}, and this project posts to @${want}. Switch to @${want} there, then schedule again. Nothing was scheduled.`
    : `TikTok did not show which account is signed in, so nothing was scheduled (this project posts to @${want}). Try again; if it stays, sign in there again.`;
}
/** The account signed in on TikTok, as its own menu says it ("@name"), or "". */
async function tiktokAccount(page) {
  await page.goto("https://www.tiktok.com/profile", { waitUntil: "domcontentloaded", timeout: 45000 });
  const link = page.locator('[data-e2e="nav-profile"][href*="/@"], [data-e2e="nav-profile"] a[href*="/@"]').first();
  const href = await link.getAttribute("href", { timeout: 20000 }).catch(() => "");
  return (String(href || new URL(page.url()).pathname).match(/@[\w.]+/) || [""])[0];
}
async function scheduleTikTok(page, { file, text, at, timeZone, rehearse, step }) {
  const p = localParts(at, timeZone);
  const want = tiktokLabels(p);
  await dismissTour(page);
  step("attaching the video", 2);
  await attachFile(page.locator('input[type="file"]').first(), file);
  if (!(await until(() => shows(page, "アップロード完了"), 10 * 60e3, 2000))) return fail("TikTok: the video did not finish uploading within 10 minutes, so nothing was scheduled. The window stays open.");
  // The cover loads after the upload and resets the description to the file name: wait it out first.
  await until(async () => !(await shows(page, "読み込み中")), 3 * 60e3, 1500);
  await sleep(1500);
  await dismissTour(page);
  step("writing the text", 3);
  const { body, tags } = splitTags(text);
  const editor = page.locator(".public-DraftEditor-content").first();
  // Clear the file name TikTok puts in the description. Draft.js keeps its own selection: a DOM range was ignored and
  // Backspace took one letter, so two posts went out as "<prefix>_focus-1109_1080x192山で働く…" (13 Nov). Select all
  // with the keyboard, which the editor follows, and clear until it is empty.
  const clear = async () => { for (let i = 0; i < 4; i++) {
    // 26 Nov: a TikTok pop-up over the description box held this click for 30 s and the job stopped. A short try,
    // then the known pop-ups closed and Escape pressed, then once more.
    if (!(await editor.click({ timeout: 8000 }).then(() => true, () => false))) {
      await dismissTour(page); await page.keyboard.press("Escape").catch(() => {}); await sleep(600);
      await editor.click({ timeout: 15000 });
    }
    await page.keyboard.press(process.platform === "darwin" ? "Meta+A" : "Control+A");
    await page.keyboard.press("Backspace");
    await sleep(300);
    if (!(await editor.innerText().catch(() => "")).trim()) break;
  } };
  for (let i = 0; i < 3; i++) {  // every line has to be there: cleared and typed again, slower, when one is not
    await clear();
    await typeLines(page, body.split("\n"), { rest: 400 * (i + 1) });
    await sleep(300);
    if (!missingLines(await editor.innerText().catch(() => ""), body).length) break;
  }
  if (tags.length) {
    await page.keyboard.press("Enter"); await page.keyboard.press("Enter");
    // 24-26 Nov: the FIRST tag went missing three times (the editor was still making the new line). Wait for it.
    await sleep(500);
    for (const tag of tags) { await page.keyboard.insertText(tag); await sleep(1100); await page.keyboard.press("Space"); await sleep(300); }
    // Any tag still missing is typed once more at the end before the text is judged.
    const lost = missingTags(await editor.innerText().catch(() => ""), tags);
    if (lost.length) {
      await editor.click({ timeout: 8000 }).catch(() => {});
      await page.keyboard.press(process.platform === "darwin" ? "Meta+End" : "Control+End");
      for (const tag of lost) { await page.keyboard.press("Space"); await page.keyboard.insertText(tag); await sleep(1100); }
    }
  }
  const typed = await editor.innerText().catch(() => "");
  const firstLine = body.split("\n").find((l) => l.trim())?.trim().slice(0, 20) || "";
  // It must START with the first line: "includes" passed with the file name left in front of it.
  const missing = missingTags(typed, tags);
  missing.push(...missingLines(typed, body));
  if ((firstLine && !typed.trim().startsWith(firstLine)) || missing.length) {
    // Say what TikTok holds, so a repeat failure can be read instead of guessed (24 Nov: carstay-1107-3 failed twice).
    const head = typed.trim().replace(/\s+/g, " ").slice(0, 40);
    return fail(`TikTok: the description did not come out as written (it starts "${head}"${missing.length ? `; missing ${missing.join(" ")}` : ""}), so nothing was scheduled. The window stays open; check it there.`);
  }
  step(`setting ${want.date} ${want.time}`, 4);
  await page.locator('input[type="radio"][value="schedule"]').first().dispatchEvent("click");
  await sleep(1500);
  await dismissTour(page);
  // Scoped to the 投稿のタイミング section: the video preview also shows times like 00:13.
  const section = () => page.locator("div").filter({ hasText: "投稿のタイミング" }).filter({ has: page.getByText(/^\d{4}年\d{1,2}月\d{1,2}日$/) }).last();
  const dateBox = () => section().getByText(/^\d{4}年\d{1,2}月\d{1,2}日$/).first();
  const timeBox = () => section().getByText(/^\d{2}:\d{2}$/).first();
  // The calendar opens on the shown month; step with its "Next month" button until the title reads the wanted month.
  // (24 Nov 2026: the old arrow selector matched nothing, so every December date failed with "TikTok shows 24 Nov".)
  await dateBox().click({ force: true });
  await sleep(600);
  for (let i = 0; i < 3; i++) {
    const title = (await page.locator(".DatePicker__titleMonth").first().innerText().catch(() => "")).trim();
    if (!title || parseInt(title, 10) === p.month) break;
    await page.locator('.DatePicker__panel button[aria-label="Next month"], .DatePicker__nav[aria-label="Next month"]').first().click({ force: true }).catch(() => {});
    await sleep(500);
  }
  await tiktokPickDay(page, p);
  await sleep(600);
  await timeBox().click({ force: true });
  await sleep(600);
  await page.locator(".TimePicker__item").filter({ hasText: new RegExp(`^\\s*${pad(p.hour)}\\s*$`) }).first().click({ force: true });
  await sleep(300);
  // "00".."23" also sit in the hour column, so the minute is the second match for those.
  await page.locator(".TimePicker__item").filter({ hasText: new RegExp(`^\\s*${pad(p.minute)}\\s*$`) }).nth(p.minute <= 23 ? 1 : 0).click({ force: true });
  await sleep(300);
  await page.keyboard.press("Escape");
  await sleep(600);
  step("checking the date and time", 5);
  const shownDate = (await dateBox().innerText().catch(() => "")).trim(), shownTime = (await timeBox().innerText().catch(() => "")).trim();
  if (!(await shows(page, "投稿のタイミング")) || shownDate !== want.date || shownTime !== want.time) {
    return fail(`TikTok shows ${shownDate || "no date"} ${shownTime || ""}, not ${want.date} ${want.time}, so nothing was scheduled. Set it in the helper window, or try again.`);
  }
  const btn = page.locator('[data-e2e="post_video_button"]').first();
  const label = (await btn.innerText().catch(() => "")).trim();
  if (!/投稿予約|Schedule/i.test(label)) return fail(`TikTok's button says "${label || "nothing"}", not 投稿予約する, so it was not pressed (it would post now). The window stays open.`);
  // The account's automatic checks (music copyright, content) run for a few minutes after the upload; 投稿予約する
  // pressed while they show 確認中 did not book (24 Nov 2026: 4 of 6 "pressed" posts were missing from the content list).
  step("waiting for TikTok's checks", 6);
  if (!(await until(async () => !(await shows(page, "確認中")), 15 * 60e3, 3000))) return fail("TikTok's music and content checks were still running after 15 minutes, so nothing was scheduled. The window stays open.");
  if (await until(() => shows(page, "問題が見つかりました"), 1500, 500)) return fail("TikTok's checks found a problem (music copyright or content), so nothing was scheduled. Open the helper window to see which.");
  if (rehearse) return { state: "rehearsed", message: `TikTok: ready to schedule for ${want.date} ${want.time} (your time). Rehearsal: 投稿予約する was not pressed.`, proof: { shown: `${want.date} ${want.time}` } };
  step("pressing 投稿予約する", 6);
  await btn.dispatchEvent("click");
  const done = await until(async () => {
    if (/\/tiktokstudio\/content/.test(page.url())) return true;
    // A confirm box, if TikTok asks: only ever its schedule button, never "post now".
    const confirm = page.locator('[role="dialog"]').getByRole("button", { name: /^(投稿予約する|予約する|Schedule)$/ });
    if (await confirm.count().catch(() => 0)) await confirm.first().click({ timeout: 2000 }).catch(() => {});
    return false;
  }, 3 * 60e3, 1500);
  step("checking TikTok took it", 7);
  if (!done) return unsure("TikTok: 投稿予約する was pressed but TikTok did not move on to its content list, so it may not have been scheduled. Check the helper window before trying again.");
  return { state: "scheduled", message: `TikTok: scheduled for ${onSite(at, (want.date) + " " + (want.time), timeZone)}.`, proof: { url: "https://www.tiktok.com/tiktokstudio/content", shown: `${want.date} ${want.time}`, seen: true } };
}

/* ---------- Google Maps (Business Profile): business.google.com/posts/l/<location id> ---------- */
const stateValue = (home, key) => lastSeen(home)._values?.[key] ?? null;
function keepValue(home, key, value) {
  try {
    const s = lastSeen(home); s._values = { ...(s._values || {}), [key]: value };
    writeFileSync(stateFile(home), JSON.stringify(s, null, 2));
  } catch { /* a convenience */ }
}
/** Which listing a project posts to: the one it was given, else the one kept for it, else the only one the account has.
    The projects of this computer share the kept values, so a listing that is another project's is never used
    (`taken`): neither one kept for it nor one in its settings (`others`: the numbers the other projects were given).
    A value kept before 23 Dec 2026 has no project and was the main one's. */
export function listingFor({ given = "", project = "main", kept = {}, old = null, found = null, others = [] }) {
  if (given) return { id: String(given) };
  const all = { ...(old ? { main: old } : {}), ...kept }, mine = all[project];
  const taken = new Set([...others, ...Object.entries(all).filter(([p]) => p !== project).map(([, id]) => id)].map(String));
  if (mine && !others.map(String).includes(String(mine))) return { id: mine };
  if (found?.length !== 1) return { id: null };
  return taken.has(String(found[0])) ? { id: null, taken: true } : { id: found[0], keep: true };
}
/** A listing number from a project's settings, noted at studio start (and taken out when the setting is gone): another
    project's studio, started from another terminal, cannot see those settings. Only ever used to keep the other projects
    away from it, never as the project's own listing: that is read from its settings each time. */
export function rememberListing(home, project, id) {
  const { [project]: was = "", ...rest } = stateValue(home, "gbpGiven") || {};
  if (was !== String(id || "")) keepValue(home, "gbpGiven", id ? { ...rest, [project]: String(id) } : rest);
}
/** The listing numbers the other projects of this computer were given, as noted by rememberListing. */
export const givenToOthers = (home, project) => Object.entries(stateValue(home, "gbpGiven") || {}).filter(([p]) => p !== project).map(([, id]) => id);
async function gbpLocation(page, home, { location: given, project = "main", otherLocations: others = [] }) {
  const know = { given, project, others: [...others, ...givenToOthers(home, project)], kept: stateValue(home, "gbpLocations") || {}, old: stateValue(home, "gbpLocation") };
  const first = listingFor(know).id;
  if (first) return first;
  // One listing: its id is in every link on the locations page.
  await page.goto("https://business.google.com/locations", { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
  await sleep(4000);
  if (/accounts\.google\.com/.test(page.url())) return "signin";
  const html = await page.content().catch(() => "");
  const ids = [...new Set([...html.matchAll(/\/l\/(\d{6,})/g)].map((m) => m[1]))];
  const { id, keep, taken } = listingFor({ ...know, found: ids });
  if (keep) keepValue(home, "gbpLocations", { ...know.kept, [project]: id });
  return taken ? "taken" : id;
}
async function gbpFrame(page, timeout) {
  let frame = null;
  await until(async () => {
    for (const f of page.frames()) {
      if (!/\/promote\/updates\/add/.test(f.url())) continue;
      if (await f.getByText("Schedule this post").count().catch(() => 0)) { frame = f; return true; }
    }
    return false;
  }, timeout, 1500);
  return frame;
}
/** The month a Google Maps post calendar shows: the date in its box (DD/MM/YYYY, as gbpLabels), else the month and year in its
    header (leaf texts such as "Nov" and "2026"), else `today` ({year, month}). */
export function calendarMonth(boxDate, headerTexts, today) {
  const box = /^\d{2}\/(\d{2})\/(\d{4})$/.exec(String(boxDate || ""));
  if (box) return { mm: Number(box[1]), yyyy: Number(box[2]) };
  const names = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
  const texts = (headerTexts || []).map((t) => String(t).trim());
  const m = texts.map((t) => (/^[A-Za-z]{3,9}$/.test(t) ? names.indexOf(t.slice(0, 3).toLowerCase()) + 1 : 0)).find((x) => x > 0);
  const y = texts.map((t) => (/^20\d\d$/.test(t) ? Number(t) : 0)).find((x) => x > 0);
  return m && y ? { mm: m, yyyy: y } : { mm: today.month, yyyy: today.year };
}
/** Which grid cell with this day number is the shown month's own: "first" below the 15th, "last" from it. */
export const gbpDayCell = (day) => (Number(day) >= 15 ? "last" : "first");
/** {year, month} now in a zone. */
export function todayAt(timeZone, now = Date.now()) {
  const { year, month } = localParts(new Date(now), timeZone);
  return { year, month };
}
async function scheduleGbp(page, { home, file, text, at, extra, timeZone, rehearse, step }) {
  // Google reads the box on this computer's clock, not in the listing's zone. Until 25 Dec 2026 the listing's time was typed,
  // and every post booked for 12:00 in Japan from a computer one hour behind stood in Google's own list for 13:00.
  const p = localParts(at, timeZone);
  const want = gbpLabels(p);
  const id = await gbpLocation(page, home, extra);
  if (id === "signin") return { state: "signin" };
  if (id === "taken") return fail("Google Maps: the only listing this Google account has is another project's, so nothing was scheduled. Put this project's own listing number in its settings as STUDIO_GBP_LOCATION.");
  if (!id) return fail("Google Maps: the helper could not tell which listing to post to. Put its id in .env as STUDIO_GBP_LOCATION (business.google.com/locations shows it), then try again.");
  await page.goto(`https://business.google.com/posts/l/${id}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  if (/accounts\.google\.com/.test(page.url())) return { state: "signin" };
  let f = await gbpFrame(page, 30000);
  if (!f) {
    await clickByName(page, [/^(Add update|Add post|Add a post|最新情報を追加|投稿を追加)$/i], 3000);
    f = await gbpFrame(page, 30000);
  }
  if (!f) return fail("Google Maps: the Add post box did not open, so nothing was scheduled. The window stays open.");
  step("attaching the cover", 2);
  await attachFile(f.locator('input[type="file"]').first(), file);
  await sleep(4000);
  step("writing the text and the Book button", 3);
  await f.locator("textarea").first().fill(text);
  if (extra.url) {
    // Older box: a "Button" chip, then the BOOK item. Since 2026-11 the button is a dropdown that reads "None".
    let booked = await f.locator('li[value="BOOK"]').first().click({ timeout: 2500 }).then(() => true, () => false);
    if (!booked) {
      await f.getByText("Button", { exact: true }).first().click({ timeout: 2500 }).catch(() => {});
      booked = await f.locator('li[value="BOOK"]').first().click({ timeout: 2500 }).then(() => true, () => false);
    }
    if (!booked) {
      const dropdown = f.getByRole("combobox").or(f.getByRole("listbox")).or(f.getByText(/^None$/)).last();
      await dropdown.click({ timeout: 5000 }).catch(() => {});
      await sleep(600);
      // The list opens outside the post box's frame: look in every frame for the item that reads exactly "Book".
      for (const fr of [f, ...page.frames()]) {
        if (booked) break;
        booked = await fr.getByRole("option", { name: /^\s*Book\s*$/ }).first().click({ timeout: 1500 }).then(() => true, () => false)
          || await fr.locator('li, [role="option"], [role="menuitem"]').filter({ hasText: /^\s*Book\s*$/ }).first().click({ timeout: 1500 }).then(() => true, () => false);
      }
    }
    if (!booked) return fail("Google Maps: the Book button could not be added to the post, so nothing was posted. The window stays open.");
    await sleep(600);
    await f.locator('input[type="url"]').first().fill(extra.url);
  }
  step(`setting ${want.date} ${want.time}`, 4);
  const sw = f.getByRole("switch").first();
  if ((await sw.getAttribute("aria-checked").catch(() => null)) !== "true") await sw.click();
  await sleep(800);
  const dates = async () => f.evaluate(() => [...document.querySelectorAll("input")].map((i) => i.value).filter((v) => /^\d{2}\/\d{2}\/\d{4}$/.test(v))).catch(() => []);
  const before = (await dates())[0];
  await f.getByRole("button", { name: /Open calendar/i }).first().click();
  await sleep(600);
  // BL-196: the calendar opens on the date in the box (DD/MM/YYYY) or, with an empty box, on the month in its header.
  // 29 Nov: ten bookings for 4-5 Dec stopped here: the box was empty, the calendar showed November, and the first "4"
  // in the grid (4 Nov, past and disabled) was clicked until the 30 s timeout.
  const header = before ? [] : await f.evaluate(() => [...document.querySelectorAll("*")].filter((e) => !e.childElementCount)
    .map((e) => (e.textContent || "").trim()).filter((t) => t && t.length <= 9)).catch(() => []);
  const shown = calendarMonth(before, header, todayAt(timeZone));
  for (let k = 0; k < (p.year * 12 + p.month) - (shown.yyyy * 12 + shown.mm); k++) {
    await f.getByRole("button", { name: /Next month/i }).first().click().catch(() => {});
    await sleep(300);
  }
  // The grid also shows the ends of the months either side: the shown month's day is the last cell with its number
  // from the 15th on, the first one before.
  const cells = f.getByRole("gridcell").filter({ hasText: new RegExp(`^\\s*${p.day}\\s*$`) });
  await (gbpDayCell(p.day) === "last" ? cells.last() : cells.first()).click({ timeout: 10000 });
  await f.getByRole("button", { name: /^OK$/ }).first().click();
  await sleep(500);
  await f.locator('input[aria-label="Time"]').first().click();
  await sleep(500);
  const h12 = `${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}`;
  const opt = f.getByRole("option", { name: new RegExp(`^\\s*(${want.time}|${h12}|${pad(p.hour12)}:${pad(p.minute)} ${p.ampm.toUpperCase()})\\s*$`, "i") }).first();
  await opt.click();
  await sleep(600);
  step("checking the date and time", 5);
  const shownDates = await dates();
  const shownTime = await f.locator('input[aria-label="Time"]').first().inputValue().catch(() => "");
  const timeOk = shownTime.trim() === want.time || shownTime.trim().toUpperCase() === h12;
  const bodyOk = (await f.locator("textarea").first().inputValue().catch(() => "")).trim() === text.trim();
  const urlOk = !extra.url || (await f.locator('input[type="url"]').first().inputValue().catch(() => "")) === extra.url;
  const switchOk = (await sw.getAttribute("aria-checked").catch(() => null)) === "true";
  if (!shownDates.includes(want.date) || !timeOk || !bodyOk || !urlOk || !switchOk) {
    return fail(`Google Maps shows ${shownDates[0] || "no date"} ${shownTime || ""}${bodyOk ? "" : ", a different text"}${urlOk ? "" : ", a different button link"}, not ${want.date} ${want.time}, so nothing was posted. The window stays open.`);
  }
  if (rehearse) return { state: "rehearsed", message: `Google Maps: ready to schedule for ${onSite(at, `${want.date} ${want.time}`)}. Rehearsal: Post was not pressed.`, proof: { shown: `${want.date} ${want.time}` } };
  step("pressing Post", 6);
  await f.getByRole("button", { name: /^Post$/ }).last().click();
  const closed = await until(async () => f.isDetached() || !(await f.getByText("Schedule this post").count().catch(() => 0)), 90000, 1500);
  step("checking the post list", 7);
  if (!closed) return unsure("Google Maps: Post was pressed but the box is still open, so it may not have been scheduled. Check the helper window before trying again.");
  const seen = await until(async () => {
    for (const fr of page.frames()) if ((await pageText(fr)).includes(want.listed)) return true;
    return false;
  }, 20000, 2000);
  return { state: "scheduled", message: `Google Maps: scheduled for ${onSite(at, `${want.date} ${want.time}`)}${seen ? `; the list shows "${want.listed}"` : ""}.`, proof: { url: `https://business.google.com/posts/l/${id}`, shown: `${want.date} ${want.time}`, seen } };
}


/** When an X post was made (ms), from its id: X ids carry their time (the top bits count ms since 4 Nov 2010
    01:42:54.657 UTC). null for anything that is not an id. */
export function xIdTime(id) {
  if (!/^\d{10,20}$/.test(String(id || ""))) return null;
  return Number((BigInt(id) >> 22n) + 1288834974657n);
}

/** The signed-in X account from the profile link's href ("/name") or, failing that, the account button's text
    ("Name\n@name"); null when neither names one. */
export function xHandle(href, switcherText = "") {
  const fromHref = /^\/?([A-Za-z0-9_]{1,15})$/.exec(String(href || "").trim())?.[1];
  if (fromHref) return fromHref;
  return /@([A-Za-z0-9_]{1,15})\b/.exec(String(switcherText || ""))?.[1] || null;
}

/** Which LINE account to post from (BL-071): the links of LINE's account list and the account this project names in
    Settings › Accounts. A LINE ID (@ and 3 digits and 5 letters) is in the links, so the right account is opened, and
    another one is never posted to: `stop` says why. Any other name cannot be compared: with one account `note` says so
    and the post goes on; with several it stops, as Google Maps does (a message to all friends cannot be taken back). The
    links' order alone chose the account until 22 Dec 2026. */
export function lineAccount(hrefs, expected = "") {
  const ids = [...new Set((hrefs || []).map((h) => /\/account\/(@[^/?#]+)/.exec(String(h || ""))?.[1]).filter(Boolean))];
  const named = String(expected || "").trim(), want = /@\d{3}[a-z]{5}(?![a-z0-9])/i.exec(named)?.[0].toLowerCase();
  if (!ids.length) return { id: null, stop: "", note: "" };
  const mine = want && ids.find((x) => x.toLowerCase() === want);
  if (mine) return { id: mine, stop: "", note: "" };
  if (want) return { id: null, note: "", stop: `LINE is signed in to ${ids.slice(0, 3).join(", ")}, but this project posts from ${want}, so the post was not started. Sign in to the right account, or correct it in Settings › Accounts.` };
  if (ids.length > 1) return { id: null, note: "", stop: `LINE has ${ids.length} accounts here (${ids.slice(0, 3).join(", ")}), and this project does not say which is its own, so the post was not started. Put its LINE ID in Settings › Accounts.` };
  return { id: ids[0], stop: "", note: named ? ` Not checked: whether ${ids[0]} is this project's account. Put its LINE ID in Settings › Accounts and it is checked before each post.` : "" };
}

/** LINE's message page: the positions among input[type=radio] of "send to all friends" (すべての友だち) and of "send at
    a set time" (the other choice in 今すぐ配信's group), found by their labels; -1 when not there. Runs in the page
    (page.evaluate), so it takes the document and uses nothing from outside. */
export function lineRadios(doc = document) {
  const radios = [...doc.querySelectorAll('input[type="radio"]')];
  const label = (r) => ((r.closest && r.closest("label")) || (r.id && doc.querySelector(`label[for="${r.id}"]`)) || r.parentElement || {}).textContent || "";
  const all = radios.findIndex((r) => label(r).includes("すべての友だち"));
  const now = radios.findIndex((r) => label(r).includes("今すぐ配信"));
  let later = -1;
  if (now >= 0) {
    const name = radios[now].getAttribute("name");
    later = radios.findIndex((r, i) => i !== now && (name ? r.getAttribute("name") === name : i === now + 1));
  }
  return { all, later };
}

/* LINE: a message to everyone who follows the account, at a set time. The text bubble, then the video bubble;
   予約配信 with the date and time in the browser's clock (LINE shows the computer's zone), checked, then 配信 and
   the confirm box. Proof: the message list shows it as scheduled. */
async function scheduleLine(page, { home, file, text, at, extra, timeZone, rehearse, step }) {
  const recipe = RECIPES["line-oa"];
  // A failed step leaves a picture of the page in STUDIO_HOME/helper-shots, so the cause can be seen afterwards.
  const shot = async (name) => { try { mkdirSync(join(home, "helper-shots"), { recursive: true }); await page.screenshot({ path: join(home, "helper-shots", `line-${name}.png`), fullPage: true }); } catch { /* best effort */ } };
  step("writing the text and adding the video bubble", 2);
  const { stop, note = "" } = await recipe.before(page, text, extra?.account);
  if (stop) return fail(stop);
  if (!/\/broadcast\/create/.test(page.url())) return fail("LINE: the message page did not open, so nothing was scheduled. The window stays open.");
  step("attaching the video", 3);
  if (!(await attach(page, recipe, file))) return fail("LINE: the video could not be attached, so nothing was scheduled. The window stays open.");
  const uploaded = await until(async () => !(await page.getByText("ここにファイルをドラッグ", { exact: false }).count().catch(() => 1)), 180000, 2000);
  if (!uploaded) return fail("LINE: the video is still uploading after 3 minutes, so nothing was scheduled. The window stays open.");
  await sleep(2000);
  const p = localParts(at, timeZone);
  const date = `${p.year}/${pad(p.month)}/${pad(p.day)}`, time = `${pad(p.hour)}:${pad(p.minute)}`;
  step(`setting ${date} ${time}`, 4);
  // The radios are found by their labels, never by position: on 30 Nov LINE put an audience choice (すべての友だち /
  // 絞り込み) above the send-time choice, and "the second radio" became 絞り込み (a narrowed audience).
  const radios = page.locator('input[type="radio"]');
  const which = await page.evaluate(lineRadios).catch(() => ({ all: -1, later: -1 }));
  if (which.all < 0 || which.later < 0) { await shot("radios"); return fail("LINE: the audience or send-time choice was not found on the page (it may have changed), so nothing was scheduled. The window stays open."); }
  await radios.nth(which.all).check({ force: true });
  await radios.nth(which.later).check({ force: true });
  await sleep(500);
  // Typed like a person (the date picker drops a value set in one go when it closes), then Enter.
  for (const [name, value] of [["datepicker", date], ["timepicker", time]]) {
    const box = page.locator(`input[name="${name}"]`);
    await box.click().catch(() => {});
    await box.press("Control+A").catch(() => {});
    await box.pressSequentially(value, { delay: 40 }).catch(() => {});
    await box.press("Enter").catch(() => {});
    await page.keyboard.press("Escape").catch(() => {});
    await sleep(300);
  }
  await page.locator("h1, h2").first().click().catch(() => {});
  await sleep(800);
  step("checking the message, the video, the audience and the time", 5);
  const shownDate = await page.locator('input[name="datepicker"]').inputValue().catch(() => "");
  const shownTime = await page.locator('input[name="timepicker"]').inputValue().catch(() => "");
  const scheduled = await radios.nth(which.later).isChecked().catch(() => false);
  const everyone = await radios.nth(which.all).isChecked().catch(() => false);
  const bodyOk = (await page.locator("textarea").first().inputValue().catch(() => "")).trim() === text.trim();
  const videoOk = await page.evaluate(() => !!document.querySelector("video, [class*=video] img, [style*=thumbnail]")).catch(() => false);
  if (shownDate !== date || shownTime !== time || !scheduled || !everyone || !bodyOk || !videoOk) {
    await shot("check");
    return fail(`LINE shows ${scheduled ? "a scheduled send" : "send now"} ${shownDate} ${shownTime}${everyone ? "" : ", not to all friends"}${bodyOk ? "" : ", a different text"}${videoOk ? "" : ", no video"}, not ${date} ${time} to all friends, so nothing was sent. The window stays open.`);
  }
  if (rehearse) return { state: "rehearsed", message: `LINE: ready to send to all friends at ${onSite(at, (date) + " " + (time))}. Rehearsal: 配信 was not pressed.${note}`, proof: { shown: `${date} ${time}` } };
  step("pressing 配信", 6);
  // Never send now by mistake: the scheduled-send option must still be on, with the checked time, right before the press.
  const stillScheduled = await radios.nth(which.later).isChecked().catch(() => false)
    && await radios.nth(which.all).isChecked().catch(() => false)
    && (await page.locator('input[name="timepicker"]').inputValue().catch(() => "")) === time
    && (await page.locator('input[name="datepicker"]').inputValue().catch(() => "")) === date;
  if (!stillScheduled) { await shot("time"); return fail("LINE: the audience, date or time changed before 配信 was pressed, so nothing was sent. The window stays open."); }
  // LINE keeps 配信 switched off while it is still processing the video: wait for it (up to 3 minutes).
  await until(async () => page.evaluate(() => [...document.querySelectorAll("button")].some((x) => /^配信(予約)?$/.test(x.textContent.trim()) && !x.disabled && x.getBoundingClientRect().width > 0)).catch(() => false), 180000, 2000);
  // With a time set, LINE names the button 配信予約. Its buttons do not answer a pointer click from the helper;
  // a direct click on the visible one does (as 追加).
  const pressed = await page.evaluate(() => { const shown = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(x).visibility !== "hidden"; };
    const b = [...document.querySelectorAll("button")].find((x) => /^配信(予約)?$/.test(x.textContent.trim()) && shown(x) && !x.disabled); b?.click(); return !!b; });
  if (!pressed) { await shot("send"); return fail("LINE: the 配信 button was not found, so nothing was sent. The window stays open."); }
  // LINE's confirm box: 「このメッセージは予約され、YYYY/MM/DD HH:MMにすべての友だちに配信されます。配信しますか？」.
  // Press its own 配信 only when the box names the same date and time and all friends (never a button outside the box).
  const confirmed = await until(async () => page.evaluate(({ date, time }) => {
    const shown = (x) => { const r = x.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
    const ask = [...document.querySelectorAll("p, div, span")].filter((x) => shown(x) && /配信しますか/.test(x.textContent))
      .sort((x, y) => x.textContent.length - y.textContent.length)[0];  // the smallest block that holds the question
    if (!ask || !ask.textContent.includes(`${date} ${time}`) || !ask.textContent.includes("すべての友だち")) return false;
    let box = ask; for (let i = 0; i < 8 && box && !box.querySelector("button"); i++) box = box.parentElement;
    for (let i = 0; i < 4 && box && ![...box.querySelectorAll("button")].some((b) => /キャンセル/.test(b.textContent)); i++) box = box.parentElement;
    const ok = box && [...box.querySelectorAll("button")].find((b) => b.textContent.trim() === "配信" && shown(b) && !b.disabled);
    ok?.click();
    return !!ok;
  }, { date, time }).catch(() => false), 15000, 500);
  if (!confirmed) { await shot("confirm"); return fail(`LINE: the confirm box for ${date} ${time} did not appear, so nothing was sent. The window stays open.`); }
  void confirmed;
  const left = await until(async () => !/\/broadcast\/create/.test(page.url()), 30000, 1000);
  if (!left) { await shot("after"); return unsure("LINE: 配信 was pressed but the page did not move on, so it may not have been scheduled. Check the window before trying again."); }
  await sleep(3000);
  const listText = await pageText(page);
  const seen = /予約/.test(listText) && listText.includes(time);
  return { state: "scheduled", message: `LINE: scheduled to all friends for ${onSite(at, (date) + " " + (time))}${seen ? "; the message list shows it" : ""}.${note}`, proof: { url: page.url(), shown: `${date} ${time}`, seen } };
}
/* After a scheduling run the helper closes the page it opened (nothing is left open in your Chrome); a failed or
   rehearsed run first saves a picture of it to STUDIO_HOME/helper-shots/<network>-<state>.png. */
async function keepPictureAndClose(page, home, network, state) {
  // The picture and the close are capped too: on a browser link that stopped answering they would wait forever.
  return capped(pictureAndClose(page, home, network, state), 45000, "closing the page").catch(() => {});
}
async function pictureAndClose(page, home, network, state) {
  if (state !== "scheduled") {
    try { mkdirSync(join(home, "helper-shots"), { recursive: true }); await page.screenshot({ path: join(home, "helper-shots", `${network}-${state}.png`), fullPage: true }); } catch { /* best effort */ }
  }
  await page.close({ runBeforeUnload: false }).catch(() => {});
}


/* LinkedIn: the company page's own post box (STUDIO_LINKEDIN_PAGE, its number), never the person's feed: that box
   opens the person's saved draft. Add media → the video → Next; the text; the clock → the day picked in LinkedIn's
   calendar (a typed date is ignored, 2026-11-09) and the time typed in this computer's clock → Next. The box then
   reads "Posting Tue, Nov 10 at 6:00 PM" and its button "Schedule": both are checked before it is pressed. */
const liDialog = (page) => page.locator('[role="dialog"]').filter({ has: page.locator('[contenteditable="true"]') }).last();
async function liPressNext(page) {
  const b = page.locator('[role="dialog"] button').filter({ hasText: /^\s*(Next|Done|次へ|完了)\s*$/ });
  for (let i = (await b.count().catch(() => 0)) - 1; i >= 0; i--) {
    if ((await b.nth(i).isVisible().catch(() => false)) && (await b.nth(i).isEnabled().catch(() => false))) { await b.nth(i).click(); return true; }
  }
  return false;
}
/** "Tue, Nov 10 at 6:00 PM": what LinkedIn's post box says once a time is set (en-US UI). */
export function linkedinLabel(p) {
  return `${p.weekday}, ${MON[p.month - 1]} ${p.day} at ${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}`;
}
/* What LinkedIn's own scheduled list says about one post: "booked" (a row with its time and its first line), "error"
   (LinkedIn could not keep its video: "an error occurred with your video and this post cannot be shared as scheduled")
   or "unseen". A good row wins over an older failed one with the same words, also one at another time ("unseen").
   known: failed rows with these words that belong to earlier bookings. LinkedIn keeps a failed row until someone deletes
   it, so only one more than that is this booking's: a good booking called lost would be booked a second time. */
const LI_ROW = /(Sorry, an error occurred with your video[^\n]*?(?:Please try again|$)|Posting [A-Z][a-z]{2}, [A-Z][a-z]{2} \d{1,2}(?:, \d{4})? at \d{1,2}:\d{2} [AP]M)/gm;
/* A failed row is this post's only when all the text LinkedIn shows of it agrees: two reels can open with the same words. */
function sameWords(row, text) {
  const bare = (t) => String(t || "").replace(/\s+/g, "");
  const full = bare(text), from = bare(row).indexOf(full.slice(0, 20));
  if (!full || from < 0) return false;
  const shown = bare(row).slice(from);
  let n = 0; while (n < full.length && shown[n] === full[n]) n++;
  return n === full.length || n >= 150 || n === shown.length || /^(…|\.\.\.|(?:see)?more|もっと見る|hashtag)/i.test(shown.slice(n));
}
export function linkedinListed(listText, want, text, known = 0) {
  const flat = (t) => String(t || "").replace(/\s+/g, " ").trim();
  const first = flat(String(text || "").split("\n").find((l) => l.trim()) || "").slice(0, 24);
  const parts = String(listText || "").replace(/\u00a0|\u202f/g, " ").split(LI_ROW);
  let failed = 0, elsewhere = false;
  for (let i = 1; i < parts.length; i += 2) {
    if (!first || !flat(parts[i + 1]).includes(first)) continue;
    if (parts[i].replace(/, \d{4}(?= at )/, "") === `Posting ${want}`) return "booked";
    if (!parts[i].startsWith("Sorry")) elsewhere = true;
    else if (sameWords(parts[i + 1], text)) failed++;
  }
  return failed > known && !elsewhere ? "error" : "unseen";
}
/** How many failed rows on LinkedIn's list carry these words. */
export function linkedinFailedRows(listText, text) {
  const parts = String(listText || "").replace(/\u00a0|\u202f/g, " ").split(LI_ROW);
  let n = 0;
  for (let i = 1; i < parts.length; i += 2) if (parts[i].startsWith("Sorry") && sameWords(parts[i + 1], text)) n++;
  return n;
}
/* LinkedIn sends the video after Schedule is pressed, behind the closed box. Closing the page then cuts it off, and
   LinkedIn drops the post at its time (22 and 29 Nov, 13 Dec 2026: "scheduled" here, never out). Counts the uploads
   still running: wait() resolves when none has run for a few seconds. */
const LI_UPLOAD = /\/dms-uploads\/|\/dms\/|media-upload|\/ambry/i;
function uploadsOf(page) {
  const open = new Set(); let last = Date.now();
  const on = (r) => { if (/^(PUT|POST)$/.test(r.method()) && LI_UPLOAD.test(r.url())) { open.add(r); last = Date.now(); } };
  const off = (r) => { if (open.delete(r)) last = Date.now(); };
  page.on("request", on); page.on("requestfinished", off); page.on("requestfailed", off);
  return {
    wait: (most) => { last = Date.now(); return until(async () => !open.size && Date.now() - last > 12000, most, 1000); },
    stop: () => { page.off("request", on); page.off("requestfinished", off); page.off("requestfailed", off); },
  };
}
async function linkedinScheduledList(page, pageId) {
  await page.goto(`https://www.linkedin.com/company/${pageId}/admin/page-posts/published/`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(4000);
  await page.getByRole("button", { name: /^(Start a post|投稿を開始)/ }).first().click({ timeout: 20000 });
  await liDialog(page).waitFor({ state: "visible", timeout: 20000 });
  await liDialog(page).getByRole("button", { name: /^(Schedule post|投稿を予約)$/ }).first().click({ timeout: 10000 });
  await page.getByRole("button", { name: /View all scheduled posts|予約済みの投稿をすべて表示/ }).first().click({ timeout: 10000 });
  await sleep(4000);
  // Not .last(): LinkedIn keeps an empty "Media player" dialog after the list (15 Dec 2026).
  const list = page.locator('[role="dialog"]').filter({ hasText: /scheduled posts|予約済み/i }).first();
  // The list loads in parts: scroll until its text has not grown twice running.
  let text = "", still = 0;
  for (let i = 0; i < 12 && still < 2; i++) {
    const now = await list.innerText({ timeout: 10000 });
    still = now.length === text.length ? still + 1 : 0;
    text = now;
    await list.evaluate((d) => { for (const e of d.querySelectorAll("*")) if (e.scrollHeight > e.clientHeight + 40) e.scrollTop = e.scrollHeight; }).catch(() => {});
    await sleep(1500);
  }
  return text;
}
/* Bookings whose day has not come yet, looked up on LinkedIn's own scheduled list (read only). LinkedIn drops a post
   whose video it could not keep and tells nobody, so the studio has to look. items: [{post_id, slug, at, hint, known}]
   (known: earlier losses of the same reel); each comes back with state "booked" | "error" | "unseen" | "signin" |
   "failed". "error" only when two reads of the list agree. */
export async function checkLinkedInBooked({ home, items, pageId }) {
  const c = await context(home);
  if (browserMode.using === "extension") {
    const live = await liveSignins(c).catch(() => ({}));
    if (live.linkedin === false) return items.map((it) => ({ ...it, state: "signin" }));
  }
  const page = await c.newPage();
  try {
    await page.bringToFront().catch(() => {});
    const list = await linkedinScheduledList(page, pageId);
    const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone);
    const stateIn = (text, it) => linkedinListed(text, linkedinLabel(localParts(it.at, zone)), it.hint, it.known || 0);
    const out = items.map((it) => ({ ...it, state: stateIn(list, it) }));
    if (!out.some((it) => it.state === "error")) return out;
    const second = await linkedinScheduledList(page, pageId);
    return out.map((it) => (it.state === "error" ? { ...it, state: stateIn(second, it) } : it));
  } catch (err) {
    return items.map((it) => ({ ...it, state: "failed", message: String(err.message || err).split("\n")[0] }));
  } finally { await page.close({ runBeforeUnload: false }).catch(() => {}); }
}

async function scheduleLinkedIn(page, { file, text, at, extra, timeZone, rehearse, step }) {
  const pageId = String(extra?.linkedinPage || "").replace(/\D/g, "");
  if (!pageId) return fail("LinkedIn: no company page is set (STUDIO_LINKEDIN_PAGE in .env, the number in linkedin.com/company/<number>/admin), so nothing was scheduled.");
  const p = localParts(at, timeZone);
  const time = `${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}`;
  const want = linkedinLabel(p);
  const dayLabel = `${MONTH[p.month - 1]} ${p.day}, ${p.year}`;
  // The failed rows already there with these words are earlier bookings'. Not readable: no failed row is held against this one.
  step("reading LinkedIn's scheduled list", 2);
  const earlier = await linkedinScheduledList(page, pageId).then((t) => linkedinFailedRows(t, text)).catch(() => Infinity);
  step("opening the company page's post box", 2);
  await page.goto(`https://www.linkedin.com/company/${pageId}/admin/page-posts/published/`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(4000);
  if (/\/login|authwall|\/uas\//.test(page.url())) return { state: "signin", message: "", proof: null };
  await page.getByRole("button", { name: /^(Start a post|投稿を開始)/ }).first().click({ timeout: 20000 });
  const box = liDialog(page);
  await box.waitFor({ state: "visible", timeout: 20000 });
  const before = (await box.locator('[contenteditable="true"]').first().innerText().catch(() => "")).trim();
  if (before || (await box.locator("video").count().catch(() => 0))) {
    return fail("LinkedIn: the company page's post box already holds a draft, so nothing was changed or scheduled. Post or discard that draft on LinkedIn, then schedule again.");
  }
  step("attaching the video", 3);
  const uploads = uploadsOf(page);  // from here: LinkedIn may start sending before Schedule is pressed
  const chooser = page.waitForEvent("filechooser", { timeout: 15000 }).catch(() => null);
  await box.getByRole("button", { name: /^(Add media|メディアを追加|Add a video|動画を追加)/ }).first().click();
  let fc = await chooser;
  if (!fc) {  // a media dialog first: its own upload button opens the picker
    const c2 = page.waitForEvent("filechooser", { timeout: 15000 }).catch(() => null);
    await clickByName(page, [/Upload from computer|コンピューターからアップロード|Upload/i], 5000);
    fc = await c2;
  }
  if (fc) await attachFile(fc, file);
  else {
    const input = page.locator('[role="dialog"] input[type="file"]').last();
    if (!(await input.count().catch(() => 0))) return fail("LinkedIn: no way to attach the video was found, so nothing was scheduled. The window stays open.");
    await attachFile(input, file);
  }
  // The media step ends with Next (or Done) back in the post box; LinkedIn may still be processing the video.
  const back = await until(async () => {
    if ((await liDialog(page).isVisible().catch(() => false)) && (await liDialog(page).locator("video").count().catch(() => 0))) return true;
    await liPressNext(page);
    return false;
  }, 5 * 60e3, 3000);
  if (!back) return fail("LinkedIn: the video did not come back into the post box within 5 minutes, so nothing was scheduled. The window stays open.");
  step("writing the text", 4);
  const ed = liDialog(page).locator('[contenteditable="true"]').first();
  await ed.click();
  await typeLines(page, text.split("\n"), { closeTags: true });
  await sleep(600);
  const firstLine = text.split("\n").find((l) => l.trim())?.trim().slice(0, 20) || "";
  if (!(await liDialog(page).isVisible().catch(() => false))) return fail("LinkedIn: the post box closed while writing, so nothing was scheduled.");
  if (firstLine && !(await ed.innerText().catch(() => "")).includes(firstLine)) return fail("LinkedIn: the text did not land in the post box, so nothing was scheduled. The window stays open.");
  step(`setting ${want}`, 5);
  await liDialog(page).getByRole("button", { name: /^(Schedule post|投稿を予約)$/ }).first().click();
  const sched = page.locator('[role="dialog"]').filter({ has: page.locator("#share-post__scheduled-time") }).last();
  await sched.waitFor({ state: "visible", timeout: 15000 });
  let picked = false;
  // The calendar's days exist only while the date box is open (2026-11-09: a click on a hidden day timed out).
  await sched.locator("#share-post__scheduled-date").click();
  await sleep(600);
  for (let i = 0; i < 13 && !picked; i++) {
    const day = sched.locator(`button[aria-label*="${dayLabel}"]`).first();
    if (await day.isVisible().catch(() => false)) { await day.click(); picked = true; break; }
    await sched.getByRole("button", { name: /^(Next month|翌月)$/ }).first().click().catch(() => {});
    await sleep(300);
  }
  if (!picked) return fail(`LinkedIn's calendar has no ${dayLabel}, so nothing was scheduled. The window stays open.`);
  await sched.locator("#share-post__scheduled-time").fill(time);
  await page.keyboard.press("Enter").catch(() => {});
  await sleep(800);
  const summary = await sched.innerText().catch(() => "");
  if (!summary.includes(`${MON[p.month - 1]} ${p.day},`) || !summary.includes(time)) {
    return fail(`LinkedIn shows "${(summary.split("\n").find((l) => /AM|PM/.test(l)) || "another time").trim()}", not ${want}, so nothing was scheduled. The window stays open.`);
  }
  // The time list can sit over Next and swallow the press (2026-11-09): close it, press, and wait for the panel to go.
  await sched.getByText(/^(Schedule post|投稿を予約)$/).first().click().catch(() => {});
  let moved = false;
  for (let i = 0; i < 3 && !moved; i++) {
    await sched.getByRole("button", { name: /^(Next|次へ)$/ }).first().click({ timeout: 5000 }).catch(() => {});
    moved = await until(async () => !(await sched.isVisible().catch(() => false)), 4000, 400);
  }
  if (!moved) return fail("LinkedIn: the schedule panel did not close after Next, so nothing was scheduled. The window stays open.");
  await sleep(1200);
  const shown = (await liDialog(page).innerText().catch(() => "")).replace(/\s+/g, " ");
  const btn = liDialog(page).getByRole("button", { name: /^(Schedule|予約)$/ }).first();
  if (!shown.includes(`Posting ${want}`) || !(await btn.count().catch(() => 0))) {
    return fail(`LinkedIn's post box does not say "Posting ${want}" with a Schedule button, so it was not pressed (it might post now). The window stays open.`);
  }
  if (rehearse) {
    // Leave nothing behind: close the box and discard it (a kept draft would block the next run).
    await liDialog(page).getByRole("button", { name: /^(Dismiss|閉じる)$/ }).first().click().catch(() => {});
    await page.getByRole("button", { name: /^(Discard|破棄)$/ }).first().click({ timeout: 5000 }).catch(() => {});
    return { state: "rehearsed", message: `LinkedIn: ready to schedule on the company page for ${onSite(at, want)}. Rehearsal: Schedule was not pressed.`, proof: { shown: want } };
  }
  step("pressing Schedule", 6);
  await btn.click();
  const gone = await until(async () => !(await liDialog(page).isVisible().catch(() => false)), 90000);
  if (!gone) return unsure("LinkedIn: Schedule was pressed but the post box is still open, so it may not have been scheduled. Check the window before trying again.");
  step("waiting for LinkedIn to take the whole video", 7);
  const sent = await uploads.wait(12 * 60e3);
  uploads.stop();
  if (!sent) return unsure("LinkedIn: the video was still uploading after 12 minutes, so the post will probably not go out. Look at the page's scheduled posts before trying again.");
  step("checking LinkedIn's scheduled list", 7);
  let listed = "unseen";
  for (let i = 0; i < 3 && listed !== "booked"; i++) {
    if (i) await sleep(8000);
    listed = linkedinListed(await linkedinScheduledList(page, pageId).catch(() => ""), want, text, earlier);  // the new row can come late: all three reads
  }
  if (listed === "error") return fail("LinkedIn: its scheduled list says an error occurred with the video, so this post will not go out. Delete it there (Start a post › the clock › View all scheduled posts), then schedule again.");
  const seen = listed === "booked";
  return { state: "scheduled", message: `LinkedIn: scheduled on the company page for ${onSite(at, want)}${seen ? "; its scheduled list shows it" : ". Its scheduled list could not be read, so look there once"}.`, proof: { url: page.url(), shown: want, seen } };
}
/* ---------- Pinterest: https://www.pinterest.com/pin-creation-tool/ ----------
   Only a business account has "Publish at a later date" (24 Nov 2026: the owner's personal account had none; the
   ranch posts from its business profile). The reel's pinterest/post.txt holds TITLE:, DESCRIPTION: and
   LINK:. Video → title → description → link → board (by theme) → the switch → date and time in this computer's clock
   → the top button must read "Schedule" before it is pressed. Pinterest holds a booking up to 30 days ahead. */
/* The ranch's boards by theme family (shared/ranch/copy.json "helper", part of the ranch overlay, never exported), read
   only in the ranch workspace (the same rule as server/review.mjs: shared/ranch.mjs). Any other project, and a clone, has
   none: the board search is left empty and Pinterest's first board is picked, unless extra.board names one. */
export const PINTEREST_BOARDS = (() => {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const overlay = ranchOverlay(root, process.env.STUDIO_RANCH || "");
  const projects = process.env.STUDIO_PROJECTS || defaultProjectsDir(root, process.env.STUDIO_DATA || join(root, "data"), overlay);
  if (!isRanch(root, projects, overlay)) return {};
  try { return JSON.parse(readFileSync(join(root, "shared", "ranch", "copy.json"), "utf8")).helper?.pinterestBoards || {}; }
  catch { return {}; }
})();
/** The board a reel goes to, from the theme its slug starts with (fire-1108-3 → night). A delivered file's name starts
 *  with whose it is (<prefix>_<slug>_<w>x<h>.mp4): the prefix is dropped first. "" when there is no board for it. */
export function pinterestBoard(slugOrFile) {
  const slug = String(slugOrFile || "").split(/[\\/]/).pop().replace(/^[^_]+_(?=[^_]+_\d+x\d+)/, "");
  const theme = (slug.match(/^[a-z]+/) || [""])[0];
  if (/^(fire|nightfire|lookup|warm|night|star)/.test(theme)) return PINTEREST_BOARDS.night || "";
  if (/^(office|focus|connect|work)/.test(theme)) return PINTEREST_BOARDS.work || "";
  return PINTEREST_BOARDS.camp || "";
}
/** TITLE: / DESCRIPTION: / LINK: out of a pinterest post.txt (a plain text is all description). */
export function pinterestParts(text) {
  const s = String(text || "").replace(/\r/g, "");
  const title = (s.match(/^TITLE:\s*(.+)$/m) || [])[1]?.trim() || "";
  const link = (s.match(/^LINK:\s*(\S+)/m) || [])[1] || "";
  const d = s.match(/DESCRIPTION:\s*\n([\s\S]*?)(?:\n\s*LINK:|$)/);
  const description = (d ? d[1] : title ? "" : s).trim();
  return { title: [...title].slice(0, 100).join(""), description: [...description].slice(0, 500).join(""), link };
}
/** The date as the field's own placeholder spells it (DD/MM/YYYY here; YYYY/MM/DD and MM/DD/YYYY in other
    languages), and the time the way the field shows it (12 h "9:00 PM" or 24 h "21:00"). */
export function pinterestLabels(p, datePlaceholder = "DD/MM/YYYY", timeShown = "12:00 PM") {
  const ph = String(datePlaceholder || "DD/MM/YYYY").toUpperCase();
  const sep = (ph.match(/[^A-Z]/) || ["/"])[0];
  const by = { D: pad(p.day), M: pad(p.month), Y: String(p.year) };
  const order = [...new Set(ph.replace(/[^DMY]/g, ""))];
  const date = order.map((k) => by[k]).join(sep);
  const time = /AM|PM/i.test(timeShown) ? `${p.hour12}:${pad(p.minute)} ${p.ampm.toUpperCase()}` : `${pad(p.hour)}:${pad(p.minute)}`;
  return { date, time };
}
/* The date box's real order, from the date it already holds (6 Dec 2026: the placeholder read MM/DD/YYYY while the box
   took DD/MM, so "12/14/2026" was refused and it kept 07/12/2026, tomorrow). Pinterest fills in a day near today: the
   order that reads the shown value as today or one of the next 3 days wins. null when it cannot tell (day and month
   alike, or no date): the placeholder decides then. */
export function pinterestDateOrder(shown, today) {
  const m = /^\s*(\d{1,4})(\D)(\d{1,2})\2(\d{1,4})\s*$/.exec(String(shown || ""));
  if (!m || !today) return null;
  const [a, sep, b, c] = [m[1], m[2], m[3], m[4]];
  const near = new Set([0, 1, 2, 3].map((k) => { const t = new Date(Date.UTC(today.year, today.month - 1, today.day + k)); return `${t.getUTCFullYear()}-${t.getUTCMonth() + 1}-${t.getUTCDate()}`; }));
  const orders = a.length === 4 ? [["YYYY", "MM", "DD"], ["YYYY", "DD", "MM"]] : [["DD", "MM", "YYYY"], ["MM", "DD", "YYYY"]];
  const fits = orders.filter((o) => { const v = Object.fromEntries(o.map((k, i) => [k[0], +[a, b, c][i]])); return near.has(`${v.Y}-${v.M}-${v.D}`); });
  return fits.length === 1 ? fits[0].join(sep) : null;
}
async function pinDeleteDraft(page) {
  await page.getByRole("button", { name: /^(Pin draft actions|ピンの下書きのアクション)/ }).first().click({ timeout: 5000 }).catch(() => {});
  await page.getByRole("menuitem", { name: /^(Delete|削除)$/ }).first().click({ timeout: 5000 }).catch(() => {});
  await page.getByRole("dialog").getByRole("button", { name: /^(Delete|削除)$/ }).first().click({ timeout: 5000 }).catch(() => {});
}
async function schedulePinterest(page, { file, text, at, extra, timeZone, rehearse, step }) {
  const parts_ = pinterestParts(text);
  if (!parts_.title) return fail("Pinterest: the post text has no TITLE: line, so nothing was scheduled. Press Prepare files on the reel again.");
  const board = extra?.board || pinterestBoard(file);
  const p = localParts(at, timeZone);
  const upload = page.locator("#storyboard-upload-input");
  await upload.waitFor({ state: "attached", timeout: 30000 });
  // An open draft that already has media would get this video's text: start a new Pin instead.
  if (await page.locator("#storyboard-selector-title").isEnabled().catch(() => false)) {
    await page.getByRole("button", { name: /^(Create new|新規作成)$/ }).first().click({ timeout: 5000 }).catch(() => {});
    await sleep(1500);
  }
  step("attaching the video", 2);
  await attachFile(upload.first(), file);
  const ready = await until(() => page.locator("#storyboard-selector-title").isEnabled(), 5 * 60e3, 2000);
  if (!ready) return fail("Pinterest: the video did not finish uploading within 5 minutes, so nothing was scheduled. The window stays open.");
  step("writing the title, description and link", 3);
  await page.locator("#storyboard-selector-title").fill(parts_.title);
  if (parts_.description) {
    const ed = page.locator('[data-test-id="storyboard-description-field-container"] [contenteditable="true"]').first();
    await ed.click();
    await typeLines(page, parts_.description.split("\n"));
  }
  if (parts_.link) await page.locator("#WebsiteField").fill(parts_.link);
  step(`choosing the board ${board}`, 4);
  const pick = page.locator('[data-test-id="board-dropdown-select-button"]').first();
  await pick.click();
  await page.getByRole("textbox", { name: /Search through your boards|ボードを検索/ }).first().fill(board).catch(() => {});
  await sleep(800);
  await page.locator('[data-test-id="board-row"], [role="listitem"], [role="option"]').filter({ hasText: board }).first().click({ timeout: 8000 })
    .catch(() => page.getByText(board, { exact: true }).last().click({ timeout: 5000 }));
  await sleep(600);
  if (!(await pick.innerText().catch(() => "")).includes(board)) return fail(`Pinterest: the board "${board}" could not be chosen (make it on the business profile), so nothing was scheduled. The window stays open.`);
  const sw = page.locator("#pin-draft-switch-group");
  if (!(await sw.isChecked().catch(() => false))) await sw.check({ force: true });
  const dateBox = page.locator('[id^="pin-draft-schedule-date-field"]').first();
  const timeBox = page.locator('[id^="pin-draft-schedule-time-field"]').first();
  await dateBox.waitFor({ state: "visible", timeout: 10000 });
  const order = pinterestDateOrder(await dateBox.inputValue().catch(() => ""), localParts(new Date(), timeZone));
  const L = pinterestLabels(p, order || await dateBox.getAttribute("placeholder").catch(() => null), await timeBox.inputValue().catch(() => ""));
  step(`setting ${L.date} ${L.time}`, 5);
  await dateBox.click();
  await dateBox.fill(L.date);
  await page.keyboard.press("Enter").catch(() => {});
  await sleep(500);
  // The time box ignores typing: it opens a menu (#time-field-dropdown) of half hours spelled "08:00 PM" (24 Nov 2026).
  if (p.minute % 30) return fail(`Pinterest books on the half hour only, not ${L.time}, so nothing was scheduled.`);
  await timeBox.click();
  await page.locator("#time-field-dropdown").waitFor({ state: "visible", timeout: 8000 }).catch(() => {});
  const padded = L.time.replace(/^(\d):/, "0$1:");
  const item = page.locator('#time-field-dropdown [role="menuitem"]').filter({ hasText: new RegExp(`^\\s*(${padded}|${L.time})\\s*$`, "i") }).first();
  await item.scrollIntoViewIfNeeded().catch(() => {});
  await item.click({ timeout: 8000 }).catch(() => {});
  await sleep(600);
  const shownDate = await dateBox.inputValue().catch(() => ""), shownTime = await timeBox.inputValue().catch(() => "");
  const sameTime = (a, b) => a.replace(/\s+/g, " ").trim().replace(/^0(\d):/, "$1:").toUpperCase() === b.replace(/^0(\d):/, "$1:").toUpperCase();
  if (shownDate !== L.date || !sameTime(shownTime, L.time)) {
    return fail(`Pinterest shows ${shownDate || "no date"} ${shownTime || "no time"}, not ${L.date} ${L.time}, so nothing was scheduled. The window stays open.`);
  }
  const btn = page.locator('[data-test-id="storyboard-creation-nav-done"]').first();
  const label = (await btn.innerText().catch(() => "")).trim();
  if (!/^(Schedule|予約|予約する)$/.test(label)) return fail(`Pinterest's button says "${label || "nothing"}", not "Schedule", so it was not pressed (it might publish now). The window stays open.`);
  if (rehearse) {
    await pinDeleteDraft(page);
    return { state: "rehearsed", message: `Pinterest: ready to schedule on "${board}" for ${onSite(at, (L.date) + " " + (L.time))}. Rehearsal: Schedule was not pressed, the draft was deleted.`, proof: { shown: `${L.date} ${L.time}`, board } };
  }
  // 24 Nov 2026: a video Pin cannot be scheduled while "This video is still being processed" shows (often 20+ minutes
  // after the upload), and Schedule opens a confirm box ("Schedule for 25 Nov at 20:00 … Cancel / Schedule") whose
  // own button does the booking. The first version pressed only the top button and took the page changing for
  // success: 8 Pins stayed drafts while the log said "scheduled". Now success = one draft fewer than before.
  step("waiting for Pinterest to process the video", 6);
  const processed = await until(async () => !/still being processed|処理中/.test(await pageText(page)), 25 * 60e3, 15000);
  if (!processed) {
    await pinDeleteDraft(page);
    return fail("Pinterest was still processing the video after 25 minutes, so nothing was scheduled (the draft was deleted). Book it again later.");
  }
  const draftCount = async () => Number(((await page.locator('[data-test-id="storyboard-drafts-sidebar-header-title"]').innerText().catch(() => "")).match(/\((\d+)\)/) || [0, 0])[1]);
  const before = await draftCount();
  step("pressing Schedule", 6);
  await btn.click();
  const confirmBox = page.getByRole("dialog").filter({ hasText: /Schedule for|予約日時|に予約/ }).last();
  if (!(await confirmBox.waitFor({ state: "visible", timeout: 15000 }).then(() => true).catch(() => false))) {
    return unsure("Pinterest did not ask to confirm the time, so it may not have been scheduled. The window stays open.");
  }
  const said = (await confirmBox.innerText().catch(() => "")).replace(/\s+/g, " ");
  await confirmBox.getByRole("button", { name: /^(Schedule|予約|予約する)$/ }).last().click();
  const done = await until(async () => (await draftCount()) < before, 90000, 1500);
  if (!done) return unsure(`Pinterest: the time was confirmed ("${said.slice(0, 60)}") but the draft is still there, so it may not have been scheduled. Check the window before trying again.`);
  step("checking", 7);
  return { state: "scheduled", message: `Pinterest: scheduled on "${board}" for ${onSite(at, (L.date) + " " + (L.time))}.`, proof: { url: page.url(), shown: `${L.date} ${L.time}`, board } };
}

const SCHEDULE_URL = { pinterest: "https://www.pinterest.com/pin-creation-tool/", x: "https://x.com/compose/post", tiktok: "https://www.tiktok.com/tiktokstudio/upload", "line-oa": "https://manager.line.biz/", linkedin: "https://www.linkedin.com/feed/" };

/** Schedule one post end to end. at: ISO with its zone (e.g. 2026-11-13T19:00+09:00). X and TikTok are set in
    the browser's own clock (the helper converts), Google Maps in the listing's (the time as written).
    rehearse: do everything but the final press. onStep(label, stage, stages) reports progress.
    Returns {state: "scheduled"|"rehearsed"|"signin"|"failed", message, proof}. */
/* A booking that takes longer than this is stopped (STUDIO_HELPER_LIMIT_MS, default 30 min): about three times the
   longest a booking's own capped steps add up to (LinkedIn: 15 s + 15 s to open the picker, 3 min to attach, 5 min for
   the video to come back), so a slow upload is never cut off. 29 Nov 2026: a LinkedIn booking sat at "attaching the
   video" for 17+ minutes (the browser link had stopped answering) and, as a running job, held off every restart. */
export const SCHEDULE_LIMIT_MS = Math.max(60e3, Number(process.env.STUDIO_HELPER_LIMIT_MS) || 30 * 60e3);
/** `work`, or a plain error with `why` after `ms` (the work is left to settle on its own). */
export function capped(work, ms, why) {
  let timer;
  const limit = new Promise((_, no) => { timer = setTimeout(() => no(Object.assign(new Error(why), { plain: true })), ms); });
  return Promise.race([Promise.resolve(work), limit]).finally(() => clearTimeout(timer));
}
/** One booking made in your Chrome, with its row in the posting log written before anything is pressed. A site that does not
    answer, or a studio that stops there, then leaves "maybe out" (py/studio/posting.py MAYBE), which the plan never books
    again; a booking that was surely not made leaves no row, or the planned one it came from.
    press(step): makes the booking (schedule) and calls step(stage) as it goes; from stage 6 on it may stand.
    @param {{ ask: (q: object) => Promise<any>, slug: string, network: string, at: string, postId?: number, press: (step: (stage: number) => void) => Promise<any> }} o */
export async function handOver({ ask, slug, network, at, postId, press }) {
  const row = await ask({ cmd: "posts", action: "handing", slug, network, at, id: postId ?? null });
  let stage = 0, r;
  try { r = await press((s) => { stage = Math.max(stage, s); }); }
  catch (err) {
    await ask({ cmd: "posts", action: "handed", id: row.id, note: row.note, unsure: stage < 6 ? "" : `${NAMES[network] || network} did not say whether it has the post. Look there before you post it again.` });
    throw err;
  }
  if (r.state !== "scheduled") {
    await ask({ cmd: "posts", action: "handed", id: row.id, note: row.note, unsure: r.unsure ? r.message : "" });
    return r;
  }
  try {
    await ask({ cmd: "posts", action: "booked", id: row.id, url: r.proof?.url || "", at });
    r.postId = row.id;
  } catch (e) {
    r.message += ` It is scheduled on the site, but the posting log could not be updated (${String(e.message || e).split(/\r?\n/)[0]}): add it as booked by hand.`;
  }
  return r;
}
/* A click that timed out before the last button was pressed booked nothing: another tab came to the front and Chrome
   paused this one (LINE, 15 Dec 2026). Safe to try once more on a fresh page; from stage 6 on it never is. */
export const retryable = (why, reached) => reached < 6 && /(click|fill|press|check|waitFor)[^]*Timeout \d+ms exceeded/i.test(String(why || ""));

export async function schedule({ home, network, file, text, at, extra = {}, rehearse = false, onStep = () => {}, again = false }) {
  const name = NAMES[network] || network;
  if (!SCHEDULERS.includes(network)) return fail(`The helper schedules on X, TikTok, Google Maps, LINE, LinkedIn and Pinterest only, not ${network}.`);
  if (!AT_RX.test(String(at || ""))) return fail("The time needs a date, a time and a zone, e.g. 2026-11-13T19:00+09:00.");
  if (!file || !existsSync(file)) return fail(`${name}: the file to post is missing; press Prepare files on the reel, then try again.`);
  let reached = 0;
  const step = (label, stage) => { reached = stage; try { onStep(label, stage, 7); } catch { /* progress is a convenience */ } };
  if (!ctx && !ownBrowser.urls[network] && wantsExtension()) step("waiting for you to press \"Allow & select\" in the Chrome window titled \"Welcome\"", 1);
  const c = await contextFor(home, network);
  step(`opening ${name}`, 1);
  const page = await c.newPage();
  const recipe = RECIPES[network] || {};
  try {
    await page.bringToFront().catch(() => {});
    if (network === "tiktok" && extra.account) {
      const seen = await tiktokAccount(page);
      if (!seen && await signedOut(page, recipe)) { remember(home, network, false); return { state: "signin", message: `Sign in to ${name} ${where(network)}, then schedule again.`, proof: null }; }
      const wrong = wrongTikTok(extra.account, seen);
      if (wrong) return fail(wrong);
    }
    if (network !== "gbp") {
      await page.goto(SCHEDULE_URL[network], { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(3500);
      const out = await signedOut(page, recipe);
      remember(home, network, !out);
      if (out) return { state: "signin", message: `Sign in to ${name} ${where(network)}, then schedule again.`, proof: null };
    }
    const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone).catch(() => null)
      || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const args = { home, file, text: String(text || "").replace(/\s+$/, ""), at, extra, timeZone, rehearse, step };
    const run = network === "x" ? scheduleX(page, args) : network === "tiktok" ? scheduleTikTok(page, args)
      : network === "line-oa" ? scheduleLine(page, args) : network === "linkedin" ? scheduleLinkedIn(page, args)
      : network === "pinterest" ? schedulePinterest(page, args) : scheduleGbp(page, args);
    const r = await capped(run, SCHEDULE_LIMIT_MS, `stopped after ${Math.round(SCHEDULE_LIMIT_MS / 60e3)} minutes without finishing`);
    if (r.state === "signin") {
      remember(home, network, false);
      return { state: "signin", message: `Sign in to ${name} ${where(network)}, then schedule again.`, proof: null };
    }
    if (network === "gbp" && r.state !== "failed") remember(home, network, true);
    if (r.state !== "signin") await keepPictureAndClose(page, home, network, r.state);  // a sign-in page stays for the person
    return r;
  } catch (err) {
    const why = err.plain ? err.message : String(err.message || err).split(/\r?\n/)[0].replace(/^\w*Error: /, "");
    await keepPictureAndClose(page, home, network, "failed");
    if (!again && retryable(why, reached)) return schedule({ home, network, file, text, at, extra, rehearse, onStep, again: true });
    return reached < 6 ? fail(`${name}: the helper stopped (${why}). Nothing was scheduled.`)
      : unsure(`${name}: the helper stopped (${why}). Check on ${name} whether it was scheduled before trying again.`);
  }
}

/* ----------------------------------------------------------------------------------------------------
   Taking one booking back off a site (to replace it with a newer render). The studio books one post per
   network per day, so a booking is found by its exact time slot; anything but exactly one match is refused.
   X: the Scheduled list (compose/post/unsent/scheduled) › Edit › tick the one row › Delete › confirm.
   ---------------------------------------------------------------------------------------------------- */
export const UNSCHEDULERS = ["x", "tiktok"];
/* Sites load slowly at times (TikTok Studio often takes over 45 s): one more try before giving up. */
async function gotoTwice(page, url) {
  try { await page.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 }); }
  catch { await sleep(3000); await page.goto(url, { waitUntil: "domcontentloaded", timeout: 90000 }); }
}
const escRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* Scheduled posts listed for one time: rows named by their time (the old list), or, since X's 27-29 Nov 2026 list (each
   row an unnamed overlay button), the "Will send on …" text itself; the larger count wins. */
async function xRowCount(page, want, rowRx) {
  const named = await page.getByRole("button", { name: rowRx }).count().catch(() => 0);
  const shown = await page.evaluate((w) => [...document.querySelectorAll("[role=dialog] *")]
    .filter((e) => !e.children.length && e.textContent.trim() === w).length, want).catch(() => 0);
  return Math.max(named, shown);
}
async function unscheduleX(page, { at, timeZone, step }) {
  const list = "https://x.com/compose/post/unsent/scheduled";
  const want = xLabel(localParts(at, timeZone));
  const rowRx = new RegExp("^" + escRx(want) + "(\\s|$)");
  step(`finding the post for ${want.replace("Will send on ", "")}`, 2);
  await gotoTwice(page, list);
  await page.getByRole("button", { name: /^Edit$|^編集$/ }).first().waitFor({ timeout: 20000 }).catch(() => {});
  await sleep(1500);
  const rows = await xRowCount(page, want, rowRx);
  if (rows === 0) return { state: "gone", message: `X: nothing is scheduled for ${want.replace("Will send on ", "")}; nothing to remove.` };
  if (rows > 1) return fail(`X: ${rows} posts are scheduled for ${want.replace("Will send on ", "")}, so none was removed. Remove the right one on X.`);
  step("selecting it", 3);
  await page.getByRole("button", { name: /^Edit$|^編集$/ }).first().click();
  const box = page.getByRole("checkbox", { name: rowRx });
  await box.first().waitFor({ timeout: 15000 });
  if ((await box.count()) !== 1) return fail("X: the post could not be singled out in the list, so nothing was removed.");
  await box.first().click();
  step("deleting it", 4);
  const del = page.getByRole("button", { name: /^(Delete|削除)$/ });
  await del.first().waitFor({ timeout: 10000 });
  await del.first().click();
  // X asks again in a second dialog. Since 27-29 Nov 2026 it is "Discard unsent posts … This can't be undone" with a plain
  // Delete button and no test id; the old confirmation sheet (data-testid) is kept as a fallback.
  const sheet = page.locator('[data-testid="confirmationSheetConfirm"]')
    .or(page.getByRole("dialog").filter({ hasText: /Discard unsent|can.t be undone|破棄|元に戻せ|取り消せ/ }).getByRole("button", { name: /^(Delete|削除)$/ }));
  if (await sheet.first().waitFor({ timeout: 8000 }).then(() => true, () => false)) await sheet.first().click();
  step("checking the list", 5);
  await sleep(2000);
  await gotoTwice(page, list);
  await sleep(3000);
  const left = await xRowCount(page, want, rowRx);
  if (left) return fail(`X: the post for ${want.replace("Will send on ", "")} is still listed after Delete; check X before booking again.`);
  return { state: "removed", message: `X: removed the post scheduled for ${want.replace("Will send on ", "")}.`, proof: { url: list, shown: want } };
}
/* TikTok Studio › 投稿 (tiktokstudio/content): each scheduled post is a row with its time ("11月13日 午後6:00 (GMT+8)
   Singapore", or the Tokyo zone it was booked in) and a menu button whose menu has 削除. The row is the smallest element
   that holds that time, a /video/ link and a button. */
/** Is this row the booking for `at`? A row gives its zone ("(GMT+8)") only when the browser's clock is in another one; without
    it the time is the browser's own (`zone`). A year stands there only when it is not this year. 31 Dec 2026: read from Japan
    the zone was missing, every booking looked "gone", and Replace would have booked it a second time. */
export function tiktokRowAt(text, at, zone, now = new Date()) {
  const m = /(?:(\d{4})年)?(?<!\d)(\d{1,2})月(\d{1,2})日\s*(午前|午後)\s*(\d{1,2}):(\d{2})(?:\s*\(GMT([+-]\d{1,2})(?::(\d{2}))?\))?/.exec(String(text || "").replace(/\s+/g, " "));
  if (!m) return false;
  const [, year, month, day, half, h, min, gmt, gmtMin] = m;
  const p = gmt ? localParts(new Date(Date.parse(at) + (Number(gmt) * 60 + Math.sign(Number(gmt)) * Number(gmtMin || 0)) * 60e3), "UTC") : localParts(at, zone);
  const hour = (Number(h) % 12) + (half === "午後" ? 12 : 0);
  return Number(year || localParts(now, zone).year) === p.year && Number(month) === p.month && Number(day) === p.day && hour === p.hour && Number(min) === p.minute;
}
/* One look at the list: the rows that are in the page now, by video number. Runs in the page. `down`: then scroll on. */
function tiktokLook(down) {
  const links = [...document.querySelectorAll('a[href*="/video/"]')];
  const rows = links.flatMap((a) => {
    const id = /video\/(\d+)/.exec(a.getAttribute("href") || "")?.[1];
    /** @type {any} */ let e = a;
    while (e && !(/午[前後]/.test(e.innerText) && e.querySelector("button"))) e = e.parentElement;
    return id && e ? [{ id, text: e.innerText }] : [];
  });
  /** @type {any} */ let box = links[0];
  while (box && !(box.scrollHeight > box.clientHeight + 40 && /auto|scroll/.test(getComputedStyle(box).overflowY))) box = box.parentElement;
  const from = box?.scrollTop ?? 0;
  if (box && down) box.scrollTop += box.clientHeight * 0.7;
  return { rows, end: !box || box.scrollTop === from };
}
/** What TikTok itself says about its list while the page is open: the number of every post it has named, and whether it has
    said that no more follow (its answer's has_more, seen 31 Dec 2026). It asks once for the newest post alone (size 1): not the list. */
export function tiktokHeard(page) {
  let now = { ended: false, ids: /** @type {Set<string>} */ (new Set()) };
  page.on("response", async (r) => {
    if (!/\/creator\/manage\/item_list\//.test(r.url())) return;
    const mine = now, ask = (() => { try { return JSON.parse(r.request().postData() || "{}"); } catch { return {}; } })();
    if (!(ask.size > 1)) return;
    const got = await r.json().catch(() => null);
    if (!Array.isArray(got?.item_list)) return;
    for (const x of got.item_list) if (x?.item_id) mine.ids.add(String(x.item_id));
    if (got.has_more === false) mine.ended = true;
  });
  return { heard: () => now, forget: () => { now = { ended: false, ids: new Set() }; } };
}
/** Every row of TikTok's list, by video number. It keeps only about ten rows in the page and swaps them as you scroll (31 Dec
    2026: with 24 posts, two bookings further down looked "gone" and were booked a second time), so this reads down to the
    end. `until`: stop where that row is in the page. `whole` only when TikTok has said that no more follow and every post it
    named was seen: on a slow line a short silence at the end looks the same as the end. `patience`: looks at the end.
    @param {(down: boolean) => Promise<{ rows: { id: string, text: string }[], end: boolean }>} look */
export async function tiktokRows(look, { until = "", steps = 200, patience = 60, pause = () => sleep(700), heard = () => ({ ended: false, ids: new Set() }) } = {}) {
  /** @type {Map<string, string>} */ const all = new Map();
  for (let k = 0, still = 0; k < steps; k++) {
    const seen = await look(false), before = all.size;
    for (const r of seen.rows) all.set(r.id, r.text);
    if (until && seen.rows.some((r) => r.id === until)) return { all, whole: false };
    still = (await look(true)).end && all.size === before ? still + 1 : 0;
    const said = heard();
    if (still >= 2 && said.ended && [...said.ids].every((id) => all.has(id))) return { all, whole: true };
    if (still >= patience) return { all, whole: false };
    await pause();
  }
  return { all, whole: false };
}
async function unscheduleTikTok(page, { at, step }) {
  const list = "https://www.tiktok.com/tiktokstudio/content";
  const { heard, forget } = tiktokHeard(page);
  const open = async () => { forget(); await gotoTwice(page, list); await page.locator('a[href*="/video/"]').first().waitFor({ timeout: 30000 }).catch(() => {}); await sleep(2000); };
  const look = (down) => page.evaluate(tiktokLook, down);
  step("finding the post", 2);
  await open();
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone).catch(() => null) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  const at_ = (all) => [...all].filter(([, text]) => tiktokRowAt(text, at, zone)).map(([id]) => id);
  const first = await tiktokRows(look, { heard }), hits = at_(first.all), when = audienceTime(at);
  if (!first.all.size || !first.whole) return fail("TikTok: its list of posts could not be read to the end, so nothing was removed. Try again.");
  if (!hits.length) return { state: "gone", message: `TikTok: nothing is scheduled at ${when}; nothing to remove.` };
  if (hits.length > 1) return fail(`TikTok: ${hits.length} posts are scheduled at that time, so none was removed. Remove the right one in TikTok Studio.`);
  step("deleting it", 3);
  await open();
  await tiktokRows(look, { until: hits[0], heard });
  const row = page.locator(`xpath=//a[contains(@href, "/video/${hits[0]}")]/ancestor::*[.//button and (contains(., "午前") or contains(., "午後"))][1]`).first();
  if (!tiktokRowAt(await row.innerText({ timeout: 10000 }).catch(() => ""), at, zone)) return fail("TikTok: the post moved while its list was read, so nothing was removed. Try again.");
  await row.locator("button").last().click();
  const del = page.getByText("削除", { exact: true }).last();
  await del.waitFor({ timeout: 10000 });
  await del.click();
  const confirm = page.getByRole("button", { name: /^削除$|^Delete$/ }).last();
  if (await confirm.waitFor({ timeout: 8000 }).then(() => true, () => false)) await confirm.click();
  step("checking the list", 4);
  await sleep(3000);
  await open();
  const after = await tiktokRows(look, { heard });
  if (after.all.has(hits[0])) return fail("TikTok: the post is still listed after 削除; check TikTok Studio before booking again.");
  if (!after.whole || (!after.all.size && first.all.size > 1)) return fail("TikTok: 削除 was pressed, but the list could not be read again; check TikTok Studio before booking again.");
  return { state: "removed", message: `TikTok: removed the post scheduled for ${when}.`, proof: { url: list } };
}
export async function unschedule({ home, network, at, onStep = () => {} }) {
  const name = NAMES[network] || network;
  if (!UNSCHEDULERS.includes(network)) return fail(`${name}: taking a booking back is not automated yet. Remove it on ${name}, then book the new version.`);
  if (!AT_RX.test(String(at || ""))) return fail("The time needs a date, a time and a zone.");
  const step = (label, stage) => { try { onStep(label, stage, 5); } catch { /* progress only */ } };
  const c = await contextFor(home, network);
  step(`opening ${name}`, 1);
  const page = await c.newPage();
  try {
    await page.bringToFront().catch(() => {});
    await gotoTwice(page, network === "tiktok" ? "https://www.tiktok.com/tiktokstudio/content" : SCHEDULE_URL[network]);
    await sleep(2500);
    if (await signedOut(page, RECIPES[network] || {})) return { state: "signin", message: `Sign in to ${name} ${where(network)}, then try again.`, proof: null };
    const timeZone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone).catch(() => null) || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const r = network === "tiktok" ? await unscheduleTikTok(page, { at, step }) : await unscheduleX(page, { at, timeZone, step });
    await page.close().catch(() => {});
    return r;
  } catch (err) {
    const why = String(err.message || err).split(/\r?\n/)[0].replace(/^\w*Error: /, "");
    return fail(`${name}: the helper stopped while removing (${why}). The page stays open: check there before booking again.`);
  }
}

/* ====================================================================================================
   Performance readers: numbers read off each network's own pages in your Chrome. Read only: they open pages,
   read text and the site's own data responses, and close their tabs. They never click Post, like or follow.
   ==================================================================================================== */

/** Networks the helper can read numbers for (the ones without an API reader in py/studio/perf.py). */
// LINE has no numbers to read, but the message list says whether a booked message was sent: "found" (server/review.mjs).
export const PERF_NETWORKS = ["tiktok", "x", "pinterest", "gbp", "linkedin", "line-oa"];

/** "1,234" / "1.2K" / "3.4M" / "1.5万" / "2億" / "12" -> a number; null when it is not one. */
export function countOf(s) {
  const m = /^\s*([\d.,]+)\s*([KkMmBb万億千]?)\s*$/.exec(String(s ?? ""));
  if (!m) return null;
  const n = Number(m[1].replace(/,/g, ""));
  if (!Number.isFinite(n)) return null;
  const mult = { k: 1e3, K: 1e3, m: 1e6, M: 1e6, b: 1e9, B: 1e9, 千: 1e3, 万: 1e4, 億: 1e8 }[m[2]] || 1;
  return Math.round(n * mult);
}

/** X's action bar label on a post -> Numbers. English ("3 replies, 2 reposts, 10 likes, 1 bookmark, 456 views")
    or Japanese ("3 件の返信、2 件のリポスト、10 件のいいね、1 件のブックマーク、456 件の表示"). Reposts count as shares.
    Since 11 Dec 2026 the counts sit on the buttons and the views link instead ("0件の件のリポスト", "64 表示回数"). */
export function parseXLabel(label) {
  const s = String(label || "");
  const grab = (en, ja) => {
    const a = new RegExp(`([\\d.,]+[KkMm万]?)\\s*${en}`, "i").exec(s) || new RegExp(`([\\d.,]+[KkMm万]?)\\s*(?:件の)*${ja}`).exec(s) || new RegExp(`${ja}\\s*([\\d.,]+[KkMm万]?)`).exec(s);
    return a ? countOf(a[1]) : null;
  };
  const out = { comments: grab("repl(?:y|ies)", "返信"), shares: grab("reposts?", "リポスト"), likes: grab("likes?", "いいね"),
    saves: grab("bookmarks?", "ブックマーク"), views: grab("views?", "表示") };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v !== null));
}

/** The networks whose pages showed posts but no numbers the studio understands, and not one post read: [id]. */
/** How a read of your Chrome ended. `signin`: networks it is signed out of, [id, name]; `ok`: networks that did open;
    `failed`: something could not be read (a sign-out is its own line, problems.mjs signedOutProblem, not a failed job). */
export function readOutcome(stored, left) {
  const out = [...new Set(left.filter((x) => x.state === "signin").map((x) => x.network))], blind = blindNetworks(stored, left);
  const real = left.filter((x) => x.unread || !["missing", "unsure", "found", "unreadable", "signin"].includes(x.state)).length;
  const ok = [...new Set([...stored, ...left.filter((x) => !x.unread && ["missing", "unsure", "found", "unreadable"].includes(x.state))].map((x) => x.network))].filter((n) => !out.includes(n));
  return { signin: out.map((n) => [n, NAMES[n] || n]), blind, ok, failed: blind.length > 0 || (real > 0 && !stored.length) };
}
export const blindNetworks = (stored, left) => [...new Set(left.filter((x) => x.unread).map((x) => x.network))].filter((n) => !stored.some((x) => x.network === n));

/** Everything on an X post that can carry its counts, as one line for parseXLabel: the labels of its groups and buttons
    and the views link. The first labelled group is not enough: on a video post it is the player ("動画"), which read as
    "no counts yet" for every post from 11 to 16 Dec 2026. " | " keeps one label's number from the next label's word. */
export function xCountText({ labels = [], links = [] } = {}) {
  return [...labels, ...links.filter((t) => /views?\b|表示/i.test(t))].map((t) => String(t || "").replace(/\s+/g, " ").trim()).filter(Boolean).join(" | ");
}

/* Synonyms seen in sites' own JSON for each Numbers field (lower case, no _ ). Impressions go to reach. */
const SYN = {
  views: ["playcount", "viewcount", "views", "videoviews", "videoviewcount", "plays", "totalplay", "vv"],
  likes: ["likecount", "diggcount", "likes", "reactioncount", "numlikes", "totalreactioncount"],
  comments: ["commentcount", "comments", "replycount", "numcomments"],
  shares: ["sharecount", "shares", "retweetcount", "repostcount", "numshares", "reshares"],
  // TikTok Studio's favorite_count is saves (verified 2026-11-09 on /tiktok/creator/manage/item_list/v1/).
  saves: ["savecount", "saves", "collectcount", "favoritecount", "bookmarkcount", "favouritecount", "repincount"],
  reach: ["impressioncount", "impressions", "reach", "numimpressions", "impression"],
  avg_view_s: ["avgwatchtime", "averagewatchtime", "avgplaytime", "averageviewduration"],
  completion_pct: ["finishrate", "fullwatchedrate", "completionrate", "watchedfullvideorate"],
};
const ID_KEYS = ["itemid", "awemeid", "id", "idstr", "restid", "pinid", "urn", "postid"];
// When it went (goes) out comes first: TikTok's create_time is the upload, its post_time / schedule_time the post.
const TIME_KEYS = ["posttime", "scheduletime", "publishtime", "publishedat", "createtime", "createdat", "createdtime", "timestamp"];
const TEXT_KEYS = ["desc", "description", "text", "fulltext", "title", "caption", "commentary", "summary"];
const norm = (k) => String(k).toLowerCase().replace(/[^a-z]/g, "");
function timeOf(v) {
  if (typeof v === "number" || /^\d{9,13}$/.test(String(v))) { const n = Number(v); return n < 1e11 ? n * 1000 : n; }
  const t = Date.parse(String(v));
  return Number.isFinite(t) ? t : null;
}
/** Every object in a site's data that looks like one post: an id or a time, and at least one count. */
export function postObjects(tree, limit = 2000) {
  const out = [];
  const seen = new Set();
  const visit = (o, depth) => {
    if (!o || typeof o !== "object" || depth > 12 || out.length >= limit || seen.has(o)) return;
    seen.add(o);
    if (!Array.isArray(o)) {
      const flat = {};
      // A post's counts often sit one level down (statistics / stats / metrics / insights).
      for (const [k, v] of Object.entries(o)) {
        if (v && typeof v === "object" && !Array.isArray(v) && /stat|metric|insight|count|analytic|engagement/i.test(k)) for (const [k2, v2] of Object.entries(v)) flat[norm(k2)] ??= v2;
        flat[norm(k)] ??= v;
      }
      const numbers = {};
      for (const [field, keys] of Object.entries(SYN)) {
        const k = keys.find((x) => flat[x] !== undefined && flat[x] !== null && (typeof flat[x] === "number" || countOf(flat[x]) !== null));
        if (k) numbers[field] = typeof flat[k] === "number" ? flat[k] : countOf(flat[k]);
      }
      if (numbers.completion_pct !== undefined && numbers.completion_pct <= 1) numbers.completion_pct = Math.round(numbers.completion_pct * 1000) / 10;
      const idKey = ID_KEYS.find((x) => typeof flat[x] === "string" || typeof flat[x] === "number");
      const timeKey = TIME_KEYS.find((x) => flat[x] !== undefined && timeOf(flat[x]) !== null);
      const textKey = TEXT_KEYS.find((x) => typeof flat[x] === "string" && flat[x].trim());
      if (Object.keys(numbers).length && (idKey || timeKey)) {
        out.push({ id: idKey ? String(flat[idKey]) : null, time: timeKey ? timeOf(flat[timeKey]) : null, text: textKey ? flat[textKey].slice(0, 300) : "", numbers });
      }
    }
    for (const v of Object.values(o)) if (v && typeof v === "object") visit(v, depth + 1);
  };
  visit(tree, 0);
  return out;
}

/** The candidate that is this log entry: the same id; else posted within 20 minutes of its time (the closest,
    and among equals the one whose text starts like ours); else the only one whose text starts like ours. */
export function matchPost(cands, { at, text, remoteId }) {
  // Several objects can carry one post's id (the video, its schedule or review record): the richest wins, never the
  // first met (TikTok read 0 plays for 5 public videos, 10-14 Nov, as the per-post page already guarded against).
  if (remoteId) {
    const rich = (c) => [Object.keys(c.numbers).length, Object.values(c.numbers).reduce((a, v) => a + (Number(v) || 0), 0)];
    const same = cands.filter((c) => c.id && c.id === String(remoteId)).sort((a, b) => { const [x1, y1] = rich(a), [x2, y2] = rich(b); return x2 - x1 || y2 - y1; });
    if (same.length) return same[0];
  }
  const head = String(text || "").split("\n").map((l) => l.trim()).find(Boolean)?.slice(0, 12) || "";
  const t = at ? Date.parse(at) : NaN;
  const texty = (c) => head && String(c.text || "").includes(head);
  if (Number.isFinite(t)) {
    const near = cands.filter((c) => c.time && Math.abs(c.time - t) <= 20 * 60e3)
      .sort((a, b) => (texty(b) - texty(a)) || Math.abs(a.time - t) - Math.abs(b.time - t));
    if (near.length) return near[0];
  }
  const byText = head ? cands.filter(texty) : [];
  return byText.length === 1 ? byText[0] : null;
}

/** The days of the posts a LinkedIn page showed, newest first, on the booking's own clock ("+09:00"): the upper bits of a post's
    number are the time it went out, in milliseconds ("share" and "ugcPost" numbers say when it was booked). So "not found" can say what was there instead. */
export function linkedinDays(text, at = "") {
  const off = /([+-])(\d{2}):(\d{2})$/.exec(at), shift = off ? (off[1] === "-" ? -1 : 1) * (Number(off[2]) * 60 + Number(off[3])) * 60e3 : 0;
  const times = [...String(text || "").matchAll(/urn:li:activity:(\d{19})/g)].map((m) => Number(BigInt(m[1]) >> 22n));
  return [...new Set(times.filter((t) => t > Date.UTC(2020, 0, 1)).sort((a, b) => b - a).map((t) => new Date(t + shift).toISOString().slice(0, 10)))];
}

/** "Not found", with the days of the posts that were there instead (at most six). problems.mjs missedNoteJa reads it for Japanese. */
export function notFoundWords(name, days = [], at = "") {
  const day = String(at).slice(0, 10), list = days.slice(0, 6).join(", ");
  return `${name}: the post was not found on its page${!list ? "" : days.includes(day) ? `. It shows posts of ${list}` : `: nothing of ${day}, only of ${list}`}.`;
}

/** Numbers written as "label  123" or "123  label" in a page's text (an analytics panel), for the given labels. */
export function labelledNumbers(text, labels) {
  const lines = String(text || "").split("\n").map((l) => l.trim()).filter(Boolean);
  const out = {};
  for (const [field, rx] of Object.entries(labels)) {
    for (let i = 0; i < lines.length && out[field] === undefined; i++) {
      if (!rx.test(lines[i])) continue;
      const same = /([\d.,]+[KkMm万]?)\s*$/.exec(lines[i].replace(rx, " ")) || /^\s*([\d.,]+[KkMm万]?)/.exec(lines[i].replace(rx, " "));
      const n = same ? countOf(same[1]) : null;
      const near = n ?? countOf(lines[i + 1]) ?? countOf(lines[i - 1]);
      if (near !== null && near !== undefined) out[field] = near;
    }
  }
  return out;
}

/* Collect a page's own JSON responses (the data its list or chart is drawn from) while it loads. */
function captureJson(page) {
  const bodies = [];
  const on = async (r) => {
    try {
      if (bodies.length > 80 || !/json/.test(r.headers()["content-type"] || "")) return;
      const b = await r.json().catch(() => null);
      if (b && typeof b === "object") bodies.push(b);
    } catch { /* a response that went away */ }
  };
  page.on("response", on);
  return { bodies, stop: () => page.off("response", on) };
}
async function scrollSome(page, times = 3) {
  for (let i = 0; i < times; i++) { await page.mouse.wheel(0, 1600).catch(() => {}); await sleep(1500); }
}
const PERF_LABELS = {
  pinterest: { reach: /^(impressions|インプレッション)/i, saves: /^(saves|保存数?)/i, views: /^(video views|動画の再生)/i, comments: /^(comments|コメント)/i },
  gbp: { views: /^(views|表示回数|閲覧数)/i, reach: /^(impressions)/i },
  linkedin: { reach: /^(impressions|インプレッション)/i, likes: /^(reactions|リアクション)/i, comments: /^(comments|コメント)/i, shares: /^(reposts|再投稿)/i },
  tiktok: { views: /^(video views|動画視聴数|視聴数|再生数)/i, likes: /^(likes|いいね)/i, comments: /^(comments|コメント)/i, shares: /^(shares|シェア)/i, saves: /^(saves|保存)/i },
};

/* X: the post's own page when the log has its link; else the profile timeline, matched by time and text. */
async function readX(page, items) {
  const out = [];
  let handle = null;
  const findHandle = async () => {
    if (handle) return handle;
    await page.goto("https://x.com/home", { waitUntil: "domcontentloaded", timeout: 45000 });
    // Wait for the side bar instead of a fixed 3 s, and fall back to the account button's "@name". 30 Nov: X dropped
    // the side bar's data-testid names, so the profile link is also found by its label (English UI, as xLabel).
    const link = page.locator('[data-testid="AppTabBar_Profile_Link"], nav a[aria-label="Profile"]').first();
    const switcher = page.locator('[data-testid="SideNav_AccountSwitcher_Button"]').first();
    await link.or(switcher).first().waitFor({ timeout: 20000 }).catch(() => {});
    const href = await link.getAttribute("href", { timeout: 2000 }).catch(() => null);
    handle = xHandle(href, await switcher.innerText({ timeout: 2000 }).catch(() => ""));
    return handle;
  };
  // 30 Nov: X dropped <time> and data-testid from posts. The post's own link is "/name/status/<id>" (its text is the
  // date), its words sit in a div[lang], and the time comes from the id (xIdTime) when there is no <time>.
  const articles = async () => (await page.evaluate(() => [...document.querySelectorAll("article")].map((a) => {
    const links = [...a.querySelectorAll('a[href*="/status/"]')];
    const link = links.find((l) => l.querySelector("time")) || links.find((l) => /^\/[^/]+\/status\/\d+$/.test(l.getAttribute("href") || ""));
    return { href: link?.getAttribute("href") || "", time: link?.querySelector("time")?.getAttribute("datetime") || "",
      text: a.querySelector('[data-testid="tweetText"]')?.innerText || a.querySelector("div[lang]")?.innerText || "",
      labels: [...a.querySelectorAll('[role="group"][aria-label], button[aria-label], a[href*="/status/"][aria-label]')].map((e) => e.getAttribute("aria-label")),
      links: links.map((l) => l.innerText || "") };
  }))).map((a) => ({ ...a, label: xCountText(a) }));
  const counted = (a) => Object.keys(parseXLabel(a.label)).length > 0;
  for (const it of items) {
    try {
      const id = /\/status\/(\d+)/.exec(it.url || "")?.[1] || (/^\d{10,}$/.test(String(it.remote_id || "")) ? String(it.remote_id) : null);
      let hit = null;
      if (id) {
        await page.goto(`https://x.com/i/status/${id}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await until(async () => (await articles()).some((a) => a.href.includes(id) && counted(a)), 20000);
        const a = (await articles()).find((x) => x.href.includes(id));
        if (a) hit = { id, href: a.href, label: a.label };
      } else {
        const h = await findHandle();
        if (!h) { out.push({ ...it, state: "failed", message: "X: could not tell which account is signed in." }); continue; }
        await page.goto(`https://x.com/${h}`, { waitUntil: "domcontentloaded", timeout: 45000 });
        await until(async () => (await articles()).length > 0, 20000);
        let seen = new Map();
        for (let i = 0; i < 6 && !hit; i++) {
          for (const a of await articles()) if (a.href.startsWith(`/${h}/status/`)) seen.set(a.href, a);
          const cands = [...seen.values()].map((a) => { const id = /\/status\/(\d+)/.exec(a.href)?.[1];
            return { id, time: Date.parse(a.time) || xIdTime(id), text: a.text, a }; });
          const m = matchPost(cands, { at: it.at, text: it.hint });
          if (m) hit = { id: m.id, href: m.a.href, label: m.a.label };
          else await scrollSome(page, 1);
        }
      }
      if (!hit) { out.push({ ...it, state: "missing", message: "X: the post was not found on the profile (deleted, or older than the first few screens)." }); continue; }
      const numbers = parseXLabel(hit.label);
      // X shows a count on every post, 0 too, so none at all means the page changed: the post is out (studio.live
      // confirms it), but the read failed and the job says so (`unread`), never "no counts yet".
      if (!Object.keys(numbers).length) { out.push({ ...it, state: "found", unread: true, remote_id: hit.id, page: `https://x.com${hit.href.replace(/\/analytics$/, "")}`, message: "X: the post is there, but its numbers could not be read (X may have changed its page)." }); continue; }
      out.push({ ...it, state: "read", numbers, remote_id: hit.id, page: `https://x.com${hit.href.replace(/\/analytics$/, "")}` });
    } catch (err) { out.push({ ...it, state: "failed", message: `X: ${String(err.message || err).split("\n")[0]}` }); }
  }
  return out;
}

/* A list page whose own data holds every post (TikTok Studio's content list, LinkedIn's page posts, Google's
   posts): load it once, collect its JSON, match each log entry; a single-post page falls back to its text. */
async function readFromData(page, network, listUrl, items, { perPostUrl } = {}) {
  const cap = captureJson(page);
  const out = [];
  try {
    if (listUrl) {
      await page.goto(listUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(5000);
      await scrollSome(page, 3);
    }
    for (const it of items) {
      let cands = cap.bodies.flatMap((b) => postObjects(b));
      let hit = matchPost(cands, { at: it.at, text: it.hint, remoteId: it.remote_id });
      let pageUrl = listUrl;
      if (!hit && perPostUrl?.(it)) {
        pageUrl = perPostUrl(it);
        const before = cap.bodies.length;
        await page.goto(pageUrl, { waitUntil: "domcontentloaded", timeout: 45000 });
        await sleep(6000);
        cands = cap.bodies.slice(before).flatMap((b) => postObjects(b));
        const own = cands.filter((c) => c.id && pageUrl.includes(c.id));
        hit = own.sort((a, b) => Object.keys(b.numbers).length - Object.keys(a.numbers).length)[0] || null;
        if (!hit) {
          const nums = labelledNumbers(await pageText(page), PERF_LABELS[network] || {});
          if (Object.keys(nums).length) hit = { id: it.remote_id || null, numbers: nums };
        }
      }
      if (!hit) {
        const days = network === "linkedin" ? linkedinDays(JSON.stringify(cap.bodies) + await page.content().catch(() => ""), it.at) : [];
        out.push({ ...it, state: "missing", message: notFoundWords(NAMES[network] || network, days, it.at) }); continue;
      }
      out.push({ ...it, state: "read", numbers: hit.numbers, remote_id: hit.id || it.remote_id || null, page: pageUrl?.startsWith("https://") ? pageUrl : null });
    }
  } finally { cap.stop(); }
  return out;
}

/* Pinterest: the pin's own data (PinResource, what the pin page itself asks for), read from inside the pin's page.
   It holds saves, comments and shares; impressions live only in Pinterest's analytics area. Verified 2026-11-09. */
/** A pin's id from its log row: its /pin/<id>/ link, else a numeric remote id; null when neither (not checkable). */
export function pinIdOf(it) {
  return /\/pin\/(\d+)/.exec(it?.url || "")?.[1] || (/^\d{6,}$/.test(String(it?.remote_id || "")) ? String(it.remote_id) : null);
}
/** The pin on the account's own page whose title is this post's: {id, title} list, the post's first line (Pinterest's
    "TITLE: " prefix allowed). Spaces are ignored and the first 40 letters must match (30 Nov: two titles shared their first 20); more than one match is no match
    (two reels can share an opening). Pure, for tests. */
export function pinByTitle(pins, hint) {
  const norm = (s) => String(s || "").replace(/^TITLE:\s*/i, "").replace(/\s+/g, "");
  const want = norm(hint).slice(0, 40);
  if (want.length < 8) return null;
  const hits = (pins || []).filter((p) => norm(p.title).startsWith(want));
  return hits.length === 1 ? hits[0].id : null;
}
async function readPinterest(page, items, account = "") {
  const out = [];
  // A pin booked in Pinterest's own scheduler has no link in the log: find it on the account's created pins by title
  // (30 Nov: five pins out for days showed "cannot be checked"). The page is read once per run.
  let profile = null;
  const profilePins = async () => {
    if (profile) return profile;
    profile = [];
    const name = String(account || "").replace(/^@/, "").trim();
    if (!/^[A-Za-z0-9_.-]{1,40}$/.test(name)) return profile;
    await page.goto(`https://www.pinterest.com/${name}/_created/`, { waitUntil: "domcontentloaded", timeout: 45000 }).catch(() => {});
    await sleep(4000);
    const seen = new Map();
    for (let i = 0; i < 4; i++) {
      const got = await page.evaluate(() => [...document.querySelectorAll('a[href*="/pin/"][aria-label]')].map((a) => ({
        id: /\/pin\/(\d+)\/?$/.exec((a.getAttribute("href") || "").split("?")[0])?.[1] || "", title: (a.getAttribute("aria-label") || "").replace(/\s*Pin page$/, "") }))).catch(() => []);
      for (const p of got) if (p.id && p.title && !/stats details/i.test(p.title)) seen.set(p.id, p);
      await scrollSome(page, 1);
    }
    profile = [...seen.values()];
    return profile;
  };
  for (const it of items) {
    let id = pinIdOf(it);
    if (!id && it.hint) id = pinByTitle(await profilePins(), it.hint);
    // Still no pin: the helper cannot look, which says nothing about whether it is out. "unreadable", not "missing":
    // 25-26 Nov two pins turned red 6 hours after their time only because the log had no link.
    if (!id) { out.push({ ...it, state: "unreadable", message: "Pinterest: the posting log has no pin link for this post and no pin on the account's page has its title, so it cannot be checked. Add the pin's address (Post › the post › It's out) so it can be read." }); continue; }
    try {
      const url = `https://www.pinterest.com/pin/${id}/`;
      await page.goto(url, { waitUntil: "domcontentloaded", timeout: 45000 });
      await sleep(2500);
      const d = await page.evaluate(async (id) => {
        const q = `/resource/PinResource/get/?source_url=${encodeURIComponent(`/pin/${id}/`)}&data=${encodeURIComponent(JSON.stringify({ options: { id, field_set_key: "detailed" }, context: {} }))}`;
        const r = await fetch(q, { headers: { accept: "application/json", "x-pinterest-pws-handler": "www/pin/[id].js" } });
        const p = (await r.json())?.resource_response?.data || {};
        return { id: String(p.id || ""), saves: p.aggregated_pin_data?.aggregated_stats?.saves ?? p.repin_count, comments: p.comment_count, shares: p.share_count };
      }, id);
      if (d.id !== id) { out.push({ ...it, state: "missing", message: "Pinterest: the pin did not answer (deleted, or not this account's)." }); continue; }
      const numbers = Object.fromEntries(Object.entries({ saves: d.saves, comments: d.comments, shares: d.shares }).filter(([, v]) => Number.isFinite(v)));
      out.push({ ...it, state: "read", numbers, remote_id: id, page: url });
    } catch (err) { out.push({ ...it, state: "failed", message: `Pinterest: ${String(err.message || err).split("\n")[0]}` }); }
  }
  return out;
}

/** Is a post's first line on this page? Spaces, punctuation and case are ignored, and its first 14 letters are
    enough: Maps cuts an owner post to two short lines. Pure, for tests. */
export function ownerPostSeen(pageText, hint) {
  const norm = (x) => String(x || "").normalize("NFKC").toLowerCase().replace(/[\s\p{P}\p{S}]+/gu, "");
  const want = norm(hint).slice(0, 14);
  return want.length >= 4 && norm(pageText).includes(want);
}

/* Google Maps posts: Business Profile's own posts page (business.google.com/posts/l/<id>) now sends you back to the
   businesses list, so every post read as "not found" (carstay-1108, 13 Nov, live under "From the owner"). Read the
   public listing instead: the business's name from Business Profile, then its Maps page, where the newest posts
   show under "From the owner". Found = out (no numbers there). */
async function readGbp(page, items) {
  const out = [];
  await page.goto("https://business.google.com/locations", { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(4000);
  const name = /\b\d{12,25}\s+([^\n]+)/.exec(await pageText(page))?.[1]?.trim();
  if (!name) return items.map((it) => ({ ...it, state: "failed", message: "Google Maps: could not read the business's name in Business Profile." }));
  await page.goto(`https://www.google.com/maps/search/${encodeURIComponent(name)}`, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(7000);
  const text = await pageText(page);
  const listing = page.url();
  for (const it of items) {
    if (ownerPostSeen(text, it.hint)) out.push({ ...it, state: "found", page: listing, message: "Google Maps: on the listing under From the owner." });
    else out.push({ ...it, state: "missing", message: "Google Maps: not among the newest posts under From the owner on the listing (an older one may have scrolled off)." });
  }
  return out;
}

/** A TikTok reading's own video address. TikTok is read off TikTok Studio's content list, so the posting log kept the
    list's address and Results had no link to open (16 Nov). The reading carries the video's id, and
    tiktok.com/@/video/<id> opens it under the right account (checked 16 Nov). Pure, for tests. */
export function tiktokVideoUrl(r) {
  return r?.network === "tiktok" && /^\d{15,25}$/.test(String(r.remote_id || "")) ? `https://www.tiktok.com/@/video/${r.remote_id}` : null;
}

const PERF_LIST = {
  tiktok: () => "https://www.tiktok.com/tiktokstudio/content",
  linkedin: (it) => (/linkedin\.com\/company\/\d+\/admin/.test(it.url || "") ? it.url : null),
};
const PERF_POST = {
  pinterest: (it) => (/pinterest\.[a-z.]+\/pin\/\d+/.test(it.url || "") ? it.url : null),
  tiktok: (it) => (/^\d{15,}$/.test(String(it.remote_id || "")) ? `https://www.tiktok.com/tiktokstudio/analytics/${it.remote_id}` : null),
};

/** Read the numbers of these log entries off their networks' own pages, in your Chrome. Read only.
    items: [{post_id, network, at, url, remote_id, hint (the post's first line)}].
    Returns [{...item, state: "read"|"missing"|"signin"|"failed", numbers?, page?, remote_id?, message?}]. */
export async function readPerf({ home, items, accounts = {}, onStep = () => {}, stopped = () => false }) {
  if (!ctx && wantsExtension()) { try { onStep("waiting for you to press \"Allow & select\" in the Chrome window titled \"Welcome\"", 0, 1); } catch { /* progress only */ } }
  const c = await context(home);
  const out = [];
  const nets = [...new Set(items.map((i) => i.network))].filter((n) => PERF_NETWORKS.includes(n));
  let k = 0;
  for (const net of nets) {
    if (stopped()) break;  // past its time limit: the next Chrome job has the browser now
    const mine = items.filter((i) => i.network === net);
    try { onStep(`reading ${NAMES[net] || net} (${mine.length})`, ++k, nets.length); } catch { /* progress only */ }
    const page = await c.newPage();
    try {
      if (SIGNIN[net]?.cookie && browserMode.using === "extension") {
        const live = await liveSignins(c).catch(() => ({}));
        if (live[net] === false) { out.push(...mine.map((it) => ({ ...it, state: "signin", message: `Sign in to ${NAMES[net] || net} ${where()}, then read again.` }))); continue; }
      }
      if (net === "x") out.push(...(await readX(page, mine)));
      else if (net === "pinterest") out.push(...(await readPinterest(page, mine, accounts.pinterest)));
      else if (net === "line-oa") out.push(...(await readLine(page, mine, home)));
      else if (net === "gbp") out.push(...(await readGbp(page, mine)));
      else {
        const list = PERF_LIST[net]?.(mine[0], home) || null;
        out.push(...(await readFromData(page, net, list, mine, { perPostUrl: PERF_POST[net] })));
      }
    } catch (err) {
      out.push(...mine.map((it) => ({ ...it, state: "failed", message: `${NAMES[net] || net}: ${String(err.message || err).split("\n")[0]}` })));
    } finally { await page.close().catch(() => {}); }
  }
  // "unreadable", not "missing": a network the helper cannot read says nothing about whether the post is out.
  for (const it of items.filter((i) => !PERF_NETWORKS.includes(i.network))) out.push({ ...it, state: "unreadable", message: `The helper cannot read ${it.network} yet.` });
  return out;
}

/* LINE: the account's message list (manager.line.biz/account/<id>/broadcast) shows each message with its date and
   time (this computer's clock, as when it was booked) and a state: 配信済み (sent) or 予約済み (booked). Read only.
   A list that shows no dated messages at all is "failed" (a changed page), never "missing", so a redesign cannot
   raise false alarms. */
/* The list row for a booking: its exact time first, else a row within 5 minutes of it. LINE shows when a message was
   delivered, which can be a minute after the booked time (12 Nov: sent 18:01 for an 18:00 booking was called "not
   shown" twice, and the post stayed unconfirmed). p: the booking's local year, month, day, hour, minute. */
export function lineRowFor(rows, p) {
  const when = `${p.year}/${pad(p.month)}/${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
  const exact = rows.find((r) => r.text.includes(when));
  if (exact) return exact;
  const want = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  const near = (t) => {
    const m = /(\d{4})\/(\d{2})\/(\d{2}) (\d{1,2}):(\d{2})/.exec(t);
    return m && Math.abs(Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]) - want) <= 5 * 60e3;
  };
  return rows.find((r) => (r.text.match(/\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}/g) || []).some(near)) || null;
}

async function readLine(page, items, home) {
  const list = items.map((i) => String(i.url || "")).find((u) => /^https:\/\/manager\.line\.biz\/account\/[^/]+\/broadcast/.test(u));
  if (!list) return items.map((it) => ({ ...it, state: "failed", message: "LINE: this booking has no message-list address, so it cannot be checked here." }));
  await page.goto(list, { waitUntil: "domcontentloaded", timeout: 45000 });
  await sleep(5000);
  if (RECIPES["line-oa"].signin.test(page.url())) {
    remember(home, "line-oa", false);
    return items.map((it) => ({ ...it, state: "signin", message: `Sign in to LINE ${where()}, then read again.` }));
  }
  remember(home, "line-oa", true);
  // Each row of the list carries a coloured pin with its state (manager.line.biz, 2026-11; the legend above the table
  // names them): badge-info 配信予約中 (booked), badge-warning 下書き (draft), badge-success 配信済み (sent), and
  // badge-danger 配信エラー (error). The row also holds the delivery time in this computer's clock.
  const readRows = async () => {
    await scrollSome(page, 2);
    return page.evaluate(() => [...document.querySelectorAll("tr, [role=row]")].map((e) => {
      const text = (e.innerText || "").replace(/\s+/g, " ").trim();
      const pin = (e.querySelector(".badge-pin, .badge") || {}).className || "";
      const state = /badge-success/.test(pin) ? "sent" : /badge-danger/.test(pin) ? "error" : /badge-info/.test(pin) ? "booked" : /badge-warning/.test(pin) ? "draft" : "unknown";
      return { state, text, pin: String(pin).slice(0, 120) };
    }).filter((r) => /\d{4}\/\d{2}\/\d{2} \d{1,2}:\d{2}/.test(r.text))).catch(() => []);
  };
  // The list opens on 配信予約中 (booked); sent messages are on the 配信済み tab and failed ones on 配信エラー. Each tab is
  // read, and a row with no state pin takes its tab's (12 Nov: only the booked tab was read, so a sent message was never
  // seen, and the pins had stopped carrying a state).
  const asTab = (list, state) => list.map((r) => (r.state === "unknown" ? { ...r, state } : r));
  let rows = asTab(await readRows(), "booked");
  const seen = new Set(rows.map((r) => r.text));
  for (const [label, state] of [["配信済み", "sent"], ["配信エラー", "error"]]) {
    // The tab itself (a link or tab whose whole text is the label), not any text that contains it.
    const tab = page.locator("a, button, [role=tab], li").filter({ hasText: new RegExp(`^\\s*${label}\\s*$`) }).first();
    if (!(await tab.count().catch(() => 0))) continue;
    await tab.click().catch(() => {});
    await sleep(3500);
    // Only rows the tab brought: a click that left the table as it was must never relabel booked rows as sent.
    const fresh = (await readRows()).filter((r) => !seen.has(r.text));
    for (const r of fresh) seen.add(r.text);
    rows = rows.concat(asTab(fresh, state));
  }
  // What the reader saw, kept so a verdict can be checked by a person (the rows' text only; no message is opened).
  try { writeFileSync(join(home, "line-list.json"), JSON.stringify({ read: new Date().toISOString(), url: page.url(), rows }, null, 1)); } catch { /* best effort */ }
  if (!rows.length) {
    // Kept for a person (or a fix) to see what the page showed: the list's text only, no messages are opened.
    try { writeFileSync(join(home, "line-list.txt"), (await pageText(page)).slice(0, 6000)); } catch { /* best effort */ }
    return items.map((it) => ({ ...it, state: "failed", message: "LINE: the message list showed no dated messages (the page may have changed); its text is in line-list.txt in the studio's home folder." }));
  }
  const zone = await page.evaluate(() => Intl.DateTimeFormat().resolvedOptions().timeZone).catch(() => null) || Intl.DateTimeFormat().resolvedOptions().timeZone;
  return items.map((it) => {
    const p = localParts(it.at, zone);
    const when = `${p.year}/${pad(p.month)}/${pad(p.day)} ${pad(p.hour)}:${pad(p.minute)}`;
    const row = lineRowFor(rows, p);
    // Not in the list says nothing for sure (the list may not show every sent message), so it is never "missing".
    if (!row) return { ...it, state: "unreadable", message: `LINE: the message list does not show ${when}; check it in LINE (line-list.json has what was read).` };
    if (row.state === "sent") return { ...it, state: "found", page: page.url(), message: `LINE: sent (${when}).` };
    if (row.state === "error") return { ...it, state: "missing", message: `LINE: the list shows a delivery error for ${when}.` };
    if (row.state === "booked" || row.state === "draft") return { ...it, state: "missing", message: `LINE: still ${row.state === "draft" ? "a draft" : "booked"}, not sent (${when}).` };
    return { ...it, state: "unreadable", message: `LINE: the row for ${when} shows no state the helper knows.` };
  });
}

export async function closeHelper() {
  if (ctx && browserMode.using === "extension") {
    // Your Chrome: close only the tabs the helper opened, then let go of it (the relay refuses Browser.close anyway).
    for (const p of ctx.pages()) if (!browserMode.anchors.has(p)) await p.close().catch(() => {});
    browserMode.bridge?.stop();
    browserMode.bridge = null;
    ctx = null;
    return;
  }
  if (ctx) await ctx.close().catch(() => {});
  ctx = null;
}
