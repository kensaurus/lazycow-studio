/**
 * FILE: server/door.mjs
 * PURPOSE: The studio from anywhere: a second, always locked way in for your own phone and laptop, over your own private
 *          network (Tailscale). The studio itself stays on this computer only, exactly as before.
 * OVERVIEW: The door is a listener of its own on 127.0.0.1. `tailscale serve` hands it what comes in over HTTPS, so
 *           whether a request came from outside is known from the socket it arrived on, never from a header somebody can
 *           write. Behind the door every request needs a paired device. A device is paired once, with a code that this
 *           computer shows (10 minutes, one use), and can be removed here at any time.
 *           createDoor({ file, port, run }) keeps the devices; doorPort(port) is where it listens; signInPage() is what
 *           a device that is not paired sees; tailscale(run) asks and tells Tailscale.
 * DEPENDENCIES: node:crypto, node:fs, node:child_process; the Tailscale app, only when a person turns this on.
 * NOTES: Only the SHA-256 of a device's 256-bit secret is on disk: neither a copied file nor a quantum computer gives it
 *        back. Never `tailscale funnel` (that is the open internet). Tests: test/door.test.mjs.
 */
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { execFile } from "node:child_process";
import { chmodSync, closeSync, existsSync, mkdirSync, openSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";

/** The door of a studio on `port`: 4317 listens for it on 4337. Fixed, so Tailscale still finds it after a restart. */
export const doorPort = (port) => Number(port) + 20;
export const CODE_MINUTES = 10, DEVICE_DAYS = 90, CODE_TRIES = 10, CODE_TRIES_ALL = 100, MAX_DEVICES = 30;
/** `__Host-`: the browser takes it only over HTTPS, for this very name, and no neighbouring name can write it. */
export const DEVICE_COOKIE = "__Host-lazycow_device";
// No 0 O 1 I L U: read from one screen and typed on another. 30^8 codes, 10 tries a person, 10 minutes.
const LETTERS = "23456789ABCDEFGHJKMNPQRSTVWXYZ", DAY = 86400e3;

const hash = (s) => createHash("sha256").update(String(s)).digest("hex");
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
const cleanCode = (s) => String(s || "").toUpperCase().replace(/[^0-9A-Z]/g, "");
const cleanName = (s) => String(s || "").replace(/[\u0000-\u001f\u007f<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60);
const fault = (message, status, code) => Object.assign(new Error(message), { status, code });

/** "Chrome · Android" from a browser's own description: enough to tell two devices apart in the list. */
export function deviceName(agent = "") {
  const a = String(agent);
  const os = /iPhone/.test(a) ? "iPhone" : /iPad/.test(a) ? "iPad" : /Android/.test(a) ? "Android" : /Windows/.test(a) ? "Windows" : /Mac OS X/.test(a) ? "Mac" : /CrOS/.test(a) ? "ChromeOS" : /Linux/.test(a) ? "Linux" : "";
  const app = /Edg/.test(a) ? "Edge" : /Firefox|FxiOS/.test(a) ? "Firefox" : /SamsungBrowser/.test(a) ? "Samsung Internet" : /Chrome|CriOS/.test(a) ? "Chrome" : /Safari/.test(a) ? "Safari" : "";
  return [app, os].filter(Boolean).join(" · ") || "Browser";
}

/**
 * The paired devices and the code of the moment. `file` is shared by every studio of this person (STUDIO_HOME), so a
 * phone paired with one is paired with all; it is read again when another studio changed it.
 * @param {{file: string, now?: () => number}} use
 */
export function createDoor({ file, now = Date.now }) {
  /** @type {{on: Record<string, {https: number, url: string}>, devices: {id: string, name: string, login: string, hash: string, created: number, seen: number}[]}} */
  let data = { on: {}, devices: [] };
  let stamp = "", code = null;
  const read = () => {
    let s = ""; try { const x = statSync(file); s = `${x.mtimeMs}-${x.size}`; } catch { /* not there yet */ }
    if (s === stamp) return data;
    stamp = s;
    if (!s) return (data = { on: {}, devices: [] });
    try { const v = JSON.parse(readFileSync(file, "utf8")); data = { on: v.on && typeof v.on === "object" ? v.on : {}, devices: Array.isArray(v.devices) ? v.devices : [] }; }
    catch { data = { on: {}, devices: [] }; }  // a broken file lets nobody in
    return data;
  };
  const write = () => {
    mkdirSync(dirname(file), { recursive: true });
    const part = `${file}.${randomBytes(4).toString("hex")}.part`;
    try {
      writeFileSync(part, JSON.stringify(data, null, 1), { mode: 0o600 });
      try { chmodSync(part, 0o600); } catch { /* Windows keeps it to the user's own folder */ }
      const x = statSync(part);  // taken before the rename: a write of another studio right after it is seen as one
      renameSync(part, file);
      stamp = `${x.mtimeMs}-${x.size}`;
    } catch (e) { stamp = "not written"; rmSync(part, { force: true }); throw e; }  // what is on disk counts, so it is read again
  };
  /** One change at a time, also between two studios: read what is there now, change it, write it. */
  const change = (/** @type {() => any} */ work) => {
    const lock = `${file}.lock`; let fd = -1;
    mkdirSync(dirname(file), { recursive: true });
    for (let i = 0; fd < 0; i++) {
      try { fd = openSync(lock, "wx"); } catch (/** @type {any} */ e) {
        if (i >= 100) throw fault("The list of devices is in use. Try again.", 503, "busy");
        let age = 0; try { age = Date.now() - statSync(lock).mtimeMs; } catch { /* gone again */ }
        if (age > 5000) rmSync(lock, { force: true }); else Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10);
      }
    }
    try { read(); const v = work(); return v; } finally { closeSync(fd); rmSync(lock, { force: true }); }
  };
  const live = (d) => now() - Math.max(d.seen || 0, d.created || 0) < DEVICE_DAYS * DAY;
  return {
    /** Where this studio is reached from outside, or null while it is off. */
    on: (port) => read().on[String(port)] || null,
    setOn(port, where) { change(() => { if (where) data.on[String(port)] = where; else delete data.on[String(port)]; write(); }); },
    /** The devices, without their hashes. `here`: the one that asks. */
    list: (here = "") => read().devices.filter(live).map(({ id, name, login, created, seen }) => ({ id, name, login: login || "", created, seen, here: id === here })),
    /** A new code; the one before it stops working. */
    newCode() {
      const text = Array.from({ length: 8 }, () => LETTERS[randomInt(LETTERS.length)]).join("");
      code = { hash: hash(text), until: now() + CODE_MINUTES * 60e3, wrong: new Map(), all: 0 };
      return { code: `${text.slice(0, 4)}-${text.slice(4)}`, until: code.until };
    },
    dropCode() { code = null; },
    /** Pair a device: {code, name, login} -> {id, cookie}. Ten different wrong codes shut out who sent them (Tailscale says who), a hundred end the code itself. */
    enter({ code: tried, name = "", login = "" }) {
      const h = hash(cleanCode(tried));
      if (!code || code.until <= now()) { code = null; throw fault("There is no code open. On the studio's own computer, press Add a device.", 401, "no_code"); }
      if (!same(h, code.hash)) {
        const mine = code.wrong.get(login) || new Set(); code.wrong.set(login, mine);
        if (!mine.has(h)) { mine.add(h); code.all++; }
        if (code.all >= CODE_TRIES_ALL) code = null;
        throw fault(code && mine.size < CODE_TRIES ? "That is not the code. Look at it again." : "Too many wrong codes, so the code was closed. On the studio's own computer, press Add a device for a new one.", 401, code && mine.size < CODE_TRIES ? "wrong_code" : "no_code");
      }
      if ((code.wrong.get(login)?.size || 0) >= CODE_TRIES) throw fault("Too many wrong codes. On the studio's own computer, press Add a device for a new one.", 401, "no_code");
      const id = randomBytes(9).toString("base64url"), secret = randomBytes(32).toString("base64url");
      change(() => {
        data.devices = data.devices.filter(live).slice(-(MAX_DEVICES - 1));
        data.devices.push({ id, name: cleanName(name) || "Browser", login: cleanName(login), hash: hash(secret), created: now(), seen: now() });
        write();
      });
      code = null;
      return { id, cookie: `${DEVICE_COOKIE}=${id}.${secret}; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=${DEVICE_DAYS * 86400}` };
    },
    /** The device a request comes from, or null. Its last visit is noted at most once an hour. */
    who(headers = {}) {
      const m = new RegExp(`(?:^|;\\s*)${DEVICE_COOKIE}=([A-Za-z0-9_-]{12})\\.([A-Za-z0-9_-]{43})(?:;|$)`).exec(headers.cookie || "");
      if (!m) return null;
      const d = read().devices.find((x) => x.id === m[1]);
      if (!d || !live(d) || !same(hash(m[2]), d.hash)) return null;
      if (now() - (d.seen || 0) > 3600e3) { try { change(() => { const x = data.devices.find((y) => y.id === d.id); if (x) { x.seen = now(); write(); } }); } catch { /* the visit still counts */ } }
      return d;
    },
    forget: (id) => change(() => { const n = data.devices.length; data.devices = data.devices.filter((d) => d.id !== id); if (data.devices.length !== n) write(); return n !== data.devices.length; }),
  };
}
/** What signs a device out: the same cookie, already over. */
export const noDevice = `${DEVICE_COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=0`;

/** Did a proxy pass this request on? The studio's own port has no lock, so what a tunnel hands to it is refused there:
 *  a visitor could write "Host: 127.0.0.1:4317" and look like the owner's own browser. */
export const passedOn = (headers = {}) => ["x-forwarded-for", "x-forwarded-host", "x-forwarded-proto", "forwarded", "via", "x-real-ip", "cf-connecting-ip", "tailscale-user-login"].some((k) => headers[k] !== undefined);

/* ---------- Tailscale ---------- */
const APPS = { win32: ["C:\\Program Files\\Tailscale\\tailscale.exe"], darwin: ["/Applications/Tailscale.app/Contents/MacOS/Tailscale", "/opt/homebrew/bin/tailscale", "/usr/local/bin/tailscale"], linux: ["/usr/bin/tailscale", "/usr/local/bin/tailscale"] };
/** Run the Tailscale command: {code, out}. TAILSCALE_BE_CLI: on a Mac the same file is also the app, and would open its window. It never throws, and it never waits for an answer from a person. */
export const runTailscale = (args, ms = 20_000) => new Promise((ok) => {
  const app = (APPS[process.platform] || []).find((p) => existsSync(p)) || "tailscale";
  const child = execFile(app, args, { timeout: ms, windowsHide: true, maxBuffer: 8e6, env: { ...process.env, TAILSCALE_BE_CLI: "1" } }, (err, out, bad) => ok({ code: err ? (/** @type {any} */ (err).code === "ENOENT" ? "missing" : 1) : 0, out: String(out || ""), err: String(bad || "") }));
  child.stdin?.end();
});
/** Quantum-safe key exchange came with Tailscale 1.106 (2 Dec 2026), and works when both ends have it. */
export const quantumSafe = (version = "") => { const [a, b] = String(version).split(".").map(Number); return a > 1 || (a === 1 && b >= 106); };

export function tailscale(run = runTailscale) {
  const json = async (args) => { const r = await run(args); if (r.code === "missing") return { missing: true }; try { return JSON.parse(r.out || "{}"); } catch { return { failed: r.err || r.out }; } };
  return {
    /** {state: "missing" | "signin" | "https" | "ready", name, version, quantum}: what is still to do, one thing at a time. */
    async look() {
      const s = await json(["status", "--json", "--peers=false"]);
      if (s.missing) return { state: "missing" };
      const version = String(s.Version || "").split("-")[0], base = { version, quantum: quantumSafe(version) };
      if (s.BackendState !== "Running" || !s.Self?.DNSName) return { ...base, state: "signin" };
      return { ...base, state: s.CertDomains?.length ? "ready" : "https", name: String(s.Self.DNSName).replace(/\.$/, "") };
    },
    /** Hand https://<name>[:port] to the door. A way in that something else already uses is left alone. */
    async open(name, door) {
      const now = await json(["serve", "status", "--json"]), web = now.Web || {}, target = `http://127.0.0.1:${door}`;
      const uses = (p) => web[`${name}:${p}`]?.Handlers, mine = (p) => uses(p) && Object.values(uses(p)).every((h) => h?.Proxy === target);
      const port = [443, 8443, 8444, 10443].find((p) => mine(p) || (!uses(p) && !now.TCP?.[p]));
      if (!port) throw fault("Every way in that the studio may use is taken by other programs (tailscale serve status shows them).", 409, "ports_taken");
      if (now.AllowFunnel?.[`${name}:${port}`]) throw fault(`Port ${port} is open to the whole internet (Tailscale Funnel). Close that first: tailscale funnel reset`, 409, "funnel");
      const r = await run(["serve", "--bg", "--yes", `--https=${port}`, target], 45_000);
      if (r.code !== 0) {
        const said = `${r.err}\n${r.out}`, link = /https:\/\/login\.tailscale\.com\/\S+/.exec(said)?.[0];
        if (link) throw Object.assign(fault("Tailscale asks you to allow this once. Open the link, press Enable, then turn it on again.", 409, "allow"), { link });
        if (/denied|operator|permission/i.test(said)) throw fault("Tailscale wants an administrator for this. Run once: sudo tailscale set --operator=$USER", 409, "operator");
        throw fault(`Tailscale could not open the way in: ${said.trim().split("\n").pop()?.slice(0, 200) || "no answer"}`, 502, "tailscale");
      }
      return { https: port, url: `https://${name}${port === 443 ? "" : `:${port}`}` };
    },
    /** Close exactly the way in that open() made. */
    async close(https) { return (await run(["serve", `--https=${Number(https)}`, "off"])).code === 0; },
  };
}

/** What a device that is not paired sees: one box for the code. A link from the QR code carries it after #, which no
 *  server or proxy ever gets to see. */
export function signInPage(nonce) {
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Lazycow Studio</title>
<style>@font-face{font-family:Dela;src:url(/fonts/DelaGothicOne-Regular.ttf)}*{box-sizing:border-box}body{margin:0;min-height:100dvh;display:grid;place-items:center;background:#ffd23f;color:#111;font:17px/1.5 system-ui,"Hiragino Sans","Yu Gothic UI",sans-serif}main{width:min(420px,100%);padding:28px 22px}
svg{width:76px;height:76px}h1{font:400 34px/1.1 system-ui;font-weight:900;margin:14px 0 6px}p{margin:0 0 18px}input{width:100%;padding:14px 12px;border:0;border-radius:3px;background:#fff;color:#111;font:700 26px/1 ui-monospace,Consolas,monospace;letter-spacing:.12em;text-align:center;text-transform:uppercase}input:focus-visible,button:focus-visible{outline:3px solid #111;outline-offset:3px}
button{width:100%;margin-top:8px;padding:16px;border:0;border-radius:3px;background:#111;color:#fff;font:800 18px system-ui;cursor:pointer}button:disabled{opacity:.6}#say{min-height:1.5em;margin:14px 0 0;font-weight:700}</style></head>
<body><main><img src="/favicon.svg" width="76" height="76" alt=""><h1 id="t">Add this device</h1><p id="s">Type the code from the studio's computer: Settings › Anywhere › Add a device.</p>
<form id="f"><input id="c" aria-labelledby="t" autocomplete="one-time-code" autocapitalize="characters" spellcheck="false" maxlength="9" placeholder="ABCD-2345" required><button id="b">Open the studio</button></form><p id="say" role="alert"></p></main>
<script nonce="${nonce}">(() => {
const $ = (x) => document.getElementById(x), ja = (navigator.language || "").startsWith("ja");
if (ja) { document.documentElement.lang = "ja"; $("t").textContent = "この端末を追加"; $("s").textContent = "スタジオのパソコンに出ているコードを入れてください（設定 › どこでも › 端末を追加）。"; $("b").textContent = "スタジオを開く"; }
const no = { no_code: "コードの期限が切れています。パソコンで「端末を追加」を押してください。", wrong_code: "コードが違います。もう一度確認してください。" };
const go = async () => { $("b").disabled = true; $("say").textContent = "";
  try { const r = await fetch("/api/anywhere/enter", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ code: $("c").value }) });
    if (r.ok) return location.replace("/"); const e = await r.json().catch(() => ({})); $("say").textContent = (ja && no[e.code]) || e.error || "The studio did not answer."; }
  catch { $("say").textContent = ja ? "スタジオにつながりません。パソコンとTailscaleがオンか確認してください。" : "No answer. Is the computer on, and Tailscale on here?"; }
  $("b").disabled = false; $("c").select(); };
$("f").addEventListener("submit", (e) => { e.preventDefault(); go(); });
const from = /^#add=([0-9A-Za-z-]{8,9})$/.exec(location.hash); if (from) { history.replaceState(null, "", "/"); $("c").value = from[1]; go(); } else $("c").focus();
})();</script></body></html>`;
}

/** Where the devices are kept: beside the list of projects, in the person's own folder. */
export const doorFile = (home) => join(home, "anywhere.json");
