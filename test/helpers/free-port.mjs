// A port for a studio that a test starts itself. Below the range the system hands out by itself: a port it gave and got back could
// be another program's a moment later, and the studio did not start ("permission denied", 30 Dec 2026).
import { createServer } from "node:net";
/** @returns {Promise<number>} */
export async function freePort(host = "127.0.0.1") {
  for (let i = 0; i < 50; i++) {
    const port = 20_000 + Math.floor(Math.random() * 12_000);
    if (await new Promise((ok) => { const s = createServer(); s.once("error", () => ok(false)); s.listen(port, host, () => s.close(() => ok(true))); })) return port;
  }
  throw new Error("no free port between 20000 and 32000");
}
