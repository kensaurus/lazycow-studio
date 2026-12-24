"""A project as one file: what goes in, what never does, and what another project gets (studio.bundle)."""
import json
import sqlite3
import zipfile

import pytest

from studio import bundle, mushi_link, product, sources, wording

PNG, JPG, MP4 = b"\x89PNG\r\n\x1a\n" + b"0" * 40, b"\xff\xd8\xff" + b"0" * 40, b"\0\0\0\x18ftypisom" + b"0" * 40
MUSHI = "11111111-2222-4333-8444-555555555555"


@pytest.fixture
def at(tmp_path, monkeypatch):
    """at(name): the studio opens that project's folders."""
    def go(name):
        data = tmp_path / name
        for d in ("product", "projects", "footage"):
            (data / d).mkdir(parents=True, exist_ok=True)
        for mod in (bundle, mushi_link):
            monkeypatch.setattr(mod, "DATA", data)
            monkeypatch.setattr(mod, "HOME", data / "product")
        monkeypatch.setattr(product, "HOME", data / "product")
        monkeypatch.setattr(bundle, "PROJECTS", data / "projects")
        monkeypatch.setattr(bundle, "SOURCE", data / "footage")
        monkeypatch.setattr(bundle, "extra_sources", lambda: [])
        monkeypatch.setattr(wording, "WORDS", data / "words.json")
        monkeypatch.setattr("studio.db.catalog_path", lambda: data / "catalog.sqlite")
        monkeypatch.setattr(sources, "add", lambda path, mode, label: (data / "added.txt").write_text(path, encoding="utf-8"))
        return data
    return go


def put(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(value) if isinstance(value, bytes) else path.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")


def fill(data, picture=PNG):
    app = data / "product" / "demo"
    put(app / "files" / "s-home.png", picture)
    put(app / "renders" / "social-9x16.mp4", MP4)
    put(app / "renders" / "social-9x16.json", {"id": "pv-demo--social-9x16", "kit": "demo", "preset": "social-9x16", "file": str(app / "renders" / "social-9x16.mp4"), "seconds": 15})
    put(app / "renders" / "social-9x16-props.json", {"private": str(data)})
    put(app / "kit.json", {"name": "demo", "app": {"name": "Demo"}, "source": {"from": str(data / "manifest.json")}, "screens": [{"id": "home", "after": {"file": "s-home.png"}}], "recordings": [],
                           "mushi": {"project": MUSHI, "auto": True}})
    put(data / "projects" / "demo-how.json", {"slug": "demo-how", "kind": "explainer", "title_ja": "How", "explainer": {"src": "app:demo/home"}})
    put(data / "renders" / "story-demo-how" / "demo-how_9x16.mp4", MP4)
    put(data / "renders" / "story-demo-how" / "manifest.json", {"file": str(data / "renders" / "story-demo-how" / "x.mp4"), "music": "C:\\Users\\someone\\song.mp3"})
    put(data / "footage" / "cup.mp4", MP4)
    put(data / "projects" / "cup-1.json", {"slug": "cup-1", "title_ja": "Cup", "trace": {"p": str(data)}, "shots": [{"src": "cup.mp4", "sec": 2}]})
    put(data / "words.json", {"lines": [{"id": "a", "ja": "朝の一杯"}]})
    put(data / "secrets" / "token.bin", b"secret")


def test_a_file_for_someone_else_holds_no_key_and_no_path_of_this_computer(at, tmp_path):
    fill(at("one"))
    out = tmp_path / "p.zip"
    got = bundle.pack({"out": str(out), "name": "One"})
    with zipfile.ZipFile(out) as z:
        names, said = z.namelist(), b"".join(z.read(n) for n in z.namelist() if n.endswith(".json")).decode()
    assert got["apps"] == 1 and got["keys"] == {} and "apps/demo/renders/social-9x16.mp4" in names and "explainers/demo-how/demo-how_9x16.mp4" in names
    assert str(tmp_path).replace("\\", "\\\\") not in said and str(tmp_path) not in said and "someone" not in said and MUSHI not in said and "trace" not in said
    assert not any("secret" in n or "footage" in n or "props" in n for n in names)


def test_an_explainer_made_in_another_folder_keeps_its_own_files(at, tmp_path):
    fill(one := at("one"))
    put(one / "renders" / "story-demo-how" / "manifest.json", {"outputs": {"9x16": "D:\\made\\elsewhere\\demo-how_9x16.mp4"}, "title": "demo-how", "music": "C:\\x\\song.mp3"})
    bundle.pack({"out": str(tmp_path / "p.zip"), "name": "One", "near": True})
    two = at("two")
    bundle.unpack({"file": str(tmp_path / "p.zip"), "plans": True})
    got = json.loads((two / "renders" / "story-demo-how" / "manifest.json").read_text(encoding="utf-8"))
    assert got == {"outputs": {"9x16": str(two / "renders" / "story-demo-how" / "demo-how_9x16.mp4")}, "title": "demo-how", "music": "song.mp3"}


def test_a_merge_adds_everything_once_and_replaces_nothing(at, tmp_path, monkeypatch):
    monkeypatch.setattr(mushi_link, "_key", lambda project: "a-long-enough-key")
    kept = []
    monkeypatch.setattr(mushi_link, "keep_key", lambda project, key, data=None: kept.append((project, key)))
    fill(one := at("one"))
    out = tmp_path / "p.zip"
    p = bundle.pack({"out": str(out), "name": "One", "near": True})
    two = at("two")
    put(two / "product" / "demo" / "files" / "s-home.png", PNG + b"other")
    put(two / "product" / "demo" / "kit.json", {"name": "demo", "app": {"name": "Another"}, "screens": [], "recordings": []})
    put(two / "projects" / "cup-1.json", {"slug": "cup-1", "title_ja": "Another cup", "shots": []})
    ask = {"file": str(out), "plans": True, "keys": p["keys"], "footage": p["footage"]}
    got = bundle.unpack(ask)
    read = lambda *w: json.loads(two.joinpath(*w).read_text(encoding="utf-8"))  # noqa: E731
    assert [a["name"] for a in got["apps"]] == ["demo-2"] and (got["reels"], got["explainers"], got["words"]) == (1, 1, 1)
    assert read("product", "demo", "kit.json")["app"]["name"] == "Another" and read("projects", "cup-1.json")["title_ja"] == "Another cup"
    assert read("projects", "demo-how.json")["explainer"]["src"] == "app:demo-2/home"
    assert read("product", "demo-2", "renders", "social-9x16.json")["file"] == str(two / "product" / "demo-2" / "renders" / "social-9x16.mp4")
    assert read("projects", "cup-2.json")["shots"][0]["src"] == str(one / "footage" / "cup.mp4") and (two / "added.txt").read_text(encoding="utf-8") == str(one / "footage")
    assert read("renders", "story-demo-how", "manifest.json")["file"] == str(two / "renders" / "story-demo-how" / "x.mp4")
    assert kept == [(MUSHI, "a-long-enough-key")] and read("product", "demo-2", "kit.json")["mushi"]["project"] == MUSHI
    again = bundle.unpack(ask)
    assert not again["apps"] and (again["reels"], again["explainers"], again["words"], again["same"]) == (0, 0, 0, 3)


def test_an_app_that_moved_leaves_with_its_explainer_but_a_posted_one_stays(at, monkeypatch):
    monkeypatch.setattr(mushi_link, "_drop_key", lambda project: None)
    data = at("one")
    for posted in (True, False):
        fill(data)
        with sqlite3.connect(data / "catalog.sqlite") as con:
            con.execute("DROP TABLE IF EXISTS posts")
            con.execute("CREATE TABLE posts (slug TEXT)")
            con.execute("INSERT INTO posts VALUES (?)", ("demo-how" if posted else "cup-1",))
        con.close()
        assert bundle.remove({"app": "demo"})["stayed"] == int(posted)
        assert (data / "projects" / "demo-how.json").exists() is posted and not (data / "product" / "demo").exists() and (data / "projects" / "cup-1.json").exists()


@pytest.mark.parametrize("name, body", [("apps/demo/files/../../../evil.png", PNG), ("apps/demo/files/run.exe", b"MZ"), ("apps/../x/kit.json", b"{}"), ("apps/demo/other/a.png", PNG)])
def test_a_file_that_has_no_place_in_a_project_is_left_out(at, tmp_path, name, body):
    out, data = tmp_path / "p.zip", at("one")
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("project.json", json.dumps({"format": bundle.FORMAT, "version": 1}))
        z.writestr(name, body)
    assert bundle.unpack({"file": str(out), "plans": True})["apps"] == [] and not list(data.rglob("evil*")) and not list(tmp_path.glob("evil*"))


def test_a_kit_that_names_a_file_elsewhere_or_a_picture_that_is_none_is_refused(at, tmp_path):
    data = at("one")
    for i, (named, picture) in enumerate((("../../secrets/token.bin", PNG), ("s-a.png", b"<script>"))):
        out = tmp_path / f"{i}.zip"
        with zipfile.ZipFile(out, "w") as z:
            z.writestr("project.json", json.dumps({"format": bundle.FORMAT, "version": 1}))
            z.writestr("apps/bad/kit.json", json.dumps({"name": "bad", "app": {"name": "Bad"}, "screens": [{"after": {"file": named}}], "recordings": []}))
            z.writestr("apps/bad/files/s-a.png", picture)
        if i:
            with pytest.raises(bundle.KitError, match="not what its name says"):
                bundle.unpack({"file": str(out)})
        else:
            assert bundle.unpack({"file": str(out)})["skipped"] == 1
    assert not list((data / "product").iterdir())


def test_something_else_is_not_a_project_file(at, tmp_path):
    at("one")
    (tmp_path / "x.zip").write_bytes(b"hello")
    with pytest.raises(bundle.KitError, match="not a Lazycow project file"):
        bundle.look({"file": str(tmp_path / "x.zip")})


@pytest.mark.parametrize("change", ["voice", "video", "settings", "explainer", "review"])
def test_an_app_worked_on_after_it_was_copied_comes_as_its_own(at, tmp_path, monkeypatch, change):
    """A move takes the original away, so "the same app is there already" must mean all of it is (reviewed 22 Dec 2026)."""
    monkeypatch.setattr(mushi_link, "_key", lambda project: "a-long-enough-key")
    monkeypatch.setattr(mushi_link, "keep_key", lambda project, key, data=None: None)
    ask = {"out": str(tmp_path / "a.zip"), "app": "demo", "near": True}
    fill(one := at("one"))
    bundle.pack(ask)
    two = at("two")
    assert [a["name"] for a in bundle.unpack({"file": ask["out"]})["apps"]] == ["demo"]
    assert bundle.unpack({"file": ask["out"]})["apps"] == []
    at("one")
    app, how = one / "product" / "demo", one / "projects" / "demo-how.json"
    if change == "voice":
        put(app / "voice" / "line.wav", b"RIFF" + b"1" * 40)
    elif change == "video":
        put(app / "renders" / "social-9x16.mp4", MP4 + b"newer")
    elif change == "review":
        put(app / "renders" / "social-9x16.review.json", {"kit": "demo", "verdict": "The first second is slow"})
    elif change == "settings":
        put(app / "kit.json", {**json.loads((app / "kit.json").read_text(encoding="utf-8")), "film": {"take": 3}})
    else:
        put(how, {**json.loads(how.read_text(encoding="utf-8")), "posts": {"ja": "New words"}})
    bundle.pack(ask)
    at("two")
    got = bundle.unpack({"file": ask["out"]})
    if change == "explainer":
        assert got["explainers"] == 1 and json.loads((two / "projects" / "demo-how-2.json").read_text(encoding="utf-8"))["posts"]["ja"] == "New words"
        assert (two / "renders" / "story-demo-how-2" / "demo-how-2_9x16.mp4").read_bytes() == MP4  # and its finished video
        assert "story-demo-how-2" in (two / "renders" / "story-demo-how-2" / "manifest.json").read_text(encoding="utf-8")
    else:
        assert [a["name"] for a in got["apps"]] == ["demo-2"]
        assert not (change == "voice") or (two / "product" / "demo-2" / "voice" / "line.wav").exists()
        assert not (change == "video") or (two / "product" / "demo-2" / "renders" / "social-9x16.mp4").read_bytes().endswith(b"newer")
    assert (two / "product" / "demo" / "renders" / "social-9x16.mp4").read_bytes() == MP4  # what was there is untouched


@pytest.mark.parametrize("kind, sign", bundle.FONTS.items())
def test_an_app_takes_its_brand_font_along_and_does_not_leave_a_file_behind(at, tmp_path, monkeypatch, kind, sign):
    """The font of a release kit was in neither project after a move (reviewed 22 Dec 2026)."""
    fill(one := at("one"))
    font, ask = one / "product" / "demo" / "files" / f"brand-font{kind}", {"out": str(tmp_path / "a.zip"), "app": "demo", "near": True, "leaves": True}
    put(font, sign + b"0" * 40)
    (one / "product" / "demo" / "renders" / "x.raw.log").write_text("a log", encoding="utf-8")
    monkeypatch.setattr(bundle, "_keys", lambda mine: {})
    bundle.pack(ask)
    two = at("two")
    bundle.unpack({"file": ask["out"]})
    assert (two / "product" / "demo" / "files" / font.name).read_bytes() == font.read_bytes()
    at("one")
    put(font.with_name("notes.pages"), b"something new")
    with pytest.raises(bundle.KitError, match="notes.pages"):
        bundle.pack(ask)
    bundle.pack({**ask, "leaves": False})  # a copy leaves the original where it is


@pytest.mark.parametrize("bad", ["//host.example/s/a.png", "\\\\host.example\\s\\a.png", "C:\\Windows\\win.ini", "/etc/passwd", "../../secret.png"])
def test_a_plan_or_a_story_somebody_sent_names_no_place_outside_it(bad):
    assert bundle._tame(bad) == bad.replace("\\", "/").rsplit("/", 1)[-1]
    for words in ("Up // down", "9/10 and/or", "https://cafe-kumo.example/a", "and then .. again", "s-a.png", "/ month"):
        assert bundle._tame(words) == words


def test_an_app_keeps_its_downloaded_voice_and_one_with_no_picture_file_is_left_out(at):
    """Until 0.51.4 an app with a voice such as "phonon:everly" was left out of an import, a merge and a move."""
    pic = {"file": "s-a.png", "thumb": "s-a-t.jpg"}
    kit = {"app": {"name": "Demo"}, "screens": [{"id": "a", "after": pic}], "recordings": [], "film": {"sound": {"voice": {"id": "phonon:everly"}}}}
    assert bundle._kit_ok(kit)
    for screens in ([{"id": "a", "after": {"thumb": "s-a-t.jpg"}}], [{"id": "a", "after": "s-a.png"}], ["a"], [{"after": pic}], [{"id": "a:b", "after": pic}]):
        assert not bundle._kit_ok({**kit, "screens": screens}), screens
    data = at("one")
    fill(data)  # its picture has no small copy
    assert [(k["app"], k["thumb"]) for k in product.list_kits()] == [("Demo", "s-home.png")]


@pytest.mark.parametrize("path", ["{data}///host/share/x.mp4", "{data}/C:/Windows/x.mp4", "{data}//etc/x.mp4", "{data}/a/../../x.mp4", "\\??\\UNC\\host\\s\\x.mp4", "/??/UNC/host/x.mp4",
                                  "/./??/UNC/host/my share/x.mp4", "../../../My Files/x.mp4", "a/../../My Files/x.mp4",
                                  "/Documents and Settings/Public/x.mp4", "my dir/../../../../x.mp4", "my dir/.. /x.mp4", " /My Files/x.mp4", "/x.mp4", "\\My Files\\x.mp4"])
def test_a_record_somebody_sent_names_no_file_outside_the_project(at, path):
    at("two")
    assert bundle._local(bundle._tame(path)) == "x.mp4"
    assert bundle._local(bundle._tame(path, True)) == "x.mp4"  # the same in an app's own file, which also holds words


@pytest.mark.parametrize("folder, name", [("/Program Files/Foo", "Foo"), ("my dir/../..", ""), ("..", ""), ("/My Files/", "")])
def test_a_folder_in_a_record_keeps_its_last_name_only(at, folder, name):
    at("two")
    assert bundle._local(bundle._tame(folder)) == name


def test_a_place_in_the_project_stays_one_and_what_people_wrote_stays_as_it_is(at):
    data = at("two")
    assert bundle._local(bundle._tame("{data}/renders/a/b.mp4")) == str(data / "renders" / "a" / "b.mp4")
    for text in ("/r/cats is our home", "Plan ../ or skip it", "\\(^o^)/ yay"):
        assert bundle._tame(text, True) == text
    for path in ("C:\\Users\\Jo Doe\\x.mp4", "/Users/Public/My Pictures/x.mp4", "../../My Files/x.mp4", "/./??/UNC/h/my share/x.mp4"):
        assert bundle._tame(path, True) == "x.mp4"


@pytest.mark.parametrize("record", [[1], {"shots": [1]}, {"stats": []}, {"outputs": "x"}])
def test_an_odd_record_of_an_explainer_is_left_out_and_its_video_stays(at, tmp_path, record):
    out = tmp_path / "p.zip"
    with zipfile.ZipFile(out, "w") as z:
        z.writestr("project.json", json.dumps({"format": "lazycow-project", "version": 1, "reels": [{"slug": "how", "kind": "explainer", "title_ja": "How"}]}))
        z.writestr("explainers/how/manifest.json", json.dumps(record))
        z.writestr("explainers/how/how_9x16.mp4", MP4)
    data = at("two")
    assert bundle.unpack({"file": str(out), "plans": True})["explainers"] == 1
    here = data / "renders" / "story-how"
    assert json.loads((here / "manifest.json").read_text(encoding="utf-8")) == {} and (here / "how_9x16.mp4").is_file()
