"""
FILE: py/studio/connectors/__init__.py
PURPOSE: The networks the studio can post to by itself, one module each, behind one interface.
OVERVIEW: Every module has NAME, HOW, FIELDS, can_schedule, status(), connect(fields),
          disconnect() and post(video, text, at). Credentials are stored encrypted in
          <data>/secrets/<network>.bin with the same helpers as YouTube. A module with LISTED_ONLY_CONNECTED = True (Instagram
          reels, which ride on the Facebook connection) is listed by studio.publish.connections() only while it is
          connected: until then that network stays the way it was (posted by hand). contract.py is the interface in
          full; kit.py the parts they share. Which networks there are is said in shared/channels.json: "connector" names
          the module here. Plugins (studio.plugins) are added by studio.publish._registry(), not here.
USAGE: from studio.connectors import REGISTRY; REGISTRY["bluesky"].status()
"""
from __future__ import annotations

from importlib import import_module
from types import ModuleType

from studio.networks import BUILT_IN

# "instagram" is the Instagram Reels channel (shared/channels.json); Stories are their own network.
REGISTRY: dict[str, ModuleType] = {net: import_module(f"studio.connectors.{c['connector']}") for net, c in BUILT_IN.items() if c.get("connector")}

