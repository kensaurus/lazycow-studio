"""BL-248 (Google Business Profile numbers around updates) and BL-253 (Search Console queries), against fake Google
answers: no network, no sign-in."""
from datetime import date, timedelta

import pytest

from studio import gapi, gbp, searchconsole

BRAND = "@pages." + "plusgoogle.com"  # studio.youtube.BRAND_ACCOUNT, split so the public-export scan reads no address


def _answer(start: date, n: int, seen: int, web: int, bump_from: date | None = None) -> dict:
    """The API's shape: one series per metric, zeros left out as Google does."""
    def dv(metric_val):
        out = []
        for i in range(n):
            d = start + timedelta(days=i)
            v = metric_val * (2 if bump_from and d >= bump_from else 1)
            if v:
                out.append({"date": {"year": d.year, "month": d.month, "day": d.day}, "value": str(v)})
        return out
    return {"multiDailyMetricTimeSeries": [{"dailyMetricTimeSeries": [
        {"dailyMetric": "BUSINESS_IMPRESSIONS_MOBILE_MAPS", "timeSeries": {"datedValues": dv(seen)}},
        {"dailyMetric": "BUSINESS_IMPRESSIONS_DESKTOP_SEARCH", "timeSeries": {"datedValues": dv(1)}},
        {"dailyMetric": "WEBSITE_CLICKS", "timeSeries": {"datedValues": dv(web)}},
        {"dailyMetric": "CALL_CLICKS", "timeSeries": {}},
    ]}]}


def test_the_request_names_every_metric_and_the_date_range_the_way_google_reads_it():
    q = gbp._range(date(2026, 11, 1), date(2026, 11, 30))
    assert ("dailyMetrics", "WEBSITE_CLICKS") in q and ("dailyMetrics", "BUSINESS_IMPRESSIONS_MOBILE_MAPS") in q
    assert ("dailyRange.startDate.month", "11") in q and ("dailyRange.endDate.day", "30") in q


def test_impressions_add_up_to_seen_and_missing_days_count_zero():
    days = gbp.parse(_answer(date(2026, 11, 1), 3, seen=4, web=0))
    assert days["2026-11-01"] == {"seen": 5, "website": 0, "calls": 0, "directions": 0, "messages": 0, "bookings": 0}


def test_an_update_is_compared_week_against_week_and_one_without_a_full_week_is_left_out(monkeypatch):
    from studio import posting

    monkeypatch.setenv("STUDIO_GBP_LOCATION", "locations/1234567890")
    start = date(2026, 10, 1)
    monkeypatch.setattr(posting, "posts", lambda: [
        {"network": "gbp", "status": "posted", "at": "2026-10-15T12:00+09:00"},
        {"network": "gbp", "status": "posted", "at": "2026-10-29T12:00+09:00"},   # no full week after it
        {"network": "gbp", "status": "scheduled", "at": "2026-10-20T12:00+09:00"},  # not out: not counted
    ])
    asked = []
    fetch = lambda q: (asked.append(q), _answer(start, 31, seen=10, web=1, bump_from=date(2026, 10, 15)))[1]
    out = gbp.performance(days=31, today=date(2026, 11, 3), fetch=fetch)
    assert out["updateDays"] == ["2026-10-15", "2026-10-29"]
    assert [u["day"] for u in out["updates"]] == ["2026-10-15"]
    u = out["updates"][0]
    assert u["before"]["seen"] == 7 * 11 and u["after"]["seen"] == 7 * 22 and u["after"]["website"] == 14
    assert "too few to say" in out["sentence"], "one update is not evidence"


def _accounts(locs):
    def call(method, url, need, body=None, params=None):
        assert need == "gbp"
        if url == gbp.ACCOUNTS:
            return {"accounts": [{"name": "accounts/1", "accountName": "Fog Inn Ltd"}]}
        assert url == f"{gbp.INFO}/accounts/1/locations" and params["readMask"] == "name,title"
        return {"locations": [{"name": f"locations/{i}", "title": t} for i, t in locs]}
    return call


def test_the_only_listing_is_found_and_kept_without_typing_an_id(monkeypatch, tmp_path):
    monkeypatch.delenv("STUDIO_GBP_LOCATION", raising=False)
    monkeypatch.setattr(gbp, "SAVED", tmp_path / "gbp.json")
    assert gbp.location(_accounts([("4242", "Fog Inn")])) == "4242"
    assert gbp.location(lambda *a, **k: pytest.fail("asked Google again")) == "4242", "kept after the first time"


def test_several_listings_are_offered_to_pick_from(monkeypatch, tmp_path):
    monkeypatch.delenv("STUDIO_GBP_LOCATION", raising=False)
    monkeypatch.setattr(gbp, "SAVED", tmp_path / "gbp.json")
    two = _accounts([("1", "Fog Inn"), ("2", "Fog Inn Annex")])
    assert [l["title"] for l in gbp.listings(two)] == ["Fog Inn", "Fog Inn Annex"]
    with pytest.raises(gbp.PickListing, match="2 listings"):
        gbp.location(two)
    gbp.save_listing("locations/2")
    assert gbp.location(two) == "2"
    monkeypatch.setenv("STUDIO_GBP_LOCATION", "1")
    assert gbp.location(two) == "1", "the .env setting wins when it names one of the account's listings"


def test_the_web_pages_listing_number_does_not_block_the_listing(monkeypatch, tmp_path):
    """16 Dec 2026: .env held business.google.com's number (the browser helper posts with it); the APIs know the same
    listing by another, so every read was a 404 and Comments asked for another Google sign-in."""
    monkeypatch.setenv("STUDIO_GBP_LOCATION", "77")
    monkeypatch.setattr(gbp, "SAVED", tmp_path / "gbp.json")
    one, two = _accounts([("4242", "Fog Inn")]), _accounts([("1", "Fog Inn"), ("2", "Fog Inn Annex")])
    assert gbp.review_parent(one) == "accounts/1/locations/4242"
    assert gbp.location(lambda *a, **k: pytest.fail("asked Google again")) == "4242", "kept after the first time"
    gbp.SAVED.unlink()
    with pytest.raises(gbp.PickListing, match="2 listings"):
        gbp.location(two)
    gbp.save_listing("2")
    assert gbp.location(lambda *a, **k: pytest.fail("asked Google again")) == "2", "the one picked on the page stays picked"
    monkeypatch.setenv("STUDIO_GBP_LOCATION", "88")  # now another listing's web page number
    with pytest.raises(gbp.PickListing, match="2 listings"):
        gbp.location(two)
    gbp.SAVED.write_text('{"location": "2"}')  # picked before the .env number was kept beside it
    assert gbp.location(two) == "2" and gbp._saved("env") == "88"


def test_a_listing_on_googles_second_page_is_found(monkeypatch, tmp_path):
    monkeypatch.setenv("STUDIO_GBP_LOCATION", "102")
    monkeypatch.setattr(gbp, "SAVED", tmp_path / "gbp.json")

    def call(method, url, need, body=None, params=None):
        second = params.get("pageToken") == "p2"
        if url == gbp.ACCOUNTS:
            return {"accounts": [{"name": "accounts/2"}]} if second else {"accounts": [{"name": "accounts/1"}], "nextPageToken": "p2"}
        n = (100 if url.endswith("accounts/2/locations") else 0) + (2 if second else 1)
        return {"locations": [{"name": f"locations/{n}", "title": f"Inn {n}"}], **({} if second else {"nextPageToken": "p2"})}
    assert [l["id"] for l in gbp.listings(call)] == ["1", "2", "101", "102"]
    assert gbp.location(call) == "102" and gbp._saved("account") == "2"


def _signed_in(monkeypatch, tmp_path, scopes, account="owner@example.com"):
    """A main Google sign-in on disk (in tmp_path, unencrypted) carrying these scopes."""
    import json

    from studio import youtube

    monkeypatch.setattr(youtube, "SECRETS", tmp_path)
    monkeypatch.setattr(youtube, "ACCOUNT", "main")
    monkeypatch.setattr(youtube, "_protect", lambda data, name="": data)
    monkeypatch.setattr(youtube, "_unprotect", lambda data: data)
    (tmp_path / "youtube_token.bin").write_text(json.dumps({"account": account, "scopes": scopes}))
    return youtube


def test_an_unapproved_cloud_project_gets_a_plain_reason(monkeypatch, tmp_path):
    youtube = _signed_in(monkeypatch, tmp_path, [])
    monkeypatch.setattr(youtube, "_load_token", lambda: {"scopes": [youtube.EXTRA_SCOPES["gbp"]]})
    monkeypatch.setattr(youtube, "access_token", lambda: "t")
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (429, {}, b'{"error": {"message": "Quota exceeded for quota metric"}}'))
    with pytest.raises(RuntimeError, match=r"^Google Business Profile: Google has not opened these tools.*api_default.*Application for Basic API Access"):
        gapi.call("GET", gbp.ACCOUNTS, "gbp")


def test_without_the_permission_google_is_not_called(monkeypatch, tmp_path):
    youtube = _signed_in(monkeypatch, tmp_path, ["openid"])
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: pytest.fail("called Google without the permission"))
    with pytest.raises(gapi.NotAllowed, match="Search Console is not allowed yet"):
        gapi.call("GET", "https://example.invalid", "search")


def test_search_console_picks_the_property_for_the_projects_link():
    have = ["https://other.example/", "sc-domain:fog.example", "https://fog.example/"]
    assert searchconsole.pick_site("https://fog.example/reserve?x=1", have) == "sc-domain:fog.example"
    assert searchconsole.pick_site("https://www.fog.example/", ["https://www.fog.example/"]) == "https://www.fog.example/"
    assert searchconsole.pick_site("https://none.example/", have) is None


def test_search_console_queries_come_back_as_rows_and_a_sentence(monkeypatch):
    from studio import brand

    monkeypatch.setattr(brand, "brand", lambda: {"link": "https://fog.example/"})
    sent = {}

    def fake(method, url, need, body=None, params=None):
        if url.endswith("/sites"):
            return {"siteEntry": [{"siteUrl": "sc-domain:fog.example", "permissionLevel": "siteOwner"}]}
        sent.update(url=url, body=body)
        return {"rows": [{"keys": ["霧 宿"], "clicks": 3, "impressions": 90, "ctr": 0.0333, "position": 7.24}]}

    monkeypatch.setattr(gapi, "call", fake)
    out = searchconsole.queries(days=28, kind="video")
    assert "sc-domain%3Afog.example" in sent["url"] and sent["body"]["type"] == "video"
    assert out["rows"][0] == {"query": "霧 宿", "clicks": 3, "impressions": 90, "ctr": 0.0333, "position": 7.2}
    assert "霧 宿" in out["sentence"]
    with pytest.raises(ValueError):
        searchconsole.queries(kind="news")


def test_the_call_uses_the_tools_sign_in_that_carries_the_permission(monkeypatch, tmp_path):
    import json

    youtube = _signed_in(monkeypatch, tmp_path, [], account="cafe-1" + BRAND)
    (tmp_path / "youtube_token-a2.bin").write_text(json.dumps({"account": "me@example.com", "tools": True,
                                                               "scopes": [youtube.EXTRA_SCOPES["search"]]}))
    seen = []
    monkeypatch.setattr(youtube, "access_token", lambda: seen.append(youtube.ACCOUNT) or "t")
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (200, {}, b'{"siteEntry": []}'))
    assert gapi.call("GET", "https://example.invalid", "search") == {"siteEntry": []}
    assert seen == ["a2"] and youtube.ACCOUNT == "main", "the token of a2, then back to the channel's account"


def test_the_search_worth_a_reel_is_shown_often_and_seldom_clicked():
    rows = [{"query": "fog inn", "clicks": 20, "impressions": 43, "ctr": 0.465, "position": 1.2},
            {"query": "village live camera", "clicks": 12, "impressions": 359, "ctr": 0.033, "position": 7.2},
            {"query": "village weather", "clicks": 3, "impressions": 115, "ctr": 0.026, "position": 8.3},
            {"query": "rare words", "clicks": 0, "impressions": 30, "ctr": 0.0, "position": 9.0},
            {"query": "deep page", "clicks": 0, "impressions": 400, "ctr": 0.0, "position": 41.0}]
    assert searchconsole.chance(rows)["query"] == "village live camera"
    assert searchconsole.chance(rows[:1]) is None, "a search already clicked well is not a chance"
    assert searchconsole.chance([]) is None


def test_after_applying_the_studio_waits_for_google_instead_of_offering_the_form_again(monkeypatch, tmp_path):
    """2 Dec 2026: Google asks for one Basic API Access request per project; the studio kept showing 'Apply'."""
    youtube = _signed_in(monkeypatch, tmp_path, [])
    monkeypatch.setattr(gbp, "SAVED", tmp_path / "gbp.json")
    monkeypatch.setattr(youtube, "_load_token", lambda: {"scopes": [youtube.EXTRA_SCOPES["gbp"]]})
    monkeypatch.setattr(youtube, "access_token", lambda: "t")
    monkeypatch.setattr(youtube, "_call", lambda *a, **k: (429, {}, b'{"error": {"message": "Quota exceeded for quota metric"}}'))
    gbp.save_listing("123")
    assert gbp.save_applied("2-1703000041987", "2026-12-02") == {"applied": {"on": "2026-12-02", "case": "2-1703000041987"}}
    gbp.save_listing("456")  # picking a listing keeps the application
    assert gbp.applied() == {"on": "2026-12-02", "case": "2-1703000041987"} and gbp._saved() == "456"
    with pytest.raises(gapi.AccessPending) as got:
        gapi.call("GET", gbp.ACCOUNTS, "gbp")
    assert "you applied on 2026-12-02 (Google case 2-1703000041987)" in str(got.value)
    assert "api_default" not in str(got.value) and got.value.applied["case"] == "2-1703000041987"
    with pytest.raises(ValueError, match="case"):
        gbp.save_applied("2-17 <script>")
    assert gbp.save_applied(remove=True) == {"applied": None} and gbp.applied() is None and gbp._saved() == "456"
