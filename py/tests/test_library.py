"""Studio outputs never come back as footage; events come from dated folders; place reads GPS before names."""
from pathlib import Path

from studio.config import SOURCE
from studio.ingest import is_output
from studio.library import event_dir, event_of, place_from

# A neutral project's home place (the example business, Cafe Kumo), passed to place_from so the rules, not one
# project's own names and away list, are what is tested.
HOME = {"lat": 0.0, "lon": 0.0, "radiusKm": 2, "awayEvents": ["20250621_Forest-Office", "20250807_cafe-kumo-summer-fair"],
        "names": ["kumo", "雲"]}


def test_outputs_are_not_footage():
    assert is_output(SOURCE / "cafe-kumo-edits" / "drafts" / "20261107" / "view" / "x" / "a.mp4")
    assert is_output(SOURCE / "ready" / "20261021_DJI_0814_autumn_lunch_tour_reel_9x16_v2.mp4")
    assert not is_output(SOURCE / "2026" / "202610- cafe-kumo-phone" / "VID_1.mp4")


def test_a_finished_edit_beside_footage_is_not_footage():
    assert is_output(SOURCE / "2026" / "202610- cafe-kumo-phone" / "DJI_0845_kite_reel_9x16_v3.mp4")
    assert not is_output(SOURCE / "2026" / "202610- cafe-kumo-phone" / "DJI_0845.MP4")


def test_event_from_folder():
    name, date = event_of(SOURCE / "2026" / "20260719_cafe-kumo-preopening_guest-crew" / "VID_1.mp4")
    assert name.startswith("20260719")
    assert date == "2026-07-19"
    assert event_of(Path(r"C:\elsewhere\x.jpg"))[1] is None


def test_the_media_root_name_does_not_make_footage_local():
    # The media root is often named after the place (20_cafe-kumo); only the event folder's own name counts.
    canon = SOURCE / "2025" / "20250621_Forest-Office" / "canon" / "IMG_8156.JPG"
    assert Path(event_dir(canon)).name == "20250621_forest-office"
    # A neutral event name, so the GPS rules (not the owner list) are what is tested.
    assert place_from(None, (0, 0), (0, 0), "20250621_some-other-trip", home=HOME) == "unknown"
    assert place_from(None, (0, 0), (0, 0), Path(event_dir(canon)).name, home=HOME) == "away (owner)"


def test_a_sibling_folder_with_far_gps_marks_the_event_away():
    # canon/ has no GPS; the same trip's dji/ folder has 23 fixes away from the home place.
    assert place_from(None, (0, 0), (0, 23), "20250621_some-other-trip", home=HOME) == "away (event)"
    assert place_from(None, (0, 0), (0, 0), "202610- cafe-kumo-phone", home=HOME) == "ranch (folder name)"
    assert place_from(None, (0, 0), (0, 3), "20260101_kumo-trip", home=HOME) == "away (event)"
    assert place_from(1, (0, 9), (0, 9), "x", home=HOME) == "ranch"


def test_an_event_the_owner_called_off_site_outranks_a_stray_gps_fix():
    # A summer-fair still carries a fix inside 2 km; the owner says the event was not at the cafe.
    assert place_from(1, (1, 0), (1, 282), "20250807_cafe-kumo-summer-fair", home=HOME) == "away (owner)"
    assert place_from(1, (1, 0), (1, 0), "20260719_cafe-kumo-preopening_guest-crew", home=HOME) == "ranch"


def test_footage_from_the_trip_there_is_not_the_ranch():
    # A pre-opening event folder holds a train window and a roadside station from 07-17.
    event = "20260719_cafe-kumo-preopening_guest-crew"
    assert place_from(None, (5, 0), (5, 0), event, captured="2026-07-17T11:18:56", event_date="2026-07-19", home=HOME) == "unknown (before the event)"
    assert place_from(None, (5, 0), (5, 0), event, captured="2026-07-18T20:00:00", event_date="2026-07-19", home=HOME) == "ranch (folder)"
    assert place_from(1, (0, 0), (0, 0), event, captured="2026-07-17T11:18:56", event_date="2026-07-19", home=HOME) == "ranch"


def test_a_file_name_finds_that_file_not_pictures_like_its_words(monkeypatch):
    import numpy as np

    from studio import library

    def row(i, name):
        return ({"id": i, "file": name, "kind": "photo", "is360": False, "place": "", "faces": 0, "person": 0, "usedIn": [],
                 "season": "", "top": [], "tagsJa": [], "tags": [], "thumbs": [], "event": "", "captured": f"2026-01-0{i}"}, np.ones(4))
    monkeypatch.setattr(library, "_base_items", lambda: [row(1, "IMG_0412.jpg"), row(2, "IMG_0413.jpg"), row(3, "DJI_0001.MP4")])
    monkeypatch.setattr(library, "text_embedding", lambda q: (_ for _ in ()).throw(AssertionError("no picture search for a file name")))
    assert [i["file"] for i in library.items("img_0413.JPG")] == ["IMG_0413.jpg"]
    assert [i["file"] for i in library.items(" DJI_0001.MP4 ")] == ["DJI_0001.MP4"]


def test_a_day_or_a_part_of_a_file_name_finds_those_files(monkeypatch):
    import numpy as np

    from studio import library

    def row(i, name, captured, event=""):
        return ({"id": i, "file": name, "kind": "video", "is360": False, "place": "", "faces": 0, "person": 0, "usedIn": [],
                 "season": "", "top": [], "tagsJa": [], "tags": [], "thumbs": [], "event": event, "captured": captured}, np.ones(4))
    monkeypatch.setenv("STUDIO_TZ", "Asia/Tokyo")
    monkeypatch.setattr(library, "_base_items", lambda: [
        row(1, "VID_A.mp4", "2026-10-19T20:00:00Z"), row(2, "IMG_0412.jpg", "2026-10-20T03:53:42.000000Z"), row(3, "DJI_0412.MP4", "2025-10-02T03:00:00Z", "20251002-lake")])
    monkeypatch.setattr(library, "text_embedding", lambda q: (_ for _ in ()).throw(AssertionError("no picture search for a day or a name")))
    found = lambda q: sorted(i["id"] for i in library.items(q))  # noqa: E731
    assert found("2026-10-20") == [1, 2], "05:00 in Japan on the 20th is still the 19th in UTC"
    assert found("20261020") == found("10月20日") == [1, 2]
    assert found("2025-10") == [3]
    assert found("0412") == [2, 3]
    assert found("20251002-la") == [3]
    assert library._named("campfire") is None, "a word is what the picture shows"


def test_loose_files_belong_to_their_folder():
    """Seven videos straight in the footage folder were seven "folders", each called after its file (2 Jan 2027)."""
    assert event_of(SOURCE / "IMG_3007.mp4") == (SOURCE.name, None)
    assert event_of(SOURCE / "20270102_snow.mp4") == (SOURCE.name, "2027-01-02")
    assert event_of(SOURCE / "snow" / "IMG_1.mp4")[0] == "snow"
