"""
OVERVIEW: The footage map (BL-247): every catalogued clip placed on a flat picture by what it shows, so a person sees at
          a glance what they have a lot of, what has been used up, and what is missing. Clips that show the same kind
          of thing sit together (their CLIP embeddings, the same ones the search uses, laid out in 2D with PCA then
          t-SNE); each group is named by its commonest tag, and coloured by how often its clips were used in reels.
          "Film next" reads the groups and seasons: a group whose clips are nearly all used, a season with few clips.
DEPENDENCIES: numpy, scikit-learn (comes with librosa), studio.library (_base_items), studio.config (DATA)
NAMED EXPORTS: footage_map, layout, groups, film_next, main
KEY FUNCTIONS: footage_map(over) -> {count, points, groups, seasons, filmNext, sentence}
PHASE: Make › Footage › What you filmed; GET /api/footage/map; MCP footage_map
"""
from __future__ import annotations

import hashlib
import json
import sys
from collections import Counter

import numpy as np

from studio.config import DATA

CACHE = DATA / "footage-map.json"  # positions per set of clips: t-SNE takes seconds, the colours change every reel
OVER_DEFAULT = 3  # used in this many reels or more: over-used (a setting of the call, 2..20)
SEASONS = ("spring", "summer", "autumn", "winter")


def _key(ids: list[int]) -> str:
    return hashlib.sha1(",".join(map(str, sorted(ids))).encode()).hexdigest()[:16]


def layout(embs: np.ndarray, seed: int = 7) -> np.ndarray:
    """2D positions in 0..1 for unit-length embeddings: PCA to 50 dimensions, then t-SNE (cosine). Fewer than 5 clips
    are laid out by PCA alone (t-SNE needs a neighbourhood). The same clips give the same picture (fixed seed)."""
    n = len(embs)
    if n == 0:
        return np.zeros((0, 2))
    x = embs - embs.mean(axis=0)
    if n < 5:
        _, _, vt = np.linalg.svd(x, full_matrices=False)
        xy = x @ vt[:2].T if vt.shape[0] >= 2 else np.c_[x @ vt[:1].T, np.zeros(n)]
    else:
        from sklearn.decomposition import PCA
        from sklearn.manifold import TSNE

        x50 = PCA(n_components=min(50, n - 1, x.shape[1]), random_state=seed).fit_transform(x)
        xy = TSNE(n_components=2, perplexity=float(min(30, max(2, (n - 1) / 3))), init="pca", metric="cosine",
                  random_state=seed).fit_transform(x50)
    lo, hi = xy.min(axis=0), xy.max(axis=0)
    return (xy - lo) / np.where(hi - lo > 0, hi - lo, 1)


def groups(embs: np.ndarray, k: int, seed: int = 7) -> np.ndarray:
    """A group number per clip: k-means on the embeddings (k groups, fewer for a small library)."""
    from sklearn.cluster import KMeans

    k = max(1, min(k, len(embs)))
    if k == 1:
        return np.zeros(len(embs), dtype=int)
    return KMeans(n_clusters=k, n_init=4, random_state=seed).fit_predict(embs)


def _positions(ids: list[int], embs: np.ndarray, k: int) -> tuple[np.ndarray, np.ndarray]:
    key = _key(ids) + f"-{k}"
    try:
        c = json.loads(CACHE.read_text(encoding="utf-8"))
        if c.get("key") == key:
            return np.array(c["xy"]), np.array(c["group"])
    except (OSError, ValueError, KeyError):
        pass
    xy, grp = layout(embs), groups(embs, k)
    CACHE.parent.mkdir(parents=True, exist_ok=True)
    CACHE.write_text(json.dumps({"key": key, "xy": np.round(xy, 4).tolist(), "group": grp.tolist()}), encoding="utf-8")
    return xy, grp


def use_of(uses: int, over: int) -> str:
    return "unused" if uses == 0 else "over" if uses >= over else "used"


def film_next(gs: list[dict], seasons: dict[str, int], total: int) -> list[dict]:
    """What to film next, most pressing first (at most 5), each {kind, says, ...the numbers}: groups with almost
    nothing fresh left (most clips used, at most 2 unused) as "worn"; when none is, the group with the largest share
    used in many reels as "most"; then a season with under a tenth of the clips as "season"."""
    out = []
    worn = sorted((g for g in gs if g["n"] >= 3 and g["fresh"] <= 2 and g["fresh"] / g["n"] <= 0.25), key=lambda g: (-g["over"], g["fresh"]))
    for g in worn[:3]:
        out.append({"kind": "worn", "group": g["id"], "label": g["label"], "labelJa": g["labelJa"], "fresh": g["fresh"], "n": g["n"],
                    "over": g["over"], "at": g["overAt"],
                    "says": f"{g['label']}: {g['fresh']} of {g['n']} clips not used yet ({g['over']} used in {g['overAt']}+ reels). Film more of it."})
    if not worn:  # nothing used up yet: the group people see most often, so the next shoot can vary it
        most = max((g for g in gs if g["n"] >= 10), key=lambda g: g["over"] / g["n"], default=None)
        if most and most["over"] / most["n"] >= 0.15:
            out.append({"kind": "most", "group": most["id"], "label": most["label"], "labelJa": most["labelJa"], "n": most["n"],
                        "over": most["over"], "at": most["overAt"],
                        "says": f"{most['label']}: {most['over']} of {most['n']} clips already used in {most['overAt']}+ reels, the most "
                                "of any group. New angles of it would keep reels from looking alike."})
    if total >= 20:
        for s, n in sorted(seasons.items(), key=lambda x: x[1]):
            if n < total / 10:
                out.append({"kind": "season", "season": s, "n": n, "total": total,
                            "says": f"{s.capitalize()}: {n} of {total} clips. Film in {s} to have it."})
                break
    return out[:5]


def footage_map(over: int = OVER_DEFAULT, k: int | None = None, items: list[tuple[dict, np.ndarray]] | None = None) -> dict:
    """The map: {count, over, points: [{id, x, y, group, use, uses, season, file, thumb, kind}], groups: [{id, label, n,
    fresh, over, x, y}], seasons: {season: n}, filmNext: [sentences], sentence}. Vetoed clips are left out."""
    over = max(2, min(20, int(over)))
    real = items is None  # the real library: positions are cached; a given list (tests) is laid out afresh
    if items is None:
        from studio.library import _base_items

        items = _base_items()
    rows = [(it, e) for it, e in items if not it.get("vetoed")]
    if not rows:
        return {"count": 0, "over": over, "points": [], "groups": [], "seasons": {}, "filmNext": [],
                "sentence": "No clips in the library yet: add footage first."}
    ids = [it["id"] for it, _ in rows]
    embs = np.stack([e / (np.linalg.norm(e) or 1) for _, e in rows]).astype("float32")
    k = k or max(2, min(12, round(len(rows) ** 0.5 / 2)))
    xy, grp = _positions(ids, embs, k) if real else (layout(embs), groups(embs, k))
    points = []
    for (it, _), (x, y), g in zip(rows, xy, grp):
        uses = len(it.get("usedIn") or [])
        points.append({"id": it["id"], "x": round(float(x), 4), "y": round(float(y), 4), "group": int(g), "use": use_of(uses, over),
                       "uses": uses, "season": it.get("season") or "", "file": it.get("file") or "", "kind": it.get("kind"),
                       "thumb": (it.get("thumbs") or [it.get("path")])[0], "tag": (it.get("tags") or [""])[0],
                       "tagJa": (it.get("tagsJa") or [""])[0]})
    gs = []
    ja_of = {p["tag"]: p["tagJa"] for p in points if p["tag"] and p["tagJa"]}
    for g in sorted(set(int(v) for v in grp)):
        mine = [p for p in points if p["group"] == g]
        tags = [t for t, _ in Counter(p["tag"] for p in mine if p["tag"]).most_common(2)]
        gs.append({"id": g, "tags": tags, "n": len(mine), "fresh": sum(p["use"] == "unused" for p in mine),
                   "over": sum(p["use"] == "over" for p in mine), "overAt": over,
                   "x": round(sum(p["x"] for p in mine) / len(mine), 4), "y": round(sum(p["y"] for p in mine) / len(mine), 4)})
    # Each group is named by its commonest tag; a name two groups share takes the group's second tag too.
    firsts = Counter(g["tags"][0] for g in gs if g["tags"])
    for g in gs:
        tags = g.pop("tags")
        pick = tags[:2] if tags and firsts[tags[0]] > 1 else tags[:1]
        g["label"] = " · ".join(pick) or f"Group {g['id'] + 1}"
        g["labelJa"] = " · ".join(ja_of.get(t, t) for t in pick) or f"グループ{g['id'] + 1}"
    seen: Counter = Counter()
    for g in gs:  # two groups can still share both tags: number the second one
        seen[g["label"]] += 1
        if seen[g["label"]] > 1:
            g["label"] += f" ({seen[g['label']]})"
            g["labelJa"] += f"（{seen[g['label']]}）"
    seasons = {s: sum(p["season"] == s for p in points) for s in SEASONS}
    fresh = sum(p["use"] == "unused" for p in points)
    nxt = film_next(gs, seasons, len(points))
    sentence = (f"{len(points)} clips in {len(gs)} groups; {fresh} not used in a reel yet, "
                f"{sum(p['use'] == 'over' for p in points)} used in {over} or more.")
    seconds = None
    if items is None:  # the real library: how much of its usable seconds reels have shown (studio.footage.coverage)
        try:
            from studio.assemble import can_use
            from studio.footage import coverage
            from studio.library import items as library_items

            seconds = coverage([r for r in library_items("", {}, limit=100000) if r.get("kind") == "video" and can_use(r)])
            sentence += (f" Reels have shown {seconds['shownSec']:,} of {seconds['usableSec']:,} usable seconds ({seconds['share']} %); "
                         f"{seconds['open']} of {seconds['videos']} videos still have unseen stretches.")
        except Exception:  # noqa: BLE001 - the map stands without it
            seconds = None
    return {"count": len(points), "over": over, "points": points, "groups": gs, "seasons": seasons, "filmNext": nxt, "sentence": sentence,
            "seconds": seconds}


def main(argv: list[str]) -> int:
    """python -m studio.footmap map, with {"over": n} on stdin: the map as one JSON line (server/review.mjs pyJson)."""
    action = argv[0] if argv else "map"
    req = json.loads(sys.stdin.read() or "{}")
    if action != "map":
        print(json.dumps({"error": f"footage map: unknown action {action}"}))
        return 1
    try:
        over = int(req.get("over") or OVER_DEFAULT)
    except (TypeError, ValueError):
        print(json.dumps({"error": "over: a whole number of reels, 2 to 20"}))
        return 1
    print(json.dumps(footage_map(over=over), ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
