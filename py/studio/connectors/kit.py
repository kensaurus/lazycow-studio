"""
FILE: py/studio/connectors/kit.py
PURPOSE: The parts every connector needs, built in or a plugin: HTTPS calls that follow no redirect, a video sent in
         pieces, an address a person typed checked, and a sign-in kept encrypted.
OVERVIEW: call() answers Answer(status, headers, body) and raises Later when the server cannot be reached; busy(answer)
          raises Later for an answer that means "not now" (429, 5xx), with the pause it asked for. Form streams
          multipart/form-data from disk. address() takes https anywhere and plain http only on this computer or the
          person's own network. Secret(name) keeps one connector's sign-in in <data>/secrets with the studio's own
          encryption (studio.youtube: DPAPI on Windows, the login keychain or a private file elsewhere).
DEPENDENCIES: Python stdlib, studio.youtube (the secret helpers and the certificate store)
USAGE: from studio.connectors import kit; kit.call("GET", "https://example.org/api")
NOTES: No redirect is followed: a sign-in must never be carried to another address. The words of Later are the ones
       studio.publish reads as "worth another try" (could not reach, HTTP 5xx). The request that makes a post public goes
       through last_step(): a lost answer there is looked up on the network, and never sent again.
"""
from __future__ import annotations

import ipaddress
import json
import secrets as _random
import socket
import ssl
import time
import urllib.error
import urllib.parse
import urllib.request
from contextlib import contextmanager
from contextvars import ContextVar
from email.utils import parsedate_to_datetime
from http.client import HTTPException
from pathlib import Path
from typing import Callable, Iterator, NamedTuple

from studio import youtube

AGENT = "Lazycow-Studio"      # nothing about the person or the project
MOST_ANSWER = 2_000_000       # bytes of an answer that are read
PIECE = 256 * 1024
WAIT_HERE = 30                # a pause this short is waited out at once; a longer one is another try later
_wait = time.sleep            # tests replace this


class Later(RuntimeError):
    """A passing trouble: the same post may be sent again. `retry_after`: seconds the server asked for, or None."""

    def __init__(self, words: str, retry_after: float | None = None):
        super().__init__(words)
        self.retry_after = retry_after


class Unsure(RuntimeError):
    """The network may have the post, and nobody can tell. The studio never sends such a post again by itself."""


# ---------- the one request that makes a post public ----------

LOOKS, LOOK_GAP = 3, 5.0      # how often, and after how many seconds, the network is asked whether the post is there
NOT_SENT = (ConnectionRefusedError, socket.gaierror, ssl.SSLCertVerificationError)  # these never got as far as the network


class Send:
    """How far one send is: `out`, the post may be public from here on; `taken`, the network said it has it."""

    def __init__(self, tell: Callable[[], None]):
        self.tell, self.out, self.taken = tell, False, False


_send: ContextVar[Send | None] = ContextVar("send", default=None)


@contextmanager
def telling(fn: Callable[[], None]):
    """studio.publish: fn is called right before a connector's publishing request, so a studio that stops there knows it.
    When fn raises, the request is not made."""
    send = Send(fn)
    was = _send.set(send)
    try:
        yield send
    finally:
        _send.reset(was)


def going_out() -> None:
    """From here on the post may be public."""
    s = _send.get()
    if s:
        s.tell()
        s.out = True


def _taken() -> None:
    s = _send.get()
    if s:
        s.taken = True


def lost_line(err: BaseException | None) -> bool:
    """Is a connection's trouble anywhere behind this error, whatever kind?"""
    while err is not None:
        if isinstance(err, (OSError, HTTPException)):
            return True
        err = err.__cause__ or err.__context__
    return False


def may_have_arrived(err: BaseException | None) -> bool:
    """Was this a lost connection, of a kind where the request may have been received?"""
    while err is not None:
        if isinstance(err, (OSError, HTTPException)):
            return not isinstance(getattr(err, "reason", err), NOT_SENT)
        err = err.__cause__
    return False


def lost(name: str) -> Unsure:
    return Unsure(f"{name} did not say whether it has the post. Look there before you post it again.")


def last_step(name: str, send, look=None):
    """The request that makes the post public. send() answers a tuple whose first part is the HTTP status. When the answer
    is lost or is a 5xx, look() asks the network whether the post is there: it answers what send() would have, or None.
    Not found, or nothing to look with: Unsure."""
    going_out()
    cause: Exception | None = None
    try:
        got = send()
        if got[0] < 500:
            if got[0] < 400:
                _taken()
            return got
    except Exception as err:
        if not may_have_arrived(err):
            raise
        cause = err
    for _ in range(LOOKS if look else 0):
        _wait(LOOK_GAP)
        try:
            found = look()
        except Exception as err:  # noqa: BLE001 - still no connection: asked again
            cause = cause or err
            continue
        if found:
            _taken()
            return found
    raise lost(name) from cause


class Answer(NamedTuple):
    status: int
    headers: dict  # names in lower case
    body: bytes

    @property
    def json(self) -> dict:
        try:
            v = json.loads(self.body.decode("utf-8") or "{}")
        except ValueError:
            return {}
        return v if isinstance(v, dict) else {}

    @property
    def said(self) -> str:
        """The server's own words, short and on one line; its HTML error pages are left out."""
        j = self.json
        words = j.get("error_description") or j.get("detail") or j.get("error") or j.get("message")
        if not isinstance(words, str):
            words = "" if b"<" in self.body[:200] else self.body[:200].decode("utf-8", "replace")
        return " ".join(words.split())[:200]


class _Stay(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *_a, **_k):
        return None  # the 3xx comes back as an answer


def _why(err: BaseException) -> str:
    r = getattr(err, "reason", None)
    return str(r if r is not None else err) or type(err).__name__


def call(method: str, url: str, *, data=None, headers: dict | None = None, timeout: float = 30, name: str = "the server", once: bool = False) -> Answer:
    """One request. data: bytes, or a Form. Any status is an answer; no answer at all is Later.
    once=True for a request that must not be made twice (it publishes, and the network has no key for a second try): when
    it may have arrived, that is Unsure, which studio.publish does not try again. A 5xx says the same, except 503, "not now"."""
    if once:
        going_out()
    head = {"User-Agent": AGENT, "Accept": "application/json", **(headers or {})}
    if isinstance(data, Form):
        head.update(data.headers)
        data = iter(data)
    req = urllib.request.Request(url, data=data, method=method, headers=head)
    opener = urllib.request.build_opener(_Stay, urllib.request.HTTPSHandler(context=youtube._tls()))
    try:
        with opener.open(req, timeout=timeout) as r:
            a = Answer(r.status, {k.lower(): v for k, v in r.headers.items()}, r.read(MOST_ANSWER))
        if once:
            _taken()
        return a
    except urllib.error.HTTPError as err:
        with err:
            try:
                body = err.read(MOST_ANSWER)
            except (OSError, HTTPException):  # its words stopped on the way: the status alone says enough
                body = b""
        if once and err.code >= 500 and err.code != 503:
            raise lost(name) from err
        return Answer(err.code, {k.lower(): v for k, v in err.headers.items()}, body)
    except (OSError, HTTPException) as err:  # URLError and time-outs are OSErrors
        if once and may_have_arrived(err):
            raise lost(name) from err
        raise Later(f"could not reach {name} ({_why(err)})") from err


def pause(headers: dict) -> float | None:
    """The pause an answer asks for, in seconds: Retry-After as seconds or as a date."""
    v = str(headers.get("retry-after") or "").strip()
    if not v:
        return None
    if v.isdigit():
        return float(min(int(v), 86400))
    try:
        return max(0.0, min(86400.0, parsedate_to_datetime(v).timestamp() - time.time()))
    except (TypeError, ValueError):
        return None


def busy(a: Answer, name: str) -> None:
    """Raise Later for an answer that means "not now"."""
    if a.status == 429 or a.status >= 500:
        ask = pause(a.headers)
        more = f", it asks for a pause of {round(ask)} s" if ask else ""
        raise Later(f"could not reach {name} now (HTTP {a.status}{more})", ask)


def patient(once, tries: int = 2):
    """once(), and again after a pause that is short enough to wait here. Any other trouble goes up as it is."""
    for n in range(tries):
        try:
            return once()
        except Later as err:
            if n + 1 >= tries or err.retry_after is None or err.retry_after > WAIT_HERE:
                raise
            _wait(max(1.0, err.retry_after))


# ---------- a file and its fields, sent in pieces ----------

class Form:
    """multipart/form-data. fields: {name: text or bytes}; files: {name: (path or bytes, file name, type)}. A file is read while it is sent."""

    def __init__(self, fields: dict, files: dict | None = None, progress: bool = False):
        self.edge = "lazycow-" + _random.token_hex(16)
        self.progress = progress
        self.parts: list = []
        for k, v in fields.items():
            self.parts += [f'--{self.edge}\r\nContent-Disposition: form-data; name="{_quoted(k)}"\r\n\r\n'.encode(),
                           v if isinstance(v, bytes) else str(v).encode("utf-8"), b"\r\n"]
        for k, (path, fname, kind) in (files or {}).items():
            self.parts += [(f'--{self.edge}\r\nContent-Disposition: form-data; name="{_quoted(k)}"; filename="{_quoted(fname)}"\r\n'
                            f"Content-Type: {kind}\r\n\r\n").encode(), path if isinstance(path, bytes) else Path(path), b"\r\n"]
        self.parts.append(f"--{self.edge}--\r\n".encode())
        self.size = sum(p.stat().st_size if isinstance(p, Path) else len(p) for p in self.parts)

    @property
    def headers(self) -> dict:
        return {"Content-Type": f"multipart/form-data; boundary={self.edge}", "Content-Length": str(self.size)}

    def __iter__(self) -> Iterator[bytes]:
        sent, told = 0, 0
        for p in self.parts:
            if isinstance(p, bytes):
                yield p
                sent += len(p)
                continue
            with p.open("rb") as f:
                while piece := f.read(PIECE):
                    yield piece
                    sent += len(piece)
                    now = 100 * sent // self.size
                    if self.progress and now >= told + 10:
                        told = now
                        print(f"PROGRESS {now}/100 sent", flush=True)


def _quoted(s: str) -> str:
    return str(s).replace('"', "%22").replace("\r", "%0D").replace("\n", "%0A")


def photo_ready(photo: dict, most: int) -> None:
    """Refuse a photo ({path, alt}) no network should get: no file, over `most` bytes, or nothing for people who cannot see it."""
    path = Path(photo["path"])
    if not path.is_file():
        raise RuntimeError(f"the picture {path.name} is missing; make the photo post again")
    if not str(photo.get("alt") or "").strip():
        raise RuntimeError(f"the picture {path.name} has no alt text")
    if path.stat().st_size > most:
        raise RuntimeError(f"the picture {path.name} is larger than {most / 1e6:g} MB")


# ---------- an address a person typed ----------

OWN_NAMES = (".localhost", ".local", ".lan", ".internal", ".home.arpa")


def _ip(host: str):
    try:
        return ipaddress.ip_address(host)
    except ValueError:
        return None


def is_here(host: str) -> bool:
    """This very computer."""
    ip = _ip(host)
    return ip.is_loopback if ip else host == "localhost" or host.endswith(".localhost")


def is_own(host: str) -> bool:
    """This computer or the person's own network: where plain http is no risk to anybody else."""
    ip = _ip(host)
    if ip:
        return ip.is_loopback or ip.is_private
    return host == "localhost" or "." not in host or host.endswith(OWN_NAMES)


def address(raw: str, what: str = "address") -> str:
    """The address a person typed, checked: https, or http on their own network. ValueError says what to change."""
    text = str(raw or "").strip()
    if not text:
        raise ValueError(f"Type the {what}.")
    try:
        u = urllib.parse.urlsplit(text if "://" in text else "https://" + text)
        host, port = (u.hostname or "").lower(), u.port
    except ValueError:
        raise ValueError(f"That {what} does not read as a web address.") from None
    if u.scheme not in ("https", "http") or not host or any(c.isspace() or ord(c) < 32 for c in text):
        raise ValueError(f"That {what} does not read as a web address.")
    if u.username or u.password:
        raise ValueError(f"Leave the name and password out of the {what}.")
    ip = _ip(host)
    if ip and (ip.is_link_local or ip.is_multicast or ip.is_unspecified):
        raise ValueError(f"That {what} is not one the studio sends to.")
    if u.scheme == "http" and not is_own(host):
        raise ValueError(f"The {what} must begin with https:// (http:// only works on this computer or your own network).")
    netloc = (f"[{host}]" if ip and ip.version == 6 else host) + (f":{port}" if port else "")
    return urllib.parse.urlunsplit((u.scheme, netloc, u.path, u.query, ""))


# ---------- a sign-in, kept encrypted ----------

class Secret:
    """One connector's sign-in, encrypted in <data>/secrets/<name>.bin. A plugin uses "plugin-<its id>"."""

    def __init__(self, name: str, label: str = ""):
        self.name, self.label = name, label or name

    @property
    def path(self) -> Path:
        return youtube.SECRETS / f"{self.name}.bin"

    def load(self) -> dict | None:
        if not self.path.exists():
            return None
        try:
            return json.loads(youtube._unprotect(self.path.read_bytes()).decode("utf-8"))
        except (OSError, ValueError) as err:
            raise RuntimeError(f"the stored {self.label} sign-in could not be read; connect again") from err

    def save(self, creds: dict) -> None:
        try:
            youtube._write_secret(self.path, youtube._protect(json.dumps(creds).encode("utf-8"), self.name))
        except OSError as err:
            raise RuntimeError(f"the {self.label} sign-in could not be stored on this computer") from err

    def forget(self) -> None:
        youtube._forget_secret(self.path)
