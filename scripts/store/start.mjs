/**
 * FILE: scripts/store/start.mjs
 * PURPOSE: Start the studio that came from the Microsoft Store. Lazycow.exe (Launcher.cs) runs this with the package's own Node.
 * OVERVIEW: The package is a folder nobody may write to, and every update installs it somewhere else. So all that is kept goes into
 *           one folder a person can see and delete, <user>\Lazycow: data (footage, catalog, films) and settings (.env, the list of
 *           projects, the cut clips, server.log). Where the programs are is told anew at every start and never saved.
 *             package\ Lazycow.exe  app\  node\  python\  ffmpeg\  models\
 *           place() says all of that; the rest writes the first .env, copies two small models and starts the server the way every
 *           other install does (scripts/launch.mjs).
 * USAGE: node scripts/store/start.mjs     prints "OPEN <address>" (with the API token, when one is set) and ends with 0, or says why not and ends with 1
 * NOTES: LAZYCOW_HOME moves the folder and STUDIO_PORT the port (for a test beside another studio).
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { musicLater } from "../../server/first-start.mjs";

const ROOT = fileURLToPath(new URL("../..", import.meta.url)).replace(/[\\/]$/, "");

/** The folders and the environment for a package at `pkg` and a person's folder `home`. Pure. @param {string} pkg @param {string} home */
export function place(pkg, home) {
  const data = join(home, "data"), settings = join(home, "settings"), cache = join(data, "cache");
  return {
    data, settings, footage: join(data, "footage"), tools: join(data, "bin"),
    env: {
      STUDIO_STORE: "1", STUDIO_OWN_DIR: settings, STUDIO_HOME: settings, STUDIO_TOOLS: join(data, "bin"),
      STUDIO_PY: join(pkg, "python", "python.exe"), STUDIO_FFMPEG: join(pkg, "ffmpeg", "ffmpeg.exe"), STUDIO_FFPROBE: join(pkg, "ffmpeg", "ffprobe.exe"),
      STUDIO_CLIP_WEIGHTS: join(pkg, "models", "clip-vit-b-32.safetensors"),
      // Python and its packages keep small files beside their code unless told where else.
      PYTHONDONTWRITEBYTECODE: "1", PYTHONNOUSERSITE: "1", NUMBA_CACHE_DIR: join(cache, "numba"), MPLCONFIGDIR: join(cache, "matplotlib"), HF_HOME: join(cache, "huggingface"),
    },
  };
}

/** The first .env: the example with this computer's two folders in it, and no program's path (they change with every update).
 *  A setting left empty becomes a comment, so the file shows only what is set.
 *  @param {string} example @param {{data: string, footage: string}} at */
export function firstEnv(example, at) {
  const keep = /** @type {Record<string, string>} */ ({ STUDIO_DATA: at.data, STUDIO_SOURCE: at.footage, STUDIO_PY: "", STUDIO_TOOLS: "", STUDIO_TAKEOUT: "" });
  return example.replace(/^([A-Z0-9_]+)=(.*?)(\r?)$/gm, (_, k, v, end) => { const now = k in keep ? keep[k] : v; return `${now ? "" : "# "}${k}=${now}${end}`; });
}

/** Who answers on the studio's port: "studio", "other" (another program: its page must not open as ours) or "" (nobody yet).
 *  With an API token the studio says who it is only to a caller that has it.
 *  @param {number} port @param {string} [token] */
export async function whoAnswers(port, token = "") {
  let r;
  try { r = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(2000), headers: token ? { authorization: `Bearer ${token}` } : {} }); } catch { return ""; }
  const it = await r.json().catch(() => null);
  return it && typeof it.version === "string" && typeof it.project === "string" ? "studio" : "other";
}

async function main() {
  const pkg = join(ROOT, ".."), at = place(pkg, process.env.LAZYCOW_HOME || join(homedir(), "Lazycow"));
  for (const dir of [at.data, at.footage, at.tools, at.settings, at.env.NUMBA_CACHE_DIR, at.env.MPLCONFIGDIR]) mkdirSync(dir, { recursive: true });
  const env = join(at.settings, ".env");
  if (!existsSync(env)) {
    writeFileSync(env, firstEnv(readFileSync(join(ROOT, ".env.example"), "utf8"), at));
    musicLater(at.data).leave();  // the free music comes while the person answers the first questions, as after the other installers
  }
  for (const f of ["sa_0_4_vit_b_32_linear.pth", "face_detection_yunet_2023mar.onnx"]) if (!existsSync(join(at.tools, f))) copyFileSync(join(pkg, "models", f), join(at.tools, f));
  for (const k of ["PYTHONHOME", "PYTHONPATH", "NODE_OPTIONS", "NODE_PATH"]) delete process.env[k];  // another program's settings
  Object.assign(process.env, at.env);
  const { HOME, PORT, startStudio, TOKEN } = await import("../launch.mjs");  // reads its folders when it is loaded, so only now
  let who = await whoAnswers(PORT, TOKEN);
  if (!who) {
    startStudio("started from the Microsoft Store package");
    for (let i = 0; i < 240 && !who; i++) { await new Promise((r) => setTimeout(r, 500)); who = await whoAnswers(PORT, TOKEN); }
  }
  if (who === "other") { console.log(`Another program uses port ${PORT}. Close it first. / 別のプログラムがポート${PORT}を使っています。先に閉じてください。`); process.exit(1); }
  if (!who) { console.log(join(HOME, "server.log")); process.exit(1); }
  console.log(`OPEN http://127.0.0.1:${PORT}/${TOKEN ? `?token=${encodeURIComponent(TOKEN)}` : ""}`);
  process.exit(0);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main().catch((e) => { console.log(String(e?.message || e)); process.exit(1); });
