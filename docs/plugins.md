# Plugins: add a network yourself

A plugin adds one network to the studio. It is a folder with two files. The studio sends your approved videos there at
the booked time, as it does for Bluesky or Mastodon.

## Put one in

1. Copy the plugin's folder into the plugins folder. **Settings › Accounts › Plugins** shows where that is
   (`~/.lazycow/plugins`, or `<STUDIO_HOME>/plugins`).
2. Press **Look again**, then **Look and turn on**. You see each file and its size.
3. Read the files, or ask somebody you trust to. Press **Turn on**.
4. Under **Not used**, switch the network on for this project, and connect it like any other.

To try it, copy [`examples/plugins/peertube`](../examples/plugins/peertube). It uploads to a channel on a PeerTube server.

> [!WARNING]
> A plugin is a program. It can do everything the studio can on this computer, and read what the studio can read. The
> studio does not check whether a plugin is safe. It only makes sure that nothing runs before a person said yes.

| What happens | What the studio does |
|:--|:--|
| A new folder appears | Nothing runs. It is listed as Off. |
| A file of a plugin changes, or one is added | The plugin goes off, and the page says so. Look again, then turn it on again. |
| A plugin does not start, or breaks | Its row says why. Every other network goes on. |
| An agent (MCP) or a phone asks to turn one on | Refused. They can only see the list. |

The studio never downloads a plugin.

## Write one

```text
plugins/
  town-tube/          the folder's name is the plugin's id: small letters and dashes
    plugin.json
    connector.py
```

### plugin.json

```json
{
  "api": 1,
  "id": "town-tube",
  "name": "Town Tube",
  "version": "1.0.0",
  "about": "Uploads each video to Town Tube.",
  "connector": "connector.py",
  "channel": { "who": "Your channel on Town Tube", "maxSec": 600, "color": "#1d7a5a", "mark": "TT" }
}
```

| In `channel` | Means | Without it |
|:--|:--|:--|
| `who`, `note` (and `whoJa`, `noteJa`) | One line on the Accounts page | empty |
| `maxSec`, `maxMb`, `textMax` | The longest video, the biggest file, the most letters | 900 s, no limit, no limit |
| `files` | Which shapes it takes: `[{ "aspect": "9x16", "w": 1080, "h": 1920 }]`; also `4x5` and `16x9` | 9x16 |
| `cover` | The cover's size | `[1080, 1920]` |
| `postTimesJst` | The usual hours, like `"19:00"` or `"Fri 19:00"` | `["19:00"]` |
| `ahead` | How many days ahead the plan may book | 60 |
| `credit`, `question` | May its posts carry the "Made with Lazycow" line, and a reel's question? `true` or `false` | `false` |
| `variant` | Which cut it gets: `a-loop`, `b-explainer` or `c-silent` | `a-loop` |
| `color`, `mark` | Its square on the page: a colour and one or two letters | grey, the first letter |

A new network is always off in every project until somebody switches it on.

### connector.py

The same few names as the studio's own connectors. The full description is
[`py/studio/connectors/contract.py`](../py/studio/connectors/contract.py).

```python
from pathlib import Path
from studio.connectors import kit

NAME = "Town Tube"
HOW = "Copy the key from your Town Tube settings."
FIELDS = [{"key": "token", "label": "Key", "secret": True, "placeholder": ""}]
can_schedule = False                       # True only when the network itself can hold a post until a time
SECRET = kit.Secret("plugin-town-tube")    # kept encrypted, like the studio's own sign-ins

def status():
    c = SECRET.load()
    return {"connected": bool(c), "account": c["name"] if c else None, "error": None}

def connect(fields):
    a = kit.call("GET", "https://towntube.example/me", headers={"Authorization": f"Bearer {fields['token']}"})
    if a.status != 200:
        raise ValueError("Town Tube did not accept the key.")   # shown under the form
    SECRET.save({"token": fields["token"], "name": a.json["name"]})
    return status()

def disconnect():
    SECRET.forget()

def post(video: Path, text: str, at=None):
    form = kit.Form({"text": text}, {"video": (video, video.name, "video/mp4")}, progress=True)
    a = kit.call("POST", "https://towntube.example/videos", data=form, headers={"Authorization": f"Bearer {SECRET.load()['token']}"},
                 timeout=300, name="Town Tube", once=True)      # an answer that got lost is not tried again
    if a.status in (429, 503):
        kit.busy(a, "Town Tube")           # it was not taken: the studio tries again later
    if a.status != 200:
        raise RuntimeError(f"Town Tube refused the video: {a.said}")
    return {"url": a.json["url"], "remote_id": a.json["id"]}
```

| You may add | For |
|:--|:--|
| `WANTS_JOB = True` | `post(..., job=...)` also gets the title, tags, language, link, cover and `key`. The key is the same for every try of one post: send it as `Idempotency-Key` if the network has that. |
| `check()` | "Check every connection" asks the network now. Answer `{"ok": True, "say": "…", "fix": "…"}`. |
| `text_limit()` | How many letters the account takes, if the sign-in says so. |
| `HOW_JA`, `labelJa`, `LINKS` | The form in Japanese, and links beside it. |

**Two rules that keep a post from going out twice.** Raise `kit.Later` (or use `kit.busy`) only when the network surely
did not take the post: it is the only error the studio tries again. Publish with `kit.call(..., once=True)`: a lost answer, a
5xx (except 503) and any lost connection after the network's yes then become `kit.Unsure`. The studio says "maybe out" and
leaves the rest to a person. Any other lost connection in your code, and a computer that stops in the middle of your
`post()`, count as "maybe out" too. A network that takes a key against doubles does not need `once`.

**Which Python.** The studio's own (3.12 or newer), with the packages it already has. `kit` and Python's standard
library are enough for most networks.

**Versions.** `"api": 1` is this page. New things are only added as optional. A change that would break a plugin gets a new
number, and the page then says that the plugin is made for another version.

## For programs

`GET /api/plugins` lists what is there ([openapi.yaml](openapi.yaml)); the MCP tool is `list_plugins`. Turning one on is
only possible on the studio's own page: at its computer, or, for a studio on a server of yours, in the browser that holds
its access token ([self-host.md](self-host.md)). A paired phone, an agent or a script cannot.
