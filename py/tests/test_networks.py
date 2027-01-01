"""Networks for a general audience (BL-116): every network has a tier, a project that never chose its networks starts
with the six common ones on, the ranch workspace keeps its own list, and the owner-only networks (his site and article
drafts) may be missing from the list without anything breaking."""
import json

import pytest

from studio import config, reels

OWNER_ONLY = ("kensaurus", "zenn", "note")


def _spec(public: bool = False) -> dict:
    """The shared channel list: the owner's (shared/channels.json) or the public copy (examples/public/..., which a
    public clone already has as shared/channels.json)."""
    pub = config.ROOT / "examples" / "public" / "shared" / "channels.json"
    path = pub if public and pub.is_file() else config.ROOT / "shared" / "channels.json"
    return json.loads(path.read_text(encoding="utf-8"))


def _on(spec: dict) -> list[str]:
    return sorted(c["id"] for c in spec["channels"] if not c.get("off"))


def test_every_network_has_a_tier_and_the_six_most_used_are_common():
    for public in (False, True):
        chans = _spec(public)["channels"]
        assert all(c.get("tier") in ("common", "more") for c in chans), [c["id"] for c in chans if c.get("tier") not in ("common", "more")]
        assert sorted(c["id"] for c in chans if c["tier"] == "common") == sorted(reels.COMMON_NETWORKS)


def test_a_channel_without_a_tier_is_common_only_if_it_is_one_of_the_six():
    assert reels.tier_of({"id": "tiktok"}) == "common" and reels.tier_of({"id": "bluesky"}) == "more"
    assert reels.tier_of({"id": "bluesky", "tier": "common"}) == "common" and reels.tier_of({"id": "x", "tier": "odd"}) == "common"


def test_a_project_that_never_chose_starts_with_the_six_common_networks(tmp_path, monkeypatch):
    monkeypatch.setattr(reels, "DATA", tmp_path)  # no networks.json here
    monkeypatch.setattr(reels, "RANCH", False)
    monkeypatch.setattr(config, "PROJECTS", tmp_path / "projects")  # and no reel made yet
    for public in (False, True):
        assert _on(reels._own_networks(_spec(public))) == sorted(reels.COMMON_NETWORKS)


def test_a_project_that_made_reels_before_the_upgrade_keeps_every_network_it_had(tmp_path, monkeypatch):
    monkeypatch.setattr(reels, "DATA", tmp_path)  # never chose: no networks.json
    monkeypatch.setattr(reels, "RANCH", False)
    (tmp_path / "projects").mkdir()
    (tmp_path / "projects" / "first-reel.json").write_text("{}", encoding="utf-8")
    monkeypatch.setattr(config, "PROJECTS", tmp_path / "projects")
    spec = _spec(True)
    assert _on(reels._own_networks(_spec(True))) == _on(spec), "the old rule: every channel not marked off stays on"
    (tmp_path / "ui.json").write_text('{"level": "simple", "chosen": false}', encoding="utf-8")
    assert _on(reels._own_networks(_spec(True))) == sorted(reels.COMMON_NETWORKS), "begun on 0.27 or later: its first reel changes nothing"


@pytest.mark.parametrize("made", ["photo post", "long-video plan", "booked post", "nothing"])
def test_photo_posts_long_videos_or_posts_also_keep_the_old_networks(tmp_path, monkeypatch, made):
    """Not only reels: a 0.26 project with only photo posts, only a long-video plan or only booked posts never chose its
    networks either, and an upgrade must not switch any of them off (judge, 24 Nov)."""
    import sqlite3

    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "RANCH", False)
    monkeypatch.setattr(config, "PROJECTS", tmp_path / "projects")  # no reel
    if made == "photo post":
        (tmp_path / "stills" / "cafe-kumo-autumn").mkdir(parents=True)
        (tmp_path / "stills" / "_pub").mkdir()
    elif made == "long-video plan":
        (tmp_path / "vlog-plan.json").write_text('{"videos": []}', encoding="utf-8")
    elif made == "booked post":
        (tmp_path / "catalog").mkdir()
        con = sqlite3.connect(tmp_path / "catalog" / "catalog.sqlite")
        con.execute("CREATE TABLE posts (id INTEGER PRIMARY KEY, slug TEXT, network TEXT, status TEXT)")
        con.execute("INSERT INTO posts (slug, network, status) VALUES ('a-reel', 'bluesky', 'scheduled')")
        con.commit()
        con.close()
    else:
        (tmp_path / "stills" / "_pub").mkdir(parents=True)  # only the working folder: nothing made
    want = sorted(reels.COMMON_NETWORKS) if made == "nothing" else _on(_spec(True))
    assert _on(reels._own_networks(_spec(True))) == want


def test_a_projects_own_choice_still_wins_over_the_tiers(tmp_path, monkeypatch):
    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "RANCH", False)
    (tmp_path / "networks.json").write_text(json.dumps({"on": ["bluesky"], "off": ["tiktok"], "accounts": {"x": "@cafe.kumo"}}),
                                             encoding="utf-8")
    by = {c["id"]: c for c in reels._own_networks(_spec(True))["channels"]}
    assert not by["bluesky"].get("off") and by["tiktok"].get("off") and by["x"]["account"] == "@cafe.kumo"


def test_the_ranch_keeps_its_shared_list_as_it_is(tmp_path, monkeypatch):
    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "RANCH", True)
    assert reels._own_networks(_spec()) == _spec()  # nothing switched on or off by the tiers


def test_the_public_list_has_no_owner_only_network_and_nothing_needs_one(tmp_path, monkeypatch):
    public = _spec(True)
    ids = [c["id"] for c in public["channels"]]
    if config.ROOT.joinpath("examples", "public", "shared", "channels.json").is_file():
        assert not set(OWNER_ONLY) & set(ids)
    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "RANCH", False)
    chans = {c["id"]: c for c in reels._own_networks(public)["channels"]}
    monkeypatch.setattr(reels, "CHANNEL_SPEC", {**public, "channels": list(chans.values())})
    monkeypatch.setattr(reels, "CHANNELS", chans)
    monkeypatch.setattr(reels, "DRAFTS", tmp_path / "drafts")
    reel = {"slug": "lunch-1124", "title_ja": "静かだからこそ、よく話せる。", "yt_title": "静かだからこそ、よく話せる。｜Cafe Kumo",
            "tags": ["#cafekumo", "#lunch"], "posts": {"ja": "静かだからこそ、よく話せる。", "en": "Quiet, so you can talk.", "zh": "安静"},
            "beats": []}
    for cid, spec in chans.items():
        assert reels._post_text(reel, cid).strip(), cid
        assert config.channel_who(spec, ranch=False), cid
    assert reels._channel_info("lunch-1124") == []  # no folders yet: an empty list, never a KeyError on a missing network


@pytest.mark.ranch
def test_the_ranch_still_has_its_owner_only_networks():
    assert set(OWNER_ONLY) <= {c["id"] for c in _spec()["channels"]}


# ---------- one place says what each network is (28 Dec 2026) ----------
# The lists as they were written out by hand until then: what comes out of channels.json must be the same.
WAS_NETWORKS = ("youtube", "instagram", "instagram-story", "photo-story", "threads", "facebook", "tiktok", "x", "linkedin", "gbp", "line-voom", "line-oa",
                "pinterest", "bluesky", "xiaohongshu", "kensaurus", "zenn", "note")
WAS_CHECK_NAMES = {"youtube": "YouTube", "facebook": "Facebook", "instagram-story": "Instagram Stories", "photo-story": "Instagram Stories (photo posts)",
                   "bluesky": "Bluesky", "tiktok": "TikTok", "x": "X", "linkedin": "LinkedIn", "gbp": "Google Maps", "line-oa": "LINE", "pinterest": "Pinterest",
                   "threads": "Threads", "instagram": "Instagram"}
NEW = {"mastodon", "webhook"}
PHOTO = {"photo-facebook", "photo-bluesky"}  # a photo post as one post with every slide (1 Jan 2027): rows in the posting log, no channel of their own


def test_the_lists_that_come_out_of_the_channel_list_are_the_ones_from_before():
    from studio import netcheck, networks, posting
    from studio.connectors import REGISTRY, bluesky, facebook, instagram_reel, instagram_story, x

    here = {c.get("net") or c["id"] for c in networks.SHARED["channels"] + networks.SHARED["also"]}
    was = {n for n in WAS_NETWORKS if n in here or n not in OWNER_ONLY}  # a public clone has no article drafts
    assert set(posting.NETWORKS) - NEW - PHOTO == was
    assert {n: netcheck.NAMES[n] for n in WAS_CHECK_NAMES} == WAS_CHECK_NAMES
    assert netcheck.HAND_UNTIL == ("x",), "sent through its paid API since 31 Dec 2026, or by hand: never by Chrome"
    assert set(netcheck.CHROME_POSTS) == {"tiktok", "gbp", "line-oa", "linkedin", "pinterest", "threads", "line-voom"}
    assert {n: m for n, m in REGISTRY.items() if n not in NEW} == {"bluesky": bluesky, "facebook": facebook, "instagram-story": instagram_story, "instagram": instagram_reel, "x": x}
    assert {c: networks.text_max(c) for c in ("bluesky", "x", "threads", "pinterest")} == {"bluesky": 300, "x": 280, "threads": 500, "pinterest": 500}


def test_both_channel_lists_say_the_same_facts():
    facts = ("net", "send", "connector", "signin", "helper", "optional", "ahead", "turn", "row", "short", "shortJa", "textMax", "color", "mark", "credit", "question")
    own, pub = ({c["id"]: {k: c.get(k) for k in facts} for c in _spec(p)["channels"]} for p in (False, True))
    assert {k: v for k, v in own.items() if k not in OWNER_ONLY} == pub
    assert _spec(False)["also"] == _spec(True)["also"]


@pytest.mark.parametrize("ranch,own", [(True, None), (False, None), (False, {"on": ["x"], "off": ["tiktok"]}), (True, {"on": ["x"], "off": []})])
def test_a_new_network_is_off_everywhere_until_somebody_switches_it_on(tmp_path, monkeypatch, ranch, own):
    monkeypatch.setattr(reels, "DATA", tmp_path)
    monkeypatch.setattr(reels, "RANCH", ranch)
    monkeypatch.setattr(config, "PROJECTS", tmp_path / "projects")
    if own:
        (tmp_path / "networks.json").write_text(json.dumps(own), encoding="utf-8")
    for public in (False, True):
        by = {c["id"]: c for c in reels._own_networks(_spec(public))["channels"]}
        assert all(by[n].get("off") is True and by[n]["tier"] == "more" and by[n]["optional"] is True for n in NEW)
        assert not any(reels.wants({"shots": [{"sec": 8}]}, by[n]) for n in NEW), "no files are made for it"
    (tmp_path / "networks.json").write_text(json.dumps({"on": ["mastodon"], "off": []}), encoding="utf-8")
    assert "off" not in {c["id"]: c for c in reels._own_networks(_spec())["channels"]}["mastodon"]


def test_a_network_without_a_shape_of_its_own_gets_the_words_the_link_and_the_tags_within_its_limit(monkeypatch):
    from studio import networks

    monkeypatch.setattr(networks, "text_max", lambda c: 100 if c == "mastodon" else None)
    text = "あ" * 100 + "\n\nhttps://cafe.example/?a=1\n\n#cafe #lunch\n"
    out = reels.within(text, "mastodon")
    assert len(out.strip()) <= 100 and out.endswith("…\n\nhttps://cafe.example/?a=1\n\n#cafe #lunch\n")
    assert reels.within(text, "webhook") == text
    assert len(reels.within("words " * 30, "mastodon").strip()) <= 100
