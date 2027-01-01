/**
 * FILE: test/open-anywhere.test.mjs
 * PURPOSE: The studio comes up in front of the person on every system: with Chrome, with only Safari or Firefox, with another
 *          program on its port, and when it does not start at all.
 * USAGE: node --test test/open-anywhere.test.mjs
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import http from "node:http";
import net from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { followMove } from "../scripts/bootstrap/installed.mjs";
import { openers, problemPage, show, writeProblem } from "../scripts/browser.mjs";
import { holder, movePort } from "../scripts/launch.mjs";
import { canUpdate, updateWindow } from "../scripts/self-update.mjs";

const URL_ = "http://127.0.0.1:4317/";
const listen = (/** @type {any} */ s) => new Promise((ok) => s.listen(0, "127.0.0.1", () => ok(s.address().port)));

test("no Chrome and no Edge: the computer's own browser opens the studio, on every system", () => {
  const none = (/** @type {any} */ platform) => openers(URL_, { platform, env: {}, exists: () => false })[0];
  assert.deepEqual(none("darwin"), ["/usr/bin/open", [URL_]]);
  assert.deepEqual(none("linux"), ["xdg-open", [URL_]]);
  assert.deepEqual(none("win32"), ["rundll32.exe", ["url.dll,FileProtocolHandler", URL_]]);
});

test("Chrome or Edge, wherever it is installed, gives a window of its own; a page on disk never does", () => {
  for (const [platform, at] of /** @type {[any, string][]} */ ([["darwin", "/Users/a/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"], ["linux", "/snap/bin/chromium"], ["linux", "/usr/bin/google-chrome-stable"]])) {
    const list = openers(URL_, { platform, env: { HOME: "/Users/a" }, exists: (p) => p === at });
    assert.equal(list[0][0], at); assert.equal(list[0][1][0], `--app=${URL_}`);
    assert.ok(list.length > 1, "and something to fall back on");
    assert.notEqual(openers("file:///x.html", { platform, env: { HOME: "/Users/a" }, exists: () => true })[0][1][0], "--app=file:///x.html");
  }
});

test("a browser that is not there, or that ends with an error, hands over to the next", async () => {
  const node = process.execPath;
  assert.equal(await show(URL_, [["/no/such/browser", []], [node, ["-e", "process.exit(3)"]], [node, ["-e", ""]]]), node);
  assert.equal(await show(URL_, [["/no/such/browser", []]]), "");
});

test("another program on the port is told from a studio, and a silent one is never taken for somebody else", async () => {
  const studio = http.createServer((_q, r) => r.end('{"ok":true}')), web = http.createServer((_q, r) => r.end("hello"));
  const rude = net.createServer((c) => { c.on("error", () => {}); c.once("data", () => c.end("\0\0nonsense")); }), mute = net.createServer((c) => { c.on("error", () => {}); });
  const [a, b, c, d] = [await listen(studio), await listen(web), await listen(rude), await listen(mute)];
  try {
    assert.equal(await holder(a), "studio"); assert.equal(await holder(b), "other"); assert.equal(await holder(c), "other"); assert.equal(await holder(d, 300), "silent");
  } finally { for (const s of [studio, web]) { s.closeAllConnections(); s.close(); } rude.close(); mute.close(); mute.unref(); }
  assert.equal(await holder(a), "nobody");
});

test("the new port is kept in .env, beside what was there", async () => {
  const dir = mkdtempSync(join(tmpdir(), "lc-port-")), file = join(dir, ".env"), was = process.env.STUDIO_PORT;
  try {
    writeFileSync(file, "STUDIO_DATA=/a b/c");
    const p = await movePort(41731, file);
    assert.ok(p > 41731); assert.equal(readFileSync(file, "utf8"), `STUDIO_DATA=/a b/c\nSTUDIO_PORT=${p}\n`);
    const again = await movePort(p, file);
    assert.equal(readFileSync(file, "utf8"), `STUDIO_DATA=/a b/c\nSTUDIO_PORT=${again}\n`);
  } finally { if (was === undefined) delete process.env.STUDIO_PORT; else process.env.STUDIO_PORT = was; rmSync(dir, { recursive: true, force: true }); }
});

test("a studio that did not start says so in a page: both languages, the log as text, no secret", () => {
  const dir = mkdtempSync(join(tmpdir(), "lc-start-"));
  try {
    const log = join(dir, "server.log");
    writeFileSync(log, "Error: <script>alert(1)</script>\nSTUDIO_API_TOKEN=abc123\n");
    const page = readFileSync(fileURLToPath(writeProblem(dir, log)), "utf8");
    assert.match(page, /did not start/); assert.match(page, /起動しませんでした/);
    assert.doesNotMatch(page, /<script|abc123/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
  assert.ok(problemPage("x", "ja").indexOf("起動しません") < problemPage("x", "ja").indexOf("did not start"));
});

test("the program that opens a window may stay open: Node waits for the answer instead of leaving in the middle", () => {
  // exit code 13 ("unsettled top-level await") on every Linux on 1 Jan 2027, when no Chrome was open yet
  const r = spawnSync(process.execPath, ["--input-type=module", "-e", `import { show } from ${JSON.stringify(new URL("../scripts/browser.mjs", import.meta.url).href)};
    console.log(Boolean(await show("x", [[process.execPath, ["-e", "setTimeout(() => {}, 6000)"]]]))); process.exit(0);`], { encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr); assert.equal(r.stdout.trim(), "true");
});

test("the folder was moved: the shortcut and installed.json follow it, and a folder of the person's own is never touched", () => {
  const dir = mkdtempSync(join(tmpdir(), "lc-moved-")), home = join(dir, "lc"), root = join(dir, "new O'Brien"), entry = join(dir, ".local", "share", "applications", "lazycow-studio.desktop");
  try {
    for (const d of [home, root, join(dir, "Desktop", "Lazycow Studio"), join(entry, "..")]) mkdirSync(d, { recursive: true });
    const write = (/** @type {string} */ r) => writeFileSync(join(home, "installed.json"), JSON.stringify({ root: r, version: "1.0.0" }));
    const now = () => JSON.parse(readFileSync(join(home, "installed.json"), "utf8"));
    write(root); assert.equal(followMove(root, { home, platform: "linux", user: dir, env: {} }), false, "still there");
    write(join(dir, "old")); writeFileSync(entry, `Exec="node" "${join(dir, "old")}/scripts/app.mjs"\n`);
    assert.equal(followMove(root, { home, platform: "linux", user: dir, env: {} }), true);
    assert.deepEqual(now(), { root, version: "1.0.0" }); assert.ok(readFileSync(entry, "utf8").includes(`"${root}/scripts/app.mjs"`));
    write(join(dir, "old")); assert.equal(followMove(root, { home, platform: "darwin", user: dir, env: {} }), true);
    assert.ok(existsSync(join(dir, "Desktop", "Lazycow Studio")), "a real folder of that name stays");
    write(join(dir, "old")); /** @type {any[]} */ const ran = [];
    assert.equal(followMove(root, { home, platform: "win32", user: dir, env: {}, run: /** @type {any} */ ((/** @type {any[]} */ ...a) => ran.push(a)) }), true);
    assert.ok(ran[0][1].some((/** @type {string} */ a) => a.endsWith("shortcuts.ps1")) && ran[0][1].includes(root));
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test("Update Lazycow opens a window the person can read, and only for a studio that Start Lazycow installed", () => {
  const wrote = /** @type {string[]} */ ([]), at = { node: "/a b/it's/node", file: "/r/scripts/self-update.mjs", home: "/h", write: (/** @type {string} */ f, /** @type {string} */ t) => { wrote.push(f, t); } };
  const win = updateWindow({ ...at, platform: "win32" });
  assert.deepEqual(win.args.slice(0, 3), ["/d", "/c", "start"]); assert.ok(win.args.includes(`"${at.node}"`)); assert.equal(wrote.length, 0);
  assert.equal(updateWindow({ ...at, platform: "darwin" }).args[1], "Terminal"); assert.match(wrote[1], /'\/a b\/it'\\''s\/node'/);
  assert.equal(updateWindow({ ...at, platform: "linux", has: (p) => p === "konsole" }).cmd, "konsole");
  assert.equal(updateWindow({ ...at, platform: "linux", has: () => false }).cmd, "bash");
  assert.equal(canUpdate(fileURLToPath(new URL("..", import.meta.url)), "/nowhere"), false);
});

test("Mac and Linux: the start file works through a link, and a setup that was stopped late carries on", { skip: process.platform === "win32" && !existsSync("C:/Program Files/Git/bin/bash.exe") }, () => {
  const bash = process.platform === "win32" ? "C:/Program Files/Git/bin/bash.exe" : "bash";
  for (const [file, lc] of [["Start Lazycow.command", "Library/Application Support/Lazycow"], ["Start Lazycow.sh", ".local/share/Lazycow"]]) {
    const dir = mkdtempSync(join(tmpdir(), "lc-open-")), root = join(dir, "the folder"), setup = join(root, "scripts", "bootstrap");
    try {
      mkdirSync(setup, { recursive: true }); mkdirSync(join(dir, lc, "node", "bin"), { recursive: true });
      cpSync(new URL(`../${file}`, import.meta.url), join(root, file)); writeFileSync(join(root, ".env"), "");
      for (const s of ["mac.sh", "linux.sh"]) writeFileSync(join(setup, s), "echo SETUP\n");
      writeFileSync(join(dir, lc, "node", "bin", "node"), "#!/bin/bash\necho OPEN\n", { mode: 0o755 });
      const posix = (/** @type {string} */ p) => p.replaceAll("\\", "/"), env = { ...process.env, HOME: posix(dir), DISPLAY: "", WAYLAND_DISPLAY: "" }; delete (/** @type {any} */ (env)).XDG_DATA_HOME;
      const open = (/** @type {string} */ f) => spawnSync(bash, [posix(f)], { env, encoding: "utf8", cwd: tmpdir() }).stdout.trim();
      assert.equal(open(join(root, file)), "SETUP", `${file}: installed.json is missing, so the setup was not finished`);
      writeFileSync(join(dir, lc, "installed.json"), "{}");
      assert.equal(open(join(root, file)), "OPEN", file);
      if (process.platform !== "win32") { const link = join(dir, "Lazycow Studio"); symlinkSync(join(root, file), link); assert.equal(open(link), "OPEN", `${file} through a link`); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  }
});

test("the system check says everything in Japanese on a Japanese page, and never sends a beginner to a venv", async () => {
  const { judgeSystem } = await import("../server/health.mjs");
  const core = readFileSync(new URL("../server/ui/js/00-core.js", import.meta.url), "utf8").replace(/\r\n/g, "\n");
  const ja = new Function(`${core.slice(core.indexOf("const SYS_FOUND"), core.indexOf("const SYS_JA"))}; return sysFoundJa;`)();
  const good = { os: "win32", threads: 16, cpuModel: "", ramGb: 32, freeRamGb: 12, diskFreeGb: 300, reelGb: 0.2, python: true, ffmpeg: true, ffmpegInfo: {}, dataWritable: true, mediaReachable: true, helper: "ready", helperRestarts: 2, hardware: ["NVIDIA"] };
  const bad = { ...good, python: false, ffmpeg: false, dataWritable: false, mediaReachable: false, helper: "starting", diskFreeGb: null };
  for (const c of [...judgeSystem(good).checks, ...judgeSystem(bad).checks]) assert.doesNotMatch(ja(c.found).replace(/GB|x264|NVIDIA/g, ""), /[A-Za-z]{2}/, `${c.id}: ${ja(c.found)}`);
  assert.equal(ja("stopped: no module named x"), "止まっています: no module named x", "the program's own message stays");
  assert.doesNotMatch(core.slice(core.indexOf("const SYS_JA"), core.indexOf("async function browserChecks")), /venv|First run/);
});

test("the way to close and to update is in the menu, and a window lies over the phone's own bar", () => {
  const read = (/** @type {string} */ f) => readFileSync(new URL(`../server/ui/${f}`, import.meta.url), "utf8");
  assert.match(read("js/02-nav-tools.js"), /item\("stop", "x", tr\("sys\.stop"\)\)/); assert.match(read("js/02-nav-tools.js"), /canUpdate \? item\("update"/);
  assert.match(read("css/49-post-here.css"), /\.modal\.on:not\(#_\) \{ z-index: 45; \}/);
});
