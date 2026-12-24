/**
 * FILE: test/film-web.test.mjs
 * PURPOSE: What scripts/film-web.mjs decides before and after it opens an app's page: which addresses a stranger's page
 *          may reach (never this computer or its network), and the app's name and line from the page's title.
 * OVERVIEW: The pure parts only, with a stand-in for the name lookup: no browser is started and nothing is fetched.
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readdirSync, rmSync } from "node:fs";
import { connect } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { gate, isPublic, mayReach, nameOf, short } from "../scripts/film-web.mjs";

const SCRIPT = fileURLToPath(new URL("../scripts/film-web.mjs", import.meta.url));
const never = () => { throw new Error("looked up"); };
const finds = (...ips) => async () => ips.map((address) => ({ address }));

test("only addresses on the open internet are public", () => {
  for (const ip of ["8.8.8.8", "172.32.0.1", "100.128.0.1", "2606:4700:4700::1111"]) assert.equal(isPublic(ip), true, ip);
  for (const ip of ["127.0.0.1", "10.1.2.3", "172.16.0.1", "172.31.255.255", "192.168.1.1", "169.254.169.254", "100.64.0.1", "0.0.0.0", "198.18.0.1", "224.0.0.1", "255.255.255.255",
    "::1", "::", "fe80::1", "fd00::1", "::ffff:127.0.0.1", "::ffff:8.8.8.8", "64:ff9b::7f00:1", "2002:7f00:1::", "example.com", ""]) assert.equal(isPublic(ip), false, ip);
});

test("a page may only reach public https addresses", async () => {
  for (const link of ["http://open.example/", "file:///C:/Windows/win.ini", "ftp://open.example/", "ws://open.example/", "chrome://version", "no address", ""]) assert.equal(await mayReach(link, never), false, link);
  for (const link of ["https://localhost/", "https://app.localhost/", "https://nas.local/", "https://db.internal/", "https://127.0.0.1:4317/", "https://2130706433/", "https://0x7f.1/", "https://[::1]/", "https://[::ffff:10.0.0.1]/"]) assert.equal(await mayReach(link, never), false, link);
  assert.equal(await mayReach("https://8.8.8.8/x.png", never), true);
  assert.equal(await mayReach("data:image/png;base64,AAAA", never), true, "what the page already holds");
  assert.equal(await mayReach("blob:https://open.example/1", never), true);
});

test("a name that leads to this network is refused, also when only one of its addresses does", async () => {
  assert.equal(await mayReach("https://a.example/", finds("93.184.216.34", "2606:4700::1")), true);
  assert.equal(await mayReach("https://b.example/", finds("192.168.0.10")), false);
  assert.equal(await mayReach("https://c.example/", finds("93.184.216.34", "127.0.0.1")), false);
  assert.equal(await mayReach("https://d.example/", finds()), false);
  assert.equal(await mayReach("https://e.example/", async () => { throw new Error("ENOTFOUND"); }), false);
  assert.equal(await mayReach("https://A.example/other", never), true, "a host is looked up once");
  assert.equal(await mayReach("https://b.example/other", never), false);
});

test("the app's name and its line come out of the page's title", () => {
  const of = (title, host = "www.quill.example", more = {}) => nameOf({ title, site: "", h1: "", ...more }, host);
  assert.deepEqual(of("Quill: Notes that wait for you"), { name: "Quill", line: "Notes that wait for you" });
  assert.deepEqual(of("Notes that wait for you | Quill"), { name: "Quill", line: "Notes that wait for you" });
  assert.deepEqual(of("Home – Quill Notes", "app.example", { site: "Quill Notes", h1: "Write it down" }), { name: "Quill Notes", line: "Home" });
  assert.deepEqual(of("Quill", undefined, { h1: "Write it down" }), { name: "Quill", line: "Write it down" });
  assert.deepEqual(of(""), { name: "quill", line: "" }, "no title: the address says it");
});

test("a long line ends where a phrase does, never inside a word", () => {
  assert.equal(short("Notes that wait"), "Notes that wait");
  assert.equal(short("Notes that wait for you on every phone, every tablet and computer you own"), "Notes that wait for you on every phone");
  assert.equal(short("Notes, on every phone and tablet and computer that you happen to own"), "Notes, on every phone and tablet and computer that you", "a comma this early would leave too little");
  const plain = short("Keep every single photograph from everyone at the party together in one place");
  assert.ok(plain.length <= 60 && "Keep every single photograph from everyone at the party together in one place".startsWith(`${plain} `), plain);
  assert.equal(short("翌日に写真がみんなに届くアプリです".repeat(6)).length, 60, "a language without spaces is cut at the length");
});

test("an address on this computer gives one plain sentence and no kit", () => {
  const out = mkdtempSync(join(tmpdir(), "lazycow-film-web-"));
  try {
    const r = spawnSync(process.execPath, [SCRIPT, "https://127.0.0.1:9/", out], { encoding: "utf8", timeout: 30_000 });
    assert.equal(r.status, 3);
    assert.equal(r.stderr.trim(), "That address is not a public https page.");
    assert.deepEqual(readdirSync(out), []);
  } finally { rmSync(out, { recursive: true, force: true }); }
});

test("the browser's only way out opens https to the open internet and nothing else, also after a redirect", async (t) => {
  let asked = 0;
  const way = await gate(async (host) => { asked++; return host === "rebind-gate.example" ? [{ address: asked > 1 ? "127.0.0.1" : "10.0.0.9" }] : [{ address: "127.0.0.1" }]; });
  t.after(() => way.close());
  const { hostname, port } = new URL(way.url);
  const said = (first) => new Promise((ok, no) => {
    const s = connect(Number(port), hostname, () => s.write(first));
    let got = "";
    s.on("data", (c) => { got += c; }).on("end", () => ok(got.split("\r\n")[0])).on("error", no);
  });
  for (const to of ["127.0.0.1:4317", "[::1]:443", "localhost:443", "192.168.1.1:443", "169.254.169.254:443", "rebind-gate.example:443", "nonsense"]) {
    assert.match(await said(`CONNECT ${to} HTTP/1.1\r\nHost: ${to}\r\n\r\n`), /^HTTP\/1\.1 (403|400)/, to);
  }
  assert.match(await said("GET http://127.0.0.1:4317/api/health HTTP/1.1\r\nHost: 127.0.0.1:4317\r\nConnection: close\r\n\r\n"), /403/, "a redirect to plain http");
});
