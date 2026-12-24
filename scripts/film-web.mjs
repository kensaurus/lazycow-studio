/**
 * FILE: scripts/film-web.mjs
 * PURPOSE: A release kit from a web app's own address: opens the page at phone size and photographs its real screens.
 * OVERVIEW: One visit to one public page. Scrolls it once so everything has loaded, takes bars that float over it (menus,
 *           cookie notices) out of the picture without answering them, then photographs the top and the sections with the
 *           most to look at. Each section's own heading becomes the line in the video, so no words are guessed or read
 *           off a picture. Nothing is typed, pressed or signed in to.
 * DEPENDENCIES: playwright-core; the browser Remotion already installed (node_modules/.remotion).
 * USAGE: node scripts/film-web.mjs <https address> <empty folder>  ->  manifest.json and its pictures in that folder.
 *        Exit 3 with one plain sentence on stderr when the page gives nothing to film.
 * NOTES: The page is a stranger's code. It runs in a fresh profile, in the browser's sandbox (not on Linux, where many
 *        systems and Docker do not allow one: run the studio in its container there), and may only reach public https
 *        addresses. Everything the browser opens goes through a small proxy here (gate), which looks the name up,
 *        refuses anything on this computer or its network, and connects to the very address it checked. So a redirect,
 *        or a name that answers differently the second time, is refused too.
 */
import { lookup } from "node:dns/promises";
import { existsSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { BlockList, connect, isIP } from "node:net";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const SIZE = { width: 390, height: 844 }, MOST = 7;

const inside = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.0.0.0", 24], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]]) inside.addSubnet(net, bits, "ipv4");

/** Is this address on the open internet? Only global IPv6 (2000::/3) counts; an IPv4 one wrapped in IPv6 does not. */
export const isPublic = (ip) => (isIP(ip) === 4 ? !inside.check(ip, "ipv4") : isIP(ip) === 6 ? /^[23][0-9a-f]{3}:/i.test(ip) && !/^2002:/i.test(ip) : false);

const known = new Map();
/** A host's addresses, looked up once, or [] when it is unknown or any of them is not on the open internet. */
export function addressesOf(host, find = lookup) {
  if (isIP(host)) return Promise.resolve(isPublic(host) ? [host] : []);
  if (host === "localhost" || /\.(local|internal|localhost)$/.test(host)) return Promise.resolve([]);
  if (!known.has(host)) known.set(host, find(host, { all: true }).then((all) => (all.every((a) => isPublic(a.address)) ? all.map((a) => a.address) : []), () => []));
  return known.get(host);
}

/** The only way out for the browser: a proxy on this computer that opens https to public addresses and nothing else.
 *  Resolves with { url, refused, close }; refused counts what it turned away. */
export async function gate(find = lookup) {
  const open = new Set();
  const out = { url: "", refused: 0, close: () => { for (const s of open) s.destroy(); server.close(); } };
  const server = createServer((req, res) => { out.refused++; res.writeHead(403, { connection: "close" }).end("Only public https pages are opened."); });
  server.on("connection", (s) => { open.add(s); s.on("close", () => open.delete(s)); s.on("error", () => s.destroy()); });
  server.on("connect", async (req, client, head) => {
    client.on("error", () => client.destroy());
    const m = /^(\[[0-9a-f:.]+\]|[^:]+):(\d{1,5})$/i.exec(req.url || "");
    const [ip] = m ? await addressesOf(m[1].replace(/^\[|\]$/g, "").toLowerCase(), find) : [];
    if (!ip) { out.refused++; return client.end("HTTP/1.1 403 Forbidden\r\n\r\n"); }
    const far = connect({ host: ip, port: Number(m[2]), family: isIP(ip) }, () => { client.write("HTTP/1.1 200 Connection Established\r\n\r\n"); if (head.length) far.write(head); far.pipe(client).pipe(far); });
    open.add(far);
    far.on("close", () => { open.delete(far); client.destroy(); });
    far.on("error", () => client.destroy());
  });
  await new Promise((ok, no) => { server.once("error", no); server.listen(0, "127.0.0.1", ok); });
  out.url = `http://127.0.0.1:${server.address().port}`;
  return out;
}

export async function mayReach(link, find = lookup) {
  let u;
  try { u = new URL(link); } catch { return false; }
  if (u.protocol === "data:" || u.protocol === "blob:") return true;
  if (u.protocol !== "https:") return false;
  const host = u.hostname.replace(/^\[|\]$/g, "").toLowerCase();
  return (await addressesOf(host, find)).length > 0;
}

function browserFile() {
  const root = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "node_modules", ".remotion", "chrome-headless-shell");
  const walk = (dir) => {
    for (const e of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) {
      const full = path.join(dir, e.name);
      if (e.isDirectory()) { const hit = walk(full); if (hit) return hit; } else if (/^(chrome-)?headless[-_]shell(\.exe)?$/.test(e.name)) return full;
    }
    return "";
  };
  return walk(root);
}

/* Runs in the page: its name, words and icon, and where its sections are. */
function survey(tall) {
  const meta = (...names) => names.map((n) => document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content?.trim()).find(Boolean) || "";
  const clean = (t) => (t || "").trim().replace(/^\d{1,2}\s*\n\s*/, "").replace(/\s+/g, " ").trim(); // a step's number badge on a line of its own is not part of its words
  const seen = (el) => { const s = getComputedStyle(el), r = el.getBoundingClientRect(); return s.visibility !== "hidden" && s.display !== "none" && +s.opacity > 0.1 && r.width > 40 && r.height > 8; };
  const at = (el) => { const r = el.getBoundingClientRect(); return { top: r.top + window.__film.at(), bottom: r.bottom + window.__film.at(), area: r.width * r.height }; };
  const shows = [...document.querySelectorAll("img, video, canvas, svg, picture, pre, table, form, [role=img]")].filter(seen).map(at).filter((b) => b.area > 5000);
  const heads = [...document.querySelectorAll("h1, h2, h3")].filter(seen).map((el) => ({ ...at(el), text: clean(el.innerText), level: +el.tagName[1] })).filter((h) => h.text.length >= 4 && h.text.length <= 70);
  const sections = heads.map((h) => {
    const next = heads.find((x) => x.top > h.bottom + 40)?.top ?? window.__film.tall();
    const end = Math.min(h.bottom + tall, Math.max(next, h.bottom + tall * 0.5));
    return { ...h, room: next - h.bottom, much: shows.reduce((sum, b) => sum + (b.top < end && b.bottom > h.bottom ? Math.min(b.area, 200000) * Math.min(1, (Math.min(b.bottom, end) - Math.max(b.top, h.bottom)) / (b.bottom - b.top)) : 0), 0) };
  });
  const icons = [...document.querySelectorAll('link[rel~="apple-touch-icon"], link[rel~="icon"]')].map((l) => ({ href: l.href, size: parseInt(l.sizes?.value, 10) || (/apple/.test(l.rel) ? 180 : /svg/.test(l.type) ? 170 : 32) })).sort((a, b) => b.size - a.size);
  return {
    asks: Boolean(document.querySelector('input[type="password"]')),
    title: clean(document.title), site: meta("og:site_name", "application-name", "apple-mobile-web-app-title"), about: meta("description", "og:description"), theme: meta("theme-color"),
    h1: clean(document.querySelector("h1")?.innerText), lang: document.documentElement.lang || "", icon: icons[0]?.href || "", sections, height: window.__film.tall(),
  };
}

/** A long line, ended where a phrase does. */
export function short(text, most = 60) {
  if (text.length <= most) return text;
  const cut = text.slice(0, most + 1), at = Math.max(...[". ", ", ", "。", "、", "; "].map((m) => cut.lastIndexOf(m)));
  return (at > most * 0.4 ? cut.slice(0, at) : cut.includes(" ") ? cut.slice(0, cut.lastIndexOf(" ")) : text.slice(0, most)).trim();
}

/** The app's name and its line, from a page title such as "Name: what it does" or "What it does | Name". */
export function nameOf({ title, site, h1 }, host) {
  const parts = title.split(/\s+[-–—|·]\s+|:\s+/).map((x) => x.trim()).filter(Boolean);
  const own = host.replace(/^www\./, "").split(".")[0];
  const plain = (t) => t.toLowerCase().replace(/[^a-z0-9]/g, "");
  const name = site || parts.find((x) => plain(x) === plain(own)) || parts.toSorted((a, b) => a.length - b.length)[0] || own;
  const line = parts.filter((x) => x !== name && !plain(x).startsWith(plain(name) || "\0")).toSorted((a, b) => b.length - a.length)[0] || h1 || "";
  return { name: name.slice(0, 40), line: short(line) };
}

export async function film(link, out) {
  const { chromium } = await import("playwright-core");
  const stop = (said) => Object.assign(new Error(said), { plain: true });
  if (!(await mayReach(link))) throw stop("That address is not a public https page.");
  const exe = browserFile();
  if (!exe) throw stop("The studio's browser is not installed yet. Make one video first, or drop screenshots in.");
  const way = await gate();
  let browser;
  try {
    browser = await chromium.launch({ executablePath: exe, chromiumSandbox: process.platform !== "linux", proxy: { server: way.url, bypass: "<-loopback>" },
      args: ["--disable-quic", "--force-webrtc-ip-handling-policy=disable_non_proxied_udp"] });
    const ctx = await browser.newContext({ viewport: SIZE, deviceScaleFactor: 3, isMobile: true, hasTouch: true, reducedMotion: "reduce", serviceWorkers: "block", acceptDownloads: false, permissions: [] });
    await ctx.route("**/*", async (r) => ((await mayReach(r.request().url())) ? r.continue() : r.abort()));
    await ctx.routeWebSocket(/.*/, (ws) => ws.close());
    const page = await ctx.newPage();
    page.on("dialog", (d) => d.dismiss().catch(() => {}));
    let res;
    try { res = await page.goto(link, { waitUntil: "load", timeout: 25_000 }); } catch { throw stop("That page did not open in 25 seconds. Check the address, or drop screenshots in."); }
    if (!(await mayReach(page.url()))) throw stop("That page leads to an address that is not a public https page.");
    if (!res?.ok()) throw stop(`That page answered with ${res?.status() ?? "nothing"}. Check the address.`);
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    // A web app often scrolls a box inside a still page: then that box is what is scrolled.
    await page.evaluate(() => {
      const box = () => document.documentElement.scrollHeight > innerHeight + 200 ? null : [...document.querySelectorAll("body *")].filter((el) => el.scrollHeight > el.clientHeight + 300 && el.clientHeight > innerHeight * 0.5 && /auto|scroll/.test(getComputedStyle(el).overflowY)).sort((x, y) => y.scrollHeight - x.scrollHeight)[0];
      // Looked up each time: a page may draw itself again and leave the old box behind.
      const on = (f) => { const b = box(); if (b) b.style.setProperty("scroll-snap-type", "none", "important"); return f(b); };
      window.__film = { go: (y) => on((b) => (b || document.scrollingElement).scrollTo({ top: y, behavior: "instant" })), at: () => on((b) => (b ? b.scrollTop : scrollY)), tall: () => on((b) => (b || document.documentElement).scrollHeight) };
    });
    // Down the page once, so pictures that wait for the reader are there, then back up.
    await page.evaluate(async (tall) => {
      for (let y = 0; y < Math.min(window.__film.tall(), 14000); y += tall * 0.7) { window.__film.go(y); await new Promise((r) => setTimeout(r, 110)); }
      window.__film.go(0);
      await document.fonts?.ready;
    }, SIZE.height);
    await page.waitForLoadState("networkidle", { timeout: 4000 }).catch(() => {});
    const float = () => page.evaluate(() => { for (const el of document.querySelectorAll("body *")) { const s = getComputedStyle(el); if (s.position === "fixed" || (s.position === "sticky" && el.getBoundingClientRect().height < innerHeight * 0.5)) el.style.setProperty("visibility", "hidden", "important"); } });
    await float();
    const found = await page.evaluate(survey, SIZE.height);
    if (found.asks && found.sections.length < 3) throw stop("That address opens a sign-in page, so there is nothing to show. Paste the public page about the app, or drop screenshots in.");
    const { name, line } = nameOf(found, new URL(link).hostname);
    // The top, then the sections with the most to look at, in the page's order, none over another.
    const places = [{ y: 0, caption: found.h1.length <= 70 ? found.h1 : "" }];
    const good = found.sections.filter((s) => s.bottom > SIZE.height * 0.6 && s.room > 160).toSorted((a, b) => b.much * (b.level === 2 ? 1.3 : 1) - a.much * (a.level === 2 ? 1.3 : 1));
    for (const s of good) {
      const y = Math.max(0, Math.min(s.bottom + 10, found.height - SIZE.height)); // the heading is the video's line: the picture starts under it
      if (places.length < MOST && places.every((p) => Math.abs(p.y - y) > SIZE.height * 0.7 && p.caption !== s.text)) places.push({ y, caption: s.text });
    }
    places.sort((a, b) => a.y - b.y);
    const screens = [];
    for (const [i, p] of places.entries()) {
      const got = await page.evaluate((y) => { window.__film.go(y); return window.__film.at(); }, p.y);
      if (Math.abs(got - p.y) > 60) continue; // it did not move there: the picture would not show what its line says
      await page.waitForTimeout(350);
      await float();
      const file = `web-${i + 1}.png`;
      const shot = await page.screenshot({ path: path.join(out, file), animations: "disabled", timeout: 15_000 });
      if (shot.length < 60_000) continue; // an empty stretch of page: a picture of nothing packs down to almost nothing
      screens.push({ id: `web-${i + 1}`, ...(p.caption ? { caption: p.caption } : {}), after: { url: file }, viewport: { ...SIZE, device: "phone", platform: "web" } });
    }
    if (!screens.length) throw stop("That page has nothing to show at phone size. Drop screenshots in instead.");
    let logo = false;
    if (found.icon && (await mayReach(found.icon))) {
      // Drawn by the browser, so an SVG icon works too, at one size and with nothing of the file kept.
      const plain = await browser.newContext({ viewport: { width: 256, height: 256 }, deviceScaleFactor: 2, serviceWorkers: "block" });
      await plain.route("**/*", async (r) => ((await mayReach(r.request().url())) ? r.continue() : r.abort()));
      const tab = await plain.newPage();
      await tab.setContent(`<body style="margin:0;background:transparent"><img style="width:256px;height:256px;object-fit:contain;display:block">`);
      logo = await tab.evaluate((src) => new Promise((done) => { const i = document.querySelector("img"); i.onload = () => done(i.naturalWidth > 0); i.onerror = () => done(false); i.src = src; setTimeout(() => done(false), 8000); }), found.icon).catch(() => false);
      if (logo) await tab.screenshot({ path: path.join(out, "logo.png"), omitBackground: true });
    }
    const ja = /[\u3040-\u30ff]/.test(line + found.h1);
    const tint = /^#[0-9a-f]{6}$/i.test(found.theme) ? found.theme.toLowerCase() : "", rgb = [1, 3, 5].map((i) => parseInt(tint.slice(i, i + 2), 16));
    const hex = Math.max(...rgb) - Math.min(...rgb) > 50 ? tint : ""; // the browser bar's white or grey is no brand colour
    const kit = { schema: "lazycow.release-kit", version: 1, app: { name, tagline: line, url: link, stores: [], about: found.about }, brand: { cta: (ja ? `${name}を使ってみる` : `Try ${name}`).slice(0, 40), ...(logo ? { logo: { url: "logo.png" } } : {}), ...(hex ? { colors: { accent: hex } } : {}) }, ...(ja ? { labels: { before: "以前", after: "現在", news: "新機能" } } : {}), screens };
    writeFileSync(path.join(out, "manifest.json"), JSON.stringify(kit, null, 2));
    return kit;
  } finally {
    await browser?.close();
    way.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [link, out] = process.argv.slice(2);
  film(link, path.resolve(out)).then((k) => console.log(`${k.app.name}: ${k.screens.length} screens`), (err) => { console.error(err.plain ? err.message : `The page could not be filmed (${String(err.message).split("\n")[0].slice(0, 160)}).`); process.exitCode = 3; });
}
