"""
FILE: py/studio/config.py
PURPOSE: Paths, the ranch point, and secrets loaded without printing them.
OVERVIEW: Code lives in the repo. Catalog, proxies and renders live in STUDIO_DATA (default ./data).
          extra_sources(): footage folders outside the media root (STUDIO_EXTRA_SOURCES,
          <data>/imports, and folders added on the Footage page, <data>/sources.json).
          trusted_folder(): true under the ones that count as ranch footage without GPS.
DEPENDENCIES: shared/spec.json, optional .env files
USAGE: from studio.config import DATA, FFMPEG, spec
NOTES: OPENROUTER_API_KEY is never logged. A missing key disables paid calls.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import threading
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
# The Microsoft Store version (scripts/store): its program folder can never be written to, and it downloads no programs.
STORE = os.environ.get("STUDIO_STORE") == "1"
NO_PROGRAMS = "The Microsoft Store version brings its own programs and downloads no others."


def clip_weights() -> str:
    """The OpenAI CLIP weights open_clip loads: its own name for them ("openai", downloaded once into the person's cache),
    or the file STUDIO_CLIP_WEIGHTS names, for a studio that brings them along."""
    return os.environ.get("STUDIO_CLIP_WEIGHTS") or "openai"


def own_dir(root: Path | None = None) -> Path:
    """Where the studio writes what it otherwise keeps beside its code (.env, public/mezz, public/stills, public/explainer,
    .remotion-public): beside the code, or in STUDIO_OWN_DIR when that is set. server/own.mjs has the same rule. What
    comes with the program (shared/, public/fonts) is still read from ROOT."""
    return Path(os.environ.get("STUDIO_OWN_DIR") or root or ROOT)


def _parse_env(path: Path) -> dict[str, str]:
    out: dict[str, str] = {}
    if not path.exists():
        return out
    for line in path.read_text(encoding="utf-8").splitlines():
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        out[key.strip()] = value.strip().strip('"').strip("'")
    return out


FOLDERS = ("STUDIO_DATA", "STUDIO_SOURCE", "STUDIO_PROJECTS", "STUDIO_DRAFTS", "STUDIO_READY", "STUDIO_TOOLS")


def _from_file() -> None:
    """A clone sets paths in .env; the shell does not have to export them. A folder exported empty is not set, as in
    server/review.mjs `pick`; any other setting exported empty is switched off for this run."""
    for path in (own_dir() / ".env", own_dir() / ".env.local"):
        for key, value in _parse_env(path).items():
            if key.startswith("STUDIO_") or key == "OPENROUTER_API_KEY":
                if key in FOLDERS and not os.environ.get(key):
                    os.environ[key] = value
                os.environ.setdefault(key, value)


_from_file()
# The ranch overlay's own data: shared/ranch/*.json (its brand, home place, copy rules, themes, house posts and search
# words). Never exported (scripts/public-export.json), so a clone reads `default` and stays brand-neutral.
RANCH_DATA = ROOT / "shared" / "ranch"


def ranch_data(name: str, default=None):
    """One overlay file, shared/ranch/<name>.json, or `default` when it is not here or does not read."""
    try:
        return json.loads((RANCH_DATA / f"{name}.json").read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return default


RANCH_BRAND: dict = ranch_data("brand", {}) or {}
SPEC = json.loads((ROOT / "shared" / "spec.json").read_text(encoding="utf-8"))
# The ranch's point and banned phrases live in the overlay; a clone has a placeholder point no project uses
# (studio.brand.home_place answers None there) and no banned phrases but each project's own.
SPEC.setdefault("ranch", RANCH_BRAND.get("place") or {"lat": 0.0, "lon": 0.0, "radiusKm": 0, "awayEvents": []})
SPEC.setdefault("bannedSubstrings", list(RANCH_BRAND.get("bannedSubstrings") or []))
# Defaults keep everything beside the code in ./data (gitignored); a machine sets its own paths in .env.
# A folder left empty there (.env.example ships some so) is the usual one: Path("") would be the folder the program runs in.
DATA = Path(os.environ.get("STUDIO_DATA") or str(ROOT / "data"))
SOURCE = Path(os.environ.get("STUDIO_SOURCE") or str(DATA / "footage"))


def shelf_prefix(data: Path, main: Path) -> str:
    """What stands before a reel's name in public/mezz and public/explainer, the folders every project of this program
    shares: nothing for the main project, a short mark for any other. Without it two projects (or two studios started
    from this folder) that made a reel of the same name at the same time cut their clips over each other's, and one
    video showed the other's pictures (26 Dec 2026). server/shelf.mjs writes the same mark; a test holds them together."""
    a, b = (str(p).replace("\\", "/").rstrip("/").lower() for p in (data, main))
    return "" if a == b else f"p{hashlib.sha1(a.encode('utf-8')).hexdigest()[:6]}-"


SHELF = shelf_prefix(DATA, Path(next((v for f in (".env", ".env.local") if (v := _parse_env(own_dir() / f).get("STUDIO_DATA"))), str(ROOT / "data"))))


def shelf(slug: str) -> str:
    """The name of a reel's folder in public/mezz and public/explainer."""
    return f"{SHELF}{slug}"
# The ranch overlay: the owner's original workspace's own files (its reel plan, word bank, profile kit, reel
# projects, house reels and shared/ranch data). Its reel plan is the marker. The owner's private checkout has it; a public clone does not,
# so a clone starts brand-neutral.


def ranch_overlay(root: Path = ROOT, flag: str | None = None) -> bool:
    """Is the ranch overlay here? STUDIO_RANCH=1 or 0 decides when set; otherwise the marker file does.
    Same rule as shared/ranch.mjs (the server)."""
    flag = (os.environ.get("STUDIO_RANCH", "") if flag is None else flag).strip().lower()
    if flag in ("1", "on", "true", "yes"):
        return True
    if flag in ("0", "off", "false", "no"):
        return False
    return (root / "shared" / "reels.json").is_file()


def channel_who(spec: dict, ranch: bool | None = None) -> str:
    """Whose account a network posts to, as shown to a person: the ranch's own accounts (ranchWho) only in the ranch
    workspace; every other project, and a public clone, sees the neutral `who` ("Your channel")."""
    ranch = RANCH if ranch is None else ranch
    return str((spec.get("ranchWho") if ranch else None) or spec.get("who") or "")


def is_ranch(projects: Path, root: Path = ROOT, overlay: bool | None = None) -> bool:
    """The ranch is the main project (reels in <root>/projects) of a checkout that has the overlay."""
    return (ranch_overlay(root) if overlay is None else overlay) and projects.resolve() == (root / "projects").resolve()


OVERLAY = ranch_overlay()
# A reel project file per reel. The ranch keeps them in ./projects (in its git); a clone without the overlay keeps them
# in its data folder, beside everything else it makes. A second studio project keeps its own folder.
PROJECTS = Path(os.environ.get("STUDIO_PROJECTS") or str(ROOT / "projects" if OVERLAY else DATA / "projects"))
# The ranch workspace (the owner's own): its main project uses the ranch's place, themes, words and links.
# Any other project, and every project of a clone without the overlay, is its own brand (studio.brand).
RANCH = is_ranch(PROJECTS, ROOT, OVERLAY)
# Approved files: the ranch's Drive folder the Instagram poster opens; any other project, its own data folder.
# Every reel's words, written after each render: the ranch's in shared/ (in git), any other project's in its own folder,
# so one project never overwrites another's.
PLAN = ROOT / "shared" / "reels.json" if RANCH else DATA / "reels.json"
# The name the studio signs its own files with (calendar entries, synthesised effects): the ranch's own, else the app's.
STUDIO_NAME: str = (RANCH and RANCH_BRAND.get("studioName")) or "Lazycow Studio"
# The ranch's Drive folder for approved files (shared/ranch/brand.json driveFolder); None anywhere else.
RANCH_DRIVE = SOURCE / RANCH_BRAND["driveFolder"] if RANCH and RANCH_BRAND.get("driveFolder") else None
READY = Path(os.environ.get("STUDIO_READY") or str(RANCH_DRIVE / "ready" if RANCH_DRIVE else DATA / "ready"))


def project_file(name: str) -> Path:
    """A project (workspace) may keep its own copy of a shared file (channels.json, profiles.json) in its data folder."""
    own = DATA / name
    if own.is_file() or (name == "profiles.json" and not RANCH):  # the shared profile kit is the ranch's own
        return own
    return ROOT / "shared" / ("profiles/" + name if name == "profiles.json" else name)
# Google Takeout's "Add to Drive" delivery lands in My Drive\Takeout; set STUDIO_TAKEOUT to that folder.
TAKEOUT_DRIVE = Path(os.environ.get("STUDIO_TAKEOUT") or str(DATA / "takeout"))  # blank (another project) = its own
# Optional: another project's .env to borrow an OpenRouter key from. None by default.
WEBSITE_ENV = Path(os.environ.get("STUDIO_WEBSITE_ENV") or str(ROOT / ".env.website"))


TOOLS = Path(os.environ.get("STUDIO_TOOLS") or str(DATA / "bin"))


def _registry() -> list[dict]:
    """Folders added from the Footage page (<data>/sources.json), each trusted or GPS-placed."""
    try:
        rows = json.loads((DATA / "sources.json").read_text(encoding="utf-8"))
        return [r for r in rows if isinstance(r, dict) and r.get("path")]
    except (OSError, ValueError):
        return []


def extra_sources() -> list[Path]:
    """Footage folders besides the media root: STUDIO_EXTRA_SOURCES (semicolon-separated),
    <data>/imports (Google Photos picks) and every folder added from the Footage page."""
    listed = [Path(p.strip()) for p in os.environ.get("STUDIO_EXTRA_SOURCES", "").split(";") if p.strip()]
    return listed + [DATA / "imports"] + [Path(r["path"]) for r in _registry()]


def trusted_roots() -> list[Path]:
    """The extra folders vouched for as ranch footage. A folder added in "gps" mode is not:
    its files are placed by their own GPS, folder and event like the media root."""
    listed = [Path(p.strip()) for p in os.environ.get("STUDIO_EXTRA_SOURCES", "").split(";") if p.strip()]
    return listed + [DATA / "imports"] + [Path(r["path"]) for r in _registry() if r.get("mode") == "trusted"]


def held_imports() -> list[Path]:
    """Google Photos imports that are not (yet) vouched for: nobody said they were taken at the home place, or somebody
    said they were not (studio.gphotos.say_place). Google removes the location, so the person is the only one who knows."""
    base = DATA / "imports" / "google-photos"
    return [base / k for k, v in import_answers(base, DATA / "imports" / "google-photos-place.json").items() if v.get("answer") != "here"]


def import_answers(base: Path, file: Path) -> dict[str, dict]:
    """{import folder: {answer: ask | here | away, at, session}}. A file that is there but cannot be read trusts nothing:
    every import counts as not answered, and the person is asked again."""
    try:
        raw = json.loads(file.read_text(encoding="utf-8"))
        if isinstance(raw, dict):
            return {str(k): v for k, v in raw.items() if isinstance(v, dict)}
    except FileNotFoundError:
        return {}
    except (OSError, ValueError):
        pass
    return {d.name: {"answer": "ask"} for d in base.iterdir() if d.is_dir()} if base.is_dir() else {}


def held(path: Path | str) -> bool:
    low = str(path).lower()
    return any(low.startswith(str(root).lower() + os.sep) for root in held_imports())


def trusted_folder(path: Path) -> bool:
    low = str(path).lower()

    def under(roots: list[Path]) -> bool:
        return any(low.startswith(str(root).lower().rstrip("\\/") + os.sep) for root in roots)

    return under(trusted_roots()) and not held(path)


# ffmpeg: the same rule as server/health.mjs resolveTool (the server, the System page and `npx lazycow doctor`).
# The oldest ffmpeg the studio runs on: -fps_mode (studio.pick) arrived in 5.1, and sidechaincompress fed two audio
# formats (studio.sound ducking) negotiates them only since 5.0. A 2021 build fails both.
MIN_FFMPEG = (5, 1)
# libavcodec (major, minor) of each release -> (ffmpeg major, minor), for git builds that print no release number.
_LAVC = [((62, 11), (8, 0)), ((61, 19), (7, 1)), ((61, 3), (7, 0)), ((60, 31), (6, 1)), ((60, 3), (6, 0)),
         ((59, 37), (5, 1)), ((59, 18), (5, 0)), ((58, 134), (4, 4)), ((58, 91), (4, 3)), ((58, 54), (4, 2)),
         ((58, 35), (4, 1)), ((58, 18), (4, 0))]


class FfmpegTooOld(FileNotFoundError):
    """The ffmpeg the studio would use is older than MIN_FFMPEG. A FileNotFoundError, so code that already copes
    with a missing ffmpeg copes with this one the same way, and says why."""


def parse_ffmpeg_version(text: str) -> tuple[int, int, str] | None:
    """(major, minor, text) from `ffmpeg -version` output, or None. Git builds ("2021-06-23-git-…", "N-1234-g…")
    are read from their libavcodec line."""
    import re

    head = re.search(r"\bff(?:mpeg|probe) version\s+(\S+)", text or "", re.I)
    rel = re.match(r"n?(\d{1,2})\.(\d+)(?:\.(\d+))?", head.group(1)) if head else None
    if rel:
        label = f"{rel.group(1)}.{rel.group(2)}" + (f".{rel.group(3)}" if rel.group(3) else "")
        return int(rel.group(1)), int(rel.group(2)), label
    lavc = re.search(r"libavcodec\s+(\d+)\.\s*(\d+)\.", text or "")
    if not lavc:
        return None
    have = (int(lavc.group(1)), int(lavc.group(2)))
    if have[0] > _LAVC[0][0][0]:
        return have[0] - 54, 0, f"{have[0] - 54}.x (git build)"
    for lav, (major, minor) in _LAVC:
        if have >= lav:
            return major, minor, f"{major}.{minor} (git build)"
    return 3, 0, "older than 4.0 (git build)"


def resolve_tool(name: str, env: dict | None = None, tools: Path | str | None = None, windows: bool | None = None,
                 exists=None, which=None, run=None, minimum: tuple[int, int] = MIN_FFMPEG) -> dict:
    """Where ffmpeg or ffprobe is. 1. STUDIO_FFMPEG / STUDIO_FFPROBE; 2. the tools folder (STUDIO_TOOLS, else
    <data>/bin), .exe on Windows; 3. PATH. One older than MIN_FFMPEG comes back `too_old`, wherever it is; an unreadable
    version counts as old only on PATH (in the first two a person put it there).
    Everything that touches the machine is injectable, so the tests need no ffmpeg."""
    import shutil
    import subprocess

    env = os.environ if env is None else env
    tools = TOOLS if tools is None else Path(tools)
    windows = (os.name == "nt") if windows is None else windows
    exists = exists or (lambda p: Path(p).is_file())
    which = which or shutil.which

    def version_of(path: str) -> str | None:
        try:
            return subprocess.run([path, "-version"], capture_output=True, text=True, timeout=8).stdout or ""
        except subprocess.TimeoutExpired:
            return None  # it is there; the computer is too busy to answer, which says nothing about its age
        except (OSError, subprocess.SubprocessError):
            return ""

    run = run or version_of
    exe = f"{name}.exe" if windows else name
    out = {"name": name, "path": None, "source": None, "version": None, "too_old": False, "tools": str(tools)}
    chosen = str(env.get(f"STUDIO_{name.upper()}", "") or "").strip()
    local = str(tools / exe)
    for path, source in ((chosen, "env"), (local, "tools")):
        if path and (source == "env" or exists(path)):
            parsed = parse_ffmpeg_version(run(path) or "")
            return {**out, "path": path, "source": source, "version": parsed[2] if parsed else None,
                    "too_old": bool(parsed) and parsed[:2] < tuple(minimum)}
    found = which(exe) or which(name)
    if not found:
        return out
    said = run(found)
    parsed = parse_ffmpeg_version(said or "")
    too_old = said is not None and (parsed is None or parsed[:2] < tuple(minimum))
    return {**out, "path": found, "source": "path", "version": parsed[2] if parsed else None, "too_old": too_old}


_WHERE = {"env": "set in STUDIO_{}", "tools": "in the studio's tools folder", "path": "on PATH"}
_PATH_CHECKED: dict[tuple[str, float], dict] = {}


def _tool(name: str) -> Path:
    # `-version` runs once per file (cached by path and mtime); after that a call costs one stat.
    first = resolve_tool(name, run=lambda _p: "")
    if not first["path"]:
        return Path(name)  # nothing anywhere: the call fails with "not found", as it always did
    try:
        key = (first["path"], os.stat(first["path"]).st_mtime)
    except OSError:
        key = (first["path"], 0.0)
    if key not in _PATH_CHECKED:
        _PATH_CHECKED[key] = resolve_tool(name)
    r = _PATH_CHECKED[key]
    if r["too_old"]:
        raise FfmpegTooOld(
            f"The {name} {_WHERE[r['source']].format(name.upper())} ({r['path']}, version {r['version'] or 'unknown'}) is older than "
            f"{MIN_FFMPEG[0]}.{MIN_FFMPEG[1]}, which the studio needs (-fps_mode, sidechaincompress), so it is not used. "
            + _tool_fix(r["tools"]))
    return Path(r["path"])


def _tool_fix(tools: str) -> str:
    import sys

    if sys.platform == "win32":
        return f'Run the setup again (double-click "Start Lazycow"): it downloads a current ffmpeg into {tools}. Or set STUDIO_FFMPEG and STUDIO_FFPROBE.'
    if sys.platform == "darwin":
        return f"Install a current one (brew install ffmpeg), or run the setup again: it downloads ffmpeg into {tools}."
    return f"Install ffmpeg {MIN_FFMPEG[0]}.{MIN_FFMPEG[1]} or newer from your distribution, or put a static build in {tools}."


def on_network(path: object) -> bool:
    """A folder or file on another computer (\\\\host\\share, //host/share, \\??\\UNC\\host, also after /./). Only looking at one makes Windows sign in
    there with the owner's account, so a path somebody sent is refused before it is opened (server/trust.mjs onNetwork)."""
    return bool(re.match(r"\s*[\\/](?:\.*[\\/]|\?\?[\\/])", str(path or "")))


def write_private(path: Path, text: str) -> None:
    """A file with a key in it: on macOS and Linux only the owner may read it, also when it was there before."""
    path.parent.mkdir(parents=True, exist_ok=True)
    if os.name == "nt":
        path.write_text(text, encoding="utf-8")
        return
    path = Path(os.path.realpath(path))
    part = path.with_name(path.name + ".part")
    try:
        part.unlink(missing_ok=True)
        with os.fdopen(os.open(part, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as f:
            f.write(text)
        os.replace(part, path)  # complete, or not at all: the old settings stay until the new ones are written
    except OSError:  # a file mounted by itself (Docker), or in a folder that takes no new file: only written
        path.write_text(text, encoding="utf-8")
        for tidy in (lambda: part.unlink(missing_ok=True), lambda: path.chmod(0o600)):
            try:
                tidy()
            except OSError:
                pass  # a disk without permissions (FAT, some network mounts)


def write_whole(path: Path, text: str) -> None:
    """Replace a file the studio cannot make again in one step: after a power cut it is the old one or the new one, never half
    of one. A JSON file that does not read is copied beside itself first (themes.json.damaged-20270101-210000): what is saved now was
    made without it, and a person may still mend it."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if path.suffix == ".json" and path.is_file():
        was = path.read_bytes()
        try:
            json.loads(was.decode("utf-8-sig"))
        except ValueError:
            if was.strip():
                path.with_name(f"{path.name}.damaged-{time.strftime('%Y%m%d-%H%M%S')}").write_bytes(was)
    part = path.with_name(f"{path.name}.{os.getpid()}-{threading.get_ident()}.part")
    try:
        with part.open("w", encoding="utf-8") as f:
            f.write(text)
            f.flush()
            os.fsync(f.fileno())
        for last in (False,) * 24 + (True,):  # Windows refuses it for the moment another program reads the old one
            try:
                os.replace(part, path)
                return
            except PermissionError:
                if last:
                    raise
                time.sleep(0.02)
    finally:
        part.unlink(missing_ok=True)


def ffmpeg_bin() -> Path:
    """The studio's ffmpeg: STUDIO_FFMPEG, else the tools folder, else a new enough one on PATH (FfmpegTooOld if not)."""
    return _tool("ffmpeg")


def ffprobe_bin() -> Path:
    """The studio's ffprobe, by the same rule as ffmpeg_bin."""
    return _tool("ffprobe")


def computer_keys_ok() -> bool:
    """May the studio use an API key it finds in this computer's environment? Such a key was usually set for another program,
    and using it costs money and sends pictures out, so only after a yes: STUDIO_COMPUTER_KEYS=1 (Settings › AI keys saves it).
    On a server (STUDIO_HOST or STUDIO_ALLOWED_HOSTS) the environment is the studio's own, so there it is a yes unless it says no."""
    own = own_dir()
    for p in (own / ".env", own / ".env.local"):
        said = _parse_env(p).get("STUDIO_COMPUTER_KEYS", "").strip()
        if said:
            break
    else:
        said = os.environ.get("STUDIO_COMPUTER_KEYS", "").strip()
    return said.lower() in ("1", "on", "true", "yes") if said else (os.environ.get("STUDIO_HOST", "").strip() not in ("", "127.0.0.1", "localhost", "::1")
                                                                          or bool(os.environ.get("STUDIO_ALLOWED_HOSTS", "").strip()))


def computer_key(name: str) -> str:
    """A key from this computer's environment, or "" while nobody said the studio may use it."""
    return os.environ.get(name, "").strip() if computer_keys_ok() else ""


def load_env() -> None:
    """The day's budget and the gap question, from the studio's .env, then the website's."""
    website = _parse_env(WEBSITE_ENV)
    studio = _parse_env(own_dir() / ".env")
    for key, value in {**website, **studio}.items():
        if key in ("STUDIO_DAILY_USD_BUDGET", "STUDIO_GAP_CONFIRM"):
            os.environ.setdefault(key, value)


def openrouter_key() -> str:
    """The key the old paid tagging (and research post angles) use. The AI reviewer's key, saved from
    Settings as OPENROUTER_API_KEY_PARKED (studio.ai), is used here only when the owner switches
    STUDIO_PAID_TAGGING=on: saving a reviewer key never turns paid tagging on by itself."""
    load_env()
    own = own_dir()
    key = next((v for v in (_parse_env(p).get("OPENROUTER_API_KEY", "").strip() for p in (own / ".env", own / ".env.local", WEBSITE_ENV)) if v), "") or computer_key("OPENROUTER_API_KEY")
    if not key and os.environ.get("STUDIO_PAID_TAGGING", "").strip().lower() in ("1", "on", "true", "yes"):
        key = _parse_env(own_dir() / ".env").get("OPENROUTER_API_KEY_PARKED", "")
    return key


def daily_budget() -> float:
    load_env()
    try:
        return float(os.environ.get("STUDIO_DAILY_USD_BUDGET", "2"))
    except ValueError:
        return 2.0


def own_llm(vision: bool = False) -> dict | None:
    """Your own model server instead of OpenRouter: anything that speaks the OpenAI chat API (Ollama, LM Studio, vLLM,
    llama.cpp server). Set in .env:
      STUDIO_LLM_BASE_URL      e.g. http://127.0.0.1:11434/v1 (Ollama) or http://127.0.0.1:1234/v1 (LM Studio)
      STUDIO_LLM_MODEL         the model for writing jobs, e.g. qwen2.5:7b-instruct
      STUDIO_LLM_VISION_MODEL  optional: a model that reads pictures, e.g. qwen2.5vl:7b (long-video titles, chapters)
      STUDIO_LLM_API_KEY       optional: only if your server asks for one
    Returns {url, model, key} or None (not set; for vision, no vision model). Calls to it cost nothing in the ledger.
    The .env file is read fresh and wins (Settings › AI saves there while the studio runs), like ai._env."""
    fresh = _llm_file()
    get = lambda name: (fresh[name] if name in fresh else os.environ.get(name, "")).strip()  # noqa: E731
    base = get("STUDIO_LLM_BASE_URL").rstrip("/")
    model = get("STUDIO_LLM_VISION_MODEL" if vision else "STUDIO_LLM_MODEL")
    if not base or not model or not base.startswith(("http://", "https://")):
        return None
    return {"url": base + "/chat/completions", "model": model, "key": get("STUDIO_LLM_API_KEY")}


def _llm_file() -> dict:
    """The STUDIO_LLM_* lines of .env as they are now; a name that is absent falls back to the environment."""
    out = {}
    for path in (own_dir() / ".env", own_dir() / ".env.local"):
        out.update({k: v for k, v in _parse_env(path).items() if k.startswith("STUDIO_LLM_")})
    return out


def ensure_dirs() -> None:
    for name in ("bin", "proxies", "mezz", "renders", "keyframes", "catalog", "review", "masks", "upscaled"):
        (DATA / name).mkdir(parents=True, exist_ok=True)
    (own_dir() / "public" / "mezz").mkdir(parents=True, exist_ok=True)
    (own_dir() / "public" / "stills").mkdir(parents=True, exist_ok=True)
