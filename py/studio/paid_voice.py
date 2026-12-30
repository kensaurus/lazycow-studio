"""
FILE: py/studio/paid_voice.py
PURPOSE: Voices of an AI service for App videos, for a person who chose one: read with the person's own key, each line paid once.
OVERVIEW: Which services, voices and prices there are is data (shared/ai-providers.json: a voice model that lists its
          `speakers`). voices(lang), cost(texts, id), say(lines, id). add(), forget(): a voice of the service's own library by its
          ID (a model with `voiceIds`), kept under a name for every project of this person.
DEPENDENCIES: studio.ai (keys, prices, spending limits, the call itself), studio.providers.registry.
NOTES: A paid voice is never taken by itself: studio.voice.pick gives one only when it was asked for by name. Every line goes
       through ai.charge, so the daily budget and the AI limit hold, and it is in the list of what was spent. A finished
       line is a file in the app's folder: making the video again costs nothing for it.
"""
from __future__ import annotations

import concurrent.futures as cf
import json
import os
import re
import sys
from pathlib import Path

from studio import ai
from studio.providers import registry

PRE = "paid:"
OWN = Path(os.environ.get("STUDIO_HOME") or Path.home() / ".lazycow") / "voices-added.json"  # for every project: {"paid:<service>:<model>": {"<voice ID>": "<name>"}}


def _models() -> list[tuple[str, str, dict]]:
    return [(pid, mid, m) for pid, mid, m in registry.models_for("voice") if m.get("speakers")]


def added() -> dict[str, dict[str, str]]:
    try:
        got = json.loads(OWN.read_text(encoding="utf-8"))
        return {k: v for k, v in got.items() if isinstance(v, dict)}
    except (OSError, ValueError, AttributeError):
        return {}


def _speakers(pid: str, mid: str, m: dict) -> dict[str, str]:
    """The voices a person added first, then the service's ready-made ones."""
    return {**dict.fromkeys(added().get(f"{PRE}{pid}:{mid}") or {}, ""), **(m.get("speakers") or {})}


def _keep(got: dict) -> None:
    OWN.parent.mkdir(parents=True, exist_ok=True)
    part = OWN.with_name(f"{OWN.name}.{os.getpid()}.part")
    part.write_text(json.dumps({k: v for k, v in got.items() if v}, ensure_ascii=False), encoding="utf-8")
    os.replace(part, OWN)


def add(service: str, voice: str, name: str) -> str:
    """Keep a voice of the service's own library, by its ID: its id in studio.voice. Nothing is read and nothing is paid."""
    pid, mid = _split(service)
    m = registry.model(pid, mid) if pid in registry.providers() else None
    voice, name = voice.strip(), " ".join(name.split())[:40]
    if not m or not m.get("voiceIds"):
        raise ValueError("That service has no voices to add by ID.")
    if not re.fullmatch(m["voiceIds"], voice):
        raise ValueError("That is not a voice ID. In ElevenLabs open the voice, press the three dots and choose Copy voice ID: 20 letters and numbers.")
    got = added()
    _keep({**got, service: {**got.get(service, {}), voice: name or f"{voice[:6]}…"}})
    return f"{service}:{voice}"


def forget(who: str) -> None:
    service, _, voice = who.rpartition(":")
    got = added()
    _keep({**got, service: {k: v for k, v in got.get(service, {}).items() if k != voice}})


def _find(who: str) -> tuple[str, str, dict, str] | None:
    """paid:<service>:<model>:<voice>"""
    pid, _, rest = who.removeprefix(PRE).partition(":")
    mid, _, voice = rest.rpartition(":")
    m = registry.model(pid, mid) if pid in registry.providers() else None
    return (pid, mid, m, voice) if m and voice in _speakers(pid, mid, m) else None


def _price(pid: str, mid: str) -> dict | None:
    return ai.list_price(pid, mid) or ai.user_price(pid, mid)


def services(lang: str = "") -> list[dict]:
    """Every service with voices for this language: whether its key is here and what 1,000 letters cost, about."""
    out = []
    for pid, mid, m in _models():
        p = _price(pid, mid)
        if (lang and lang[:2].lower() not in (m.get("langs") or ["ja"])) or not p or p["unit"] != "1000 characters":
            continue
        out.append({"id": f"{PRE}{pid}:{mid}", "name": m["label"].split(" (")[0], "through": registry.provider(pid)["name"], "key": bool(ai.key_for(pid)), "usd": p["unit_price"], "voices": len(_speakers(pid, mid, m)), "add": bool(m.get("voiceIds")), "langs": m.get("langs") or ["ja"]})
    return out


def voices(lang: str = "") -> list[dict]:
    """In the shape of studio.voice; only of services whose key is here."""
    out = []
    for s in services(lang):
        if not s["key"]:
            continue
        pid, mid = _split(s["id"])
        names = added().get(s["id"]) or {}
        for i, (v, sex) in enumerate(_speakers(pid, mid, registry.model(pid, mid)).items()):
            out.append({"id": f"{s['id']}:{v}", "name": names.get(v) or v.capitalize(), **({"added": True} if v in names else {}), "lang": lang or "en", "gender": sex, "natural": v, "engine": s["id"], "n": i + 1, "paid": True, "label": f"Voice made by a computer ({s['name']})"})
    return out


def lists() -> list[dict]:
    """services(), each with its voices once, for a page that shows several languages."""
    out = []
    for s in services():
        pid, mid = _split(s["id"])
        names = added().get(s["id"]) or {}
        out.append({**s, "speakers": [{"v": v, "name": names.get(v) or v.capitalize(), **({"added": True} if v in names else {})} for v in _speakers(pid, mid, registry.model(pid, mid))]})
    return out


def _split(service: str) -> tuple[str, str]:
    pid, _, mid = service.removeprefix(PRE).partition(":")
    return pid, mid


def cost(texts: list[str], who: str) -> float:
    got = _find(who)
    p = _price(got[0], got[1]) if got else None
    return round(sum(map(len, texts)) / 1000 * p["unit_price"], 4) if p else 0.0


def say(lines: dict[str, Path], who: str, kept=None, lang: str = "") -> tuple[list[str], str]:
    """Each line as a sound file at its path: ([lines that could not be made], why in plain words).
    kept(line, path): called for each one the moment it is there, so that a video stopped halfway keeps what it paid for.
    lang: which language it is, for a service that wants to be told (a short word may belong to several)."""
    got = _find(who)
    if not got:
        return list(lines), "That voice is not in the list any more. Choose another one."
    pid, mid, _, voice = got
    if not ai.key_for(pid):
        return list(lines), f"{registry.provider(pid)['name']} has no key here. Add it in Settings › AI › Keys."
    item = {"provider": pid, "model": mid, "tool": "voice"}

    def one(text: str, dest: Path) -> None:
        def call():
            gen = ai._generate(item, {"text": text, "voice": voice, "lang": lang[:2].lower() or None})
            ai._save_output(item, gen, dest)
            return gen, ai._actual(item, gen)

        ai.charge(pid, mid, "voice", None, cost([text], who), call, note="app video, 1 line", purpose="ai-app-voice")
        if kept:
            kept(text, dest)

    gone, why = [], ""
    with cf.ThreadPoolExecutor(4) as ex:
        made = {ex.submit(one, text, Path(dest)): text for text, dest in lines.items()}
        for f, text in made.items():
            try:
                f.result()
            except (ai.AiError, OSError) as err:
                print(f"WARN a paid voice could not read a line: {err}", file=sys.stderr, flush=True)
                gone.append(text)
                why = why or str(err)
    return gone, why
