// studio.unused (Python) says when an approved video could go out; server/helper.mjs planWeek books it. The rules are
// written twice, so the same made-up library goes through both, one video at a time, and the day must be the same.
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { fitsNetwork, planAhead } from "../server/autoplan.mjs";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const NOW = "2027-03-01T10:00:00+09:00", DAYS = 14, PER_WEEK = 5, THEME = 3;  // a Monday
const day = (n) => new Date(Date.parse(NOW) + (n * 24 + 9) * 3600e3).toISOString().slice(0, 10);
const NETS = { youtube: { id: "youtube-shorts", ahead: 60, maxSec: 60 }, facebook: { id: "facebook", ahead: 29 }, bluesky: { id: "bluesky", ahead: 60, maxSec: 180 } };
const video = (slug, more = {}) => ({ slug, title: `Title of ${slug}`, durationSec: 20, ...more });
const VIDEOS = [video("bread-1"), video("soup-1", { durationSec: 70 }), video("tea-2", { title: "Morning tea" }), video("cake-2"), video("snow-1"), video("leaves-1"),
  video("ask-1"), video("reply-1"), video("ex-salt", { kind: "explainer" }), video("jam-2"), video("oats-9"), video("rice-1-long")];
const post = (slug, network, n, status = "scheduled") => ({ slug, network, status, at: `${day(n)}T19:00:00+09:00` });
const POSTS = [post("tea-1", "youtube", 2), post("tea-1", "bluesky", -20, "posted"), post("cake-1", "youtube", -10, "posted"), post("cake-1", "bluesky", -1, "posted"), post("jam-1", "facebook", 1),
  post("oats-6", "youtube", 0), post("jam-2", "bluesky", 1), post("ex-oil", "youtube", 3), post("ex-oil", "bluesky", 0), post("oats-1", "youtube", 5), post("oats-1", "bluesky", 8),
  post("oats-2", "youtube", 7), post("oats-3", "youtube", 8), post("oats-4", "youtube", 9), post("oats-5", "youtube", 11), post("milk-1", "bluesky", 9)];
const TITLES = Object.fromEntries(["tea-1", "cake-1", "jam-1", "ex-oil", "oats-1", "oats-2", "oats-3", "oats-4", "oats-5", "oats-6", "milk-1"].map((s) => [s, s === "tea-1" ? "Morning tea" : `Title of ${s}`]));
const FOLLOWS = { "reply-1": "ask-1" };
const SEEN = { window: 30, max: 0.55, footageWeight: 0.7, edge: 21, season: { "snow-1": "winter", "leaves-1": "autumn" }, alike: {}, lines: {},
  shots: { "cake-1": [["a.mp4", 5], ["b.mp4", 5]], "cake-2": [["a.mp4", 5], ["b.mp4", 5]], "bread-1": [["a.mp4", 1], ["c.mp4", 9]] } };

/** The planner's first day for one video, with nothing else approved to compete with it. */
function planner(slug, net) {
  const spec = { channels: Object.values(NETS) };
  const reel = (v) => ({ slug: v.slug, headline: v.title, seconds: v.durationSec, networks: Object.keys(NETS).filter((n) => fitsNetwork({ ...v, stats: {} }, n, spec)) });
  // The booked ones carry only their headline (networks: none), the question only that it is still to come.
  const booked = Object.entries(TITLES).map(([s, headline]) => ({ slug: s, headline, networks: [] }));
  const reels = [...VIDEOS.filter((v) => v.slug === slug || v.slug === FOLLOWS[slug]).map(reel), ...booked];
  const r = planAhead({ reels, networks: [net], posts: POSTS, now: Date.parse(NOW), timeZone: "Asia/Tokyo", aheadDays: DAYS, perWeek: PER_WEEK, themeDays: THEME, after: FOLLOWS, seen: SEEN });
  return r.plan.find((p) => p.slug === slug)?.day ?? null;
}

const PY = `
import json, sys
from datetime import datetime
from studio import asking, live, posting, unused
w = json.load(sys.stdin)
unused._manifests = lambda: {**{s: {"slug": s, "title": t} for s, t in w["titles"].items()}, **{v["slug"]: v for v in w["videos"]}}
unused._approved = lambda: {v["slug"] for v in w["videos"]}
unused._spec = lambda: w["nets"]
asking.must_follow = lambda: w["follows"]
plan = {**live.settings()["plan"], "networks": None, "perWeek": w["perWeek"], "themeDays": w["themeDays"], "skipSeen": True, "skipStalled": False}
live.settings = lambda: {"plan": plan}
posting.posts = lambda: [{"id": i, "note": "", "created": p["at"], **p} for i, p in enumerate(w["posts"])]
posting.booked_ahead = lambda *a, **k: []
out = unused.why(days=w["days"], ready={n: True for n in w["nets"]}, paused=[], now=datetime.fromisoformat(w["now"]), book=w["seen"])
print(json.dumps({v["slug"]: v["networks"] for v in out["videos"]}))
`;

const ENV = { ...process.env, PYTHONPATH: ".", PYTHONUTF8: "1", STUDIO_TZ: "Asia/Tokyo" };
// Everything unused.why loads when it runs: a bare Python can load unused.py and then stops at numpy (30 Dec 2026).
const works = (cmd) => spawnSync(cmd, ["-c", "import studio.unused, studio.seen, studio.posting, studio.networks"], { cwd: join(ROOT, "py"), input: "", timeout: 60000, env: ENV }).status === 0;
const PYTHON = [process.env.STUDIO_PY, "python3", "python"].filter(Boolean).find(works);

test("the reason a video waits and the plan that books it agree on every video and network", { skip: PYTHON ? false : "no Python here that can load py/studio (set STUDIO_PY)" }, () => {
  const r = spawnSync(PYTHON, ["-c", PY], { cwd: join(ROOT, "py"), encoding: "utf8", timeout: 240000, env: ENV,
    input: JSON.stringify({ videos: VIDEOS, titles: TITLES, nets: NETS, posts: POSTS, follows: FOLLOWS, seen: SEEN, now: NOW, days: DAYS, perWeek: PER_WEEK, themeDays: THEME }) });
  assert.equal(r.status, 0, r.stderr);
  const says = JSON.parse(r.stdout.trim().split("\n").pop());
  const apart = [], codes = new Set();
  for (const { slug } of VIDEOS) for (const net of Object.keys(NETS)) {
    const mine = says[slug][net], day_ = planner(slug, net);
    codes.add(mine.code);
    const ready = mine.code === "ready" ? mine.from : null;
    // An answer waits for its question: the planner books both in one run, the reason is as things stand today.
    if (mine.code === "waits_question") continue;
    if (ready !== day_) apart.push(`${slug} on ${net}: unused says ${mine.code} (${mine.from}), the planner books ${day_}`);
  }
  assert.deepEqual(apart, []);
  for (const c of ["ready", "same_topic", "same_title", "repeats", "out_of_season", "had", "not_for", "waits_question"]) assert.ok(codes.has(c), `the made-up library has a video that is "${c}"`);
});
