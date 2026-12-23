"""
FILE: py/studio/mushi_link.py
PURPOSE: Finished app videos in the app's Mushi project, so the person (and their team) can watch them there.
OVERVIEW: Apps are connected all at once by a sign-in the person approves in Mushi (studio.mushi_signin), or one by one
          with the connect code Mushi's App videos page gives once ("mushi1." and base64url JSON: its address, the project
          and a key for that project's videos). connect() checks the code against Mushi and keeps the key sealed in the secrets
          folder; the kit holds only the project's id, name and page. send() asks Mushi where to put the file, puts it
          there and has it checked. voices() sends one line in every voice that is here, and picks() brings back the voice
          someone chose for it in Mushi. Mushi keeps one copy of a file, so sending it again only makes sure it is there. Nothing is sent before someone connects an app.
DEPENDENCIES: studio.product (kits, renders, the public-address check), studio.youtube (sealing for this user),
              studio.providers.http.
USAGE: the action "mushi" of python -m studio.product (run below); build() sends by itself for a connected app unless that
       is switched off.
"""
from __future__ import annotations

import base64
import hashlib
import json
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from studio import paid_voice, voice, voice_models
from studio.config import DATA, ffmpeg_bin
from studio.product_encoding import base
from studio.product import HOME, KitError, _Hop, _lang, _public_https, _write_kit, edit_kit, film_settings, kit_view, kits, load_kit, plan, said_lines, same_app, versions, PRESETS

UUID = re.compile(r"^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$", re.I)
FORMATS = {"social-9x16": "tall", "play-promo": "wide", "social-1x1": "square"}
LOCAL = ("localhost", "127.0.0.1", "::1")  # a Mushi someone runs on this computer
WORDS = {401: "Mushi does not accept this code; it may have been removed there. Press Connect Mushi again.", 403: "This connection may not add videos to that project. Press Connect Mushi again.",
         404: "This Mushi does not have App videos yet. Update it, then try again.", 409: "Mushi is not ready for this video yet. Try again in a minute.",
         413: "The video is too large for Mushi.", 429: "Mushi asks to wait a little. Try again in a minute."}


def read_code(text: str) -> dict:
    """What a connect code holds. Raises a plain sentence when it is not one."""
    raw = re.sub(r"\s+", "", str(text or ""))
    bad = KitError("That is not a Mushi connect code. In Mushi, open App videos, press Connect Lazycow and copy the whole code.", "bad_input")
    if not raw.startswith("mushi1.") or len(raw) > 6000:
        raise bad
    try:
        body = raw[7:]
        got = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        api, project, key = got["api"].rstrip("/"), got["project"], got["key"]
    except (ValueError, KeyError, TypeError, AttributeError):
        raise bad from None
    if not isinstance(project, str) or not UUID.match(project) or not isinstance(key, str) or not 12 <= len(key) <= 400 or not key.isprintable():
        raise bad
    view = got.get("view") if isinstance(got.get("view"), str) and re.match(r"^https?://", got["view"]) else ""
    _address(api)
    return {"api": api, "project": project.lower(), "key": key, "name": re.sub(r"\s+", " ", str(got.get("name") or ""))[:80], "view": view[:500]}


def _address(url: str) -> str:
    p = urllib.parse.urlsplit(url)
    if p.hostname in LOCAL and p.scheme in ("http", "https"):
        return url
    return _public_https(url)


def _sealed(project: str) -> Path:
    return DATA / "secrets" / f"mushi_{project}.bin"


def _key(project: str) -> str:
    from studio.youtube import _unprotect

    f = _sealed(project)
    if not f.is_file():
        raise KitError("Connect this app to Mushi first.", "not_connected", 409)
    try:
        return _unprotect(f.read_bytes()).decode("utf-8")
    except (OSError, ValueError):  # another user's file, or an entry the computer's key store no longer has
        raise KitError("The key for Mushi can no longer be read on this computer. Press Connect Mushi again.", "not_connected", 409) from None


def _entry(project: str, data: Path | None = None) -> str:
    """The key's name in the computer's own key store: one for each studio project, so that disconnecting an app in one
    leaves the others connected."""
    return f"mushi_{project}_{hashlib.sha256(str((data or DATA).resolve()).lower().encode()).hexdigest()[:8]}"


def keep_key(project: str, key: str, data: Path | None = None) -> None:
    from studio.youtube import _protect, _write_secret

    _write_secret((data or DATA) / "secrets" / f"mushi_{project}.bin", _protect(key.encode(), _entry(project, data)))


def _drop_key(project: str) -> None:
    """Remove a project's key from this computer once no app here uses it."""
    from studio.youtube import _vault_drop

    if not any((k.get("mushi") or {}).get("project") == project for k in kits()):
        _sealed(project).unlink(missing_ok=True)
        _vault_drop(_entry(project))


def _alike(kit: dict) -> list[dict]:
    """This kit and the app's other ones (each release has its own), whatever they are connected to."""
    return [kit, *(k for k in kits() if k["name"] != kit["name"] and same_app(k, kit) == "sure")]


def _refusal(err: urllib.error.HTTPError) -> tuple[str, str]:
    """Why Mushi refused: in its own words, when it says so (a full list, a file it did not get), and a sign-in's short
    word for it ("authorization_pending")."""
    try:
        said = json.loads(err.read(1 << 16))["error"]
    except (OSError, ValueError, KeyError, TypeError):
        return "", ""
    if isinstance(said, str):
        return "", said[:60]
    words = said.get("message") if isinstance(said, dict) and err.code in (400, 409, 422) else None
    return (f"Mushi says: {' '.join(words.split())[:240]}" if isinstance(words, str) and words.strip() else ""), ""


def _ask(method: str, url: str, key: str = "", body: bytes | None = None, headers: dict | None = None, timeout: int = 60) -> dict:
    from studio.providers.http import _tls, with_agent

    _address(url)
    # The key goes to Mushi only: never along a redirect, and never with the file to the store Mushi names.
    head = {"Accept": "application/json", **({"X-Mushi-Api-Key": key} if key else {}), **(headers or {})}
    opener = urllib.request.build_opener(_NoHop if key or "Authorization" in head else _Hop, urllib.request.HTTPSHandler(context=_tls()))
    try:
        with opener.open(urllib.request.Request(url, data=body, headers=with_agent(head), method=method), timeout=timeout) as r:
            raw = r.read(1 << 20)
    except urllib.error.HTTPError as err:
        words, short = _refusal(err)
        no = KitError(words or WORDS.get(err.code) or f"Mushi answered with an error ({err.code}). Try again in a minute.", "not_connected" if err.code in (401, 403) else "mushi", 502)
        no.said, no.status = short, err.code
        raise no from None
    except (urllib.error.URLError, OSError) as err:
        raise KitError(f"Mushi could not be reached ({str(getattr(err, 'reason', err))[:100]}). The video is safe here; send it again later.", "unreachable", 502) from None
    try:
        got = json.loads(raw or b"{}")
    except ValueError:
        got = {}
    return got.get("data", got) if isinstance(got, dict) else {}


class _NoHop(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None


def connect(req: dict) -> dict:
    """{name, code}: this app's videos go to the project the code is for, from every release of it here. The code is
    tried before it is kept."""
    kit = load_kit(str(req.get("name") or ""))
    c = read_code(req.get("code"))
    works(c)
    keep_key(c["project"], c["key"])
    # A release that was never connected is not connected by another one's code.
    join([k for k in _alike(kit) if k["name"] == kit["name"] or k.get("mushi")], c, req.get("auto") is not False)
    return kit_view(kit["name"])


def works(c: dict) -> None:
    """Mushi takes this key for this project; raises why not."""
    _ask("GET", f"{c['api']}/v1/admin/projects/{c['project']}/videos", c["key"])


def join(releases: list[dict], c: dict, by_itself: bool = True) -> None:
    """These kits belong to project c = {api, project, name, view} from now on. What was sent there before is remembered;
    the key of a project no app here uses any more goes."""
    before = set()
    for k in releases:
        had = k.get("mushi") or {}
        before.add(had.get("project"))
        k["mushi"] = {"api": c["api"], "project": c["project"], "name": c["name"], "view": c["view"], "auto": by_itself,
                      "sent": {}, **({k2: had[k2] for k2 in ("sent", "voices", "picked") if had.get(k2)} if had.get("project") == c["project"] else {})}
        _write_kit(k)
    for project in before - {None, c["project"]}:
        _drop_key(project)


def forget(req: dict) -> dict:
    """{name}: this app is no longer connected, in any of its releases here. Videos already in Mushi stay there."""
    kit = load_kit(str(req.get("name") or ""))
    gone = {k.pop("mushi")["project"]: _write_kit(k) for k in _alike(kit) if k.get("mushi")}
    for project in gone:
        _drop_key(project)
    return kit_view(kit["name"])


def auto(req: dict) -> dict:
    """{name, auto}: whether a new video of this app is sent as soon as it is made."""
    kit = load_kit(str(req.get("name") or ""))
    if not kit.get("mushi"):
        raise KitError("Connect this app to Mushi first.", "not_connected", 409)
    for k in _alike(kit):
        if k.get("mushi"):
            k["mushi"]["auto"] = req.get("auto") is True
            _write_kit(k)
    return kit_view(kit["name"])


def run(req: dict) -> dict:
    """{name, do: connect | send | auto | forget | voices | picks, ...}: one door for the page, the API and the tools."""
    steps = {"connect": connect, "send": send, "auto": auto, "forget": forget, "voices": voices, "picks": picks}
    if req.get("do") not in steps:
        raise KitError(f"do: one of {', '.join(steps)}.", "bad_input")
    return steps[req["do"]](req)


AGAIN = (4, 12)  # seconds before asking Mushi again to check a file it already has


def _checked(url: str, key: str) -> dict:
    """Mushi checks the file it was sent. When it is too busy to (a 5xx, or no answer), ask again: the file is already
    there, and a check that did go through only answers the same. A refusal (4xx) is final."""
    for wait in (*AGAIN, None):
        try:
            return _ask("POST", url, key, b"{}", {"Content-Type": "application/json"})
        except KitError as err:
            if wait is None or 0 < (getattr(err, "status", 0) or 0) < 500:
                raise
            time.sleep(wait)
    return {}


def _titled(kit: dict, pid: str) -> str:
    """The video's own name: its story's title, or the app's intro. Mushi shows the app, the shape and the length beside it."""
    sid = pid.partition("--")[2]
    story = next((s for s in kit.get("stories") or [] if s["id"] == sid), None) if sid else None
    app = kit["app"]["name"]
    if sid:
        return (story or {}).get("title") or app  # an earlier video of a story that is gone
    return f"{app}の紹介" if _lang(kit) == "ja" else f"{app} intro"


def send(req: dict) -> dict:
    """{name, preset} the newest video of that format, {name, version} an earlier one, or {name, explainer} an explainer
    that shows the app, into the app's Mushi project."""
    kit = load_kit(str(req.get("name") or ""))
    link = kit.get("mushi")
    if not link:
        raise KitError("Connect this app to Mushi first.", "not_connected", 409)
    home, title, ref = HOME / kit["name"], "", ""
    if req.get("explainer"):
        slug = str(req["explainer"])
        folder = DATA / "renders" / f"story-{slug}"
        file, about = folder / f"{slug}_9x16.mp4", folder / "manifest.json"
        if not re.match(r"^[a-z0-9][a-z0-9-]{0,80}$", slug) or not file.is_file() or not about.is_file():
            raise KitError("Render this explainer first, then send it.", "not_found", 404)
        made = json.loads(about.read_text(encoding="utf-8"))
        pid, ref = "explainer", f"explainer/{slug}"
        title = re.sub(r"\s*#\S+", "", str(made.get("title") or slug)).strip() or slug
        facts = {"width": 1080, "height": 1920, "seconds": made.get("durationSec") or 0}
    elif req.get("version"):
        old = next((v for v in versions(kit["name"]) if v["id"] == req["version"]), None)
        if not old:
            raise KitError("That earlier video is no longer here.", "not_found", 404)
        file, pid, facts = home / "versions" / f"{old['id']}.mp4", old["preset"], old
    else:
        pid = str(req.get("preset") or "")
        file, about = home / "renders" / f"{pid}.mp4", home / "renders" / f"{pid}.json"
        if base(pid) not in PRESETS or not file.is_file() or not about.is_file():
            raise KitError("Make this video first, then send it.", "not_found", 404)
        facts = json.loads(about.read_text(encoding="utf-8"))
    title = title or _titled(kit, pid)
    raw = file.read_bytes()
    digest = hashlib.sha256(raw).hexdigest()
    sent = link.setdefault("sent", {})
    home = f"{link['api']}/v1/admin/projects/{link['project']}/videos"
    key = _key(link["project"])
    body = {"title": title[:120], "app": kit["app"]["name"][:80], "format": "tall" if ref else FORMATS.get(base(pid), "store"), "source": "lazycow", "ref": (ref or f"{kit['name']}/{pid}")[:120],
            "take": int((facts.get("film") or {}).get("take") or 0),
            "file": {"name": f"{kit['name']}-{pid}.mp4", "mime": "video/mp4", "bytes": len(raw), "sha256": digest, "width": int(facts["width"]), "height": int(facts["height"]), "durationMs": round(float(facts["seconds"]) * 1000)}}
    got = _ask("POST", home, key, json.dumps(body).encode(), {"Content-Type": "application/json"})
    video, up = got.get("video") or {}, got.get("upload")
    if up:
        if urllib.parse.urlsplit(up["url"]).hostname in LOCAL and urllib.parse.urlsplit(link["api"]).hostname not in LOCAL:
            raise KitError("Mushi named an address on this computer for the file, so nothing was sent.", "mushi", 502)
        _ask(up.get("method") or "PUT", up["url"], "", raw, {"Content-Type": "video/mp4", **(up.get("headers") or {})}, timeout=600)
        video = _checked(f"{home}/{video['id']}/finalize", key).get("video") or video
    sent[digest] = {"id": video.get("id"), "preset": ref or pid, "at": datetime.now().isoformat(timespec="seconds")}
    for k in list(sent)[:-40]:
        del sent[k]
    fresh = load_kit(kit["name"])  # the kit may have changed while the file went up
    if (fresh.get("mushi") or {}).get("project") == link["project"]:
        fresh["mushi"]["sent"] = {**(fresh["mushi"].get("sent") or {}), digest: sent[digest]}
        _write_kit(fresh)
    return {"sent": sent[digest], "view": link["view"], "project": link["name"]}


MOST = 16  # voices in one comparison (Mushi's own limit)


def voices(req: dict, within: float = 0) -> dict:
    """{name, preset}: one line of that video in every voice that is here, so that whoever watches it in Mushi can compare
    them and pick one (picks). A voice that costs is only in it when the video already uses it and has read this line:
    this never costs anything. within: seconds after which no further voice is begun."""
    kit = load_kit(str(req.get("name") or ""))
    link, pid = kit.get("mushi"), str(req.get("preset") or "")
    if not link:
        raise KitError("Connect this app to Mushi first.", "not_connected", 409)
    pl = plan(kit, pid)
    lines = said_lines(pl) if pl.get("film") else []
    if not lines:
        raise KitError("This video has no words to read.", "bad_input")
    lang, want, line = pl["film"]["lang"], film_settings(kit)["sound"]["voice"], max(lines, key=len)[:300]
    now = voice.pick(lang, want["id"]) if want["kind"] == "computer" else None
    here = [v for v in voice.voices(lang) if v.get("natural")] or voice.voices(lang)
    here = [*([now] if now else []), *(v for v in here if not now or v["id"] != now["id"])][:MOST]
    groups = {e["id"]: e["name"] for e in [*voice_models.status(), *paid_voice.services(lang)]}
    ref, options, end = f"{kit['name']}/{pid}"[:120], [], time.monotonic() + (within or 1e9)
    try:
        with tempfile.TemporaryDirectory() as tmp:
            for v in here:
                if len(options) > 1 and time.monotonic() > end:
                    break
                got, _ = voice.speak([line], v, float(want["speed"]), HOME / kit["name"] / "voice", want["say"], buy=False)
                mp3 = Path(tmp) / "v.mp3"
                if not got or subprocess.run([str(ffmpeg_bin()), "-y", "-v", "error", "-i", got[line]["file"], "-ac", "1", "-b:a", "48k", "-t", "14.5", "-map_metadata", "-1", str(mp3)], capture_output=True, timeout=60).returncode:
                    continue
                options.append({"id": v["id"], "name": _called(v)[:80], "group": groups.get(v.get("engine") or "", "Supertonic 3" if v.get("natural") else "This computer")[:60], "paid": bool(v.get("paid")), "audio": base64.b64encode(mp3.read_bytes()).decode()})
    finally:
        voice_models.quiet()
    if len(options) < 2:
        raise KitError("There is only one voice here. Add another one in Compare voices first.", "bad_input")
    body = {"ref": ref, "app": kit["app"]["name"][:80], "lang": lang, "line": line, "current": now["id"] if now and any(o["id"] == now["id"] for o in options) else None, "options": options}
    _ask("PUT", f"{link['api']}/v1/admin/projects/{link['project']}/videos/voices", _key(link["project"]), json.dumps(body).encode(), {"Content-Type": "application/json"}, timeout=120)
    fresh = load_kit(kit["name"])
    if (fresh.get("mushi") or {}).get("project") == link["project"]:
        fresh["mushi"]["voices"] = {**(fresh["mushi"].get("voices") or {}), ref: [o["id"] for o in options]}
        _write_kit(fresh)
    return {"voices": len(options), "ref": ref, "view": link["view"], "project": link["name"]}


def _called(v: dict) -> str:
    """Its name under its engine's: the person's, or "Woman 2"."""
    if not v.get("natural") or v.get("paid") or v.get("engine") == "aivis" or not v.get("gender"):
        return v["name"]
    return f"{'Man' if v['gender'] == 'Male' else 'Woman'} {v.get('n') or str(v['natural'])[1:]}"


def picks(req: dict) -> dict:
    """{name}: the voice someone chose for this app in Mushi becomes the app's own, once: {"picked": {id, name} or None}.
    Choosing another one here afterwards wins until someone chooses again there, and so does the person's own recording.
    Only a voice that was sent there can be picked: nothing Mushi answers can make this app use one that costs."""
    kit = load_kit(str(req.get("name") or ""))
    link = kit.get("mushi")
    if not link or not link.get("voices"):
        return {"picked": None}
    got = _ask("GET", f"{link['api']}/v1/admin/projects/{link['project']}/videos/voices/picks", _key(link["project"]), timeout=int(req.get("wait") or 20)).get("picks") or []
    if film_settings(kit)["sound"]["voice"]["kind"] == "own":
        return {"picked": None}
    seen = max(_when(link.get("picked")), _when((kit.get("film") or {}).get("voiceAt")))
    new = [p for p in got if isinstance(p, dict) and p.get("pick") and p["pick"] in (link["voices"].get(p.get("ref")) or []) and _when(p.get("pickedAt")) > seen]
    if not new:
        return {"picked": None}
    last = max(new, key=lambda p: _when(p["pickedAt"]))
    who = next((v for v in voice.voices(paid=False) + [v for lang in ("ja", "en") for v in paid_voice.voices(lang)] if v["id"] == last["pick"]), None)
    fresh = load_kit(kit["name"])
    if (fresh.get("mushi") or {}).get("project") != link["project"]:
        return {"picked": None}
    fresh["mushi"]["picked"] = str(last["pickedAt"])
    _write_kit(fresh)
    if not who:  # it was removed from this computer meanwhile
        return {"picked": None}
    edit_kit({"name": kit["name"], "film": {"voice": {"kind": "computer", "id": who["id"]}}})
    fresh = load_kit(kit["name"])
    if (fresh.get("film") or {}).pop("voiceAt", None):  # this choice was made there, by Mushi's clock
        _write_kit(fresh)
    return {"picked": {"id": who["id"], "name": who["name"]}}


def _when(at) -> datetime:
    """A time as Mushi or this computer wrote it; the beginning of time when there is none."""
    try:
        got = datetime.fromisoformat(str(at).replace("Z", "+00:00"))
        return got if got.tzinfo else got.replace(tzinfo=timezone.utc)
    except ValueError:
        return datetime.min.replace(tzinfo=timezone.utc)


def before_build(name: str) -> None:
    """The newest choice in Mushi counts for the video that is made now. Mushi being away never stops a video."""
    try:
        picks({"name": name, "wait": 6})
    except Exception as err:  # noqa: BLE001
        print(f"WARN the voice chosen in Mushi was not read: {err}", file=sys.stderr, flush=True)


def _offer(kit: dict, pid: str) -> None:
    """With a new video, its voices to compare, when they are not there yet. An older Mushi has no place for them."""
    if film_settings(kit)["sound"]["voice"]["kind"] != "computer" or f"{kit['name']}/{pid}"[:120] in ((kit.get("mushi") or {}).get("voices") or {}):
        return
    try:
        link = kit["mushi"]
        _ask("GET", f"{link['api']}/v1/admin/projects/{link['project']}/videos/voices/picks", _key(link["project"]), timeout=6)  # is there a place for them?
        voices({"name": kit["name"], "preset": pid}, within=90)
    except Exception as err:  # noqa: BLE001 - the video is there; the comparison is an extra
        print(f"WARN the voices were not sent to Mushi: {err}", file=sys.stderr, flush=True)


def apps_in(script: dict) -> list[str]:
    """The kits an explainer shows pictures of."""
    return list(dict.fromkeys(re.findall(r'"app:([a-z0-9-]+)/', json.dumps(script))))


def explainer_state(script: dict, slug: str) -> dict | None:
    """For the page: the app this explainer shows, when it is connected, and whether its last render is in Mushi."""
    for name in apps_in(script):
        try:
            link = load_kit(name).get("mushi")
        except KitError:
            continue
        if link:
            f = DATA / "renders" / f"story-{slug}" / f"{slug}_9x16.mp4"
            sent = [x["at"] for x in (link.get("sent") or {}).values() if x.get("preset") == f"explainer/{slug}"]
            fresh = f.is_file() and bool(sent) and max(sent) >= datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec="seconds")
            return {"app": name, "project": link.get("name") or "", "view": link.get("view") or "", "made": f.is_file(), "sent": fresh}
    return None


def after_explainer(script: dict, slug: str) -> list[str]:
    """What an explainer's build does: sends it to each connected app it shows."""
    out = []
    for name in apps_in(script):
        try:
            out += after_build(name, {"explainer": slug})
        except KitError:
            continue
    return out


def after_build(name: str, what: str | dict) -> list[str]:
    """What build() does for a connected app: sends the new video. A failure is a note, never a lost render. The kit is
    read here, after the render, so sending that was switched off meanwhile stays off."""
    kit = load_kit(name)
    if not (kit.get("mushi") or {}).get("auto"):
        return []
    try:
        send({"name": kit["name"], **(what if isinstance(what, dict) else {"preset": what})})
        if isinstance(what, str):
            _offer(load_kit(name), what)
        return []
    except KitError as err:
        return [f"Not sent to Mushi: {err}"]
    except Exception as err:  # noqa: BLE001 - the video is made; whatever went wrong here is said, not raised
        return [f"Not sent to Mushi ({type(err).__name__})."]
