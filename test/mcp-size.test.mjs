/**
 * FILE: test/mcp-size.test.mjs
 * PURPOSE: A studio in use for months must not fill an agent's context with one answer: every post, a whole channel and what viewers
 *          saw again came as 60,000 characters of cut-off JSON (30 Dec 2026).
 * USAGE: npm test
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

const many = (/** @type {number} */ n, /** @type {(i: number) => any} */ f) => Array.from({ length: n }, (_, i) => f(i)), day = (/** @type {number} */ i) => new Date(Date.UTC(2026, 11, 30) - i * 86_400_000).toISOString();
const ROUTES = /** @type {Record<string, any>} */ ({
  "/api/perf/table": { days: 90, rows: many(400, (i) => ({ slug: `bread-${i}`, network: i % 2 ? "youtube" : "bluesky", at: day(i), measured: true, views: 9, likes: 1, comments: 0, engaged: 4, avg_view_pct: 61.4, url: "https://example.com/watch", title: "A loaf, made slowly" })) },
  "/api/perf/channel": { channels: [{ channel: "Test", subscribers: 1, views: 2, byKind: {}, items: many(300, (i) => ({ id: `v${i}`, title: "A loaf, made slowly", at: day(i), kind: "short", views: 3, url: `https://example.com/v${i}` })) }] },
  "/api/seen": { window: 60, max: 0.55, shown: 1, scenes: 2, freshCount: 1, most: [], networks: { youtube: { past: { n: 1, footage: 0.5 }, ahead: { n: 200, footage: 0.6 }, videos: many(200, (i) => ({ slug: `loaf-${i}`, ahead: true, over: true, at: day(i), share: 0.7, clips: many(12, () => "a long file name.mp4") })) } } },
});

test("the longest answers stay short, say how to get more, and are never cut in the middle", { timeout: 60_000 }, async () => {
  const web = createServer((q, r) => { const v = ROUTES[new URL(q.url || "", "http://x").pathname]; r.writeHead(v ? 200 : 404, { "content-type": "application/json" }); r.end(JSON.stringify(v || { error: "no" })); });
  await new Promise((ok) => web.listen(0, "127.0.0.1", () => ok(null)));
  const mcp = spawn(process.execPath, [fileURLToPath(new URL("../server/mcp.mjs", import.meta.url))], { env: { ...process.env, STUDIO_PORT: String(/** @type {any} */ (web.address()).port), LAZYCOW_MCP_TOOLS: "all" }, stdio: ["pipe", "pipe", "ignore"] });
  const waits = new Map(); let id = 0;
  createInterface({ input: mcp.stdout }).on("line", (l) => { const m = JSON.parse(l); waits.get(m.id)?.(m.result); });
  const call = (/** @type {string} */ method, /** @type {any} */ params) => new Promise((ok) => { waits.set(++id, ok); mcp.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id, method, params })}\n`); });
  const tool = (/** @type {string} */ name, args = {}) => /** @type {Promise<any>} */ (call("tools/call", { name, arguments: args }));
  try {
    await call("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "t", version: "1" } });
    for (const name of ["perf_posts", "youtube_channel", "seen_again"]) { const v = await tool(name), t = v.content[0].text; assert.ok(!v.isError && t.length < 12_000, `${name}: ${t.length}`); assert.doesNotMatch(t, /\[cut at/); assert.ok(JSON.stringify(v.structuredContent).length < 20_000, name); }
    const posts = await tool("perf_posts"); assert.match(posts.content[0].text, /^400 posts in 90 days, the newest 40 here \(limit shows more\)/); assert.match(posts.content[0].text, /4 engaged, 61% watched/); assert.equal(posts.structuredContent.total, 400);
    const some = await tool("perf_posts", { network: "bluesky", limit: 3 }); assert.deepEqual(some.structuredContent.rows.map((/** @type {any} */ x) => x.slug), ["bread-0", "bread-2", "bread-4"]);
    assert.match((await tool("youtube_channel")).content[0].text, /270 older ones/); assert.match((await tool("seen_again")).content[0].text, /repeating too much \(200, the next 20 here\)/);
  } finally { mcp.stdin.end(); web.close(); }
});
