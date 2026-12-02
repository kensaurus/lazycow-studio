"""
OVERVIEW: One call to a Google API with the project's Google sign-in that carries the feature's extra scope
          (youtube.scope_account: the main one YouTube uses, or the person's own account kept for Google tools when the
          channel is a Brand Account), the token refreshed as needed, Google's error
          turned into a plain sentence. Used by studio.searchconsole and studio.gbp.
DEPENDENCIES: studio.youtube (_call, access_token, has_scope, _google_error, _json)
NAMED EXPORTS: call, NotAllowed
"""
from __future__ import annotations

import json
import re
import urllib.parse

FEATURE = {"search": "Search Console", "gbp": "Google Business Profile"}


ACCESS_FORM = "https://support.google.com/business/contact/api_default"  # Google's form for Basic API Access


class AccessPending(RuntimeError):
    """Google has not opened the Business Profile APIs to the person's Cloud project yet (quota 0 until Basic API
    Access is granted). project: the project number Google named, "" when it named none."""

    def __init__(self, message: str, project: str = "", applied: dict | None = None):
        super().__init__(message)
        self.project = project
        self.applied = applied  # {"on", "case"} once the person has applied (studio.gbp.applied)


class NotAllowed(RuntimeError):
    """The Google sign-in does not carry this feature's permission yet."""


def call(method: str, url: str, need: str, body: dict | None = None, params: dict | list | None = None) -> dict:
    from studio import youtube

    youtube.use("main")
    if not youtube._load_token():
        raise NotAllowed(f"Connect Google first (Settings › Keys & AI › YouTube), then allow {FEATURE[need]}.")
    acct = youtube.scope_account(need)  # main, or the person's own account kept for Google tools (a Brand Account cannot)
    if not acct:
        raise NotAllowed(f"{FEATURE[need]} is not allowed yet: press \"Allow {FEATURE[need]}\" and tick it on Google's page.")
    q = f"?{urllib.parse.urlencode(params, doseq=True)}" if params else ""
    youtube.use(acct)
    try:
        headers = {"authorization": f"Bearer {youtube.access_token()}"}
    finally:
        youtube.use("main")
    data = None
    if body is not None:
        data = json.dumps(body).encode("utf-8")
        headers["content-type"] = "application/json; charset=UTF-8"
    status, _, raw = youtube._call(method, url + q, data=data, headers=headers)
    if status not in (200, 201):
        msg = re.sub(r"^YouTube (?=\d)", "Google ", youtube._google_error(status, raw))  # the shared reader names YouTube
        if need == "gbp" and (status == 429 or status == 403 and re.search(r"quota|has not been used|disabled|SERVICE_DISABLED", msg, re.I)):
            # Google's own text here is a console URL and quota jargon: say what the person does instead.
            num = re.search(r"project[ _:=]*(?:number:)?(\d{6,})", msg)
            from studio import gbp

            done = gbp.applied()
            if done:  # applied already: say so, and never send the person to the form a second time
                case = f" (Google case {done['case']})" if done.get("case") else ""
                raise AccessPending(
                    f"{FEATURE[need]}: you applied on {done['on']}{case}. Google reviews a request in about 7 to 10 business"
                    " days and emails you; until then it keeps these tools closed. Nothing to do: the studio tries again by itself.",
                    num.group(1) if num else "", done)
            raise AccessPending(
                f"{FEATURE[need]}: Google has not opened these tools to your Google Cloud project{f' (number {num.group(1)})' if num else ''}"
                f" yet. Apply once on Google's form ({ACCESS_FORM}): pick \"Application for Basic API Access\" and give that"
                " project number. Google emails you after it reviews the request; then turn on the Business Profile APIs for"
                " the same project (Google's Basic setup page lists them).", num.group(1) if num else "")
        raise RuntimeError(f"{FEATURE[need]}: {msg}")
    return youtube._json(raw) if raw else {}
