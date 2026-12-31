"""
FILE: py/studio/engines.py
PURPOSE: Which engine draws a reel's words and picture, chosen in Settings › General › Render engine (BL-242):
           remotion     the built-in looks (src/Story.tsx): every look, type kit, layer and end card. The default.
           hyperframes  the person's own HTML composition (HyperFrames, https://github.com/heygen-com/hyperframes):
                        the studio writes the reel's shots and lines into it, HyperFrames renders it. A starter
                        composition ships in engines/hyperframes/starter; a project can point to its own folder.
           both         Remotion makes the reel; HyperFrames makes a 9:16 copy beside it to compare
                        (raw_9x16_hyperframes.mp4 in the reel's render folder), never posted.
         Either way the rest is the same: sound levelled, music mixed, checks, a copy for every network.
         HyperFrames is not installed with the studio (about 420 MB with its browser): install() puts it in
         engines/hyperframes/node_modules, pinned, with its browser in the studio's data folder.
DEPENDENCIES: studio.remotion (_remotion, _link_dir), npm/npx, ffmpeg (HyperFrames uses the one on PATH)
NAMED EXPORTS: ENGINES, settings, save, status, install, scene_html, compose, render_story
"""
from __future__ import annotations

import html
import json
import os
import re
import shutil
import subprocess
from pathlib import Path

from studio.config import DATA, NO_PROGRAMS, ROOT, STORE, ffmpeg_bin

ENGINES = ("remotion", "hyperframes", "both")
ENGINE_DIR = ROOT / "engines" / "hyperframes"
STARTER = ENGINE_DIR / "starter"
SAVED = DATA / "render-engine.json"
MARK = "<!-- lazycow:scene -->"  # where the studio writes the reel into a composition's index.html
SIZES = {"9x16": (1080, 1920), "4x5": (1080, 1350), "16x9": (1920, 1080)}
FPS = 30


def settings() -> dict:
    """{engine, template}: template is the composition folder ("" = the starter)."""
    try:
        got = json.loads(SAVED.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        got = {}
    engine = got.get("engine") if got.get("engine") in ENGINES else "remotion"
    return {"engine": engine, "template": str(got.get("template") or "")}


def template_dir(cfg: dict | None = None) -> Path:
    t = (cfg or settings())["template"]
    return Path(t) if t else STARTER


def template_problem(folder: Path) -> str:
    """Why a folder cannot be a composition, or "" when it can: an index.html with the scene mark in it."""
    page = folder / "index.html"
    if not folder.is_dir():
        return f"There is no folder {folder}. Copy the starter design folder (engines/hyperframes/starter) and give the copy's folder."
    if not page.is_file():
        return f"{folder} is not a HyperFrames design: it has no index.html. Copy the starter design folder (engines/hyperframes/starter) and change the copy."
    if MARK not in page.read_text(encoding="utf-8", errors="replace"):
        return f"{page} has no {MARK} line, where the studio writes the reel's shots and lines. Put the line back, as in the starter design."
    return ""


def save(engine: str, template: str | None = None) -> dict:
    if engine not in ENGINES:
        raise ValueError(f"engine: one of {', '.join(ENGINES)}")
    cur = settings()
    tpl = cur["template"] if template is None else str(template).strip()
    if tpl:
        why = template_problem(Path(tpl))
        if why:
            raise ValueError(why)
    if engine != "remotion" and not installed():
        raise ValueError("HyperFrames is not installed yet: press Install HyperFrames first (about 420 MB).")
    SAVED.parent.mkdir(parents=True, exist_ok=True)
    SAVED.write_text(json.dumps({"engine": engine, "template": tpl}) + "\n", encoding="utf-8")
    return status()


def _bin() -> Path:
    return ENGINE_DIR / "node_modules" / "hyperframes" / "package.json"


def installed() -> str:
    """The installed HyperFrames version, or ""."""
    try:
        return str(json.loads(_bin().read_text(encoding="utf-8")).get("version") or "")
    except (OSError, ValueError):
        return ""


def status() -> dict:
    cfg = settings()
    folder = template_dir(cfg)
    return {**cfg, "engines": list(ENGINES), "hyperframes": {"offered": not STORE, "installed": installed(), "template": str(folder),
            "starter": folder == STARTER, "problem": template_problem(folder) if installed() else ""},
            "applies": "reels (explainers, long videos and product videos are drawn by Remotion)"}


def _env() -> dict:
    env = dict(os.environ)
    env["PATH"] = str(Path(ffmpeg_bin()).parent) + os.pathsep + env.get("PATH", "")
    env.update(HYPERFRAMES_CACHE_DIR=str(DATA / "engines" / "hyperframes-cache"), HYPERFRAMES_NO_TELEMETRY="1", DO_NOT_TRACK="1",
               HYPERFRAMES_NO_UPDATE_CHECK="1", HYPERFRAMES_SKIP_SKILLS="1", HYPERFRAMES_NO_AUTO_INSTALL="1")
    return env


def install(on_line=None) -> dict:
    """npm ci (exactly what its lock file names) the pinned HyperFrames and GSAP (engines/hyperframes/package.json), then its headless browser."""
    if STORE:
        raise RuntimeError(NO_PROGRAMS)
    npm, npx = shutil.which("npm") or "npm", shutil.which("npx") or "npx"
    for cmd in ([npm, "ci", "--no-audit", "--no-fund"], [npx, "hyperframes", "browser", "ensure"]):
        proc = subprocess.Popen(cmd, cwd=ENGINE_DIR, env=_env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                                encoding="utf-8", errors="replace")
        tail = []
        for line in proc.stdout:
            tail = (tail + [line.rstrip()])[-20:]
            if on_line:
                on_line(line.rstrip())
        if proc.wait(timeout=60 * 20) != 0:
            raise RuntimeError(f"{' '.join(Path(c).name for c in cmd[:3])} failed: " + " | ".join(tail[-4:]))
    return status()


def _t(x: float) -> str:
    return f"{max(0.0, float(x)):.3f}".rstrip("0").rstrip(".") or "0"


def scene_html(props: dict, aspect: str, sounds=lambda src: True) -> str:
    """The reel as HyperFrames markup: a root clip of the reel's length, each shot a timed <video> back to back (its own
    sound kept, as Remotion keeps the take; `sounds(src)` False for a shot with no sound track, which HyperFrames wants
    muted), each line a timed .lc-line with its Japanese and English.
    Paths are relative to the composition folder, where media/ links to the studio's public folder."""
    w, h = SIZES[aspect]
    shots = props["shots16x9" if aspect == "16x9" else "shots9x16"]
    total = sum(float(s["durationSec"]) for s in shots)
    out = [f'<div id="root" data-composition-id="main" data-start="0" data-duration="{_t(total)}" data-fps="{FPS}" '
           f'data-width="{w}" data-height="{h}" data-aspect="{aspect}">']
    t = 0.0
    for k, s in enumerate(shots):
        src = "media/" + str(s["src"]).replace("\\", "/").lstrip("/")
        out.append(f'  <div class="lc-shot" data-push="{float(s.get("push") or 0):g}" data-at="{_t(t)}" data-sec="{_t(s["durationSec"])}">'
                   f'<video id="shot{k}" class="clip" src="{html.escape(src, quote=True)}" data-start="{_t(t)}" data-duration="{_t(s["durationSec"])}" '
                   f'data-track-index="0" {'data-has-audio="true" data-volume="1"' if sounds(s["src"]) else "muted"} playsinline></video></div>')
        t += float(s["durationSec"])
    for k, b in enumerate(props.get("beats") or []):
        start, end = float(b.get("startSec") or 0), min(float(b.get("endSec") or 0), total)
        if end <= start:
            continue
        ja = html.escape(str(b.get("ja") or "")).replace("\n", "<br>")
        en = html.escape(str(b.get("en") or ""))
        kind = re.sub(r"[^a-z]", "", str(b.get("kind") or "line")) or "line"
        ask = (props.get("series") or {}).get("ask") if kind == "end" else None  # the question the reel ends on (studio.asking)
        if ask:
            ja, en = (html.escape(str(ask.get(x) or "")).replace("\n", "<br>") for x in ("ja", "en"))
        out.append(f'  <div id="line{k}" class="clip lc-line lc-{kind}" data-start="{_t(start)}" data-duration="{_t(end - start)}" data-track-index="1">'
                   f'<div class="lc-in"><div class="lc-ja" lang="ja">{ja}</div>' + (f'<div class="lc-en" lang="en">{en}</div>' if en else "")
                   + (f'<div class="lc-handle">{html.escape(str(props.get("handle") or ""))}</div>' if kind == "end" and props.get("handle") else "")
                   + "</div></div>")
    said = (props.get("series") or {}).get("answer")  # and the answer to an earlier one, over the shot that shows it
    if said:
        ja, en = html.escape(f"{said.get('ja', '')} {said.get('answerJa', '')}".replace("\n", "")), html.escape(f"{said.get('en', '')} {said.get('answerEn', '')}".strip())
        out.append(f'  <div id="answer" class="clip lc-line lc-answer" data-start="{_t(said["at"])}" data-duration="{_t(min(said["to"], total) - said["at"])}" data-track-index="2">'
                   f'<div class="lc-in"><div class="lc-ja" lang="ja">{ja}</div>' + (f'<div class="lc-en" lang="en">{en}</div>' if en else "") + "</div></div>")
    out.append("</div>")
    return "\n".join(out)


def compose(props_path: Path, aspect: str, work: Path, template: Path | None = None) -> Path:
    """A render folder for one size: the composition's files, index.html with the reel written in at the mark,
    media/ linked to the studio's public folder (the cut shots, the fonts) and gsap/ to the engine's GSAP."""
    from studio.remotion import _link_dir

    src = template or template_dir()
    why = template_problem(src)
    if why:
        raise RuntimeError(why)
    if work.exists():
        _drop_work(work)
    shutil.copytree(src, work, ignore=shutil.ignore_patterns("node_modules", "renders", ".git"))
    props = json.loads(Path(props_path).read_text(encoding="utf-8"))
    page = work / "index.html"
    from studio.remotion import _has_audio

    sounds = lambda src: _has_audio(ROOT / "public" / str(src))  # noqa: E731
    page.write_text(page.read_text(encoding="utf-8").replace(MARK, scene_html(props, aspect, sounds), 1), encoding="utf-8")
    # HyperFrames reads the shots from disk (a link is fine) but its page server does not serve through a link: what
    # the page itself loads (GSAP, fonts and pictures named in url(...) or src="media/...") is copied in.
    gsap = ENGINE_DIR / "node_modules" / "gsap" / "dist" / "gsap.min.js"
    if gsap.exists():
        (work / "gsap").mkdir(exist_ok=True)
        shutil.copy2(gsap, work / "gsap" / "gsap.min.js")
    text = page.read_text(encoding="utf-8")
    shots = {str(s["src"]).replace("\\", "/").lstrip("/") for k in ("shots9x16", "shots16x9") for s in props.get(k) or []}
    for rel in sorted(set(re.findall(r"""(?:url\(\s*["']?|src=["'])media/([^"')\s]+)""", text)) - shots):
        src_file = (ROOT / "public" / rel).resolve()
        if src_file.is_file() and (ROOT / "public").resolve() in src_file.parents:
            (work / "assets" / rel).parent.mkdir(parents=True, exist_ok=True)
            shutil.copy2(src_file, work / "assets" / rel)
            text = text.replace(f"media/{rel}", f"assets/{rel}")
    page.write_text(text, encoding="utf-8")
    if not (work / "media").exists():
        _link_dir(ROOT / "public", work / "media")  # the shots
    return work


def _drop_work(work: Path) -> None:
    """Remove a render folder: its media link first (never what it points to), then the copies."""
    link = work / "media"
    if link.is_symlink() or (hasattr(os.path, "isjunction") and os.path.isjunction(link)):
        os.unlink(link) if link.is_symlink() else os.rmdir(link)
    shutil.rmtree(work, ignore_errors=True)


def _hyperframes(props_path: Path, aspect: str, out: Path) -> bool:
    # The work folder lives in the temp folder and goes when the render ends: it links to the whole public folder,
    # and anything that copies a reel's render folder (a Drive copy) must never follow that link (remotion.public_dir).
    import tempfile

    work = Path(tempfile.mkdtemp(prefix="lazycow-hf-")) / aspect
    try:
        compose(props_path, aspect, work)
        return _run_render(work, aspect, out)
    finally:
        _drop_work(work)
        shutil.rmtree(work.parent, ignore_errors=True)


def _run_render(work: Path, aspect: str, out: Path) -> bool:
    npx = shutil.which("npx") or "npx"
    log = out.with_suffix(".log")
    proc = subprocess.Popen([npx, "--prefix", str(ENGINE_DIR), "hyperframes", "render", "--crf", "18", "--output", str(out)], cwd=work,
                            env=_env(), stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True, encoding="utf-8", errors="replace")
    try:
        with log.open("w", encoding="utf-8") as handle:
            for line in proc.stdout:
                handle.write(line)
                hit = re.search(r"(\d+)\s*/\s*(\d+)\s*frames", line)
                if hit:
                    print(f"PROGRESS {hit.group(1)}/{hit.group(2)} rendering with HyperFrames {aspect}", flush=True)
        code = proc.wait(timeout=60 * 45)
    except (subprocess.SubprocessError, OSError):
        proc.kill()
        return False
    return code == 0 and out.exists()


def render_story(aspect: str, props_path: Path, raw: Path, remotion=None, hyperframes=None) -> bool:
    """Draw one size of a reel with the chosen engine. "both": Remotion makes it, and at 9:16 HyperFrames makes a copy
    beside it (raw_9x16_hyperframes.mp4) to compare; a failed copy is logged, never fails the reel."""
    if remotion is None:
        from studio.remotion import _remotion

        remotion = lambda: _remotion(f"Story-{aspect}", props_path, raw)  # noqa: E731
    hyperframes = hyperframes or _hyperframes
    engine = settings()["engine"]
    if engine == "hyperframes":
        return hyperframes(props_path, aspect, raw)
    ok = remotion()
    if ok and engine == "both" and aspect == "9x16":
        side = raw.with_name(raw.stem + "_hyperframes.mp4")
        if not hyperframes(props_path, aspect, side):
            print(f"WARN the HyperFrames copy did not render; see {side.with_suffix('.log')}", flush=True)
    return ok


def main(argv: list[str]) -> int:
    """python -m studio.engines status|save, JSON {engine, template?} on stdin for save (server/review.mjs pyJson).
    Installing is a job: python -m studio engine install."""
    import sys

    action = argv[0] if argv else "status"
    req = json.loads(sys.stdin.read() or "{}") if action == "save" else {}
    try:
        if action not in ("status", "save"):
            raise ValueError(f"unknown action {action}")
        out = save(str(req.get("engine") or ""), req.get("template")) if action == "save" else status()
    except (ValueError, RuntimeError) as e:
        print(json.dumps({"error": str(e)}, ensure_ascii=False))
        return 1
    print(json.dumps(out, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    import sys

    raise SystemExit(main(sys.argv[1:]))
