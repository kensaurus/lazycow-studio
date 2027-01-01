/**
 * FILE: scripts/app.mjs
 * PURPOSE: Open Lazycow Studio as its own window, like a desktop program: no address bar, no tabs.
 * OVERVIEW: Starts the studio server if it is not answering yet, waits for it, then shows it (browser.mjs): Chrome or Edge in app
 *           mode with its own window size, else a tab in the computer's own browser. Uses your normal browser profile, so your
 *           sign-ins (and the Chrome link) are the same as in your browser. Another program on the studio's port: the next free
 *           one is taken and kept in .env. A studio that does not start gets a page that says what to do.
 * USAGE: npm run app   (or make a desktop shortcut to it: see README › "Open it as an app")
 */
import { spawn, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { followMove, setupIsOld } from "./bootstrap/installed.mjs";
import { show, writeProblem } from "./browser.mjs";
import { HOME, PORT, holder, movePort, startStudio, stopStudio, versionAt } from "./launch.mjs";

let port = PORT;
const up = async () => (await holder(port)) === "studio";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
followMove(ROOT);
// Another version still runs (it has no window of its own to close): the one that was opened is the one the person wants. At work, or
// older than 0.72, it cannot be asked to close: then it is shown as it is.
const mine = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version, running = await versionAt(port);
if (running && running !== mine && !existsSync(join(ROOT, ".git"))) {
  console.log(`Lazycow Studio ${running} is open. Closing it, to open ${mine}…`);
  if (!await stopStudio(port)) console.log(`It could not be closed now. To open ${mine}, restart this computer, then open it again.`);
}
if (!(await up())) {
  if (setupIsOld(ROOT)) {
    console.log("These are a new version's files. Setting up what they need first…");
    const boot = join(ROOT, "scripts", "bootstrap");
    if (process.platform === "win32") {  // in a window of its own: the setup may replace the node.exe that runs this line
      spawn("cmd.exe", ["/c", "start", "\"Lazycow Studio setup\"", "/min", "powershell", "-NoProfile", "-STA", "-WindowStyle", "Hidden", "-ExecutionPolicy", "Bypass", "-File", `"${join(boot, "window.ps1")}"`, "-Update"],
        { detached: true, stdio: "ignore", windowsVerbatimArguments: true }).unref();
      process.exit(0);
    }
    // Start Lazycow.sh opens a terminal window for it: from the applications menu nobody would see the setup at work.
    process.exit(spawnSync("bash", process.platform === "darwin" ? [join(boot, "mac.sh")] : [join(ROOT, "Start Lazycow.sh"), "--setup"], { stdio: "inherit" }).status ?? 1);  // it opens the studio at its end
  }
  // 4317 is also the usual port of some developers' tools. Only a plain answer from a program that is not the studio moves it: a
  // studio that is busy, or still closing, keeps its port (two of them must never work on the same files).
  if (!process.env.STUDIO_PORT && (await holder(port)) === "other") { port = await movePort(port); console.log(`Another program uses the studio's port. Using ${port} from now on.`); }
  console.log("Starting the studio…");
  const log = startStudio();  // scripts/launch.mjs: in the background, its output kept in server.log
  let on = false;
  for (let i = 0; i < 90 && !(on = await up()); i++) await new Promise((r) => setTimeout(r, 1000));
  if (!on) {
    console.log(`The studio did not start. What it said: ${log}`);
    await show(writeProblem(HOME, log));
    process.exit(1);
  }
}
const url = `http://127.0.0.1:${port}/`, by = await show(url);
console.log(by ? `Lazycow Studio is open (${by.split(/[\\/]/).pop()}). If you see no window: ${url}` : `Open ${url} in your browser.`);
process.exit(0);
