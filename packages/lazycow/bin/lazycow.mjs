#!/usr/bin/env node
/**
 * FILE: packages/lazycow/bin/lazycow.mjs
 * PURPOSE: The `lazycow` command: connect AI agents (mcp), install the studio, open it, check it, call its API.
 * Part of Lazycow Studio by kensaurus (https://kensaur.us). Apache-2.0.
 */
import { readFileSync } from "node:fs";
import { spawn } from "node:child_process";

const PKG = JSON.parse(readFileSync(new URL("../package.json", import.meta.url), "utf8"));
const [cmd = "help", ...rest] = process.argv.slice(2);

const HELP = `lazycow ${PKG.version}: Lazycow Studio from the command line. By kensaurus, https://kensaur.us
Turns the photos and videos on your computer into short vertical reels. You watch each one and say yes before it is posted.

New here?  1. npx lazycow doctor    2. npx lazycow install    3. npx lazycow open

  npx lazycow doctor [--json] [--dir <folder>]   Can this computer run it? Checks before anything is downloaded
                                                 (exit 0 ready, 1 slow, 2 blocked)
  npx lazycow install [--dir <folder>] [--yes]   Check (doctor), download, check (SHA-256) and set up the studio
                      [--force]                  install even when the check says BLOCKED
  npx lazycow update [--dir <folder>]            This version over the studio you have; your reels and settings stay
                     [--force]                   put the program files back even when it is this version (a repair)
  npx lazycow open                               Open the studio in your browser
  npx lazycow status [--json]                    Is the studio running, and is this computer ready
  npx -y lazycow mcp                             MCP server for Claude Code, Claude Desktop, Cursor
  npx lazycow doctor --mcp [--json]              Does the line from your AI app to the studio work? Each step, with
                                                 its fix (exit 0 all well, 1 something to fix)
  npx lazycow api <GET|POST> <path> [json]       Call any studio API route (docs/openapi.yaml)

Connect Claude Code:   claude mcp add lazycow -- npx -y lazycow mcp
                       (this folder only; for every folder: claude mcp add --scope user lazycow -- npx -y lazycow mcp)
Finds the studio by STUDIO_PORT / STUDIO_API_TOKEN, else LAZYCOW_DIR's .env, else the folder the setup recorded.
Approving a reel stays a person's job in the studio. Agents and scripts cannot approve.

Code:     https://github.com/kensaurus/lazycow-studio  (Apache-2.0, keep the NOTICE)
Support:  https://github.com/kensaurus/lazycow-studio/blob/main/docs/SUPPORTING.md`;

function fail(err, code = 1) {
  process.stderr.write(`lazycow: ${err?.message || err}\n`);
  process.exit(code);
}

/** The options of one command: `{ dir: "text", yes: "switch" }`. One it does not know, or a folder left out, stops here:
 *  a mistyped --dir must never install to the usual place. */
function options(spec) {
  const out = {};
  for (let i = 0; i < rest.length; i++) {
    const [, name, , joined] = /^--([a-z-]+)(=(.*))?$/s.exec(rest[i]) || [];
    const key = name || (rest[i] === "-y" && spec.yes ? "yes" : "");
    if (!Object.hasOwn(spec, key)) fail(`${cmd} does not know "${rest[i]}". ${Object.keys(spec).length ? "It takes: " : "It takes no options."}${Object.keys(spec).map((k) => `--${k}${spec[k] === "text" ? " <path>" : ""}`).join(" ")}`, 2);
    if (spec[key] === "switch") { out[key] = true; continue; }
    const v = joined ?? rest[++i];
    if (!v || v.startsWith("--")) fail(`--${key} needs a path after it`, 2);
    out[key] = v;
  }
  return out;
}

function openUrl(url) {
  const [c, a] = process.platform === "win32" ? ["cmd.exe", ["/c", "start", "", url]]
    : process.platform === "darwin" ? ["open", [url]] : ["xdg-open", [url]];
  spawn(c, a, { detached: true, stdio: "ignore" }).on("error", () => {}).unref();
}

// `lazycow install --help` asks; it must never start an install.
if (rest.some((a) => a === "--help" || a === "-h")) {
  process.stdout.write(HELP + "\n");
  process.exit(0);
}

try {
  switch (cmd) {
    case "mcp":
      await import("../lib/mcp.mjs");
      break;
    case "doctor": {
      const o = options({ dir: "text", json: "switch", offline: "switch", mcp: "switch" });
      if (o.mcp) {
        const { checkMcp } = await import("../lib/mcp-check.mjs");
        process.exitCode = (await checkMcp({ dir: o.dir, json: !!o.json, version: PKG.version })).exitCode;
        break;
      }
      const { doctor } = await import("../lib/doctor.mjs");
      const { result } = await doctor({ dir: o.dir, json: !!o.json, offline: !!o.offline });
      process.exitCode = result.exitCode;
      break;
    }
    case "install": {
      const o = options({ dir: "text", zip: "text", yes: "switch", force: "switch", "no-start": "switch" });
      // Step 1: the doctor, before anything is downloaded. A local --zip needs no download hosts.
      const { doctor } = await import("../lib/doctor.mjs");
      const { install, defaultDir, precheck } = await import("../lib/install.mjs");
      // A full folder or a wrong local zip is said first: the machine check would hide it behind its own verdict.
      try { await precheck({ dir: o.dir, zip: o.zip }); }
      catch (e) { process.stderr.write(`${e.message}\n`); process.exit(1); }
      const { result } = await doctor({ dir: o.dir || defaultDir(), offline: !!o.zip, out: process.stderr });
      if (result.verdict === "BLOCKED" && !o.force) {
        process.stderr.write("Nothing was downloaded. Fix the above and run this again, or install anyway with: npx lazycow install --force\n");
        process.exit(2);
      }
      // The setup it starts (scripts/bootstrap) skips its own check, or is told to carry on past it.
      process.env.LAZYCOW_CHECKED = result.verdict;
      if (o.force) process.env.LAZYCOW_FORCE = "1";
      const done = await install({ dir: o.dir, zip: o.zip, yes: !!o.yes, force: !!o.force, noStart: !!o["no-start"] });
      if (done.failed) process.exitCode = 1;  // unpacked, but the setup stopped: a script must not read that as done
      break;
    }
    case "update": {
      const o = options({ dir: "text", zip: "text", yes: "switch", force: "switch", "no-start": "switch" });
      const { update } = await import("../lib/install.mjs");
      process.env.LAZYCOW_CHECKED = "READY";  // it ran here before: the setup skips its machine check
      const done = await update({ dir: o.dir, zip: o.zip, yes: !!o.yes, force: !!o.force, noStart: !!o["no-start"] });
      if (done.failed) process.exitCode = 1;
      break;
    }
    case "status": {
      const { json } = options({ json: "switch" });
      const { createClient } = await import("../lib/client.mjs");
      const c = createClient();
      if (json) {  // only JSON on stdout, whether it runs or not
        const h = await c.health().catch((e) => { process.exitCode = 1; return { ok: false, error: e.message }; });
        process.stdout.write(JSON.stringify(h, null, 2) + "\n");
        break;
      }
      let h = await c.health();
      // With a token set, health says only {ok: true} to a caller without it: "running" alone would hide that every
      // other call is refused. Asking for the version says so.
      if (h && !h.version) h = { ...h, ...(await c.get("/api/about")) };
      const ok = h && (h.ok ?? true);
      process.stdout.write(`Lazycow Studio ${h?.version || "?"} is running at ${c.base}${ok ? "" : " (it reports a problem)"}\n`);
      break;
    }
    case "open": {
      options({});
      const { createClient } = await import("../lib/client.mjs");
      const c = createClient();
      await c.health();
      openUrl(c.base + "/");
      process.stdout.write(`Opened ${c.base}\n`);
      break;
    }
    case "api": {
      const [method, typed, json] = rest;
      if (!method || !typed) fail("usage: lazycow api <GET|POST> <path> [json]");
      // Git Bash turns /api/health into C:/Program Files/Git/api/health before this program sees it; api/health is meant too.
      const path = typed.replace(/^[A-Za-z]:[\\/](?:.*?[\\/])?(?=api(?:[\\/]|$))/, "").replace(/^(?=api(?:\/|$))/, "/");
      const { createClient } = await import("../lib/client.mjs");
      let body;
      if (json !== undefined) { try { body = JSON.parse(json); } catch { fail("the body must be JSON"); } }
      const out = await createClient().request(method, path, body);
      process.stdout.write((typeof out === "string" ? out : JSON.stringify(out, null, 2)) + "\n");
      break;
    }
    case "-v": case "--version": case "version":
      process.stdout.write(PKG.version + "\n");
      break;
    case "-h": case "--help": case "help":
      process.stdout.write(HELP + "\n");
      break;
    default: {
      // One slip away from a command: a letter wrong, missing, added or swapped ("stauts").
      const near = ["doctor", "install", "update", "open", "status", "mcp", "api", "help"].find((c) => [...c].sort().join("") === [...cmd].sort().join("")
        || (Math.abs(c.length - cmd.length) <= 1 && c.length > 2 && [...Array(c.length + 1).keys()].some((i) => c.slice(0, i) === cmd.slice(0, i) && [c.slice(i + 1) === cmd.slice(i + 1), c.slice(i) === cmd.slice(i + 1), c.slice(i + 1) === cmd.slice(i)].some(Boolean))));
      fail(`unknown command "${cmd}". ${near ? `Did you mean: npx lazycow ${near}` : "Try: npx lazycow help"}`);
    }
  }
} catch (err) {
  fail(err);
}
