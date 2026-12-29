// A job's steps and result, read from what its program prints (server/job-lines.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import { PassThrough } from "node:stream";
import { followJob } from "../server/job-lines.mjs";

const run = async (pieces, opts = {}) => {
  const child = Object.assign(new EventEmitter(), { stdout: new PassThrough() }), job = {}, told = [];
  followJob(child, job, { changed: () => told.push({ ...job }), ...opts });
  for (const p of pieces) { child.stdout.write(p); await new Promise((r) => setImmediate(r)); }
  child.stdout.end(); await new Promise((r) => setImmediate(r));
  return { job, told };
};

test("stages, steps and the result are read, other lines are not told", async () => {
  const { job, told } = await run(["STAGE 1/3 cutting clips\nhello\nPROGRESS 2/9 clip 2\r\nRESULT {\"ok\":true}\n"]);
  assert.deepEqual(job, { stage: 1, stages: 3, done: 2, of: 9, label: "clip 2", result: { ok: true } });
  assert.equal(told.length, 3);
});

test("a line that arrives in two pieces is one line, also in the middle of a Japanese letter", async () => {
  const line = Buffer.from(`STAGE 1/2 書き出し\nRESULT ${JSON.stringify({ title: "草原の朝".repeat(9) })}\n`);
  for (const at of [3, 11, 12, 40, 60, line.length - 1]) {
    const { job } = await run([line.subarray(0, at), line.subarray(at)]);
    assert.equal(job.label, "書き出し", `cut at ${at}`); assert.equal(job.result.title, "草原の朝".repeat(9), `cut at ${at}`);
  }
});

test("a result that is no JSON stops nothing, and a last line without its end is read", async () => {
  const { job } = await run(["RESULT {oops\n", "PROGRESS 1/1 done"]);
  assert.equal(job.result, undefined); assert.equal(job.label, "done");
});

test("a job that reads its result itself is not given one", async () => {
  assert.equal((await run(["RESULT {\"ok\":true}\n"], { result: false })).job.result, undefined);
});
