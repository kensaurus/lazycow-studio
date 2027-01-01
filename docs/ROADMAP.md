# Roadmap: pain points and what comes next

What hurts, what has been done about it and what is next, most important first. Checked against the code on 1 Jan 2027
(0.71.0). [CHANGELOG.md](../CHANGELOG.md) has every change by version.

## Next, ranked

Something going out wrong or missing comes first, then work that a person does by hand, then the rest.

| # | Pain | Change | Size |
|:--|:--|:--|:--|
| 1 | The first hour is hard: a 1.3 GB setup, a Windows warning, then waiting for a reel | Watch people install it, and fix what stops them. (The sample cafe on Today already makes a reel without footage of your own.) | M |
| 2 | The computer must be on when a post is due | YouTube holds a booking itself, and so do the sites booked in your Chrome. For Facebook and Bluesky, **Alerts** tell your phone when a post was missed or failed, once the computer is on again. | M |
| 3 | Reels cut from one shot's sound to the next | Let a shot's sound start early or end late. One even bed of the place's own sound already lies under new reels. | S |
| 4 | Words can go behind a person, not behind a ridge | Sky text and parallax photos from a depth model. | M–L |

Built since the last look (0.71.0): ideas from your own footage, cuts on movement, a reel's cut for another editor, and the place's
own sound.

## Looked at, not planned

Good ideas with no result or request behind them yet. Each comes back when somebody asks for it.

| Idea | Why not now |
|:--|:--|
| 360 transitions, several 360 cameras in one reel, a route map in a reel | Long videos have the map; few people own two 360 cameras |
| Sticker cut-outs and time-lapse skies inside a normal reel | Paper cut-outs are a picture idea since 0.69.0 |
| Captions that follow a thing, edges drawn by a mask, more grids | Measured first seconds depend on whole words and movement, not on effects |
| All of Remotion's looks on the HyperFrames engine | HyperFrames is there for a design of your own |
| Learning from a mix of saves, shares and comments instead of views | It needs about 287 posts on each side to tell a real difference |

## Done from the first list (November 2026)

| Pain | What changed |
|:--|:--|
| No way to plug in other tools, and problems were seen only on the page | **Alerts** (Settings › General): a phone push through ntfy, or a webhook. |
| Posts were missed when the computer was off | The studio starts at sign-in, sends posts up to 2 hours late and marks older ones missed. |
| "Scheduled" was not proof that a post went live | Every hour each booked post is looked for on its network. One not seen 6 hours later is listed under **What needs you**. |
| Sign-outs were found late | A daily check warns before a sign-in ends. |
| TikTok books only 10 days ahead | **Book posts** runs each day and books TikTok 9 days ahead. |
| One computer, no backup | A daily copy of the bookings, results, plans, words and settings, with a restore that was tried on real data ([how](handbook.md#backups-and-putting-one-back)). |
| Views were not bookings | Links carry the reel's name, and Results shows website visits per reel. |
| Clips were reused until reels looked alike | One clip is used in at most 3 reels in 90 days, unless it still has 3 seconds that no reel has shown, and Footage says what to film next. |
| Reels repeated the same words | The Words page and the word bank: new reels draw approved lines that have not been used lately. |
| Google reviews went unanswered | Post › Comments shows them; a person sends each reply. |
| `server/review.mjs` held every route in one file | One file per group of routes in `server/routes/`, and a guide for adding one ([how](../server/00_readme.md)). |
| Public release | Licence, CI, and a test that ties every route to `docs/openapi.yaml`. |

## The monthly loop (about 30 minutes, first Sunday)

| Step | Look at | Where | Decide |
|:--|:--|:--|:--|
| 1 | Failed or missed posts, per network | Post › Schedule, Today › History | Any network failing more than twice? Fix it or pause it. |
| 2 | Sign-ins | Settings › Accounts | Sign in again before a post fails. |
| 3 | What worked | Learn › Results | Change one thing for next month. |
| 4 | Networks that earn nothing | Learn › Results | Two months under the median with no booking visits: post weekly or pause. |
| 5 | Footage runway | Footage | Pick next month's shoot list. |
| 6 | Words | Make › Words | Fewer than 2 approved lines per 10 reels? Add lines, or approve suggestions. |
| 7 | Review backlog | Review | More than 30 waiting? Make fewer per run. |
| 8 | AI spend | Settings › AI | Adjust the limits. |
| 9 | Platform changes | The changelogs listed in the integrations research, section 1b | Has an API opened, or a helper step broken? Add a row here. |

Keep one line per month: the date, misses, the top reel, the networks changed, and the shoot list.
