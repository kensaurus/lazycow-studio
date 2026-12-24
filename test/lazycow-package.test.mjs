// The npm package `lazycow` (packages/lazycow): in step with the studio, attributable, and safe to run.
import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, readFileSync, writeFileSync, mkdirSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const PKG = join(ROOT, "packages", "lazycow");
const BIN = join(PKG, "bin", "lazycow.mjs");
const pkg = JSON.parse(readFileSync(join(PKG, "package.json"), "utf8"));

test("the package is in step with the studio (MCP copy, LICENSE, NOTICE, version, registry entry, zip hash)", () => {
  const r = spawnSync(process.execPath, [join(ROOT, "scripts", "build-packages.mjs"), "--check"], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(pkg.version, JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version);
});

test("attribution: author, licence, NOTICE, registry name and README credit name kensaurus", () => {
  // An object, not "name (x) (url)": npm reads the first parentheses as the URL, so 0.14.0 went out linking to "Kenji Sakuramoto".
  assert.deepEqual(pkg.author, { name: "kensaurus (Kenji Sakuramoto)", url: "https://kensaur.us" });
  assert.equal(pkg.license, "Apache-2.0");
  assert.equal(pkg.repository.url, "git+https://github.com/kensaurus/lazycow-studio.git");
  assert.ok(pkg.files.includes("NOTICE") && pkg.files.includes("LICENSE"));
  assert.match(readFileSync(join(PKG, "NOTICE"), "utf8"), /kensaurus/);
  assert.match(readFileSync(join(PKG, "README.md"), "utf8"), /Based on Lazycow Studio by kensaurus/);
  const server = JSON.parse(readFileSync(join(PKG, "server.json"), "utf8"));
  assert.equal(server.name, pkg.mcpName);
  assert.ok(server.name.startsWith("io.github.kensaurus/"));
  assert.ok(server.description.length <= 100, `registry description is ${server.description.length} chars (max 100)`);
  assert.equal(server.packages[0].identifier, pkg.name);
});

test("the published files are only the package's own (no .env, no tests, no studio data)", () => {
  const out = execFileSync(process.platform === "win32" ? "npm.cmd" : "npm", ["pack", "--dry-run", "--json"], { cwd: PKG, encoding: "utf8", shell: process.platform === "win32" });
  const parsed = JSON.parse(out);  // npm 10: [ {...} ]; npm 11: { lazycow: {...} }
  const files = (Array.isArray(parsed) ? parsed[0] : parsed[pkg.name]).files.map((f) => f.path).sort();
  assert.deepEqual(files, ["LICENSE", "NOTICE", "README.md", "bin/lazycow.mjs", "lib/agent-check.mjs", "lib/client.d.ts", "lib/client.mjs", "lib/doctor.mjs", "lib/env.mjs",
    "lib/health.mjs", "lib/install.mjs", "lib/mcp-check.mjs", "lib/mcp.mjs", "lib/release.json", "package.json", "server.json"]);
});

test("lazycow --version and help", () => {
  assert.equal(execFileSync(process.execPath, [BIN, "--version"], { encoding: "utf8" }).trim(), pkg.version);
  const help = execFileSync(process.execPath, [BIN, "help"], { encoding: "utf8" });
  assert.match(help, /claude mcp add lazycow -- npx -y lazycow mcp/);
  assert.match(help, /cannot approve/);
});

test("lazycow mcp answers the MCP handshake and lists tools without a studio running", async () => {
  const child = spawn(process.execPath, [BIN, "mcp"], { env: { ...process.env, STUDIO_PORT: "1", LAZYCOW_DIR: tmpdir(), LAZYCOW_MCP_TOOLS: "all" }, stdio: ["pipe", "pipe", "ignore"] });
  let out = "";
  child.stdout.on("data", (c) => { out += c; });
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } } }) + "\n");
  child.stdin.end(JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }) + "\n");
  await new Promise((r) => child.on("close", r));
  const [init, list] = out.trim().split("\n").map((l) => JSON.parse(l));
  assert.equal(init.result.serverInfo.version, pkg.version);
  assert.ok(list.result.tools.length >= 20);
  assert.ok(!list.result.tools.some((t) => /approve/.test(t.name)), "no approve tool");
  // The npm page is what a stranger reads first: it names every tool, and the count it gives is the real one.
  const readme = readFileSync(join(PKG, "README.md"), "utf8");
  const missing = list.result.tools.map((t) => t.name).filter((n) => !readme.includes("`" + n + "`"));
  assert.deepEqual(missing, [], "tools missing from packages/lazycow/README.md");
  assert.match(readme, new RegExp(`The ${list.result.tools.length} tools`));
});

test("createClient: token, own origin on writes, plain errors", async () => {
  const seen = [];
  const srv = createServer((req, res) => {
    let body = "";
    req.on("data", (c) => { body += c; }).on("end", () => {
      seen.push({ method: req.method, url: req.url, auth: req.headers.authorization, origin: req.headers.origin, body });
      if (req.url === "/api/nope") { res.writeHead(401, { "content-type": "application/json" }); return res.end('{"error":"token needed"}'); }
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true, version: "x" }));
    });
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const port = srv.address().port;
  try {
    const { createClient, StudioError } = await import("../packages/lazycow/lib/client.mjs");
    const c = createClient({ port, token: "t0k", dir: "" });
    assert.equal((await c.health()).version, "x");
    await c.post("/api/posts/plan", { days: 3 });
    await assert.rejects(c.get("/api/nope"), (e) => e instanceof StudioError && e.status === 401 && /token needed/.test(e.message) && /STUDIO_API_TOKEN/.test(e.message));
    await assert.rejects(c.get("api/health"), TypeError);
    assert.equal(seen[0].auth, "Bearer t0k");
    assert.equal(seen[1].origin, `http://127.0.0.1:${port}`);
    assert.equal(seen[1].body, '{"days":3}');
    const down = createClient({ port: 1, dir: "" });
    await assert.rejects(down.health(), /not answering/);
  } finally {
    srv.close();
  }
});

test("lazycow install refuses a download whose SHA-256 is not this release's, and a folder that is not empty", () => {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-pkg-"));
  try {
    const bad = join(dir, `Lazycow-Studio-${pkg.version}.zip`);
    writeFileSync(bad, "not the release");
    const target = join(dir, "studio");
    let r = spawnSync(process.execPath, [BIN, "install", "--zip", bad, "--dir", target, "--no-start"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /does not match this release/);
    assert.ok(!existsSync(target), "nothing installed");
    mkdirSync(target);
    writeFileSync(join(target, "mine.txt"), "keep me");
    r = spawnSync(process.execPath, [BIN, "install", "--zip", bad, "--dir", target, "--no-start"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not empty/);
    assert.equal(readFileSync(join(target, "mine.txt"), "utf8"), "keep me");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("lazycow install never deletes what is at the chosen place: a file there is refused and stays", () => {
  const dir = mkdtempSync(join(tmpdir(), "lazycow-pkg-"));
  try {
    const file = join(dir, "notes.txt");
    writeFileSync(file, "my only copy");
    const r = spawnSync(process.execPath, [BIN, "install", "--dir", file, "--no-start"], { encoding: "utf8" });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /is a file/);
    assert.equal(readFileSync(file, "utf8"), "my only copy");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("the unpacked studio goes to a new name or into the empty folder that is there, and never over anything", async () => {
  const { place } = await import("../packages/lazycow/lib/install.mjs");
  const dir = mkdtempSync(join(tmpdir(), "lazycow-pkg-"));
  const unpacked = (name) => { const d = join(dir, name); mkdirSync(join(d, "server"), { recursive: true }); writeFileSync(join(d, "README.TXT"), "1997"); writeFileSync(join(d, "server", "a.mjs"), "a"); return d; };
  try {
    await place(unpacked("one"), join(dir, "new"));
    assert.equal(readFileSync(join(dir, "new", "server", "a.mjs"), "utf8"), "a");
    mkdirSync(join(dir, "empty"));
    await place(unpacked("two"), join(dir, "empty"));
    assert.equal(readFileSync(join(dir, "empty", "README.TXT"), "utf8"), "1997");
    // Something appeared there while the download ran.
    mkdirSync(join(dir, "filled")); writeFileSync(join(dir, "filled", "mine.txt"), "keep me");
    await assert.rejects(place(unpacked("three"), join(dir, "filled")), /no longer an empty folder/);
    writeFileSync(join(dir, "file"), "keep me");
    await assert.rejects(place(join(dir, "three"), join(dir, "file")), /no longer an empty folder/);
    assert.equal(readFileSync(join(dir, "filled", "mine.txt"), "utf8") + readFileSync(join(dir, "file"), "utf8"), "keep mekeep me");
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("asking for help, a mistyped option or a folder left out never starts an install", () => {
  const run = (...a) => spawnSync(process.execPath, [BIN, ...a], { encoding: "utf8", timeout: 20_000 });
  for (const a of [["install", "--help"], ["install", "-h"], ["doctor", "--help"], ["status", "--help"]]) {
    const r = run(...a);
    assert.equal(r.status, 0, a.join(" "));
    assert.match(r.stdout, /npx lazycow install/);
    assert.equal(r.stderr, "", a.join(" "));
  }
  for (const [a, why] of [[["--dri", "x"], /does not know "--dri"/], [["--dir"], /--dir needs a path/], [["--dir", "--yes"], /--dir needs a path/], [["here"], /does not know "here"/]]) {
    const r = run("install", ...a);
    assert.equal(r.status, 2, a.join(" "));
    assert.match(r.stderr, why);
  }
});

test("macOS and Linux: --yes and --force reach the setup, and a setup that stops makes the command fail", () => {
  const src = readFileSync(join(PKG, "lib", "install.mjs"), "utf8"), bin = readFileSync(BIN, "utf8");
  assert.match(src, /process\.platform === "darwin" && !opts\.yes && !opts\.force/, "a Terminal window opened by macOS gets no options");
  assert.match(src, /failed: !ok/);
  assert.match(bin, /if \(done\.failed\) process\.exitCode = 1/);
  if (process.platform === "win32") return;  // bash is run below
  for (const sh of ["mac.sh", "linux.sh"]) {
    const r = spawnSync("bash", [join(ROOT, "scripts", "bootstrap", sh), "--nonsense"], { encoding: "utf8" });
    assert.equal(r.status, 2, sh); assert.match(r.stderr, /Unknown option: --nonsense/);
  }
});

test("status --json prints only JSON, whether the studio runs or not", async () => {
  const srv = createServer((_req, res) => { res.writeHead(200, { "content-type": "application/json" }); res.end('{"ok":true,"version":"x"}'); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  const run = (port) => new Promise((done) => {
    const c = spawn(process.execPath, [BIN, "status", "--json"], { env: { ...process.env, STUDIO_PORT: String(port), LAZYCOW_DIR: tmpdir() } });
    let out = ""; c.stdout.on("data", (d) => { out += d; }); c.on("close", (code) => done({ code, json: JSON.parse(out) }));
  });
  try {
    assert.deepEqual(await run(srv.address().port), { code: 0, json: { ok: true, version: "x" } });
    const down = await run(1);
    assert.equal(down.code, 1); assert.equal(down.json.ok, false); assert.match(down.json.error, /not answering/);
  } finally { srv.close(); }
});

test("createClient: an answer that is cut off or is not JSON is a StudioError, never a raw TypeError or a string", async () => {
  const srv = createServer((req, res) => {
    if (req.url === "/api/cut") { res.writeHead(200, { "content-type": "application/json", "content-length": "500" }); res.write('{"half":'); return setTimeout(() => res.destroy(), 20); }
    if (req.url === "/api/error") { res.writeHead(500, { "content-type": "application/json" }); return res.end("<h1>oops"); }
    res.writeHead(200, { "content-type": "application/json" }); res.end('{"broken":');
  });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r));
  try {
    const { createClient, StudioError } = await import("../packages/lazycow/lib/client.mjs");
    const c = createClient({ port: srv.address().port, token: "", dir: "" });
    await assert.rejects(c.get("/api/cut"), (e) => e instanceof StudioError && /stopped part way/.test(e.message) && /Try again/.test(e.message) && !!e.cause && e.status === 200);
    await assert.rejects(c.post("/api/cut"), (e) => e instanceof StudioError && /may have been made/.test(e.message));
    await assert.rejects(c.get("/api/bad"), (e) => e instanceof StudioError && /not valid JSON/.test(e.message) && e.body === '{"broken":' && e.status === 200);
    await assert.rejects(c.get("/api/error"), (e) => e instanceof StudioError && e.status === 500 && /oops/.test(e.message));
  } finally { srv.closeAllConnections(); srv.close(); }
});

test("on Linux the package looks where the setup writes (a capital L), and follows XDG_DATA_HOME", () => {
  // Until 0.45.0 it looked in ~/.local/share/lazycow: no folder, no port, no token.
  const sh = readFileSync(join(ROOT, "scripts", "bootstrap", "linux.sh"), "utf8");
  assert.match(sh, /LC="\$\{XDG_DATA_HOME:-\$HOME\/\.local\/share\}\/Lazycow"/);
  for (const f of ["server/mcp.mjs", "packages/lazycow/lib/env.mjs", "packages/lazycow/lib/mcp.mjs", "packages/lazycow/lib/doctor.mjs"]) {
    const src = readFileSync(join(ROOT, f), "utf8");
    assert.doesNotMatch(src, /"share", "lazycow"/, f);
  }
  const src = readFileSync(join(PKG, "lib", "env.mjs"), "utf8");
  assert.match(src, /process\.env\.XDG_DATA_HOME \|\| join\(homedir\(\), "\.local", "share"\), "Lazycow"/);
});

test("lazycow update replaces the program's files only, keeps what it replaced, and puts it back when a step fails", async () => {
  const { replaceFiles, updateCheck, versionLast } = await import("../packages/lazycow/lib/install.mjs");
  const box = mkdtempSync(join(tmpdir(), "lazycow-update-"));
  const put = (root, files) => { for (const [f, text] of Object.entries(files)) { mkdirSync(dirname(join(root, f)), { recursive: true }); writeFileSync(join(root, f), text); } };
  const read = (root, f) => readFileSync(join(root, f), "utf8");
  try {
    const dir = join(box, "Lazycow 牛"), next = join(box, "next");
    const mine = { "package.json": JSON.stringify({ name: "lazycow-studio", version: "0.1.0" }), "server/a.mjs": "old", ".env": "STUDIO_PORT=1\nKEY=mine", "data/catalog.sqlite": "my reels", "luts/mine.cube": "my own look" };
    put(dir, mine);
    const shut = () => Promise.reject(Object.assign(new TypeError("fetch failed"), { cause: { code: "ECONNREFUSED" } }));
    const check = await updateCheck({ dir, fetch: shut });
    assert.deepEqual([check.from, check.current], ["0.1.0", false]);
    put(next, { "package.json": "{}", "server/a.mjs": "new", "server/ui/b.js": "added" });
    const kept = join(dir, "before-update-0.1.0");
    assert.deepEqual(await replaceFiles(next, dir, kept), { files: 3, kept: 2 });
    assert.equal(read(dir, "package.json"), "{}");
    assert.deepEqual([read(dir, "server/a.mjs"), read(dir, "server/ui/b.js"), read(kept, "server/a.mjs")], ["new", "added", "old"]);
    for (const f of [".env", "data/catalog.sqlite", "luts/mine.cube"]) assert.equal(read(dir, f), mine[f], `${f} stays`);

    // A file that cannot be put in place (here a folder stands where it goes): everything is as it was.
    put(dir, { "server/a.mjs": "old", "z/in/the/way.txt": "mine" });
    put(next, { "server/a.mjs": "newer", "server/c.mjs": "added", z: "a file" });
    await assert.rejects(replaceFiles(next, dir, join(dir, "kept2")), /The studio is as it was before\./);
    assert.equal(existsSync(join(dir, "kept2")), false, "no half-made copy stays");
    assert.deepEqual([read(dir, "server/a.mjs"), existsSync(join(dir, "server/c.mjs")), read(dir, "z/in/the/way.txt")], ["old", false, "mine"]);

    // One that fails after others were replaced (a file stands where its folder goes): those are put back, the new ones go.
    const next2 = join(box, "next2");
    put(dir, { w: "a file of mine" });
    put(next2, { "server/a.mjs": "newer", "server/c.mjs": "added", "w/x.txt": "new" });
    await assert.rejects(replaceFiles(next2, dir, join(dir, "kept3")), /The studio is as it was before\./);
    assert.deepEqual([read(dir, "server/a.mjs"), existsSync(join(dir, "server/c.mjs")), read(dir, "w")], ["old", false, "a file of mine"]);
    assert.equal(existsSync(join(next2, "server", "a.mjs")), false, "it had been put in place before the failure");

    // Cut off half way (the window closed): the folder still says the old version, so the next update does not call it done.
    assert.deepEqual(versionLast(["package.json", "a.txt", "z.txt"]), ["a.txt", "z.txt", "package.json"]);

    // Refused before any download: not a studio, a git clone, a newer one, one that is running.
    await assert.rejects(updateCheck({ dir: box }), /no Lazycow Studio in/);
    put(dir, { "package.json": mine["package.json"] });
    await assert.rejects(updateCheck({ dir, fetch: async () => ({ ok: true }) }), /Close the studio first/);
    await assert.rejects(updateCheck({ dir, fetch: () => Promise.reject(new DOMException("slow", "TimeoutError")) }), /Close the studio first/, "a studio too busy to answer is not closed");
    put(dir, { "package.json": JSON.stringify({ name: "lazycow-studio", version: "999.0.0" }) });
    await assert.rejects(updateCheck({ dir }), /lazycow@latest update/);
    put(dir, { "package.json": JSON.stringify({ name: "lazycow-studio", version: pkg.version }) });
    assert.equal((await updateCheck({ dir })).current, true);
    mkdirSync(join(dir, ".git"));
    await assert.rejects(updateCheck({ dir }), /git clone/);
  } finally { rmSync(box, { recursive: true, force: true }); }
});

test("a new version's files over an old setup run the setup again; a git clone and another folder do not", async () => {
  const { setupIsOld } = await import("../scripts/bootstrap/installed.mjs");
  const box = mkdtempSync(join(tmpdir(), "lazycow-setup-"));
  try {
    const root = join(box, "studio"), home = join(box, "home");
    mkdirSync(root); mkdirSync(home);
    const at = (version, rec) => { writeFileSync(join(root, "package.json"), JSON.stringify({ version })); writeFileSync(join(home, "installed.json"), "\uFEFF" + JSON.stringify(rec)); return setupIsOld(root, home); };
    assert.equal(at("0.45.0", { root, version: "0.45.0" }), false);
    assert.equal(at("0.46.0", { root, version: "0.45.0" }), true);
    assert.equal(at("0.45.0", { root }), true, "0.44.0 recorded no version");
    assert.equal(at("0.46.0", { root: box, version: "0.45.0" }), false, "set up for another folder");
    assert.equal(at("0.46.0", { root: join(box, "?") }), false, "a folder that is not there says nothing about one that was never set up");
    writeFileSync(join(root, ".env"), "");
    assert.equal(at("0.46.0", { root: join(box, "C:/Users/?/Lazycow Studio") }), true, "0.44.0 wrote ? for Japanese letters");
    mkdirSync(join(root, ".git"));
    assert.equal(at("0.46.0", { root, version: "0.45.0" }), false);
  } finally { rmSync(box, { recursive: true, force: true }); }
  for (const f of ["windows.ps1", "mac.sh", "linux.sh"]) assert.match(readFileSync(join(ROOT, "scripts", "bootstrap", f), "utf8"), /version/i, `${f} records the version`);
  assert.doesNotMatch(readFileSync(join(ROOT, "scripts", "bootstrap", "windows.ps1"), "utf8"), /Set-Content[^\n]*installed\.json/, "its own encoding loses Japanese letters");
});

test("the release zip leaves out packages/ and is byte-for-byte reproducible (its hash is baked into the package)", () => {
  const out = mkdtempSync(join(tmpdir(), "lazycow-zip-"));
  try {
    const run = (dir) => execFileSync(process.execPath, [join(ROOT, "scripts", "release-zip.mjs"), "--from", ROOT, "--out", join(out, dir)], { encoding: "utf8" });
    const a = /SHA-256 ([0-9a-f]{64})/.exec(run("a"))[1];
    const b = /SHA-256 ([0-9a-f]{64})/.exec(run("b"))[1];
    assert.equal(a, b);
    const zip = readFileSync(join(out, "a", `Lazycow-Studio-${pkg.version}.zip`));
    assert.ok(!zip.includes(Buffer.from(`Lazycow Studio ${pkg.version}/packages/`)), "no packages/ inside the zip");
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
