"""
FILE: py/studio/bundle.py
PURPOSE: What a project holds, as one file: to keep, to hand to someone, or to put into another project of this studio.
OVERVIEW: pack() writes this project's settings, reel plans, words, app videos and explainers into a zip. look() reads who
          a zip is from and what is in it. unpack() adds a zip's content to this project: nothing here is replaced, a name
          that is taken gets a number, and what is already here is not added twice. remove() takes an app out of this
          project after it was unpacked in another. Moving, merging and importing are these four, each run in the project
          it is about (server/routes/projects.mjs runs them).
DEPENDENCIES: studio.config, studio.product (kits), studio.mushi_link (an app's key, inside one computer only)
USAGE: python -m studio.bundle pack | look | unpack | remove, the request as JSON on stdin.
NOTES: Never in the file: keys, sign-ins, footage, posts and bookings. Paths of this computer are left out. A zip may come
       from someone else: every name and every kind of file is checked before it is written.
"""
from __future__ import annotations

import hashlib
import json
import os
import re
import shutil
import sqlite3
import sys
import tempfile
import zipfile
from pathlib import Path, PurePosixPath

from studio.config import DATA, PROJECTS, SOURCE, extra_sources, on_network
from studio.product import HOME, KitError, _had, kits

FORMAT = "lazycow-project"
SLUG = re.compile(r"[a-z0-9][a-z0-9-]{0,79}")
FILE = re.compile(r"[A-Za-z0-9][A-Za-z0-9._~-]{0,120}")
FONTS = {".woff2": b"wOF2", ".woff": b"wOFF", ".ttf": b"\0\1\0\0", ".otf": b"OTTO"}  # the brand font of a release kit
KINDS = {".json", ".mp4", ".png", ".jpg", ".wav", *FONTS}
SKIP = re.compile(r"(\.raw\.log|\.log|-props\.json|-encoding\.json)$|^raw_|\.part")
PARTS = ("files", "voice", "renders", "versions")
MAX_BYTES, MAX_FILES, MAX_JSON = 6 * 1024**3, 20_000, 20 * 1024 * 1024
HERE = "{data}"  # stands for the data folder of whichever project a file is in


def _read(path: Path) -> object:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _write(path: Path, value: object) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".part")
    tmp.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, path)


def _each(value: object, fn) -> object:
    """The same JSON with every string passed through fn."""
    if isinstance(value, dict):
        return {k: _each(v, fn) for k, v in value.items()}
    if isinstance(value, list):
        return [_each(v, fn) for v in value]
    return fn(value) if isinstance(value, str) else value


def _portable(text: str) -> str:
    """A path of this computer, without this computer: a place in the data folder stays one, any other keeps its name."""
    if not re.match(r"[A-Za-z]:[\\/]|/(?!/)[^\s]+/|\\\\", text) or "\n" in text:
        return text
    try:
        return f"{HERE}/{Path(text).relative_to(DATA).as_posix()}"
    except ValueError:
        return re.split(r"[\\/]", text)[-1]


def _beside(text: str, home: Path) -> str:
    """A video that was made in another folder and moved here: its own files are the ones beside it."""
    name = re.split(r"[\\/]", text)[-1]
    return str(home / name) if FILE.fullmatch(name) and Path(name).suffix in KINDS and (home / name).is_file() else text


def _local(text: str) -> str:
    """{data}/… is a place in this project's data folder. What would leave it (another root, a drive, a way up) keeps its
    last name only."""
    if not text.startswith(HERE + "/"):
        return text
    parts = text[len(HERE) + 1:].replace("\\", "/").split("/")
    return str(DATA.joinpath(*parts)) if all(p not in ("", ".", "..") and ":" not in p for p in parts) else parts[-1]


def _tame(text: str, words: bool = False) -> str:
    """A path in a file from someone else never leaves the project: a drive, a rooted path, another computer
    (\\\\host\\share: only looking at it signs in there) or a way up keeps its last name only. words: this file also
    holds what people wrote (an app's own texts), and "/r/cats is our home" is no path."""
    parts = re.split(r"[\\/]", text)
    last = parts[-1] if parts[-1].strip(" .") else ""  # "a/.." ends on a way up itself
    if on_network(text):
        return last
    if "\n" in text:  # what people wrote; no path holds one
        return text
    drive = re.match(r"\s*[A-Za-z]:[\\/]", text)
    way_up = any(p.strip() == ".." for p in parts)  # Windows drops the spaces around it
    file = re.match(r"\s*[\\/].*\.\w{2,5}$", text)
    rooted = re.match(r"\s*[\\/][^\\/]+[\\/]" if not words else r"/\S+/\S*$", text) or text.startswith("\\") and not re.search(r"\s", text)
    return last if drive or way_up or file or rooted else text


def _reels() -> dict[str, dict]:
    out = {f.stem: r for f in sorted(PROJECTS.glob("*.json")) if SLUG.fullmatch(f.stem) and isinstance(r := _read(f), dict)}
    return {slug: r for slug, r in out.items() if r.get("slug") == slug}


def _shows(reel: dict) -> set[str]:
    """The apps whose screens an explainer shows."""
    return set(re.findall(r'"app:([a-z0-9-]+)/', json.dumps(reel)))


def _words() -> Path:
    from studio.wording import WORDS

    return WORDS


def _files(folder: Path) -> list[Path]:
    return [f for f in sorted(folder.iterdir()) if f.is_file() and f.suffix.lower() in KINDS and FILE.fullmatch(f.name) and not SKIP.search(f.name)] if folder.is_dir() else []


def _unpacked(home: Path) -> list[str]:
    """What an app's folder holds that a zip does not take: a move would lose it."""
    taken = {home / "kit.json", *(f for part in PARTS for f in _files(home / part))}
    return sorted(f.relative_to(home).as_posix() for f in home.rglob("*") if f.is_file() and f not in taken and not SKIP.search(f.name) and not f.name.startswith(".") and f.name.lower() not in ("desktop.ini", "thumbs.db"))


def pack(req: dict) -> dict:
    """{out, name, color, tz, videos, app, near}: the whole project, or one app and the explainers that show it. near: for
    another project on this computer, so footage keeps its full path and an app stays connected to Mushi."""
    out, only, near, movies = Path(req["out"]), str(req.get("app") or ""), req.get("near") is True, req.get("videos") is not False
    mine = [k for k in kits() if not only or k["name"] == only]
    if only and not mine:
        raise KitError("That app is not in this project.", "not_found", 404)
    if req.get("leaves") is True and (lost := [f for k in mine for f in _unpacked(HOME / k["name"])]):
        raise KitError(f"This app has a file that cannot be moved ({lost[0]}), so nothing was changed. Copy the app instead.", "not_all", 409)
    reels = {s: r for s, r in _reels().items() if not only or (r.get("kind") == "explainer" and only in _shows(r))}
    roots = [p for p in dict.fromkeys([SOURCE, *extra_sources()]) if p.is_dir() and any(p.iterdir())] if near and not only else []
    head = {"format": FORMAT, "version": 1, "studio": "Lazycow Studio", "name": req.get("name") or "Project", "color": req.get("color"), "tz": req.get("tz"),
            "reels": [_plan(r, near) for r in reels.values()], "apps": [k["name"] for k in mine], "note": "Footage, sign-ins and keys are not in this file."}
    if not only:
        head |= {"networks": _read(DATA / "networks.json"), "profiles": _read(DATA / "profiles.json"), "words": _read(_words()) or {"lines": []}}
    out.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(out, "w", zipfile.ZIP_STORED) as z:
        def put(name: str, value: object) -> None:
            z.writestr(name, json.dumps(value, ensure_ascii=False, indent=1), zipfile.ZIP_DEFLATED)

        put("project.json", head)
        for k in mine:
            home, kit = HOME / k["name"], {**k, "source": {**(k.get("source") or {}), "from": _link(k)}}
            if not near:
                kit.pop("mushi", None)
            put(f"apps/{k['name']}/kit.json", kit)
            for part in PARTS if movies else PARTS[:2]:
                for f in _files(home / part):
                    if f.suffix == ".json":
                        put(f"apps/{k['name']}/{part}/{f.name}", _each(_read(f), _portable))
                    else:
                        z.write(f, f"apps/{k['name']}/{part}/{f.name}")
        for slug, r in reels.items():
            for f in _files(DATA / "renders" / f"story-{slug}") if movies and r.get("kind") == "explainer" else []:
                if f.suffix == ".json":
                    put(f"explainers/{slug}/{f.name}", _each(_read(f), lambda s, home=f.parent: _portable(_beside(s, home))))
                else:
                    z.write(f, f"explainers/{slug}/{f.name}")
    return {"file": str(out), "bytes": out.stat().st_size, "apps": len(mine), "reels": len(reels), "footage": [str(p) for p in roots],
            "keys": _keys(mine) if near else {}}


def _link(kit: dict) -> str:
    said = str((kit.get("source") or {}).get("from") or "")
    return said if said.startswith("https://") else ""


def _plan(reel: dict, near: bool) -> dict:
    """A reel's plan without its assembly trace (it names this computer's folders)."""
    reel = {k: v for k, v in reel.items() if k != "trace"}
    if not near:
        return reel
    shots = [{**s, "src": str(SOURCE / s["src"])} if isinstance(s, dict) and isinstance(s.get("src"), str) and not re.match(r"\\\\|//", s["src"]) and (SOURCE / s["src"]).is_file() else s for s in reel.get("shots") or []]
    return {**reel, "shots": shots}


def _keys(mine: list[dict]) -> dict:
    from studio.mushi_link import _key

    out = {}
    for project in {k["mushi"]["project"] for k in mine if k.get("mushi")}:
        try:
            out[project] = _key(project)
        except KitError:
            continue  # the app arrives without a connection and asks for a new code
    return out


def _names(z: zipfile.ZipFile) -> list[zipfile.ZipInfo]:
    """Every file in the zip that has a place here; the rest is refused or left out before anything is written."""
    all_ = [i for i in z.infolist() if not i.is_dir()]
    if len(all_) > MAX_FILES or sum(i.file_size for i in all_) > MAX_BYTES:
        raise KitError("That file is too large to be a project.", "too_big", 413)
    good = []
    for i in all_:
        p = i.filename.split("/")
        ok = (len(p) == 3 and p[0] == "apps" and p[2] == "kit.json") or (len(p) == 4 and p[0] == "apps" and p[2] in PARTS) or (len(p) == 3 and p[0] == "explainers")
        if ok and SLUG.fullmatch(p[1]) and FILE.fullmatch(p[-1]) and Path(p[-1]).suffix.lower() in KINDS and not SKIP.search(p[-1]) and (Path(p[-1]).suffix != ".json" or i.file_size <= MAX_JSON):
            good.append(i)
    return good


def _head(z: zipfile.ZipFile) -> dict:
    try:
        info = z.getinfo("project.json")
        got = json.loads(z.read(info)) if info.file_size <= 4 * MAX_JSON else None
    except (KeyError, ValueError):
        got = None
    if not isinstance(got, dict) or got.get("format") != FORMAT or got.get("version") != 1:
        raise KitError("That is not a Lazycow project file.", "bad_file")
    return got


def _open(path: str) -> zipfile.ZipFile:
    try:
        return zipfile.ZipFile(path)
    except (OSError, zipfile.BadZipFile):
        raise KitError("That is not a Lazycow project file.", "bad_file") from None


def look(req: dict) -> dict:
    """{file}: the settings, words and plans in a zip (the shape POST /api/workspaces/import takes)."""
    with _open(req["file"]) as z:
        return _head(z)


SIGN = {".mp4": lambda b: b[4:8] == b"ftyp", ".png": lambda b: b.startswith(b"\x89PNG"), ".jpg": lambda b: b.startswith(b"\xff\xd8\xff"), ".wav": lambda b: b[:4] == b"RIFF",
        **{kind: (lambda b, sign=sign: b[:4] == sign) for kind, sign in FONTS.items()}}


def _take(z: zipfile.ZipFile, info: zipfile.ZipInfo, to: Path) -> None:
    """One file out of the zip, when it is what its name says."""
    to.parent.mkdir(parents=True, exist_ok=True)
    if to.suffix == ".json":
        try:
            said = json.loads(z.read(info))
            refused = to.name == "kit.json" and not _kit_ok(said)  # it stays as it is, so that unpack leaves the app out
            if to.name == "manifest.json" and not _record_ok(said):
                said = {}  # the video plays without it; an odd one would stop the list of reels
            _write(to, said if refused else _each(said, lambda s: _local(_tame(s, to.name == "kit.json"))))
        except ValueError:
            raise KitError(f"{info.filename} in that file is damaged.", "bad_file") from None
        return
    try:
        with z.open(info) as a, to.open("wb") as b:
            first = a.read(16)
            if not SIGN[to.suffix.lower()](first):
                raise KitError(f"{info.filename} in that file is not what its name says.", "bad_file")
            b.write(first)
            shutil.copyfileobj(a, b, 1 << 20)
    except zipfile.BadZipFile:
        raise KitError(f"{info.filename} in that file is damaged.", "bad_file") from None


def _free(name: str, taken) -> str:
    base, n, out = re.sub(r"-\d+$", "", name)[:36] or "app", 2, name
    while taken(out):
        out, n = f"{base}-{n}", n + 1
    return out


def _print(folder: Path) -> str:
    """What an app is made of, to know the same one again: its pictures and recordings, not its videos."""
    h = hashlib.sha256()
    for f in _files(folder / "files"):
        if f.suffix != ".json":
            h.update(f.name.encode() + hashlib.sha256(f.read_bytes()).digest())
    return h.hexdigest()


def _same(f: Path, g: Path) -> bool:
    if f.suffix == ".json":  # under another name an app's records name that app, its own files and its own folder
        a, b = ({k: v for k, v in x.items() if k not in ("kit", "id", "file")} if isinstance(x, dict) else x for x in (_each(_read(p), _portable) for p in (f, g)))
        return g.is_file() and a == b
    return g.is_file() and f.stat().st_size == g.stat().st_size and hashlib.sha256(f.read_bytes()).digest() == hashlib.sha256(g.read_bytes()).digest()


def _holds(mine: Path, part: Path) -> bool:
    """The app here has all of the one that comes in: its settings, pictures, voice, videos and kept versions. Two copies
    of an app that were worked on apart are not the same, and a move takes the original away."""
    a, b = ({k: v for k, v in _had(x).items() if k not in ("name", "mushi", "source")} for x in (mine, part))
    return a == b and all(_same(f, mine / f.relative_to(part)) for f in part.rglob("*") if f.is_file() and f.name != "kit.json")


def _record_ok(said: object) -> bool:
    """A finished video's record, in the shape the studio writes."""
    return isinstance(said, dict) and all(isinstance(said[k], dict) for k in ("outputs", "stats", "audio", "explainer") if said.get(k) is not None) \
        and all(isinstance(said[k], list) and all(isinstance(x, dict) for x in said[k]) for k in ("shots", "beats", "channels") if said.get(k) is not None)


def _kit_ok(kit: object) -> bool:
    """A kit from a zip names plain files only, and has the parts the studio reads."""
    names = []

    def walk(v: object, key: str = "") -> None:
        if isinstance(v, dict):
            for k, x in v.items():
                walk(x, "" if key == "voice" and k == "id" else k)  # a voice's name ("phonon:everly") is no file
        elif isinstance(v, list):
            for x in v:
                walk(x, key)
        elif key in ("file", "thumb", "id") and isinstance(v, str):
            names.append(v)

    walk({k: v for k, v in kit.items() if k != "mushi"} if isinstance(kit, dict) else {})
    if not (isinstance(kit, dict) and isinstance(kit.get("app"), dict) and kit["app"].get("name") and isinstance(kit["app"]["name"], str)
            and all(FILE.fullmatch(n) for n in names) and all(isinstance(kit.get(k), list) for k in ("screens", "recordings"))
            and all(isinstance(kit.get(k) or {}, dict) for k in ("brand", "release", "source", "labels", "film"))):
        return False

    def picture(v: object) -> bool:
        return isinstance(v, dict) and isinstance(v.get("file"), str) and isinstance(v.get("thumb", ""), str)

    return all(isinstance(s, dict) and isinstance(s.get("id"), str) and all(picture(s[k]) for k in ("after", "before") if s.get(k)) for s in kit["screens"]) \
        and all(isinstance(r, dict) and picture(r.get("file")) for r in kit["recordings"])


def unpack(req: dict) -> dict:
    """{file, plans, keys, footage}: a zip's apps and explainers into this project. plans: True, its reel plans, words and
    footage folders too (a merge); "kept", no plan at all (an import has written the ones it lets in already)."""
    from studio.mushi_link import keep_key

    merge = req.get("plans") is True
    done = {"apps": [], "explainers": 0, "reels": 0, "words": 0, "same": 0, "skipped": 0}
    HOME.mkdir(parents=True, exist_ok=True)
    keys = {k: v for k, v in (req.get("keys") or {}).items() if re.fullmatch(r"[0-9a-f-]{36}", str(k)) and isinstance(v, str)}
    with _open(req["file"]) as z, tempfile.TemporaryDirectory(prefix=".in-", dir=HOME) as tmp:
        head, good = _head(z), _names(z)
        renamed: dict[str, str] = {}
        mine: dict[str, list[str]] = {}
        for k in kits():
            mine.setdefault(_print(HOME / k["name"]), []).append(k["name"])
        for name in dict.fromkeys(i.filename.split("/")[1] for i in good if i.filename.startswith("apps/")):
            part = Path(tmp) / name
            for i in good:
                if i.filename.startswith(f"apps/{name}/"):
                    _take(z, i, part / PurePosixPath(i.filename).relative_to(f"apps/{name}"))
            kit = _read(part / "kit.json")
            if not _kit_ok(kit):
                done["skipped"] += 1
                continue
            if same := next((n for n in mine.get(_print(part), []) if _holds(HOME / n, part)), None):
                renamed[name] = same
                done["same"] += 1
                link, had = kit.get("mushi"), _had(HOME / same)
                if link and link.get("project") in keys and not had.get("mushi"):
                    keep_key(link["project"], keys[link["project"]])
                    _write(HOME / same / "kit.json", {**had, "mushi": link})
                continue
            new = _free(name, lambda n: (HOME / n).exists())
            renamed[name], kit["name"] = new, new
            link = kit.get("mushi")
            if link and link.get("project") in keys:
                keep_key(link["project"], keys[link["project"]])
            else:
                kit.pop("mushi", None)
            _write(part / "kit.json", kit)
            for f in [*(part / "renders").glob("*.json"), *(part / "versions").glob("*.json")]:
                about = _read(f)
                if isinstance(about, dict):
                    pid = str(about.get("preset") or f.stem)
                    _write(f, {**about, "kit": new, **({"id": f"pv-{new}--{pid}"} if "id" in about else {}), **({"file": str(HOME / new / f.parent.name / f"{f.stem}.mp4")} if "file" in about else {})})
            os.replace(part, HOME / new)
            done["apps"].append({"name": new, "app": kit["app"]["name"]})
        here = _reels()
        for r in head.get("reels") or []:
            if not isinstance(r, dict) or not SLUG.fullmatch(str(r.get("slug") or "")):
                done["skipped"] += 1
                continue
            explainer = r.get("kind") == "explainer"
            old = r["slug"]
            if (not explainer and not merge) or (req.get("plans") == "kept" and old not in here):
                continue
            if req.get("plans") == "kept":  # an import: the server wrote the plan already, checked (plainReel in trust.mjs)
                r = here[old]
            r = json.loads(re.sub(r'"app:([a-z0-9-]+)/', lambda m: f'"app:{renamed.get(m[1], m[1])}/', json.dumps(r)))
            if same := next((s for s, x in here.items() if _same_plan(r, x)), None):
                slug = same
                done["same"] += merge
            else:
                slug = _free(old, lambda s: s in here)
                here[slug] = {**r, "slug": slug}
                _write(PROJECTS / f"{slug}.json", here[slug])
                done["explainers" if explainer else "reels"] += 1
            to = DATA / "renders" / f"story-{slug}"
            if explainer and not to.exists():
                for i in good:
                    if i.filename.startswith(f"explainers/{old}/"):
                        name = i.filename.split("/")[-1]
                        _take(z, i, f := to / (slug + name[len(old):] if name.startswith(f"{old}_") else name))
                        if slug != old and f.suffix == ".json":  # its records name its folder and its video
                            _write(f, _each(_read(f), lambda s: s.replace(f"story-{old}", f"story-{slug}").replace(f"{old}_", f"{slug}_")))
        if merge:
            done["words"] = _add_words((head.get("words") or {}).get("lines") if isinstance(head.get("words"), dict) else None)
            done["footage"] = _add_footage(req.get("footage") or [])
    return done


def _same_plan(a: dict, b: dict) -> bool:
    if "explainer" in (a.get("kind"), b.get("kind")):  # all of it: a move takes the original away
        return all(b.get(k) == v for k, v in a.items() if k not in ("slug", "made"))
    keep = ("kind", "title_ja", "beats", "explainer")

    def core(r: dict) -> object:
        return [r.get(k) for k in keep], [Path(str(s.get("src") or "")).name for s in r.get("shots") or [] if isinstance(s, dict)]

    return core(a) == core(b)


def _add_words(lines: object) -> int:
    if not isinstance(lines, list) or not lines:
        return 0
    bank = _read(_words())
    bank = bank if isinstance(bank, dict) and isinstance(bank.get("lines"), list) else {"lines": []}

    def said(x: object) -> str:
        return str(x.get("ja") or x.get("en") or x.get("text") or "") if isinstance(x, dict) else ""

    have, ids, n = {said(x) for x in bank["lines"]}, {x.get("id") for x in bank["lines"] if isinstance(x, dict)}, 0
    for x in lines[:5000]:
        if said(x) and said(x) not in have:
            if x.get("id") in ids and x.get("id") is not None:
                x = {**x, "id": _free(str(x["id"]), lambda i: i in ids)}
            ids.add(x.get("id"))
            have.add(said(x))
            bank["lines"].append(x)
            n += 1
    if n:
        _write(_words(), bank)
    return n


def _add_footage(folders: list) -> list[str]:
    from studio import sources

    out, have = [], {str(p.resolve()).lower() for p in [SOURCE, *extra_sources()] if p.exists()}
    for f in folders:
        p = Path(str(f))
        if p.is_dir() and str(p.resolve()).lower() not in have:
            sources.add(str(p), "gps", p.parent.name if p.name in ("footage", "imports") else p.name)
            out.append(str(p))
    return out


def _posted(slug: str) -> bool:
    """Whether this project has a post of it, booked or sent. When that cannot be read, it is taken to have one."""
    from studio.db import catalog_path

    if not catalog_path().is_file():
        return False
    try:
        con = sqlite3.connect(f"{catalog_path().resolve().as_uri()}?mode=ro", uri=True, timeout=5)
        try:
            return con.execute("SELECT 1 FROM posts WHERE slug = ? LIMIT 1", (slug,)).fetchone() is not None
        finally:
            con.close()
    except sqlite3.Error as err:
        return "no such table" not in str(err)


def remove(req: dict) -> dict:
    """{app}: an app that now lives in another project leaves this one, with the explainers that show only it. One that
    was posted, or waits to be, stays: its post needs it."""
    from studio.mushi_link import _drop_key

    name = str(req.get("app") or "")
    if not SLUG.fullmatch(name) or not (HOME / name / "kit.json").is_file():
        raise KitError("That app is not in this project.", "not_found", 404)
    link, stayed = _had(HOME / name).get("mushi"), 0
    for slug, r in _reels().items():
        if r.get("kind") == "explainer" and _shows(r) == {name}:
            if _posted(slug):
                stayed += 1
                continue
            (PROJECTS / f"{slug}.json").unlink(missing_ok=True)
            shutil.rmtree(DATA / "renders" / f"story-{slug}", ignore_errors=True)
    gone = HOME / f".out-{name}"
    shutil.rmtree(gone, ignore_errors=True)
    os.replace(HOME / name, gone)  # at once out of the list; a file someone is watching is removed when it can be
    (gone / "kit.json").unlink(missing_ok=True)
    shutil.rmtree(gone, ignore_errors=True)
    if link:
        _drop_key(link["project"])
    return {"removed": name, "stayed": stayed}


ACTIONS = {"pack": pack, "look": look, "unpack": unpack, "remove": remove}


def main(argv: list[str] | None = None) -> int:
    action = (sys.argv[1:] if argv is None else argv)[0]
    try:
        out = {"ok": True, "data": ACTIONS[action](json.loads(sys.stdin.read() or "{}"))}
    except KitError as err:
        out = {"ok": False, "error": str(err), "code": err.code, "status": err.status}
    except OSError as err:
        out = {"ok": False, "error": f"A file could not be read or written: {err.strerror or err}", "code": "disk", "status": 500}
    sys.stdout.write("RESULT " + json.dumps(out, ensure_ascii=False) + "\n")
    return 0


if __name__ == "__main__":
    sys.exit(main())
