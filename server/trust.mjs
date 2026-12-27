/**
 * FILE: server/trust.mjs
 * PURPOSE: Who may talk to the studio, and with what. The loopback Host rule, the same-origin rule for writes,
 *          no cross-site reads or GET side effects from another site's page, bounded JSON bodies, slugs and
 *          network ids that can never become a command-line option, byte ranges, the folder allow-list and the
 *          approval gate every posting route shares.
 * DEPENDENCIES: node:crypto, node:path
 * USAGE: import { refusal, trustRules, readJson, isSlug, ... } from "./trust.mjs" (server/review.mjs).
 * NOTES: Pure functions, so test/trust.test.mjs checks each rule without starting the server.
 */
import { createHash, timingSafeEqual } from "node:crypto";
import { chmodSync, existsSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";

/* A slug or network id goes on Python's command line (`studio reels --build <slug>`, `studio publish <slug> <net>`).
   It must never start with "-", or argparse reads it as an option (`--due`, `--force`, `-h`). */
export const SLUG_RX = /^[a-z0-9][a-z0-9-]*$/;
export const NET_RX = /^[a-z][a-z-]*$/;
export const isSlug = (s) => typeof s === "string" && s.length <= 120 && SLUG_RX.test(s);

/**
 * The Host and Origin patterns for this port, and the API token when the owner set one (STUDIO_API_TOKEN).
 * `extra` (STUDIO_ALLOWED_HOSTS, server mode) adds names the studio may also be reached by, each exactly as the browser
 * sends it in Host: `studio.example.ts.net` behind an HTTPS proxy, or `192.168.1.20:4317` on a LAN. Its Origin may be
 * http or https. `*` takes any Host, and only with a token (serverMode refuses to start otherwise).
 */
export function trustRules(port, token = "", extra = []) {
  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const names = extra.filter((h) => h && h !== "*").map(esc);
  const any = extra.includes("*");
  const loop = `(127\\.0\\.0\\.1|localhost|\\[::1\\]):${port}`;
  const more = names.length ? `|${names.join("|")}` : "";
  return {
    host: any ? /^[^\s/@]+$/ : new RegExp(`^(${loop}${more})$`, "i"),
    any,
    origin: any ? /^https?:\/\/[^\s/@]+$/i : new RegExp(`^(http://${loop}${names.length ? `|https?://(${names.join("|")})` : ""})$`, "i"),
    token: String(token || ""),
  };
}

const LOOPBACK = new Set(["127.0.0.1", "::1", "localhost"]);
/** Shortest STUDIO_API_TOKEN accepted for server mode: 24 random characters (`openssl rand -hex 16` gives 32). */
export const MIN_TOKEN = 24;
/**
 * Server mode, read once at start from STUDIO_HOST (bind address, default 127.0.0.1) and STUDIO_ALLOWED_HOSTS
 * (comma-separated). Off by default: one person on their own computer, loopback only, as before. A bind address other
 * than loopback, or any allowed host, needs STUDIO_API_TOKEN of MIN_TOKEN characters or more; without one the studio
 * refuses to start (`error`) instead of opening its API to the network. Returns {bind, extra, remote, error}.
 */
export function serverMode(env = {}, token = "") {
  const bind = String(env.STUDIO_HOST || "127.0.0.1").trim() || "127.0.0.1";
  const extra = String(env.STUDIO_ALLOWED_HOSTS || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const remote = !LOOPBACK.has(bind) || extra.length > 0;
  let error = null;
  if (remote && String(token || "").length < MIN_TOKEN) {
    error = `STUDIO_HOST=${bind}${extra.length ? ` and STUDIO_ALLOWED_HOSTS=${extra.join(",")}` : ""} open the studio beyond this computer, so `
      + `STUDIO_API_TOKEN must be set to at least ${MIN_TOKEN} random characters (for example: openssl rand -hex 16). Not starting.`;
  } else if (remote && !LOOPBACK.has(bind) && !extra.length) {
    error = `STUDIO_HOST=${bind} listens beyond this computer, but STUDIO_ALLOWED_HOSTS is empty, so every browser would be refused. `
      + "Set it to the name you open the studio by (for example studio.example.ts.net or 192.168.1.20:4317), or * to accept any. Not starting.";
  }
  return { bind, extra, remote, error };
}

/* The optional API token. Off by default: one person on their own computer. With STUDIO_API_TOKEN set, every request
   carries it, so another program (or another user of a shared computer) cannot drive the studio just by knowing its
   port: a program sends "Authorization: Bearer <token>"; the browser gets it once from /?token=<token> (the address the
   studio prints when it starts), which sets the TOKEN_COOKIE cookie. Origin and Sec-Fetch headers are no proof here:
   any local program can send them. /api/health stays open (without the token it says only that the studio runs;
   review.mjs healthFor). /share/<id> links
   are answered before these rules (server/review.mjs): each id is 192 random bits and expires after 15 minutes. */
export const TOKEN_COOKIE = "lazycow_token";
const same = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && timingSafeEqual(x, y); };
export function tokenOk(headers, token) {
  if (!token) return true;
  const bearer = /^Bearer\s+(\S+)$/i.exec(headers.authorization || "")?.[1] || "";
  let cookie = new RegExp(`(?:^|;\\s*)${TOKEN_COOKIE}=([^;]+)`).exec(headers.cookie || "")?.[1] || "";
  try { cookie = decodeURIComponent(cookie); } catch { cookie = ""; }
  return (bearer !== "" && same(bearer, token)) || (cookie !== "" && same(cookie, token));
}
const OPEN_WITHOUT_TOKEN = /^\/api\/health(\?|$)/;

/* ---------- Wrong tokens, the cookie, and who asked (docs/self-host.md, 0.24.1) ---------- */

/* X-Forwarded-For and X-Forwarded-Proto are written by whoever sends the request, and believing them would let a
   guesser pick the address that gets paused or banned. So they are believed only with STUDIO_TRUST_PROXY=1 and only
   from a proxy next to the studio: a TCP peer on loopback or a private network (Docker, LAN), see proxyPeer(). Without
   it, behind a proxy (or Docker's port mapping) every visitor has the proxy's address. */

/** Is the TCP peer on loopback or a private network (where a reverse proxy in front of the studio lives)?
 *  10/8, 172.16/12, 192.168/16, 127/8, ::1, fc00::/7, and those written as IPv4-in-IPv6. */
export function proxyPeer(req) {
  const ip = String(req?.socket?.remoteAddress || "").replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "").toLowerCase();
  const v4 = ip.match(/^(\d+)\.(\d+)\.\d+\.\d+$/);
  if (v4) {
    const [a, b] = [Number(v4[1]), Number(v4[2])];
    return a === 10 || a === 127 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168);
  }
  return ip === "::1" || /^f[cd][0-9a-f]{2}:/.test(ip);
}

/** The address a request came from, safe to put in a log line: the TCP peer, or with trustProxy the address the
 *  nearest proxy added last to X-Forwarded-For. IPv4 in IPv6 (::ffff:1.2.3.4) is written as IPv4. */
export function clientIp(req, trustProxy = false) {
  let ip = String(req?.socket?.remoteAddress || "");
  if (trustProxy) {
    const fwd = String(req?.headers?.["x-forwarded-for"] || "").split(",").map((s) => s.trim()).filter(Boolean).pop();
    if (fwd) ip = fwd;
  }
  ip = ip.replace(/^::ffff:(?=\d+\.\d+\.\d+\.\d+$)/i, "");
  return /^[0-9a-fA-F:.]{2,45}$/.test(ip) ? ip : "unknown";
}

/** Did the request come over HTTPS? A TLS socket, or X-Forwarded-Proto: https from a trusted proxy. */
export function overHttps(req, trustProxy = false) {
  if (req?.socket?.encrypted) return true;
  return trustProxy && String(req?.headers?.["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase() === "https";
}

/** How long the browser keeps the token after /?token=…: 30 days, then it opens that address again. */
export const COOKIE_DAYS = 30;
/** The Set-Cookie value that keeps the token in the browser; Secure when the request came over HTTPS. */
export function tokenCookie(token, secure = false) {
  return `${TOKEN_COOKIE}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_DAYS * 86400}${secure ? "; Secure" : ""}`;
}

/**
 * Which token a request presents (Authorization, the cookie, or ?token=) and whether it is right.
 * Returns {state: "none"} (nothing presented, or no token set), {state: "ok"} (one of them is the token), or
 * {state: "wrong", key} where key is a short hash of the wrong values: the limiter counts each wrong value once, so
 * a browser that still holds an old cookie after the token changed is one failure, not one per request. The key is
 * never logged, and the token never is.
 */
export function tokenAttempt(headers = {}, query = "", token = "") {
  if (!token) return { state: "none" };
  const auth = String(headers.authorization || "");
  const rawCookie = new RegExp(`(?:^|;\\s*)${TOKEN_COOKIE}=([^;]+)`).exec(headers.cookie || "")?.[1] || "";
  const q = String(query || "");
  if (!auth && !rawCookie && !q) return { state: "none" };
  if (tokenOk(headers, token) || (q !== "" && same(q, token))) return { state: "ok" };
  const key = createHash("sha256").update(`${auth}\n${rawCookie}\n${q}`).digest("hex").slice(0, 16);
  return { state: "wrong", key };
}

/** Wrong tokens allowed per address in one window before it is paused (answered 429 without looking at the token). */
export const AUTH_LIMIT = { tries: 10, windowMs: 10 * 60e3, maxIps: 10_000 };

/**
 * A per-address count of wrong tokens. The window starts at an address's first failure; after `tries` different wrong
 * values inside it, wait() gives the seconds left until the window ends. Another address's success or failure changes
 * nothing here. At most `maxIps` addresses are kept: expired ones go first, then the oldest.
 */
export function authLimiter({ tries, windowMs, maxIps } = AUTH_LIMIT) {
  const seen = new Map();  // ip -> { since, keys: Set }
  const live = (ip, now) => {
    const e = seen.get(ip);
    if (e && now - e.since >= windowMs) { seen.delete(ip); return null; }
    return e || null;
  };
  const prune = (now) => {
    for (const [ip, e] of seen) if (now - e.since >= windowMs) seen.delete(ip);
    for (const ip of seen.keys()) { if (seen.size < maxIps) break; seen.delete(ip); }
  };
  return {
    /** Seconds until this address may try again; 0 when it may now. */
    wait(ip, now = Date.now()) {
      const e = live(ip, now);
      return e && e.keys.size >= tries ? Math.max(1, Math.ceil((e.since + windowMs - now) / 1000)) : 0;
    },
    /** Count a wrong token. True when this wrong value is new for this address in this window (log it). */
    fail(ip, key, now = Date.now()) {
      let e = live(ip, now);
      if (!e) {
        if (seen.size >= maxIps) prune(now);
        e = { since: now, keys: new Set() };
        seen.set(ip, e);
      }
      if (e.keys.has(key)) return false;
      if (e.keys.size < tries) e.keys.add(key);
      return true;
    },
    size: () => seen.size,
  };
}

/** One line per wrong token, for fail2ban or CrowdSec. Never the token: the URL path only (no query), at most 200 characters. */
export function authFailLine(ip, method, path, now = new Date()) {
  const p = String(path || "/").replace(/[^\x21-\x7e]/g, "?").slice(0, 200);
  const m = String(method || "").replace(/[^A-Za-z]/g, "").slice(0, 10) || "?";
  return `${now.toISOString()} lazycow auth failed ip=${ip} method=${m} path=${p}`;
}

/**
 * Why a request may not go on, or null when it may.
 * - Host must be loopback with this port (a DNS-rebinding page sends its own name).
 * - GET/HEAD: another site may link to the studio's page or send a person back to it (a whole tab going to `/` or to
 *   /oauth/<network>), but it may not load, fetch or frame any other studio address: those GETs start Python and
 *   ffmpeg, start or cancel a sign-in, or open a stream. Browsers say so in Sec-Fetch-Site, -Mode and -Dest.
 * - Every other method: Origin, when sent, must be the studio's own; with no Origin, Sec-Fetch-Site (sent by every
 *   current browser) must be same-origin. A request with neither is a local program (curl, a script), let through.
 *   With STUDIO_ALLOWED_HOSTS=* any name is taken, so there the page must come from the very address it calls: another
 *   service on the same machine (another port) is another site.
 * - With an API token set (trustRules(port, token)), every request but /api/health must carry it (tokenOk): "token".
 */
export function refusal(req, rules) {
  if (!rules.host.test(req.headers.host || "")) return "host";
  if (rules.token && !OPEN_WITHOUT_TOKEN.test(req.url || "") && !tokenOk(req.headers, rules.token)) return "token";
  return foreign(req, rules);
}
const PAGES = /^\/(oauth\/[a-z-]+|api\/?)?(\?|$)/;
/** The part of refusal() that is about who sent it, not about the token: "origin", "cross-site" or null. Asked before a
 *  wrong token is counted, so a page on another site cannot use up the owner's tries. */
export function foreign({ method, headers, url = "" }, rules) {
  const site = headers["sec-fetch-site"];
  if (method === "GET" || method === "HEAD") {
    if (site !== "cross-site" && site !== "same-site") return null;
    const wholeTab = headers["sec-fetch-mode"] === "navigate" && (headers["sec-fetch-dest"] || "document") === "document";
    return wholeTab && PAGES.test(url) ? null : "cross-site";
  }
  const origin = headers.origin;
  if (origin) {
    if (!rules.origin.test(origin)) return "origin";
    if (!rules.any) return null;
    // Browsers send Sec-Fetch-Site over HTTPS (and on localhost); over plain HTTP the Origin has to name this address.
    return (site ? site === "same-origin" : origin.replace(/^https?:\/\//i, "").toLowerCase() === String(headers.host || "").toLowerCase()) ? null : "origin";
  }
  return site && site !== "same-origin" ? "cross-site" : null;
}

/** Default cap on a JSON body: a reel project or a 2 MB CSV fits many times over; a runaway upload does not. */
export const BODY_LIMIT = 8 * 1024 * 1024;

/**
 * The request body as a JSON object. An empty body, or JSON that is not an object (null, a list, a number), is {}.
 * A body that is not JSON rejects with status 400: read as {}, a cut-off request to /api/autopilot meant "every theme"
 * (22 Dec 2026). Over `limit` bytes rejects with status 413 and stops reading.
 */
export function readJson(req, limit = BODY_LIMIT) {
  return new Promise((ok, fail) => {
    const declared = Number(req.headers?.["content-length"] || 0);
    const tooBig = () => Object.assign(new Error(`The request is too large (over ${Math.round(limit / 1024 / 1024)} MB).`), { status: 413 });
    if (declared > limit) { req.resume?.(); return fail(tooBig()); }
    const chunks = [];
    let size = 0, over = false;
    req.on("data", (c) => {
      if (over) return;
      size += c.length;
      if (size > limit) { over = true; chunks.length = 0; return fail(tooBig()); }
      chunks.push(c);
    });
    req.on("end", () => {
      if (over) return;
      let v = null;
      try { v = JSON.parse(Buffer.concat(chunks).toString("utf8").trim() || "{}"); }
      catch { return fail(Object.assign(new Error("The request body is not valid JSON."), { status: 400, code: "bad_json" })); }
      ok(v && typeof v === "object" && !Array.isArray(v) ? v : {});
    });
    req.on("error", (e) => { if (!over) fail(e); });
  });
}

/**
 * A video's record with its own files where they are now. A project that was moved, restored or merged can name them
 * by their name only, or by the folder they were made in; the page would then ask for a file "outside studio folders"
 * and show a player that never starts (22 Dec 2026). The record on disk stays as it is.
 */
export function ownFiles(record, folder) {
  const here = (p) => {
    if (typeof p !== "string" || !p || dirname(p) === folder) return p;
    const near = join(folder, p.split(/[\\/]/).pop());
    return existsSync(near) ? near : p;
  };
  if (record?.outputs) for (const k of Object.keys(record.outputs)) record.outputs[k] = here(record.outputs[k]);
  if (record?.audio?.wave) record.audio.wave = here(record.audio.wave);
  return record;
}
/**
 * A Range header against a file of `size` bytes: null (no usable range: send the whole file),
 * {start, end} (inclusive), or "unsatisfiable" (answer 416). Handles "bytes=a-b", "bytes=a-" and "bytes=-n".
 */
export function parseRange(header, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(header || "").trim());
  if (!m || (!m[1] && !m[2]) || size <= 0) return null;
  let start, end;
  if (!m[1]) {  // the last n bytes
    const n = Number(m[2]);
    if (n === 0) return "unsatisfiable";
    start = Math.max(0, size - n); end = size - 1;
  } else {
    start = Number(m[1]);
    end = m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
  }
  if (!Number.isSafeInteger(start) || start >= size || start > end) return "unsatisfiable";
  return { start, end };
}

/* A path's spelling for comparing folders: resolved, and folded to lower case only where the file system ignores case
   (Windows, macOS). On Linux /data/RENDERS is another folder than /data/renders, so folding there would let a
   differently-cased sibling through the allow-list. Roots must be made with the same function. */
const FOLD = process.platform === "win32" || process.platform === "darwin";
export const pathKey = (p) => (FOLD ? resolve(p).toLowerCase() : resolve(p));
/** Is `path` one of the roots or inside one? Roots are made with pathKey. */
export function insideRoots(path, roots) {
  if (typeof path !== "string" || !path || path.includes("\0")) return false;
  const key = pathKey(path);
  return roots.some((root) => key === root || key.startsWith(root + sep));
}

/**
 * The approval gate (same words as py/studio/publish.py assert_approved and helper.mjs scheduleRefusal).
 * rows: the review list (`studio review-list`); drafts are stored as "story-<slug>", older ones under the bare slug.
 * Returns null when the reel is approved, else the plain reason.
 */
export function approvalRefusal(rows, slug) {
  const bare = String(slug || "").replace(/^story-/, "");
  const list = Array.isArray(rows) ? rows : [];
  const row = list.find((r) => r?.slug === `story-${bare}`) || list.find((r) => r?.slug === bare);
  if (!row) return `There is no review record for ${bare}, so it cannot be confirmed as approved. Only approved reels are posted.`;
  if (row.status !== "approved") return `${bare} is "${row.status}", not approved. Approve it in the studio first; only approved reels are posted.`;
  return null;
}

/**
 * The words-and-picture gate (30 Nov 2026: an outside review found 19 booked reels with words over the wrong picture,
 * caught by the AI review only after booking). review: DATA/ai/reviews/<slug>.json; stamp: "<size>-<mtime s>" of the
 * reel's 9x16 render now (py/studio/ai.py stamps a review the same way). A review of an older render does not count.
 * checked: the person ticked "I checked the words" in Review. searched: a re-cut already searched the footage for these
 * captions and found no clearly better shot (py/studio/versions.py _searched), so a re-cut is not offered again.
 * Returns null, or the plain reason with the first mismatch.
 */
export function wordsRefusal(review, stamp, checked = false, searched = false) {
  const list = Array.isArray(review?.mismatches) ? review.mismatches : [];
  if (checked || !list.length || (stamp && review?.stamp && review.stamp !== stamp)) return null;
  const m = list[0] || {}, at = Number.isFinite(m.at) ? `${Math.floor(Math.round(m.at) / 60)}:${String(Math.round(m.at) % 60).padStart(2, "0")}` : "";
  const line = String(m.line || "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `The AI review found words over the wrong picture${at ? ` at ${at}` : ""}${line ? ` ("${line}")` : ""}${m.why ? `: ${String(m.why).slice(0, 160).replace(/[.。\s]+$/, "")}` : ""}`
    + `${list.length > 1 ? ` (${list.length} places)` : ""}. `
    + (searched ? `A re-cut found no clearly better shot in your footage: watch it and approve with "I checked the words", or reject it.`
      : `Re-cut it in Review › Better versions, choose another picture for that shot in Make › To review, or watch it and approve with "I checked the words".`);
}

/**
 * Whether a reel's AI review should run again after a new render (7 Dec 2026: new words drawn for fire-1207-2 and
 * re-rendered kept the review of the old words, and Approve let the unchecked words through, since a review of an
 * earlier render does not hold approval). True when the review is of another render (its stamp) and either it found
 * words over the wrong picture or the words on screen are no longer the ones it read (`words`, py/studio/ai.py
 * words_key). A sound-only re-render with the same words and a clean review is not reviewed (and paid for) again.
 */
export function reviewIsStale(review, stamp, wordsKey = "") {
  if (!review || !stamp || !review.stamp || review.stamp === stamp) return false;
  const found = Array.isArray(review.mismatches) && review.mismatches.length > 0;
  return found || Boolean(review.words && wordsKey && review.words !== wordsKey);
}

/** The words_key of py/studio/ai.py for a project: sha1 of its headline and lines (Japanese), 12 hex characters. */
export function wordsKeyOf(project, sha1) {
  const text = (project?.beats || []).filter((b) => b && (b.kind === "hook" || b.kind === "line")).map((b) => b.ja || "").join(String.fromCharCode(10));
  return sha1(text).slice(0, 12);
}

/**
 * The same finding from a review of an earlier render (2 Dec 2026: blurring faces re-rendered lookup-1129-take, and its
 * "bring a torch" over indoor cooking stopped showing anywhere). It does not hold approval (the reel may have changed);
 * Review shows it as worth a look. Returns null, or one plain sentence.
 */
export function staleWordsNote(review, stamp) {
  const list = Array.isArray(review?.mismatches) ? review.mismatches : [];
  if (!list.length || !stamp || !review?.stamp || review.stamp === stamp) return null;
  const line = String(list[0]?.line || "").replace(/\s+/g, " ").trim().slice(0, 80);
  return `Before the last render, the AI review found words over the wrong picture${line ? ` ("${line}")` : ""}`
    + `${list[0]?.why ? `: ${String(list[0].why).slice(0, 160).replace(/[.。\s]+$/, "")}` : ""}. Watch it, or ask the AI reviewer again.`;
}

/** The review queue's one-tap reasons for sending a reel back (py/studio/review_actions.py REASONS). */
export const REJECT_REASONS = ["weak-hook", "wrong-clip", "repeats", "wrong-words"];  // 30 Nov 2026: wrong-words added
/**
 * A rejection's options for `studio reject`: --reason only when it is one of REJECT_REASONS, --look only when it is a
 * plain look id (letters, digits, dashes). Anything else is left out, so a page can never pass its own option.
 */
export function rejectOptions(payload = {}) {
  const out = [];
  if (REJECT_REASONS.includes(payload?.reason)) out.push("--reason", payload.reason);
  const look = typeof payload?.look === "string" ? payload.look : "";
  if (/^[a-z0-9][a-z0-9-]{0,39}$/i.test(look)) out.push("--look", look);
  return out;
}

/** The files that hold keys, made readable by their owner only (macOS and Linux): run at every start, since an older
 *  version, or a person's own editor, wrote them for everybody. Windows keeps its own rules. Returns what it could not change. */
export function keepPrivate(/** @type {string} */ root, /** @type {string[]} */ dataFolders, chmod = chmodSync, platform = process.platform) {
  if (platform === "win32") return [];
  const files = [join(root, ".env"), join(root, ".env.local"), ...[...new Set(dataFolders)].flatMap((d) => [join(d, "visits.json"), join(d, "shortlinks.json")])];
  return files.filter((f) => {
    if (!existsSync(f)) return false;
    try { chmod(f, 0o600); return false; } catch { return true; }  // a read-only mount, or a disk without permissions
  });
}

/** A folder or file on another computer, however its slashes are written (\\host\share, //host/share, \/host, and
 *  Windows' own long form \??\UNC\host\share, also after /./, which Python takes away). Only looking at one makes Windows sign in to that host with the owner's account, so no route takes one: a network folder
 *  is used by giving it a drive letter (or a mount point) first. */
export const onNetwork = (p) => typeof p === "string" && (/^\s*[\\/](?:\.*[\\/]|\?\?[\\/])/.test(p) || /^\s*file:(?!\/(?![\\/])|\/\/(localhost)?\/(?![\\/]))/i.test(p));
const PLACES = new Set(["path", "file", "files", "folder", "kitPath", "kitUrl", "template", "source", "recording", "dir", "out"]);
/** The request body, refused with 400 when one of its places is on another computer. */
export function localPlaces(b) {
  for (const [k, v] of Object.entries(b || {})) {
    if (PLACES.has(k) && (Array.isArray(v) ? v : [v]).some(onNetwork)) {
      throw Object.assign(new Error(`${k}: a folder or file on this computer. For a network folder, give it a drive letter or a mount point first.`), { status: 400, code: "bad_input" });
    }
  }
  return b;
}

/**
 * Does a reel from a shared project file name a path outside this computer's footage folder? A network share
 * (\\host\share or //host) makes Windows sign in to that host with the owner's account the moment the studio looks at
 * the file; a drive path, a rooted path or a ".." reads files the owner never chose (security review 13 Nov). Both
 * kinds of slash count: Windows reads a\..\..\b like a/../../b. Footage never travels in a project file, so an imported
 * reel keeps relative paths only.
 */
export function strayPath(reel) {
  let bad = false;
  JSON.stringify(reel ?? null, (key, v) => {
    if (typeof v !== "string") return v;
    if (/^\\\S*$/.test(v) || onNetwork(v)) bad = true;  // a network share, under any key
    if ((key === "src" || key === "path") && (/^[a-zA-Z]:|^[\\/]/.test(v) || /(^|[\\/])\.\.([\\/]|$)/.test(v))) bad = true;
    return v;
  });
  return bad;
}

const NUMBERS = new Set(["bpm", "start", "picked", "sec", "startSec", "endSec", "durationSec", "gain", "seed", "variety", "coverAt", "x", "y", "scale", "speed"]);
/**
 * A reel from someone else's project file, with only the kinds of values the studio itself writes: numbers are numbers,
 * a line is a headline, a line or the end, and a name of a setting is a plain word. The page prints these, and a file
 * from a stranger once ran a script through them (security review 24 Dec 2026). Texts stay as they are: the page
 * escapes those. A number is judged by its place: posts.x is the text for X, not a position (24 Dec 2026: an import
 * dropped it). What the studio's AI tools made for a reel (a clip, a sound, a cut-out, a voice) is named by its full
 * path on the computer that made it, so it never travels, and another path under those names would be opened here.
 */
export function plainReel(reel) {
  const PLAIN = new Set(["kind", "theme", "season", "style", "made_by", "look", "typeKit", "palette", "motion", "ending", "grade", "variant", "textMode", "mood", "arc", "sound", "skin", "recipe", "network", "id"]);
  const MADE_HERE = new Set(["ai_clip", "ai_foley", "ai_behind"]);
  const walk = (v, key, texts = false) => {
    if (Array.isArray(v)) return v.map((x) => walk(x, key, texts));
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).filter(([k]) => /^[^<>"'&]{1,200}$/.test(k) && !MADE_HERE.has(k)).map(([k, x]) => [k, walk(x, k, texts || k === "posts")]).filter(([, x]) => x !== undefined));
    if (texts) return v;
    // A number that is none is left out: the studio then uses its own.
    if (NUMBERS.has(key) && v !== null && typeof v !== "boolean") return Number.isFinite(Number(v)) && v !== "" ? Number(v) : undefined;
    if (key === "file" && typeof v === "string" && /^\s*([a-zA-Z]:|[\\/])|(^|[\\/])\.\.([\\/]|$)/.test(v)) return undefined;
    if (PLAIN.has(key) && typeof v === "string" && /[<>"'&]/.test(v)) return "";
    return v;
  };
  const out = walk(reel, "");
  for (const k of ["beats", "shots", "layers", "tags"]) if (out[k] !== undefined && !Array.isArray(out[k])) out[k] = [];
  const thing = (v) => !!v && typeof v === "object" && !Array.isArray(v), word = (v) => (typeof v === "string" ? v : "");
  if (thing(out.voice) && Array.isArray(out.voice.lines)) out.voice.lines = out.voice.lines.filter(thing).map(({ file: _, ...line }) => line);
  for (const k of ["words", "made", "explainer", "trace", "voice", "posts"]) if (out[k] !== undefined && !thing(out[k])) delete out[k];
  if (out.title_ja !== undefined) out.title_ja = word(out.title_ja);
  if (out.beats) out.beats = out.beats.filter(thing).map((b) => ({ ...b, startSec: b.startSec ?? 0, endSec: b.endSec ?? (b.startSec ?? 0) + 1, ja: word(b.ja), kind: ["hook", "line", "end"].includes(b.kind) ? b.kind : "line" }));
  // A shot with no file or no length is none: one of them once stopped the whole list of reels.
  out.shots = (out.shots || []).filter((s) => thing(s) && typeof s.src === "string" && s.sec > 0);
  if (out.explainer && !(Array.isArray(out.explainer.scenes) && out.explainer.scenes.every(thing))) out.explainer.scenes = [];
  return out;
}

/** The words in someone else's project file. A line nobody approved here waits as a suggestion; a retired one stays so. */
export function plainLines(lines) {
  const text = (v, most) => (typeof v === "string" ? v.slice(0, most) : undefined);
  return (Array.isArray(lines) ? lines : []).slice(0, 5000).filter((l) => l && typeof l === "object" && typeof l.ja === "string").map((l) => {
    const months = Array.isArray(l.months) ? l.months.map(Number).filter((m) => Number.isInteger(m) && m >= 1 && m <= 12) : [];
    const out = { kind: l.kind === "hook" ? "hook" : "line", ja: text(l.ja, 400), en: text(l.en, 400) ?? "", status: l.status === "retired" ? "retired" : "suggested",
      source: text(l.source, 400) ?? "", why: text(l.why, 1000) ?? "", months: months.length ? months : null };
    if (typeof l.added === "string" && /^\d{4}-\d{2}-\d{2}/.test(l.added)) out.added = l.added.slice(0, 25);
    for (const k of ["id", "theme", "themes", "season"]) if (l[k] !== undefined && /^[\w\s,"[\]-]{0,400}$/.test(JSON.stringify(l[k]))) out[k] = l[k];
    return out;
  });
}
