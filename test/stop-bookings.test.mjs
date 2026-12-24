/**
 * FILE: test/stop-bookings.test.mjs
 * PURPOSE: Stop bookings (29 Nov 2026, the owner: "stop the scheduled tasks from tomorrow onwards — a good test to make
 *   sure all stop functions work in the console via UI/UX"): POST /api/posts/stop checks what it is sent, a dry run is the
 *   default, the real run goes through the helper's take-back for X and TikTok (the same list the Python side leaves to
 *   it), the Posting dialog previews before it stops and confirms with the count, and its words exist in both languages.
 *   Also the Accounts map fix: no "0 booked" before the posting log has arrived.
 * USAGE: npm test
 * NOTES: Reads the code; nothing is started and no network is called (py/tests/test_stop_bookings.py runs the Python).
 */
import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { assemblePage } from "../server/ui.mjs";
import { UNSCHEDULERS } from "../server/helper.mjs";
import { serverSource } from "./fixtures/server-source.mjs";

const ROOT = fileURLToPath(new URL("..", import.meta.url));
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), "utf8").replace(/\r\n/g, "\n");
const server = serverSource(), posting = read("py/studio/posting.py"), spec = read("docs/openapi.yaml");
const html = assemblePage(ROOT).replace(/\r\n/g, "\n");
const script = html.slice(html.indexOf("<script>"), html.lastIndexOf("</script>"));
const body = (name) => { const at = script.indexOf(`function ${name}(`); assert.ok(at > 0, name); return script.slice(at, script.indexOf("\n}", at) + 2); };
const route = (() => { const at = server.indexOf('url.pathname === "/api/posts/stop"'); assert.ok(at > 0, "the route"); return server.slice(at, server.indexOf("\n    }\n", at)); })();
const block = (name) => { const start = html.indexOf(`  ${name}: {`, html.indexOf("const I18N = {")); return html.slice(start, html.indexOf("\n  },", start)); };

test("the route checks the day, the networks and the ids, and a dry run is the default", () => {
  assert.match(route, /\^\\d\{4\}-\\d\\d-\\d\\d\$/);
  assert.match(route, /NET_RX\.test\(n\)/);
  assert.match(route, /SLUG_RX\.test\(x\)/, "slugs (only these reels) are checked as reel slugs");
  assert.match(route, /startStopBookings\(\{ from: b\.from, networks: nets, slugs, overCap \}\)/, "and reach the job");
  assert.match(route, /Number\.isInteger\(id\) && id > 0/);
  assert.match(route, /if \(b\.dryRun !== false\)/, "anything but dryRun: false only previews");
  assert.ok(route.indexOf('action: "stop"') < route.indexOf("startStopBookings("), "the preview is answered before the job can start");
  assert.match(route, /409/, "a second stop while one runs is refused");
  assert.match(spec, /\n {2}\/api\/posts\/stop:\n {4}post:/);
});

test("the job takes X and TikTok back through the helper lane and marks a row only once it is off the site", () => {
  const job = server.slice(server.indexOf("function startStopBookings("), server.indexOf("\n}\n", server.indexOf("function startStopBookings(")));
  assert.match(job, /inLane\(\(\) => helperUnschedule\(/);
  assert.match(job, /\["removed", "gone"\]\.includes\(r\.state\)[\s\S]{0,80}action: "stopped"/);
  assert.match(job, /"posts", "stop", "--from"/);
  // The Python side leaves exactly the networks the helper can take back (posting.STOP_HELPER == helper UNSCHEDULERS).
  const py = /STOP_HELPER = \(([^)]*)\)/.exec(posting)?.[1];
  assert.deepEqual(py.match(/"([a-z-]+)"/g).map((s) => s.slice(1, -1)).sort(), [...UNSCHEDULERS].sort());
});

test("Posting's dialog previews first, confirms with the count, and offers to turn booking by itself off", () => {
  const head = body("renderPosting");
  assert.match(head, /id="stpOpen"/);
  assert.ok(head.indexOf('id="stpOpen"') < head.indexOf('id="openPlanner"'), "beside Plan posts");
  assert.match(body("stpPreview"), /dryRun: true/);
  const run = body("runStop");
  assert.ok(run.indexOf("if (!stp.armed)") < run.indexOf("dryRun: false"), "the first press only asks");
  assert.match(run, /set: \{ plan: \{ on: false \} \}/);
  const dlg = body("stopHtml");
  // The count is what is still to stop: a by-hand row ticked "Done there" is not counted again (29 Nov, live: 14 shown
  // after 13 of 14 were ticked).
  assert.match(dlg, /const todo = rows\.filter\(\(r\) => !stp\.done\.has\(r\.id\)\)/);
  assert.match(dlg, /tr\("stp\.ask", \{ n: todo\.length/);
  assert.match(dlg, /tr\(S\.armed \? "stp\.yes" : "stp\.go", \{ n: todo\.length \}\)/);
  assert.match(dlg, /stpHandHtml/);
  assert.match(body("stpHandHtml"), /data-stpdone=/);
  assert.match(body("stpHandHtml"), /target="_blank" rel="noopener"/);
});

test("the result line counts what stopped, what failed and what is left by hand", () => {
  const T = { "stp.result": "Stopped {ok} of {n}.", "stp.resultbad": "{n} failed.", "stp.resulthand": "{n} by hand." };
  const tr = (k, v = {}) => T[k].replace(/\{(\w+)\}/g, (_, x) => v[x]);
  // eslint-disable-next-line no-new-func
  const stpResultText = new Function("tr", `${body("stpResultText")}\nreturn stpResultText;`)(tr);
  const rows = [{ how: "drop", done: true }, { how: "youtube", done: false }, { how: "by-hand" }, { how: "helper", done: true }];
  assert.equal(stpResultText({ result: { rows } }), "Stopped 2 of 4. 1 failed. 1 by hand.");
  assert.equal(stpResultText({ result: { rows: [] } }), "");
});

test("every stp label is in English and Japanese", () => {
  const en = new Set([...block("en").matchAll(/"(stp\.[a-zA-Z.]+)":/g)].map((m) => m[1]));
  const ja = new Set([...block("ja").matchAll(/"(stp\.[a-zA-Z.]+)":/g)].map((m) => m[1]));
  assert.ok(en.size >= 40, `only ${en.size} stp labels`);
  assert.deepEqual([...en].filter((k) => !ja.has(k)), []);
  assert.deepEqual([...ja].filter((k) => !en.has(k)), []);
});

test("the Accounts map says it is counting, not 0 booked, until the posting log has arrived", () => {
  const map = body("accMapHtml");
  assert.match(map, /const known = postsLogIn \|\| postsLog\.length > 0/);
  assert.doesNotMatch(map, /tr\("am\.booked", \{ n: bookedAhead\(\)\.length \}\)/, "the totals go through bookedN");
  assert.match(body("loadPosting"), /api\(first \? "\/api\/posts\?last=1" : "\/api\/posts"\)\.then\(\(v\) => \{ postsLogIn = true/);
  assert.match(block("ja"), /"am\.counting":/);
});
