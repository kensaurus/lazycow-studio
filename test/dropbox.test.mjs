// The drop box (server/dropbox.mjs): only people on the local network, only with the current link, only photos and
// videos, never outside its folder; a sent file lands in <inbox>/<date>_<name>/ and the studio is told once.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readdirSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const { createServer } = await import("node:http"), { freePort } = await import("./helpers/free-port.mjs");
// A port nobody has now: never the studio's own drop box port, nor one another program took (28 Dec 2026: 4391 was taken).
const PORT = await freePort("0.0.0.0");
process.env.STUDIO_DROP_PORT = String(PORT);
process.env.STUDIO_DROP_QUIET = "60";  // read what came after this many ms without an upload
const { cameraBytes, isPrivate, safeName, openDrop, closeDrop, dropState, lanAddress, saveUpload, dropPage, inTheirs } = await import("../server/dropbox.mjs");
const JPEG = "\xff\xd8\xff", MOVIE = "\0\0\0\x14ftypqt  ";  // how a real photo and a real video begin
const bytes = (s) => Buffer.from(s, "latin1");

test("only private-network addresses count as people on this Wi-Fi", () => {
  for (const a of ["192.168.1.20", "10.0.0.5", "172.16.3.4", "172.31.255.1", "::ffff:192.168.0.9", "127.0.0.1", "::1", "fe80::1", "fd12::3"]) assert.equal(isPrivate(a), true, a);
  for (const a of ["8.8.8.8", "172.32.0.1", "100.64.0.1", "203.0.113.5", "2001:db8::1", ""]) assert.equal(isPrivate(a), false, a);
});

test("file names stay inside the folder and safe on Windows", () => {
  assert.equal(safeName("../../evil.jpg"), "evil.jpg");
  assert.equal(safeName("..\\..\\win.mov"), "win.mov");
  assert.equal(safeName("a:b?c.mov"), "a_b_c.mov");
  assert.equal(safeName(".hidden.jpg"), "hidden.jpg");
  assert.equal(safeName(""), "file");
  assert.equal(safeName("夕焼け 2026.HEIC"), "夕焼け 2026.HEIC");
});

test("a phone sends a photo; a wrong link, a wrong type and a short upload are refused", { skip: !lanAddress() && "this machine has no local network" }, async () => {
  const inbox = mkdtempSync(join(tmpdir(), "drop-"));
  let told = 0;
  const st = await openDrop({ hours: 1, inbox, onFiles: () => { told += 1; } });
  try {
    assert.equal(st.open, true);
    // The very link of the QR code, and everything the page asks for, found the way a phone finds it: a test that put the
    // slash there by hand passed while no phone could send anything (1 Jan 2027).
    const at = new URL(new URL(st.url).pathname, `http://127.0.0.1:${PORT}`).href, base = new URL(".", at).href.replace(/\/$/, "");
    const page = await fetch(at);
    const html = await page.text(), app = await fetch(new URL(/<script src="([^"]+)"/.exec(html)?.[1] || "", page.url));
    assert.equal(app.status, 200, "the page's own script");
    assert.match(app.headers.get("content-type") || "", /javascript/);
    const to = /"POST", "([^"?]+)\?name="/.exec(await app.text())?.[1] || "";
    assert.equal(new URL(to, page.url).href, `${base}/up`, "where the page sends to");
    const bare = await fetch(at.replace(/\/$/, ""));  // typed by hand without the slash
    assert.equal(bare.status, 200); assert.equal(bare.url, at);
    assert.equal(page.status, 200);
    assert.match(page.headers.get("content-security-policy"), /script-src 'self'/);
    assert.equal((await fetch(`http://127.0.0.1:${PORT}/d/not-the-token/`)).status, 404);
    assert.equal((await fetch(base + "/up?name=setup.exe", { method: "POST", body: "MZ" })).status, 415);
    const ok = await fetch(`${base}/up?name=${encodeURIComponent("IMG_0001.JPG")}&who=${encodeURIComponent("Aki Tanaka")}`, { method: "POST", body: bytes(JPEG + "a photo") });
    assert.equal(ok.status, 200);
    const again = await fetch(`${base}/up?name=IMG_0001.JPG&who=${encodeURIComponent("Aki Tanaka")}`, { method: "POST", body: bytes(JPEG + "second") });
    assert.equal(again.status, 200);
    const [day] = readdirSync(inbox);
    assert.match(day, /^\d{4}-\d\d-\d\d_Aki-Tanaka$/);
    assert.deepEqual(readdirSync(join(inbox, day)).sort(), ["IMG_0001-1.JPG", "IMG_0001.JPG"]);
    assert.equal(readFileSync(join(inbox, day, "IMG_0001.JPG"), "latin1"), JPEG + "a photo");
    assert.equal(dropState().received, 2);
    await new Promise((done) => setTimeout(done, 400));
    assert.equal(told, 1, "read soon after the last file, once");
  } finally {
    closeDrop();
  }
  assert.equal(told, 1, "closing tells the studio only about files it has not read yet");
  assert.equal(dropState().open, false);
});

test("another studio has the port: the next one is used, and the link leads there; two presses give one box", { skip: !lanAddress() && "this machine has no local network" }, async () => {
  const other = createServer(); await new Promise((ok) => other.listen(PORT, "0.0.0.0", () => ok(null)));
  const inbox = mkdtempSync(join(tmpdir(), "drop-two-"));
  try {
    const [a, b] = await Promise.all([openDrop({ inbox, onFiles: () => {} }), openDrop({ inbox, onFiles: () => {} })]);
    assert.equal(a.url, b.url);
    assert.ok([10, 20, 30].includes(a.port - PORT), String(a.port));
    assert.equal((await fetch(`http://127.0.0.1:${a.port}/d/${a.url.split("/d/")[1]}`)).status, 200);
  } finally { closeDrop(); other.close(); }
});

test("files dropped on the studio page: saved without overwriting, wrong types refused, told once each", async () => {
  const inbox = mkdtempSync(join(tmpdir(), "drop-page-"));
  const saved = [];
  const srv = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    saveUpload(req, res, { inbox, name: u.searchParams.get("name"), folder: "2026-11-10_dropped", reply: (code, msg) => { res.writeHead(code); res.end(msg); }, onSaved: (x) => saved.push(x) });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  const base = `http://127.0.0.1:${srv.address().port}/?name=`;
  try {
    const put = (name, body) => fetch(base + encodeURIComponent(name), { method: "POST", body });
    assert.equal((await put("clip.mov", bytes(MOVIE + "AAAA"))).status, 200);
    const again = await put("clip.mov", bytes(MOVIE + "BBBB"));
    assert.equal(again.status, 200);
    assert.equal((await again.json()).name, "clip-1.mov");  // a second file with the same name keeps both
    assert.equal((await put("notes.txt", "x")).status, 415);
    // PNG and WebP: the library never catalogues them (screenshots), so they are refused with why, not saved and lost.
    const png = await put("screen.png", "x");
    assert.equal(png.status, 415);
    assert.match(await png.text(), /PNG and WebP are treated as screenshots/);
    assert.equal((await put("../../escape.jpg", bytes(JPEG + "CC"))).status, 200);
    const files = readdirSync(join(inbox, "2026-11-10_dropped")).sort();
    assert.deepEqual(files, ["clip-1.mov", "clip.mov", "escape.jpg"]);
    assert.equal(readFileSync(join(inbox, "2026-11-10_dropped", "clip.mov"), "latin1"), MOVIE + "AAAA");
    assert.equal(saved.length, 3);
  } finally { srv.close(); }
});

test("two uploads with the same name at once keep both files whole, and the studio keeps running (review 13 Nov)", async () => {
  const inbox = mkdtempSync(join(tmpdir(), "drop-same-"));
  const srv = createServer((req, res) => {
    const u = new URL(req.url, "http://x");
    saveUpload(req, res, { inbox, name: u.searchParams.get("name"), folder: "same", reply: (code, msg) => { res.writeHead(code); res.end(msg); } });
  });
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    const put = (body) => fetch(`http://127.0.0.1:${srv.address().port}/?name=IMG_0001.JPG`, { method: "POST", body });
    const [a, b] = await Promise.all([put(bytes(JPEG + "\0" + "A".repeat(200000))), put(bytes(JPEG + "\0" + "B".repeat(200000)))]);
    assert.equal(a.status, 200); assert.equal(b.status, 200);
    const files = readdirSync(join(inbox, "same")).sort();
    assert.deepEqual(files, ["IMG_0001-1.JPG", "IMG_0001.JPG"], "two files, no .part left behind");
    const bodies = files.map((f) => readFileSync(join(inbox, "same", f), "latin1")).sort();
    assert.deepEqual(bodies, [JPEG + "\0" + "A".repeat(200000), JPEG + "\0" + "B".repeat(200000)], "neither was mixed with the other");
  } finally { srv.close(); }
});

test("the drop box page names the open project, escaped, and never the ranch by default", () => {
  const plain = dropPage("");
  assert.doesNotMatch(plain, /ranch/i);
  // The owner's brand words (the ranch overlay's markers, when this checkout has it) never show on the neutral page.
  const brand = new URL("../shared/ranch/brand.json", import.meta.url);
  const markers = existsSync(brand) ? JSON.parse(readFileSync(brand, "utf8")).markers || [] : [];
  for (const m of markers) assert.ok(!plain.includes(m), `the page names ${m}`);
  assert.match(plain, /このパソコン/);
  assert.match(plain, /this computer/);
  assert.doesNotMatch(plain + dropPage("Kawa Inn"), /\{PLACE|\{USE/);
  assert.match(dropPage("Kawa Inn"), /Kawa Inn's computer/);
  assert.match(dropPage("<img src=x>"), /&lt;img src=x&gt;/);
  assert.doesNotMatch(dropPage("<img src=x>"), /<img src=x>/);
});

test("the phone's page speaks the phone's language: Japanese on a Japanese phone, English on every other", () => {
  const page = dropPage("");
  assert.equal(inTheirs(page, "ja-JP,ja;q=0.9,en;q=0.8"), page);
  for (const phone of ["en-GB,en;q=0.9", "th-TH,th;q=0.9", "en-US,ja;q=0.5", "", undefined]) assert.match(inTheirs(page, phone), /<html lang="en">[\s\S]*<title>Lazycow Studio · Send photos and videos<\/title>/);
  assert.match(page, /html\[lang=ja\] \.en, html\[lang=en\] \.ja \{ display:none; \}/, "one language is shown, not both");
});

test("the drop box page asks for photos only of people who agreed, in Japanese and English (30 Nov 2026)", () => {
  for (const page of [dropPage(""), dropPage("Kawa Inn")]) {
    assert.ok(page.includes("写っている人の了承を得た写真・動画だけを送ってください。"));
    assert.ok(page.includes("Only send photos and videos of people who agreed to be in them."));
  }
});

test("a file that only calls itself a video is refused: a playlist can make the video reader open other files (review 24 Dec)", async () => {
  const inbox = mkdtempSync(join(tmpdir(), "drop-fake-"));
  const srv = createServer((req, res) => saveUpload(req, res, { inbox, name: "IMG_2041.mp4", folder: "fake", reply: (code, msg) => { res.writeHead(code); res.end(msg); }, onSaved: () => assert.fail("a refused file joins the library") }));
  await new Promise((ok) => srv.listen(0, "127.0.0.1", ok));
  try {
    for (const body of ["#EXTM3U\n#EXTINF:1,\n//host.example/s/a.ts\n", '<?xml version="1.0"?><MPD><BaseURL>//host.example/s/</BaseURL></MPD>', "ffconcat version 1.0\nfile '//host.example/s/a.mp4'\n", "<svg></svg>", "MZ",
      `<!--G${"x".repeat(191)}G${"x".repeat(70_000)}--><MPD></MPD>`, `G${"x".repeat(187)}G${" ".repeat(187)}G${" ".repeat(187)}G<MPD></MPD>`,
      `ID3\x04\0\0\0\0\0\x40\x06\x0e\x2b\x34${"\0".repeat(60)}<MPD></MPD>`]) {
      const r = await fetch(`http://127.0.0.1:${srv.address().port}/`, { method: "POST", body });
      assert.equal(r.status, 415, body);
    }
    assert.deepEqual(readdirSync(join(inbox, "fake")), [], "nothing is kept, not even a .part");
  } finally { srv.close(); }
  for (const real of [JPEG, MOVIE, "II*\0", "MM\0*", "II\x55\0", "FUJIFILMCCD-RAW", "\x1a\x45\xdf\xa3", "RIFF\0\0\0\0AVI ", `G${"x".repeat(187)}G`, `\0\0\0\0G${"x".repeat(191)}G`, "\0\0\x01\xba", "\x06\x0e\x2b\x34\x02\x05",
    "\x89PNG\r\n\x1a\n\0", "RIFF\0\0\0\0WEBP", "\0\0\0\x18stypmsdh", "\0\0\0\x18uuid", "\xff\xd8\xff\xe0\0\x10JFIF<mpd ffconcat"]) assert.equal(cameraBytes(bytes(real)), true, JSON.stringify(real.slice(0, 12)));
});

test("the same file added again is not saved twice, whatever its name; another one of the same size is", async () => {
  const inbox = mkdtempSync(join(tmpdir(), "same-")), port = await freePort();
  let saved = 0;
  const srv = createServer((req, res) => saveUpload(req, res, { inbox, name: new URL(req.url, "http://x").searchParams.get("name"), folder: new URL(req.url, "http://x").searchParams.get("day"), onSaved: () => { saved += 1; } }));
  await new Promise((r) => srv.listen(port, "127.0.0.1", r));
  const send = async (name, day, body) => (await fetch(`http://127.0.0.1:${port}/?name=${name}&day=${day}`, { method: "POST", body: bytes(body) })).json();
  try {
    assert.equal((await send("pizza.jpg", "d1", JPEG + "pizza")).same, undefined);
    assert.deepEqual(await send("pizza.jpg", "d2", JPEG + "pizza"), { ok: true, same: true, name: "pizza.jpg", bytes: 8 });
    assert.equal((await send("copy.jpg", "d1", JPEG + "pizza")).same, true);
    assert.equal((await send("other.jpg", "d1", JPEG + "pasta")).same, undefined);
    assert.equal(saved, 2);
    assert.deepEqual(readdirSync(join(inbox, "d1")).sort(), ["other.jpg", "pizza.jpg"]);
    assert.deepEqual(readdirSync(join(inbox, "d2")), []);
  } finally { srv.close(); }
});
