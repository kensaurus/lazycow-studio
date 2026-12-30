"""The voices a person chooses from (App videos, Compare voices): AivisSpeech's list, the project's own voice, paid ones."""
import json
import os
import subprocess
import sys
import time
from pathlib import Path

import pytest

from studio import ai, aivis, natural_voice, paid_voice, voice, voice_models

GEMINI = "paid:openrouter:google/gemini-3.8-flash-tts:Kore"


@pytest.fixture
def here(tmp_path, monkeypatch):
    """No voice on this computer, no key, and a folder of its own for everything."""
    monkeypatch.setattr(voice_models, "HOME", tmp_path / "voice")
    monkeypatch.setattr(aivis, "data", lambda: tmp_path / "aivis-data")
    monkeypatch.setattr(voice, "LIKES", tmp_path / "voices.json")
    monkeypatch.setattr(voice, "KEPT", tmp_path / "kept.json")
    monkeypatch.setattr(voice, "_installed", lambda: ({"id": "Zira", "name": "Zira", "lang": "en-US", "gender": "Female"}, {"id": "Haruka", "name": "Haruka", "lang": "ja-JP", "gender": "Female"}))
    monkeypatch.setattr(natural_voice, "voices", lambda lang="": [])
    monkeypatch.setattr(ai, "key_for", lambda pid: "")
    return tmp_path


def _model(name, lic, styles):
    return {"manifest": {"license": lic}, "speakers": [{"speaker": {"name": name, "styles": [{"name": s, "id": i, "type": t} for s, i, t in styles]}}]}


def _aivis(here, infos, order=()):
    home = here / "voice" / voice_models.ENGINES["aivis"]["folder"]
    prog = aivis.program(home)
    prog.parent.mkdir(parents=True, exist_ok=True)
    prog.write_bytes(b"x")
    (home / "ready.txt").write_text("checked")
    (here / "aivis-data").mkdir(exist_ok=True)
    (here / "aivis-data" / "aivm_infos_cache.json").write_text(json.dumps({"aivm_infos": infos, "default_model_uuid_order": list(order)}), encoding="utf-8")
    return home


def test_aivis_voices_come_from_the_engine_and_a_new_one_is_seen(here):
    infos = {"b": _model("まお", "# Aivis Common Model License (ACML) 1.0\n…", [("ノーマル", 1, "talk"), ("歌", 2, "sing"), ("おちつき", 3, "talk")]), "a": _model("morioki", "# Aivis Common Model License (ACML) 1.0", [("ノーマル", 4, "talk")])}
    _aivis(here, infos, ["a", "b"])
    got = voice_models.voices("ja")
    assert [(v["id"], v["name"]) for v in got] == [("aivis:4", "morioki"), ("aivis:1", "まお · ノーマル"), ("aivis:3", "まお · おちつき")]
    assert voice_models.voices("en") == [] and not any("terms" in v for v in got)
    time.sleep(0.02)
    _aivis(here, {**infos, "c": _model("mine", "ACML-NC", [("x", 9, "talk")])}, ["a", "b"])
    assert next(v for v in voice_models.voices("ja") if v["id"] == "aivis:9")["terms"] is True


def test_a_list_that_cannot_be_read_gives_no_voice(here, capsys):
    _aivis(here, {})
    (here / "aivis-data" / "aivm_infos_cache.json").write_text("{half")
    assert voice_models.voices("ja") == [] and "could not be read" in capsys.readouterr().err


def test_removing_aivis_keeps_the_voices_that_were_not_brought(here):
    home = _aivis(here, {})
    for n in ("Models/ours.aivmx", "Models/theirs.aivmx", "Models/later.aivmx"):
        p = here / "aivis-data" / n
        p.parent.mkdir(exist_ok=True)
        p.write_bytes(b"m")
    (home / "brought.json").write_text(json.dumps({"had": ["Models/theirs.aivmx"], "ours": ["Models/ours.aivmx", "../../outside"]}))
    voice_models.remove("aivis")
    assert sorted(p.name for p in (here / "aivis-data" / "Models").iterdir()) == ["later.aivmx", "theirs.aivmx"] and not home.exists()


def test_the_projects_voice_is_used_and_a_videos_own_wins(here):
    assert voice.pick("en")["id"] == "Zira"
    assert voice.like("ja", "Haruka") == {"ja": "Haruka"} and voice.pick("ja")["id"] == "Haruka"
    _aivis(here, {"a": _model("morioki", "ACML", [("n", 4, "talk")])})
    assert voice.pick("ja")["id"] == "Haruka" and voice.pick("ja", "aivis:4")["id"] == "aivis:4"
    assert voice.like("ja", "") == {} and voice.pick("ja")["id"] == "aivis:4"
    with pytest.raises(ValueError, match="not here"):
        voice.like("en", "nobody")


def test_a_paid_voice_is_only_taken_when_it_was_asked_for(here, monkeypatch):
    assert voice.voices("en", paid=True)[-1]["id"] == "Zira"  # no key: none is offered
    monkeypatch.setattr(ai, "key_for", lambda pid: "k" if pid == "openrouter" else "")
    assert not any(v.get("paid") for v in voice.voices("en"))
    assert any(v["id"] == GEMINI and v["paid"] for v in voice.voices("en", paid=True))
    monkeypatch.setattr(voice, "_installed", lambda: ())
    assert voice.pick("en") is None and voice.pick("en", "gone") is None
    assert voice.pick("en", GEMINI)["id"] == GEMINI
    voice.like("en", GEMINI)  # the start for a new app video, where a person switches the voice on (test_product_film)
    assert voice.pick("en") is None and voice.pick("en", "aivis:4") is None, "a voice that is gone is never replaced by one that costs"


def test_a_line_that_was_paid_for_is_never_paid_again(here, monkeypatch, tmp_path):
    monkeypatch.setattr(ai, "key_for", lambda pid: "k")
    read, works = [], [False]

    def say(lines, who, kept, lang=""):
        for text, dest in lines.items():
            read.append(text)
            dest.write_bytes(b"sound")
            kept(text, dest)
        return [], ""

    monkeypatch.setattr(paid_voice, "say", say)
    monkeypatch.setattr(voice, "_clean", lambda src, dest, *a: works[0] and src.is_file() and bool(dest.write_bytes(b"x" * 2000)))
    monkeypatch.setattr(voice, "seconds", lambda p: 1.0)
    who, folder = voice.pick("en", GEMINI), tmp_path / "v"
    assert voice.speak(["Hello."], who, 1.0, folder, buy=False) == ({}, ["Hello."]) and read == []
    for _ in range(2):  # its sound cannot be used: that is said each time, and it is not bought again by itself
        reasons = []
        assert voice.speak(["Hello."], who, 1.0, folder, None, reasons)[1] == ["Hello."] and read == ["Hello."]
        assert "cannot be used" in reasons[0]
    voice.speak(["Hello."], who, 1.0, folder, again=True)
    assert read == ["Hello.", "Hello."], "a person pressed play again"
    read.pop()
    works[0] = True
    for speed in (1.0, 1.0, 1.2):
        assert "Hello." in voice.speak(["Hello."], who, speed, folder)[0]
    assert "Hello." in voice.speak(["Hello."], who, 0.9, folder, buy=False)[0] and read == ["Hello."]


def test_a_paid_line_goes_through_the_limits_and_says_why_not(here, monkeypatch, tmp_path):
    monkeypatch.setattr(ai, "key_for", lambda pid: "k")
    seen = []
    monkeypatch.setattr(ai, "charge", lambda pid, mid, tool, slug, usd, call, **kw: seen.append((pid, mid, usd, kw["purpose"])) or (_ for _ in ()).throw(ai.AiError("over the daily budget", "cap", 402)))
    gone, why = paid_voice.say({"x" * 100: tmp_path / "a.wav"}, GEMINI)
    price = ai.list_price("openrouter", "google/gemini-3.8-flash-tts")["unit_price"]
    assert gone == ["x" * 100] and "daily budget" in why and seen == [("openrouter", "google/gemini-3.8-flash-tts", round(price / 10, 4), "ai-app-voice")]
    reasons = []
    got, left = voice.speak(["Hello."], voice.pick("en", GEMINI), 1.0, tmp_path / "v", None, reasons)
    assert got == {} and left == ["Hello."] and "daily budget" in reasons[0]


def test_hearing_a_paid_voice_needs_a_yes(here, monkeypatch):
    monkeypatch.setattr(ai, "key_for", lambda pid: "k")
    monkeypatch.setattr(voice, "speak", lambda *a, **k: pytest.fail("it was read"))
    assert "costs money" in natural_voice.sample({"id": GEMINI, "lang": "en"})["error"]


def test_the_engine_left_awake_is_stopped_only_when_nobody_uses_it(here, monkeypatch):
    home, killed = here / "h", []
    home.mkdir()
    monkeypatch.setattr(aivis, "_answers", lambda url: True)
    monkeypatch.setattr(aivis.os, "kill", lambda pid, sig: killed.append(pid))
    (home / "awake.json").write_text(json.dumps({"pid": 77, "url": "http://127.0.0.1:5000", "used": time.time()}))
    assert aivis.rest(home) is True and aivis.start(home) == "http://127.0.0.1:5000" and not killed
    (home / "awake.json").write_text(json.dumps({"pid": 77, "url": "http://127.0.0.1:5000", "used": time.time() - 999}))
    assert aivis.rest(home) is False and killed == [77] and not (home / "awake.json").exists()
    (home / "awake.json").write_text(json.dumps({"pid": 78, "url": "http://evil.example", "used": 0}))
    assert aivis.rest(home) is False and killed == [77]  # an address that is not this computer's is not believed


def test_a_video_stopped_halfway_keeps_the_lines_it_paid_for(here, monkeypatch, tmp_path):
    monkeypatch.setattr(ai, "key_for", lambda pid: "k")
    read = []

    def say(lines, who, kept, lang=""):
        for text, dest in lines.items():
            if len(read) == 2:
                raise KeyboardInterrupt
            read.append(text)
            dest.write_bytes(b"sound")
            kept(text, dest)
        return [], ""

    monkeypatch.setattr(paid_voice, "say", say)
    monkeypatch.setattr(voice, "_clean", lambda *a: False)
    who = voice.pick("en", GEMINI)
    with pytest.raises(KeyboardInterrupt):
        voice.speak(["a", "b", "c"], who, 1.0, tmp_path / "v")
    asked = []
    monkeypatch.setattr(paid_voice, "say", lambda lines, who, kept, lang="": asked.extend(lines) or ([], ""))
    voice.speak(["a", "b", "c"], who, 1.0, tmp_path / "v")
    assert read == ["a", "b"] and asked == ["c"]


BUY = """
import sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from studio import paid_voice, voice
home = Path(sys.argv[2])
def say(lines, who, kept, lang=""):
    for text, dest in lines.items():
        (home / f"bought-{time.time_ns()}").write_text('')
        time.sleep(1)
        dest.write_bytes(b'sound')
        kept(text, dest)
    return [], ''
paid_voice.say = say
voice._clean = lambda src, dest, *a: bool(dest.write_bytes(src.read_bytes() * 500))
voice.seconds = lambda p: 1.0
print(voice.speak(['Hello.'], {'id': 'paid:x:y:z', 'lang': 'en', 'paid': True, 'natural': 'z', 'engine': 'paid:x:y'}, float(sys.argv[3]), home / 'v')[1])
"""


def test_a_sample_and_a_video_at_the_same_moment_pay_once(tmp_path):
    (tmp_path / "buy.py").write_text(BUY)
    py = str(Path(aivis.__file__).parents[1])
    both = [subprocess.Popen([sys.executable, str(tmp_path / "buy.py"), py, str(tmp_path), speed], stdout=subprocess.PIPE, text=True, cwd=py) for speed in ("1.0", "1.2")]
    assert [p.communicate(timeout=60)[0].strip() for p in both] == ["[]", "[]"]
    assert len(list(tmp_path.glob("bought-*"))) == 1


ENGINE = """
import http.server, sys
class H(http.server.BaseHTTPRequestHandler):
    def _ok(self):
        self.rfile.read(int(self.headers.get('Content-Length') or 0))  # an unread body resets the connection on macOS
        self.send_response(200); self.end_headers(); self.wfile.write(b'{}' if 'audio_query' in self.path else b'RIFF')
    do_GET = do_POST = _ok
    def log_message(self, *a): pass
http.server.HTTPServer(('127.0.0.1', int(sys.argv[1])), H).serve_forever()
"""
ONE = """
import subprocess, sys, time
from pathlib import Path
sys.path.insert(0, sys.argv[1])
from studio import aivis
home, real = Path(sys.argv[2]), subprocess.Popen
def engine(cmd, **k):
    if '--port' not in cmd:
        return real(cmd, **k)
    (home / f"started-{time.time_ns()}").write_text('')
    time.sleep(1)
    return real([sys.executable, str(home / 'engine.py'), cmd[cmd.index('--port') + 1]], **{**k, 'cwd': str(home)})
aivis.subprocess.Popen = engine
gone = aivis.say(home, {'a': home / f'{sys.argv[3]}.wav'}, '1')
if sys.argv[4] == 'stay':
    aivis.stay()
print(gone)
"""


def test_two_samples_at_once_start_one_engine_and_it_can_be_ended(tmp_path):
    """Real processes: the lock and the record are what they share."""
    (tmp_path / "engine.py").write_text(ENGINE)
    (tmp_path / "one.py").write_text(ONE)
    py = str(Path(aivis.__file__).parents[1])
    run = lambda n, how: subprocess.Popen([sys.executable, str(tmp_path / "one.py"), py, str(tmp_path), n, how], stdout=subprocess.PIPE, text=True, cwd=py, env={**os.environ, "PYTHONPATH": py})  # noqa: E731
    try:
        both = [run("x", "stay"), run("y", "stay")]
        assert [p.communicate(timeout=60)[0].strip() for p in both] == ["[]", "[]"]
        assert len(list(tmp_path.glob("started-*"))) == 1 and (tmp_path / "x.wav").is_file() and (tmp_path / "y.wav").is_file()
        kept = aivis._awake(tmp_path)
        assert kept and aivis.rest(tmp_path) is True, "someone may still press the next voice"
        aivis.end(tmp_path)
        assert not aivis._answers(kept["url"]) and not (tmp_path / "awake.json").exists()
        assert run("z", "stop").communicate(timeout=60)[0].strip() == "[]" and not (tmp_path / "awake.json").exists(), "a job that ends takes its engine with it"
    finally:
        aivis.end(tmp_path)


def test_a_busy_engine_is_there_and_one_whose_starter_died_is_stopped(here, monkeypatch):
    home, killed = here / "h", []
    home.mkdir()
    monkeypatch.setattr(aivis.os, "kill", lambda pid, sig: killed.append(pid))

    def busy(*a, **k):
        raise TimeoutError

    monkeypatch.setattr(aivis, "_get", busy)
    (home / "awake.json").write_text(json.dumps({"pid": 77, "url": "http://127.0.0.1:5000", "used": 0}))
    assert aivis._answers("http://127.0.0.1:5000") and aivis.rest(home) is False and killed == [77]
    monkeypatch.setattr(aivis, "_answers", lambda url: False)
    (home / "awake.json").write_text(json.dumps({"pid": 78, "url": "http://127.0.0.1:5000", "used": time.time() - 5, "starting": True}))
    aivis.end(home)
    (home / "awake.json").write_text(json.dumps({"pid": 79, "url": "http://127.0.0.1:5000", "used": time.time() - 5}))
    aivis.end(home)  # it is gone, and its number may be another program's by now
    assert killed == [77, 78] and not (home / "awake.json").exists()


def test_a_first_start_that_takes_long_stays_known_until_the_engine_answers(here, monkeypatch):
    """The voices are downloaded for minutes. If the starter dies then, the watcher must still find and stop the engine."""
    home, clock, stamps = here / "h", [1000.0], []
    home.mkdir()
    monkeypatch.setattr(aivis, "_watcher", lambda *a: None)
    monkeypatch.setattr(aivis.subprocess, "Popen", lambda *a, **k: type("P", (), {"pid": 77, "poll": lambda s: None, "kill": lambda s: None, "wait": lambda s, t: None})())
    monkeypatch.setattr(aivis.time, "monotonic", lambda: clock[0])
    monkeypatch.setattr(aivis.time, "sleep", lambda s: clock.__setitem__(0, clock[0] + 5))
    monkeypatch.setattr(aivis, "_used", lambda h, got: stamps.append((clock[0], got.get("starting"))))

    def get(url, body=None, timeout=10):
        if clock[0] < 1400:
            raise ConnectionRefusedError
        return b"1"

    monkeypatch.setattr(aivis, "_get", get)
    aivis._launch(home, 240, growing=lambda: clock[0])
    monkeypatch.undo()
    aivis._live.clear()
    assert max(b[0] - a[0] for a, b in zip(stamps, stamps[1:])) <= 20 and stamps[-1] == (stamps[-1][0], None)


def test_the_watcher_stops_an_engine_nobody_uses_and_leaves_a_newer_one(here, monkeypatch):
    home, asked = here / "h", []
    home.mkdir()
    (home / "awake.json").write_text(json.dumps({"pid": 77, "url": "http://127.0.0.1:5000", "used": 0}))
    monkeypatch.setattr(aivis, "rest", lambda h: asked.append(h) or len(asked) < 3)
    aivis.watch(home, 77, every=0)
    assert len(asked) == 3
    aivis.watch(home, 78, every=0)
    assert len(asked) == 3, "another engine has its own watcher"


def test_an_engine_that_went_away_between_two_lines_is_started_again(here, monkeypatch):
    home, up = here / "h", ["http://127.0.0.1:1", "http://127.0.0.1:2"]
    home.mkdir()
    monkeypatch.setattr(aivis, "start", lambda h: up.pop(0))
    monkeypatch.setattr(aivis, "_answers", lambda url: url.endswith(":2"))

    def get(url, body=None, timeout=10):
        if ":1/" in url:
            raise ConnectionRefusedError
        return b"{}"

    monkeypatch.setattr(aivis, "_get", get)
    assert aivis.say(home, {"a": home / "a.wav"}, "1") == [] and (home / "a.wav").is_file() and up == []


def test_a_voice_picked_by_ear_is_never_chosen_by_price_or_as_a_backup():
    from studio import fallback, workflow

    by_ear = {(p, m) for p, m, _ in paid_voice._models()}
    assert by_ear
    assert workflow._cheapest("voice", {}) not in by_ear
    assert not by_ear & {(r["provider"], r["model"]) for r in fallback.chain("voice", ("fal", "fal-ai/minimax/speech-02-hd"), w={}, live={})["items"]}


V4 = "paid:openrouter:elevenlabs/eleven-v4"


@pytest.fixture
def paid(here, monkeypatch, tmp_path):
    monkeypatch.setattr(ai, "key_for", lambda pid: "k")
    monkeypatch.setattr(paid_voice, "OWN", tmp_path / "voices-added.json")
    monkeypatch.setattr(voice, "SAMPLES", tmp_path / "samples")


def test_a_lesson_in_thai_can_be_read_by_a_voice_that_costs_and_the_service_is_told_the_language(paid, monkeypatch, tmp_path):
    from studio.providers import base, registry

    assert voice.pick("th") is None, "never by itself"
    who = voice.pick("th", f"{V4}:sarah")
    assert who["paid"] and who["lang"] == "th"
    asked = []
    monkeypatch.setattr(ai, "charge", lambda pid, mid, tool, slug, usd, call, **kw: call())
    monkeypatch.setattr(ai, "_generate", lambda item, values: asked.append((item["model"], values)) or {})
    monkeypatch.setattr(ai, "_save_output", lambda item, gen, dest: dest.write_bytes(b"sound"))
    monkeypatch.setattr(ai, "_actual", lambda item, gen: 0.0)
    monkeypatch.setattr(voice, "_clean", lambda src, dest, *a: bool(dest.write_bytes(b"x" * 2000)))
    monkeypatch.setattr(voice, "seconds", lambda p: 1.0)
    assert voice.speak(["ข้าว"], who, 1.0, tmp_path / "v")[1] == []
    assert asked == [("elevenlabs/eleven-v4", {"text": "ข้าว", "voice": "sarah", "lang": "th"})]
    m = registry.model("openrouter", "elevenlabs/eleven-v4")
    options = lambda lang: base.fill(m["input"], {"model": "m", "text": "t", "voice": "v", "lang": lang})["provider"]["options"]["elevenlabs"]  # noqa: E731
    assert options("th")["language_code"] == "th" and "language_code" not in options(None)


def test_a_voice_of_the_service_s_own_library_is_added_by_its_id(paid):
    made = paid_voice.add(V4, " AbCdEfGhIjKlMnOpQrSt ", "Ploy")
    assert made == f"{V4}:AbCdEfGhIjKlMnOpQrSt"
    first = next(v for v in voice.voices("th", paid=True) if v.get("engine") == V4)
    assert (first["id"], first["name"], first["added"]) == (made, "Ploy", True)
    assert voice.like("th", made) == {"th": made} and voice.pick("th", made)["name"] == "Ploy"
    assert next(s for s in paid_voice.lists() if s["id"] == V4)["speakers"][0] == {"v": "AbCdEfGhIjKlMnOpQrSt", "name": "Ploy", "added": True}
    paid_voice.forget(made)
    assert voice.pick("th", made) is None, "never replaced by another one that costs"
    for service, bad in ((V4, "no such"), (V4, "a/../b"), ("paid:openrouter:google/gemini-3.8-flash-tts", "AbCdEfGhIjKlMnOpQrSt"), ("paid:nobody:x", "AbCdEfGhIjKlMnOpQrSt")):
        assert "error" in natural_voice.add({"service": service, "voice": bad})


def test_a_line_heard_in_the_editor_is_not_paid_again_in_the_film(paid, monkeypatch, tmp_path):
    read = []

    def say(lines, who, kept, lang=""):
        for text, dest in lines.items():
            read.append(text)
            dest.write_bytes(b"sound")
            kept(text, dest)
        return [], ""

    monkeypatch.setattr(paid_voice, "say", say)
    monkeypatch.setattr(voice, "_clean", lambda src, dest, *a: bool(dest.write_bytes(b"x" * 2000)))
    monkeypatch.setattr(voice, "seconds", lambda p: 1.0)
    assert "file" in natural_voice.sample({"id": f"{V4}:sarah", "lang": "th", "line": "ข้าว", "paid": True})
    voice.speak(["ข้าว", "ขาว"], voice.pick("th", f"{V4}:sarah"), 0.85, tmp_path / "film")
    assert read == ["ข้าว", "ขาว"]
    assert "Give the line" in natural_voice.sample({"id": f"{V4}:sarah", "lang": "th", "paid": True})["error"]
