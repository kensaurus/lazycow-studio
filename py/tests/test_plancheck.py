"""The plan check before a render (BL-243, studio.plancheck): lines too fast to read, repeated pictures, a metronome
rhythm and machine-written words are found; each project sets the level and every threshold; "refuse" stops a render."""
import pytest

from studio import plancheck, tells


@pytest.fixture(autouse=True)
def cfg(tmp_path, monkeypatch):
    monkeypatch.setattr(plancheck, "SETTINGS", tmp_path / "plancheck.json")
    monkeypatch.setattr(tells, "SETTINGS", tmp_path / "tells.json")
    return tmp_path


def reel(beats=None, shots=None):
    return {"slug": "r1", "beats": beats or [{"kind": "hook", "ja": "朝6時、パンを焼く。", "en": "Bread at 6.", "startSec": 0, "endSec": 3}],
            "shots": shots or [{"src": f"{k}.mp4", "sec": s, "role": r} for k, (s, r) in enumerate(
                [(3, "a cow at a gate"), (2, "a tent at dusk"), (3.5, "bread on a table"), (2.5, "a lake in fog")])]}


def part(out, pid):
    return next(p for p in out["parts"] if p["id"] == pid)


def test_a_plain_plan_is_ok():
    out = plancheck.check(reel())
    assert out["verdict"] == "ok" and [p["verdict"] for p in out["parts"]] == ["ok"] * 4


def test_a_line_too_fast_to_read_is_found_per_script():
    fast = [{"kind": "line", "ja": "東京から来て、山で働いて、山で寝る毎日。", "en": "Come from Tokyo, work in the hills and sleep in the hills every day.", "startSec": 0, "endSec": 2}]
    r = part(plancheck.check(reel(beats=fast)), "reading")
    assert r["verdict"] == "fix" and {i["limit"] for i in r["items"]} == {4.0, 20.0}
    assert "give it" in r["items"][0]["says"]


def test_a_project_sets_its_own_reading_speed():
    line = [{"kind": "line", "ja": "パンは毎朝焼きます。", "en": "", "startSec": 0, "endSec": 2}]  # 10 characters in 2 s
    assert part(plancheck.check(reel(beats=line)), "reading")["verdict"] == "look"
    plancheck.save_settings({"ja_cps": 6})
    assert part(plancheck.check(reel(beats=line)), "reading")["verdict"] == "ok"


def test_repeated_pictures_read_as_a_slideshow():
    shots = [{"src": f"{k}.mp4", "sec": 3, "role": r} for k, r in enumerate([
        "auto: a wide view of an open grass field (match 0.28)", "auto: a wide open grass field (match 0.27)",
        "auto: open grass fields (match 0.3)", "auto: a cow at a gate (match 0.3)"])]
    s = part(plancheck.check(reel(shots=shots)), "same")
    assert s["verdict"] == "fix" and [i["shot"] for i in s["items"]] == [2, 3]


def test_the_name_of_a_chosen_file_is_no_picture():
    """25 Dec 2026: "chosen: IMG_20251220_122605.jpg" read as the words chosen, img, jpg: six different photos "repeated"."""
    shots = [{"src": f"IMG_{k}.jpg", "sec": 1.5, "role": f"chosen: IMG_2025{k}_12.jpg"} for k in range(6)]
    assert part(plancheck.check(reel(shots=shots)), "same")["verdict"] == "ok"


def test_shots_without_descriptions_are_not_judged():
    shots = [{"src": f"{k}.mp4", "sec": 3} for k in range(5)]
    assert part(plancheck.check(reel(shots=shots)), "same")["verdict"] == "ok"


def test_a_metronome_is_only_ever_a_look():
    shots = [{"src": f"{k}.mp4", "sec": 3, "role": f"thing {k}"} for k in range(6)]
    r = part(plancheck.check(reel(shots=shots)), "rhythm")
    assert r["verdict"] == "look" and r["cv"] == 0


def test_machine_written_words_follow_the_words_level():
    beats = [{"kind": "hook", "ja": "特別なひとときを。", "en": "", "startSec": 0, "endSec": 4}]
    assert part(plancheck.check(reel(beats=beats)), "words")["verdict"] == "look"
    tells.save_settings({"level": "strict"})
    assert part(plancheck.check(reel(beats=beats)), "words")["verdict"] == "fix"


def test_refuse_stops_a_render_with_a_fix_and_warn_only_logs(capsys):
    fast = [{"kind": "line", "ja": "東京から来て、山で働いて、山で寝る毎日。", "en": "", "startSec": 0, "endSec": 2}]
    plancheck.gate(reel(beats=fast))
    assert "PLAN fix: reading" in capsys.readouterr().out
    plancheck.save_settings({"level": "refuse"})
    with pytest.raises(RuntimeError, match="refuses this render"):
        plancheck.gate(reel(beats=fast))
    plancheck.save_settings({"level": "off"})
    assert plancheck.gate(reel(beats=fast))["parts"] == []


def test_settings_refuse_nonsense():
    with pytest.raises(ValueError, match="level"):
        plancheck.save_settings({"level": "loud"})
    with pytest.raises(ValueError, match="ja_cps"):
        plancheck.save_settings({"ja_cps": 0})
    with pytest.raises(ValueError, match="same_fix"):
        plancheck.save_settings({"same_look": 0.5, "same_fix": 0.3})
    assert plancheck.view()["defaults"]["latin_cps"] == 20.0


def test_the_sign_off_card_is_not_timed_as_reading():
    end = [{"kind": "end", "ja": "雲カフェ Cafe Kumo", "en": "", "startSec": 0, "endSec": 1.4}]
    assert part(plancheck.check(reel(beats=end)), "reading")["verdict"] == "ok"
