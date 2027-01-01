"""A reel as an OpenTimelineIO file (studio.otio, BL-015): the fields of the published schema, clips that add up, words as markers."""
import json
from pathlib import Path

import pytest

from studio import otio

HERE = Path(__file__).resolve().parent


def shot(k: int, sec: float, start: float, speed: float = 1.0, **more) -> dict:
    return {"i": k, "file": f"パン {k}.mov", "path": str(HERE / f"パン {k}.mov"), "role": "make", "sec": sec, "in": start, "speed": speed,
            "timelineStart": 0, "source": {"duration": 12.5}, **more}


def reel(**more) -> dict:
    return {"slug": "bread-1230", "title": "焼きたて", "shots": [shot(0, 1.37, 2.0), shot(1, 1.37, 0.5, 0.5), shot(2, 1.37, 3.0, source={"duration": 0})],
            "beats": [{"kind": "hook", "ja": "朝の\nパン", "en": "Morning bread", "startSec": 0.0, "endSec": 1.2}, {"kind": "end", "ja": "", "en": "", "startSec": 3.0, "endSec": 4.0},
                      {"kind": "line", "ja": "", "en": "At eight", "startSec": 1.5, "endSec": 2.5}], **more}


# What the published schema lists for each type used here (docs: otio-serialized-schema.md, read 2027-01-01). A reader fills in what is missing.
ITEM = {"OTIO_SCHEMA", "metadata", "name", "source_range", "effects", "markers", "enabled", "color"}
FIELDS = {
    "Timeline.1": {"OTIO_SCHEMA", "metadata", "name", "global_start_time", "tracks"}, "Stack.1": ITEM | {"children"}, "Track.1": ITEM | {"children", "kind"},
    "Clip.2": ITEM | {"media_references", "active_media_reference_key"}, "Gap.1": ITEM,
    "ExternalReference.1": {"OTIO_SCHEMA", "metadata", "name", "available_range", "available_image_bounds", "target_url"},
    "LinearTimeWarp.1": {"OTIO_SCHEMA", "metadata", "name", "effect_name", "enabled", "time_scalar"},
    "Marker.2": {"OTIO_SCHEMA", "metadata", "name", "color", "marked_range", "comment"},
    "TimeRange.1": {"OTIO_SCHEMA", "start_time", "duration"}, "RationalTime.1": {"OTIO_SCHEMA", "rate", "value"},
}


def walk(x):
    if isinstance(x, dict):
        if "OTIO_SCHEMA" in x:
            yield x
        for v in x.values():
            yield from walk(v)
    elif isinstance(x, list):
        for v in x:
            yield from walk(v)


def test_every_object_has_only_the_fields_of_its_schema():
    made = json.loads(json.dumps(otio.timeline(reel(layers=[{"path": str(HERE / "top.mov"), "at": 2.0, "sec": 1.0, "in": 0.0}]))))
    kinds = [o["OTIO_SCHEMA"] for o in walk(made)]
    assert set(kinds) == set(FIELDS), "every type this writes is in the list, and the list has no other"
    for o in walk(made):
        assert set(o) <= FIELDS[o["OTIO_SCHEMA"]], o["OTIO_SCHEMA"]


def test_clips_carry_their_file_in_point_length_and_speed_and_add_up():
    made = otio.timeline(reel())
    clips = made["tracks"]["children"][0]["children"]
    at = [(c["source_range"]["start_time"]["value"], c["source_range"]["duration"]["value"]) for c in clips]
    assert [a for a, _ in at] == [60, 15, 90]
    assert sum(d for _, d in at) == round(3 * 1.37 * 30), "rounded from the start: no drift"
    media = [c["media_references"][c["active_media_reference_key"]] for c in clips]
    assert media[0]["target_url"].startswith("file:///") and " " not in media[0]["target_url"] and media[0]["target_url"].endswith("%200.mov")
    assert media[0]["available_range"]["duration"]["value"] == 375 and media[2]["available_range"] is None
    assert [[e["time_scalar"] for e in c["effects"]] for c in clips] == [[], [0.5], []]


def test_the_words_are_markers_on_the_timeline():
    marks = otio.timeline(reel())["tracks"]["markers"]
    assert [(m["name"], m["comment"]) for m in marks] == [("朝の パン", "Morning bread"), ("At eight", "")]
    assert (marks[1]["marked_range"]["start_time"]["value"], marks[1]["marked_range"]["duration"]["value"]) == (45, 30)


def test_pictures_laid_over_it_stand_on_tracks_above_at_their_time():
    def over(at, sec):
        return {"path": str(HERE / f"{at}.mov"), "at": at, "sec": sec, "in": 0.0}

    tracks = otio.timeline(reel(layers=[over(1.0, 1.0), over(1.5, 1.0), over(3.0, 0.5)]))["tracks"]["children"]
    assert [[(c["OTIO_SCHEMA"], c["source_range"]["duration"]["value"]) for c in t["children"]] for t in tracks[1:]] == [
        [("Gap.1", 30), ("Clip.2", 30), ("Gap.1", 30), ("Clip.2", 15)], [("Gap.1", 45), ("Clip.2", 30)]]


def test_a_drawn_video_or_one_not_made_says_so(monkeypatch, tmp_path):
    from studio import config

    with pytest.raises(ValueError, match="drawn"):
        otio.timeline({"shots": [{"path": "a.mov", "sec": 2, "in": 0}]})
    monkeypatch.setattr(config, "DATA", tmp_path)
    with pytest.raises(ValueError, match="no finished video"):
        otio.export("bread-1230")
