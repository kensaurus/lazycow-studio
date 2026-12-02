"""BL-251: who talks about the project, sorted by the writing model; fakes only (no network, no model)."""
from datetime import datetime, timezone

import pytest

from studio import mentions

NOW = datetime(2026, 12, 2, tzinfo=timezone.utc)


def _items(n, net="bluesky"):
    return [{"network": net, "id": str(i), "url": f"https://x/{i}", "who": "a", "handle": "a", "at": f"2026-11-2{i}T00:00:00Z",
             "text": f"post {i}", "likes": 0, "kind": None, "todo": None, "term": "Fog Inn"} for i in range(n)]


def test_terms_are_the_projects_names_handle_and_host_never_short_words(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"name": "霧の宿", "nameEn": "Fog Inn", "handle": "@foginn", "link": "https://www.fog-inn.example/?a"})
    assert mentions.terms() == ["Fog Inn", "foginn", "fog-inn.example"], "霧の宿 is 3 characters: too short to search alone"


def test_mentions_are_sorted_by_the_model_and_counted(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"name": "Fog Inn", "nameEn": "", "handle": "", "link": ""})
    monkeypatch.setattr(mentions, "_own", lambda: set())
    asked = {}

    def ask(system, user, purpose, max_tokens, schema):
        asked.update(purpose=purpose, schema=schema)
        return {"items": [{"i": 0, "kind": "question", "todo": "Answer the price question."}, {"i": 1, "kind": "praise", "todo": "nothing"},
                          {"i": 7, "kind": "praise", "todo": "out of range: ignored"}, {"i": 2, "kind": "made-up", "todo": "x"}]}

    out = mentions.gather(now=NOW, bluesky=lambda w, s, o: (_items(2), []), youtube=lambda w, s, o: (_items(1, "youtube"), []), ask=ask)
    assert asked["purpose"] == "mentions" and asked["schema"] is mentions.SCHEMA
    kinds = [m["kind"] for m in out["items"]]
    assert kinds.count("question") == 1 and kinds.count("praise") == 1 and kinds.count(None) == 1, "an unknown kind stays unsorted"
    assert out["count"]["question"] == 1 and "1 worth an answer" in out["sentence"] and out["sorted"]


def test_with_no_model_the_mentions_still_come_back_unsorted(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"name": "Fog Inn", "nameEn": "", "handle": "", "link": ""})
    monkeypatch.setattr(mentions, "_own", lambda: set())
    out = mentions.gather(now=NOW, bluesky=lambda w, s, o: (_items(2), ["Bluesky: slow down"]), youtube=lambda w, s, o: ([], []),
                          ask=lambda *a, **k: None)
    assert len(out["items"]) == 2 and not out["sorted"] and out["failed"] == ["Bluesky: slow down"]


def test_the_projects_own_posts_are_left_out(monkeypatch):
    from studio import engage

    class R:
        def get(self, method, params):
            return {"posts": [{"uri": "at://me/1", "author": {"did": "did:me", "handle": "me.bsky.social"}, "record": {"text": "ours"}},
                              {"uri": "at://you/2", "author": {"did": "did:you", "handle": "you.bsky.social"}, "record": {"text": "went to Fog Inn"}}]}

    monkeypatch.setattr(engage, "Reader", R)
    got, failed = mentions._bluesky(["Fog Inn"], NOW, {"did:me"})
    assert [g["handle"] for g in got] == ["you.bsky.social"] and not failed


def test_no_name_says_where_to_add_it(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"name": "", "nameEn": "", "handle": "", "link": ""})
    with pytest.raises(ValueError, match="This project"):
        mentions.gather(now=NOW)
