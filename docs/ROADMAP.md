# Roadmap: pain points and what comes next

What hurts, what has been done about it and what is next, most important first. Checked against the code on 20 Dec 2026
(0.45.0). [CHANGELOG.md](../CHANGELOG.md) has every change by version.

## Next, ranked

Something going out wrong or missing comes first, then work that a person does by hand, then the rest.

| # | Pain | Change | Size |
|:--|:--|:--|:--|
| 1 | The first hour is hard: a 1.3 GB setup, a Windows warning, then waiting for a reel | Watch people install it, and fix what stops them. (The sample cafe on Today already makes a reel without footage of your own.) | M |
| 2 | The computer must be on when a post is due | YouTube holds a booking itself, and so do the sites booked in your Chrome. For Facebook and Bluesky, a phone alert when a post is missed or fails. | M |
| 3 | `server/review.mjs` holds every route in one file | Move one group of routes at a time into its own module, with the route tests staying green. The first group is out (`server/routes/extras.mjs`). | L |
| 4 | No way to plug in other tools | One outbound webhook: a reel is ready, a post failed or is missing, a sign-in is ending. | S |
| 5 | Research angles (Learn › Research) are weak without AI | Angles from the studio's own data: "this week last year", "never posted". | S–M |
| 6 | Cuts on a grid look machine-made | Cut on motion peaks, found when a clip is tagged. | M |
| 8 | A reel cannot be finished in another editor | Export an OpenTimelineIO (`.otio`) timeline per reel. | M |
| 9 | Reels cut sound hard at every shot | Let a shot's sound start early or end late, with one ambience under the whole reel. Long videos do this already. | S |
| 10 | Words can go behind a person, not behind a ridge | Sky text and parallax photos from a depth model. | M–L |

Also, size S: call `line-voom` LINE 投稿 in `shared/channels.json`, a how-to for a cloud-drive folder as footage, and a
link check for the docs in CI.

## Done from the first list (November 2026)

| Pain | What changed |
|:--|:--|
| Posts were missed when the computer was off | The studio starts at sign-in, sends posts up to 2 hours late and marks older ones missed. |
| "Scheduled" was not proof that a post went live | Every hour each booked post is looked for on its network. One not seen 6 hours later is listed under **What needs you**. |
| Sign-outs were found late | A daily check warns before a sign-in ends. |
| TikTok books only 10 days ahead | **Book posts** runs each day and books TikTok 9 days ahead. |
| One computer, no backup | A daily copy of the bookings, results, plans, words and settings, with a restore that was tried on real data ([how](user-guide.md#backups-and-putting-one-back)). |
| Views were not bookings | Links carry the reel's name, and Results shows website visits per reel. |
| Clips were reused until reels looked alike | One clip is used in at most 3 reels in 90 days, unless it still has 3 seconds that no reel has shown, and Footage says what to film next. |
| Reels repeated the same words | The Words page and the word bank: new reels draw approved lines that have not been used lately. |
| Google reviews went unanswered | Today › Comments shows them; a person sends each reply. |
| Public release | Licence, CI, and a test that ties every route to `docs/openapi.yaml`. |

## The monthly loop (about 30 minutes, first Sunday)

| Step | Look at | Where | Decide |
|:--|:--|:--|:--|
| 1 | Failed or missed posts, per network | Post › Schedule, Today › Activity log | Any network failing more than twice? Fix it or pause it. |
| 2 | Sign-ins | Settings › Accounts | Sign in again before a post fails. |
| 3 | What worked | Learn › Results | Change one thing for next month. |
| 4 | Networks that earn nothing | Learn › Results | Two months under the median with no booking visits: post weekly or pause. |
| 5 | Footage runway | Make › Footage | Pick next month's shoot list. |
| 6 | Words | Make › Words | Fewer than 2 approved lines per 10 reels? Add lines, or approve suggestions. |
| 7 | Review backlog | Make › Reels › To review | More than 30 waiting? Make fewer per run. |
| 8 | AI spend | Settings › General & AI | Adjust the limits. |
| 9 | Platform changes | The changelogs listed in the integrations research, section 1b | Has an API opened, or a helper step broken? Add a row here. |

Keep one line per month: the date, misses, the top reel, the networks changed, and the shoot list.
