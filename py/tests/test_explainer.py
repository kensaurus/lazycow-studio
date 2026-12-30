"""Explainers as a video type (studio.explainer): the script checks in plain words, library references, the draft that
rides the reel pipeline (build, package, review row, posting only once approved), each network's text, and the scene
kinds agreeing with the composition (src/Explainer.tsx). Neutral words only (Cafe Kumo): this file is exported."""
import json
import re

import pytest

from studio import explainer as ex
from studio.config import ROOT


@pytest.fixture
def lib(tmp_path):
    files = {}
    for name in ("a.jpg", "b.mp4", "c.mp4"):
        files[name] = tmp_path / name
        files[name].write_bytes(b"x")
    return {
        101: {"id": 101, "path": str(files["a.jpg"]), "kind": "photo", "duration": None, "person": 0.0, "faces": 0},
        102: {"id": 102, "path": str(files["b.mp4"]), "kind": "video", "duration": 20.0, "person": 0.01, "faces": 0},
        103: {"id": 103, "path": str(files["c.mp4"]), "kind": "video", "duration": 5.0, "person": 0.2, "faces": 1},
    }


def script(**over):
    s = {
        "slug": "cafe-kumo-lunch", "title": "Cafe Kumo のランチ｜3つの数字 #Shorts", "accent": "#2f6b3f", "music": "off",
        "scenes": [
            {"kind": "cover", "sec": 4, "src": "lib:102@1+6", "kicker": "解説 · Explained", "ja": "ランチは\n*12時から*", "en": "Lunch from noon", "big": "12:00"},
            {"kind": "number", "sec": 5, "value": 30, "unit": "席", "ja": "席は*30*", "en": "30 seats", "source": "店のメモ / the shop"},
            {"kind": "icons", "sec": 5, "ja": "ここに*あるもの*", "en": "What is here",
             "items": [{"icon": "mug", "ja": "コーヒー", "en": "coffee"}, {"icon": "wifi", "ja": "Wi-Fi", "en": "wifi"}, {"icon": "sun", "ja": "テラス", "en": "terrace"}]},
            {"kind": "end", "sec": 4, "src": "lib:101", "mascot": "tr", "ja": "また*あした*", "en": "See you tomorrow", "lines": ["Cafe Kumo で検索"]},
        ],
        "yt": "Cafe Kumo のランチの話。", "ig": "Cafe Kumo のランチ。", "tags": ["カフェ", "#ランチ"],
    }
    s.update(over)
    return s


def errors_of(s, lib):
    return ex.check(s, lib=lib)["errors"]


def test_library_references_read_as_a_photo_or_a_clip():
    assert ex.parse_lib("lib:1246") == {"id": 1246}
    assert ex.parse_lib("lib:752@2+8") == {"id": 752, "start": 2.0, "len": 8.0}
    assert ex.parse_lib(" lib:7@1.5+4.25 ") == {"id": 7, "start": 1.5, "len": 4.25}
    for bad in ("lib:", "lib:12@3", "lib:x", "explainer/cover.mp4", "C:/footage/a.mp4", None, 12):
        assert ex.parse_lib(bad) is None


def test_a_good_script_passes_and_lists_its_pictures(lib):
    res = ex.check(script(), lib=lib)
    assert res["ok"], res["errors"]
    assert res["seconds"] == 18 and res["scenes"] == 4
    assert [(m["id"], m["shape"], m.get("start"), m.get("len")) for m in res["media"]] == [(102, "full", 1.0, 6.0), (101, "full", None, None)]


@pytest.mark.parametrize("change, said", [
    (lambda s: s["scenes"][1].update(kind="spiral"), "unknown kind"),
    (lambda s: s["scenes"][0].update(src="lib:999@0+5"), "999 is not in the library"),
    (lambda s: s["scenes"][3].update(src="lib:101@0+3"), "is a photo"),
    (lambda s: s["scenes"][0].update(src="lib:102@18+6"), "runs past the end"),
    (lambda s: s["scenes"][0].update(src="footage/cover.mp4"), "pictures come from the library"),
    (lambda s: s["scenes"][1].update(ja="とても長い見出しがここに入っていて一行には収まりません"), "too long for one line"),
    (lambda s: s["scenes"][1].update(ja="一行目\n二行目\n三行目"), "at most 2 fit"),
    (lambda s: s["scenes"][1].update(ja="*閉じていない"), "odd number of *"),
    (lambda s: s["scenes"][2]["items"][0].update(icon="rocket"), "one of tent"),
    (lambda s: s["scenes"][2].update(items=s["scenes"][2]["items"][:2]), "items has 2; 3 to 6 fit"),
    (lambda s: s["scenes"][1].update(kind="bars", bars=[{"value": -3, "ja": "冬"}, {"value": 2, "ja": "夏"}]), "grow up from zero"),
    (lambda s: s["scenes"][1].update(kind="clock", hours=[{"at": "25:00", "ja": "朝"}, {"at": "09:00", "ja": "昼"}, {"at": "12:00", "ja": "夜"}]), '"at": "07:00"'),
    (lambda s: s["scenes"][1].update(sec=14), "sec must be a number of seconds"),
    (lambda s: s.update(slug="Cafe Kumo"), "slug: lowercase"),
    (lambda s: s.pop("ig"), "ig: missing"),
    (lambda s: s.update(music={"id": "nope.mp3"}), "not a CC0 or public-domain track"),
    (lambda s: s["scenes"][0].update(mascot="middle"), "mascot is for the cover or end"),
])
def test_every_problem_is_said_in_plain_words(lib, change, said, monkeypatch):
    from studio import sound

    monkeypatch.setattr(sound, "library", lambda: [])
    s = script()
    change(s)
    errs = errors_of(s, lib)
    assert any(said in e for e in errs), errs


def test_a_too_short_or_too_long_film_is_refused(lib):
    s = script()
    s["scenes"] = s["scenes"][:3]
    for sc in s["scenes"]:
        sc["sec"] = 3
    assert any("length 9 s" in e for e in errors_of(s, lib))


def test_people_in_a_picture_are_a_warning_not_a_block(lib):
    s = script()
    s["scenes"][0]["src"] = "lib:103@0+5"
    res = ex.check(s, lib=lib)
    assert res["ok"], res["errors"]
    assert any("may show people" in w for w in res["warnings"])
    assert not any("last frame is held" in w for w in res["warnings"])  # 5 s of clip for a 4 s scene
    s["scenes"][0]["sec"] = 6
    res = ex.check(s, lib=lib)
    assert res["ok"] and any("its last frame is held" in w for w in res["warnings"])


def test_the_fact_guard_reads_every_word_shown_or_posted(lib, monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "copy_rules", lambda: {"banned": ["forbidden", "cow"], "noPrices": True, "registered": None, "bare": None})
    s = script()
    s["scenes"][2]["items"][1]["en"] = "a forbidden word"
    s["ig"] = "ランチ ¥500"
    errs = errors_of(s, lib)
    assert any("items[2].en" in e and "forbidden" in e for e in errs)
    assert any(e.startswith("ig:") and "price" in e for e in errs)
    # Latin phrases count as whole words: a "coworking" lounge is not a cow.
    s = script()
    s["scenes"][2]["en"] = "In the coworking lounge"
    assert ex.check(s, lib=lib)["ok"]


def test_scene_kinds_and_icons_agree_with_the_composition():
    tsx = (ROOT / "src" / "Explainer.tsx").read_text(encoding="utf-8")
    union = tsx[tsx.index("export type ExplainerScene"):tsx.index("export type ExplainerProps")]
    lessons = (ROOT / "src" / "lesson.tsx").read_text(encoding="utf-8")
    taught = lessons[lessons.index("export type LessonScene"):lessons.index("export const LESSONS")]
    assert set(re.findall(r'kind: "([a-z]+)"', union + taught)) | {"nogo"} == set(ex.SCENES)
    icons = re.search(r"export const ICONS = \[([^\]]+)\]", tsx).group(1)
    assert re.findall(r'"([a-z]+)"', icons) == list(ex.ICONS)
    for kind in ex.SCENES:
        assert f'case "{kind}"' in tsx or f's.kind === "{kind}"' in lessons, kind


def test_text_width_is_measured_like_the_composition():
    assert abs(ex.text_em("10℃") - 2.12) < 1e-9 and ex.text_em("あいう") == 3 and ex.text_em("*あ*い") == 2
    assert abs(ex.text_em("abc") - 1.68) < 1e-9 and abs(ex.text_em("a b") - 1.42) < 1e-9


def test_a_draft_is_a_project_that_rides_the_reel_pipeline(lib, tmp_path, monkeypatch):
    from studio import projects

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")  # never the studio's own projects folder

    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    out = ex.draft(script(), lib=lib)
    assert out["ok"] and out["saved"]
    p = projects.load("cafe-kumo-lunch")
    assert p["kind"] == "explainer" and p["shots"] == [] and p["title_ja"].startswith("Cafe Kumo")
    assert p["tags"] == ["#カフェ", "#ランチ"]
    assert [b["kind"] for b in p["beats"]] == ["hook", "line", "line", "end"] and p["beats"][0]["startSec"] == 0
    assert p["beats"][-1]["endSec"] == 18 and "*" not in p["beats"][0]["ja"]
    assert json.loads((tmp_path / "scripts" / "cafe-kumo-lunch.json").read_text(encoding="utf-8"))["slug"] == "cafe-kumo-lunch"
    # A reel's slug is never taken over.
    projects.save({"slug": "cafe-reel", "shots": [], "beats": []})
    taken = ex.draft(script(slug="cafe-reel"), lib=lib)
    assert not taken["saved"] and "is a reel already" in taken["errors"][0]
    # A script that does not pass is not saved.
    bad = ex.draft(script(slug="cafe-bad", scenes=[]), lib=lib)
    assert not bad["saved"] and not projects.load("cafe-bad")


def test_a_yes_is_for_the_video_that_was_seen_and_an_agent_never_writes_over_it(lib, tmp_path, monkeypatch):
    from studio import ai, config, projects
    from studio.db import connect

    config.ensure_dirs()
    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    s = script(slug="cafe-kumo-yes", ask=True)

    def approve():
        with connect() as con:
            con.execute("INSERT INTO drafts (slug, status) VALUES (?, 'approved') ON CONFLICT(slug) DO UPDATE SET status = 'approved'", ("story-cafe-kumo-yes",))

    def kept():
        return json.loads((tmp_path / "scripts" / "cafe-kumo-yes.json").read_text(encoding="utf-8"))

    assert ex.draft(s, lib=lib)["saved"]
    approve()
    no = ex.draft({**s, "title": "別の題"}, lib=lib, agent=True)
    assert no["refused"] == "locked" and not no["saved"] and kept()["title"] == s["title"] and ai.locked("cafe-kumo-yes")
    assert "unapproved" not in ex.draft(s, lib=lib) and ai.locked("cafe-kumo-yes"), "the same script again keeps the yes"
    out = ex.draft({**s, "title": "別の題"}, lib=lib)
    assert out["saved"] and out["unapproved"] and not ai.locked("cafe-kumo-yes"), "a person may change it, and says yes again"
    # "Ask me before it goes out" is lifted by a person who unticks it, and by nothing else.
    bare = {k: v for k, v in s.items() if k != "ask"}
    ex.draft(bare, lib=lib)
    assert kept()["ask"] is True, "a page opened earlier, or a program that does not know the box"
    ex.draft({**bare, "ask": False}, lib=lib, agent=True)
    assert kept()["ask"] is True, "an agent cannot lift it"
    ex.draft({**bare, "ask": False}, lib=lib)
    assert not kept()["ask"]
    assert ex.draft(bare, lib=lib, replace=False)["refused"] == "taken" and ex.draft({**bare, "slug": "cafe-kumo-new"}, lib=lib, replace=False)["saved"]


def test_odd_scripts_are_answered_in_words(lib):
    assert any("scenes: a list" in e for e in errors_of(script(scenes=5), lib)) and any("scenes: a list" in e for e in errors_of(script(scenes="abc"), lib))
    s = script()
    s["scenes"][1]["say"] = ""
    assert errors_of(s, lib) == [], "an empty line to say: the words on the screen are read"


def test_a_folder_of_scripts_becomes_drafts_and_says_what_failed(lib, tmp_path, monkeypatch):
    from studio import projects

    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")  # never the studio's own projects folder

    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    monkeypatch.setattr(ex, "lib_rows", lambda ids: lib)
    folder = tmp_path / "in"
    folder.mkdir()
    (folder / "a.json").write_text(json.dumps(script(), ensure_ascii=False), encoding="utf-8")
    (folder / "b.json").write_text("{ not json", encoding="utf-8")
    (folder / "c.json").write_text(json.dumps(script(slug="cafe-two", scenes=[{"kind": "spiral", "sec": 4, "ja": "x"}]), ensure_ascii=False), encoding="utf-8")
    out = ex.add(folder)
    assert out["made"] == ["cafe-kumo-lunch"]
    assert [f["file"] for f in out["failed"]] == ["b.json", "c.json"]
    assert "not valid JSON: line 1" in out["failed"][0]["errors"][0]
    with pytest.raises(FileNotFoundError):
        ex.add(tmp_path / "empty-nothing-here")


def test_a_render_package_and_remix_of_an_explainer_go_to_its_own_pipeline(monkeypatch):
    from studio import reels

    calls = []
    monkeypatch.setattr(reels, "get_reel", lambda slug: {"slug": slug, "kind": "explainer", "shots": [], "beats": []})
    monkeypatch.setattr(ex, "build", lambda slug: calls.append(("build", slug)) or {"slug": slug})
    monkeypatch.setattr(ex, "package", lambda slug, only=None: calls.append(("package", slug, only)) or ["instagram"])
    assert reels.build("cafe-x") == {"slug": "cafe-x"}
    assert reels.remix("cafe-x") == {"slug": "cafe-x"}
    assert reels.package("cafe-x", ["instagram"]) == ["instagram"]
    assert calls == [("build", "cafe-x"), ("build", "cafe-x"), ("package", "cafe-x", ["instagram"])]


def test_an_explainer_is_posted_only_once_a_person_approved_it(tmp_path):
    from studio import publish
    from studio.db import connect

    master = tmp_path / "m.mp4"
    master.write_bytes(b"x")
    ex._register("cafe-approve", master, tmp_path / "hook.jpg", 0, tmp_path / "post.txt")
    assert publish.review_status("cafe-approve") == "rendered"
    with pytest.raises(publish.NotApproved, match="approved"):
        publish.assert_approved("cafe-approve")
    with connect() as con:
        con.execute("UPDATE drafts SET status = 'approved' WHERE slug = 'story-cafe-approve'")
    publish.assert_approved("cafe-approve")  # no error
    ex._register("cafe-approve", master, tmp_path / "hook.jpg", 0, tmp_path / "post.txt")  # a new render: back to review
    assert publish.review_status("cafe-approve") == "rendered"
    with connect() as con:
        assert con.execute("SELECT recipe FROM drafts WHERE slug = 'story-cafe-approve'").fetchone()[0] == "explainer"


def test_the_check_finds_the_pictures_in_the_catalog_itself(tmp_path):
    """As the studio asks: no rows handed in. Every clip was "not in the library", so nothing could be saved (0.46.0 to 0.51.1)."""
    from studio.db import connect

    ids = []
    with connect() as con:
        for name, kind, sec in (("cover.mp4", "video", 20.0), ("end.jpg", "photo", None)):
            (tmp_path / name).write_bytes(b"x")
            ids.append(con.execute("INSERT INTO assets (path, kind, duration) VALUES (?, ?, ?)", (str(tmp_path / name), kind, sec)).lastrowid)
    s = script()
    s["scenes"][0]["src"], s["scenes"][-1]["src"] = f"lib:{ids[0]}@1+6", f"lib:{ids[1]}"
    assert ex.check(s)["errors"] == []


def test_the_networks_an_explainer_goes_to():
    spec = {c["id"]: c for c in json.loads((ROOT / "shared" / "channels.json").read_text(encoding="utf-8"))["channels"]}
    to = {k for k, c in spec.items() if ex.wants({**c, "off": False, "id": k}, 35)}
    assert {"youtube-shorts", "instagram", "facebook", "tiktok", "bluesky"} <= to
    assert not {"linkedin", "gbp", "zenn", "note", "xiaohongshu"} & to  # long cuts, a 30 s limit, articles, no Chinese words
    assert not ex.wants({**spec["instagram"], "id": "instagram", "off": True}, 35)


def test_each_network_gets_its_text_from_the_script(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"link": "https://example.com/", "name": "Cafe Kumo", "nameEn": "Cafe Kumo", "handle": "@cafekumo", "tags": []})
    sc = script()
    reel = {"slug": sc["slug"], "explainer": sc, "tags": ex._tags(sc)}
    yt = ex.post_text(reel, "youtube-shorts")
    assert yt.startswith("TITLE: Cafe Kumo のランチ") and "DESCRIPTION:\nCafe Kumo のランチの話。" in yt
    ig = ex.post_text(reel, "instagram")
    assert ig.startswith("Cafe Kumo のランチ。") and "#カフェ #ランチ" in ig  # tags added when the caption has none
    sc2 = {**sc, "ig": "もう書いた #タグ"}
    assert ex.post_text({**reel, "explainer": sc2}, "instagram").count("#") == 1
    bs = ex.post_text({**reel, "explainer": {**sc, "title": "あ" * 400}}, "bluesky")
    assert len(bs.rstrip("\n")) <= 300 and "utm_source=bluesky" in ex.post_text(reel, "bluesky")


def test_the_overview_names_each_video_type():
    from studio.service import video_type

    assert video_type({"kind": "explainer"}) == "explainer"
    assert video_type({"variant": "site-walk"}) == "walk"
    assert video_type({"variant": "b-explainer"}) == "long"
    assert video_type({}) == "reel"


# ---------- approving by itself (Runs by itself › Approve explainers that pass the fact check, 27 Nov 2026) ----------
def _clean(script):
    """A render of `script` that passed QA, and a check that passed with every number grounded."""
    return {"manifest": {"explainer": {"fingerprint": ex.fingerprint(script)}, "qa": {"9x16": {"ok": True}}},
            "res": {"ok": True, "errors": [], "warnings": ["fact property-elevation: used in 9 other explainers"]}}


def test_an_explainer_is_approved_by_itself_only_when_every_check_holds():
    s = {"slug": "cafe-auto", "scenes": [{"kind": "cover", "ja": "a"}]}
    c = _clean(s)
    assert ex.why_not_approve(script=s, library=s, **c) is None, "a note (a fact used elsewhere) never holds it"
    asks = {**s, "ask": True}
    assert "your own yes" in ex.why_not_approve(script=asks, library=asks, **c), "somebody wants to see it first"
    assert ex.fingerprint(asks) == ex.fingerprint(s), "the picture is the same: no new render"
    changed = {**s, "title": "new"}
    assert "changed after its render" in ex.why_not_approve(script=changed, library=changed, **c)
    assert "library has a newer version" in ex.why_not_approve(script=s, library=changed, **c)
    assert "quality check" in ex.why_not_approve(script=s, library=s, manifest={**c["manifest"], "qa": {"9x16": {"ok": False}}}, res=c["res"])
    assert "quality check" in ex.why_not_approve(script=s, library=s, manifest={**c["manifest"], "qa": {}}, res=c["res"])
    bad = {"ok": False, "errors": ["scene 2: 「15晩」 (15) is not in a fact"], "warnings": []}
    assert ex.why_not_approve(script=s, library=s, manifest=c["manifest"], res=bad).endswith("「15晩」 (15) is not in a fact")
    loose = {"ok": True, "errors": [], "warnings": ["facts: none cited, so 2 number(s) on screen are not checked against the fact registry (…)"]}
    assert "sourced facts" in ex.why_not_approve(script=s, library=s, manifest=c["manifest"], res=loose)
    assert "face" in ex.why_not_approve(script=s, library=s, faces=True, **c)
    assert ex.why_not_approve(script=s, library=s, faces=True, consent=True, **c) is None
    assert ex.why_not_approve(script=None, library=None, **c) == "its script is missing"
    for left in ({"yt": "What this video explains, in two or three sentences."}, {"scenes": [{"kind": "steps", "steps": [{"ja": "はじめにすること"}]}]}):
        sample = {**s, **left}
        assert "sample words" in ex.why_not_approve(script=sample, library=sample, **_clean(sample)), "the studio's own sample words never go out by themselves"
    assert ex.why_not_approve(script=s, library=s, manifest=None, res=c["res"]) == "it is not rendered yet"


def test_a_render_from_before_fingerprints_waits_for_a_new_render():
    """27 Nov: ex-arrival's render started 20 s before its script changed and finished after it, so a file time said
    "current" for a render of the old words. Without the fingerprint it waits."""
    s = {"slug": "cafe-old", "scenes": []}
    old = {"explainer": {}, "qa": {"9x16": {"ok": True}}}
    res = {"ok": True, "errors": [], "warnings": []}
    assert "render it again" in ex.why_not_approve(script=s, library=s, manifest=old, res=res)


def test_approve_checked_approves_what_passes_and_says_why_the_rest_wait(tmp_path, monkeypatch):
    from studio import review_actions
    from studio.db import connect

    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    monkeypatch.setattr(ex, "DATA", tmp_path)
    (tmp_path / "scripts").mkdir()
    good = {"slug": "cafe-good", "scenes": [{"kind": "cover"}]}
    stale = {"slug": "cafe-stale", "scenes": [{"kind": "cover"}]}
    for sc in (good, stale):
        (tmp_path / "scripts" / f"{sc['slug']}.json").write_text(json.dumps(sc), encoding="utf-8")
        d = tmp_path / "renders" / f"story-{sc['slug']}"
        d.mkdir(parents=True)
        fp = ex.fingerprint(sc) if sc is good else "0000000000"
        (d / "manifest.json").write_text(json.dumps({"explainer": {"fingerprint": fp}, "qa": {"9x16": {"ok": True}}}), encoding="utf-8")
        ex._register(sc["slug"], tmp_path / "m.mp4", tmp_path / "hook.jpg", 0, tmp_path / "post.txt")
    with connect() as con:  # another test's rendered explainer in the shared catalog is not ours to judge here
        con.execute("UPDATE drafts SET status = 'approved' WHERE recipe = 'explainer' AND slug NOT IN ('story-cafe-good', 'story-cafe-stale')")
    monkeypatch.setattr(ex, "script_of", lambda slug: {"cafe-good": good, "cafe-stale": stale}.get(slug))
    monkeypatch.setattr(ex, "check", lambda script, **k: {"ok": True, "errors": [], "warnings": []})
    done = []
    monkeypatch.setattr(review_actions, "approve", lambda slug: done.append(slug))
    dry = ex.approve_checked(dry=True)
    assert dry == {"approved": ["cafe-good"], "held": [{"slug": "cafe-stale", "why": "the script changed after its render: render it again"}], "dry": True}
    assert done == [], "a dry run changes nothing"
    wait = ex.approve_checked(dry=True, rendering=["cafe-good"])
    assert wait["approved"] == [] and {"slug": "cafe-good", "why": "a new render is queued: it waits for that one"} in wait["held"]
    out = ex.approve_checked()
    assert out["approved"] == ["cafe-good"] and done == ["story-cafe-good"]
    assert [h["slug"] for h in out["held"]] == ["cafe-stale"]


def test_big_number_widths_are_the_fonts_own():
    """src/Explainer.tsx sizes a compare value (a 480 px column) and a bar's label by delaEm, the Dela Gothic One widths.
    27 Nov 2026: by textEm's 0.56 a digit, "18:00" got 150 px and ran off the right edge (ex-if-hurt); the font's digits
    are 0.59-0.92 em. Each width in the table is the font's own, within 0.01 em."""
    from PIL import ImageFont

    src = (ROOT / "src" / "Explainer.tsx").read_text(encoding="utf-8")
    table = dict(re.findall(r'"(.)": (0\.\d+)', src.split("const DELA_W", 1)[1].split("};", 1)[0]))
    assert set("0123456789:,.+-") <= set(table), table
    font = ImageFont.truetype(str(ROOT / "public" / "fonts" / "DelaGothicOne-Regular.ttf"), 1000)
    for ch, em in table.items():
        if ch.strip():
            assert abs(font.getlength(ch) / 1000 - float(em)) <= 0.01, (ch, em, font.getlength(ch) / 1000)
    assert "Math.floor(430 / Math.max(1, delaEm(w.value)))" in src, "the compare value is sized by the font's widths"
    assert "delaEm(label)" in src, "so is a bar's label"


def test_a_render_of_a_changed_script_records_when_it_changed(tmp_path):
    """2 Dec 2026: ex-onsen-heights got a new opening picture after its YouTube booking, and nothing marked the booking
    as holding the earlier video. The render now keeps when its script last changed (service.py scriptAt)."""
    import json

    m = tmp_path / "manifest.json"
    assert ex.script_changed_at(m, "fp-a") is None, "a first render has nothing to differ from"
    m.write_text(json.dumps({"explainer": {"fingerprint": "fp-a"}}), encoding="utf-8")
    assert ex.script_changed_at(m, "fp-a") is None, "the same script rendered again is no change"
    at = ex.script_changed_at(m, "fp-b")
    assert at and "T" in at and ("+" in at or at.endswith("Z")), "a changed script: now, with its offset"
    m.write_text(json.dumps({"explainer": {"fingerprint": "fp-b", "changedAt": at}}), encoding="utf-8")
    assert ex.script_changed_at(m, "fp-b") == at, "rendering it again keeps when it changed"
    m.write_text("{not json", encoding="utf-8")
    assert ex.script_changed_at(m, "fp-b") is None


def test_a_post_that_carries_the_link_does_not_send_people_to_the_profile(monkeypatch):
    """15 Dec 2026: a LINE message said "see the link in our profile" right above the link itself."""
    monkeypatch.setattr(ex, "_link", lambda ch: f"https://example.com/?utm_source={ch}")
    reel = {"slug": "ex-a", "tags": [], "explainer": {"slug": "ex-a", "title": "T", "yt": "Y", "ig": "本文です。\n\nくわしくはプロフィールのリンクから。"}}
    for ch in ("line-oa", "line-voom", "pinterest", "threads"):
        text = ex.post_text(reel, ch)
        assert "プロフィール" not in text and "本文です。" in text and "https://example.com/" in text, ch
    assert "プロフィールのリンク" in ex.post_text(reel, "instagram")  # links do not open there: the profile carries it
    assert ex.without_profile_link("Body.\n\nMore at the link in bio.") == "Body."
    assert ex.without_profile_link("くわしくはプロフィールのリンクから。") == "くわしくはプロフィールのリンクから。"  # never an empty post
    monkeypatch.setattr(ex, "_link", lambda ch: "")
    assert "プロフィール" in ex.post_text(reel, "line-oa")  # no link of its own: the line is still true


def test_a_draft_made_by_mistake_goes_to_the_removed_folder_and_can_come_back(lib, monkeypatch, tmp_path):
    from studio import config, projects

    config.ensure_dirs()
    monkeypatch.setattr(ex, "DATA", tmp_path)
    monkeypatch.setattr(ex, "SCRIPTS", tmp_path / "scripts")
    monkeypatch.setattr(projects, "DIR", tmp_path / "projects")
    s = script()
    s["scenes"][-1]["ending"] = "page"  # else a new film is given one
    assert ex.draft(s, lib=lib)["saved"]
    out = ex.discard(s["slug"])
    assert out["removed"] and out["script"]["scenes"] == s["scenes"]
    assert not (tmp_path / "scripts" / f"{s['slug']}.json").exists() and projects.load(s["slug"]) is None
    assert sorted(f.name for f in (tmp_path / "explainers" / "removed").rglob("*.json")) == ["project.json", "script.json"]
    assert ex.draft(out["script"], lib=lib)["saved"], "saving the script again puts it back"
    (tmp_path / "renders" / f"story-{s['slug']}").mkdir(parents=True)
    (tmp_path / "renders" / f"story-{s['slug']}" / "manifest.json").write_text("{}", encoding="utf-8")
    assert not ex.discard(s["slug"])["removed"] and projects.load(s["slug"]), "one that was made stays"
    assert not ex.discard("no-such-one")["removed"]


def test_a_drawn_scene_and_a_line_end_are_warned_about_in_the_check(lib):
    drawn = {"kind": "draw", "sec": 4, "ja": "日の出のあと\nも、冷える", "sky": "day", "ground": "grass",
             "things": [{"is": "thermometer", "x": 30, "y": 70, "do": "grow"}, {"is": "label", "x": 33, "y": 58, "text": "3℃"}]}
    s = script()
    s["scenes"][1:1] = [drawn]
    got = ex.check(s, lib=lib, facts={}, others=[])["warnings"]
    assert any("scene 2 (draw): the words 「3℃」 stand on the thermometer" in w for w in got)
    assert not any("breaks inside a phrase" in w for w in got), "this one is mended when it is drawn, so nobody is asked"
