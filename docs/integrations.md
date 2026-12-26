# Connected services, now and later

Every outside service the studio talks to, why it uses it, and what is worth adding. The evidence, with sources and dates, is in the maintainer's dated research notes (`docs/research/`, kept out of the public copy), integrations, docs and pain points (10 Nov).

## Connected now

| Service | For | How | Where the secret lives |
|:--|:--|:--|:--|
| YouTube Data API v3 | Upload and schedule Shorts; upload long videos (private, unlisted, public or scheduled); read views. Several channels per project: `main` for Shorts, `a2`, `a3`, ... for more. Uploads have their own allowance since 1 June 2026: 100 a day per Google app; the swap uses at most 20 ([getting started](https://developers.google.com/youtube/v3/getting-started)). | The owner's own Google app (OAuth, PKCE, loopback). One app can be shared with every project. | `%STUDIO_DATA%\secrets\youtube_token.bin` and `youtube_token-a<N>.bin` (DPAPI on Windows); a shared app in `%STUDIO_HOME%\youtube_client.json` |
| Meta Graph API | Schedule Facebook Page Reels up to 29 days ahead; read views | The owner's own Meta app; the Page token has no expiry date | `%STUDIO_DATA%\secrets` |
| Bluesky (atproto) | Video posts. The studio sends each at its time. | "Sign in with Bluesky" (OAuth, about 2 weeks) or an app password | `%STUDIO_DATA%\secrets` |
| The owner's Chrome (Playwright extension) | Book TikTok, Google Maps, LINE and LinkedIn in each site's own scheduler (never X, which forbids it) | `server/helper.mjs`, [helper.md](helper.md) | `PLAYWRIGHT_MCP_EXTENSION_TOKEN` in `.env` |
| Google Photos Picker API | Import picked photos and videos | OAuth, read-only scope | `%STUDIO_DATA%\secrets` |
| Firecrawl | Learn › Research: web research, read-only | API key | `FIRECRAWL_API_KEY` in `.env` |
| OpenRouter | The AI reviewer (also the judge of a new version), Research angles, Words suggestions (the owner approves each), long-video chapter names | API key, inside the daily budget | `.env` |
| fal.ai | Paid AI tools on a reel (slow motion, sharpen, music, voice); the music bed of a long video | API key, priced first, inside the limits | `.env` |
| Together AI | Nothing yet: Settings checks and saves the key and the Log shows its balance, but no tool calls it | API key | `.env` |
| Openverse | CC0 and public-domain music | No key, 200 searches a day | — |
| Mushi Mushi (optional, off by default) | A bug-report button on the studio page: a report carries a screenshot, the console log and the page state to your own Mushi Mushi app, which explains it against this repo | The script tag from Mushi Mushi's Set up page, added to `<head>` only when both settings are set (`server/ui.mjs` `reportButton`) | `MUSHI_PROJECT_ID` and `MUSHI_API_KEY` in `.env` |
| ntfy, or a webhook (off by default) | [Alerts](#alerts): tell a person away from the computer that something needs them | One HTTP POST per alert to the address you give (`server/notify.mjs`) | `%STUDIO_DATA%\secrets`, sealed |

## Alerts

**Settings › General › Everyday › Alerts** sends one message when a post failed or was missed, a sign-in ends, a reel
waits for review, and once a week what to film. The person's side is in the [user guide](handbook.md#hear-about-problems-away-from-the-computer).

**ntfy.** The studio posts to the server of your topic (`https://ntfy.sh`, or your own): a title, a text, a priority and
an icon. An access token goes as `Authorization: Bearer`. On ntfy.sh anyone who knows a topic's name can read it.

**Webhook.** A `POST` with `Content-Type: application/json`. Answer with any 2xx within 8 seconds. A redirect is not followed.
No answer or a 5xx is tried twice more at once, then again after 30 minutes and up to 6 hours apart, with the same `id`:
drop an `id` you have seen.

```json
{
  "version": 1,
  "id": "f2d5afb984a79db370908a61",
  "event": "post.failed",
  "test": false,
  "at": "2026-12-22T15:43:29.561Z",
  "language": "en",
  "studio": { "name": "Lazycow Studio", "version": "0.59.0" },
  "project": { "id": "main", "name": "Main" },
  "title": "morning-fog did not go out on Bluesky",
  "body": "It was booked for Tue 22 Dec, 22:43. Book it again, or post it by hand.",
  "text": "morning-fog did not go out on Bluesky\nIt was booked for Tue 22 Dec, 22:43. Book it again, or post it by hand.",
  "items": [
    { "id": "missed:2", "level": "red", "title": "morning-fog did not go out on Bluesky",
      "detail": "It was booked for Tue 22 Dec, 22:43. Book it again, or post it by hand.",
      "reel": "morning-fog", "network": "bluesky", "at": "2026-12-22T14:43+00:00", "page": "#/posting" }
  ]
}
```

| Field | Meaning |
|:--|:--|
| `version` | 1. It changes only when a field goes away or changes its meaning; new fields may come at any time. |
| `event` | `post.failed`, `post.missed`, `signin.expiring`, `signin.expired`, `reel.ready`, `film.plan`, `film.next` or `test` |
| `text` | Title and body together, for a tool that shows one field called `text` (Slack's incoming webhooks read it; not tried on Slack) |
| `items` | What it is about, one or more. `level`: red, amber or info. `reel`, `network`, `at` and `page` may be null; `page` is the studio's own page, on the studio's computer. |

With a signing secret, two headers let your program check that a message is the studio's: `X-Lazycow-Timestamp` (seconds
since 1970) and `X-Lazycow-Signature`, which is `sha256=` and the hex HMAC-SHA256 of `<timestamp>.<raw body>`. Compare in
constant time, and refuse an old timestamp:

```js
const want = "sha256=" + createHmac("sha256", secret).update(`${timestamp}.${rawBody}`).digest("hex");
const ok = want.length === signature.length && timingSafeEqual(Buffer.from(want), Buffer.from(signature)) && Math.abs(Date.now() / 1000 - timestamp) < 300;
```

**What never leaves:** e-mail addresses, file paths, keys, tokens and the path of a link are taken out of every text. The
address and the key are sealed on this computer; the API, the log and the backups never hold them, only the address's host.

## Why Chrome, not the networks' APIs

Only the networks' own schedulers book ahead and still post while this PC is off.

| Network | API status, November 2026 | Decision |
|:--|:--|:--|
| TikTok | Audited apps only. Unaudited apps post privately, and a tool for your own accounts is rejected. No publish-time field. | Keep Chrome. |
| X | Pay per use: about $0.015 a post, $0.20 with a link. No scheduling found. | Keep Chrome. The API is a possible fallback for "post now". |
| Google Business Profile | Posts take photos only (no video). The Q&A API closed on 3 Nov 2025. Reviews API is active. | Keep Chrome for posts. Use the API later for reviews. |
| LINE | The Messaging API sends now and cannot schedule. LINE 投稿 (which replaced VOOM) has no API. | Keep Chrome. The studio calls it LINE short video; posting there waits until the account has it. |
| LinkedIn | The Community Management API is hard to get and accepts only "published now" posts. | Keep Chrome. |
| Threads | The API works for the owner as a tester on their own app, but cannot schedule. | Possible way to un-pause Threads (ROADMAP item). |
| Instagram | API exists | Off on purpose: another person posts it. |
| Xiaohongshu | No public posting API | Stay manual. |

## Worth adding later

| Integration | Value | Plan |
|:--|:--|:--|
| Tracking links (`utm_campaign=<reel>`) | High: count bookings per reel, not just views | Done: `visits.py` |
| Google reviews | High: answer reviews quickly, with replies approved by the owner | Done: Post › Comments |
| OpenTimelineIO export | Medium: fine-tune a reel in Premiere 25.6+ or DaVinci Resolve 18.5+ | [Roadmap](ROADMAP.md) |
| iCloud, Drive or Dropbox folders | High and nearly free: the folder watcher already catalogues any folder | A how-to in the user guide |
| A calendar feed of bookings | Medium-low | Later |

**Not worth building:** Klook, Rakuten, Jalan or Airbnb APIs (they are booking inventory, not publishing), Canva and CapCut (no useful API; export MP4 and SRT instead).

## Not applicable to a local tool

The studio runs only on 127.0.0.1, so search engines never see it, and a sitemap, SEO or AEO for the studio itself does nothing. Those belong to a public docs site, when the engine is released. The integrations research (section 3) covers docs-as-code, OpenAPI, Mermaid and llms.txt; Ahrefs found most llms.txt files are never read.
