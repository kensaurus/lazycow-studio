// Waits until a studio started by a test (`node server/review.mjs`) answers on its port; says what it printed when it does not.
/** @param {import("node:child_process").ChildProcess} child @param {number} port */
export function started(child, port, ms = 20_000) {
  let log = "";
  return new Promise((ok, fail) => {
    const t = setTimeout(() => fail(new Error(`review.mjs did not start: ${log}`)), ms);
    child.stdout.on("data", (c) => { log += c; if (log.includes(`127.0.0.1:${port}`)) { clearTimeout(t); ok(undefined); } });
    child.stderr.on("data", (c) => { log += c; });
    child.on("exit", (code) => { clearTimeout(t); fail(new Error(`review.mjs exited ${code}: ${log}`)); });
  });
}
