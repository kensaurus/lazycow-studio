/**
 * FILE: server/review.mjs
 * PURPOSE: Local editor server for the house reels (CapCut-style editor.html).
 * OVERVIEW: Serves the editor, reel manifests, the dashboard overview, the tagged media
 *           library (through a long-lived python helper so CLIP loads once), the audio
 *           library (CC0 music / effects, fetch more), 540p preview proxies, project
 *           saves, autopilot (one proposal per theme), a one-at-a-time render queue
 *           (build or sound-only remix) with stage progress, approve / consent /
 *           reject / re-roll through the python CLI, covers, YouTube (connect, upload,
 *           schedule, list the channel), the posting log (reminders, posted links), and
 *           footage folders: browse any drive, discover a folder before adding it, and a
 *           timer that catalogs and tags new files on every folder while nothing renders.
 *           Research (/api/research*, docs/research-api.md): Firecrawl-backed ideas, a website check
 *           against the approved facts, a page read, local events and a link check, read-only.
 *           Reply to these today (/api/engage/bluesky, py/studio/engage.py): Bluesky posts worth a reply by hand, read-only.
 *           AI assist (/api/ai*, docs/ai-api.md): a video reviewer and fal.ai tools (slow motion, sharpen, music,
 *           Japanese voice, living photo), each priced first and run inside per-reel, total and daily caps.
 *           Performance (/api/perf*, docs/perf-api.md): per-post numbers (YouTube, Facebook, Bluesky read hourly;
 *           the rest typed in or imported from CSV), what worked, and Thompson-sampled next-reel suggestions.
 * DEPENDENCIES: node:http, node:fs, node:child_process, the studio venv
 * USAGE: npm run review, then http://127.0.0.1:4317
 * NOTES: Most API routes live in server/routes/, one file per group (ROUTES below); this file keeps the rules every request
 *        passes first, the queue, the timers and the state they share.
 *        Listens on 127.0.0.1 only and answers only a loopback Host and same-origin POSTs
 *        (trust.mjs refusal; an optional STUDIO_API_TOKEN), so other sites in the browser cannot use it. /file serves only the studio folders and the
 *        Drive media root (read-only). The only thing that posts is a YouTube upload a
 *        person starts in the editor; every other network is posted by hand.
 */
import { createServer } from "node:http";
import { spawn, spawnSync } from "node:child_process";
import { appendFileSync, copyFileSync, createReadStream, existsSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, statSync, unlinkSync, writeFileSync } from "node:fs";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { gzipSync } from "node:zlib";
import { homedir } from "node:os";
import { createHash, randomBytes } from "node:crypto";
import { ONLY_FOOTAGE } from "./dropbox.mjs";
import { withLimit, tiktokVideoUrl } from "./helper.mjs";
import { ownBrowsers, ownBrowsersReady, setLinkWanted, autoReconnect, checkLinkedInBooked, closeHelper, configureHelper, extensionConnected, handOver, headlineOf, inLane, PER_WEEK, PERF_NETWORKS, readPerf, rememberListing, postFor, schedule as helperSchedule, scheduleRefusal, readOutcome, unschedule as helperUnschedule, UNSCHEDULERS } from "./helper.mjs";
import { followJob, whenEnded } from "./job-lines.mjs";
import { shelfPrefix, shelveOld } from "./shelf.mjs";
import { bringHomeAtStart } from "./bring-home.mjs";
import { addJob, buildId, folderBytes, freeDiskBytes, judgeSystem, LIMITS, medianSeconds, etaSeconds, probeEncoders, recentJobs, resolveTool, systemFacts } from "./health.mjs";
import { bookedBeforeNewWords, classify, pickNext, noteStart, noteResult, renderedSince, REPLACEABLE, SOON_MS, YT_PER_DAY } from "./swap.mjs";
import { AUTO_NETS, bookingHours, CHROME_NETS, chromeOn, fitsNetwork, mayRead, NET_RULES, NO_CHROME, READ_NETS, readOn, withReads, asksFirst, planAhead, postSlots, readyMap, retryAfter, switchedOff, todayIn, withAccount, withChrome } from "./autoplan.mjs";
import { netName, networkId, pageNets, SIGNIN as SIGNIN_NETS, usePlugins } from "./networks.mjs";
import { pluginChannels } from "./plugins.mjs";
import { defaultProjectsDir, isRanch, ranchOverlay } from "../shared/ranch.mjs";
import { extraRoutes } from "./routes/extras.mjs";
import { projectRoutes } from "./routes/projects.mjs";
import { createAlerts } from "./notify.mjs";
import { createGame, gameOf, momentOf, wall } from "./game.mjs";
import { gameRoutes } from "./routes/game.mjs";
import { anywhereRoutes } from "./routes/anywhere.mjs";
import { notifyRoutes } from "./routes/notify.mjs";
import { aiRoutes } from "./routes/ai.mjs";
import { vlogsRoutes } from "./routes/vlogs.mjs";
import { productRoutes } from "./routes/product.mjs";
import { youtubeRoutes } from "./routes/youtube.mjs";
import { connectionsRoutes } from "./routes/connections.mjs";
import { firstBooking, inOrder, placeOf, withHeld } from "./render-line.mjs";
import { manifestReader } from "./manifests.mjs";
import { postsRoutes } from "./routes/posts.mjs";
import { chromeRoutes } from "./routes/chrome.mjs";
import { workspacesRoutes } from "./routes/workspaces.mjs";
import { explainersRoutes } from "./routes/explainers.mjs";
import { pullsRoutes } from "./routes/pulls.mjs";
import { tricksRoutes } from "./routes/tricks.mjs";
import { stillsRoutes } from "./routes/stills.mjs";
import { footageRoutes } from "./routes/footage.mjs";
import { wordsRoutes } from "./routes/words.mjs";
import { asksRoutes } from "./routes/asks.mjs";
import { versionsRoutes } from "./routes/versions.mjs";
import { resultsRoutes } from "./routes/results.mjs";
import { editorRoutes } from "./routes/editor.mjs";
import { keepTimeZone, settingsRoutes, zoneKept } from "./routes/settings.mjs";
import { pluginsRoutes } from "./routes/plugins.mjs";
import { reelsRoutes } from "./routes/reels.mjs";
import { activityRoutes } from "./routes/activity.mjs";
import { agentRoutes } from "./routes/agent.mjs";
import { assistantRoutes } from "./routes/assistant.mjs";
import { createSetup, SETTINGS as SETUP_SETTINGS, SetupError } from "./setup.mjs";
import { createSetupChat } from "./setup-chat.mjs";
import { setupRoutes } from "./routes/setup.mjs";
import { createAssistant, whyBad } from "./assistant.mjs";
import { createAgentLog } from "./agent-log.mjs";
import { methodsOf, sentence } from "./api-errors.mjs";
import { apiHtml, apiIndex, wantsHtml } from "./api-page.mjs";
import { sampleMaker } from "./sample.mjs";
import { canUpdate, openUpdate } from "../scripts/self-update.mjs";
import { KEPT as QUEUE_KINDS, freeName, holdsLine, openingView, sameName, timeToOpen } from "./opening.mjs";
import { stillToGo, waitsForReview } from "./counts.mjs";
import { contentsOf, inUseBy } from "./contents.mjs";
import { createHelp, NOT_SURE } from "./chat-help.mjs";
import { guideOf } from "./guide.mjs";
import { createStore as problemStore, backupsDue, bookedUnapproved, findProblems, isNumbersJob, numbersJobProblem, postJobProblem, readErrors, setZone, signedOutProblem, supersededHelperRuns } from "./problems.mjs";
import { limitMs, pythonService } from "./service.mjs";
import { ownDir, STORE } from "./own.mjs";
import { dailyShorts } from "./daily.mjs";
import { askPutBack, damaged, fromBackup, lastPutBack, putBackAtStart, saysDamaged } from "./put-back.mjs";
import { acceptOlder, newerData, stampData } from "./data-age.mjs";
import { openPlace, placesOf } from "./places.mjs";
import { dueGate, dueNow, fileStamp, MOST_STARTS, passingFailure, resumable, shorterLog, silentFor, waitLonger, writeWhole } from "./recovery.mjs";
import { sharedRead, lastRead, nextAsk, forgetSharedReads, forgetAroundWrite, onJobEvent, footLooks, daysLook } from "./shared-reads.mjs";
import { createTileProxy, DEFAULT_TILE_URL, validTemplate } from "./tiles.mjs";
import { cleanPicks, createUsage, featureIds, keepNetworksOnUpgrade, madeBefore, readLevel, readPicks, tierOf, writeLevel, writePicks } from "./uiprefs.mjs";
import { newestLesson } from "./lessons.mjs";
import { draftsFile, draftsRoom, nextDraftsState, queueCoverage, queueFullWhy, QUEUE_DAYS, readDraftsState, writeDraftsState } from "./auto-drafts.mjs";
import { assemblePage, linkedPage, packed, pageFile, pageFiles, withNets, withReportButton } from "./ui.mjs";
import { CALENDAR_RX, createCalendar } from "./calendar.mjs";
import { createDoor, doorFile, doorPort, passedOn, signInPage, tailscale } from "./door.mjs";
import { lastError, pythonRunner, resultOf, shareRuns, spareCount } from "./py.mjs";
import { firstStartRead, musicLater, shareMusic, waitsForMusic } from "./first-start.mjs";
import { keepPrevious, previousOf } from "./previous.mjs";
import { approvalRefusal, authFailLine, authLimiter, clientIp, foreign, insideRoots, isSlug, keepPrivate, localPlaces, MIN_TOKEN, onNetwork, overHttps, pathKey, plainLines, plainReel, proxyPeer, strayPath, NET_RX, parseRange, readJson, refusal, rejectOptions, serverMode, SLUG_RX, tokenAttempt, tokenCookie, tokenOk, trustRules, wordsRefusal, reviewIsStale, wordsKeyOf } from "./trust.mjs";

/** What kind of reel a make request may ask for (py/studio/premise.py PARTS, besides cut), each also "auto". */
export const PREMISE_PARTS = { format: ["none", "countdown", "timeline", "pov", "report"], sound: ["music", "ambient", "under"], text: ["captions", "single", "stack", "topline"] };
const ROOT = fileURLToPath(new URL("..", import.meta.url));
const OWN = ownDir(ROOT);  // .env and the cut clips: beside the code, or STUDIO_OWN_DIR (server/own.mjs)
const SELF = fileURLToPath(import.meta.url);
// The Story formats a photo post set can be made in (shared/story-formats.json, BL-185): POST /api/stills/make format.
const STORY_FORMATS = (() => { try { return JSON.parse(readFileSync(join(ROOT, "shared", "story-formats.json"), "utf8")).formats.map((f) => f.id); } catch { return []; } })();
// STUDIO_PORT runs a second studio beside the first. Google sign-in returns to this port (a Desktop-type Google app accepts any
// port on 127.0.0.1: py/studio/youtube.py redirect_uri).
// STUDIO_QUIET=1: a studio for looking only (tests, a second copy on the same data): no posting, booking, swaps,
// checks, Chrome link, resumed renders or drafts from new footage start by themselves (the footage engine does: what a
// person adds is still catalogued). What a person presses still works.
const LOOK_ONLY = process.env.STUDIO_QUIET === "1";
let QUIET = LOOK_ONLY;  // also while the project waits because a newer Lazycow used it last (server/data-age.mjs)
const PORT = /^\d{4,5}$/.test(process.env.STUDIO_PORT || "") ? Number(process.env.STUDIO_PORT) : 4317;
if (process.env.STUDIO_PORT && String(PORT) !== process.env.STUDIO_PORT) console.error(`STUDIO_PORT is "${process.env.STUDIO_PORT.slice(0, 40)}", which is not a port of four or five digits: using ${PORT}.`);
/* What this process is serving. If the files change on disk later, /api/health says the server is stale. */
// The server's own code: a change here needs a restart. The page has its own fingerprint (pageBuild), which open pages watch.
const SERVED = [SELF, ...["health.mjs", "helper.mjs", "trust.mjs", "chrome-bridge.mjs", "dropbox.mjs", "pickup.mjs", "swap.mjs", "autoplan.mjs", "problems.mjs", "opening.mjs", "render-line.mjs", "manifests.mjs", "job-lines.mjs", "shared-reads.mjs", "service.mjs", "own.mjs", "bring-home.mjs", "recovery.mjs", "put-back.mjs", "daily.mjs", "py.mjs", "tiles.mjs", "uiprefs.mjs", "ui.mjs", "first-start.mjs", "sample.mjs", "counts.mjs", "door.mjs", "calendar.mjs", "quantum.mjs", "routes/anywhere.mjs", "api-page.mjs", "game.mjs", "routes/game.mjs", "notify.mjs", "agent-check.mjs", "agent-log.mjs", "api-errors.mjs", "assistant.mjs", "routes/assistant.mjs", "setup.mjs", "setup-chat.mjs", "chat-help.mjs", "chat-wish.mjs", "guide.mjs", "routes/setup.mjs", "routes/agent.mjs", "routes/extras.mjs", "routes/projects.mjs", "routes/ai.mjs", "routes/vlogs.mjs", "routes/product.mjs", "routes/youtube.mjs", "routes/connections.mjs", "networks.mjs", "plugins.mjs", "routes/plugins.mjs", "routes/posts.mjs", "routes/chrome.mjs", "routes/workspaces.mjs", "routes/explainers.mjs", "routes/pulls.mjs", "routes/stills.mjs", "routes/footage.mjs", "routes/words.mjs", "routes/versions.mjs", "routes/asks.mjs", "routes/results.mjs", "routes/editor.mjs", "routes/settings.mjs", "routes/reels.mjs", "routes/activity.mjs", "routes/notify.mjs", "routes/tricks.mjs", "previous.mjs"].map((f) => join(ROOT, "server", f))];
// The page: server/editor.html (the shell) and its parts in server/ui, joined by server/ui.mjs on every load.
const BUILD = buildId(SERVED);
/* The page is the one this server started with: a page from newer files over an older server asked it for things it did not
   know ("undefined%"). New files are a new version: the page offers a restart. STUDIO_LIVE_PAGE=1, for work on the page,
   reads the files on every load. */
const LIVE_PAGE = process.env.STUDIO_LIVE_PAGE === "1", PAGE_BUILD = buildId(pageFiles(ROOT)), PAGE = LIVE_PAGE ? "" : linkedPage(ROOT);
const STARTED = Date.now();
/* Who made this and which version it is: package.json is the one source (shown in the header and About). */
const PKG = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8"));
const ABOUT = {
  name: "Lazycow Studio", version: PKG.version, author: "Kenji Sakuramoto (kensaurus)", homepage: PKG.homepage || "https://kensaur.us",
  // How to pay for development: Stripe plans in shared/support.json (a GitHub Sponsors listing never existed, 13 Nov).
  support: (() => { try { const s = JSON.parse(readFileSync(join(ROOT, "shared", "support.json"), "utf8")); delete s._documentation; return s; } catch { return null; } })(),
  licence: "Apache-2.0 (from the public release; until then all rights reserved)",
  credit: "Based on Lazycow Studio by kensaurus", docs: ["NOTICE", "TRADEMARKS.md", "THIRD_PARTY_NOTICES.md", "CHANGELOG.md"],
};
// The About window asks by name; the community and legal papers live in docs/ (17 Nov: fewer files at the top).
const DOC_PATHS = { "mcp.md": "docs/mcp.md", "api.md": "docs/api.md", NOTICE: "NOTICE", "TRADEMARKS.md": "docs/TRADEMARKS.md", "THIRD_PARTY_NOTICES.md": "docs/THIRD_PARTY_NOTICES.md", "CHANGELOG.md": "CHANGELOG.md" };
const DOC_FILES = new Set([...ABOUT.docs, "mcp.md", "api.md"]);
/** .env fills STUDIO_* when the shell did not export them, so a clone runs with one file. */
function envFile() {
  const out = {};
  for (const name of [".env", ".env.local"]) {
    const p = join(OWN, name);
    if (!existsSync(p)) continue;
    for (const raw of readFileSync(p, "utf8").split(/\r?\n/)) {
      const line = raw.trim();
      const m = /^([A-Z0-9_]+)\s*=\s*(.*)$/.exec(line);
      if (!m || line.startsWith("#")) continue;
      out[m[1]] ??= m[2].replace(/^["']|["']$/g, "");
    }
  }
  return out;
}
const FILE_ENV = envFile();
const FILE_ENV_BASE = { ...FILE_ENV };  // .env as written, before a project overlays its paths
/* Projects (workspaces): one studio, several brands or accounts. A project is a data folder (renders, drafts,
   reel files, posts, logins, network switches) plus a footage folder. The list lives outside every project in
   STUDIO_HOME/workspaces.json; "main" is the one .env describes. Switching restarts the server on the other folder. */
const HOME_DIR = process.env.STUDIO_HOME || FILE_ENV.STUDIO_HOME || join(homedir(), ".lazycow");
const WS_FILE = join(HOME_DIR, "workspaces.json");
let wsLast = "";  // the list as it was read last
const WS_COLORS = ["#2f7d4f", "#2563eb", "#c2410c", "#9333ea", "#0e7490", "#be123c", "#a16207", "#4d7c0f"];
function readWorkspaces() {
  try {
    const w = JSON.parse(readFileSync(WS_FILE, "utf8"));
    const list = { active: typeof w.active === "string" ? w.active : "main", list: Array.isArray(w.list) ? w.list : [], gone: Array.isArray(w.gone) ? w.gone : [] };  // gone: taken off the list, files kept
    wsLast = JSON.stringify(list);
    return list;
  } catch (e) {
    // There, but not readable (another program has it open, half a file after a power cut): never taken for "no projects",
    // because the next change would write that over the list of every project. A damaged one is set aside under a new name.
    if (e.code !== "ENOENT") {
      if (e instanceof SyntaxError) try { copyFileSync(WS_FILE, `${WS_FILE}.damaged`); console.error(`[projects] ${WS_FILE} is damaged: a copy is kept as workspaces.json.damaged`); } catch { /* read only */ }
      if (wsLast) return JSON.parse(wsLast);
    }
    return { active: "main", list: [], gone: [] };
  }
}
function writeWorkspaces(w) { writeWhole(WS_FILE, JSON.stringify(w, null, 2)); wsLast = JSON.stringify({ gone: [], ...w }); }
const WS = readWorkspaces();
/* STUDIO_PROJECT=<id> pins this studio to one project, whatever is open in the main one: a second studio (with
   STUDIO_PORT, usually STUDIO_QUIET=1) where another project is worked on side by side. It never switches. */
const PINNED = /^[a-z0-9-]{1,60}$/.test(process.env.STUDIO_PROJECT || "") ? process.env.STUDIO_PROJECT : null;
const ACTIVE_WS = PINNED ? (WS.list.find((w) => w.id === PINNED) || null) : (WS.list.find((w) => w.id === WS.active) || null);
// The active project's paths win over .env (a shell export still wins over both, as everywhere else) - except the
// folders that ARE the project: a STUDIO_DATA exported for the main project must never make another project write its
// catalog, brand, reels and renders into the main project's folder. Those are set in process.env too, so the Python
// helper and render processes started below get the same folders.
const SHELL_ENV = { ...process.env };  // as started: a restart (switching projects) starts from this, not from one project's folders
const PROJECT_OWN = new Set(["STUDIO_DATA", "STUDIO_SOURCE", "STUDIO_DRAFTS", "STUDIO_READY", "STUDIO_PROJECTS", "STUDIO_WORKSPACE"]);
if (ACTIVE_WS) for (const [k, v] of Object.entries(ACTIVE_WS.env || {})) {
  if (!/^STUDIO_[A-Z_]+$/.test(k) || k === "STUDIO_HOME") continue;
  FILE_ENV[k] = String(v);
  if (PROJECT_OWN.has(k)) process.env[k] = String(v);
}
// A project made in the studio is its own brand: the main project's extra footage folders, Takeout folder, YouTube
// channel and business pages in .env never reach it (a trip project showed the ranch's office photos). Only
// the project's own settings count; the same blanks go to the Python and render processes through process.env.
const MAIN_ONLY = ["STUDIO_EXTRA_SOURCES", "STUDIO_TAKEOUT", "STUDIO_YT_CHANNEL", "STUDIO_GBP_LOCATION", "STUDIO_LINKEDIN_PAGE", "STUDIO_WEBSITE_ENV"];
if (ACTIVE_WS && ACTIVE_WS.id !== "main") for (const k of MAIN_ONLY) {
  const own = ACTIVE_WS.env?.[k] ? String(ACTIVE_WS.env[k]) : "";
  FILE_ENV[k] = own;
  process.env[k] = own;
}
const pick = (key, fallback) => process.env[key] || FILE_ENV[key] || fallback;
// Defaults match py/studio/config.py: everything in ./data beside the code; a machine sets real paths in .env.
const DATA = pick("STUDIO_DATA", join(ROOT, "data"));
const PY = pick("STUDIO_PY", process.platform === "win32" ? join(DATA, "venv", "Scripts", "python.exe") : join(DATA, "venv", "bin", "python"));
const MEDIA = pick("STUDIO_SOURCE", join(DATA, "footage"));
const MAIN_DATA = FILE_ENV_BASE.STUDIO_DATA || join(ROOT, "data");  // as py/studio/config.py reads it: from the file, not the shell
shelveOld(OWN, DATA, MAIN_DATA, WS.list.map((w) => w?.env?.STUDIO_DATA).filter((d) => typeof d === "string" && d));
for (const f of keepPrivate(OWN, [DATA, SHELL_ENV.STUDIO_DATA || FILE_ENV_BASE.STUDIO_DATA || join(ROOT, "data"), ...WS.list.map((w) => w?.env?.STUDIO_DATA).filter((d) => typeof d === "string" && d)])) {
  console.error(`${f} holds keys, and other users of this computer may be able to read it: its permissions could not be changed.`);
}
// The audience's time zone (IANA name, e.g. Asia/Tokyo). Post times are picked and shown in it; empty = this computer's zone.
const AUDIENCE_TZ = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/.test(pick("STUDIO_TZ", "")) ? pick("STUDIO_TZ", "") : "";
setZone(AUDIENCE_TZ);
const OWN_BROWSERS = ownBrowsers((k) => pick(k, ""));  // a network served from a Chrome of its own (docs/helper.md)
// The browser helper drives your own Chrome through the Playwright extension (docs/helper.md); the token skips its one click.
configureHelper({ browser: pick("STUDIO_HELPER_BROWSER", ""), token: pick("PLAYWRIGHT_MCP_EXTENSION_TOKEN", ""), own: OWN_BROWSERS });
setLinkWanted(() => (channelsView().channels || []).some((c) => c.chrome && !c.off));
if (!QUIET) setTimeout(() => QUIET || autoReconnect(0), 3000);  // a saved Chrome link key: link to Chrome at start, no click (when a network needs it)
// Whose studio this is (footage, words, accounts): shown beside the logo. Any short name.
const WORKSPACE = String(pick("STUDIO_WORKSPACE", "")).replace(/[<>\u0000-\u001f]/g, "").slice(0, 40);
// ffmpeg by the one rule (server/health.mjs resolveTool, same as py/studio/config.py): STUDIO_FFMPEG, else the tools
// folder, else PATH. A PATH ffmpeg older than MIN_FFMPEG is still run for previews, but /api/health blocks and says why.
const TOOLS_DIR = pick("STUDIO_TOOLS", join(DATA, "bin"));
const FFMPEG = resolveTool("ffmpeg", { env: { STUDIO_FFMPEG: pick("STUDIO_FFMPEG", "") }, toolsDir: TOOLS_DIR }).path
  || join(TOOLS_DIR, process.platform === "win32" ? "ffmpeg.exe" : "ffmpeg");
const RENDERS = join(DATA, "renders");
/* Map tiles for Footage › Where it was filmed (server/tiles.mjs): OpenStreetMap unless STUDIO_TILE_URL names another
   provider ({z}/{x}/{y}); STUDIO_TILE_CREDIT is that provider's attribution line. Kept in DATA/tiles. */
const TILE_URL = validTemplate(pick("STUDIO_TILE_URL", "")) ? pick("STUDIO_TILE_URL", "") : DEFAULT_TILE_URL;
const TILE_CREDIT = TILE_URL === DEFAULT_TILE_URL ? "" : String(pick("STUDIO_TILE_CREDIT", "")).replace(/[<>\u0000-\u001f]/g, "").slice(0, 120);
const tiles = createTileProxy({ dir: join(DATA, "tiles"), template: TILE_URL, userAgent: `LazycowStudio/${PKG.version} (+https://github.com/kensaurus/lazycow-studio)` });
/* Collected footage lands under imports/ (a trusted footage source the watcher already scans). */
const COLLECT_INBOX = join(DATA, "imports", "collected");
const COLLECT_FILE = join(DATA, "collect.json");
function readCollect() { try { return JSON.parse(readFileSync(COLLECT_FILE, "utf8")) || {}; } catch { return {}; } }
const PROXIES = join(DATA, "proxies", "lib");
// The drafts folder too: a project other than the ranch keeps them in DATA/drafts (py/studio/reels.py DRAFTS), and the
// post panel's video there answered 403, a black player (the ranch's drafts sit under MEDIA).
const ALLOWED = [RENDERS, join(DATA, "review"), join(DATA, "library"), join(DATA, "keyframes"), join(DATA, "thumbs"), join(DATA, "audio"), PROXIES, join(OWN, "public", "mezz"), MEDIA,
  pick("STUDIO_DRAFTS", join(DATA, "drafts")), join(DATA, "versions"), join(DATA, "previous"), join(DATA, "stills"), join(DATA, "explainers", "sheets"), join(DATA, "explainers", "voice"), join(DATA, "films"),
  join(DATA, "product")]
  .map(pathKey);  // folded where the file system ignores case (server/trust.mjs)
const HOUSE = ["view", "fire", "field", "winter"];
/* Product videos (py/studio/product.py, docs/product-kit.md): a kit's files and renders live in DATA/product/<name>; the
   presets (size, fps, length) in shared/product-presets.json. A video id is pv-<kit name>--<preset>, a slug and a job key. */
const PRODUCT = join(DATA, "product");
const PV_PRESETS = JSON.parse(readFileSync(join(ROOT, "shared", "product-presets.json"), "utf8")).presets;
/* An upload's temporary copy goes before the answer does. A refused one is still being closed (or even opened) when
   pipeline() rejects, and a file deleted that early comes back. */
async function dropUpload(out, file) {
  if (!out.closed) await new Promise((ok) => { out.once("close", ok); out.destroy(); });
  try { unlinkSync(file); } catch { /* never written */ }
}
const PV_NAME = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PV_ID = /^pv-([a-z0-9]+(?:-[a-z0-9]+)*)--([a-z0-9]+(?:-[a-z0-9]+)*(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?)$/;
/** The format of "social-9x16" or, for an app's own story, of "social-9x16--scan"; undefined when there is none. */
const PV_FORMAT = /^([a-z0-9]+(?:-[a-z0-9]+)*)(?:--[a-z0-9]+(?:-[a-z0-9]+)*)?$/;
const pvFormat = (id) => { const m = PV_FORMAT.exec(String(id || "")); return m && id.length <= 64 && Object.hasOwn(PV_PRESETS, m[1]) && !(PV_PRESETS[m[1]].frame === "none" && m[1] !== id) ? PV_PRESETS[m[1]] : undefined; };
const pvParse = (id) => { const m = PV_ID.exec(String(id || "")); return m && pvFormat(m[2]) && m[1].length <= 40 ? { name: m[1], preset: m[2] } : null; };
const TYPES = { ".mp4": "video/mp4", ".mov": "video/quicktime", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".m4a": "audio/mp4",
  ".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg", ".oga": "audio/ogg", ".flac": "audio/flac", ".json": "application/json" };
const ENV = { ...process.env, PYTHONPATH: join(ROOT, "py"), PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1" };
for (const [key, value] of Object.entries(FILE_ENV)) if (key.startsWith("STUDIO_") && !process.env[key]) ENV[key] = value;
// A backup somebody asked to put back: now, before anything of the project is read (server/put-back.mjs).
if (!LOOK_ONLY) putBackAtStart({ data: DATA, py: PY, cwd: ROOT, env: ENV, project: ACTIVE_WS?.id || "main" });
// Last used with a newer Lazycow: nothing starts by itself until the person updates or goes on with this one (server/data-age.mjs).
const NEWER_DATA = newerData(DATA, ownVersion());
if (NEWER_DATA) { QUIET = true; console.error(`This project was last used with Lazycow ${NEWER_DATA}. This is ${ownVersion()}: nothing is posted, booked or made by itself.`); }
else if (!LOOK_ONLY) stampData(DATA, ownVersion());
const PYTHON = pythonRunner({ py: PY, cwd: ROOT, env: ENV, kill: killTree, spares: spareCount(ENV.STUDIO_SPARES, QUIET ? 0 : 2) });  // ENV is read at each call: saving a key changes it

/** The long videos of this project: the plan (parts, days, chapters) and, per part, what was built and any job. */
const vlogBusy = () => [...jobs.values()].some((j) => j.kind === "vlog" && ["queued", "running"].includes(j.status));
/* The person's notes on a trip (py/studio/vlog.py trip()): where each day was and which words go on screen. */
const VLOG_STYLES = ["documentary", "cinematic", "energetic", "journal", "retro", "fieldguide", "monochrome", "slow", "roadmovie", "calm", "lively", "photos"];  // the last three: older names
const VLOG_MAX = 20;  // videos in one plan (py/studio/vlog.py PLAN_MAX): a showreel, more looks, and films of what is left
const DAY_RX = /^\d{4}-\d{2}-\d{2}$/;
function vlogTrip() {
  let t = {};
  try { t = JSON.parse(readFileSync(join(DATA, "vlog-trip.json"), "utf8")); } catch { /* none yet */ }
  // tz, clocks, origin and routeNote (the series maps and days, py/studio/vlog.py trip()) are kept as they are.
  const target = Number.isFinite(t.target) && t.target >= 5 && t.target <= 15 ? t.target : 10;  // minutes per series episode
  return { ...t, places: t.places || {}, overlays: { places: true, animals: true, captions: true, ...(t.overlays || {}) }, hints: t.hints || {},
    moments: t.moments || {}, personal: t.personal === true, privateOk: t.privateOk === true, target,
    route: t.route && typeof t.route === "object" && !Array.isArray(t.route) ? t.route : {} };
}
/* Country names the trip notes accept: as on the map (shared/countries.json, Natural Earth), any case, or a 2-letter code. */
const COUNTRY_NAMES = (() => { try { return JSON.parse(readFileSync(join(ROOT, "shared", "countries.json"), "utf8")).map((c) => c.name); } catch { return []; } })();
const COUNTRY_ALIAS = { "united republic of tanzania": "Tanzania", "uae": "United Arab Emirates", "usa": "United States of America", "uk": "United Kingdom" };
function countryName(v) {
  const s = String(v || "").trim();
  if (/^[A-Z]{2}$/.test(s)) return s;
  const low = s.toLowerCase();
  return COUNTRY_ALIAS[low] || COUNTRY_NAMES.find((n) => n.toLowerCase() === low) || null;
}
const cleanTitle = (s) => String(s || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 70);
let vlogChain = null;
/* Build parts from..to one after another (one long render at a time); the page shows which is next. */
const CHAIN_FILE = join(DATA, "vlog-chain.json");  // the long videos still to build, kept across a restart
function buildVlogs(from, to) {
  vlogChain = from < to ? { next: from + 1, last: to } : null;
  return startTask(`vlog-${from}`, "vlog", ["vlog", "build", String(from)], from < to ? () => {
    if (restartPending || pendingSwitch) {  // a restart or a project switch waits only for this part: the rest of the chain
      writeWhole(CHAIN_FILE, JSON.stringify({ next: from + 1, last: to }));  // carries on after a restart, or when this project is open again
      vlogChain = null;
      return restartPending ? restartWhenIdle() : undefined;  // the switch timer sees nothing running and switches
    }
    buildVlogs(from + 1, to);
  } : () => { vlogChain = null; });
}
let restartPending = false;
/* A restart asked for while something long was running: it happens at the first moment nothing but renders (which
   resume) is busy, or at the end of the current long-video part (the chain resumes from CHAIN_FILE). */
function restartWhenIdle() {
  const busy = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running");
  if (busy.some((j) => !["build", "remix"].includes(j.kind) && j.slug !== "helper-perf")) return false;
  keepQueue();
  for (const j of busy) { j.cancelled = true; killTree(j.child); }
  restartSelf();
  return true;
}
setInterval(() => { if (restartPending && !vlogChain) restartWhenIdle(); }, 20_000).unref();
setTimeout(() => {  // a chain a restart interrupted between two parts goes on
  if (QUIET || pendingSwitch) return;  // another project is about to open: the chain waits for this one to be open again
  let c = null;
  try { c = JSON.parse(readFileSync(CHAIN_FILE, "utf8")); } catch { return; }
  try { unlinkSync(CHAIN_FILE); } catch { /* gone */ }
  if (Number.isInteger(c?.next) && Number.isInteger(c?.last) && c.next >= 1 && c.next <= c.last && c.last <= 20) buildVlogs(c.next, c.last);
}, 5000).unref();
function vlogsView() {
  let plan = null;
  try { plan = JSON.parse(readFileSync(join(DATA, "vlog-plan.json"), "utf8")); } catch { /* no plan yet */ }
  const parts = (plan?.videos || []).map((v) => {
    const dir = join(RENDERS, "vlogs", v.slug);
    let built = null, mb = 0;
    try { built = JSON.parse(readFileSync(join(dir, "youtube.json"), "utf8")); mb = Math.round(statSync(join(dir, "master.mp4")).size / 1e6); } catch { built = null; }
    let mix = null;  // what the part is made of: moving clips and photos, and how much of the time is moving
    try {
      const sh = JSON.parse(readFileSync(join(dir, "props.json"), "utf8")).shots || [];
      const vids = sh.filter((s) => !s.photo), secs = (l) => l.reduce((a, s) => a + (s.durationSec || 0), 0);
      mix = { videos: vids.length, photos: sh.length - vids.length, videoPct: Math.round((100 * secs(vids)) / Math.max(1, secs(sh))) };
    } catch { /* not built yet */ }
    const shots = [...(v.cold || []), ...(v.chapters || []).flatMap((c) => c.shots || [])];
    const job = jobs.get(`vlog-${v.n}`), up = jobs.get(`ytvlog-${v.n}`);
    let uploaded = null;
    try { uploaded = JSON.parse(readFileSync(join(dir, "uploaded.json"), "utf8")); } catch { /* not on YouTube yet */ }
    // A series reuses the folders vlog-1, vlog-2, ...: an earlier film's upload there is not this part's (its video stays as it is).
    if (uploaded && built && (uploaded.made ? uploaded.made !== built.made : !!v.series)) uploaded = null;
    return { n: v.n, slug: v.slug, title: built?.youtube?.title || v.title, uploaded, series: v.series || null, episode: v.episode || null,
      upload: up && ["queued", "running"].includes(up.status) ? jobView(up) : up?.status === "error" ? { status: "error", label: (up.lines || []).slice(-1)[0] || "failed" } : null, days: v.days, span: v.span, summary: v.summary || null, shots: shots.length, look: v.look || plan?.style || null,
      estSec: Math.round(shots.reduce((a, s) => a + s.sec, 0) - 0.4 * Math.max(0, shots.length - 1)),
      chapters: (v.chapters || []).map((c) => ({ day: c.day, title: c.title, shots: (c.shots || []).length })),
      built: built ? { seconds: built.seconds, chapters: built.chapters || [], qaOk: !!built.qa?.ok, qa: (built.qa?.checks || []).filter((c) => c.level !== "ok"),
        description: built.youtube?.description || "", tags: built.youtube?.tags || [], made: built.made || null, mb, mix, subs: built.subtitles?.cues || 0,
        target: built.target ?? null, band: built.band ?? null, lengthOk: built.lengthOk ?? null } : null,
      job: job && ["queued", "running"].includes(job.status) ? jobView(job) : job?.status === "error" ? { status: "error", label: (job.lines || []).slice(-1)[0] || "failed" } : null };
  });
  const pj = jobs.get("vlog-plan");
  let series = null;  // the series playlist, once the link pass made it
  try { series = JSON.parse(readFileSync(join(DATA, "vlog-series.json"), "utf8")); } catch { /* not linked yet */ }
  return { plan: plan ? { made: plan.made, name: plan.name, parts: plan.parts, minutes: plan.minutes, items: plan.items, days: plan.days, style: plan.style || null,
    series: plan.series || null } : null, parts, seriesLinks: series,
    trip: vlogTrip(), chain: vlogChain, youtube: vlogYtSettings(),
    planning: pj && ["queued", "running"].includes(pj.status) ? jobView(pj) : null, planError: pj?.status === "error" ? (pj.lines || []).slice(-1)[0] || "failed" : null };
}
/* Long videos to YouTube (POST /api/vlogs/youtube): the project's saved choice, and the uploads one after another. */
function vlogYtSettings() {
  const base = { account: "main", privacy: "unlisted", schedule: false, startAt: "", everyDays: 2, ticks: {} };
  try { return { ...base, ...JSON.parse(readFileSync(join(DATA, "vlog-youtube.json"), "utf8")) }; } catch { return base; }
}
const wallIso = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60e3).toISOString().slice(0, 16);  // this PC's wall time, as the CLI reads it
function uploadVlogs(plan, s) {
  const [first, ...rest] = plan;
  if (!first) return;
  const args = ["youtube", "upload-vlog", "--part", String(first.n), "--account", s.account, "--privacy", s.privacy, ...(first.at ? ["--at", first.at] : [])];
  startTask(`ytvlog-${first.n}`, "youtube", args, () => uploadVlogs(rest, s));
}
/** Every project for the switcher: "main" (the .env one) first, then the ones made in the studio. */
function workspacesView() {
  const w = readWorkspaces();
  const main = w.list.find((x) => x.id === "main") || {};
  // What each one holds, from its folder: a closed project has no studio to ask.
  const holds = (data, plans) => {
    const names = (dir, rx) => { try { return readdirSync(dir).filter((f) => rx.test(f)); } catch { return []; } };
    const apps = names(join(data, "product"), /^[a-z0-9]/).map((k) => shareJson(join(data, "product", k, "kit.json"))?.app?.name).filter(Boolean);
    const longs = data ? (shareJson(join(data, "vlog-plan.json"))?.videos || []).length : 0;  // long videos planned, made or not
    const photos = data ? names(join(data, "stills"), /^[a-z0-9]/).filter((k) => existsSync(join(data, "stills", k, "meta.json"))).length : 0;
    return { apps, reels: plans ? names(plans, /^[a-z0-9-]+\.json$/).length : null, longs, photos };
  };
  const mainData = SHELL_ENV.STUDIO_DATA || FILE_ENV_BASE.STUDIO_DATA || join(ROOT, "data");
  // The first project goes by the name given in Settings: "Main" beside a bar that said "Slow Rails" let a second Slow Rails be made.
  const said = String(shareJson(join(mainData, "brand.json"))?.name || "").trim(), own = said === "Lazycow" ? "" : said;
  const out = [{ id: "main", main: true, ...holds(mainData, SHELL_ENV.STUDIO_PROJECTS || FILE_ENV_BASE.STUDIO_PROJECTS || defaultProjectsDir(ROOT, mainData, ranchOverlay(ROOT, SHELL_ENV.STUDIO_RANCH || FILE_ENV_BASE.STUDIO_RANCH || ""))), name: main.name || FILE_ENV_BASE.STUDIO_WORKSPACE || own || "Main", color: main.color || WS_COLORS[0], consentAll: !!main.consentAll,
    // as the studio was started (a shell export wins over .env, as everywhere): switching back to Main restarts from SHELL_ENV
    data: mainData, source: SHELL_ENV.STUDIO_SOURCE || FILE_ENV_BASE.STUDIO_SOURCE || "" }];
  for (const x of w.list) {
    if (x.id === "main") continue;
    out.push({ id: x.id, name: x.name, color: x.color, consentAll: !!x.consentAll, ...(x.sample ? { sample: true } : {}), ...holds(x.env?.STUDIO_DATA || "", x.env?.STUDIO_PROJECTS || ""), tz: x.env?.STUDIO_TZ || "", data: x.env?.STUDIO_DATA || "", source: x.env?.STUDIO_SOURCE || "", created: x.created || null });
  }
  const pend = pendingSwitch ? openingView(pendingSwitch, [...jobs.values()], out.find((x) => x.id === pendingSwitch.id)?.name || pendingSwitch.id, { pct: jobPct, eta: jobEta }) : null;
  const active = PINNED || w.active;  // a pinned studio shows its own project as the open one
  return { active: out.some((x) => x.id === active) ? active : "main", running: ACTIVE_WS?.id || "main", home: HOME_DIR, list: out, pending: pend, pinned: PINNED, canSample: !PINNED && !LOOK_ONLY,
    elsewhere: { ...otherStudios } };
}
/* ---------- All projects at once (owner, 14 Nov: "really bad uiux and user journey to keep pressing between different
   projects"). /api/summary is this studio's own project in a few numbers; /api/projects/summary gathers every studio on
   this computer (the ports around this one) and lists the projects no studio has open. Read-only. ---------- */
const SUMMARY_CACHE = { at: 0, data: null };
async function summaryView() {
  if (Date.now() - SUMMARY_CACHE.at < 15_000 && SUMMARY_CACHE.data) return { ...SUMMARY_CACHE.data, queue: queueSummary(), vlogs: vlogSummary() };
  const ws = workspacesView(), id = ACTIVE_WS?.id || "main", me = ws.list.find((x) => x.id === id) || {};
  let reels = null, posts = null, own = null, toReview = [];
  try {
    const o = await sharedRead("overview", () => ask({ cmd: "overview" }));  // the page asks for the same list: one look for both
    own = new Set((o.reels || []).map((r) => r.slug));
    const mine = (o.reels || []).filter((r) => !r.house);
    toReview = mine.filter((r) => waitsForReview(r, { busy: [...jobs.values()].some((j) => j.slug === r.slug && ["queued", "running"].includes(j.status)) }));
    reels = { total: mine.length, review: toReview.length, approved: mine.filter((r) => r.status === "approved").length,
      rejected: mine.filter((r) => r.status === "rejected").length };
  } catch { /* the helper is starting: no counts this time */ }
  try {
    const rows = await sharedRead("posts", () => ask({ cmd: "posts" }));
    // the posting log is one for every project: count this project's reels and long videos only
    try { for (const v of vlogsView().parts || []) own?.add(v.slug); } catch { /* no long videos */ }
    const list = (Array.isArray(rows) ? rows : rows?.posts || []).filter((x) => !own || own.has(x.slug));
    // A reel marked Don't post never waits for review: the same rules as the page's own counts (counts.mjs, ui/js/00-counts.js).
    const off = new Set(list.filter((x) => x.status === "skipped").map((x) => x.slug));
    if (reels) reels.review = toReview.filter((r) => !off.has(r.slug)).length;
    const ahead = list.filter((x) => stillToGo(x)).sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
    const week = Date.now() - 7 * 864e5;
    posts = { booked: ahead.length, next: ahead[0] ? { slug: ahead[0].slug, title: reelTitle(ahead[0].slug), network: ahead[0].network, at: ahead[0].at } : null,
      postedWeek: list.filter((x) => x.status === "posted" && Date.parse(x.at) > week).length };
  } catch { /* no posts yet */ }
  const open = PROBLEMS.open();
  const data = { id, name: me.name || id, color: me.color || null, url: `http://127.0.0.1:${PORT}/`, here: true,
    reels, posts, problems: { red: open.filter((x) => x.level === "red").length, amber: open.filter((x) => x.level === "amber").length,
      top: open.filter((x) => x.level === "red").slice(0, 2).map((x) => ({ title: x.title, ja: x.ja?.title || null, href: x.fix?.href || null })) } };
  SUMMARY_CACHE.at = Date.now(); SUMMARY_CACHE.data = data;
  return { ...data, queue: queueSummary(), vlogs: vlogSummary() };
}
/* What this project holds, place by place (contents.mjs): the numbers on the tabs, and what to do next. The reels and the
   posts are the last ones read (any write forgets them), so asking never makes the footage helper read them again. */
const inFiles = () => sharedRead("contents/files", () => ask({ cmd: "contents" }), Date.now, 30_000);
const contentsView = () => sharedRead("contents", async () => {
  const [overview, posts, files] = await Promise.all([lastRead("overview", () => ask({ cmd: "overview" })), lastRead("posts", () => ask({ cmd: "posts" })), inFiles()].map((p) => p.catch(() => null)));
  let vlogs = [];
  try { vlogs = vlogsView().parts || []; } catch { /* no long videos */ }
  const making = new Set([...jobs.values()].filter((j) => ["queued", "running"].includes(j.status)).map((j) => j.slug));
  return { at: new Date().toISOString(), ...contentsOf({ overview, posts: Array.isArray(posts) ? posts : posts?.posts || null, vlogs, files, busy: (slug) => making.has(slug) }) };
}, Date.now, 30_000);
/* What the cow says (guide.mjs): the pages, the five steps with this project's numbers, and what its numbers ask for. */
const GUIDE = JSON.parse(readFileSync(join(ROOT, "shared", "guide.json"), "utf8"));
async function guideView() {
  const [contents, posts] = await Promise.all([contentsView(), lastRead("posts", () => ask({ cmd: "posts" })).catch(() => null)]);
  const video = { "youtube-shorts": "YouTube", tiktok: "TikTok", instagram: "Instagram", facebook: "Facebook", threads: "Threads", x: "X", linkedin: "LinkedIn", pinterest: "Pinterest", bluesky: "Bluesky" };  // where a short video can go
  const networks = (channelsView()?.channels || []).filter((c) => !c.off && c.id in video).map((c) => ({ id: networkId(c.id), name: video[/** @type {keyof typeof video} */ (c.id)] }));
  return { at: new Date().toISOString(), ...guideOf({ guide: GUIDE, contents, posts: Array.isArray(posts) ? posts : posts?.posts || null, networks }) };
}
/* The pasture (game.mjs): this week's three goals, what has grown, the next filming day. Counted, never stored; the
   person's own choices are in <data>/game.json. */
const GAME = JSON.parse(readFileSync(join(ROOT, "shared", "game.json"), "utf8")), GAME_KEPT = createGame({ file: join(DATA, "game.json"), game: GAME, look: QUIET });
async function gameView() {
  const [contents, posts, files] = await Promise.all([contentsView(), lastRead("posts", () => ask({ cmd: "posts" })).catch(() => null), inFiles().catch(() => null)]);
  const v = gameOf({ game: GAME, contents, days: files?.days, posts: Array.isArray(posts) ? posts : posts?.posts || null, tz: AUDIENCE_TZ, kept: GAME_KEPT.read() });
  if (v.known) GAME_KEPT.base(v.week.start, v.totals.clips);
  return { at: new Date().toISOString(), ...v };
}
/** The next filming day for the alerts, with its moment; null when none is set or the pasture is off. */
function filmingDay() {
  const { on, plan } = GAME_KEPT.read();
  return on !== false && plan ? { ...plan, at: momentOf(plan.day, plan.time, AUDIENCE_TZ) } : null;
}
function queueSummary() {
  const live = [...jobs.values()].filter((j) => ["build", "remix"].includes(j.kind) && ["queued", "running"].includes(j.status));
  const run = live.find((j) => j.status === "running"), v = run ? jobView(run) : null;
  const left = Math.max(0, ...live.map((j) => jobView(j).eta || 0));
  return { running: v ? { slug: v.slug, pct: v.pct, label: v.label, eta: v.eta } : null, queued: live.filter((j) => j.status === "queued").length, left };
}
function vlogSummary() {
  let parts = [];
  try { parts = vlogsView().parts || []; } catch { return null; }
  if (!parts.length) return null;
  const busy = [...jobs.values()].find((j) => /^vlog-\d+$/.test(j.slug) && j.status === "running");
  const v = busy ? jobView(busy) : null;
  return { parts: parts.length, built: parts.filter((x) => x.built).length, uploaded: parts.filter((x) => x.uploaded).length,
    building: v ? { n: Number(v.slug.slice(5)), pct: v.pct, label: v.label, eta: v.eta } : null };
}
async function projectsSummary() {
  const mine = await summaryView();
  const ports = [-4, -3, -2, -1, 1, 2, 3, 4].map((k) => PORT + k).filter((x) => x > 1024);
  const others = (await Promise.all(ports.map(async (port) => {
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/summary`, { signal: AbortSignal.timeout(4000) });
      const d = r.ok ? await r.json() : null;
      return d && typeof d.id === "string" ? { ...d, here: false, url: `http://127.0.0.1:${port}/` } : null;
    } catch { return null; }
  }))).filter(Boolean);
  const byId = new Map([[mine.id, mine]]);
  for (const o of others) if (!byId.has(o.id)) byId.set(o.id, o);
  const list = workspacesView().list.map((w) => byId.get(w.id) ? { ...byId.get(w.id), name: w.name, color: w.color } : { id: w.id, name: w.name, color: w.color, open: false });
  return { at: new Date().toISOString(), here: mine.id, list };
}

/* Other studios on this computer started for one project (STUDIO_PROJECT): their project opens there at once, with no
   switch that waits for this studio's work and pauses this project's posting (owner, 13 Nov: "it says i need to wait
   for work to finish? isnt that bad uiux"). The next few ports, every 30 s; a port that does not answer is skipped. */
let otherStudios = {};
async function findOtherStudios() {
  const found = {};
  await Promise.all([1, 2, 3, 4].map(async (k) => {
    const port = PORT + k;
    try {
      const r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(800) });
      const h = await r.json();
      if (h && typeof h.pinned === "string" && /^[a-z0-9-]{1,60}$/.test(h.pinned)) found[h.pinned] = `http://127.0.0.1:${port}/`;
    } catch { /* nothing there */ }
  }));
  otherStudios = found;
}
/** For a pinned studio: the main studio on this computer (the same STUDIO_HOME, not pinned), what it has open and which
 *  projects have a studio of their own. Asked when somebody opens another project, never on a timer. null: none runs. */
async function mainStudio() {
  const asked = await Promise.all([-4, -3, -2, -1, 1, 2, 3, 4].map(async (k) => {
    const url = `http://127.0.0.1:${PORT + k}/`;
    try {
      const r = await fetch(`${url}api/workspaces`, { signal: AbortSignal.timeout(4000) }), v = await r.json();
      // It wants the API token. This studio never hands its own to a port it cannot check, so the person goes there.
      if (r.status === 401 && v?.code === "no_token") return { url, locked: true, running: "", elsewhere: {} };
      return v && v.home === HOME_DIR && v.pinned === null ? { url, running: String(v.running), elsewhere: v.elsewhere || {} } : null;
    } catch { return null; }
  }));
  return asked.find((x) => x && !x.locked) || asked.find(Boolean) || null;
}
if (!PINNED) {
  setTimeout(() => findOtherStudios().catch(() => {}), 3000);
  setInterval(() => findOtherStudios().catch(() => {}), 30_000).unref();
}
const cleanName = (s) => String(s || "").replace(/[<>\u0000-\u001f]/g, "").trim().slice(0, 40);
/* A switch asked for while jobs ran: done by itself as soon as what it waits for has ended (opening.mjs: the video being
   made, or the whole line). The renders still in the line are kept and go on when this project is open again. */
// Kept on disk: a restart that comes first (new code, a long-video part ending) must not forget a switch asked for.
const SWITCH_FILE = join(HOME_DIR, "switch-pending.json");
let pendingSwitch = PINNED ? null : (() => { try { const v = JSON.parse(readFileSync(SWITCH_FILE, "utf8")); return v && typeof v.id === "string" ? v : null; } catch { return null; } })();
function setPending(v) {
  pendingSwitch = v;
  try { if (v) writeWhole(SWITCH_FILE, JSON.stringify(v)); else unlinkSync(SWITCH_FILE); } catch { /* none to remove */ }
}
setInterval(() => {
  if (!timeToOpen(pendingSwitch, [...jobs.values()], lineIsBack)) return;
  const w = readWorkspaces();
  if (pendingSwitch.id !== "main" && !w.list.some((y) => y.id === pendingSwitch.id)) { setPending(null); pump(); return; }
  w.active = pendingSwitch.id;
  writeWorkspaces(w);
  console.log(`[projects] switching to ${pendingSwitch.id}: the jobs it waited for have finished`);
  keepQueue();
  setPending(null);
  restartSelf();
}, 2000);
/** A new project: its own data folder under STUDIO_HOME/projects/<id>, sharing this studio's Python and ffmpeg.
 *  `fill` writes more into it before it is on the list: when that fails, neither the project nor its folder is left.
 *  `back`: a person asks for a project by the exact name of one taken off the list: that one comes back as it was.
 *  Otherwise a new project never goes into a folder that is there already: every name without Latin letters has the id
 *  "project", and one business must never open another's reels and sign-ins.
 *  @param {any} b @param {((data: string, source: string) => Record<string, unknown>)|null} [fill] returns more for its entry
 *  @param {{back?: boolean}} [how] */
function createWorkspace(b, fill, { back } = {}) {
  const name = cleanName(b.name);
  if (!name) throw Object.assign(new Error("name: a short name for the project"), { status: 400 });
  const clash = !fill && sameName(workspacesView().list, name);
  if (clash) throw Object.assign(new Error(`There is already a project called ${clash.name}. Give this one another name.`), { status: 409, code: "name_taken" });
  const w = readWorkspaces();
  const old = back ? w.gone.findLast((x) => x.name === name && existsSync(x.env?.STUDIO_DATA || "") && !w.list.some((y) => y.id === x.id)) : null;
  if (old) {
    if (b.source && !existsSync(resolve(String(b.source)))) throw Object.assign(new Error("footage folder not found: " + b.source), { status: 400 });
    if (b.source) old.env.STUDIO_SOURCE = resolve(String(b.source));
    w.gone = w.gone.filter((x) => x !== old);
    w.list.push(old);
    writeWorkspaces(w);
    return { ...old, back: true };
  }
  let id = name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "project";
  if (id === "main" || id === "sample") id += "-2";  // "sample" is how an agent asks for the sample cafe (mcp.mjs)
  const taken = () => [...w.list, ...w.gone].some((x) => x.id === id) || existsSync(join(HOME_DIR, "projects", id));
  for (let n = 2; taken(); n++) id = id.replace(/-\d+$/, "") + "-" + n;
  const data = join(HOME_DIR, "projects", id);
  const source = b.source ? resolve(String(b.source)) : join(data, "footage");
  if (b.source && !existsSync(source)) throw Object.assign(new Error("footage folder not found: " + source), { status: 400 });
  for (const d of [data, join(data, "drafts"), join(data, "ready"), join(data, "projects"), source]) mkdirSync(d, { recursive: true });
  const tz = /^[A-Za-z][A-Za-z0-9_+-]*(\/[A-Za-z0-9_+-]+){0,2}$/.test(b.tz || "") ? b.tz : AUDIENCE_TZ;
  // A blank profile kit and every network off but the ones asked for: a new brand starts quiet.
  // None chosen: the common networks (BL-116: YouTube Shorts, TikTok, Instagram, Facebook, X, LinkedIn), the rest off.
  const spec = JSON.parse(readFileSync(join(ROOT, "shared", "channels.json"), "utf8")).channels, all = spec.map((c) => c.id);
  const asked = Array.isArray(b.networks) ? b.networks.filter((n) => NET_RX.test(n)) : [];
  const nets = asked.length ? asked : spec.filter((c) => tierOf(c) === "common").map((c) => c.id);
  writeFileSync(join(data, "networks.json"), JSON.stringify({ on: nets, off: all.filter((n) => !nets.includes(n)), accounts: {}, chrome: [] }, null, 2));  // a new project: no Chrome posting
  writeFileSync(join(data, "profiles.json"), JSON.stringify({ displayName: name, handle: "", networks: {} }, null, 2));
  const entry = { id, name, color: WS_COLORS.includes(b.color) ? b.color : WS_COLORS[(w.list.length + 1) % WS_COLORS.length], created: new Date().toISOString(),
    env: { STUDIO_DATA: data, STUDIO_SOURCE: source, STUDIO_DRAFTS: join(data, "drafts"), STUDIO_READY: join(data, "ready"), STUDIO_PROJECTS: join(data, "projects"),
      STUDIO_WORKSPACE: name, STUDIO_TZ: tz, STUDIO_PY: PY, STUDIO_TOOLS: TOOLS_DIR } };
  if (fill) {
    try { Object.assign(entry, fill(data, source)); }
    catch (err) { try { rmSync(data, { recursive: true, force: true }); } catch { /* a file is held: it stays, off the list */ } throw err; }
  }
  try { shareMusic(DATA, data); } catch (e) { console.error(`[music] the new project starts without: ${e.message}`); }
  w.list.push(entry);
  writeWorkspaces(w);
  return entry;
}
/** Takes a project off the list; its folders and files stay where they are, and its entry is kept to bring it back. */
function forgetWorkspace(id) {
  const w = readWorkspaces(), x = w.list.find((y) => y.id === id);
  if (!x) return;
  w.list = w.list.filter((y) => y !== x);
  w.gone = [...w.gone.filter((y) => y.id !== id), x];
  writeWorkspaces(w);
}
/* The sample cafe (server/sample.mjs): made once, then the same one again. */
const sampleProject = sampleMaker({ root: ROOT, ffmpeg: FFMPEG, home: HOME_DIR, projects: () => readWorkspaces().list, create: createWorkspace });
/* Share a project: one JSON file with what makes it this brand (name, networks, profile kit, word bank, reel plans).
   Never secrets, sign-ins, keys, footage or renders: those stay on this computer. Import makes a new project from it. */
const SHARE_FORMAT = "lazycow-project";
const shareJson = (f, d = null) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return d; } };
function wordsFile() { return RANCH ? join(ROOT, "shared", "words.json") : join(dirname(PROJECTS_DIR), "words.json"); }
function exportProject() {
  const ws = workspacesView().list.find((x) => x.id === (ACTIVE_WS?.id || "main")) || {};
  const reels = existsSync(PROJECTS_DIR) ? readdirSync(PROJECTS_DIR).filter((f) => /^[a-z0-9-]+\.json$/.test(f)).map((f) => shareJson(join(PROJECTS_DIR, f))).filter(Boolean) : [];
  const own = (name, fallback) => shareJson(join(DATA, name)) ?? (fallback ? shareJson(fallback) : null);
  return { format: SHARE_FORMAT, version: 1, exported: new Date().toISOString(), studio: "Lazycow Studio",
    name: ws.name || "Project", color: ws.color || WS_COLORS[0], tz: AUDIENCE_TZ || null,
    networks: own("networks.json"), profiles: own("profiles.json", join(ROOT, "shared", "profiles", "profiles.json")),
    words: shareJson(wordsFile(), { lines: [] }),
    reels: reels.map((r) => { const { trace, ...rest } = r; return rest; }),  // the assembly trace names this machine's paths: left out
    note: "Footage, renders, sign-ins and keys are not in this file." };
}
function importProject(bundle, name) {
  if (!bundle || bundle.format !== SHARE_FORMAT || bundle.version !== 1) throw Object.assign(new Error("not a Lazycow project file"), { status: 400 });
  const all = Array.isArray(bundle.reels) ? bundle.reels.filter((r) => r && typeof r === "object" && /^[a-z0-9-]{1,80}$/.test(r.slug || "")).slice(0, 2000) : [];
  const reels = all.filter((r) => !strayPath(r));  // a network share or a path outside the footage folder: left out (trust.mjs)
  const nets = Array.isArray(bundle.networks?.on) ? bundle.networks.on.filter((n) => /^[a-z-]+$/.test(n)) : [];
  // The project it came from may be on the list too: two of one name cannot be told apart.
  const label = freeName(workspacesView().list, cleanName(name || bundle.name || "Imported") || "Imported");
  const made = createWorkspace({ name: label, color: bundle.color, tz: bundle.tz, networks: nets });
  const data = made.env.STUDIO_DATA;
  const clean = (o) => JSON.parse(JSON.stringify(o ?? null));
  if (bundle.networks && typeof bundle.networks === "object") writeFileSync(join(data, "networks.json"), JSON.stringify({ on: nets, off: (bundle.networks.off || []).filter((n) => /^[a-z-]+$/.test(n)), accounts: clean(bundle.networks.accounts || {}) }, null, 2));
  if (bundle.profiles && typeof bundle.profiles === "object") writeFileSync(join(data, "profiles.json"), JSON.stringify(clean(bundle.profiles), null, 2));
  if (Array.isArray(bundle.words?.lines)) writeFileSync(join(data, "words.json"), JSON.stringify({ lines: plainLines(bundle.words.lines) }, null, 2) + "\n");
  for (const r of reels) writeFileSync(join(made.env.STUDIO_PROJECTS, `${r.slug}.json`), JSON.stringify(plainReel(r), null, 2));
  return { made: made.id, name: made.name, reels: reels.length, skipped: all.length - reels.length };
}
/** A request body up to `max` bytes (an imported project file can be a few MB); anything larger is refused. */
function bigBody(req, max) {
  return new Promise((ok, fail) => {
    let data = "", size = 0;
    req.on("data", (c) => { size += c.length; if (size > max) { fail(Object.assign(new Error("file too large"), { status: 413 })); req.destroy(); } else data += c; });
    req.on("end", () => { try { ok(JSON.parse(data || "{}")); } catch { fail(Object.assign(new Error("not JSON"), { status: 400 })); } });
  });
}
let learnedBand = "";  // the hour band the readings found better (BL-250), as the last plan read it
/** This project's network switches and account names over the shared channels.json (same rule as py/studio/reels.py). */
function channelsView() {
  const spec = JSON.parse(readFileSync(join(ROOT, "shared", "channels.json"), "utf8"));
  const plugins = pluginChannels(HOME_DIR);  // the networks of the plugins a person turned on, off in every project until switched on
  usePlugins(plugins);  // (the page and the plan may be asked for first: netsNow)
  spec.channels.push(...plugins);
  const own = join(DATA, "networks.json");
  const o = existsSync(own) ? JSON.parse(readFileSync(own, "utf8")) : {};
  // A project that never chose its networks (no networks.json, not the ranch): the common ones on, the rest off
  // (BL-116, the same rule as py/studio/reels.py _own_networks).
  const unset = !RANCH && !existsSync(own);
  for (const c of spec.channels) {
    // Whose account: the ranch's own (ranchWho) only in the ranch workspace; any other project sees "Your channel".
    if (RANCH && c.ranchWho) { c.who = c.ranchWho; delete c.whoJa; }
    delete c.ranchWho;
    c.tier = tierOf(c);
    if (unset) { if (c.tier === "common") delete c.off; else c.off = true; }
    if ((o.off || []).includes(c.id)) c.off = true;
    else if ((o.on || []).includes(c.id)) delete c.off;
    if (o.accounts?.[c.id]) c.account = String(o.accounts[c.id]).slice(0, 80);
    // Trial reels (py/studio/connectors/instagram_reel.py): true / false as chosen; unset = by the follower count.
    if (c.id === "instagram" && typeof o.igTrial === "boolean") c.trial = o.igTrial;
    // Your Chrome posts it only where you turned that on (autoplan.mjs chromeOn); the network's own rule goes with it.
    if (c.id === "line-oa" && Number(o.line?.friends) > 0) c.friends = Math.floor(Number(o.line.friends));  // LINE's monthly messages (lineRoom)
    if (CHROME_NETS.includes(c.id) || NO_CHROME.includes(c.id)) { c.chrome = chromeOn(c.id, o, existsSync(own) || RANCH); c.chromeNever = NO_CHROME.includes(c.id); c.rule = NET_RULES[c.id] || null; }
    if (READ_NETS.includes(c.id)) c.reads = readOn(c.id, o);  // your Chrome reads its view counts: off until turned on
  }
  const hours = bookingHours(spec, AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone, learnedBand);  // when Plan posts books each one
  for (const c of spec.channels) c.hours = hours[c.id];
  return spec;
}
/** What the page is told about each network, with the plugins as they are at this moment. Also run once at the start, for the plan. */
const netsNow = () => { usePlugins(pluginChannels(HOME_DIR)); return pageNets(); };
netsNow();
/** The networks your Chrome posts on now (channelsView's chrome flags). */
const chromeNets = () => (channelsView().channels || []).filter((c) => c.chrome).map((c) => c.id);
/** Why the helper may not post on this network, or "" (X never; the others only where Chrome posting is on). */
function chromeRefusal(network) {
  const name = channelsView().channels.find((c) => c.id === network)?.name || network;
  if (NO_CHROME.includes(network)) return `${name} forbids posting by a script in the browser and may suspend the account for it, so the studio does not do it. Post it yourself (the file and the words are ready in Posting), or connect it: Settings › Accounts › ${name}.`;
  if (!CHROME_NETS.includes(network)) return "";
  return chromeNets().includes(network) ? "" : `Your Chrome does not post on ${name}: it is set to "You post it" (Settings › Accounts). The file and the words are ready in Posting.`;
}
function setNetwork(id, { on, account, trial, chrome, friends, reads }) {
  const own = join(DATA, "networks.json"), existed = existsSync(own) || RANCH;
  let o = existsSync(own) ? JSON.parse(readFileSync(own, "utf8")) : {};
  // The Chrome list is written out the first time the file is written, from what it means now (30 Nov 2026 review: on a
  // new install the first on/off switch wrote a file with no "chrome" key, which then read as "an older project": every
  // Chrome network but X on).
  if (!Array.isArray(o.chrome)) o.chrome = CHROME_NETS.filter((n) => chromeOn(n, o, existed));
  // The same for on and off (28 Dec 2026): on a new install the first switch wrote only itself, and every network that is
  // off until chosen (Threads, LINE, Bluesky ...) read as on.
  if (!existed) for (const c of channelsView().channels) { const list = c.off ? "off" : "on"; o[list] = [...(o[list] || []), c.id]; }
  o.on = o.on || []; o.off = o.off || []; o.accounts = o.accounts || {};
  if (typeof on === "boolean") {  // an account name, the Chrome switch or LINE's friends leave on/off as they were
    o.on = o.on.filter((x) => x !== id); o.off = o.off.filter((x) => x !== id);
    (on ? o.on : o.off).push(id);
  }
  // a new account name (an account replaced) starts its "since": reach and Plan posts judge only its own posts
  if (typeof account === "string") o = withAccount(o, id, account.trim() ? cleanName(account) : "");
  if (id === "instagram" && trial !== undefined) { if (typeof trial === "boolean") o.igTrial = trial; else delete o.igTrial; }
  if (typeof chrome === "boolean") o = withChrome(o, id, chrome, existed);
  if (typeof reads === "boolean") o = withReads(o, id, reads);
  if (id === "line-oa" && friends !== undefined) { if (friends > 0) o.line = { ...(o.line || {}), friends }; else delete o.line; }
  writeWhole(own, JSON.stringify(o, null, 2));
}

/* A one-off studio CLI call in its own process. It never blocks the server (other requests, the live updates and
   the page keep going while it runs) and is stopped after timeoutMs; a stopped call reads as failed. */
async function py(args, timeoutMs = 60_000) {
  const r = await PYTHON.run(["studio", ...args], { timeoutMs });
  if (r.startError) return { code: null, out: r.out, err: `studio ${args[0]} could not start Python: ${r.startError.message}` };
  return { code: r.late ? null : r.code, out: r.out, err: r.late ? `studio ${args[0]} took longer than ${Math.round(timeoutMs / 1000)} seconds and was stopped` : r.err };
}
/** A CLI call that prints `RESULT {json}`; does not block the server while Python starts. Stopped after timeoutMs. */
async function pyResult(args, input, timeoutMs = 180_000, env = ENV) {
  const r = await PYTHON.run(["studio", ...args], { input, timeoutMs, env });
  if (r.startError) throw Object.assign(new Error(`studio ${args[0]} could not start Python: ${r.startError.message}`), { status: 500 });
  if (r.late) throw Object.assign(new Error(`studio ${args[0]} took longer than ${Math.round(timeoutMs / 1000)} seconds and was stopped. Try again.`), { status: 504 });
  const said = r.code === 0 ? resultOf(r.out) : undefined;
  if (said !== undefined) return said;
  throw new Error(lastError(r.err) || `studio ${args[0]} failed`);
}

/* ---------- research (Firecrawl, py/studio/research.py) ----------
   Each request is its own short Python process (the request JSON on stdin, `RESULT {...}` on stdout), so a
   slow web read never holds up the footage helper. Synchronous with a timeout per action; the same request
   asked twice while it runs shares one run (a double click does not spend credits twice). */
const RESEARCH = { ideas: 120_000, "site-check": 150_000, page: 120_000, events: 120_000, links: 150_000, status: 30_000, "check-key": 30_000 };
const researchOnce = shareRuns();
function research(action, input = {}) {
  const timeoutMs = RESEARCH[action] || 120_000;
  return researchOnce(action + " " + JSON.stringify(input), () => PYTHON.result("studio.research", action, input, {
    timeoutMs, start: "Research", name: "research",
    late: `Research took longer than ${Math.round(timeoutMs / 1000)} seconds and was stopped. Try again; pages already read come back from the cache.`,
  }));
}
/* Reply to these today (BL-100, py/studio/engage.py): recent Japanese Bluesky posts in the project's topics worth a reply by
   hand, and accounts worth following. Read-only (GETs to Bluesky; nothing is posted, liked or followed); cached an hour in
   <data>/engage. One run at a time: a second ask while one runs shares it. */
const engageOnce = shareRuns();
const engage = (action, input = {}) => engageOnce("engage", () => PYTHON.result("studio.engage", action, input, {
  timeoutMs: 90_000, start: "The reply list", name: "engage", late: "Reading Bluesky took longer than 90 seconds and was stopped. Try again.",
}));
/* One short Python process per call, JSON on stdin; its last stdout line is the JSON answer ({error} is a 400).
   words: the approved words (py/studio/wording.py): the bank, a fresh draw for a reel, lines the owner adds, AI
   suggestions a person must approve. planCheck: a reel's plan before it renders (py/studio/plancheck.py). */
const words = (action, input = {}, timeoutMs = 60_000) => pyJson("studio.wording", "Words", action, input, timeoutMs);
const planCheck = (action, input = {}) => pyJson("studio.plancheck", "The plan check", action, input, 60_000);
/** Approve's words-and-picture gate (trust.mjs wordsRefusal): the reason from the reel's AI review, or null when it
    found none, the render changed since, or a person checked the words. Shared by Approve and the plan check. */
/* A re-cut already searched the footage for this reel's captions and found nothing clearly better, and the review has
   not changed since (the same rule as py/studio/versions.py _searched, kept 14 days). */
function recutSearched(bare) {
  let at;
  try { at = statSync(join(DATA, "versions", bare, "searched.json")).mtimeMs; } catch { return false; }
  if (Date.now() - at > 14 * 864e5) return false;
  try { return statSync(join(DATA, "ai", "reviews", `${bare}.json`)).mtimeMs <= at; } catch { return true; }
}
function reviewAndStamp(bare) {
  let review = null, stamp = "";
  try { review = JSON.parse(readFileSync(join(DATA, "ai", "reviews", `${bare}.json`), "utf8")); } catch { review = null; }
  try { const st = statSync(join(RENDERS, `story-${bare}`, `${bare}_9x16.mp4`)); stamp = `${st.size}-${Math.floor(st.mtimeMs / 1000)}`; } catch { stamp = ""; }
  return { review, stamp };
}
function wordsGate(bare, checked = false) {
  const { review, stamp } = reviewAndStamp(bare);
  return wordsRefusal(review, stamp, checked, recutSearched(bare));
}
const visitsPy = (action, input = {}) => pyJson("studio.visits", "Website visits", action, input, 90_000);
const footMapPy = (input = {}) => pyJson("studio.footmap", "The footage map", "map", input, 180_000);
const seenOnce = shareRuns();  // some seconds of work: two pages asking at once share it
const seenPy = () => seenOnce("seen", () => pyJson("studio.seen", "What viewers saw", "report", {}, 180_000));
const replayPy = () => seenOnce("replay", () => pyJson("studio.replay", "The replay", "report", {}, 180_000));
const eyesPy = (action, input = {}) => pyJson("studio.eyes", "The closer look", action, input, 30_000);
const enginePy = (action, input = {}) => pyJson("studio.engines", "The render engine", action, input, 30_000);
const voicePy = (action, input = {}) => pyJson("studio.natural_voice", "The voice", action, input, action === "sample" ? 240_000 : 60_000);
const websitePy = (action, input = {}) => pyJson("studio.website", "The website snippets", action, input, 400_000);
const searchesPy = (input) => pyJson("studio.searchconsole", "Search Console", "queries", input, 60_000);
const gbpPy = (input, action = "performance") => pyJson("studio.gbp", "The Google Maps listing numbers", action, input, 60_000);
const shortPy = (action, input = {}) => pyJson("studio.shortlinks", "Short links", action, input, 120_000);
const mentionsPy = (input) => pyJson("studio.mentions", "Mentions", "read", input, 180_000);
async function pyJson(mod, what, action, input, timeoutMs) {
  const run = await PYTHON.run([mod, action], { input: JSON.stringify(input), timeoutMs });
  if (run.startError) throw Object.assign(new Error(`${what} could not start Python: ${run.startError.message}`), { status: 500 });
  let r = null;
  try { r = JSON.parse(run.out.trim().split(/\r?\n/).pop() || ""); } catch { r = null; }
  if (!r) throw Object.assign(new Error(lastError(run.err) || `${mod} ${action} failed`), { status: 500 });
  if (r.error) throw Object.assign(new Error(r.error), { status: 400 });
  return r;
}
/** The body fields each research action takes (anything else is dropped before Python sees it). */
function researchInput(action, b) {
  const out = {};
  const bad = (msg) => Object.assign(new Error(msg), { status: 400, code: "bad_input" });
  if (b.fresh === true) out.fresh = true;
  if (action === "ideas") {
    if (b.topic !== undefined && b.topic !== null) {
      if (typeof b.topic !== "string" || b.topic.length > 120) throw bad("topic: a few words, at most 120 characters.");
      out.topic = b.topic.replace(/[\u0000-\u001f]/g, " ").trim();
    }
    if (b.days !== undefined && b.days !== null) out.days = b.days;
    if (b.own === true) out.own = true;
  } else if (action === "events") {
    if (b.days !== undefined && b.days !== null) out.days = b.days;
  } else if (action === "page" || action === "site-check") {
    if (b.url !== undefined && b.url !== null && b.url !== "") {
      if (typeof b.url !== "string" || b.url.length > 2000) throw bad("url: a web address starting with https://");
      out.url = b.url.trim();
    }
    if (action === "page" && !out.url) throw bad("Paste the page's address, starting with https://");
  }
  return out;
}

/* ---------- performance (py/studio/perf.py + learn.py, docs/perf-api.md) ----------
   How each reel did on each network, what worked, what to try next. Same shape as research: one short Python
   process per call (request JSON on stdin, `RESULT {...}` on stdout); the same request asked twice while it
   runs shares one run. Read-only towards the networks: nothing here posts, suggestions only steer drafts. */
const PERF_TIMEOUT = { collect: 180_000, import: 60_000 };
const PERF_NUMBERS = ["views", "likes", "comments", "shares", "saves", "watch_time_s", "avg_view_pct", "avg_view_s", "completion_pct", "followers_gained", "reach"];
const perf = (action, input = {}) => pyRun("studio.perf", action, input, PERF_TIMEOUT[action] || 60_000, "Performance");
/* One short Python module call: request JSON on stdin, `RESULT {...}` on stdout; the same call asked twice while it
   runs shares one run. Used by performance (studio.perf) and comments (studio.comments). */
const runOnce = shareRuns();
const pyRun = (module, action, input, limit, what) => runOnce(module + " " + action + " " + JSON.stringify(input), () => PYTHON.result(module, action, input, {
  timeoutMs: limit, start: what, name: module, late: `Reading the numbers took longer than ${Math.round(limit / 1000)} seconds and was stopped. Try again.`,
}));
/* Product videos (py/studio/product.py): one short Python call per request, the request JSON on stdin and `RESULT {...}`
   on stdout, like research. A kit's download can take minutes (its recordings are re-encoded), so fetch waits longest. */
const PV_TIMEOUT = { fetch: 15 * 60_000, add: 15 * 60_000, review: 320_000, mushi: 12 * 60_000, "mushi-signin": 5 * 60_000 };
/** The kits a product video is being made of now: they are not changed under their render. */
const pvBusy = () => [...new Set([...jobs.values()].filter((j) => j.kind === "product" && ["queued", "running"].includes(j.status)).map((j) => pvParse(j.slug)?.name).filter(Boolean))];
/* One change to the product kits at a time: a kit being filled is not edited, replaced or rendered half way. A step that
   fails lets the next one go on. */
let pvTail = Promise.resolve();
function pvTurn(step) {
  const mine = pvTail.then(step);
  pvTail = mine.catch(() => {});
  return mine;
}
function pvRun(action, input = {}) {
  const timeoutMs = PV_TIMEOUT[action] || 60_000;
  return PYTHON.result("studio.product", action, input, {
    timeoutMs, start: "Product videos", name: "studio.product",
    late: `The product video step "${action}" took longer than ${Math.round(timeoutMs / 60_000)} minutes and was stopped. Try again.`,
  });
}
/* A product render's encoding (py/studio/product_encoding.py) as sent by the page, the API or MCP: only its shape here
   (an object of fields, not too long); Python checks every field against its range and the preset's store. */
function pvEncoding(v) {
  if (v === undefined || v === null) return { ok: true, value: undefined };
  if (typeof v !== "object" || Array.isArray(v)) return { ok: false, error: "encoding: an object of encoding fields (docs/openapi.yaml ProductEncoding)." };
  if (JSON.stringify(v).length > 4000) return { ok: false, error: "encoding: too long." };
  return { ok: true, value: v };
}
const pvFail = (res, e) => send(res, e.status || 500, { error: e.message, code: e.code || "error", ...(e.errors ? { errors: e.errors } : {}) });
/** The fields each performance action takes (anything else is dropped before Python sees it; Python checks values). */
function perfInput(action, b) {
  const out = {};
  if (action === "collect") {
    if (b.fresh === true) out.fresh = true;
    if (Array.isArray(b.post_ids)) out.post_ids = b.post_ids.filter(Number.isInteger).slice(0, 500);
  } else if (action === "manual") {
    out.post_id = b.post_id;
    for (const k of PERF_NUMBERS) if (b[k] !== undefined && b[k] !== null && b[k] !== "") out[k] = b[k];
    if (typeof b.at === "string") out.at = b.at.slice(0, 40);
    if (typeof b.note === "string") out.note = b.note.replace(/[\u0000-\u001f]/g, " ").slice(0, 200);
  } else if (action === "related") {
    // A Short's Related video was set (or cleared) by hand in YouTube Studio: the API can neither set nor read it.
    if (typeof b.id === "string") out.id = b.id.slice(0, 20);
    out.done = b.done !== false;
  } else if (action === "import") {
    if (typeof b.network === "string") out.network = b.network.slice(0, 30);
    if (typeof b.csv === "string") out.csv = b.csv;
    if (b.mapping && typeof b.mapping === "object" && !Array.isArray(b.mapping)) {
      out.mapping = Object.fromEntries(Object.entries(b.mapping).filter(([k, v]) => typeof v === "string" && k.length <= 200).slice(0, 40));
    }
    if (b.post_id !== undefined && b.post_id !== null && b.post_id !== "") out.post_id = b.post_id;
    if (b.dry_run === true) out.dry_run = true;
  }
  return out;
}
/** Query string -> input for the GET actions. */
function perfQuery(action, q) {
  const out = {};
  if (action === "get") out.slug = q.get("slug") || "";
  if (action === "table" && /^\d{1,3}$/.test(q.get("days") || "")) out.days = Math.min(365, Number(q.get("days")));
  if (action === "channel" && q.get("fresh") === "1") out.fresh = true;
  if ((action === "summary" || action === "suggest" || action === "times") && /^[a-z-]{1,30}$/.test(q.get("network") || "")) out.network = q.get("network");
  if (action === "suggest") {
    if (/^\d{1,2}$/.test(q.get("n") || "")) out.n = Number(q.get("n"));
    if (/^(0(\.\d+)?|1(\.0+)?)$/.test(q.get("explore") || "")) out.explore = Number(q.get("explore"));
    if (/^\d{1,9}$/.test(q.get("seed") || "")) out.seed = Number(q.get("seed"));
  }
  return out;
}
/* At most hourly: read the live posts whose next checkpoint (1 h, 24 h, 72 h, 7 d, 28 d) has come. Python keeps
   the last run time, so a restart does not read twice; a network that fails is retried the next hour. */
/* The numbers change at most hourly, but every look at Results started a Python process per panel: 1.5-12 s each
   while a render held the processor, and one (summary) past its 60 s limit, so the page took 73 s to fill and two
   panels said "could not be read" (15 Nov). The last answer is kept and served at once; one older than PERF_FRESH is
   served and read again behind it. New numbers (collect, import, typed in) clear it; the hourly read warms it. */
const PERF_FRESH = 10 * 60_000;
const PERF_CACHED = new Set(["summary", "suggest", "status", "reach", "table", "channel", "insights", "times"]);
const perfCache = new Map();  // "action input" -> { at, data }
function perfCached(action, input) {
  if (!PERF_CACHED.has(action) || input.fresh) {
    const run = perf(action, input);
    if (action === "channel") run.then((data) => perfCache.set(`channel ${JSON.stringify({})}`, { at: Date.now(), data }), () => {});
    return run;
  }
  const key = `${action} ${JSON.stringify(input)}`, hit = perfCache.get(key);
  const read = () => perf(action, input).then((data) => { if (!data?.partial) perfCache.set(key, { at: Date.now(), data }); return data; });
  if (!hit) return read();
  if (Date.now() - hit.at > PERF_FRESH) read().catch(() => { /* keep the last answer; the next look tries again */ });
  return Promise.resolve(hit.data);
}
/** What Results asks for when it opens, read one after another (never six Pythons at once). */
async function warmPerf() {
  if (QUIET) return;
  for (const [a, q] of [["summary", ""], ["suggest", "n=3"], ["reach", ""], ["table", "days=90"], ["status", ""], ["channel", ""], ["insights", ""], ["times", ""]]) {
    try { const input = perfQuery(a, new URLSearchParams(q)); perfCache.delete(`${a} ${JSON.stringify(input)}`); await perfCached(a, input); } catch { /* the page reads it itself */ }
  }
}
setTimeout(warmPerf, 90_000);
/** Footage's three slow looks (By subject, Repeats, By day), read once after a start, one after another. */
async function warmFootage() {
  if (QUIET) return;
  const day = daysLook(new URLSearchParams("limit=80&each=4"));
  for (const [key, read] of [["map 3", () => footMapPy({ over: 3 })], ["seen", seenPy], [JSON.stringify(day), () => askWorker(day)]]) {
    try { await footLooks.get(key, read); } catch { /* the page reads it itself */ }
  }
}
setTimeout(warmFootage, 150_000);
async function tickPerf() {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  try { await perf("collect", { timer: true }); } catch { /* offline or a network refused; the next hour tries again */ }
  forgetSharedReads(); tellChanged();  // the scores and the forecasts are made of these numbers, also those an open page read ahead
  warmPerf();
  // The networks without an API (TikTok, Pinterest, Google Maps, LinkedIn): read in your Chrome only where a person turned that on (mayRead), and only
  // while the helper is already connected to it. The timer never opens a connect page or asks for a click. X is never opened.
  if (extensionConnected()) { if (mayRead(channelsView().channels).length) startPerfBrowser({ why: "timer" }); checkBooked().catch(() => {}); }
}
/* Once a day: are the LinkedIn bookings still good on LinkedIn? It drops a post whose video it could not keep and only
   its own scheduled list says so (three lost between 22 Nov and 13 Dec 2026, one more caught before its day). */
let bookedChecked = 0;
async function checkBooked() {
  const pageId = LINKEDIN_PAGE;
  if (!pageId || Date.now() - bookedChecked < 20 * 3600e3 || !chromeNets().includes("linkedin")) return null;  // part of booking there: only where your Chrome posts
  const all = (await ask({ cmd: "posts" })).filter((p) => p.network === "linkedin");
  const rows = all.filter((p) => p.status === "scheduled" && Date.parse(p.at) > Date.now() + 10 * 60e3);
  if (!rows.length) return null;
  const ms = manifests();
  const items = rows.map((p) => ({ post_id: p.id, slug: p.slug, at: p.at, hint: postFor(ms.find((m) => m.slug === p.slug), "linkedin")?.text || "",
    known: all.filter((o) => o !== p && o.slug === p.slug && !["planned", "queued", "scheduled", "posted"].includes(o.status)).length })).filter((x) => x.hint);
  if (!items.length) return null;  // every booking is another project's
  bookedChecked = Date.now() - 18 * 3600e3;  // not read (signed out, a timeout): again in two hours
  const out = await inLane(() => withLimit(checkLinkedInBooked({ home: HOME_DIR, items, pageId }), 5 * 60e3, "Checking LinkedIn's bookings"));
  if (out.some((r) => ["booked", "error", "unseen"].includes(r.state))) bookedChecked = Date.now();
  console.log(`[linkedin] bookings on its own list: ${out.map((r) => `${r.slug} ${r.state}${r.message ? ` (${r.message})` : ""}`).join(", ")}`);
  for (const r of out) if (r.state === "error") await ask({ cmd: "live", action: "refused", id: r.post_id, why: "LinkedIn's scheduled list says it could not keep the video, so this post will not go out" });
  return out.map(({ post_id, slug, at, state, message }) => ({ post_id, slug, at, state, message }));
}
setTimeout(tickPerf, 5 * 60_000);
setInterval(tickPerf, 60 * 60_000);

/* ---------- comments (py/studio/comments.py): what people write under the posts, and the owner's replies ----------
   Hourly: read new comments on YouTube, Bluesky and the Facebook Page; when the owner turned on "Answer questions by
   myself", plain questions get the owner's own saved answers (rules in the module). Everything else waits for a person. */
const COMMENTS_TIMEOUT = { check: 120_000, reply: 60_000 };
const comments = (action, input = {}) => pyRun("studio.comments", action, input, COMMENTS_TIMEOUT[action] || 30_000, "Comments");
async function tickComments() {
  if (QUIET) return;
  try {
    const v = await comments("check", { timer: true });
    writeEvent("comments", { counts: v.counts, new: v.new || 0, autoSent: (v.autoSent || []).length });
  } catch { /* a network refused or the studio is offline: the next hour tries again */ }
}
setTimeout(tickComments, 7 * 60_000);
setInterval(tickComments, 60 * 60_000);

/* ---------- Runs by itself (Post › Runs by itself; settings in py/studio/live.py, plan rules in server/autoplan.mjs) ----------
   Hourly: tidy failures a newer booking replaced, ask YouTube and Facebook whether due posts went out. Daily: check the
   sign-ins posts depend on, and book the next days' posts from the approved reels. Every run leaves a line in
   autopost-runs.json (shown on the page) and a note on the Log; nothing here approves a reel, except explainers that
   pass every check when the person turns that on (approveExplainers). */
const AUTO_FILE = join(HOME_DIR, "autopost-runs.json");
function autoRuns() { try { return JSON.parse(readFileSync(AUTO_FILE, "utf8")) || {}; } catch { return {}; } }
function noteRun(what, data) {
  const s = autoRuns();
  s[what] = { when: new Date().toISOString(), day: localDay(), ...data };
  try { writeWhole(AUTO_FILE, JSON.stringify(s)); } catch { /* best effort */ }
  return s[what];
}
const settleJob = async (j, ms) => { const t0 = Date.now(); while (j && ["queued", "running"].includes(j.status) && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 2000)); return j; };
const jobError = (j) => (j?.lines || []).slice(-1)[0] || j?.label || j?.status || "did not finish";
/* The newest change the loop applied (<data>/lessons.jsonl, studio.learn.note_lesson; BL-112), or null. 30 Nov 2026: Home
   names this one change and why, instead of counting "lessons applied this week" (server/lessons.mjs). */
function lastLesson() {
  try { return newestLesson(readFileSync(join(DATA, "lessons.jsonl"), "utf8")); } catch { return null; }
}
const liveSettings = () => ask({ cmd: "live", action: "settings" });
/* A check that calls YouTube or Facebook runs as its own process, so the studio's helper is never held up by a network. */
async function liveTask(action, ms = 5 * 60e3) {
  const j = await settleJob(startTask(`live-${action}`, "live", ["live", action]), ms);
  return j?.status === "done" ? j.result : { error: jobError(j) };
}
let checking = null;
function runChecks({ health = false } = {}) {
  if (QUIET) return Promise.resolve(null);  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  if (checking) return checking;
  checking = (async () => {
    const st = await liveSettings();
    const out = {};
    if (st.tidy.on) out.tidy = await ask({ cmd: "live", action: "tidy" }).catch((e) => ({ error: e.message }));
    if (st.verify.on) out.check = await liveTask("check");
    noteRun("check", { seen: out.check?.seen?.length || 0, missing: out.check?.missing || [], failed: out.check?.failed || [],
      replaced: out.tidy?.replaced?.length || 0, error: out.check?.error || out.tidy?.error || null });
    for (const id of [...(out.check?.missing || []), ...(out.check?.failed || [])]) writeEvent("note", { text: `Post ${id} did not go out as booked: see Post › Needs a look.` });
    const last = autoRuns().health;
    // Once a day, or every hour while something is red: 24 Nov a YouTube "sign-in refused" from the morning stayed in
    // the Needs-you bar all day after YouTube was connected again.
    const stillBad = (last?.items || []).some((i) => i.level === "bad");
    if (st.health.on && (health || !last || last.day !== localDay() || stillBad)) {
      const h = await liveTask("health", 2 * 60e3);
      noteRun("health", { items: h.items || [], error: h.error || null });
    }
    return out;
  })().finally(() => { checking = null; });
  return checking;
}
setTimeout(() => runChecks().catch((e) => console.error(`[checks] ${e.message || e}`)), 3 * 60_000);
setInterval(() => runChecks().catch((e) => console.error(`[checks] ${e.message || e}`)), 60 * 60_000);

/* Which networks can book right now: the Chrome ones while the helper is linked to your Chrome, the API ones while connected. */
async function autoReady() {
  const [conns, yt, ownUp] = await Promise.all([ask({ cmd: "connections", port: PORT }).catch(() => ({})), ask({ cmd: "yt_status" }).catch(() => ({})), ownBrowsersReady()]);
  return readyMap({ conns, ytConnected: !!yt.connected, chrome: extensionConnected(), chromeNets: chromeNets(), own: OWN_BROWSERS, ownUp });
}
/* What the planner ranks and skips by (BL-055): each reel's score (/api/perf/scores) and the networks Learn › Reach
   marks stalled. Either can be missing (no numbers yet, a slow read): the plan then runs as it did. */
async function planSignals(st) {
  const [sc, reach, times] = await Promise.all([
    st.rankByScore === false ? null : ask({ cmd: "perf_read", action: "scores" }).catch(() => null),
    st.skipStalled === false ? null : perfCached("reach", {}).catch(() => null),
    perf("times", {}).catch(() => null)]);  // BL-250: the hour band the readings found better, if any
  learnedBand = times?.best?.hour || "";
  // `rank`: the score while it goes with views, else the learned model's expected result (predict.py RANK_TRUST, BL-109).
  // Never mix the two scales: under learned ranking a reel with no learned value is left unranked (it sorts last),
  // not given its 0-100 score.
  const learned = sc?.rankBy === "learned";
  const scores = Object.fromEntries(Object.entries(sc?.scores || {}).map(([k, v]) => [k.replace(/^story-/, ""), learned ? v?.rank : v?.rank ?? v?.score]).filter(([, v]) => Number.isFinite(v)));
  return { scores, bestHour: learnedBand, stalled: (reach?.networks || []).filter((n) => n.stalled).map((n) => n.network),
    unearned: (reach?.networks || []).filter((n) => n.unearned).map((n) => ({ network: n.network, ...n.unearned })),  // ten posts, almost no one
    // measured posts on the account in use now, all at nothing, too early to call stalled (BL-157)
    unseen: (reach?.networks || []).filter((n) => !n.stalled && n.verdict === "none" && Number(n.measured) > 0).map((n) => n.network) };
}
/* Runs by itself › Approve explainers that pass the fact check (studio.live "explainers.approve", off by default; owner
   27 Nov 2026: "approve all for me ... and automate it"). Before the day's plan books, the rendered explainers that pass
   every check are approved (py/studio/explainer.py approve_checked: the render is of the script as it is now, its QA
   passed, every number on screen comes from a sourced fact, no face without consent); the rest wait in Review, each with
   its reason, kept in autopost-runs.json "approve" for the panel. Reels made from footage are never approved here. */
async function approveExplainers(why = "timer") {
  if (QUIET || !(await liveSettings()).explainers?.approve) return null;
  try {
    // An explainer whose render is queued or running waits for that render (it replaces the one there now).
    const rendering = [...jobs.values()].filter((j) => j?.slug && ["queued", "running"].includes(j.status)).map((j) => j.slug).filter((x) => isSlug(x));
    // A person took the answer back (studio.review_actions TAKEN_BACK): it waits for a person, never for this.
    const back = new Set((await reviewRows()).filter((x) => x.status === "rendered" && x.notes === "answer taken back").map((x) => x.slug.replace(/^story-/, "")).filter((x) => isSlug(x)));
    const wait = [...new Set([...rendering, ...back])];
    const r = await pyResult(["explainer", "approve-checked", ...(wait.length ? ["--rendering", wait.join(",")] : [])], null, 20 * 60_000);
    const approved = r.approved || [], held = (r.held || []).slice(0, 60).map((/** @type {any} */ h) => (back.has(h.slug) && !rendering.includes(h.slug) ? { ...h, why: "you took your answer back: it waits for you" } : h));
    const run = noteRun("approve", { why, approved, held, error: null });
    if (approved.length) writeEvent("note", { text: `Approved ${approved.length} explainer${approved.length === 1 ? "" : "s"} that pass the fact check by itself${held.length ? `; ${held.length} wait in Review (Post › Runs by itself)` : ""}.` });
    return run;
  } catch (e) {
    console.error(`[auto-approve] ${e.message || e}`);
    return noteRun("approve", { why, approved: [], held: [], error: String(e.message || e).split(/\r?\n/)[0].slice(0, 300) });
  }
}
/* What each network's viewers have seen (studio.seen), for both planners; null when the person turned it off. Without it a
   plan runs as before, and says so in the log. It takes seconds, so the service that answers the pages is not asked. */
async function seenBook() {
  if ((await liveSettings()).plan.skipSeen === false) return null;
  return askWorker({ cmd: "seen", book: true }).catch((e) => { console.error(`[plan] what viewers saw not read (${e.message || e}): repeats are not refused this run`); return null; });
}
/* A reel nobody will see (rejected, or marked "Don't post") may have asked a question: the reel that answers it is made
   again without the answer (py/studio/asking.py after_gone; an approved one stays, and Today says so). */
async function questionGone(slug) {
  const { again = [] } = await ask({ cmd: "asks", action: "gone", slug }).catch((e) => { console.error(`[asks] ${slug}: ${e.message || e}`); return {}; });
  for (const s of again) try { startRender(s, "build", { fresh: true, unlessApproved: true }); } catch (e) { console.error(`[asks] ${s}: ${e.message || e}`); }
}
/* The next days' bookings from the approved reels (server/autoplan.mjs). confirm: false = what it would book. */
let planning = null;
/** days: how far a proposal looks (confirm: false); the daily plan itself keeps to its setting. */
async function autoPlan({ confirm = true, why = "timer", days = 0 } = {}) {
  if (planning) return confirm ? { busy: true } : planning.then(() => autoPlan({ confirm: false, why, days }));
  const run = (async () => {
    if (confirm) await approveExplainers(why);  // explainers that pass every check join the approved reels first (off by default)
    const st = (await liveSettings()).plan;
    const tz = AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const [rows, posts, ready, sig] = await Promise.all([reviewRows(), ask({ cmd: "posts" }), autoReady(), planSignals(st)]);
    const spec = channelsView();
    const chosen = (st.networks.length ? st.networks : AUTO_NETS).filter((n) => AUTO_NETS.includes(n) && !switchedOff(n, spec));
    const approved = new Set(rows.filter((r) => r.status === "approved").map((r) => r.slug.replace(/^story-/, "")));
    const busy = (slug) => ["queued", "running"].includes(jobs.get(slug)?.status);
    let ms = manifests().filter((m) => approved.has(m.slug) && !HOUSE.includes(m.slug) && !busy(m.slug));
    // BL-186: each reel's freshness and clips (studio.novelty), and the clips of reels already booked, for the order
    // (worn reels last) and the spacing (no two reels sharing their clips a day apart on one network).
    const bookedSlugs = posts.filter((r) => r.network !== "all" && ["scheduled", "queued", "planned", "posted"].includes(r.status)).map((r) => r.slug.replace(/^story-/, ""));
    const inputs = await ask({ cmd: "plan_inputs", slugs: [...new Set([...ms.map((m) => m.slug), ...bookedSlugs])] })
      .catch((e) => { console.error(`[auto-plan] freshness and clips not read (${e.message || e}): planned by score only this run`); return {}; });
    const seen = await seenBook();
    const footage = Object.fromEntries(Object.entries(inputs || {}).map(([k, v]) => [k, v?.clips || []]));
    const after = asksFirst(inputs);
    const reels = ms.map((m) => ({ slug: m.slug, headline: headlineOf(m, m.channels?.[0]), networks: chosen.filter((n) => fitsNetwork(m, n, spec)),
      score: sig.scores[m.slug], seconds: m.durationSec, fresh: inputs?.[m.slug]?.fresh, clips: inputs?.[m.slug]?.clips }));
    const plan = planAhead({ reels, networks: chosen.filter((n) => ready[n]), posts, timeZone: tz, line: { friends: spec.channels.find((c) => c.id === "line-oa")?.friends || 0 }, aheadDays: (!confirm && days) || st.aheadDays,
      tiktokAheadDays: st.tiktokAheadDays, youtubeLeft: Math.max(0, YT_PER_DAY - autoReplaceState().yt), stalled: sig.stalled, unearned: sig.unearned || [], unseen: sig.unseen || [], themeDays: st.themeDays ?? 3,
      slots: postSlots(spec, tz, sig.bestHour), perDay: { tiktok: st.tiktokPerDay ?? 1 }, gaps: { tiktok: st.tiktokEvery ?? 1 }, footage, after, seen, perWeek: st.perWeek ?? PER_WEEK, explainerSlot: st.explainerSlot === true });  // channels.json hours, every 4th booking at another one (BL-102); TikTok up to 4 a day
    const waiting = chosen.filter((n) => n in ready && !ready[n]);  // Instagram without its connection is not waited on
    if (!confirm) return { dryRun: true, ...plan, waiting, approved: reels.length, days: days || st.aheadDays };
    for (const s of plan.skipped.filter((x) => x.stalled || x.unearned)) console.log(`[auto-plan] ${s.network} ${s.why}`);
    const batch = { signin: new Set() };
    let booked = 0;
    for (const p of plan.plan) {
      try {
        const chan = p.network === "youtube" ? "youtube-shorts" : p.network;
        let m = ms.find((x) => x.slug === p.slug);
        const has = (x) => (p.network === "youtube" ? (x?.channels || []).some((c) => c.name === chan && c.dir && c.videos?.length) : !!postFor(x, p.network));
        if (!has(m)) {  // the network's own files first, as Plan posts on the page does
          await ask({ cmd: "package", slug: p.slug, channels: [chan] });
          ms = manifests().filter((x) => approved.has(x.slug));
          m = ms.find((x) => x.slug === p.slug);
          if (!has(m)) { p.refused = "its files for this network could not be made"; continue; }
        }
        if (CHROME_NETS.includes(p.network)) {
          if (batch.signin.has(p.network)) { p.refused = "signed out (see the first booking)"; continue; }
          const c = await helperScheduleCheck(p.slug, p.network, p.at, { known: { rows, posts } });
          if (c.why) { p.refused = c.why; continue; }
          const j = await settleJob(startHelperSchedule({ slug: p.slug, network: p.network, at: p.at, batch }), 20 * 60e3);
          if (j?.status !== "done") { p.refused = jobError(j); continue; }
        } else if (p.network === "youtube") {
          const s = autoReplaceState(); s.yt = (s.yt || 0) + 1; saveAutoReplace(s);  // the day's upload allowance, shared with the swap
          const j = await settleJob(startUpload(p.slug, { at: p.at, privacy: "private" }), 30 * 60e3);
          if (j?.status !== "done") { p.refused = jobError(j); continue; }
        } else {
          const no = approvalRefusal(rows, p.slug);
          if (no) { p.refused = no; continue; }
          const j = await settleJob(startTask(`post-${p.slug}-${p.network}`, "post", ["publish", p.slug, p.network, "--at", p.at]), 30 * 60e3);
          if (j?.status !== "done") { p.refused = jobError(j); continue; }
        }
        booked++;
        // A booking at a test hour is a lesson being tested (BL-112): one line in <data>/lessons.jsonl, as studio.learn.note_lesson.
        if (p.test) try { appendFileSync(join(DATA, "lessons.jsonl"), JSON.stringify({ at: new Date().toISOString(), kind: "test-hour", slug: p.slug, network: p.network, when: p.at, usual: p.usual || null }) + "\n"); } catch { /* a log line never stops a booking */ }
      } catch (e) { p.refused = String(e.message || e).split(/\r?\n/)[0]; }
    }
    const refused = plan.plan.filter((p) => p.refused).map((p) => ({ slug: p.slug, network: p.network, at: p.at, why: String(p.refused).slice(0, 200) }));
    const r = noteRun("plan", { why, booked, refused, waiting, open: plan.skipped.filter((s) => s.repeats || /no approved reel/.test(s.why)).length });
    if (booked || refused.length) writeEvent("note", { text: `Booked ${booked} post${booked === 1 ? "" : "s"} by itself${refused.length ? `; ${refused.length} not booked (Post › Runs by itself)` : ""}.` });
    return r;
  })();
  planning = run.finally(() => { planning = null; });
  return run;
}
/* Every 10 minutes: the day's plan runs once after its hour (so a PC switched on late still books), and again the same
   day when Chrome was not linked the first time and is now. */
async function tickAuto() {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  try {
    const st = (await liveSettings()).plan;
    if (!st.on || planning) return;
    const last = autoRuns().plan, today = localDay();
    const due = new Date().getHours() >= st.hour && last?.day !== today;
    const chromeNow = last?.day === today && (last.waiting || []).some((n) => CHROME_NETS.includes(n)) && extensionConnected();
    if (due || chromeNow) await autoPlan({ why: due ? "timer" : "chrome linked" });
  } catch (e) { console.error(`[auto-plan] ${e.message || e}`); }
}
setTimeout(tickAuto, 4 * 60_000);
setInterval(tickAuto, 10 * 60_000);

/* ---------- AI assist (py/studio/ai.py, docs/ai-api.md) ----------
   Same shape as research: one short Python process per call (request JSON on stdin, `RESULT {...}` on stdout).
   Every paid call inside goes through one ledger with a per-reel cap, an AI total cap and the daily budget.
   `run` is a background job (STAGE / PROGRESS lines, like a render) and can queue a render when it ends. */
const AI_TIMEOUT = { status: 60_000, estimate: 120_000, review: 300_000, "last-review": 30_000, "check-key": 40_000, "save-key": 40_000, "save-caps": 20_000, credits: 60_000, "save-llm": 40_000, "llm-presets": 20_000, providers: 30_000, select: 40_000, "save-price": 20_000, voices: 40_000,
  workflow: 60_000, "workflow-apply": 60_000, "workflow-undo": 60_000, "spend-month": 30_000, health: 40_000, "health-reset": 30_000, fallback: 40_000 };
const AI_TOOLS = ["review", "sharpen", "slowmo", "living", "foley", "behind", "music", "voice"];
const AI_SETTINGS = ["fal_key", "openrouter_key", "together_key", "keys", "computer_keys", "ai_reel_cap_usd", "ai_total_cap_usd", "daily_usd_budget", "llm"];
/* The AI provider registry (shared/ai-providers.json, docs/ai-api.md): ids are checked here, names and models by py/studio/ai.py. */
const AI_PROVIDER_RX = /^[a-z0-9][a-z0-9-]{1,29}$/;
const AI_CAPABILITIES = ["voice", "music", "sfx", "upscale", "slowmo", "img2video", "bg-cut", "llm", "vision"];
/** {capability, provider, model, voice, on, reset, acceptRisk} for POST /api/ai/select, checked before Python sees it. */
function aiSelectInput(b) {
  const bad = (msg) => Object.assign(new Error(msg), { status: 400, code: "bad_input" });
  if (!AI_CAPABILITIES.includes(b.capability)) throw bad(`capability: one of ${AI_CAPABILITIES.join(", ")}.`);
  const out = { capability: b.capability };
  if (b.reset === true) return { ...out, reset: true };
  if (b.on !== undefined) { if (typeof b.on !== "boolean") throw bad("on: true or false."); out.on = b.on; }
  if (b.provider !== undefined && b.provider !== null && b.provider !== "") {
    if (typeof b.provider !== "string" || !AI_PROVIDER_RX.test(b.provider)) throw bad("provider: a provider id from /api/ai/providers.");
    out.provider = b.provider;
  }
  if (b.model !== undefined && b.model !== null) {
    if (typeof b.model !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,199}$/.test(b.model)) throw bad("model: a model id from /api/ai/providers.");
    out.model = b.model;
  }
  if (b.voice !== undefined && b.voice !== null && b.voice !== "") {
    if (typeof b.voice !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(b.voice)) throw bad("voice: a voice id from /api/ai/voices.");
    out.voice = b.voice;
  }
  if (b.acceptRisk === true) out.acceptRisk = true;
  return out;
}
/* Your own model server is saved in .env by Python while this process runs; every Python job is started with ENV, which
   took .env's STUDIO_* lines at start. Take the STUDIO_LLM_* lines again so a saved (or removed) server applies at once,
   unless the shell that started the studio set them (that still wins, as for every STUDIO_ setting). */
function syncLlmEnv() {
  let now = {};
  try { now = Object.fromEntries(readFileSync(join(OWN, ".env"), "utf8").split(/\r?\n/).map((l) => /^\s*(STUDIO_LLM_[A-Z_]+)\s*=\s*(.*)$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].trim().replace(/^["']|["']$/g, "")])); }
  catch { /* no .env: nothing set */ }
  for (const k of ["STUDIO_LLM_BASE_URL", "STUDIO_LLM_MODEL", "STUDIO_LLM_VISION_MODEL", "STUDIO_LLM_API_KEY"]) {
    if (SHELL_ENV[k]) continue;
    if (now[k]) { ENV[k] = now[k]; FILE_ENV_BASE[k] = now[k]; } else { delete ENV[k]; delete FILE_ENV_BASE[k]; }
  }
}
// The ranch overlay (shared/ranch.mjs): the owner's checkout keeps the ranch's reels in ./projects; a clone without it
// keeps them in its data folder. RANCH: the main project of a checkout with the overlay (same rule as py/studio/config.py).
const OVERLAY = ranchOverlay(ROOT, pick("STUDIO_RANCH", ""));
const PROJECTS_DIR = pick("STUDIO_PROJECTS", defaultProjectsDir(ROOT, DATA, OVERLAY));
const RANCH = isRanch(ROOT, PROJECTS_DIR, OVERLAY);
// Before 0.70 a folder left empty in .env was the program's own folder to Python: the first project's reels move to the data folder (server/bring-home.mjs).
if (!QUIET && !OVERLAY && !process.env.STUDIO_OWN_DIR) try {
  const { data, moved } = bringHomeAtStart(ROOT, SHELL_ENV, FILE_ENV_BASE);
  if (moved.length) console.log(`Moved from the program's folder to ${data}: ${moved.join(", ")}`);
} catch (e) { console.error(`The first project's older files are still beside the program: ${e.message}`); }
// A booked post's calendar file name: the ranch's own prefix from its overlay (shared/ranch/brand.json), else Lazycow's (py/studio/posting.py).
const ICS_PREFIX = (() => { if (!RANCH) return "lazycow-post"; try { return JSON.parse(readFileSync(join(ROOT, "shared", "ranch", "brand.json"), "utf8")).calendarUid || "lazycow-post"; } catch { return "lazycow-post"; } })();
/* Simple or full, and the private usage counts (server/uiprefs.mjs, BL-114 and BL-120). The ids come from the page's
   FEATURES registry (editor.html), read once here: a page id or `page:action` outside it is refused. */
const UI_FILE = join(DATA, "ui.json");
const UI_IDS = (() => { try { return featureIds(assemblePage(ROOT)); } catch { return new Set(); } })();
// A look-only studio (STUDIO_QUIET) on another studio's data folder counts and switches in memory only.
const USAGE = createUsage(join(DATA, "usage.json"), UI_IDS, { persist: !QUIET });
let uiQuietLevel = null;
process.on("exit", () => { try { USAGE.flush(); } catch { /* read-only folder: the counts of this run are lost */ } });
// An upgrade never switches off a network an existing project posted to (BL-116): see keepNetworksOnUpgrade.
const keepNets = (posted = false) => {
  try { keepNetworksOnUpgrade({ dataDir: DATA, projectsDir: PROJECTS_DIR, channels: JSON.parse(readFileSync(join(ROOT, "shared", "channels.json"), "utf8")).channels, ranch: RANCH, posted }); }
  catch (e) { console.warn("keeping this project's networks:", e.message); }
};
if (!QUIET && !RANCH) {
  keepNets();  // reels, photo posts or a long-video plan on disk
  // Booked and posted rows live in the database: ask the engine once it is up (a few tries while it starts).
  const again = async (tries = 0) => {
    if (existsSync(join(DATA, "networks.json"))) return;
    try {
      const rows = await ask({ cmd: "posts" });
      if ((Array.isArray(rows) ? rows : rows?.posts || []).some((p) => p && p.network !== "all")) keepNets(true);
    } catch { if (tries < 5) setTimeout(() => again(tries + 1), 30_000); }
  };
  setTimeout(() => again(), 15_000);
}
/** A project that has made something (reels, photo posts, long videos or posts) keeps every tool; a new one starts simple. */
async function uiDefaultLevel() {
  if (RANCH) return "full";
  try { if (madeBefore(DATA, PROJECTS_DIR)) return "full"; } catch { /* unreadable: ask the posts below */ }
  try { if ((vlogsView().parts || []).length) return "full"; } catch { /* no long videos */ }
  try {
    const rows = await Promise.race([ask({ cmd: "posts" }), new Promise((ok) => setTimeout(() => ok(null), 3000))]);
    if (rows === null) return null;  // the engine is still starting: undecided, so nothing is saved yet
    if ((Array.isArray(rows) ? rows : rows?.posts || []).length) return "full";
  } catch { /* no posts */ }
  return "simple";
}
async function uiView() {
  let saved = uiQuietLevel || readLevel(UI_FILE), undecided = false;
  if (!saved) {
    const level = await uiDefaultLevel();
    // Nothing made here and the engine still starting: simple meanwhile, and the page asks again. It said "full" and
    // then "simple" a second later, so a new project opened on every tool and dropped most of them (BL-151).
    undecided = level === null;
    // A new project's "simple" is kept, so making the first reel does not suddenly show every tool; "full" is not
    // written (it only grows from here).
    if (level === "simple" && !QUIET) { try { saved = writeLevel(UI_FILE, "simple", false); } catch { saved = { level, chosen: false }; } }
    else if (level === "simple") saved = uiQuietLevel = { level, chosen: false };
    else saved = { level: level || "simple", chosen: false };
  }
  return { level: saved.level, ...(undecided ? { undecided } : {}), defaulted: !saved.chosen, usage: USAGE.view(), picks: uiQuietPicks || readPicks(UI_FILE) };
}
let uiQuietPicks = null;  // a look-only studio keeps Make reels' ticks in memory (BL-136)
const aiOnce = shareRuns();
function ai(action, input = {}) {
  const timeoutMs = AI_TIMEOUT[action] || 120_000;
  return aiOnce(action + " " + JSON.stringify(input), () => PYTHON.result("studio.ai", action, input, {
    timeoutMs, start: "AI assist", name: "AI", late: `AI assist took longer than ${Math.round(timeoutMs / 1000)} seconds and was stopped. Try again.`,
  }));
}
/** {slug, tools, options} checked before Python sees it; anything else is dropped. */
function aiInput(b, { needTools = true } = {}) {
  const bad = (msg) => Object.assign(new Error(msg), { status: 400, code: "bad_input" });
  if (!SLUG_RX.test(b.slug || "")) throw bad("slug: lowercase letters, digits and dashes.");
  const out = { slug: b.slug };
  if (needTools) {
    if (!Array.isArray(b.tools) || !b.tools.length || !b.tools.every((t) => AI_TOOLS.includes(t))) throw bad(`tools: a list of ${AI_TOOLS.join(", ")}.`);
    out.tools = [...new Set(b.tools)];
  }
  const o = b.options && typeof b.options === "object" && !Array.isArray(b.options) ? b.options : {};
  const opt = {};
  if (o.into !== undefined && o.into !== null && o.into !== "") {
    if (typeof o.into !== "string" || o.into.length > 60 || !SLUG_RX.test(o.into)) throw bad("options.into: a new slug, e.g. day-1108-ai.");
    opt.into = o.into;
  }
  if (o.shots && typeof o.shots === "object") {
    opt.shots = {};
    for (const t of ["slowmo", "sharpen", "living", "foley"]) {
      const v = o.shots[t];
      if (v === undefined || v === null) continue;
      if (!Array.isArray(v) || v.length > 20 || !v.every((n) => Number.isInteger(n) && n >= 0 && n < 100)) throw bad(`options.shots.${t}: shot numbers counted from 0.`);
      opt.shots[t] = v;
    }
  }
  if (o.max_living !== undefined) {
    if (!Number.isInteger(o.max_living) || o.max_living < 0 || o.max_living > 5) throw bad("options.max_living: 0 to 5.");
    opt.max_living = o.max_living;
  }
  if (o.max_foley !== undefined) {
    if (!Number.isInteger(o.max_foley) || o.max_foley < 0 || o.max_foley > 12) throw bad("options.max_foley: 0 to 12.");
    opt.max_foley = o.max_foley;
  }
  if (o.fresh === true) opt.fresh = true;
  if (Object.keys(opt).length) out.options = opt;
  return out;
}
/* An AI run: beside the render queue (network, not CPU), reported through /api/events like a render. When it
   finishes and `render` was asked for, the reel it changed joins the render queue. */
function startAi(input, render) {
  const target = input.options?.into || input.slug;
  const key = `ai-${target}`;
  const prev = jobs.get(key);
  if (prev && prev.status === "running") return prev;
  const job = { slug: key, kind: "ai", status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 0, stages: input.tools.length, done: 0, of: 0, label: "pricing the AI steps" };
  jobs.set(key, job);
  const child = spawn(PY, ["-m", "studio.ai", "run"], { cwd: ROOT, env: ENV, windowsHide: true });
  let out = "", err = "";
  child.stdin.on("error", () => {});
  followJob(child, job, { changed: () => broadcast("job", job), result: false });
  child.stdout.on("data", (chunk) => { out += chunk; });
  child.stderr.on("data", (c) => { err += c; });
  const finish = (code) => {
    if (job.ended) return;
    job.ended = Date.now();
    const r = resultOf(out);
    if (r?.ok) {
      job.result = r.data;
      Object.assign(job, { status: "done", stage: job.stages, done: 1, of: 1, label: r.data.summary || "finished" });
      if (render && (r.data.notes || []).length) {
        try { startRender(r.data.slug, "build", { fresh: true }); job.label += " Rendering it now."; } catch (e) { job.lines.push(e.message); }
      }
    } else {
      job.status = "error";
      job.error = { error: r?.error || lastError(err) || `AI run failed (exit ${code})`, code: r?.code || "error" };
      job.label = job.error.error;
      job.lines.push(job.error.error);
    }
    recordJob(job);
    broadcast("job", job, true);
  };
  whenEnded(child, (code, e) => { if (e) err += e.message; finish(code); });
  child.stdin.end(JSON.stringify(input));
  return job;
}
/** The AI notes in a reel's project file and whether any needs the platform's AI label (read-only). */
function madeOf(slug) {
  try {
    const p = JSON.parse(readFileSync(join(PROJECTS_DIR, `${slug}.json`), "utf8"));
    const made = p.made && typeof p.made === "object" ? p.made : null;
    // 7 Dec 2026 (py/studio/arcs.py): the mood, story shape and shot treatments the reel was cut with, for Review's why
    const treat = (Array.isArray(p.shots) ? p.shots : []).map((s) => s && s.treat).filter((t) => typeof t === "string");
    const cut = typeof p.mood === "string" ? { mood: p.mood, arc: typeof p.arc === "string" ? p.arc : null, treat } : null;
    return made || cut ? { ...(made || {}), ...(cut ? { cut } : {}) } : null;
  } catch { return null; }
}
const AI_LABEL_TOOLS = ["living", "voice", "music"];  // py/studio/ai.py LABEL_TOOLS
function aiNotes(slug) {
  try {
    const p = JSON.parse(readFileSync(join(PROJECTS_DIR, `${slug}.json`), "utf8"));
    const notes = Array.isArray(p.ai) ? p.ai : [];
    // The rule studio.ai.needs_label and youtube.synthetic use (30 Nov 2026: AI music too, as YouTube's help page lists
    // it), so what Review says matches whether YouTube's altered-content box is ticked on upload.
    return { ai: notes, aiLabel: notes.some((n) => n && (n.label_required === true || AI_LABEL_TOOLS.includes(n.tool))), aiOf: p.ai_of || null };
  } catch { return { ai: [], aiLabel: false, aiOf: null }; }
}

/* ---------- the python helper (CLIP stays loaded) ---------- */
/* server/service.mjs looks after it: when it dies (out of memory, a bad file) or hangs, a new one starts, the question it
   was on is asked again when it only reads, and the ones behind it wait for the new helper. */
const pythonHere = () => {
  if (!existsSync(PY)) throw new Error(`Python is not set up yet (nothing at ${PY}). Run "npm run setup" once, or double-click Start Lazycow.`);
  return spawn(PY, ["-m", "studio", "service"], { cwd: ROOT, env: ENV, windowsHide: true });
};
// These change neither the reels nor the posts, so the answers shared-reads.mjs keeps stay good. Asking which accounts are
// connected used to drop them, and every page that opens asks that: the reel list was then worked out again (20 Dec 2026).
const SHARED_CMDS = new Set(["overview", "posts", "connections", "profiles", "themes", "footage", "moments", "audio_list", "log",
  "yt_status", "footage_places", "review_list", "reject_reasons", "paused_looks", "contents", "library", "ids", "asset", "review", "plugins", "asks", "openings"]);
const changesNothing = (req) => (SHARED_CMDS.has(req.cmd) && !req.action) || (req.cmd === "storyboard" && req.action !== "swap") || req.cmd === "perf_read"
  || (req.cmd === "live" && ((req.action === "settings" && !req.set) || req.action === "waiting")) || req.cmd === "tricks" || req.cmd === "explainer_mix" || req.cmd === "explainer_humanize";  // the posting page's own reads
/* How long one question may take before the helper counts as hung: a look, and work that writes (.env, in seconds). */
const askLimit = (req) => (changesNothing(req) ? limitMs(ENV.STUDIO_READ_LIMIT_S, 300) : limitMs(ENV.STUDIO_WORK_LIMIT_S, 600));
const helper = pythonService({ start: pythonHere, kill: killTree, reads: changesNothing, next: nextAsk, timeoutMs: askLimit, name: "helper",
  stopped: (why) => `The footage search stopped (${why}). Try again: it restarts by itself.` });
async function ask(req) {
  if (!changesNothing(req)) { forgetSharedReads(); DUE.forget("post-due"); }  // an approval lets a post that waited go out
  return helper.ask(req);
}

/* Make reels' picking runs in a second service of its own (29 Nov 2026): each theme's pick takes one to two minutes,
   and every page asks the footage helper above, one request at a time, so the whole console stalled while reels were
   made (Posting took 24 s to open during a batch of 21). Started on first use, stopped after 10 idle minutes.
   Counting what each theme would find (fit) goes there too (BL-191). What a page saves or keeps for long (a theme, the
   footage health that a saved theme resets) stays with the helper: the two do not see each other's memory. */
const PICKER_READS = new Set(["fit", "seen", "happenings"]);
const picker = pythonService({ start: pythonHere, kill: killTree, reads: (req) => PICKER_READS.has(req.cmd), timeoutMs: () => limitMs(ENV.STUDIO_WORK_LIMIT_S, 600),
  idleMs: 10 * 60_000, name: "picker", stopped: (why) => `Make reels' picker stopped (${why}). Try again.` });
async function askWorker(req) { return picker.ask(req); }
process.on("exit", () => picker.stop());

/* ---------- render queue: one job at a time (parallel builds fight over CPU and the GPU encoder) ---------- */
/* The kinds of the render queue. openings: three openings of one reel (py/studio/openings.py), kept under "openings-<slug>". The list is in opening.mjs. */
const jobs = new Map();
const queue = [];
let running = null;
/* The render queue survives a restart: what is running and waiting is written to renders/queue.json on every change
   and queued again when the server starts (what a person put first, then the interrupted render: render-line.mjs). A reel stopped by hand is not resumed. */
const QUEUE_FILE = join(RENDERS, "queue.json");
let lineHeld = "";  // why the line stands still although videos wait: the disk is too full (pump)
let booked = new Map();  // the first day each reel is needed (render-line.mjs), read again when bookings may have changed
let queueFrozen = false, lineIsBack = QUIET;  // until the line of before the start was read back, nothing is written over it
/** A newer Lazycow's waiting videos: left where they are, and written back with every change (they were wiped by "Close Lazycow" and by the update, 2 Jan 2027). null: there is a line that cannot be read, so nothing is written. */
let heldLine = /** @type {any[] | null} */ ([]);
if (NEWER_DATA) try { const was = JSON.parse(readFileSync(QUEUE_FILE, "utf8")); heldLine = Array.isArray(was) ? was : null; } catch (e) { if (e.code !== "ENOENT") heldLine = null; }
function saveQueue() {
  if (queueFrozen || !lineIsBack || LOOK_ONLY || !heldLine) return;  // a look-only copy never reads the line, so it never writes it
  const list = [...(running && !running.cancelled ? [running] : []), ...queue].filter((j) => QUEUE_KINDS.includes(j.kind)).map((j) => ({ slug: j.slug, kind: j.kind, ...(j.unlessApproved ? { unlessApproved: true } : {}), ...(j.starts ? { starts: j.starts } : {}), ...(j.tries ? { tries: j.tries } : {}),
    queued: j.queued, ...(j.front ? { front: j.front } : {}), ...(j === running || j.resumed ? { resumed: true } : {}) }));
  try { writeWhole(QUEUE_FILE, JSON.stringify(withHeld(list, heldLine))); } catch { /* resuming is a convenience */ }
}
/** A restart somebody asked for: the render it interrupts did nothing wrong, so this start does not count. */
function keepQueue() { if (running?.starts) running.starts--; saveQueue(); queueFrozen = true; }
/** The studio stopped each time this render ran (no memory left, a driver): a person starts it, not the studio. */
function leftAlone(e) {
  const job = { slug: e.slug, kind: e.kind, status: "error", queued: Date.now(), ended: Date.now(), stage: 0, stages: 0, done: 0, of: 0, label: "not started again",
    lines: [`The studio stopped ${MOST_STARTS} times while this was being made, so it was not started again by itself. Open the reel and press Make again.`] };
  jobs.set(e.slug, job); recordJob(job); broadcast("job", job, true);
}
const LINE_TRIES = 30;  // a minute, two seconds apart
function restoreQueue(tries = 0) {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  let list = [];
  try { list = JSON.parse(readFileSync(QUEUE_FILE, "utf8")); } catch (e) {
    // There, but not readable: never taken for an empty line, which would be written over it. Another program may hold it for a
    // moment, so it is read again (nothing is made or written until then); a damaged one is set aside, and a person is told.
    if (e.code !== "ENOENT") {
      if (!(e instanceof SyntaxError) && tries < LINE_TRIES) { setTimeout(restoreQueue, 2000, tries + 1); return; }
      const aside = `${QUEUE_FILE}.damaged`;
      try { renameSync(QUEUE_FILE, aside); } catch { /* still held: the line goes on without it */ }
      console.error(`[line] ${QUEUE_FILE} could not be read (${e.message || e}): set aside as queue.json.damaged`);
      PROBLEMS.record({ id: "line:lost", level: "amber", title: "The list of videos waiting to be made could not be read", detail: `Videos that waited are not made by themselves. Open them and press Make again. The old list is kept as ${aside}.`, fix: { label: "See the videos", href: "#/making" }, dismissable: true,
        ja: { title: "制作待ちの動画の一覧を読み込めませんでした", detail: `待っていた動画は自動では作られません。動画を開いて、もう一度作成してください。元の一覧は${aside}に残してあります。`, fix: "動画を見る" } });
      writeEvent("problems", { count: PROBLEMS.open().length });
    }
  }
  let n = 0, left = 0;
  for (const e of Array.isArray(list) ? list : []) {
    try { if (isSlug(e?.slug) && QUEUE_KINDS.includes(e.kind) && (e.kind !== "product" || pvParse(e.slug))) { if (!resumable(e)) { leftAlone(e); left++; continue; } startRender(e.slug, e.kind, { unlessApproved: !!e.unlessApproved, starts: e.starts, tries: e.tries, back: { queued: Number(e.queued) || Date.now(), ...(Number(e.front) ? { front: Number(e.front) } : {}), ...(e.resumed ? { resumed: true } : {}) } }); n++; } } catch (err) { console.error(`[line] ${e?.slug} was not taken back: ${/** @type {any} */ (err).message || err}`); }
  }
  lineIsBack = true;
  pump();
  saveQueue();
  sortLineSoon();
  if (n) console.log(`resumed ${n} render${n === 1 ? "" : "s"} from before the restart`);
}
setTimeout(restoreQueue, 2500);
/* Refuse to start a render that would fill the disk halfway through (a half-written reel is worse than none). */
function diskGuard(dir = DATA) {
  const free = freeDiskBytes(dir);
  if (free != null && free < LIMITS.diskGb.min * 1024 ** 3) {
    const err = new Error(`Only ${(free / 1024 ** 3).toFixed(1)} GB free where the studio keeps renders (${dir}). A reel needs about ${LIMITS.diskGb.min} GB while it renders: free some space, then try again.`);
    err.status = 507;
    throw err;
  }
}
/* Stop a process and everything it started (ffmpeg under python) — taskkill /T on Windows. */
function killTree(child) {
  if (!child || child.exitCode != null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore", windowsHide: true });
  else { try { process.kill(-child.pid, "SIGTERM"); } catch { child.kill("SIGTERM"); } }
}
function cancelJob(slug) {
  const job = jobs.get(slug);
  if (!job || !["queued", "running"].includes(job.status)) return job;
  // Renders and long videos can be stopped: an upload or a footage scan must finish. Stopping a long video also stops
  // the parts waiting after it (the chain); the ones already made stay.
  if (job.kind === "vlog" && job.status === "running" && job.child) {
    vlogChain = null;
    Object.assign(job, { cancelled: true, label: "stopping" });
    killTree(job.child);
    return job;
  }
  if (job.slug === "stills" && job.status === "running" && job.child) {  // photo posts: the sets already drawn stay
    Object.assign(job, { cancelled: true, label: "stopping" });
    killTree(job.child);
    return job;
  }
  if (!QUEUE_KINDS.includes(job.kind)) { const err = new Error(job.kind + " cannot be stopped"); err.status = 409; throw err; }
  if (job.status === "queued") {
    queue.splice(queue.indexOf(job), 1);
    saveQueue();
    Object.assign(job, { status: "cancelled", ended: Date.now(), label: "cancelled" });
    recordJob(job); broadcast("job", job, true);
    return job;
  }
  job.cancelled = true;
  job.label = "stopping";
  killTree(job.child);
  return job;
}
/* Every caller checks the slug; this is the last line before it becomes a Python argument (results from Python too). */
function slugGuard(slug) {
  if (!isSlug(slug)) throw Object.assign(new Error(`slug: lowercase letters, digits and dashes, starting with a letter or digit (got ${JSON.stringify(String(slug).slice(0, 40))})`), { status: 400 });
}
/* fresh: the plan has just changed, so a render that runs already may have read the old one: another follows it.
   unlessApproved: asked for by a page or a tool that must not touch an approved reel, also when it was approved while the
   job waited its turn (py/studio/__main__.py --unless-approved). */
function startRender(slug, kind = "build", { fresh = false, unlessApproved = false, starts = 0, tries = 0, back = null } = {}) {
  slugGuard(slug);
  if (!back && !tries) diskGuard();  // one that was in the line already waits there for room (pump)
  const prev = jobs.get(slug);
  // A job being stopped is not busy: a new render asked for meanwhile queues behind it instead of vanishing.
  if (prev && !prev.cancelled && (prev.status === "queued" || prev.status === "running") && prev.kind === kind) {
    if (fresh && prev.status === "running") prev.again = { unlessApproved };
    if (!unlessApproved && prev.status === "queued") delete prev.unlessApproved;  // the same video, now asked for by a person
    return prev;
  }
  const was = prev?.status === "queued" ? prev : null;  // sound only, now the whole video: it keeps its place
  if (prev?.status === "queued") queue.splice(queue.indexOf(prev), 1);
  const job = { slug, kind, status: "queued", queued: Date.now(), lines: [], stage: 0, stages: kind === "product" ? 4 : 7, done: 0, of: 0, label: kind === "remix" ? "waiting to mix sound" : "waiting its turn", ...(unlessApproved ? { unlessApproved } : {}), starts: Number(starts) || 0, tries: Number(tries) || 0,
    ...(was ? { queued: was.queued, ...(was.front ? { front: was.front } : {}) } : {}), ...(back || {}) };
  jobs.set(slug, job);
  queue.push(job);
  sortLine();
  pump();
  saveQueue();
  if (job.status === "queued" && !back) sortLineSoon();  // it may be booked: the log is asked behind this answer
  return job;
}
/** The line in its order (render-line.mjs). The page is told about each video whose place changed. */
function sortLine() {
  const was = queue.map((j) => j.slug).join(" ");
  queue.splice(0, queue.length, ...inOrder(queue, booked));
  return was !== queue.map((j) => j.slug).join(" ");
}
let lineAsked = null;
/** Reads the bookings again and puts the line in order: after a booking, a move, a job that may have booked something. */
function sortLineSoon() {
  lineAsked ||= setTimeout(async () => {
    lineAsked = null;
    if (!queue.length) return;
    const before = JSON.stringify(queue.map((j) => placeOf(j, booked, AUDIENCE_TZ)));
    try { booked = firstBooking(await sharedRead("posts", () => ask({ cmd: "posts" }))); } catch { return; }  // the order stays as it was; asked again in a minute
    if (!sortLine() && before === JSON.stringify(queue.map((j) => placeOf(j, booked, AUDIENCE_TZ)))) return;
    saveQueue();
    for (const j of queue) broadcast("job", j, true);
  }, 300);
}
/** A person puts one video first (on: false: back to its own place). The one being made is not stopped for it. */
function putFirst(slug, on = true) {
  const job = jobs.get(slug);
  if (!job || !queue.includes(job)) return job || null;
  if (on) job.front = Math.max(Date.now(), ...queue.map((j) => (j.front || 0) + 1)); else delete job.front;
  sortLine(); saveQueue();
  for (const j of queue) broadcast("job", j, true);
  return job;
}
/** The same render once more, before everything nobody asked for by hand. False when it cannot start. */
function tryAgain(job) {
  const why = job.lines.slice(-1)[0] || "it ended without a word";
  try { startRender(job.slug, job.kind, { unlessApproved: !!job.unlessApproved, tries: 1, back: job.front ? { front: job.front } : null }).lines.push(`Trying again by itself after: ${why}`); }
  catch (e) { job.lines.push(String(e.message || e)); return false; }
  console.log(`[again] ${job.kind} ${job.slug}: ${why}`);
  return true;
}
function pump() {
  if (running || queueFrozen || !queue.length || !lineIsBack || holdsLine(pendingSwitch)) return;  // another project opens next: the line goes on when this one is back
  if (waitsForMusic(jobs.get("music"))) { for (const j of queue) j.label = "waiting for the free music"; return; }  // a first reel is not a silent one
  for (const j of queue) if (j.label === "waiting for the free music") j.label = "waiting its turn";
  if (!roomForNext()) return;
  const job = queue.shift();
  delete job.front; delete job.resumed;
  running = job;
  job.starts = (job.starts || 0) + 1;  // written down before it starts: what stops the studio is found by it
  saveQueue();
  // A product video (py/studio/product.py) waits in the same line: one render at a time, whatever it is.
  const args = job.kind === "remix" ? ["reels", "--remix", job.slug] : job.kind === "product" ? ["product", "build", job.slug] : job.kind === "openings" ? ["openings", "make", "--slug", job.slug.slice(9)] : ["reels", "--build", job.slug, ...(job.unlessApproved ? ["--unless-approved"] : [])];
  // An approved video is written over by its new render: one old copy stays for Review (server/previous.mjs).
  if (["build", "remix"].includes(job.kind)) keepPrevious(DATA, job.slug, async () => !approvalRefusal(await reviewRows(), job.slug)).catch((e) => console.error(`[previous] ${job.slug}: ${e.message || e}`));
  let child;
  try {
    mkdirSync(RENDERS, { recursive: true });
    child = spawn(PY, ["-m", "studio", ...args], { cwd: ROOT, env: ENV, detached: process.platform !== "win32", windowsHide: true });
  } catch (e) {  // a drive that is gone, no memory for one more program: this one ends, the line goes on
    running = null;
    Object.assign(job, { status: "error", started: Date.now(), ended: Date.now() });
    job.lines.push(`could not start: ${e.message}`);
    recordJob(job); broadcast("job", job, true);
    setImmediate(() => { pump(); saveQueue(); });
    return;
  }
  Object.defineProperty(job, "child", { value: child, enumerable: false, configurable: true });
  Object.assign(job, { status: "running", started: Date.now(), label: job.kind === "remix" ? "mixing sound" : "starting" });
  broadcast("job", job);
  const push = (chunk) => {
    let moved = false;
    job.heard = Date.now();
    for (const line of chunk.toString().split(/\r?\n/)) {
      const stage = /^STAGE (\d+)\/(\d+) (.*)$/.exec(line);
      // When each stage began (batch C: the stage strip's time in the stage, and per-stage times for the next ETA).
      if (stage) { job.stage = +stage[1]; job.stages = +stage[2]; job.done = 0; job.of = 0; job.label = stage[3]; (job.stageAt ||= {})[job.stage] ??= Date.now(); moved = true; continue; }
      const step = /^PROGRESS (\d+)\/(\d+) (.*)$/.exec(line);
      if (step) { job.done = +step[1]; job.of = +step[2]; job.label = step[3]; moved = true; continue; }
      if (line.startsWith("SKIPPED ")) { job.skipped = line.slice(8); continue; }  // --unless-approved: nothing was made
      if (line.startsWith("RESULT ")) continue;  // a product video's result: read whole from its stdout at the end
      if (line && !/Matplotlib|colour-science|warn\(|setPreferableTarget|graph engine|HF Hub|QuickGELU|installation-guide/.test(line)) job.lines.push(line);
    }
    job.lines = job.lines.slice(-40);
    if (moved) broadcast("job", job);
  };
  child.stdout.on("data", push);
  child.stderr.on("data", push);
  // A product video ends with `RESULT {...}` (its file and checked spec); a chunk may cut that line, so keep the tail.
  let out = "";
  if (job.kind === "product") child.stdout.on("data", (c) => { out = (out + c).slice(-256 * 1024); });
  // Exit, or a spawn error with no exit: either way the job ends once and the queue moves on.
  let finished = false;
  const finish = (code) => {
    if (finished) return;
    finished = true;
    job.status = job.cancelled ? "cancelled" : code === 0 ? "done" : "error"; job.ended = Date.now();
    if (job.cancelled) job.label = "stopped: some files may be half-made, render again before approving";
    else if (code === 0) { job.stage = job.stages; job.done = 1; job.of = 1; job.label = job.kind === "product" ? "ready: the file meets the preset's spec" : job.kind === "openings" ? "three openings to compare" : job.skipped || "ready to review"; }
    if (job.kind === "product") {
      job.result = resultOf(out) ?? null;
    }
    if (job.kind === "product" && job.result?.file) {
      // The finished file as a path and a link (job_status shows both); a second render of the same id replaces it.
      const id = pvParse(job.slug);
      if (id) job.result = { ...job.result, url: `/api/product/file?name=${id.name}&kind=video&preset=${id.preset}` };
    }
    if (job.stuck) job.lines.push(job.stuck);
    try { writeFileSync(join(RENDERS, `job-${job.slug}.log`), job.lines.join("\n")); } catch { /* the log is a convenience */ }
    // A passing trouble (the drawing program ended, a drive did not answer): once more by itself, before anybody is told.
    const again = job.status === "error" && !job.tries && !job.again && jobs.get(job.slug) === job && passingFailure(code, job.lines) && tryAgain(job);
    recordJob(job, { again });
    if (jobs.get(job.slug) === job) broadcast("job", job);  // a newer job for this reel speaks for it now
    if (running === job) running = null;
    if (job.again && !job.cancelled && jobs.get(job.slug) === job) {
      try { startRender(job.slug, job.kind, job.again); } catch (e) { job.lines.push(String(e.message || e)); }
    }
    pump();
    saveQueue();
  };
  whenEnded(child, (code, err) => { if (err) job.lines.push(`could not start: ${err.message}`); finish(code); });
}
/** Is there room for one more video? A disk that filled up failed every waiting video, one after the other; now the line
 *  waits and goes on by itself when there is room again. */
function roomForNext() {
  let why = "";
  try { diskGuard(); } catch (e) { why = e.message; }
  if (why && !lineHeld) {
    console.error(`[line] held: ${why}`);
    PROBLEMS.record({ id: "line:disk", level: "red", dismissable: false, title: `The disk is full: ${queue.length} video${queue.length === 1 ? " waits" : "s wait"} for room`,
      detail: `${why.replace(/, then try again\.$/, ".")} Making goes on by itself when there is room.`, fix: { label: "What to clean up", href: "#/keys/general" },
      ja: { title: `ディスクの空きが足りません：動画${queue.length}本が待っています`, detail: `スタジオの保存先（${DATA}）の空きを増やしてください。空きができると、続きは自動で作ります。`, fix: "片付けるものを見る" } }, 30);
    writeEvent("problems", { count: PROBLEMS.open().length });
  }
  if (!why && lineHeld && PROBLEMS.clear("line:disk")) writeEvent("problems", { count: PROBLEMS.open().length });
  lineHeld = why;
  return !why;
}
setInterval(() => { if (queue.length) { if (!running) { pump(); saveQueue(); } sortLineSoon(); } }, 60_000).unref();
setInterval(() => { if (running?.status === "running") broadcast("job", running, true); }, 1000);
/* A render says something every few seconds, and its quiet steps (ffmpeg) end at their own limit of 15 minutes. Quiet for
   much longer, it hangs, and everything behind it would wait for ever. The same for the footage watch: one that hangs (a
   drive that went away) is taken for "still running", and no new footage is ever found. A post is never stopped like
   this: nobody can tell whether the network has it already. (.env, in minutes) */
const QUIET_RENDER_MS = limitMs(ENV.STUDIO_QUIET_RENDER_MIN, 45) * 60, QUIET_WATCH_MS = limitMs(ENV.STUDIO_QUIET_WATCH_MIN, 120) * 60;
setInterval(() => {
  for (const [job, most] of [[running, QUIET_RENDER_MS], [jobs.get("footage"), QUIET_WATCH_MS]]) {
    if (job?.child && job.cancelled && job.status === "running" && job.ended == null) { killTree(job.child); continue; }  // stopped by hand, still there a minute later
    if (!job?.child || job.cancelled || job.stuck || (job.kind !== "watch" && job !== running) || silentFor(job) < most) continue;
    job.stuck = `It hung: nothing was heard from it for ${Math.round(most / 60_000)} minutes, so it was stopped.`;
    console.error(`[stuck] ${job.kind} ${job.slug}`);
    killTree(job.child);
  }
}, 60_000).unref();
/* A footage scan or a Google Photos import: beside the render queue, reported through /api/events. nothing(result): a round
   that found nothing to do (job.idle) leaves no line in the history, and no answer kept for the pages is forgotten. */
function startTask(key, kind, args, onDone = null, env = ENV, nothing = null) {
  const prev = jobs.get(key);
  if (prev && prev.status === "running") return prev;
  const job = { slug: key, kind, status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 0, stages: 2, done: 0, of: 0, label: "starting" };
  jobs.set(key, job);
  const child = spawn(PY, ["-m", "studio", ...args], { cwd: ROOT, env, windowsHide: true });
  job.child = child;  // a long video can be stopped (cancelJob)
  let err = "";
  followJob(child, job, { changed: () => broadcast("job", job), heard: () => { job.heard = Date.now(); } });
  child.stderr.on("data", (c) => { err += c; });
  whenEnded(child, (code, e) => {
    if (e) err += `\nThe studio could not start Python (${e.message}). Run the setup again, then try once more.`;
    job.ended = Date.now();
    job.status = job.cancelled ? "cancelled" : code === 0 ? "done" : "error";
    if (job.cancelled) job.label = "stopped";
    else if (code === 0) Object.assign(job, { stage: job.stages, done: 1, of: 1, label: "finished" });
    else job.lines.push(job.stuck || lastError(err) || `${kind} failed`);
    if (job.status === "done" && nothing?.(job.result)) Object.assign(job, { idle: "nothing", label: "nothing to do" });
    recordJob(job);
    broadcast("job", job, true);
    if (job.status === "done" && onDone) Promise.resolve().then(() => onDone(job)).catch((e) => console.error(`[${key}] after: ${e.message || e}`));
  });
  return job;
}
/* The footage watcher: every STUDIO_WATCH_MINUTES (default 30; 0 turns it off) it diffs every
   footage folder against the catalog and catalogs + tags what is new. It waits while a reel
   renders or another footage job runs, so it never slows a build. */
const WATCH_MINUTES = Number.isFinite(+process.env.STUDIO_WATCH_MINUTES) && process.env.STUDIO_WATCH_MINUTES !== "" ? +process.env.STUDIO_WATCH_MINUTES : 30;
const watch = { every: WATCH_MINUTES, last: null, why: null, next: null };
const SAMPLE_WHY = "the sample's clips";
function startWatch(why) {
  const busy = jobs.get("footage");
  if (busy?.status === "running") return busy;
  watch.last = Date.now();
  watch.why = why;
  return startTask("footage", "watch", ["sources", "watch"], (job) => { if ((job.result?.added || 0) > 0 || why === "sample") autoDrafts(why === "sample" ? SAMPLE_WHY : `${job.result.added} new files`); },
    ENV, (r) => why === "timer" && !!r && !["new", "added", "retagged", "kept", "look"].some((k) => r[k]));
}
/* Drafts from new footage, by themselves: when the watcher or a Google Photos import brings in new clips, the
   studio proposes a few reels from the last days' footage (different looks, the learned choices) and renders
   them. At most drafts.perDay a day (Settings › AI › Runs by itself: making reels; studio.live "drafts", default
   on, 2), or STUDIO_AUTO_DRAFTS when .env sets it (0 turns it off). They wait in Reels for a person to approve: nothing
   is posted from here. Whether they use what worked is the learn.steer setting (studio.learn.steer_on). The day's
   count and the last run live in the project's own <data>/auto-drafts.json (GET /api/loop shows them; server/auto-drafts.mjs).
   A look-only studio (STUDIO_QUIET) never drafts, even after a person-pressed folder add or Look for new files (BL-142). */
const AUTO_DRAFTS_ENV = (() => { const v = pick("STUDIO_AUTO_DRAFTS", ""); return v !== "" && Number.isFinite(+v) ? Math.max(0, Math.min(10, +v)) : null; })();
const AUTO_DRAFTS_FILE = draftsFile(DATA);
const AUTO_DRAFTS_LEGACY = join(HOME_DIR, "auto-drafts.json");  // the old count shared by every project: read, never written
async function draftsPerDay() {
  if (AUTO_DRAFTS_ENV != null) return AUTO_DRAFTS_ENV;
  try { const d = (await liveSettings()).drafts || {}; return d.on === false ? 0 : Math.max(1, Math.min(10, Number(d.perDay) || 2)); } catch { return 2; }
}
/* The drafting day is the audience's day (30 Nov 2026: it was the UTC date, so in Japan the day's count reset at 09:00). */
const draftsTz = () => AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
const draftsToday = () => todayIn(draftsTz());
function draftsState() { return readDraftsState(AUTO_DRAFTS_FILE, { legacy: AUTO_DRAFTS_LEGACY, today: draftsToday() }); }
async function draftsQueueDays() {
  try { const d = (await liveSettings()).drafts || {}; return Number(d.queueDays) > 0 ? Number(d.queueDays) : QUEUE_DAYS; } catch { return QUEUE_DAYS; }
}
/* How many days the approved and booked reels already cover (auto-drafts.mjs queueCoverage). */
async function draftsCoverage() {
  const [posts, rows] = await Promise.all([ask({ cmd: "posts" }).catch(() => []), reviewRows().catch(() => [])]);
  const approved = (Array.isArray(rows) ? rows : []).filter((r) => r?.status === "approved").map((r) => String(r.slug).replace(/^story-/, ""));
  return queueCoverage({ posts, approved, timeZone: draftsTz() });
}
async function autoDrafts(why) {
  if (QUIET) return;  // STUDIO_QUIET: a look-only studio catalogues what a person adds, but never makes reels by itself
  // Nothing made yet: one video, not two. The second only doubled the wait for the first (2 Jan 2027).
  const none = !(await reviewRows().catch(() => [null])).some((r) => r && !r.house);
  const perDay = why === SAMPLE_WHY ? 1 : none ? Math.min(1, await draftsPerDay()) : await draftsPerDay(), today = draftsToday();
  const state = { themeAt: 0, ...draftsState() };
  const room = draftsRoom({ quiet: QUIET, perDay, state, today });
  if (room <= 0) return;
  // 30 Nov 2026: nothing is drafted while approved and booked reels already cover drafts.queueDays days; the reason is kept.
  const cover = await draftsCoverage(), full = queueFullWhy(cover, await draftsQueueDays());
  if (full) {
    writeDraftsState(AUTO_DRAFTS_FILE, { ...state, held: { at: new Date().toISOString(), why: full, days: cover.days } });
    console.log(`[auto-drafts] ${why}: none, ${full}`);
    return;
  }
  try { diskGuard(); } catch { return; }
  const themes = await ask({ cmd: "themes" }).then((t) => (Array.isArray(t) ? t : Object.keys(t || {})).map((x) => (typeof x === "string" ? x : x.key)).filter(Boolean)).catch(() => []);
  if (!themes.length) return;
  // BL-186: the themes by Gumbel-top-k over how lately each was seen (studio.novelty.plan_themes); the old rotation
  // only if the studio service cannot answer.
  const turn = Array.from({ length: Math.min(room, themes.length) }, (_, i) => themes[((Number(state.themeAt) || 0) + i) % themes.length]);
  const drawn = await ask({ cmd: "theme_plan", themes, n: Math.min(room, themes.length) }).catch(() => null);
  const pickThemes = Array.isArray(drawn) && drawn.length ? drawn.map((t) => t.theme) : turn;
  const since = new Date(Date.now() - 4 * 86400e3).toISOString().slice(0, 10);  // the new footage, not the whole library
  // learned left out: the learn.steer setting decides (studio.learn.steer_on); by "auto" marks each reel made: {by: "auto"}.
  // Each draft draws what kind of reel it is (studio.premise, 7 Dec 2026): 75% of 141 reels had been the same kind.
  const res = await askWorker({ cmd: "autopilot", themes: pickThemes, since, faces: true, cut: "auto", vary: true, by: "auto", format: "auto", sound: "auto", text: "auto" }).catch((e) => { console.error(`[auto-drafts] ${e.message || e}`); return []; });
  // A theme whose footage is worn out comes back as {theme, skipped: why} with no slug (py/studio/service.py _autopilot).
  const made = (Array.isArray(res) ? res : []).filter((m) => m?.slug), skipped = (Array.isArray(res) ? res : []).filter((m) => m && !m.slug && m.skipped);
  made.forEach((m) => startRender(m.slug));
  writeDraftsState(AUTO_DRAFTS_FILE, { ...nextDraftsState(state, { today, made, picked: pickThemes.length, themeCount: themes.length, why, skipped }), held: null });
  if (skipped.length) console.log(`[auto-drafts] skipped ${skipped.map((m) => `${m.theme} (${m.skipped})`).join(", ")}`);
  if (made.length) writeEvent("note", { text: `${made.length} new reel${made.length > 1 ? "s" : ""} from ${why}, being made now. Each comes to Review when it is finished.` });
  console.log(`[auto-drafts] ${why}: ${made.map((m) => m.slug).join(", ") || "none"}`);
}
/* A camera's day as a Short (server/daily.mjs, py/studio/daily.py): off until a person turns a camera on. */
const DAILY = dailyShorts({ DATA, QUIET, ask, startTask, startRender, diskGuard, writeEvent, ENV,
  busy: () => Boolean(running || queue.length || jobs.get("footage")?.status === "running" || jobs.get("daily")?.status === "running") });
setTimeout(() => DAILY.tick(), 5 * 60_000).unref();
setInterval(() => DAILY.tick(), 10 * 60_000).unref();
function watchView() {
  return { every: watch.every, last: watch.last ? new Date(watch.last).toISOString() : null, why: watch.why,
    next: watch.next ? new Date(watch.next).toISOString() : null };
}
function tickWatch() {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  if (!WATCH_MINUTES) return;
  watch.next = Date.now() + WATCH_MINUTES * 60_000;
  if (running || queue.length) return;  // a render has the CPU; try again next tick
  startWatch("timer");
}
/* Posts the studio sends itself (a connected network that cannot hold a schedule): once a minute, if any
   queued post is due, one "publish --due" run sends them. The check is a cheap read through the helper. */
async function tickPosts() {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  try {
    if (jobs.get("post-due")?.status === "running") return;
    const rows = await ask({ cmd: "posts" });
    const now = Date.now();
    if (dueNow(rows, retryAfter, now)) sendDue("post-due", DATA, ENV);
    // Once an hour: an Instagram Story beside every reel booked on YouTube (py/studio/publish.py stories_from_schedule;
    // the owner, 16 Nov). It queues nothing until Instagram is reachable through the Facebook connection.
    // Not a word of it where no reel is booked on YouTube: a guesthouse without Instagram read "Booking Instagram Stories: done" (2 Jan 2027).
    if (rows.some((r) => /^(youtube|instagram)/.test(String(r.network))) && now - tickPosts.stories > 3600e3 && jobs.get("post-stories")?.status !== "running") {
      tickPosts.stories = now;
      startTask("post-stories", "post", ["publish", "--stories"], null, ENV, (r) => !!r && !r.queued && !r.dropped);  // not connected, or none due: "nothing to do", not "finished"
    }
  } catch { /* the helper is starting or busy; next minute */ }
}
/* One round of "send what is due" for a project, only when it could find something new (recovery.mjs dueGate): a post that
   waits for its approval was looked at every minute, and every other project every 5 minutes, all day. */
const DUE = dueGate();
function sendDue(key, dataDir, env) {
  const stamp = fileStamp(join(dataDir, "catalog", "catalog.sqlite"));
  if (DUE.needed(key, stamp)) startTask(key, "post", ["publish", "--due"], (j) => DUE.ran(key, stamp, j.result?.next), env, (r) => !!r && r.results.every((x) => x.status === "held"));
}
tickPosts.stories = 0;
setInterval(tickPosts, 60_000);
/* The folders and settings a Python job needs to act for a project that is not the open one: the same overlay this
   process made at start for its own project (null = the main project, as .env describes it). */
function projectEnv(ws) {
  const env = { ...SHELL_ENV, PYTHONPATH: join(ROOT, "py"), PYTHONIOENCODING: "utf-8", PYTHONUNBUFFERED: "1" };
  for (const [k, v] of Object.entries(FILE_ENV_BASE)) if (k.startsWith("STUDIO_") && !SHELL_ENV[k]) env[k] = v;
  if (!ws) return env;
  for (const [k, v] of Object.entries(ws.env || {})) if (/^STUDIO_[A-Z_]+$/.test(k) && k !== "STUDIO_HOME") env[k] = String(v);
  for (const k of MAIN_ONLY) env[k] = ws.env?.[k] ? String(ws.env[k]) : "";
  return env;
}
/* Posts the studio sends itself (Bluesky, a queued post) go out for every project, not only the open one: on 11 Nov a
   ranch post was missed while the Kenya project was open. Every 5 minutes each other project sends what is due
   (publish --due marks a post missed instead when it is past the catch-up grace). Booking ahead, swaps and checks stay
   with the open project; they need its Chrome sign-ins. */
function tickOtherPosts() {
  if (QUIET) return;
  const open = ACTIVE_WS?.id || "main";
  const all = [{ id: "main", ws: null }, ...readWorkspaces().list.map((w) => ({ id: w.id, ws: w }))];
  for (const p of PROBLEMS.open()) if (String(p.id).startsWith("newer:") && !all.some((o) => o.id !== open && `newer:${o.id}` === p.id)) PROBLEMS.clear(p.id);  // opened since, or taken off the list
  for (const o of all) {
    if (o.id === open || !/^[a-z0-9-]{1,60}$/.test(o.id) || jobs.get(`post-due-${o.id}`)?.status === "running") continue;
    if (o.ws && !existsSync(join(String(o.ws.env?.STUDIO_DATA || ""), "catalog"))) continue;  // a project with no data yet
    const env = projectEnv(o.ws), data = String(env.STUDIO_DATA || join(ROOT, "data")), newer = newerData(data, ownVersion());
    // A newer Lazycow used that project last: its posts are not sent from data this one half understands. Opening it offers the choice.
    if (newer) { const name = workspacesView().list.find((x) => x.id === o.id)?.name || o.id; PROBLEMS.record({ id: `newer:${o.id}`, level: "red", dismissable: true, title: `${name}: nothing is posted from it, because a newer Lazycow (${newer}) used it last`, detail: `This one is ${ownVersion()}. Update Lazycow, or open ${name} and choose "Use this older one".`, fix: { label: "See the projects", href: "#/projects" },
      ja: { title: `${name}：新しい Lazycow（${newer}）で使われていたため、ここからの投稿を止めています`, detail: `いまの版は ${ownVersion()} です。Lazycow を更新するか、「${name}」を開いて「この古い版で続ける」を選んでください。`, fix: "プロジェクトを見る" } }); continue; }
    PROBLEMS.clear(`newer:${o.id}`);
    sendDue(`post-due-${o.id}`, data, env);
  }
}
setInterval(tickOtherPosts, 5 * 60_000).unref();

/* Backups (py/studio/backup.py; BL-006): once a day, while the studio is on, each project's catalog, reel plans, words
   and settings go into one zip. Every project, not only the open one. A backup that failed is tried again after 6 hours;
   the open project's failure is a problem on Needs you (problems.mjs backupProblem) until one works. */
const backupOnce = shareRuns();
const backupPy = (action, input, ws = ACTIVE_WS, env = ENV) => backupOnce(`${ws?.id || "main"} ${action} ${JSON.stringify(input ?? "")}`,
  () => pyResult(["backup", action, "--inside", ws?.id || "main"], input === undefined ? undefined : JSON.stringify(input), 15 * 60_000, env));
const backupFile = (dir, name) => { try { return JSON.parse(readFileSync(join(dir, name), "utf8")) || {}; } catch { return {}; } };
let backingUp = null;
async function tickBackup() {
  if (QUIET || backingUp) return backingUp;
  backingUp = (async () => {
    const open = ACTIVE_WS?.id || "main";
    const all = [{ id: "main", ws: null }, ...readWorkspaces().list.filter((w) => w.id !== "main").map((w) => ({ id: w.id, ws: w }))].map((o) => {
      const env = o.id === open ? ENV : projectEnv(o.ws);
      return { ...o, env, dir: o.id === open ? DATA : String(env.STUDIO_DATA || join(ROOT, "data")) };
    });
    for (const o of backupsDue(all, backupFile, (dir) => existsSync(join(dir, "catalog")))) {
      const r = await backupPy("now", undefined, o.ws, o.env).catch((e) => ({ error: e.message }));
      if (r.error) console.error(`[backup] ${o.id}: ${r.error}`);
      if (o.id === open) tickProblems().catch(() => {});
    }
  })().finally(() => { backingUp = null; });
  return backingUp;
}
setTimeout(() => tickBackup().catch((e) => console.error(`[backup] ${e.message || e}`)), 10 * 60_000).unref();
setInterval(() => tickBackup().catch((e) => console.error(`[backup] ${e.message || e}`)), 60 * 60_000).unref();
/* Keep bookings on the newest render (owner, 2026-11-10: "86 bookings use an older render - fix this"). A booking
   made before its reel got new words carries the old words on the network. Once the reel is re-rendered and approved,
   the studio swaps it at the same time slot by itself, one at a time: Facebook and YouTube by API, X and TikTok in
   your Chrome. YouTube takes at most YT_PER_DAY (20) a day of its 100-a-day upload allowance. Bluesky never needs it: the studio sends the
   newest render at its time. LINE, LinkedIn and Google Maps are booked inside those sites and cannot be taken off. */
const AUTO_REPLACE_FILE = join(HOME_DIR, "auto-replace.json");
const localDay = () => new Date().toLocaleDateString("sv");
function autoReplaceState() {
  const today = localDay();
  let s = { on: true, day: today, yt: 0, done: 0, failed: 0, fails: {}, last: null };
  try { s = { ...s, ...JSON.parse(readFileSync(AUTO_REPLACE_FILE, "utf8")) }; } catch { /* first time: on */ }
  if (s.day !== today) Object.assign(s, { day: today, yt: 0 });
  return s;
}
function saveAutoReplace(s) { try { writeWhole(AUTO_REPLACE_FILE, JSON.stringify(s)); } catch { /* best effort */ } }
/* Every booking still holding older words, and why it has not been swapped yet (server/swap.mjs classify). */
async function staleBookings() {
  const [rows, o, review] = await Promise.all([sharedRead("posts", () => ask({ cmd: "posts" })), sharedRead("overview", () => ask({ cmd: "overview" })), reviewRows()]);
  const reels = new Map((o.reels || []).map((r) => [r.slug, r]));
  const { fails = {}, asked = {} } = autoReplaceState(), now = Date.now();
  const out = [];
  for (const p of rows) {
    const why = classify(p, reels.get(p.slug), { needsReview: !!approvalRefusal(review, p.slug), busy: ["queued", "running"].includes(jobs.get(p.slug)?.status), now, fails, asked });
    if (why) out.push({ id: p.id, slug: p.slug, network: p.network, at: p.at, why, ...(asked[p.id] ? { asked: true } : {}), ...(why === "failed" ? { error: fails[p.id]?.error } : {}) });
  }
  return out.sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
}
/* ---------- approve: one reel, or many with one press (POST /api/approve, POST /api/reels/approve) ---------- */
/** Why this reel cannot be approved now, {why, code}, or null. The page and a script meet the same rules. */
async function approveStop(bare, wordsChecked, seen) {
  const words = wordsGate(bare, wordsChecked);  // words over the wrong picture wait for a person who checked them (trust.mjs wordsRefusal)
  if (words) return { why: words, code: "words" };
  // A new version on its way: the finished render waits for a yes of its own (reels.py _register), so this one would be lost without a word.
  const j = jobs.get(bare);
  if ((j?.status === "running" || (j?.status === "queued" && !j.unlessApproved)) && ["build", "remix"].includes(j.kind)) return { why: "This reel is being made again right now. Watch the new version when it is ready, then approve it.", code: "making" };
  // A shot with a new picture: the video a person watched is not the reel's plan any more.
  const { reels } = await sharedRead("overview", () => ask({ cmd: "overview" }));
  const reel = reels.find((r) => r.slug === bare);
  // The yes is for what the person saw: not for a render finished since, and not over a no given since (another tab, a tool).
  if (reel && seen && typeof seen === "object" && ((seen.updated != null && reel.updated !== seen.updated) || (seen.status && reel.status && reel.status !== "approved" && reel.status !== seen.status)))
    return { why: "This video changed after it was opened. Watch it again, then decide.", code: "changed" };
  if (reel?.picturesPending) return { why: "A shot of this reel has a new picture that is not in the video yet. Make the reel again, watch it, then approve it.", code: "pictures" };
  return null;
}
/** Everybody in this project's footage agreed to be filmed: the person said so once, on the Review page. */
const allAgreed = () => !!readWorkspaces().list.find((w) => w.id === (ACTIVE_WS?.id || "main"))?.consentAll;
/** One approval. consent: a person says that the people in it agreed; kept with the reel, and only where it shows people.
 *  seen: {updated, status} as the page showed the reel. */
async function approveReel(slug, { consent = false, wordsChecked = false, seen = null } = {}) {
  const bare = slug.replace(/^story-/, ""), stop = await approveStop(bare, wordsChecked, seen);
  if (stop) return { ok: false, ...stop, status: 409 };
  if (consent) {
    const row = (await reviewRows()).find((r) => r.slug === `story-${bare}` || r.slug === slug);
    if (row?.faces && !row.consent) { const c = await py(["consent", slug]); if (c.code !== 0) return { ok: false, why: lastError(c.err) || c.err, code: "error", status: 400 }; }
  }
  // Approved at once; the copy to the ready folder (Drive: 20 s a reel, BL-261) goes on as a job of its own, and a
  // copy that fails shows in What needs you.
  const r = await py(["approve", slug, "--copy-later"], 600_000);
  if (r.code !== 0) return { ok: false, why: r.err, code: /tick consent/.test(r.err) ? "faces" : "error", status: 400 };
  forgetSharedReads();
  startTask(`ready-${slug}`, "ready", ["ready", slug]);
  return { ok: true, out: r.out };
}
/** Take back the yes or the no a person gave, so the video waits for review again (studio.review_actions undecide). Refused
 *  once a booking used the yes: a job sends it now, or a network has it. Nothing on a network is changed.
 *  @param {string} slug */
async function undecideReel(slug) {
  const bare = slug.replace(/^story-/, ""), going = ["queued", "running"];
  const sent = [...jobs.values()].find((j) => going.includes(j.status) && (j.slug === bare ? j.kind === "youtube"
    : ["post", "helper", "replace"].some((k) => j.slug.startsWith(`${k}-${bare}-`) && JSON.parse(pageNets()).some((/** @type {any} */ n) => n.id === j.slug.slice(k.length + bare.length + 2)))));
  if (sent) return { ok: false, status: 409, code: "used", error: "It is being sent right now, so the yes stays. Look again in a few minutes." };
  try {
    const out = await PYTHON.result("studio.review_actions", "undecide", { slug: bare }, { timeoutMs: 60_000, start: "Review", name: "studio.review_actions", late: "The studio took too long to answer. Look at the video again, then decide." });
    // An approval may have asked for its older bookings to be swapped: not any more.
    const s = autoReplaceState(), mine = Object.keys(s.asked || {});
    if (out.was === "approved" && mine.length) {
      const rows = await ask({ cmd: "posts" }).catch(() => []);
      for (const id of mine) if (Array.isArray(rows) && rows.some((p) => String(p.id) === id && p.slug === bare)) delete s.asked[id];
      saveAutoReplace(s);
    }
    forgetSharedReads();
    return { ok: true, ...out };
  } catch (/** @type {any} */ e) { return { ok: false, status: e.status || 500, code: e.code || "error", error: e.message }; }
}
/** The bookings of these reels that hold an older video get the approved one, at the same time: what the studio can swap is
 *  asked for (tickReplace does one at a time, also with the automatic swap off); the rest is named: byHand, to be changed on the
 *  network, and tooLate, out within half an hour with the video it has. */
async function swapBookings(slugs) {
  forgetSharedReads();
  const [rows, o] = await Promise.all([sharedRead("posts", () => ask({ cmd: "posts" })), sharedRead("overview", () => ask({ cmd: "overview" }))]);
  const reels = new Map((o.reels || []).map((r) => [r.slug, r])), swaps = [], byHand = [], tooLate = [], now = Date.now();
  const held = rows.filter((p) => slugs.includes(p.slug) && p.status === "scheduled" && Date.parse(p.at) > now && renderedSince(p, reels.get(p.slug)));
  const s = autoReplaceState(); s.asked ||= {};
  for (const p of held) {
    const it = { id: p.id, slug: p.slug, network: p.network, at: p.at };
    if (!REPLACEABLE.includes(p.network)) { byHand.push(it); continue; }
    if (Date.parse(p.at) < now + SOON_MS) { tooLate.push(it); continue; }
    s.asked[p.id] = new Date(now).toISOString(); delete s.fails?.[p.id];
    swaps.push(it);
  }
  for (const [id] of Object.entries(s.asked)) if (!rows.some((p) => String(p.id) === id && p.status === "scheduled" && Date.parse(p.at) > now)) delete s.asked[id];  // out, or taken off
  saveAutoReplace(s);
  if (swaps.length) setTimeout(tickReplace, 1000);
  return { swaps, byHand, tooLate };
}
/** Why each approved video is not booked, by the daily plan's own rules (studio.unused). slug: only that one, with a sentence per network. */
async function unusedView({ days, slug } = {}) {
  const [ready, sig] = await Promise.all([autoReady(), liveSettings().then((s) => planSignals(s.plan))]);
  return ask({ cmd: "unused", ready, paused: [...new Set([...(sig.stalled || []), ...(sig.unearned || [])].map((s) => s?.network || s))], ...(days ? { days } : {}), ...(slug ? { slug } : {}) });
}
/** Booked, but not approved: how long there is, what waits, what goes out with the old video, and what comes next. */
async function unapprovedView() {
  const [rows, review, o] = await Promise.all([sharedRead("posts", () => ask({ cmd: "posts" })), reviewRows(), sharedRead("overview", () => ask({ cmd: "overview" }))]);
  const agreed = allAgreed();
  return bookedUnapproved(rows, review).map((x) => {
    const reel = (o.reels || []).find((r) => r.slug === x.slug), j = jobs.get(x.slug), making = ["queued", "running"].includes(j?.status) && ["build", "remix"].includes(j.kind);
    const words = making ? null : wordsGate(x.slug), people = !!reel?.faces && !reel.consent && !reel.blurFaces && !agreed;
    // making: a new version is on its way · make: the plan changed and nothing makes it · watch: ready for a person's yes
    const next = making ? "making" : !reel?.rendered || reel.picturesPending || reel.wordsPending ? "make" : "watch";
    return { ...x, next, needs: [...(people ? ["consent"] : []), ...(words ? ["words"] : [])], ...(words ? { words } : {}), title: reel?.title || "", ...(making ? { job: jobView(j) } : {}) };
  });
}
const swapping = () => [...jobs.values()].some((j) => ["queued", "running"].includes(j.status) && (j.kind === "helper" || /^post-/.test(j.slug)));
/* A reel that finishes rendering gets its AI score by itself (the reviewer's hook and look marks; about $0.0075, priced
   against the AI limits first), one at a time, so new reels are never left with a partial score. Skipped without an AI
   key, when the reel already has a review, or when the limits refuse it. Shows on the board as ai-<slug>. */
const scoreQueue = [];
let scoreRunning = false;
function autoScore(slug) {
  if (!SLUG_RX.test(slug || "") || scoreQueue.includes(slug)) return;
  if (existsSync(join(DATA, "ai", "reviews", `${slug}.json`))) {
    // A review of an earlier render with findings, or of other words, is read again (trust.mjs reviewIsStale).
    const { review, stamp } = reviewAndStamp(slug);
    let key = "";
    try { key = wordsKeyOf(JSON.parse(readFileSync(join(PROJECTS_DIR, `${slug}.json`), "utf8")), (t) => createHash("sha1").update(t, "utf8").digest("hex")); } catch { key = ""; }
    if (!reviewIsStale(review, stamp, key)) return;
  }
  scoreQueue.push(slug);
  if (!scoreRunning) runScoreQueue();
}
async function runScoreQueue() {
  scoreRunning = true;
  try {
    while (scoreQueue.length) {
      const slug = scoreQueue.shift();
      try {
        // No reviewer key (a new install, or a project that does not use AI): skip quietly, as promised above, instead
        // of leaving a failed ai-<slug> job on the board after every render.
        const st = await ai("status").catch(() => null);
        // Your own vision model reviews from still frames for free (py/studio/ai.py review_basis): no key needed then.
        if (!st?.keys?.openrouter && st?.reviewBasis !== "frames") { console.log(`[auto-score] ${slug}: skipped, no OpenRouter key and no vision model of your own`); continue; }
        const input = aiInput({ slug, tools: ["review"] });
        const est = await ai("estimate", input);
        if (!est.fits) { console.log(`[auto-score] ${slug}: ${est.refusal}`); continue; }
        const aj = startAi(input, false);
        while (["queued", "running"].includes(aj.status)) await new Promise((r) => setTimeout(r, 3000));
      } catch (e) { console.error(`[auto-score] ${slug}: ${e.message || e}`); }
    }
  } finally { scoreRunning = false; }
}
function startScoreAll() {
  const key = "score-all", prev = jobs.get(key);
  if (prev && ["queued", "running"].includes(prev.status)) return prev;
  const job = { slug: key, kind: "score", status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 0, stages: 1, done: 0, of: 0, label: "finding reels without an AI review" };
  jobs.set(key, job); broadcast("job", job, true);
  (async () => {
    const sc = await perf("scores");
    const o = await ask({ cmd: "overview" });
    const ready = new Set((o.reels || []).filter((r) => r.rendered && !["queued", "running"].includes(jobs.get(r.slug)?.status)).map((r) => r.slug));
    const todo = Object.entries(sc.scores || {}).filter(([s, v]) => (v.missing || []).includes("hook") && ready.has(s)).map(([s]) => s);
    job.of = todo.length; broadcast("job", job, true);
    for (const slug of todo) {
      if (job.cancel) break;
      job.label = `AI review of ${slug}`; broadcast("job", job, true);
      const input = aiInput({ slug, tools: ["review"] });
      const est = await ai("estimate", input).catch((e) => ({ fits: false, refusal: e.message }));
      if (!est.fits) { job.lines.push(`${slug}: ${est.refusal}`); break; }
      const aj = startAi(input, false);
      while (["queued", "running"].includes(aj.status)) await new Promise((r) => setTimeout(r, 2000));
      if (aj.status !== "done") job.lines.push(`${slug}: ${(aj.lines || []).slice(-1)[0] || aj.status}`);
      job.done++; broadcast("job", job, true);
    }
    const failed = job.lines.length;
    Object.assign(job, { status: job.done || !todo.length ? "done" : "error", ended: Date.now(), label: `${job.done - failed} of ${todo.length} reels scored${failed ? `, ${failed} not` : ""}`, result: { scored: job.done - failed, of: todo.length } });
    broadcast("job", job, true);
  })().catch((e) => { Object.assign(job, { status: "error", ended: Date.now(), label: String(e.message || e).split(/\r?\n/)[0] }); job.lines.push(job.label); broadcast("job", job, true); });
  return job;
}
let replaceTicking = false;
/** A video by its headline, as the pages name it; its slug when there is no plan. */
function reelTitle(slug) {
  try { const p = JSON.parse(readFileSync(join(PROJECTS_DIR, `${slug}.json`), "utf8")); return String((p.beats || []).find((b) => b.kind === "hook")?.ja || p.title_ja || slug).replace(/\n/g, " ").trim(); } catch { return slug; }
}
const bookedAt = (at, tag) => new Date(at).toLocaleString(tag, { timeZone: AUDIENCE_TZ || undefined, weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
async function tickReplace() {
  if (QUIET) return;  // STUDIO_QUIET: a second studio for looking only (nothing runs by itself)
  let s = autoReplaceState();
  if ((!s.on && !Object.keys(s.asked || {}).length) || replaceTicking || swapping()) return;
  replaceTicking = true;
  let started = false;
  try {
    const list = await staleBookings();
    s = autoReplaceState();  // read again: switched off, or asked for, while the list was read (it was written back as before)
    const next = pickNext(list, s);
    if (!next) return;
    saveAutoReplace(noteStart(s, next));
    const job = UNSCHEDULERS.includes(next.network) ? startHelperReplace({ slug: next.slug, network: next.network, at: next.at, postId: next.id })
      : startTask(`post-${next.slug}-${next.network}`, "post", ["publish", "--replace", String(next.id)]);
    { const [s, n] = [reelTitle(next.slug), netName(next.network)]; writeEvent("note", { text: `“${s}”: ${n} is getting the new video now, for ${bookedAt(next.at, "en-GB")} as before.`, ja: `「${s}」：${n}の予約を新しい動画に差し替えています（日時は${bookedAt(next.at, "ja-JP")}のまま）。` }); }
    watchSwap(next, job);
    started = true;
  } catch (e) { console.error(`[auto-replace] ${e.message || e}`); }
  finally { replaceTicking = false; if (started) setTimeout(tickReplace, 60_000); }  // the next one a minute after this finishes
}
/* A swap counts only when it ends well: for TikTok that is the old booking taken off AND the new one booked. */
async function watchSwap(b, job) {
  const settle = async (j, ms) => { const t0 = Date.now(); while (j && ["queued", "running"].includes(j.status) && Date.now() - t0 < ms) await new Promise((r) => setTimeout(r, 3000)); return j; };
  let end = await settle(job, 3600e3);
  if (end?.status === "done" && UNSCHEDULERS.includes(b.network)) {
    const t0 = Date.now(); let book = null;
    while (!book && Date.now() - t0 < 60e3) { book = jobs.get(`helper-${b.slug}-${b.network}`); if (!book || (book.queued || 0) < (job.queued || 0)) { book = null; await new Promise((r) => setTimeout(r, 2000)); } }
    end = await settle(book, 3600e3);
  }
  const ok = end?.status === "done";
  const err = ok ? "" : (end?.lines || []).slice(-1)[0] || end?.label || end?.status || "did not finish";
  saveAutoReplace(noteResult(autoReplaceState(), b, ok, Date.now(), err));
  if (!ok) { const p = postJobProblem("", { title: reelTitle(b.slug), name: netName(b.network), reason: err, swap: true }); writeEvent("note", { text: `${p.title}. ${p.detail}`, ja: `${p.ja.title}。${p.ja.detail}` }); }
}
setInterval(tickReplace, 5 * 60_000);
setTimeout(tickReplace, 120_000);
// BL-144: a project never read before (a new one, its folder already full) is read a few seconds after start, so Home
// does not say "Drop your videos here" over footage that is already there (server/first-start.mjs).
if (firstStartRead({ quiet: QUIET, watchMinutes: WATCH_MINUTES, data: DATA }).read) setTimeout(() => startWatch("first start"), 5_000);
// The free music the installer left for later: 1 to 5 minutes a new person no longer waits for before the page opens.
const MUSIC = musicLater(DATA);
const musicCount = () => { try { return readdirSync(join(DATA, "audio", "music")).filter((f) => /\.(mp3|ogg|oga|wav|flac|m4a)$/i.test(f)).length; } catch { return 0; } };
if (!QUIET && MUSIC.due()) setTimeout(() => {
  const job = startTask("music", "music", ["audio", "--seed"], (j) => {
    if (j.cancelled) return;  // put aside for something a person pressed: the note stays, the next start fetches the rest
    if (musicCount()) MUSIC.done();
    else { j.label = "no music came: tried again at the next start"; broadcast("job", j, true); }
    pump(); saveQueue();
  });
  job.label = "fetching free music"; broadcast("job", job);
}, 1_000);
// The sample cafe, with no reel made yet: a person pressed for one, so it is made also where nothing is drafted by itself.
if (ACTIVE_WS?.sample && !QUIET && !draftsState().total) setTimeout(() => startWatch("sample"), 3000);
if (WATCH_MINUTES > 0) {
  setTimeout(tickWatch, 90_000);  // first look shortly after start, once the helper has loaded
  setInterval(tickWatch, WATCH_MINUTES * 60_000);
  watch.next = Date.now() + 90_000;
}
/* A folder from the page: an absolute path, no control characters, a sane length. */
function folderArg(value) {
  if (typeof value !== "string" || value.length < 1 || value.length > 1024 || /[\u0000-\u001f]/.test(value)) return null;
  if (!/^([A-Za-z]:[\\/]|\/)/.test(value) || onNetwork(value)) return null;
  return value;
}
/* A YouTube upload runs beside the render queue (network, not CPU) and reports like a render. */
function startUpload(slug, { at, privacy }) {
  slugGuard(slug);
  const prev = jobs.get(slug);
  if (prev && (prev.status === "queued" || prev.status === "running")) throw new Error(`${slug} is busy: ${prev.label}`);
  const job = { slug, kind: "youtube", status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 0, stages: 2, done: 0, of: 0, label: "connecting to YouTube" };
  jobs.set(slug, job);
  const args = ["youtube", "upload", slug, "--privacy", privacy || "private", ...(at ? ["--at", at] : [])];
  const child = spawn(PY, ["-m", "studio", ...args], { cwd: ROOT, env: ENV, windowsHide: true });
  let err = "";
  followJob(child, job, { changed: () => broadcast("job", job) });
  child.stderr.on("data", (c) => { err += c; });
  whenEnded(child, (code, e) => {
    if (e) err += `\nThe studio could not start Python (${e.message}). Run the setup again, then try once more.`;
    job.ended = Date.now();
    job.status = code === 0 && job.result ? "done" : "error";
    if (job.status === "done") Object.assign(job, { stage: job.stages, done: 1, of: 1, label: job.result.publishAt ? "scheduled on YouTube" : "on YouTube" });
    else job.lines.push(lastError(err) || "upload failed");
    recordJob(job);
    broadcast("job", job, true);
  });
  return job;
}
/* ---------- the browser helper schedules X, TikTok, Google Maps and LINE posts (server/helper.mjs, docs/helper.md) ----------
   Approved reels only, never twice at the same slot, one helper job at a time (inLane), reported like a render. */
const GBP_LOCATION = String(pick("STUDIO_GBP_LOCATION", "")).replace(/\D/g, "");
rememberListing(HOME_DIR, ACTIVE_WS?.id || "main", GBP_LOCATION);
/** The Google Maps listings the other projects were given in their settings: this one never posts to them. */
function otherListings() {
  const w = readWorkspaces(), here = ACTIVE_WS?.id || "main";
  const main = here === "main" ? [] : [SHELL_ENV.STUDIO_GBP_LOCATION, FILE_ENV_BASE.STUDIO_GBP_LOCATION];
  return [...main, ...w.list.filter((x) => x.id !== here).map((x) => x.env?.STUDIO_GBP_LOCATION)].map((v) => String(v || "").replace(/\D/g, "")).filter(Boolean);
}
const LINKEDIN_PAGE = String(pick("STUDIO_LINKEDIN_PAGE", "")).replace(/\D/g, "");  // the company page LinkedIn posts go to
/** {why} when it must not be scheduled, else {what: {file, text, extra, headline}}. known = {rows, posts} already read. */
async function helperScheduleCheck(slug, network, at, { postId, job, known } = {}) {
  const rows = known?.rows || (await reviewRows());
  const posts = known?.posts || await ask({ cmd: "posts" });
  const draft = rows.find((r) => r.slug === `story-${slug}`) || rows.find((r) => r.slug === slug);
  const no = chromeRefusal(network);
  if (no) return { why: no };
  const prev = jobs.get(`helper-${slug}-${network}`);
  const busy = !!prev && prev !== job && ["queued", "running"].includes(prev.status);
  if (postId !== undefined) {
    const own = posts.find((r) => r.id === postId);
    if (!own || own.slug !== slug || own.network !== network || own.status !== "planned") return { why: `Post ${postId} is not a planned ${network} post of ${slug}.` };
  }
  // A planned reminder this fulfils is not a duplicate of itself.
  const why = scheduleRefusal({ status: draft?.status, slug, network, at, posts: posts.filter((r) => r.id !== postId), busy });
  if (why) return { why };
  const m = manifestOf(slug);
  const what = m && postFor(m, network, allowed);
  if (!what) return { why: `${slug} has no ${network} file yet: open it and press Prepare files.` };
  if (!allowed(what.file) || !existsSync(what.file)) return { why: `The ${network} file of ${slug} is missing; press Prepare files again.` };
  return { what };
}
function endHelperJob(job, status, message) {
  if (job.ended) return;  // stopped at its time limit; work that finishes later does not end it again
  Object.assign(job, { status, ended: Date.now(), started: job.started || Date.now(), label: message });
  if (status === "done") Object.assign(job, { stage: job.stages, done: 1, of: 1 });
  else job.lines.push(message);
  recordJob(job);
  if (job.slug === "helper-perf" && !job.idle) { perfCache.clear(); warmPerf(); }  // new readings: Results and the planner read them
  broadcast("job", job, true);
}
/** Queue one scheduling job. batch: shared by a week's jobs, so one "sign in" stops the rest on that network. */
/* The Chrome link carries files up to 48 MB. Over that, a lighter copy (same size and frame rate, made once) goes
   instead of the job failing; the original is untouched. Sites re-encode what they receive anyway. */
/* A lighter H.264 copy of a reel at kbps (same size and frame rate), without blocking the server; stopped after 10 min.
   Resolves with the copy's path; rejects with ffmpeg's last words. */
function lighterCopy(src, out, kbps, timeoutMs = 600_000) {
  mkdirSync(dirname(out), { recursive: true });
  // Renamed when whole: a copy cut off half way is newer than its video, so the next post would have taken it for good.
  const part = out.replace(/(\.\w+)$/, ".part$1");
  return new Promise((done, fail) => {
    const child = spawn(FFMPEG, ["-y", "-v", "error", "-i", src, "-c:v", "libx264", "-preset", "medium", "-b:v", `${kbps}k`, "-maxrate", `${kbps}k`, "-bufsize", `${kbps * 2}k`, "-pix_fmt", "yuv420p", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "128k", "-movflags", "+faststart", part], { stdio: ["ignore", "ignore", "pipe"], windowsHide: true });
    let err = "", late = false;
    const timer = setTimeout(() => { late = true; killTree(child); }, timeoutMs);
    child.stderr.on("data", (c) => { err = (err + c).slice(-400); });
    child.on("error", (e) => { clearTimeout(timer); fail(e); });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0 && !late && existsSync(part)) try { renameSync(part, out); return done(out); } catch (e) { return fail(e); }
      rmSync(part, { force: true });
      fail(new Error(late ? `the lighter copy took longer than ${Math.round(timeoutMs / 60_000)} minutes and was stopped` : `could not make a lighter copy of the video${err.trim() ? `: ${err.trim().slice(-200)}` : ""}`));
    });
  });
}
function chromeSized(file, sec, onLabel) {
  if (statSync(file).size <= 47e6) return Promise.resolve(file);
  const lite = join(RENDERS, "share-cache", `${file.split(/[\\/]/).pop().replace(/\.mp4$/i, "")}_chrome.mp4`);
  if (existsSync(lite) && statSync(lite).mtimeMs >= statSync(file).mtimeMs) return Promise.resolve(lite);
  onLabel("making a lighter copy for Chrome");
  const kbps = Math.max(1500, Math.floor((44 * 8e3) / Math.max(1, sec || 30)) - 160);
  return lighterCopy(file, lite, kbps);
}
function startHelperSchedule({ slug, network, at, postId, rehearse = false, batch = null }) {
  const key = `helper-${slug}-${network}`;
  const job = { slug: key, kind: "helper", status: "queued", queued: Date.now(), lines: [], stage: 0, stages: 7, done: 0, of: 0, label: "waiting for the helper" };
  jobs.set(key, job);
  broadcast("job", job, true);
  inLane(async () => {
    if (batch?.signin?.has(network)) return endHelperJob(job, "error", `Sign in to ${network} in the helper window once, then schedule again.`);
    // Checked again at its turn: the log or the review may have changed while it waited.
    const again = await helperScheduleCheck(slug, network, at, { postId, job });
    if (again.why) return endHelperJob(job, "error", again.why);
    Object.assign(job, { status: "running", started: Date.now(), label: `opening ${network}` });
    broadcast("job", job, true);
    const sized = await chromeSized(again.what.file, manifestOf(slug)?.durationSec, (label) => { job.label = label; broadcast("job", job); });
    const press = (reached) => helperSchedule({ home: HOME_DIR, network, file: sized, text: again.what.text, at, rehearse,
      extra: { ...again.what.extra, project: ACTIVE_WS?.id || "main", account: channelsView().channels.find((c) => c.id === network)?.account || "", otherLocations: otherListings(), ...(GBP_LOCATION ? { location: GBP_LOCATION } : {}), ...(LINKEDIN_PAGE ? { linkedinPage: LINKEDIN_PAGE } : {}) },
      onStep: (label, stage, stages) => { reached(stage); Object.assign(job, { label, stage, stages }); broadcast("job", job); } });
    const r = rehearse ? await press(() => {}) : await handOver({ ask, slug, network, at, postId, press });
    if (r.state === "signin") batch?.signin?.add(network);
    job.result = r;
    endHelperJob(job, ["scheduled", "rehearsed"].includes(r.state) ? "done" : "error", r.message);
  }).catch((e) => endHelperJob(job, "error", `The helper stopped: ${String(e.message || e).split(/\r?\n/)[0]}`));
  return job;
}
/* Replace a booking booked in your Chrome: take the old one off the site (helper.unschedule), mark it replaced, then
   book the reel's current render in the same slot (startHelperSchedule). Approved reels only. */
function startHelperReplace({ slug, network, at, postId }) {
  const key = `replace-${slug}-${network}`;
  const job = { slug: key, kind: "helper", status: "queued", queued: Date.now(), lines: [], stage: 0, stages: 5, done: 0, of: 0, label: "waiting for the helper" };
  jobs.set(key, job);
  broadcast("job", job, true);
  inLane(async () => {
    const refusal = approvalRefusal((await reviewRows()), slug);
    if (refusal) return endHelperJob(job, "error", refusal);
    Object.assign(job, { status: "running", started: Date.now(), label: `opening ${network}` });
    broadcast("job", job, true);
    const r = await helperUnschedule({ home: HOME_DIR, network, at, onStep: (label, stage, stages) => { Object.assign(job, { label, stage, stages }); broadcast("job", job); } });
    if (!["removed", "gone"].includes(r.state)) return endHelperJob(job, "error", r.message);
    try { await ask({ cmd: "posts", action: "replaced", id: postId }); } catch (e) { return endHelperJob(job, "error", `${r.message} The log could not mark it replaced (${String(e.message || e).split(/\r?\n/)[0]}).`); }
    job.result = r;
    endHelperJob(job, "done", `${r.message} Booking the new version…`);
    startHelperSchedule({ slug, network, at });
  }).catch((e) => endHelperJob(job, "error", `The helper stopped: ${String(e.message || e).split(/\r?\n/)[0]}`));
  return job;
}
/* Stop every booking from a day on (POST /api/posts/stop, posting.stop_from; 29 Nov 2026, the owner: "stop the scheduled
   tasks from tomorrow onwards"). One job, "posts-stop": stage 1 is `posts stop` (the studio's own rows removed, YouTube
   Shorts made private with no publish time, Facebook unbooked); stage 2 takes each X / TikTok booking off the site in your
   Chrome, one at a time in the helper lane (helper.unschedule, as Replace does), and marks it dropped once it is off
   (gone counts: nothing left there to remove). By-hand rows are left in the result for the person's checklist. */
const STOP_KEY = "posts-stop";
const STOP_NAMES = { x: "X", tiktok: "TikTok" };
function startStopBookings({ from, networks = [], slugs = [], overCap = 0 }) {
  const prev = jobs.get(STOP_KEY);
  if (prev && ["queued", "running"].includes(prev.status)) return prev;
  const job = { slug: STOP_KEY, kind: "stop", status: "running", queued: Date.now(), started: Date.now(), lines: [], stage: 1, stages: 2, done: 0, of: 0, label: "taking back what the studio holds" };
  jobs.set(STOP_KEY, job);
  broadcast("job", job, true);
  const args = ["posts", "stop", "--from", from, ...(networks.length ? ["--networks", networks.join(",")] : []), ...(slugs.length ? ["--slugs", slugs.join(",")] : []), ...(overCap ? ["--over-cap", String(overCap)] : [])];
  const child = spawn(PY, ["-m", "studio", ...args], { cwd: ROOT, env: ENV, windowsHide: true });
  let buf = "", err = "", result = null;
  child.stdout.on("data", (c) => {
    buf += c;
    const lines = buf.split(/\r?\n/); buf = lines.pop();
    for (const line of lines) {
      const step = /^PROGRESS (\d+)\/(\d+) (.*)$/.exec(line);
      if (step) { Object.assign(job, { done: +step[1], of: +step[2], label: step[3] }); broadcast("job", job); }
      else if (line.startsWith("RESULT ")) { try { result = JSON.parse(line.slice(7)); } catch { /* cut off: an error below */ } }
    }
  });
  child.stderr.on("data", (c) => { err = (err + c).slice(-8000); });
  whenEnded(child, async (code, e) => {
    if (e) return endHelperJob(job, "error", `Stopping could not start Python: ${e.message}`);
    if (buf.startsWith("RESULT ")) { try { result = JSON.parse(buf.slice(7)); } catch { /* cut off */ } }
    if (code !== 0 || !result) return endHelperJob(job, "error", lastError(err) || "Stopping the bookings failed.");
    job.result = result;
    // The rows of the list itself (left.helper holds copies), so the page sees each one's outcome in place.
    const byId = new Map((result.rows || []).map((r) => [r.id, r]));
    const helperRows = (result.left?.helper || []).map((r) => byId.get(r.id) || r);
    Object.assign(job, { stage: 2, done: 0, of: helperRows.length, label: helperRows.length ? "taking TikTok bookings off in your Chrome" : "finished" });
    broadcast("job", job, true);
    const signin = new Set();
    for (const row of helperRows) {
      const name = STOP_NAMES[row.network] || row.network;
      try {
        if (signin.has(row.network)) Object.assign(row, { done: false, error: `Sign in to ${name} in the helper window, then press Stop again.` });
        else {
          const r = await inLane(() => helperUnschedule({ home: HOME_DIR, network: row.network, at: row.at,
            onStep: (label) => { job.label = `${name}: ${label}`; broadcast("job", job); } }));
          if (r.state === "signin") signin.add(row.network);
          if (["removed", "gone"].includes(r.state)) {
            await ask({ cmd: "posts", action: "stopped", id: row.id, from: result.from, how: r.state === "gone" ? `not listed on ${name} any more` : `taken off ${name} in your Chrome` });
            Object.assign(row, { done: true, result: r.message });
          } else Object.assign(row, { done: false, error: r.message });
        }
      } catch (e) { Object.assign(row, { done: false, error: String(e.message || e).split(/\r?\n/)[0] }); }
      job.done += 1;
      broadcast("job", job);
    }
    const all = result.rows || [], ok = all.filter((r) => r.done).length, bad = all.filter((r) => r.done === false).length, hand = (result.left?.["by-hand"] || []).length;
    result.summary = `Stopped ${ok} of ${all.length} booking${all.length === 1 ? "" : "s"} from ${result.from}` + (bad ? `; ${bad} could not be taken back (see the list)` : "") + (hand ? `; ${hand} to remove by hand` : "") + ".";
    endHelperJob(job, bad ? "error" : "done", result.summary);
  });
  return job;
}
/* Performance from the networks' own pages (TikTok, X, Pinterest, Google Maps, LinkedIn), read in your Chrome by the
   helper: read only. Each reading is stored like /api/perf/manual with source "browser"; one job, in the helper lane. */
const SPECIFIC_POST = /\/status\/\d+|\/pin\/\d+|\/video\/\d+|\/feed\/update\/urn/;
const PERF_TRIES = join(DATA, "perf-tries.json");
const perfTries = () => { try { return waitLonger(JSON.parse(readFileSync(PERF_TRIES, "utf8"))); } catch { return waitLonger(); } };
function startPerfBrowser({ networks = [], why = "asked" } = {}) {
  const key = "helper-perf";
  const prev = jobs.get(key);
  if (prev && ["queued", "running"].includes(prev.status)) return prev;
  const job = { slug: key, kind: "helper", status: "queued", queued: Date.now(), lines: [], stage: 0, stages: 2, done: 0, of: 0, label: "waiting for the helper", why };
  jobs.set(key, job);
  broadcast("job", job, true);
  inLane(() => withLimit((async () => {
    Object.assign(job, { status: "running", started: Date.now(), label: "finding the posts that need numbers" });
    broadcast("job", job, true);
    const { needsNumbers = [] } = await perf("needs", networks.length ? { networks } : {});
    const ms = manifests();
    // A post that could not be read waits longer each time (1, 2, 4 hours, at most a day). A person who asks gets them all.
    const later = perfTries(), wait = (n) => `${n.post_id} ${n.checkpoint}`;
    const may = mayRead(channelsView().channels), wanted = needsNumbers.filter((n) => PERF_NETWORKS.includes(n.network) && may.includes(n.network)), now = why === "timer" ? wanted.filter((n) => later.ready(wait(n))) : wanted;
    const items = now.map((n) => {
      const what = (() => { try { return postFor(ms.find((m) => m.slug === n.slug), n.network); } catch { return null; } })();
      return { ...n, hint: what?.text?.split("\n").find((l) => l.trim()) || "" };
    });
    if (!items.length) {
      if (why === "timer") job.idle = wanted.length ? "waiting" : "nothing";
      job.result = { stored: [], left: [], summary: wanted.length ? `${wanted.length} post${wanted.length === 1 ? "" : "s"} could not be read before; they are tried again later.` : "Every post that is out already has its numbers for now." };
      return endHelperJob(job, "done", job.result.summary);
    }
    // Each network's account name from Settings (Pinterest finds an unlinked pin on its own page by title).
    const accounts = Object.fromEntries((channelsView().channels || []).filter((c) => c.account).map((c) => [c.id, c.account]));
    const read = await readPerf({ home: HOME_DIR, items, accounts, stopped: () => Boolean(job.ended),
      onStep: (label, stage, stages) => { Object.assign(job, { label, stage, stages }); broadcast("job", job); } });
    const stored = [], left = [];
    // A post booked before its reel got new words shows the older text, so "not found" by the new text proves nothing.
    const [logRows, ov] = await Promise.all([ask({ cmd: "posts" }).catch(() => []), ask({ cmd: "overview" }).catch(() => ({ reels: [] }))]);
    const rowOf = new Map((Array.isArray(logRows) ? logRows : []).map((p) => [Number(p.id), p]));
    const reelOf = new Map((ov.reels || []).map((x) => [x.slug, x]));
    for (const r of read) {
      if (r.state === "missing" && bookedBeforeNewWords(rowOf.get(Number(r.post_id)), reelOf.get(r.slug)))
        Object.assign(r, { state: "unsure", message: `${r.message} It was booked before the reel got new words, so the network shows the older text: look for it there, then press It's out.` });
      // Found on the network (no numbers yet, or LINE, which has none): the post is out (py/studio/live.py seen).
      if (r.state === "found") await ask({ cmd: "live", action: "seen", id: r.post_id, url: r.page && SPECIFIC_POST.test(r.page) ? r.page : "", source: "found in your Chrome" }).catch(() => {});
      // Not found: marked missing only once it is hours past its time and still booked (live.missing decides).
      if (r.state === "missing") await ask({ cmd: "live", action: "missing", id: r.post_id, why: r.message }).catch(() => {});
      if (r.state !== "read") { left.push({ post_id: r.post_id, network: r.network, slug: r.slug, state: r.state, message: r.message, ...(r.unread ? { unread: true } : {}) }); continue; }
      try {
        const s = await perf("manual", { post_id: r.post_id, ...r.numbers, source: "browser", note: "read in your Chrome by the helper",
          ...(r.page ? { page: r.page } : {}), ...(r.remote_id ? { remote_id: String(r.remote_id) } : {}) });
        stored.push({ post_id: r.post_id, network: r.network, slug: r.slug, checkpoint: s.stored.checkpoint, ...r.numbers });
        // The log learns the post's own link once (it often holds a profile or a scheduled-list address).
        // TikTok is read off its content list: the reading's video id gives the post's own address instead.
        const own = r.page && SPECIFIC_POST.test(r.page) ? r.page : tiktokVideoUrl(r);
        if (own && !SPECIFIC_POST.test(r.url || "")) await ask({ cmd: "posts", action: "link", id: r.post_id, url: own }).catch(() => {});
      } catch (e) { left.push({ post_id: r.post_id, network: r.network, slug: r.slug, state: "failed", message: String(e.message || e).split(/\r?\n/)[0] }); }
    }
    const got = new Set(stored.map((x) => x.post_id)), signedOut = new Set(left.filter((x) => x.state === "signin").map((x) => x.post_id));
    for (const n of now) if (got.has(n.post_id)) later.worked(wait(n)); else later.failed(wait(n), Date.now(), signedOut.has(n.post_id) ? 3 * 3600e3 : undefined);
    try { writeWhole(PERF_TRIES, JSON.stringify(later.tries)); } catch { /* tried again next hour, as before */ }
    // A post that shows no counts yet (state "missing": too new, or the site has not counted it) is not a failure: it
    // is read again on the next hourly round. Only a real problem (sign-in, a failed read, a page whose counts the
    // studio no longer understands: `unread`) makes the job an error.
    const notYet = left.filter((x) => !x.unread && ["missing", "unsure", "found", "unreadable"].includes(x.state)).length, real = left.length - notYet;  // unsure: booked with older words (bookedBeforeNewWords)
    const summary = `Read ${stored.length} of ${items.length} post${items.length === 1 ? "" : "s"} in your Chrome`
      + (notYet ? `; ${notYet} not showing numbers yet (read again next hour)` : "") + (real ? `; ${real} not read (see the list)` : "") + ".";
    job.result = { stored, left, summary };
    // A network none of whose posts could be read ends the job as an error even when another network's were: X went
    // unread for five days behind "done" (11-16 Dec 2026).
    const { blind, signin, ok, failed } = readOutcome(stored, left);
    for (const [n, name] of signin) PROBLEMS.record(signedOutProblem(n, name), 2);  // kept while the hourly read still finds it so
    if (ok.filter((n) => PROBLEMS.clear(`job:helper-perf-signin-${n}`)).length || signin.length) setTimeout(() => tickProblems().catch(() => {}), 1000);
    if (blind.length) job.causeOf = [`${blind.join(", ")}: the page could not be read; it may have changed.`, `${blind.join("・")}：ページを読み取れませんでした。ページが変わったのかもしれません。`];
    endHelperJob(job, failed ? "error" : "done", summary + (blind.length ? ` ${job.causeOf[0]}` : "") + (signin.length ? ` Sign in to ${signin.map((x) => x[1]).join(", ")} in your Chrome.` : ""));
  })(), 15 * 60e3, "Reading the numbers")).catch((e) => endHelperJob(job, "error", `Reading the numbers stopped: ${String(e.message || e).split(/\r?\n/)[0]}`));
  return job;
}
/** The history the Log page reads: one line per finished job (render, sound, upload, footage scan). */
function loadHistory() {
  try {
    return recentJobs(readFileSync(join(RENDERS, "jobs.jsonl"), "utf8").split(/\r?\n/).filter(Boolean)
      .map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean));
  } catch { return []; }
}
/* Rounds that found nothing filled the history (15,635 of 22,637 lines on 28 Dec 2026): they go to jobs.old.jsonl once. */
if (!QUIET) shorterLog(join(RENDERS, "jobs.jsonl"), (r) => /^post-due(-|$)/.test(r.slug || "") && r.status === "done" && r.last === "finished");
const history = loadHistory();
/* The Problems list: problems.json beside the project's data, checked every 5 minutes and after each job. */
// A look-only studio (STUDIO_QUIET) starts from the running studio's list but keeps its own copy, never rewriting it.
const PROBLEMS = problemStore(join(DATA, "problems.json"), QUIET ? { saveTo: join(DATA, "tmp", `problems-${PORT}.json`) } : {});
const PROBLEM_KINDS = { build: "make", remix: "remix", versions: "re-cut", vlog: "long video", vlogup: "upload", publish: "post", upload: "upload", product: "product video", openings: "three openings" };
/* What a job did, in words ("helper-perf" is "Reading view numbers"): [English, Japanese], or null for a reel's own name. */
function jobWords(slug = "") {
  if (slug === "helper-perf") return ["Reading view numbers", "再生数の読み取り"];
  const rd = /^ready-(?:story-)?(.+)$/.exec(slug); if (rd) return [`Copying ${rd[1]} to the ready folder`, `${rd[1]}の投稿用フォルダへのコピー`];
  if (slug === "footage") return ["Checking footage folders", "素材フォルダの確認"];
  if (/^live-/.test(slug)) return ["The went-live check", "公開の確認"];
  if (/^post-due-/.test(slug)) return ["Posting what was due", "予定の投稿"];
  const op = /^openings-(.+)$/.exec(slug); if (op) return [`Three openings of ${op[1]}`, `${op[1]}の3つの出だし`];
  const v = /^vlog-(\d+)$/.exec(slug); if (v) return [`Long video part ${v[1]}`, `長い動画のパート${v[1]}`];
  const h = /^helper-(.+?)-(line-oa|(?:instagram|photo)-story|[a-z]+)$/.exec(slug); if (h) return [`Posting ${h[1]} through your Chrome (${h[2]})`, `Chrome経由の投稿：${h[1]}（${h[2]}）`];
  return null;
}
/* A cause a person can act on, in place of a Python error and a file path [en, ja], or null. The renderer's own log
   holds the reason ("remotion failed …; see …raw_9x16.log"): on 15 Nov it was ENOSPC, the drive full. */
function jobCause(lines, last) {
  let text = lines.slice(-20).join("\n");
  const log = /see (\S+\.log)\s*$/.exec(last)?.[1];
  if (log) try { const all = readFileSync(log, "utf8"); text += "\n" + all.slice(-20000); } catch { /* the log is gone */ }
  if (/ENOSPC|no space left on device/i.test(text)) {
    const drive = /ENOSPC[^\n]*?-> '([A-Za-z]:)\\/.exec(text)?.[1] || "the drive";
    return [`The computer ran out of disk space on ${drive} while making it. Check there is free space again, then open the reel and make it again.`,
      `作成中に${drive === "the drive" ? "ドライブ" : drive}の空き容量がなくなりました。空きが戻っていることを確かめてから、リールを開いてもう一度作ってください。`];
  }
  return null;
}
/** A job that ended in an error: kept as a problem for a week (or until dismissed), with its last line. */
function noteJobProblem(job) {
  // The same job finished fine later: its earlier failure is over (a one-off timeout stayed red for a week, 13-14 Nov).
  if (job.status === "done") { if (PROBLEMS.clear(`job:${job.slug}`)) setTimeout(() => tickProblems().catch(() => {}), 1000); return; }
  if (job.status !== "error" || job.cancelled) return;
  const what = PROBLEM_KINDS[job.kind] || "job";
  const verUse = /^ver-/.test(job.slug || "");
  const named = jobWords(job.slug);
  // A reel's make or remix: the fix is on the reel (Make again), not in the log (17 Nov: 11 cards said "See the log").
  const reelJob = ["build", "remix"].includes(job.kind) && SLUG_RX.test(job.slug || "");
  const fix = verUse ? ["Versions", "バージョン", "#/versions"] : /^vlog/.test(job.slug || "") ? ["Long videos", "長い動画", "#/videos"]
    : job.kind === "product" ? ["Product videos", "プロダクト動画", "#/product"]
    : job.kind === "openings" ? ["Open the reel", "リールを開く", `#/reel/${job.slug.slice(9)}`]
    : reelJob ? ["Open the reel", "リールを開く", `#/reel/${job.slug}`] : ["See the log", "ログを見る", "#/log/activity"];
  const last = String((job.lines || []).slice(-1)[0] || job.label || "");
  const cause = jobCause(job.lines || [], last);
  // Reading numbers: its own group and fix (problems.mjs numbersJobProblem), never "Making stopped" with a render fix.
  if (isNumbersJob(job.slug)) { PROBLEMS.record(numbersJobProblem(job.slug, { detail: last.slice(0, 240), detailJa: job.causeOf?.[1] || "" })); setTimeout(() => tickProblems().catch(() => {}), 2000); return; }
  const sent = !named && !cause && /^post-(.+?)-(line-oa|(?:instagram|photo)-story|[a-z]+)$/.exec(job.slug || "");  // which video, where, and what to do
  if (sent && netName(sent[2]) !== sent[2]) { PROBLEMS.record(postJobProblem(job.slug, { title: reelTitle(sent[1]), name: netName(sent[2]), reason: last, swap: /^replacing booking/.test(job.label || "") })); setTimeout(() => tickProblems().catch(() => {}), 2000); return; }
  PROBLEMS.record({
    id: `job:${job.slug}`, level: "red",
    title: verUse ? `The new version of ${job.slug.slice(4)} was not used` : named ? `${named[0]} did not finish` : `The ${what} of ${job.slug} did not finish`,
    detail: (cause ? cause[0] : last || "It stopped with an error.").slice(0, 300),
    fix: { label: fix[0], href: fix[2] },
    ja: { title: verUse ? `${job.slug.slice(4)}の新しい版は使われませんでした` : named ? `${named[1]}が最後まで終わりませんでした` : `${job.slug}の処理が最後まで終わりませんでした`,
      detail: (cause ? cause[1] : last || "エラーで止まりました。").slice(0, 300), fix: fix[1] },
  });
  setTimeout(() => tickProblems().catch(() => {}), 2000);
}
let problemsRunning = null;
async function tickProblems() {
  if (problemsRunning) return problemsRunning;
  problemsRunning = (async () => {
    let broken = false;
    const posts = await ask({ cmd: "posts" }).catch((e) => { broken = saysDamaged(e); return []; });
    const lastCopy = backupFile(DATA, "backup-last.json"), told = fromBackup(lastCopy, lastPutBack(DATA));
    const gone = lastCopy?.catalog ? Number(await ask({ cmd: "backup_lost" }).catch(() => 0)) || 0 : 0;
    const hurt = { ...damaged(DATA), gone, now: Array.isArray(posts) ? posts.length : 0 };
    if (broken || told.catalog) hurt.catalog = true;
    const reviews = await reviewRows().catch(() => []);
    let parts = [];
    try { parts = vlogsView().parts || []; } catch { /* no long videos here */ }
    // Sign-ins (when each ends) and how posts did: each read on its own, a failure only leaves that check out.
    const [connections, perfNow, aiHealth, reachNow, st] = await Promise.all([
      ask({ cmd: "connections", port: PORT }).catch(() => ({})),
      perf("summary", {}).catch(() => null),
      ai("health").catch(() => null),  // an AI service out of credit or with a key problem (py/studio/fallback.py)
      // Plan posts' own reach rule (the account in use now only), so Needs you says what the planner does (24 Nov)
      perfCached("reach", {}).catch(() => null),
      liveSettings().catch(() => null),
    ]);
    const reach = reachNow?.networks ? { ...reachNow, paused: st?.plan?.skipStalled !== false } : null;
    // The numbers collector's last sign-in errors (YouTube's token refresh), read from its own files: no new request.
    let readErrs = {};
    try { readErrs = readErrors(DATA); } catch { /* no numbers read yet */ }
    for (const id of supersededHelperRuns(PROBLEMS.open(), Array.isArray(posts) ? posts : [])) PROBLEMS.clear(id);  // over: the network booked fine since
    const asks = await ask({ cmd: "asks" }).catch(() => null);  // questions a reel still has to answer
    if (PROBLEMS.checked(findProblems({ hurt, posts: Array.isArray(posts) ? posts : [], reviews, asks, parts, connections, nets: Object.fromEntries((channelsView().channels || []).map((c) => [c.id, { off: !!c.off, hand: "chrome" in c && !c.chrome && !connections?.[c.id]?.connected, api: NO_CHROME.includes(c.id) }])), plan: st?.plan || null, perf: perfNow, reach, aiHealth, readErrors: readErrs, zone: { audience: AUDIENCE_TZ, here: Intl.DateTimeFormat().resolvedOptions().timeZone, networks: (channelsView().channels || []).filter((c) => c.chrome && !c.off).map((c) => c.id) }, backup: { ...lastCopy, ...(told.mended ? { ok: true } : {}), on: backupFile(DATA, "backup.json").on !== false } }))) writeEvent("problems", { count: PROBLEMS.open().length });
    ALERTS.tick();  // tells the person away from the computer (server/notify.mjs): not waited for, never throws
  })().finally(() => { problemsRunning = null; });
  return problemsRunning;
}
setTimeout(() => tickProblems().catch((e) => console.error(`[problems] ${e.message || e}`)), 45_000);
setInterval(() => tickProblems().catch((e) => console.error(`[problems] ${e.message || e}`)), 5 * 60_000).unref();
try {  // a project switch, said once in the project it switched to
  const sw = JSON.parse(readFileSync(join(HOME_DIR, "switched.json"), "utf8"));
  unlinkSync(join(HOME_DIR, "switched.json"));
  if (Date.now() - Date.parse(sw.at) < 3600e3) PROBLEMS.record({ id: `switch:${sw.at}`, level: "info", title: `This studio switched from ${sw.from}`,
    detail: `At ${new Date(sw.at).toLocaleString("en-GB")}. The other project's booked posts still go out in the background. Switch back any time from the project menu.`,
    fix: { label: "Projects", href: "#/settings" },
    ja: { title: `このスタジオは「${sw.from === "the main project" ? "メインのプロジェクト" : sw.from}」から切り替わりました`, detail: `${new Date(sw.at).toLocaleString("ja-JP")}。もう一方のプロジェクトの予約投稿は裏で投稿され続けます。プロジェクトメニューからいつでも戻せます。`, fix: "プロジェクト" } }, 2);
} catch { /* no switch */ }

/** again: this failure is being tried once more, so it is written down but nobody is called. */
function recordJob(job, { again = false } = {}) {
  if (!again && job.idle !== "waiting") noteJobProblem(job);
  if (job.idle) return;
  if (job.kind === "ai") setTimeout(() => tickProblems().catch(() => {}), 1500);  // a service may have run out during it
  const row = {
    slug: job.slug, kind: job.kind, status: job.status, started: new Date(job.started || job.queued).toISOString(),
    ended: new Date(job.ended || Date.now()).toISOString(), seconds: Math.round(((job.ended || Date.now()) - (job.started || job.queued)) / 1000),
    last: job.status === "error" ? (job.lines || []).slice(-1)[0] || "" : job.label || "",
    ...(again ? { again } : {}), ...(job.stageAt ? { stageSec: stageSeconds(job) } : {}), ...(job.status === "error" && job.stages ? { stage: job.stage, stages: job.stages } : {}),
  };
  addJob(history, row);
  if (["build", "remix"].includes(job.kind) && job.status === "done") autoScore(job.slug);
  try {
    mkdirSync(RENDERS, { recursive: true });
    appendFileSync(join(RENDERS, "jobs.jsonl"), JSON.stringify(row) + "\n");
  } catch { /* the log is a convenience; a failed write never fails the job */ }
}
/* One open stream per browser tab. The server pushes; the page does not poll. */
const streams = new Set();
let broadcastTimer = null;
/* Every open page reads the next one ahead (server/ui/js/49-ready.js), so each is told when something was saved,
   whoever saved it: this tab, another one, or an agent over MCP. Many saves at once are one word. */
const READS_BY_POST = new Set(["/api/ui/usage", "/api/library", "/api/agent/test", "/api/game", "/api/anywhere/enter", "/api/tricks/rough", "/api/explainers/mix", "/api/explainers/humanize"]);
let changedT = null;
function tellChanged() { changedT ||= setTimeout(() => { changedT = null; forgetSharedReads(); writeEvent("changed", {}); if (queue.length) sortLineSoon(); }, 100); }
function broadcast(event, job, now = false) {
  // Progress of running jobs is sent at most every 200 ms, the newest state of EACH job (several run at once: a render,
  // an AI touch, a swap); a start, an end or an error goes out at once.
  if (event === "job" && !now && job.status === "running") { broadcastPending.set(job.slug, job); if (!broadcastTimer) broadcastTimer = setTimeout(flushBroadcast, 200); return; }
  broadcastPending.delete(job.slug);
  if (event === "job" && queue.length && job.ended && !job.idle) sortLineSoon();  // it may have booked something
  if (event === "job") onJobEvent(job);  // an ended job changed reels or posts: the shared reads are asked again
  writeEvent(event, jobView(job));
}
const broadcastPending = new Map();
function flushBroadcast() { broadcastTimer = null; for (const j of broadcastPending.values()) writeEvent("job", jobView(j)); broadcastPending.clear(); }
function writeEvent(event, data) {
  const msg = `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;
  for (const res of streams) res.write(msg);
}
function jobPct(job) {
  if (!job || job.status === "none") return 0;
  if (job.status === "done") return 100;
  if (job.status !== "running") return 0;
  const frac = job.of ? Math.min(1, job.done / job.of) : 0.04;
  return Math.min(99, Math.round(100 * ((Math.max(job.stage, 1) - 1) + frac) / job.stages));
}
/* Seconds left, from how long this kind of job took before on this machine. A queued job adds the
   time of everything ahead of it, so "about 14 min" on a card is honest. */
function jobEta(job) {
  const typical = typicalSeconds(job.kind);
  if (job.status === "running") return etaSeconds({ elapsed: (Date.now() - job.started) / 1000, pct: jobPct(job), typical });
  if (job.status !== "queued" || !typical) return null;
  const runLeft = running ? jobEta(running) ?? typical : 0;
  // Each one ahead with its own kind's time: a sound-only pass takes a minute, three openings half an hour.
  return Math.round(runLeft + queue.slice(0, Math.max(0, queue.indexOf(job))).reduce((sum, j) => sum + (typicalSeconds(j.kind) ?? typical), 0) + typical);
}
/* medianSeconds, worked out once until the next job ends: the board asks it for every waiting video and all those ahead. */
const typicalKept = new Map();
function typicalSeconds(kind) {
  const last = history.at(-1), kept = typicalKept.get(kind);
  if (kept && kept.last === last) return kept.s;
  const s = medianSeconds(history, kind);
  typicalKept.set(kind, { last, s });
  return s;
}
/* Batch C (the stage strip): seconds spent in each stage of a job, {stage: seconds}, from when each stage began. */
function stageSeconds(job) {
  const at = Object.entries(job.stageAt || {}).map(([k, t]) => [+k, t]).sort((a, b) => a[0] - b[0]), out = {};
  at.forEach(([k, t], i) => { const end = at[i + 1]?.[1] ?? (job.status === "running" ? null : job.ended); if (end) out[k] = Math.round((end - t) / 1000); });
  return out;
}
/* The median seconds of each stage of finished jobs of one kind (jobs.jsonl rows that carry stageSec), or null with
   fewer than two such runs: the strip shows a stage's rough time left only when there is history behind it. */
function stageTypical(kind) {
  const last = history.at(-1), kept = stagesKept.get(kind);
  if (kept && kept.last === last) return kept.out;
  const out = stagesOf(kind);
  stagesKept.set(kind, { last, out });
  return out;
}
const stagesKept = new Map();
function stagesOf(kind) {
  const rows = history.filter((r) => r.kind === kind && r.status === "done" && r.stageSec);
  if (rows.length < 2) return null;
  const out = {};
  for (const k of new Set(rows.flatMap((r) => Object.keys(r.stageSec)))) {
    const xs = rows.map((r) => r.stageSec[k]).filter(Number.isFinite).sort((a, b) => a - b);
    if (xs.length >= 2) out[k] = xs[xs.length >> 1];
  }
  return out;
}
/** The upright picture is whole at a third of the way: a first look at it, while the other shapes and the music are made
    (2 Jan 2027, a busy computer: 5 minutes, not 25). Nothing is approved or posted from it. "" until it is there. */
function firstLook(job) {
  if (job.kind !== "build" || job.status !== "running" || job.stage < 3) return "";
  if (job.look === undefined) {
    const p = join(RENDERS, `story-${job.slug}`, `${job.slug}_9x16_clean.mp4`);
    try { job.look = statSync(p).mtimeMs >= (job.started || 0) ? p : ""; } catch { job.look = ""; }
  }
  return job.look;
}
function jobView(job) {
  if (!job) return { status: "none" };
  const pos = job.status === "queued" ? queue.indexOf(job) + 1 : 0;
  const from = job.started || job.queued;
  // A failed job's cause in plain words [en, ja] (jobCause reads the renderer's log once; kept on the job).
  if (job.status === "error" && job.causeOf === undefined) job.causeOf = jobCause(job.lines || [], String((job.lines || []).slice(-1)[0] || ""));
  return { slug: job.slug, kind: job.kind, status: job.status, position: pos, ...(pos ? { place: placeOf(job, booked, AUDIENCE_TZ) } : {}), stage: job.stage, stages: job.stages,
    done: job.done || 0, of: job.of || 0, pct: jobPct(job), label: job.label, result: job.result || null,
    lines: job.lines.slice(-6), seconds: Math.round(((job.ended || Date.now()) - from) / 1000), eta: jobEta(job),
    cancellable: (QUEUE_KINDS.includes(job.kind) || job.slug === "stills") && ["queued", "running"].includes(job.status),
    ...(job.stageAt && from ? { stageAt: Object.fromEntries(Object.entries(job.stageAt).map(([k, t]) => [k, Math.max(0, Math.round((t - from) / 1000))])) } : {}),
    ...(["build", "remix"].includes(job.kind) ? { typical: typicalSeconds(job.kind), stageTypical: stageTypical(job.kind) } : {}),
    ...(firstLook(job) ? { look: job.look } : {}), ...(job.causeOf ? { cause: job.causeOf } : {}) };
}

/* ---------- proxies for preview ---------- */
const making = new Map();
function proxyFor(id, path) {
  mkdirSync(PROXIES, { recursive: true });
  const out = join(PROXIES, `${id}.mp4`);
  if (making.has(id)) return making.get(id);
  if (existsSync(out) && statSync(out).size > 0) return Promise.resolve(out);
  // Written beside it and renamed when whole: a preview cut off half way (the studio stopped) was taken for a finished one, and never played.
  const part = join(PROXIES, `${id}.part.mp4`);
  const p = new Promise((ok, fail) => {
    const child = spawn(FFMPEG, ["-y", ...ONLY_FOOTAGE, "-i", path, "-vf", "scale='if(gt(iw,ih),-2,540)':'if(gt(iw,ih),540,-2)',fps=30", "-c:v", "libx264", "-preset", "veryfast", "-crf", "26",
      "-g", "15", "-c:a", "aac", "-aac_coder", "fast", "-b:a", "96k", "-movflags", "+faststart", part], { stdio: "ignore", windowsHide: true });
    // A stuck read (a Drive file that never arrives) must not hold this preview, and every later ask for it, forever.
    const timer = setTimeout(() => killTree(child), 15 * 60_000);
    const end = (made) => {
      clearTimeout(timer); making.delete(id);
      try { if (made) renameSync(part, out); else rmSync(part, { force: true }); } catch { made = false; }
      made ? ok(out) : fail(new Error("This clip could not be opened for a preview. Check that its folder is there (Footage), then try again."));
    };
    child.on("error", () => end(false));
    child.on("exit", (code) => end(code === 0));
  });
  making.set(id, p);
  return p;
}

/* ---------- health: can this machine run the studio, and is this server current? ---------- */
let encoders = null;
let reelGbCache = { at: 0, value: null };
/* The average size of a finished reel folder (every size, every network package), sampled from the newest eight. */
function reelGb() {
  if (Date.now() - reelGbCache.at < 10 * 60_000) return reelGbCache.value;
  let value = null;
  try {
    const dirs = readdirSync(RENDERS).filter((d) => d.startsWith("story-")).map((d) => join(RENDERS, d))
      .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs).slice(0, 8);
    if (dirs.length) value = dirs.reduce((a, d) => a + folderBytes(d), 0) / dirs.length / 1024 ** 3;
  } catch { value = null; }
  reelGbCache = { at: Date.now(), value };
  return value;
}
/** The version in package.json; "" when it cannot be read. */
function ownVersion() { try { return String(JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")).version || ""); } catch { return ""; } }
function healthView() {
  encoders ??= probeEncoders(FFMPEG);
  const facts = systemFacts({ dataDir: DATA, mediaDir: MEDIA, python: PY, ffmpeg: FFMPEG, helper: helper.state.at, helperError: helper.state.error, helperRestarts: helper.state.restarts, encoders, reelGb: reelGb(), history });
  const current = buildId(SERVED), pageNow = buildId(pageFiles(ROOT));
  const version = ownVersion();
  return {
    ok: true, build: BUILD, current, stale: current !== BUILD || (!LIVE_PAGE && pageNow !== PAGE_BUILD), pageBuild: LIVE_PAGE ? pageNow : PAGE_BUILD, version, started: new Date(STARTED).toISOString(), restartPending,
    project: ACTIVE_WS?.id || "main",  // a page left open while another window switched project reloads
    newerData: NEWER_DATA,  // the newer Lazycow this project was last used with: nothing runs by itself
    canUpdate: canUpdate(ROOT),  // "Update Lazycow" is offered only where the double-click setup put the studio
    pinned: PINNED,  // a studio started for one project (STUDIO_PROJECT): the main studio offers "Open its studio" for it
    queue: { running: running ? running.slug : null, queued: queue.length },
    machine: { threads: facts.threads, cpu: facts.cpuModel, ramGb: Math.round(facts.ramGb), platform: facts.platform },
    ...judgeSystem(facts),
  };
}
/* Installable as an app (Chrome/Edge "Install"); icons are the generated Lazycow set in server/brand. */
const MANIFEST = JSON.stringify({
  name: "Lazycow Studio", short_name: "Lazycow", description: "You shot it. Lazycow edits it: ready-to-post Reels, Shorts and TikToks from your own footage, on your own computer.",
  // An app window, not a tab: installed in Chrome or Edge, the header becomes the title bar (editor.html, display-mode).
  start_url: "/", display: "standalone", display_override: ["window-controls-overlay", "standalone"], background_color: "#faf8f1", theme_color: "#15180f",
  icons: [
    { src: "/brand/icon-192.png", sizes: "192x192", type: "image/png" },
    { src: "/brand/icon-512.png", sizes: "512x512", type: "image/png" },
    { src: "/brand/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    { src: "/brand/lazycow-mark.svg", sizes: "any", type: "image/svg+xml" },
  ],
});
/* Hand the port to a fresh copy of this server (new code on disk), then leave. The new one retries until the port is free. */
function restartSelf() {
  // In a container this process is the container: a child would be killed with it, half way through what it began. Its restart
  // policy (compose.yaml) starts the new one.
  if (process.platform === "linux" && process.ppid <= 1 && (existsSync("/.dockerenv") || existsSync("/run/.containerenv"))) return leave();
  mkdirSync(RENDERS, { recursive: true });
  const log = join(RENDERS, "server.log");
  // The new server writes to server.log, so a start that fails on the new code leaves its reason there. A log another
  // program holds open (29 Nov: a server started from a shell with `>> server.log`) must not stop a restart already
  // answered "restarting": the new server then starts without it.
  let fd = "ignore";
  try {
    appendFileSync(log, `\n--- restart requested ${new Date().toISOString()} (was ${BUILD}) ---\n`);
    fd = openSync(log, "a");
  } catch (e) { console.error(`[restart] server.log: ${e.code || e.message}; the new server starts without it`); }
  const child = spawn(process.execPath, [SELF], { cwd: ROOT, env: SHELL_ENV, detached: true, stdio: ["ignore", fd, fd], windowsHide: true });
  child.unref();
  leave();
}
/** The end of this process: everything it started ends with it. */
function leave() {
  helper.stop();
  server.close();
  doorSwitch(false);
  for (const res of streams) res.end();
  // The tabs the helper opened in your Chrome close with it (never your own tabs); at most 2 s, then exit regardless.
  Promise.race([closeHelper().catch(() => {}), new Promise((r) => setTimeout(r, 2000))]).finally(() => setTimeout(() => process.exit(0), 300));
}

/** The free music is fetched again at the next start of this project, so it never holds up a person: "1 job is still running (music)"
    was the answer to the first press of a newcomer, for up to five minutes. */
function dropMusic() {
  const j = jobs.get("music");
  if (j?.status !== "running") return;
  MUSIC.leave(); j.cancelled = true; j.status = "cancelled"; j.ended = Date.now(); killTree(j.child);
}

/* ---------- helpers ---------- */
const records = manifestReader(RENDERS, HOUSE);
const manifests = records.all, manifestOf = records.one;
/** Every draft's review status. From the running studio service (no Python start-up, nothing blocked); a fresh
    process only if the service cannot answer. */
async function reviewRows() {
  try { const rows = await ask({ cmd: "review_list" }); if (Array.isArray(rows)) return rows; } catch { /* fall back below */ }
  const result = await py(["review-list"]);
  try { return JSON.parse(result.out || "[]"); } catch { return []; }
}
/* Text over 1 KB goes out gzipped when the browser asks for it: the page is ~250 KB and the footage
   list ~700 KB as plain text, a fifth of that compressed. */
const gzipOk = (req) => /\bgzip\b/.test(req?.headers?.["accept-encoding"] || "");
function sendText(res, code, text, headers) {
  const buf = Buffer.from(text, "utf8");
  if (buf.length > 1024 && gzipOk(res.req)) {
    const z = gzipSync(buf, { level: 6 });
    res.writeHead(code, { ...headers, "content-encoding": "gzip", "content-length": z.length, vary: "accept-encoding" });
    return res.end(z);
  }
  res.writeHead(code, { ...headers, "content-length": buf.length });
  res.end(buf);
}
/* Every JSON error carries a short `code` beside its sentence, so a script or an agent never has to read prose: the
   route's own (bad_input, faces, no_key, ...), else one for its HTTP status. The sentences may change; the codes do not. */
const STATUS_CODES = { 400: "bad_input", 401: "no_token", 402: "cap", 403: "forbidden", 404: "not_found", 405: "wrong_method", 409: "conflict", 413: "too_big", 415: "bad_type",
  422: "unprocessable", 429: "rate_limited", 500: "error", 502: "upstream", 503: "unavailable", 504: "timeout", 507: "disk_full" };
function send(res, code, body, type = "application/json") {
  if (code >= 400) {
    const path = String(res.req?.url || "").split("?")[0];
    // A program that calls the API gets one shape, whichever way the route said it (docs/api.md).
    if (path.startsWith("/api/") && typeof body === "string" && type.startsWith("text/plain")) { body = { error: body }; type = "application/json"; }
    if (body && typeof body === "object" && body.error) body = { ...body, error: typeof body.error === "string" ? sentence(body.error, res.req?.method, path) : body.error, code: body.code || STATUS_CODES[code] || "error" };
    res.errorCode = body?.code || STATUS_CODES[code] || "";  // for the list of last calls (server/agent-log.mjs)
  }
  sendText(res, code, typeof body === "string" ? body : JSON.stringify(body), { "content-type": type });
}
/* No route took it: an address that is there but wants another method says which one (405), any other is unknown (404). */
function noRoute(req, res, path) {
  const methods = methodsOf(path, () => readFileSync(join(ROOT, "docs", "openapi.yaml"), "utf8")).filter((m) => m !== req.method);
  if (methods.length) { res.setHeader("allow", methods.join(", ")); return send(res, 405, { error: `${path} does not take ${req.method}: use ${methods.join(" or ")}` }); }
  return send(res, 404, { error: `no such route: ${req.method} ${path} (every route: http://127.0.0.1:${PORT}/api)` });
}
function allowed(path) {
  return insideRoots(path, ALLOWED);
}
/* A card shows a picture about 170px wide; the hook frame is 1080x1920. /file?w= sends a small copy, made once and kept
   under the data folder (keyed by the file's size and time, so a re-rendered reel gets a new one). At most four at a time. */
const THUMBS = join(DATA, "thumbs");
let thumbsBusy = 0;
const thumbsWaiting = [];
function thumbOf(path, width) {
  const full = resolve(path), st = statSync(full);
  const out = join(THUMBS, `${createHash("sha1").update(`${full}|${st.size}|${st.mtimeMs}|${width}`).digest("hex")}.jpg`);
  if (existsSync(out)) return Promise.resolve(out);
  return new Promise((done) => {
    const run = () => {
      thumbsBusy++;
      mkdirSync(THUMBS, { recursive: true });
      const tmp = `${out}.${process.pid}.tmp.jpg`;
      const child = spawn(FFMPEG, ["-y", "-v", "error", "-i", full, "-vf", `scale=${width}:-2`, "-frames:v", "1", "-q:v", "5", tmp], { stdio: "ignore", windowsHide: true });
      // Four slots: one stuck ffmpeg must not hold a slot (and every card picture behind it) forever.
      const timer = setTimeout(() => killTree(child), 60_000);
      let ended = false;
      const finish = (made) => {
        if (ended) return;
        ended = true;
        clearTimeout(timer);
        thumbsBusy--;
        thumbsWaiting.shift()?.();
        try { if (made) renameSync(tmp, out); done(made ? out : full); } catch { done(existsSync(out) ? out : full); }
      };
      child.on("error", () => finish(false));
      child.on("close", (code) => finish(code === 0 && existsSync(tmp)));
    };
    if (thumbsBusy < 4) run(); else thumbsWaiting.push(run);
  });
}
function sendFile(req, res, path) {
  if (!allowed(path)) return send(res, 403, "outside studio folders", "text/plain");
  const full = resolve(path);
  if (!existsSync(full)) return send(res, 404, "missing", "text/plain");
  const type = TYPES[extname(full).toLowerCase()] || "application/octet-stream";
  const st = statSync(full), size = st.size;
  if (!st.isFile()) return send(res, 404, "not a file", "text/plain");
  /* Revalidate by size + mtime (ETag), so a thumbnail is sent once, not on every visit. A URL that carries
     its own version (&v=…) is a new URL whenever the file changes: cache it for good. */
  const etag = `"${size.toString(36)}-${Math.floor(st.mtimeMs).toString(36)}"`;
  const versioned = /[?&]v=/.test(req.url || "");
  const cache = versioned ? "public, max-age=31536000, immutable" : "no-cache";
  if (!req.headers.range && req.headers["if-none-match"] === etag) {
    res.writeHead(304, { etag, "cache-control": cache });
    return res.end();
  }
  // A range past the end (or backwards) is 416: it used to write a negative length and leave the request hanging.
  const range = parseRange(req.headers.range, size);
  if (range === "unsatisfiable") {
    res.writeHead(416, { "content-range": `bytes */${size}`, "accept-ranges": "bytes", "content-length": 0 });
    return res.end();
  }
  if (range) {
    // A player gets a video in pieces and asks for the next one when it needs it. Sent whole, a paused video kept its
    // connection open, and a browser has six for the studio (see sharedEvents in 00-core.js).
    const piece = ["video", "audio"].includes(req.headers["sec-fetch-dest"]) ? 1 << 20 : Infinity;
    const start = range.start, end = Math.min(range.end, start + piece - 1);
    res.writeHead(206, { "content-type": type, "content-range": `bytes ${start}-${end}/${size}`, "accept-ranges": "bytes", "content-length": end - start + 1 });
    pipeOut(createReadStream(full, { start, end }), res);
    return;
  }
  res.writeHead(200, { "content-type": type, "content-length": size, "accept-ranges": "bytes", "cache-control": cache, etag, "last-modified": st.mtime.toUTCString() });
  pipeOut(createReadStream(full), res);
}
/* A file that cannot be read half way (moved, a disk taken out) ends the answer instead of leaving it open for ever. */
const pipeOut = (from, res) => from.on("error", () => res.destroy()).pipe(res);
/* The JSON body as an object ({} when it is not valid JSON or not an object). Over 8 MB answers 413 instead of
   growing a string without limit. */
const body = (req) => readJson(req).then(localPlaces);

/* Only this machine's browser, on this origin. A page on another site cannot reach the studio
   through DNS rebinding (Host check) or make it act through a cross-site POST (Origin check). */
/* Networks with a one-click sign-in (POST /api/connect/start, GET /oauth/<network>). localhost is in LOCAL_HOST
   on purpose: Facebook's login returns to http://localhost:<port>/oauth/facebook. */
// STUDIO_API_TOKEN (optional, .env): every caller must carry it (server/trust.mjs tokenOk). Empty = off, as before.
const API_TOKEN = String(pick("STUDIO_API_TOKEN", "")).trim();
/* Server mode (docs/self-host.md): STUDIO_HOST other than loopback, or STUDIO_ALLOWED_HOSTS, opens the studio beyond this
   computer, and then a token of 24+ characters is required: without one it refuses to start rather than open its API. */
const MODE = serverMode({ STUDIO_HOST: pick("STUDIO_HOST", ""), STUDIO_ALLOWED_HOSTS: pick("STUDIO_ALLOWED_HOSTS", "") }, API_TOKEN);
if (MODE.error) { console.error(MODE.error); process.exit(78); }  // EX_CONFIG: a restart loop would not fix it
const TRUST = trustRules(PORT, API_TOKEN, MODE.extra);
const LOCAL_HOST = TRUST.host;
/* STUDIO_TRUST_PROXY=1 (docs/self-host.md): believe X-Forwarded-For and X-Forwarded-Proto from a reverse proxy on
   loopback or a private network only (server/trust.mjs proxyPeer), so the wrong-token pause and log name the visitor and
   the cookie is Secure behind HTTPS. Off: the TCP peer, and those headers are ignored, because anyone can send them. */
const TRUST_PROXY_SETTING = /^(1|true|yes)$/i.test(String(pick("STUDIO_TRUST_PROXY", "")).trim());
const trustsProxy = (req) => TRUST_PROXY_SETTING && proxyPeer(req);
/* Wrong tokens: one log line each (fail2ban, CrowdSec) and a pause per address after AUTH_LIMIT (docs/self-host.md). */
const authFails = authLimiter();
/* With a token (always so in server mode), /api/health tells a caller without it only {ok: true}: the version, build,
   processor, memory and free disk are for the owner. Desktop use without a token is unchanged. */
const HEALTH_PRIVATE = MODE.remote || Boolean(API_TOKEN);
/* The rules live in server/trust.mjs (tested in test/trust.test.mjs), applied once per request in createServer below.
   GETs from another site's page (an <img>, fetch or EventSource) are refused too; a top-level navigation (a link,
   Google returning to /oauth/youtube) is not. */

/* The studio from anywhere (server/door.mjs): a listener of its own on 127.0.0.1 that Tailscale hands your own devices to.
   Off until a person turns it on in Settings, Anywhere. Only a paired device, or the API token, gets past it. */
const UPLOAD_MS = 6 * 3600e3;  // a long video over mobile data: Node cuts any request off after five minutes by itself
const DOOR = createDoor({ file: doorFile(HOME_DIR) });
/* The bookings in a calendar app: an address that is its own key (server/calendar.mjs). It ends with the device it was made on. */
const calendarIcs = async (/** @type {boolean} */ ja) => (await ask({ cmd: "posts", action: "calendar", ja, name: workspacesView().list.find((x) => x.id === (ACTIVE_WS?.id || "main"))?.name || "" })).ics;
const CALENDAR = createCalendar({ file: join(DATA, "calendar.json"), paired: (id) => DOOR.list().some((d) => d.id === id), ics: calendarIcs });
const openedAt = (/** @type {any} */ req) => (req.door ? `https://${req.door.host}` : `${overHttps(req, trustsProxy(req)) ? "https" : "http"}://${req.headers.host}`);  // the address the studio was opened at
let doorServer = null, doorError = "", doorOpening = null;
const doorOpen = new Map();  // answers still being sent (the live events, a video) and the device they go to
function doorSwitch(on) {
  if (!on) { doorServer?.close(); doorServer?.closeAllConnections(); doorServer = null; doorError = ""; return Promise.resolve(true); }
  if (doorServer?.listening) return Promise.resolve(true);
  doorOpening ||= new Promise((ok) => {
    const s = createServer((req, res) => { atTheDoor(req, res).catch((e) => { console.error(e); if (res.headersSent) res.destroy(); else send(res, 500, { error: "The studio could not answer that." }); }); });
    s.requestTimeout = UPLOAD_MS;
    s.once("error", (e) => { doorError = /** @type {any} */ (e).code === "EADDRINUSE" ? `Port ${doorPort(PORT)} is taken by another program.` : String(e.message); ok(false); });
    s.listen(doorPort(PORT), "127.0.0.1", () => { doorServer = s; doorError = ""; ok(true); });
  }).finally(() => { doorOpening = null; });
  return doorOpening;
}
/** Everything that comes in from outside passes here first: the right name, no other site, then a paired device. */
async function atTheDoor(req, res) {
  secureHeaders(res);
  const at = DOOR.on(PORT), host = at ? new URL(at.url).host : "", path = String(req.url || "").split("?")[0];
  // Tailscale Funnel is the open internet: never through here, also when somebody turned it on later.
  if (req.headers["tailscale-funnel-request"] !== undefined) return send(res, 403, { error: "The studio is not open to the internet." });
  if (!at || String(req.headers.host || "").toLowerCase() !== host.toLowerCase()) return send(res, 403, { error: "The studio does not answer to that name." });
  if (foreign(req, { origin: new RegExp(`^${at.url.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i"), any: false })) return send(res, 403, { error: "The studio only answers its own page." });
  const device = DOOR.who(req.headers), byToken = API_TOKEN.length >= MIN_TOKEN && tokenOk(req.headers, API_TOKEN);
  if (device || byToken) {
    req.door = { host, device };
    if (device) { doorOpen.set(res, device.id); res.once("close", () => doorOpen.delete(res)); }
    return answer(req, res);
  }
  if (req.method === "GET" && path === "/") {
    const nonce = randomBytes(18).toString("base64");
    res.setHeader("content-security-policy", pagePolicy(nonce, false));
    return sendText(res, 200, signInPage(nonce), { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
  }
  if (path === "/api/health") return send(res, 200, { ok: true });
  if (CALENDAR_RX.test(path)) { req.door = { host, device: null }; return answer(req, res); }  // a calendar app has no cookie: its address is the key
  if ((req.method === "POST" && path === "/api/anywhere/enter") || (req.method === "GET" && /^\/(favicon\.svg|favicon\.ico|brand\/[a-z0-9-]+\.png|manifest\.webmanifest)$/.test(path))) { req.door = { host, device: null }; return answer(req, res); }
  return send(res, 401, { error: "This device is not paired with the studio. On the studio's own computer: Settings, Anywhere, Add a device.", code: "not_paired" });
}

/* Hand-off links: the studio page asks for one (POST /api/share) and a network's upload page open in
   this browser fetches that one file, so the video lands in its upload box without a file picker.
   One random token per file, valid 15 minutes, only for files the studio already serves. Nothing else
   is reachable from another site: every other route still answers only the studio's own page. */
const shares = new Map();
function shareLink(path) {
  for (const [t, s] of shares) if (s.until < Date.now()) shares.delete(t);
  const token = randomBytes(24).toString("hex");
  shares.set(token, { path, until: Date.now() + 15 * 60e3 });
  return token;
}
function serveShare(req, res, url) {
  const origin = req.headers.origin || "*";
  res.setHeader("access-control-allow-origin", origin);
  res.setHeader("vary", "origin");
  res.setHeader("access-control-allow-private-network", "true");
  if (req.method === "OPTIONS") {
    res.writeHead(204, { "access-control-allow-methods": "GET", "access-control-allow-headers": "range", "access-control-max-age": "600" });
    return res.end();
  }
  const s = shares.get(url.pathname.split("/")[2] || "");
  if (req.method !== "GET" || !s || s.until < Date.now()) return send(res, 404, "expired or unknown link", "text/plain");
  return sendFile(req, res, s.path);
}

const wsOf = (id) => readWorkspaces().list.find((w) => w.id === id && w.id !== "main") || null;
const wsEnv = (id) => (id === (ACTIVE_WS?.id || "main") ? ENV : projectEnv(wsOf(id)));
const projectFiles = projectRoutes({ home: HOME_DIR, result: PYTHON.result, envOf: wsEnv, list: () => workspacesView().list, elsewhere: () => otherStudios, create: createWorkspace, bring: importProject,
  forget: forgetWorkspace, backup: (id) => backupPy("now", undefined, wsOf(id), wsEnv(id)), body, send, turn: pvTurn, color: () => WS_COLORS[readWorkspaces().list.length % WS_COLORS.length],
  path: folderArg, busy: (id) => (id === (ACTIVE_WS?.id || "main") ? [...jobs.values()].filter((j) => ["product", "explainer", "build", "remix"].includes(j.kind)) : []) });
/** Put a backup back: a note for the next start, then the restart. Only when nothing is at work, which would be cut off. */
async function putBack(name) {
  if (LOOK_ONLY) return { code: 409, error: "This is a second studio, for looking only. Put the copy back in the main one." };
  const s = await backupPy("status");
  const copy = [...(s.backups || []), ...(s.before || [])].find((b) => b.name === name);
  if (!copy) return { code: 404, error: "That copy is not in the backup folder any more." };
  dropMusic();
  const busy = [...jobs.values()].find((j) => (j.status === "queued" || j.status === "running") && j.slug !== "helper-perf");
  if (busy) return { code: 409, error: `${busy.slug} is being worked on (${busy.label || busy.kind}). Put the copy back when it is finished, or stop it first.` };
  askPutBack(DATA, copy);
  setTimeout(() => restartSelf(), 300);
  return { code: 200, restarting: true, name };
}
const extras = extraRoutes({ putBack, lastPutBack: () => lastPutBack(DATA), send, body, footMapPy, seenPy, eyesPy, enginePy, voicePy, jobs, jobView, startTask, backupPy, tickProblems, folderArg, websitePy, searchesPy, gbpPy, shortPy, mentionsPy, visitsPy });
/* Alerts to a phone or a webhook (server/notify.mjs): what it tells comes from the Problems list and Today's reels. */
const ALERTS = createAlerts({ data: DATA, studio: PKG.version, tz: AUDIENCE_TZ, quiet: QUIET, vault: (action, input) => pyRun("studio.alert_key", action, input, 30_000, "Alerts"),
  project: () => workspacesView().list.find((x) => x.id === (ACTIVE_WS?.id || "main")) || { id: "main", name: "Main" },
  known: async () => {
    const [o, posts] = await Promise.all([sharedRead("overview", () => ask({ cmd: "overview" })), sharedRead("posts", () => ask({ cmd: "posts" }))]).catch(() => []);
    return { problems: PROBLEMS.open(), reels: Array.isArray(posts) ? o?.reels || null : null, posts, busy: [...jobs.values()].filter((j) => ["queued", "running"].includes(j.status)).map((j) => j.slug), plan: filmingDay() };
  } });
/* One prompt setup (server/setup.mjs): what each setting is now, and how it is saved. Every value goes through the same
   saving as the page's own forms, so the same checks hold. */
const SETUP_BRAND = { "project.name": "name", "project.nameEn": "nameEn", "project.about": "about", "project.link": "link", "project.handle": "handle", "project.hashtags": "tags", "project.place": "place", "project.banned": "banned", "project.noPrices": "noPrices" };
const setupJson = (/** @type {string} */ name) => JSON.parse(readFileSync(join(ROOT, "shared", name), "utf8"));
/** The broad kinds of video (py/studio/kinds.py reads the same file). */
const VIDEO_KINDS = /** @type {any[]} */ (setupJson("video-kinds.json").kinds);
const setupTheme = (/** @type {any} */ t) => ({ title: t.title, hook: { ja: t.hook, en: t.hookEn || "" }, lines: t.lines.map((/** @type {string} */ l, /** @type {number} */ n) => ({ ja: l, en: t.linesEn[n] || "" })), shots: t.shots, shotsEn: t.shotsEn.length ? t.shotsEn : t.shots, tags: t.tags });
/** A starter story in the person's language, as Make's own cards save it (server/ui/js/21-make.js mkStoryTheme). */
const setupStory = (/** @type {any} */ t, /** @type {boolean} */ ja) => { const both = (/** @type {any} */ x) => ({ ja: (ja ? x?.ja : x?.en) || "", en: ja ? x?.en || "" : "" });
  return { title: both(t.title).ja, hook: both(t.hook), lines: (t.lines || []).map(both), shots: ja && t.shotsJa?.length === t.shots.length ? t.shotsJa : t.shots, shotsEn: t.shots, tags: t.tags || [], style: t.style || "column" }; };
async function setupFacts() {
  const [b, live, ui, themes, sources, made] = await Promise.all([ask({ cmd: "brand" }), liveSettings(), uiView(), ask({ cmd: "themes" }), pyResult(["sources", "list"]), lastRead("overview", () => ask({ cmd: "overview" }))]);
  // No newcomer, so the setup chat asks nothing: a reel, or a long video, a photo post, an app film, or a post that is booked or out (30 Dec 2026).
  const places = !b.editable || (made?.reels || []).some((/** @type {any} */ r) => !r.house) ? null : (await contentsView().catch(() => null))?.places;
  const g = GAME_KEPT.read(), tz = zoneKept || AUDIENCE_TZ || Intl.DateTimeFormat().resolvedOptions().timeZone, nets = channelsView().channels;
  const stories = setupJson("starter-stories.json").stories, genres = setupJson("genre-presets.json").presets;
  return {
    used: QUIET || places === null || inUseBy(places), ...(QUIET ? { viewOnly: true } : {}),
    now: { ...Object.fromEntries(Object.entries(SETUP_BRAND).map(([id, k]) => [id, k === "banned" || k === "noPrices" ? b.rules[k] : b[k] ?? null])),
      "project.timezone": tz, "page.level": ui.level, networks: nets.filter((c) => !c.off).map((c) => c.id),
      ...Object.fromEntries([["plan", ["on", "hour", "aheadDays", "themeDays", "tiktokPerDay", "tiktokEvery"]], ["drafts", ["on", "perDay", "queueDays", "kinds"]], ["learn", ["steer", "explore"]]].flatMap(([k, list]) => list.map((x) => [`${k}.${x}`, live[k][x]]))),
      "goals.on": g.on !== false, ...Object.fromEntries(["film", "make", "post"].map((k) => [`goals.${k}`, g.sizes?.[k] ?? null])), "goals.filmDay": g.plan || null },
    fixed: QUIET ? Object.keys(SETUP_SETTINGS) : [...(b.editable ? [] : Object.keys(SETUP_BRAND)), ...(process.env.STUDIO_TZ ? ["project.timezone"] : [])],
    others: otherNames().map((x) => x.name), networks: nets.map((c) => ({ id: c.id, name: c.name || c.id })), kinds: VIDEO_KINDS.map((k) => ({ id: k.id, name: k.name, about: k.about, story: k.story, words: k.words })), presets: [...stories, ...genres].map((p) => ({ id: p.id, what: p.about.en, name: p.theme.title, hook: p.theme.hook, shots: { en: p.theme.shots || [], ja: p.theme.shotsJa || p.theme.shots || [] }, ...(stories.includes(p) && !p.any ? { own: p.kind } : {}) })), themes, folders: sources.sources.map((s) => s.path), today: wall(Date.now(), tz).day,
  };
}
/** The names the open project cannot take in Settings. Only the first project, while nobody named it in the list or in .env, is listed by that name. */
const otherNames = () => ((ACTIVE_WS?.id || "main") !== "main" || readWorkspaces().list.find((x) => x.id === "main")?.name || FILE_ENV_BASE.STUDIO_WORKSPACE ? [] : workspacesView().list.filter((x) => x.id !== "main"));
/** One name for one project, in Settings and in the setup chat too. A name it has already is no clash: the other settings must still save. */
function brandNameFree(/** @type {any} */ name) {
  const others = otherNames();
  const clash = !others.length || !String(name || "").trim() || sameName(workspacesView().list.filter((x) => x.id === "main"), String(name)) ? null : sameName(others, String(name));
  if (clash) throw Object.assign(new Error(`There is already a project called ${clash.name}. Give this one another name.`), { status: 409, code: "name_taken" });
}
async function setupWrite(/** @type {string} */ set, /** @type {any} */ to, lang = "en") {
  if (set === "project.name") brandNameFree(to);
  if (SETUP_BRAND[set]) return void await ask({ cmd: "brand_save", brand: { [SETUP_BRAND[set]]: to } });
  const [area, key] = set.split(".");
  if (["plan", "drafts", "learn"].includes(area)) return void await ask({ cmd: "live", action: "settings", set: { [area]: { [key]: to } } });
  if (area === "goals") return GAME_KEPT.save(key === "on" ? { on: to } : key === "filmDay" ? { plan: to } : { sizes: { [key]: to } }, [], wall(Date.now(), AUDIENCE_TZ).day);
  if (set === "page.level") return writeLevel(UI_FILE, to, true);
  if (set === "networks") { for (const c of channelsView().channels) if (!c.off !== to.includes(c.id)) setNetwork(c.id, { on: to.includes(c.id) }); return; }
  if (set === "project.timezone") {
    keepTimeZone(to, { ROOT, ACTIVE_WS, readWorkspaces, writeWorkspaces });
    restartPending = true;  // read at the start; an upload or an import that runs is waited for
    setTimeout(() => { if (!vlogChain) restartWhenIdle(); }, 1500);
    return;
  }
  if (set === "footage.folder") { await pyResult(["sources", "add", to, "--mode", "trusted"]); startWatch("added a folder"); return { path: to }; }
  const taken = await ask({ cmd: "themes" }), free = (/** @type {string} */ k) => { let key = k; for (let n = 2; taken[key]; n++) key = `${k.slice(0, 20)}-${n}`; return key; };
  const story = set === "theme.preset" && setupJson("starter-stories.json").stories.find((/** @type {any} */ s) => s.id === to);
  const made = story ? await ask({ cmd: "theme_save", key: free(to), theme: setupStory(story.theme, lang === "ja") })
    : set === "theme.preset" ? await ask({ cmd: "genre_apply", id: to, key: free(to), lang })
    : await ask({ cmd: "theme_save", key: free(to.key || "my-theme"), theme: setupTheme(to) });
  return { key: made.key, was: JSON.stringify((await ask({ cmd: "themes" }))[made.key]?.edit || null) };
}
/* Undo takes away only what the setup added. A theme the person has worked on since stays. */
async function setupRemove(/** @type {string} */ set, /** @type {any} */ made) {
  if (set === "footage.folder") return pyResult(["sources", "remove", made.path]);
  const t = (await ask({ cmd: "themes" }))[made.key];
  if (!t) return;
  if (JSON.stringify(t.edit || null) !== made.was) throw new Error("You changed this theme since, so it stays.");
  await ask({ cmd: "theme_delete", key: made.key });
}
const SETUP = createSetup({ file: QUIET ? join(DATA, "tmp", `setup-${PORT}.json`) : join(DATA, "setup.json"), facts: setupFacts, write: setupWrite, remove: setupRemove, changed: () => writeEvent("setup", {}),
  check: async (set, to) => {
    if (set === "project.name") brandNameFree(to);
    if (set === "footage.folder") { const at = folderArg(to); if (!at || !existsSync(at) || !statSync(at).isDirectory()) throw new Error("There is no such folder on this computer."); }
    if (set === "theme.add") await ask({ cmd: "theme_check", key: to.key || "my-theme", theme: setupTheme(to) });
    return to;
  } });
const HELP = createHelp({ guide: guideView, pages: GUIDE.pages, problems: () => PROBLEMS.open(), zone: () => zoneKept || AUDIENCE_TZ || "", nets: howNetsStand });
/** Every network with its name, whether this project uses it, and whether its sign-in is there. null: the studio cannot see it from here (your Chrome, or by hand). */
async function howNetsStand() {
  const [c, y] = await Promise.all([lastRead("connections", () => ask({ cmd: "connections", port: PORT })).catch(() => null), lastRead("yt_status", () => ask({ cmd: "yt_status" })).catch(() => null)]);
  return (channelsView()?.channels || []).map((n) => { const id = networkId(n.id), it = id === "youtube" ? y : c?.[id]; return { id, name: n.short || n.name, used: !n.off, ok: it && typeof it.connected === "boolean" ? it.connected && !it.error : null }; });
}
/** One question about the studio, answered from the same words and the same state as in the chat. */
const guideAsk = async (/** @type {string} */ q) => (await HELP.helpFor(q.slice(0, 600))) || NOT_SURE;
const SETUP_CHAT = createSetupChat({ setup: SETUP, whyBad, help: HELP, zone: Intl.DateTimeFormat().resolvedOptions().timeZone, changed: () => writeEvent("setup", {}), launch: (system) => ASSISTANT.talk(system) });
/* What Settings › Claude & API shows and its test starts: this computer's real paths, never the token itself. The port
   goes in only when the MCP server would not find it by itself (it reads .env); a token that is not in .env has to be
   filled in by the person. */
const AGENTS = createAgentLog();
const agentConnect = () => ({ command: process.execPath, args: [join(ROOT, "server", "mcp.mjs")], env: String(process.env.STUDIO_OWN_DIR ? 4317 : FILE_ENV_BASE.STUDIO_PORT || 4317).trim() !== String(PORT) ? { STUDIO_PORT: String(PORT) } : {} });
/* Jobs handed to the person's own Claude Code (server/assistant.mjs). A running one is a job like any other here, so a
   restart, an update or a change of project waits for it. */
const ASSISTANT = createAssistant({ dir: DATA, command: () => ({ ...agentConnect(), env: { ...agentConnect().env, ...(API_TOKEN ? { STUDIO_API_TOKEN: API_TOKEN } : {}) } }), docker: existsSync("/.dockerenv"),
  env: { ...process.env, CLAUDE_CODE_BIN: pick("CLAUDE_CODE_BIN", "") }, project: () => ACTIVE_WS?.id || "main", thumb: (id) => join(DATA, "library", `${id}_0.jpg`),
  agreed: allAgreed,
  changed: (r) => {
    const on = r.state === "running", at = r.steps.at(-1), J = { slug: "assistant", kind: "assistant", status: on ? "running" : r.state === "done" ? "done" : r.state === "stopped" ? "cancelled" : "error",
      queued: r.at, started: r.at, ended: r.ended, lines: on || !r.said ? [] : [r.said.slice(0, 300)], stage: 1, stages: 1, done: 0, of: 0, label: at ? `${at.tool} ${at.about}`.trim() : "starting", result: on ? null : { made: r.made, lines: r.lines } };
    jobs.set("assistant", J);
    broadcast("job", J, !on);
  } });
process.on("exit", () => { ASSISTANT.kill(); SETUP_CHAT.close(); });
/* The groups of routes in server/routes/, asked one after another; each hands in what its routes need. Every path belongs to
   one group only, so their order does not matter. */
const ROUTES = [
  aiRoutes({ pvParse, pvRun, AI_PROVIDER_RX, AI_CAPABILITIES, aiSelectInput, ai, aiInput, startAi, diskGuard, tickProblems, jobView, send, body }),
  vlogsRoutes({ DATA, RENDERS, vlogBusy, VLOG_STYLES, VLOG_MAX, DAY_RX, vlogTrip, countryName, cleanTitle, buildVlogs, vlogsView, vlogYtSettings, wallIso, uploadVlogs, cleanName, pyResult,
    jobs, startTask, jobView, send, sendFile, body }),
  productRoutes({ DATA, PRODUCT, PV_PRESETS, dropUpload, PV_NAME, pvFormat, pvParse, pvBusy, pvTurn, pvRun, pvEncoding, pvFail, jobs, diskGuard, startRender, jobView, send, sendFile, body }),
  youtubeRoutes({ PORT, AUDIENCE_TZ, pyResult, ask, startUpload, jobView, reviewRows, send, body }),
  connectionsRoutes({ PORT, HOME_DIR, pyRun, ask, send, body, SIGNIN_NETS }),
  pluginsRoutes({ ask, send, body, channelsView }),
  postsRoutes({ QUIET, pick, AUDIENCE_TZ, py, pyResult, autoRuns, lastLesson, liveSettings, runChecks, autoReady, autoPlan, ICS_PREFIX, calendar: CALENDAR, calendarIcs, openedAt, ask, jobs, startTask, AUTO_DRAFTS_ENV, draftsPerDay,
    draftsToday, draftsState, watchView, autoReplaceState, saveAutoReplace, staleBookings, unusedView, unapprovedView, swapping, tickReplace, startHelperReplace, STOP_KEY, startStopBookings, jobView, reviewRows, send,
    body, questionGone, state: { get planning() { return Boolean(planning); }, get checking() { return Boolean(checking); } } }),
  chromeRoutes({ ROOT, PORT, PKG, HOME_DIR, AUDIENCE_TZ, RENDERS, channelsView, chromeRefusal, perf, ask, seenBook, diskGuard, helperScheduleCheck, lighterCopy, startHelperSchedule,
    startPerfBrowser, jobView, manifests, manifestOf, reviewRows, send, allowed, body, shareLink }),
  workspacesRoutes({ mainStudio, QUIET: LOOK_ONLY, HOME_DIR, WS_COLORS, readWorkspaces, writeWorkspaces, PINNED, ACTIVE_WS, workspacesView, summaryView, contentsView, guideView, guideAsk: (/** @type {string} */ q) => guideAsk(q), projectsSummary, cleanName, setPending, pump,
    stopForNow: (/** @type {any[]} */ busy) => { keepQueue(); for (const j of busy) { j.cancelled = true; killTree(j.child); } }, createWorkspace,
    forgetWorkspace, sampleProject, exportProject, importProject, bigBody, jobs, dropMusic, diskGuard, folderArg, restartSelf, send, body }),
  explainersRoutes({ DATA, ask, askWorker, jobs, startRender, startTask, jobView, send, sendFile, body, dropUpload, diskGuard }),
  pullsRoutes({ ask, send, body }),
  tricksRoutes({ ask, askWorker, send, body }),
  stillsRoutes({ STORY_FORMATS, DATA, pyResult, jobs, startTask, jobView, send, sendFile, body }),
  footageRoutes({ PORT, jobs, WORKSPACE, tiles, COLLECT_INBOX, COLLECT_FILE, readCollect, channelsView, pyResult, ask, startTask, startWatch, autoDrafts, watchView, folderArg, writeEvent, jobView, daily: DAILY,
    manifestOf, reviewRows, send, allowed, body }),
  wordsRoutes({ ROOT, words, replayPy, ask, askWorker, send, body, brandNameFree }),
  asksRoutes({ ask, startRender, startTask, jobs, jobView, diskGuard, tickProblems, send, sendFile, body }),
  versionsRoutes({ DATA, pyResult, jobs, startTask, jobView, send, sendFile, body }),
  resultsRoutes({ research, engage, researchInput, perf, perfInput, perfQuery, perfCache, perfCached, comments, ask, startScoreAll, jobView, send, body }),
  editorRoutes({ PREMISE_PARTS, VIDEO_KINDS: VIDEO_KINDS.map((k) => k.id), ask, askWorker, jobs, diskGuard, startRender, broadcast, jobView, send, body }),
  settingsRoutes({ ROOT, readWorkspaces, writeWorkspaces, ACTIVE_WS, channelsView, chromeRefusal, setNetwork, research, AI_SETTINGS, AI_PROVIDER_RX, syncLlmEnv, ai, restartSelf, send, body }),
  reelsRoutes({ previousOf: (/** @type {string} */ slug) => previousOf(DATA, slug), approveReel, undecideReel, swapBookings, allAgreed, HOUSE, planCheck, recutSearched, reviewAndStamp, wordsGate, madeOf, aiNotes, ask, manifests, manifestOf, reviewRows, send, body }),
  activityRoutes({ RENDERS, ask, PROBLEMS, tickProblems, writeEvent, send, body }),
  notifyRoutes({ alerts: ALERTS, body, send }),
  anywhereRoutes({ door: DOOR, tail: tailscale(), port: PORT, doorSwitch, cut: (id, but) => { for (const [r, d] of doorOpen) if (d === id && r !== but) r.destroy(); }, trouble: () => doorError, body, send }),
  gameRoutes({ view: gameView, keep: GAME_KEPT, body, send, today: () => wall(Date.now(), AUDIENCE_TZ).day, tz: AUDIENCE_TZ }),
  agentRoutes({ log: AGENTS, command: agentConnect, send }),
  assistantRoutes({ assistant: ASSISTANT, body, send, guard: diskGuard }),
  setupRoutes({ setup: SETUP, body, send, chat: SETUP_CHAT,
    guard: () => { if (NEWER_DATA) throw new SetupError("A newer Lazycow used this project last. First choose in the red notice: update Lazycow, or use this older one.", "newer_data", 409); if (QUIET) throw new SetupError("This is a second studio, for looking only. Settings are changed in the main one.", "conflict", 409); } }),
];
/* Scripts run only from the studio's own page, each marked with a number made for that one answer: text from a project
   file, a comment or a web page that got into the page as HTML cannot run (security review 24 Dec 2026). Pictures and
   videos may come from https (YouTube's thumbnails); the page itself talks to nobody but the studio. The optional Mushi
   button brings one script and one server of its own. */
function pagePolicy(nonce, mushi) {
  return ["default-src 'self'", `script-src 'nonce-${nonce}'`, "style-src 'self' 'unsafe-inline'", "img-src 'self' data: blob: https:", "media-src 'self' data: blob: https:", "font-src 'self' data:",
    `connect-src 'self'${mushi ? " https:" : ""}`, "worker-src 'self' blob:", "object-src 'none'", "base-uri 'none'", "form-action 'self'", "frame-ancestors 'none'"].join("; ");
}
const server = createServer((req, res) => {
  answer(req, res).catch((e) => {
    console.error(e);
    if (res.headersSent) res.destroy(); else send(res, 500, { error: "The studio could not answer that." });
  });
});
server.requestTimeout = UPLOAD_MS;
function secureHeaders(res) {
  // No other site may show the studio inside a frame: a see-through frame could line Approve or Post up under a decoy
  // button (security review 13 Nov). The studio never frames itself.
  res.setHeader("x-frame-options", "DENY");
  res.setHeader("content-security-policy", "frame-ancestors 'none'");
  res.setHeader("x-content-type-options", "nosniff");
  res.setHeader("referrer-policy", "no-referrer");
}
async function answer(req, res) {
  secureHeaders(res);
  // An address Node passes on but no browser asks for ("//", "*"): refused here, before it is read as a link to a host.
  if (!/^\/(?![\\/])/.test(req.url || "") || !URL.canParse(req.url, "http://127.0.0.1")) return send(res, 400, { error: "That is not an address of the studio." });
  // /api/v1/... is /api/...: the address to build on (docs/openapi.yaml). Rewritten before anything looks at it, so every
  // rule below (host, origin, token) sees the one real path.
  if (req.url.startsWith("/api/v1/")) req.url = "/api/" + req.url.slice(8);
  const url = new URL(req.url, "http://127.0.0.1");
  // Opening a page counts it, the footage search is a read with a long question, and a hat for the cow is a hat: none of
  // them changes a reel, a post or a number.
  if (req.method !== "GET" && req.method !== "HEAD" && !READS_BY_POST.has(url.pathname)) {
    forgetAroundWrite(res, tellChanged);
  }
  // /api/collect* was renamed /api/intake* (0.12): ad blockers drop any URL ending in /collect as analytics, and the page
  // then thought the studio was down. The old name keeps working for pages and scripts written before the rename.
  if (url.pathname === "/api/collect" || url.pathname.startsWith("/api/collect/")) url.pathname = "/api/intake" + url.pathname.slice(12);
  if (url.pathname.startsWith("/share/") && LOCAL_HOST.test(req.headers.host || "")) return serveShare(req, res, url);
  AGENTS.note(req, res, url);
  let wrongToken = false;
  if (API_TOKEN && !req.door) {
    const known = LOCAL_HOST.test(req.headers.host || "");
    const tried = tokenAttempt(req.headers, url.pathname === "/" ? url.searchParams.get("token") || "" : "", API_TOKEN);
    wrongToken = tried.state === "wrong";
    // A page on another site does not count: it could use up the owner's tries with pictures (24 Dec 2026).
    if (known && foreign(req, TRUST)) return send(res, 403, { error: "the studio only answers its own page on this machine" });
    // An address that sent too many wrong tokens waits out its window. The right token still works when it is a long
    // one, which nobody guesses; a short one is not even looked at.
    // A whole tab sent here by another site counts by itself, so it uses up its own tries and not the owner's.
    const from = clientIp(req, trustsProxy(req)), ip = /^(cross|same)-site$/.test(req.headers["sec-fetch-site"] || "") ? `${from} from another site` : from, wait = tried.state === "ok" && API_TOKEN.length >= MIN_TOKEN ? 0 : authFails.wait(ip);
    if (wait) {
      if (req.method === "GET" && url.pathname === "/api/health" && LOCAL_HOST.test(req.headers.host || "")) return send(res, 200, { ok: true });
      res.setHeader("retry-after", String(wait));
      return send(res, 429, { error: `too many wrong tokens from this address: try again in ${Math.ceil(wait / 60)} min` });
    }
    if (known && tried.state === "wrong" && authFails.fail(ip, tried.key)) console.error(authFailLine(from, req.method, CALENDAR_RX.test(url.pathname) ? "/calendar/" : url.pathname));
  }
  // With an API token: opening /?token=<token> once (the address printed at start) keeps it in this browser as a cookie.
  if (API_TOKEN && !req.door && url.pathname === "/" && url.searchParams.has("token") && LOCAL_HOST.test(req.headers.host || "")
      && tokenOk({ authorization: `Bearer ${url.searchParams.get("token")}` }, API_TOKEN)) {
    res.writeHead(303, { location: "/", "set-cookie": tokenCookie(API_TOKEN, overHttps(req, trustsProxy(req))), "cache-control": "no-store" });
    return res.end();
  }
  // This port has no lock while there is no token, so nothing that a tunnel or a proxy hands on is answered here: it could
  // carry this computer's own name and pass for the owner's browser. The way in from outside is the door (atTheDoor).
  if (!API_TOKEN && !req.door && passedOn(req.headers)) return send(res, 403, { error: "This came through a proxy or a tunnel, and this studio has no lock on this port. Use Settings, Anywhere, or set STUDIO_API_TOKEN (docs/self-host.md).", code: "no_lock" });
  // A channel's sign-in comes back to this computer's own address, so it cannot end on a phone.
  if (req.door && (["/api/youtube/connect", "/api/gphotos/connect"].includes(url.pathname) || /^\/(oauth|api\/connect)\//.test(url.pathname) || (url.pathname === "/api/connections" && req.method !== "GET"))) return send(res, 409, { error: "Connect this on the studio's own computer: the sign-in comes back to that computer.", code: "at_the_computer" });
  if (CALENDAR_RX.test(url.pathname)) {  // its key stands in the address, in the token's place; the other rules hold
    if (!req.door && refusal(req, { ...TRUST, token: "" })) return send(res, 403, { error: "the studio only answers its own page on this machine" });
    return CALENDAR.serve(req, res, url);
  }
  const why = req.door ? null : refusal(req, TRUST);
  if (why === "token") return send(res, 401, { error: wrongToken ? "that is not this studio's API token: copy STUDIO_API_TOKEN again from the .env in the studio's folder"
    : "this studio asks for its API token: open the address it printed when it started (…/?token=…), or send Authorization: Bearer <STUDIO_API_TOKEN>" });
  if (why === "host") return send(res, 403, { error: `the studio does not answer to the name "${String(req.headers.host || "").slice(0, 100)}": add it to STUDIO_ALLOWED_HOSTS (docs/self-host.md)` });
  if (why) return send(res, 403, { error: "the studio only answers its own page on this machine" });
  try {
    if (req.method === "GET" && url.pathname === "/") {
      // The optional Mushi Mushi report button (docs/integrations.md): off unless .env names a Mushi app and its key.
      const mushi = { MUSHI_PROJECT_ID: process.env.MUSHI_PROJECT_ID || FILE_ENV.MUSHI_PROJECT_ID, MUSHI_API_KEY: process.env.MUSHI_API_KEY || FILE_ENV.MUSHI_API_KEY };
      const nonce = randomBytes(18).toString("base64"), page = withReportButton(withNets(PAGE || linkedPage(ROOT), netsNow()), mushi);
      res.setHeader("content-security-policy", pagePolicy(nonce, page.includes("mushi.loader.global.js")));
      return sendText(res, 200, page.replace(/<script(?=[\s>])/g, `<script nonce="${nonce}"`), { "content-type": "text/html; charset=utf-8", "cache-control": "no-store", "x-studio-build": BUILD });
    }
    if (req.method === "GET" && url.pathname.startsWith("/ui/")) {  // the page's own style and script (ui.mjs linkedPage): the name changes with the content
      const f = pageFile(url.pathname, req.headers["accept-encoding"]);
      if (!f) return send(res, 404, "no", "text/plain");
      res.writeHead(200, { "content-type": f.type, "content-length": f.body.length, ...(f.encoding ? { "content-encoding": f.encoding } : {}), vary: "accept-encoding", "cache-control": "private, max-age=31536000, immutable" });
      return res.end(f.body);
    }
    /* The Lazycow icon set (server/brand): favicons, app icons, the mascot, and the web app manifest. */
    if (req.method === "GET" && (url.pathname === "/favicon.svg" || url.pathname === "/favicon.ico" || url.pathname.startsWith("/brand/"))) {
      const name = url.pathname === "/favicon.svg" ? "lazycow-mark.svg" : url.pathname === "/favicon.ico" ? "favicon.ico" : url.pathname.slice(7);
      const full = join(ROOT, "server", "brand", name);
      if (!/^[a-z0-9-]+\.(svg|png|ico)$/.test(name) || !existsSync(full)) return send(res, 404, "no", "text/plain");
      const type = { svg: "image/svg+xml", png: "image/png", ico: "image/x-icon" }[extname(name).slice(1)];
      res.writeHead(200, { "content-type": type, "cache-control": "max-age=86400" });
      return createReadStream(full).pipe(res);
    }
    if (req.method === "GET" && url.pathname === "/manifest.webmanifest") {
      return send(res, 200, MANIFEST, "application/manifest+json");
    }
    if (req.method === "GET" && url.pathname === "/api/holidays") {
      // Japanese national holidays for the Posting calendar (shared/holidays-jp.json; npm run holidays refreshes it).
      try { return send(res, 200, JSON.parse(readFileSync(join(ROOT, "shared", "holidays-jp.json"), "utf8"))); } catch { return send(res, 200, { days: {} }); }
    }
    if (req.method === "GET" && url.pathname === "/api/about") {
      return send(res, 200, { ...ABOUT, build: BUILD, started: new Date(STARTED).toISOString(), node: process.version, platform: process.platform });
    }
    /* The credits and licence texts themselves, readable from the About window (only these files). */
    if (req.method === "GET" && url.pathname.startsWith("/docs/")) {
      const name = decodeURIComponent(url.pathname.slice(6));
      if (!DOC_FILES.has(name) || !DOC_PATHS[name] || !existsSync(join(ROOT, DOC_PATHS[name]))) return send(res, 404, "no", "text/plain");
      return sendText(res, 200, readFileSync(join(ROOT, DOC_PATHS[name]), "utf8"), { "content-type": "text/plain; charset=utf-8", "cache-control": "no-cache" });
    }
    if (req.method === "GET" && url.pathname === "/api/health") {
      return send(res, 200, HEALTH_PRIVATE && !req.door?.device && !tokenOk(req.headers, API_TOKEN) ? { ok: true } : healthView());
    }
    if (req.method === "POST" && url.pathname === "/api/restart") {
      const b = await body(req);
      dropMusic();
      // Every child dies with this process's pipes: an upload or footage import is never cut off, and a
      // render only with force (it is stopped first, so no orphan writes into a reel the new server re-renders).
      const busy = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running");
      // Reading post numbers only reads pages and runs again every hour: it never holds a restart (a hung read did).
      const other = busy.find((j) => !["build", "remix"].includes(j.kind) && j.slug !== "helper-perf");
      if (other && b.whenIdle === true) {  // wait for it instead of refusing: the studio restarts by itself when it can
        restartPending = true;
        return send(res, 202, { waiting: true, busy: other.slug, kind: other.kind });
      }
      if (other) return send(res, 409, { error: `${other.slug} is busy (${other.kind}: ${other.label}). Restart when it finishes.` });
      // Renders resume after the restart (renders/queue.json), the interrupted one first: no need to wait for them.
      keepQueue();
      for (const j of busy) { j.cancelled = true; killTree(j.child); }
      send(res, 200, { restarting: true, from: BUILD });
      return restartSelf();
    }
    /* Update Lazycow: a window of its own runs the same command as `npx lazycow@latest update` (scripts/self-update.mjs). */
    if (req.method === "POST" && url.pathname === "/api/update") {
      if (req.door) return send(res, 403, { error: "Update Lazycow on the computer it runs on.", code: "here_only" });
      if (!canUpdate(ROOT)) return send(res, 409, { error: "This studio was not installed with Start Lazycow, so it cannot update itself. From a git clone: git pull && npm ci.", code: "not_installed" });
      dropMusic();
      const at = [...jobs.values()].find((j) => j.status === "queued" || j.status === "running");
      if (at) return send(res, 409, { error: `${at.label || at.slug} is still being made. Update when it is ready.`, code: "busy" });
      openUpdate();
      return send(res, 200, { updating: true });
    }
    /* Go on with this older Lazycow on a project a newer one used (server/data-age.mjs): a backup first, then a restart that runs as usual. */
    if (req.method === "POST" && url.pathname === "/api/newer-data/use") {
      if (!NEWER_DATA) return send(res, 409, { error: "This project was not used with a newer Lazycow.", code: "not_newer" });
      const from = req.headers["sec-fetch-site"] || "a program";
      if (from !== "same-origin") return send(res, 403, { error: "Going on with an older Lazycow can lose what the newer one added: a person presses it, on the page.", code: "person_only" });
      // What a person started here (an upload, a video) is never cut off: before the backup, and again after it, which can take minutes.
      const atWork = () => { const j = [...jobs.values()].find((x) => (x.status === "queued" || x.status === "running") && x.slug !== "helper-perf"); return j ? { error: `${j.label || j.slug} is still at work. Press it again when that is finished.`, code: "busy" } : null; };
      if (atWork()) return send(res, 409, atWork());
      const kept = await backupPy("now");
      if (atWork()) return send(res, 409, atWork());
      if (kept.error) return send(res, 409, { error: `Nothing was changed, because the backup before it failed: ${kept.error}`, code: "backup" });
      acceptOlder(DATA, ownVersion());
      send(res, 200, { restarting: true, from: BUILD });
      return restartSelf();
    }
    /* Where this studio's files lie, and everything there is to delete (server/places.mjs). Opening a folder is for a person at this computer. */
    if (url.pathname === "/api/places" || url.pathname === "/api/places/open") {
      const at = placesOf({ root: ROOT, data: DATA, renders: RENDERS, footage: MEDIA, store: !!STORE, lists: HOME_DIR, projects: workspacesView().list.map((w) => ({ name: w.name, data: wsEnv(w.id).STUDIO_DATA })) });
      if (req.method === "GET" && url.pathname === "/api/places") return send(res, 200, { ...at, here: !req.door });
      if (req.method === "POST" && url.pathname === "/api/places/open") {
        if (req.door || req.headers["sec-fetch-site"] !== "same-origin") return send(res, 403, { error: "A folder opens from the page, on the computer Lazycow runs on.", code: "here_only" });
        const want = (await body(req)).id, one = at.folders.find((f) => f.id === want && f.there);
        if (!one) return send(res, 404, { error: "There is no such folder yet.", code: "not_found" });
        const bad = await openPlace(one.path);
        return bad ? send(res, 409, { error: `The folder could not be opened here. It is at ${one.path}`, code: "no_window" }) : send(res, 200, { opened: one.path });
      }
    }
    /* Close the studio completely (1 Jan 2027). It runs without a window, so a person who closed every window could not update, move or
       delete it: "Close the studio first", with nothing to close. Work that must not be cut off is named and refused, as for a restart. */
    if (req.method === "POST" && url.pathname === "/api/stop") {
      // From a phone it could be closed, and never opened again from there.
      if (req.door) return send(res, 403, { error: "Close Lazycow on the computer it runs on.", code: "here_only" });
      // Another copy that is being opened asks this too: it never closes a studio that runs from a git clone.
      dropMusic();
      if ((await body(req)).by === "start" && existsSync(join(ROOT, ".git"))) return send(res, 409, { error: "This studio runs from a git clone. Close it where you started it.", code: "clone" });
      const busy = [...jobs.values()].filter((j) => j.status === "queued" || j.status === "running");
      const other = busy.find((j) => !["build", "remix"].includes(j.kind) && j.slug !== "helper-perf");
      if (other) return send(res, 409, { error: `${other.slug} is busy (${other.kind}: ${other.label}). Close the studio when it finishes.`, code: "busy" });
      keepQueue();
      for (const j of busy) { j.cancelled = true; killTree(j.child); }
      send(res, 200, { stopping: true });
      return leave();
    }
    if (req.method === "POST" && url.pathname === "/api/job/cancel") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "bad slug" });
      return send(res, 200, jobView(cancelJob(b.slug)));
    }
    /* Make this one next: a waiting video goes before the others (render-line.mjs); {on: false} puts it back in its place. */
    if (req.method === "POST" && url.pathname === "/api/job/first") {
      const b = await body(req);
      if (!SLUG_RX.test(b.slug || "")) return send(res, 400, { error: "slug: the waiting video, as /api/jobs lists it" });
      if (b.on !== undefined && typeof b.on !== "boolean") return send(res, 400, { error: "on: true or false" });
      const job = putFirst(b.slug, b.on !== false);
      if (job?.status === "running") return send(res, 409, { error: `${b.slug} is being made already.`, code: "busy", job: jobView(job) });
      if (!job || !queue.includes(job)) return send(res, 404, { error: `${b.slug} is not waiting to be made. Start it first with Make again.` });
      return send(res, 200, { ...jobView(job), queue: queue.map((j) => j.slug) });
    }
    if (req.method === "GET" && url.pathname === "/api/spec") {
      return send(res, 200, readFileSync(join(ROOT, "shared", "spec.json"), "utf8"));
    }
    if (req.method === "GET" && url.pathname === "/api/typekits") {  // type pairings, colours, word motions, grades (the editor's pickers)
      return send(res, 200, readFileSync(join(ROOT, "shared", "type-kits.json"), "utf8"));
    }
    /* Simple or full (BL-114) and the private usage counts (BL-120): kept in this project's data folder, never sent on. */
    if (req.method === "GET" && url.pathname === "/api/ui") return send(res, 200, await uiView());
    if (req.method === "POST" && url.pathname === "/api/ui") {
      const b = await body(req);
      // The themes ticked on Make reels (BL-136): kept with the level, so a reload keeps them. Sent alone or with a level.
      if (b.picks !== undefined) {
        if (!Array.isArray(b.picks)) return send(res, 400, { error: "picks: a list of theme keys" });
        if (QUIET) uiQuietPicks = cleanPicks(b.picks); else writePicks(UI_FILE, b.picks);
        if (b.level === undefined) return send(res, 200, await uiView());
      }
      if (!["simple", "full"].includes(b.level)) return send(res, 400, { error: "level: simple or full" });
      if (QUIET) uiQuietLevel = { level: b.level, chosen: true }; else writeLevel(UI_FILE, b.level, true);
      return send(res, 200, await uiView());
    }
    if (req.method === "POST" && url.pathname === "/api/ui/usage") {
      const b = await body(req);
      if (!USAGE.hit(b.id)) return send(res, 400, { error: "id: a page or action from the page's feature list" });
      return send(res, 200, { ok: true });
    }
    if (await extras(req, res, url)) return;  // server/routes/extras.mjs
    if (await projectFiles(req, res, url)) return;  // server/routes/projects.mjs
    for (const routes of ROUTES) if (await routes(req, res, url)) return;
    if (req.method === "GET" && url.pathname === "/api/config") {
      let names = {};
      try { names = JSON.parse(readFileSync(join(ROOT, "shared", "looks.json"), "utf8")); } catch { /* names are a nicety */ }
      const pick = (o) => Object.fromEntries(Object.entries(o || {}).map(([k, v]) => [k, { label: v.label, ja: v.ja, what: v.what }]));
      return send(res, 200, { media: MEDIA, mezz: join(OWN, "public", "mezz"), shelf: shelfPrefix(DATA, MAIN_DATA), data: DATA, audienceTz: AUDIENCE_TZ, workspace: WORKSPACE, looks: pick(names.looks), recipes: pick(names.recipes),
        // What Settings › Claude & API shows: this computer's real paths, never the token itself.
        // The ranch workspace (its reels in ./projects, with the ranch overlay) uses ranch words; any other project does not.
        ranch: RANCH,
        // The map's tile provider credit: empty = OpenStreetMap's own line (the page writes it).
        tiles: { credit: TILE_CREDIT },
        connect: { store: STORE, node: process.execPath, mcp: join(ROOT, "server", "mcp.mjs"), port: PORT, token: !!API_TOKEN, api: "/api/openapi.yaml", docs: "docs/mcp.md",
          env: agentConnect().env, tokenByHand: !!API_TOKEN && (!!process.env.STUDIO_OWN_DIR || String(FILE_ENV_BASE.STUDIO_API_TOKEN || "").trim() !== API_TOKEN), version: PKG.version, platform: process.platform, docker: existsSync("/.dockerenv") } });
    }
    /* The HTTP API's own description (OpenAPI 3.1), for tools and people who call the studio from a script. */
    if (req.method === "GET" && url.pathname.replace(/\/$/, "") === "/api") {  // the front door for a programmer
      const index = apiIndex(readFileSync(join(ROOT, "docs", "openapi.yaml"), "utf8"), readFileSync(join(ROOT, "docs", "api.md"), "utf8"),
        openedAt(req));
      res.setHeader("vary", "accept, accept-language");
      if (!wantsHtml(req.headers.accept)) return send(res, 200, index);
      const nonce = randomBytes(18).toString("base64"), lang = url.searchParams.get("lang") || (/^\s*ja\b/.test(req.headers["accept-language"] || "") ? "ja" : "en");
      res.setHeader("content-security-policy", pagePolicy(nonce, false));
      return sendText(res, 200, apiHtml(index, { nonce, lang, token: !!API_TOKEN }), { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
    }
    if (req.method === "GET" && url.pathname === "/api/openapi.yaml") {
      return sendText(res, 200, readFileSync(join(ROOT, "docs", "openapi.yaml"), "utf8"), { "content-type": "application/yaml; charset=utf-8", "cache-control": "no-store" });
    }
    if (req.method === "GET" && url.pathname === "/api/events") {
      res.writeHead(200, { "content-type": "text/event-stream", "cache-control": "no-cache", connection: "keep-alive" });
      res.write(": connected\n\n");
      streams.add(res);
      for (const job of jobs.values()) if (job.status === "queued" || job.status === "running") writeEvent("job", jobView(job));
      // A device removed in another studio, or a door shut since, ends the news here too.
      const gone = () => req.door && (!DOOR.on(PORT) || (req.door.device && !DOOR.who(req.headers)));
      const beat = setInterval(() => { if (gone()) res.end(); else res.write(": ping\n\n"); }, 15000);
      req.on("close", () => { clearInterval(beat); streams.delete(res); });
      return;
    }
    /* Every piece of work in one list, for the studio's live board: queued, running, and what ended in the last 6 hours
       (renders, AI touches and scoring, posting and swaps, footage checks, picking footage for new reels). */
    if (req.method === "GET" && url.pathname === "/api/jobs") {
      const now = Date.now(), RECENT = 6 * 3600e3;
      const list = [...jobs.values()].filter((j) => ["queued", "running"].includes(j.status) || (j.ended && now - j.ended < RECENT));
      return send(res, 200, { now, queue: queue.map((j) => j.slug), ...(lineHeld ? { held: lineHeld } : {}), jobs: list.map((j) => ({ ...jobView(j), started: j.started || null, ended: j.ended || null, queued: j.queued || null })) });
    }
    if (req.method === "GET" && url.pathname === "/api/job") {
      if (!url.searchParams.get("slug")) return send(res, 400, { error: "slug" });
      return send(res, 200, jobView(jobs.get(url.searchParams.get("slug"))));
    }
    if (req.method === "GET" && url.pathname === "/api/overview") {
      const read = url.searchParams.get("last") === "1" ? lastRead : sharedRead;  // a tab's first look (shared-reads.mjs)
      const o = structuredClone(await read("overview", () => ask({ cmd: "overview" })));  // a copy: the jobs are laid on it
      o.reels.forEach((r) => { r.job = jobView(jobs.get(r.slug)); });
      const known = new Set(o.reels.map((r) => r.slug));
      // Only a reel being built is a card; footage scans, folder checks and imports are not reels.
      // A cancelled build of a reel that no longer exists is not a card (14 Nov: 31 cancelled drafts stayed on the page).
      for (const [slug, job] of jobs) if (!known.has(slug) && ["build", "remix"].includes(job.kind) && job.status !== "cancelled") o.reels.unshift({ slug, title: "", status: "draft", job: jobView(job), seconds: 0, clips: 0 });
      return send(res, 200, o);
    }
    if (req.method === "GET" && url.pathname === "/proxy") {
      const id = Number(url.searchParams.get("id"));
      const asset = await ask({ cmd: "asset", id });
      if (asset.kind === "photo") return sendFile(req, res, asset.thumbs[0] || asset.path);
      const out = await proxyFor(id, asset.path);
      return sendFile(req, res, out);
    }
    if (req.method === "GET" && url.pathname.startsWith("/fonts/")) {
      const name = url.pathname.slice(7);
      if (!/^[A-Za-z0-9_.-]+\.ttf$/.test(name)) return send(res, 404, "no", "text/plain");
      const full = join(ROOT, "public", "fonts", name);
      if (!existsSync(full)) return send(res, 404, "no", "text/plain");
      // A font file never changes under its name: kept for 30 days. Over the network it goes out packed (1.4 MB for 2.5).
      const head = { "content-type": "font/ttf", "cache-control": "max-age=2592000", vary: "accept-encoding" };
      const br = (req.door || MODE.remote) && /\bbr\b/.test(req.headers["accept-encoding"] || "") ? await packed(full) : null;
      if (br) { res.writeHead(200, { ...head, "content-encoding": "br", "content-length": br.length }); return res.end(br); }
      res.writeHead(200, { ...head, "content-length": statSync(full).size });
      return createReadStream(full).pipe(res);
    }
    if (req.method === "GET" && url.pathname === "/file") {
      const p = url.searchParams.get("p") || "", w = Number(url.searchParams.get("w"));
      if (w >= 60 && w <= 720 && /\.(jpe?g|png|webp)$/i.test(p) && allowed(p) && existsSync(resolve(p))) return sendFile(req, res, await thumbOf(p, Math.round(w)));
      return sendFile(req, res, p);
    }
    if (req.method === "POST" && url.pathname.startsWith("/api/")) {
      const payload = await body(req);
      const act = url.pathname.slice(5);
      if (!["approve", "consent", "reject", "reroll"].includes(act)) return noRoute(req, res, url.pathname);
      if (!SLUG_RX.test(payload.slug || "")) return send(res, 400, "bad slug", "text/plain");
      if (act === "approve") {
        const r = await approveReel(payload.slug, { consent: payload.consent === true || allAgreed(), wordsChecked: payload.wordsChecked === true, seen: payload.seen });
        return send(res, r.ok ? 200 : r.status, r.ok ? r.out : r.why, "text/plain; charset=utf-8");
      }
      let args = [act, payload.slug];
      if (act === "reject" || act === "reroll") args.push(String(payload.note || "").slice(0, 500));
      // Reject with a one-tap reason (review queue, BL-111) and the reel's look, kept for Check and learning.
      // Options first and "--" before the slug and note, so a note that starts with "-" is still a note.
      if (act === "reject") args = ["reject", ...rejectOptions(payload), "--", payload.slug, String(payload.note || "").slice(0, 500)];
      const result = await py(args, 600_000);
      if (act === "reject" && result.code === 0) await questionGone(payload.slug.replace(/^story-/, ""));
      return send(res, result.code === 0 ? 200 : 400, result.code === 0 ? result.out : result.err, "text/plain; charset=utf-8");
    }
    // An API caller (lazycow client, MCP, a script) gets a JSON answer that says what is wrong and where the list is.
    if (url.pathname.startsWith("/api/")) return noRoute(req, res, url.pathname);
    send(res, 404, "no", "text/plain");
  } catch (err) {
    if (!res.headersSent) send(res, err.status || 500, { error: String(err.message || err), ...(err.code === "bad_json" ? { code: err.code } : {}) });
  }
}

/* Start: retry while a previous copy lets go of the port (a restart), and if another studio is
   already serving, say so plainly instead of a stack trace. A previous copy can take more than a few seconds to let go
   (14 Nov 2026: the Kenya studio gave up after 6 s and the restart left no studio running), so it is waited for up to
   LISTEN_PATIENCE; only the same build already serving and not restarting (a second start by hand) ends this at once. */
const LISTEN_STEP = 250, LISTEN_PATIENCE = 60_000;
function listen(attempt = 0) {
  server.once("error", async (err) => {
    if (err.code !== "EADDRINUSE") throw err;
    let other = null;
    // With a token the other studio shows its build only to a caller that carries it (HEALTH_PRIVATE).
    const headers = API_TOKEN ? { authorization: `Bearer ${API_TOKEN}` } : {};
    try { other = await (await fetch(`http://127.0.0.1:${PORT}/api/health`, { headers, signal: AbortSignal.timeout(1500) })).json(); } catch { other = null; }
    const twin = other?.build === BUILD && !other?.restartPending;  // this very build, serving: a double start
    if (!twin && attempt * LISTEN_STEP < LISTEN_PATIENCE) {
      if (attempt && attempt % 40 === 0) console.error(`Port ${PORT} is still held (${other?.build ? `studio ${other.build}` : "no answer"}); waiting for it to let go.`);
      return setTimeout(() => listen(attempt + 1), LISTEN_STEP);
    }
    console.error(other?.build
      ? `The studio is already running at http://127.0.0.1:${PORT} (build ${other.build}). Open that, or stop it first.`
      : `Port ${PORT} is taken by another program. Close it, then run npm run review again.`);
    process.exit(other?.build ? 0 : 1);
  });
  server.listen(PORT, MODE.bind);  // no callback: a failed attempt would leave it queued and fire it again later
}
/* An error thrown inside an event handler (a stream, a timer) would end the whole process, and with it every booked post
   and render. Log it and keep serving; a broken start (the port, a missing file) still ends through its own exit. */
process.on("uncaughtException", (err) => console.error(`${new Date().toISOString()} uncaught: ${err?.stack || err}`));
process.on("unhandledRejection", (err) => console.error(`${new Date().toISOString()} unhandled: ${err?.stack || err}`));
// Registered once, so a start that retried several times still starts one helper.
server.once("listening", () => {
  // The token is shown only in a terminal: when this output goes to server.log (a restart, autostart) it would sit in a file
  // that backups of the data folder and the studio's own file route can read (.github/SECURITY.md: never in a log).
  const tokenPart = !API_TOKEN ? "" : process.stdout.isTTY ? `?token=${encodeURIComponent(API_TOKEN)}` : "?token=<STUDIO_API_TOKEN in .env>";
  console.log(`review http://127.0.0.1:${PORT}/${tokenPart} (build ${BUILD})`);
  if (MODE.remote) console.log(`server mode: listening on ${MODE.bind}:${PORT}, answering ${MODE.extra.join(", ") || "loopback"} with the API token required (docs/self-host.md)`);
  // Work that runs before the port is free (a restart waiting for the old server to let go) may have started the
  // helper already: a second start orphaned the first, a whole Python with its model loaded (Kenya, 14 Nov).
  helper.start();  // nothing when it runs already
  // The helper's first reel list loads its models and reads every reel (30 to 50 s on 2 Dec 2026, against 4 to 8 s after):
  // asked now, so a page opened after a restart shares this call (sharedRead) or finds the helper warm.
  sharedRead("overview", () => ask({ cmd: "overview" })).catch(() => {});
  // The copy before this one may still hold the door's port for a moment (a restart).
  const openDoor = (left = 40) => DOOR.on(PORT) && doorSwitch(true).then((ok) => { if (!ok && left) setTimeout(openDoor, 500, left - 1).unref(); else if (!ok) console.error(`Anywhere: ${doorError}`); });
  openDoor();
});
listen();
