"""
FILE: py/studio/mushi_signin.py
PURPOSE: Connect every app here to its Mushi project with one press of Approve in Mushi, and no code to copy.
OVERVIEW: The device sign-in of RFC 8628, as a TV app does it. start() asks Mushi for a sign-in and answers the page to
          open and the code it shows; a person approves there. check() asks whether they did, and then answers this
          studio's apps beside the person's Mushi projects, matched by name or web address. choose() has Mushi make one
          key for each chosen project, which reaches that app's videos only, and connects the apps
          (studio.mushi_link.join). The sign-in is kept sealed for the ten minutes it lives; nothing here answers it, or
          a key, back.
DEPENDENCIES: studio.mushi_link (keys, requests, kits), studio.product (which kits are one app), studio.youtube (sealing).
USAGE: the action "mushi-signin" of python -m studio.product: {do: start | check | choose | stop}.
"""
from __future__ import annotations

import json
import re
import time
import unicodedata
import urllib.parse
from collections import Counter

from studio import mushi_link as ml
from studio import product_encoding as pe
from studio.config import DATA
from studio.product import HOME, KitError, PRESETS, kits, load_kit, same_app

OVER = ("access_denied", "expired_token", "invalid_grant")  # what ends a sign-in; any other answer is Mushi having a bad moment
CLOUD = "https://dxptnwrhwsqckaftyymj.supabase.co/functions/v1/api"  # Mushi's own; a Mushi someone runs is named by `api`
SITE = "mushi.kensaur.us"  # where its people sign in; the window names any other place
JSON = {"Content-Type": "application/json"}
AWAY = "Mushi did not answer. Look at your internet connection, then try again in a minute."


def _file():
    return DATA / "secrets" / "mushi_signin.bin"


def _had() -> dict | None:
    """The sign-in that is under way, or None: ten minutes after it began it is over."""
    got = _read()
    if got.get("ends", 0) > time.time():
        return got
    _drop()
    return None


def _read() -> dict:
    from studio.youtube import _unprotect

    try:
        got = json.loads(_unprotect(_file().read_bytes()))
    except (OSError, ValueError, KitError):
        return {}
    return got if isinstance(got, dict) else {}


def _keep(state: dict) -> None:
    from studio.youtube import _protect, _write_secret

    _write_secret(_file(), _protect(json.dumps(state).encode(), ml._entry("signin")))


def _drop() -> None:
    from studio.youtube import _vault_drop

    if _file().is_file():
        made = _read().get("made") or {}
        _file().unlink(missing_ok=True)
        _vault_drop(ml._entry("signin"))
        for project in made:  # a key no app came to use
            ml._drop_key(project)


def _ask(method: str, url: str, body: dict | None = None, token: str = "") -> dict:
    head = {**(JSON if body is not None else {}), **({"Authorization": f"Bearer {token}"} if token else {})}
    try:
        return ml._ask(method, url, "", None if body is None else json.dumps(body).encode(), head, timeout=20)
    except KitError as err:
        if err.code == "unreachable" or getattr(err, "status", 0) >= 500:
            raise KitError(AWAY, "unreachable", 502) from None
        raise


def _view(state: dict, now: str) -> dict:
    site = urllib.parse.urlsplit(state["url"]).netloc
    return {"state": now, "site": "" if state["api"] == CLOUD and site == SITE else site, "code": state["user_code"], "url": state["url"], "seconds": max(0, int(state["ends"] - time.time())), "every": state["every"]}


def _usual() -> str:
    """The Mushi most apps here are connected to, else Mushi's own: one app at a client's does not take the others along."""
    used = Counter(k["mushi"]["api"] for k in kits() if k.get("mushi"))
    return max(used, key=lambda a: (used[a], a == CLOUD)) if used else CLOUD


def start(req: dict) -> dict:
    """{api}: begin, or go on with the one that waits there. api: a Mushi you run (default: the one most apps here use,
    else Mushi's own, whatever another caller began with: that one could be anyone's)."""
    had = _had()
    api = str(req.get("api") or "").strip().rstrip("/") or _usual()
    ml._address(api)
    if re.search(r"[?#@\s\\]", api):
        raise KitError("Give the plain address of Mushi's API, such as https://mushi.example.com/functions/v1/api.", "bad_input")
    if had and had["api"] == api and had["ends"] - time.time() > 120:
        return _view(had, "ready" if had.get("token") else "waiting")
    got = _ask("POST", f"{api}/v1/cli/auth/device/start", {"client": "lazycow"})
    # An older Mushi would take this for its command line, whose sign-in may do far more: that is never asked for.
    code, url = str(got.get("user_code") or ""), str(got.get("verification_uri") or "")
    if got.get("client") != "lazycow" or not re.match(r"^[A-Z0-9]{4}-[A-Z0-9]{4}$", code) or not got.get("device_code"):
        raise KitError("This Mushi cannot connect all apps at once yet. Update it, or paste a connect code for each app.", "old_mushi", 409)
    ml._address(url)
    if urllib.parse.urlsplit(url).hostname in ml.LOCAL and urllib.parse.urlsplit(api).hostname not in ml.LOCAL:
        raise KitError("Mushi named a page on this computer, so it was not opened.", "mushi", 502)
    state = {"api": api, "device": str(got["device_code"]), "user_code": code, "url": url,
             "ends": time.time() + min(900, max(60, int(got.get("expires_in") or 600))), "every": min(30, max(2, int(got.get("interval") or 5)))}
    _keep(state)
    return _view(state, "waiting")


def check(_req: dict) -> dict:
    """Whether it was approved: {state: none | waiting | denied | ready}; ready comes with apps and projects."""
    state = _had()
    if not state:
        return {"state": "none"}
    if not state.get("token"):
        said, got = _poll(state)
        if said and said not in OVER:
            return _view(state, "waiting")
        if said:
            _drop()
            return {"state": "denied" if said == "access_denied" else "none"}
        state["token"] = got
        _keep(state)
    projects = _projects(state)
    return {**_view(state, "ready"), "projects": projects, "apps": _apps(projects, state["api"])}


def _poll(state: dict) -> tuple[str, str]:
    """(why not yet, "") or ("", the token)."""
    try:
        got = _ask("POST", f"{state['api']}/v1/cli/auth/device/token", {"device_code": state["device"]})
    except KitError as err:
        said = getattr(err, "said", "")
        if said:
            return said, ""
        if str(err) == ml.WORDS[429]:
            return "slow_down", ""
        raise
    token = got.get("cli_token")
    return ("", token) if isinstance(token, str) and token else ("invalid_grant", "")


def _projects(state: dict) -> list[dict]:
    try:
        got = _ask("GET", f"{state['api']}/v1/cli/projects", token=state["token"]).get("projects") or []
    except KitError as err:
        if err.code != "not_connected":
            raise
        _drop()
        raise KitError("The sign-in to Mushi has ended. Press Connect Mushi again.", "ended", 409) from None
    return [{"id": p["id"].lower(), "name": " ".join(str(p.get("name") or "").split())[:80] or p["id"][:8]} for p in got
            if isinstance(p, dict) and isinstance(p.get("id"), str) and ml.UUID.match(p["id"])]


def _groups() -> list[list[dict]]:
    """The kits here, one list for each app: its releases go together."""
    out: list[list[dict]] = []
    for k in kits():
        home = next((g for g in out if same_app(k, g[0]) == "sure"), None)
        home.append(k) if home else out.append([k])
    return out


def _plain(text) -> str:
    return re.sub(r"[\W_]+", "", unicodedata.normalize("NFKC", str(text or "")).casefold())


def match(kit: dict, projects: list[dict]) -> str:
    """The project this app most likely is: the same name, its web address, or the one project named inside its name.
    "" when none or several fit. A guess: choose() connects only what it is told by name."""
    name, host = _plain(kit["app"]["name"]), str(kit["app"].get("host") or "").lower().removeprefix("www.")
    labels = host.split(".")
    for fits in (lambda p: p == name, lambda p: bool(host) and p in (_plain(host), _plain(labels[0]) if len(labels) > 2 else ""),
                 lambda p: min(len(p), len(name)) >= 5 and (p in name or name in p)):
        got = [p["id"] for p in projects if _plain(p["name"]) and fits(_plain(p["name"]))]
        if len(got) == 1:
            return got[0]
        if got:
            return ""
    return ""


def _films(kit: dict) -> list[str]:
    """This kit's finished videos that are not in Mushi yet."""
    from datetime import datetime

    sent = {}
    for x in ((kit.get("mushi") or {}).get("sent") or {}).values():
        sent[x.get("preset")] = max(str(x.get("at") or ""), sent.get(x.get("preset"), ""))
    done = [f for f in sorted((HOME / kit["name"] / "renders").glob("*.mp4")) if pe.base(f.stem) in PRESETS and f.with_suffix(".json").is_file()]
    return [f.stem for f in done if sent.get(f.stem, "") < datetime.fromtimestamp(f.stat().st_mtime).isoformat(timespec="seconds")]


def _taken(links: list[dict]) -> set[str]:
    """Which of these projects still take the key that is here. Mushi being away for a moment does not disconnect one."""
    from concurrent.futures import ThreadPoolExecutor

    def ok(link: dict) -> bool:
        try:
            ml.works({**link, "key": ml._key(link["project"])})
        except KitError as err:
            return err.code != "not_connected"
        return True

    one = {link["project"]: link for link in links}
    with ThreadPoolExecutor(6) as pool:
        return {p for p, good in zip(one, pool.map(ok, one.values())) if good}


def _apps(projects: list[dict], api: str) -> list[dict]:
    """Every app here: connected (to one of these projects), elsewhere (connected and working, to a Mushi or a project
    this person's list does not have: nothing is proposed for it), or with the project it seems to be."""
    listed, out, groups = {p["id"] for p in projects}, [], _groups()
    works = _taken([k["mushi"] for g in groups for k in g if k.get("mushi")])
    for g in groups:
        link = next((k["mushi"] for k in g if k.get("mushi")), None)
        here, good = bool(link) and link["api"] == api and link["project"] in listed, bool(link) and link["project"] in works
        name = (link or {}).get("name") or "Mushi"
        out.append({"name": g[0]["name"], "app": g[0]["app"]["name"], "releases": [k["name"] for k in g],
                    "connected": name if here and good and all(k.get("mushi") for k in g) else "", "elsewhere": name if good and not here else "",
                    "project": link["project"] if here else "" if good else match(g[0], projects), "videos": [{"name": k["name"], "preset": p} for k in g for p in _films(k)]})
    return out


def choose(req: dict) -> dict:
    """{apps: {kit name: project id}}: connect these, one key for each project. Only what is named: a proposal is a guess,
    and an app in the wrong project would show its videos to another team.
    Answers what was connected, what was not and why, and the finished videos that are not in Mushi yet (they are sent one
    by one with the action "mushi", do: send)."""
    state = _had()
    if not state or not state.get("token"):
        raise KitError("Approve the sign-in in Mushi first.", "not_approved", 409)
    projects = {p["id"]: p for p in _projects(state)}
    groups = _groups()
    want = req.get("apps")
    if not isinstance(want, dict) or not want or not all(isinstance(v, str) for v in want.values()):
        raise KitError('apps: {"an app\'s name": "a Mushi project\'s id"}.', "bad_input")
    todo = []
    for name, project in want.items():
        group = next((g for g in groups if any(k["name"] == name for k in g)), None)
        if not group or project.lower() not in projects:
            raise KitError(f"{name}: not an app here, or not one of your Mushi projects.", "bad_input")
        todo.append((group, projects[project.lower()]))
    done, failed, keys = [], [], {}
    for group, p in todo:
        try:
            if p["id"] not in keys:
                keys[p["id"]] = _connection(state, p)
            fresh = [load_kit(k["name"]) for k in group]  # they may have changed while Mushi was asked
            ml.join(fresh, keys[p["id"]], all((k.get("mushi") or {}).get("auto", True) for k in fresh))
            done.append({"name": group[0]["name"], "app": group[0]["app"]["name"], "project": p["name"], "view": keys[p["id"]]["view"],
                         "videos": [{"name": k["name"], "preset": x} for k in fresh for x in _films(k)]})
        except KitError as err:
            failed.append({"name": group[0]["name"], "app": group[0]["app"]["name"], "why": str(err)})
    if not failed:
        _drop()
    return {"connected": done, "failed": failed}


def _connection(state: dict, p: dict) -> dict:
    """The connection to one project: the key that is here while Mushi still takes it, else a new one. A key made by this
    sign-in counts too, so that trying again does not make a second."""
    link = next((k["mushi"] for k in kits() if (k.get("mushi") or {}).get("project") == p["id"] and k["mushi"]["api"] == state["api"]), None)
    c = {"api": state["api"], "project": p["id"], "name": p["name"], "view": (link or {}).get("view") or state.get("made", {}).get(p["id"], "")}
    if link or p["id"] in state.get("made", {}):
        try:
            ml.works({**c, "key": ml._key(p["id"])})
            return c
        except KitError as err:
            if err.code != "not_connected":
                raise
    got = _ask("POST", f"{state['api']}/v1/cli/projects/{p['id']}/keys", {}, state["token"])
    key, view = got.get("key"), got.get("view")
    if not isinstance(key, str) or not 12 <= len(key) <= 400 or not key.isprintable() or got.get("scopes") != ["videos:write"]:
        raise KitError("Mushi did not answer with a key for this app's videos.", "mushi", 502)
    if isinstance(view, str) and re.match(r"^https?://", view):
        c["view"] = view[:500]
    ml.keep_key(p["id"], key)
    state.setdefault("made", {})[p["id"]] = c["view"]
    _keep(state)
    return c


def stop(_req: dict) -> dict:
    """Give up. In Mushi the request ends by itself."""
    _drop()
    return {"state": "none"}


def run(req: dict) -> dict:
    steps = {"start": start, "check": check, "choose": choose, "stop": stop}
    if req.get("do") not in steps:
        raise KitError(f"do: one of {', '.join(steps)}.", "bad_input")
    return steps[req["do"]](req)
