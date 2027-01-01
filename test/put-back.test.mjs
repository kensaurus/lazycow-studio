/* Putting a backup back with one press (server/put-back.mjs): the note is followed once and only while it is fresh, a name that
   is no copy of this studio is never run, how it went is kept, and a damaged catalog or list is noticed. */
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, utimesSync, writeFileSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { askPutBack, damaged, fromBackup, lastPutBack, putBackAtStart, saysDamaged } from "../server/put-back.mjs";
import { damagedProblems } from "../server/problems.mjs";

const NAME = "lazycow-backup-main-3ce6e9-20270101-210452.zip";
const here = () => mkdtempSync(join(tmpdir(), "put-back-"));
const start = (data, run, more = {}) => putBackAtStart({ data, py: "py", cwd: ".", env: {}, project: "main", run, say: () => {}, ...more });

test("the copy is put back once, and how it went is kept", () => {
  const data = here(), calls = [];
  const run = (_py, args) => { calls.push(args); return { stdout: 'noise\nRESULT {"restored": 3, "made": "2027-01-01", "before": "C:/b/before-restore-main-20270102-100000.zip"}\n' }; };
  assert.equal(start(data, run), null, "no note, nothing to do");
  askPutBack(data, { name: NAME, file: `C:/b/${NAME}` });
  assert.equal(start(data, run).ok, true);
  assert.deepEqual(calls, [["-m", "studio", "backup", "restore", `C:/b/${NAME}`, "--inside", "main", "--at-start"]]);
  assert.equal(start(data, run), null, "not again at the next start");
  assert.equal(calls.length, 1);
  assert.equal(lastPutBack(data).before, "C:/b/before-restore-main-20270102-100000.zip");
});

test("one that fails says why and is not tried again", () => {
  const data = here();
  askPutBack(data, { name: NAME, file: `C:/b/${NAME}` });
  const r = start(data, () => ({ stdout: "", stderr: "Traceback\nOSError: disk full" }));
  assert.deepEqual([r.ok, r.error], [false, "OSError: disk full"]);
  assert.equal(existsSync(join(data, "restore-next.json")), false);
  assert.equal(lastPutBack(data).ok, false);
});

test("an old note, a strange name or a damaged note is dropped", () => {
  const never = () => assert.fail("nothing may run");
  for (const note of [{ name: NAME, file: `C:/b/${NAME}`, at: new Date(Date.now() - 3600e3).toISOString() }, { name: "evil.zip", file: "C:/b/evil.zip", at: new Date().toISOString() },
    { name: NAME, file: "C:/b/other.zip", at: new Date().toISOString() }, "half of a no"]) {
    const data = here();
    writeFileSync(join(data, "restore-next.json"), typeof note === "string" ? note : JSON.stringify(note));
    assert.equal(start(data, never), null);
    assert.equal(existsSync(join(data, "restore-next.json")), false);
  }
});

test("a damaged catalog and damaged lists are noticed, a new or healthy project is not", () => {
  const data = here(), old = new Date(Date.now() - 60e3);
  assert.deepEqual(damaged(data), { catalog: false, files: [] });
  mkdirSync(join(data, "catalog"));
  writeFileSync(join(data, "catalog", "catalog.sqlite"), "");
  assert.equal(damaged(data).catalog, false, "an empty file is a new catalog to SQLite");
  writeFileSync(join(data, "catalog", "catalog.sqlite"), "SQLite format 3\0 and more");
  assert.equal(damaged(data).catalog, false);
  writeFileSync(join(data, "catalog", "catalog.sqlite"), "\0".repeat(64));
  for (const [f, t] of [["themes.json", '{"themes": {"a"'], ["networks.json", '{"on": []}'], ["brand.json", '{"na']]) { writeFileSync(join(data, f), t); if (f !== "brand.json") utimesSync(join(data, f), old, old); }
  assert.deepEqual(damaged(data), { catalog: true, files: ["themes.json"] }, "brand.json may still be being written");
  assert.ok(saysDamaged(new Error("DatabaseError: database disk image is malformed")) && !saysDamaged(new Error("database is locked")));
  const said = damagedProblems(damaged(data));
  assert.deepEqual(said.map((p) => [p.id, p.level, p.fix.href]), [["damaged-catalog", "red", "#/keys/general"], ["damaged-files:themes.json", "red", "#/keys/general"]]);
  assert.ok(said.every((p) => p.ja.title && p.ja.detail && p.ja.fix));
  assert.deepEqual(damagedProblems({ catalog: false, files: [] }), []);
});

test("what the last backup found out counts until a copy is put back", () => {
  const bad = { ok: false, at: "2027-01-01T10:00:00Z", error: "database disk image is malformed", posts: 12 }, put = { ok: true, at: "2027-01-01T11:00:00Z", name: NAME };
  assert.deepEqual(fromBackup(bad, null), { mended: false, catalog: true });
  assert.deepEqual(fromBackup(bad, put), { mended: true, catalog: false });
  assert.deepEqual(fromBackup({}, null), { mended: false, catalog: false }, "a new project");
  const said = damagedProblems({ catalog: false, files: [], gone: 12, now: 2 })[0];
  assert.deepEqual([said.id, said.dismissable], ["lost-catalog", true]);
  assert.match(said.detail, /had 12 posts.* now it has 2\./);
});

test("one that was cut short is told at the next start, and another start waits for one that is at work", () => {
  const data = here(), doing = join(data, "restore-doing.json"), never = () => assert.fail("nothing may run");
  writeFileSync(doing, JSON.stringify({ name: NAME, pid: 2 ** 30, began: new Date().toISOString() }));
  start(data, never);
  assert.equal(existsSync(doing), false);
  assert.match(lastPutBack(data).error, /cut short/);
  // A program that is alive and ends after a second: this start goes on only then.
  const other = spawn(process.execPath, ["-e", "setTimeout(() => {}, 1200)"], { stdio: "ignore" });
  writeFileSync(doing, JSON.stringify({ name: NAME, pid: other.pid, began: new Date().toISOString() }));
  const gone = spawn(process.execPath, ["-e", "setTimeout(() => require('fs').unlinkSync(process.argv[1]), 900)", doing], { stdio: "ignore" }), t = Date.now();
  start(data, never);
  assert.ok(Date.now() - t > 400, "it waited");
  other.kill(); gone.kill();
  // While one is at work the file says so, and it is gone afterwards.
  askPutBack(data, { name: NAME, file: `C:/b/${NAME}` });
  start(data, () => { assert.equal(JSON.parse(readFileSync(doing, "utf8")).pid, process.pid); return { stdout: 'RESULT {"restored": 1}\n' }; });
  assert.equal(existsSync(doing), false);
});

test("only a person on the page puts a copy back", () => {
  const src = readFileSync(new URL("../server/routes/extras.mjs", import.meta.url), "utf8"), at = src.indexOf('"/api/backup/restore"');
  const route = src.slice(at, src.indexOf("await putBack(", at));
  assert.ok(at > 0 && /req\.door/.test(route) && /sec-fetch-site"\]/.test(route) && /from !== "same-origin"\) return send\(res, 403/.test(route) && /COPY_RX\.test/.test(route));
});
