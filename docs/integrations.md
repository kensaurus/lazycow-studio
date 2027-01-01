# Connected services, now and later

Every outside service the studio talks to, why it uses it, and what is worth adding. The evidence, with sources and dates, is in the maintainer's dated research notes (`docs/research/`, kept out of the public copy), integrations, docs and pain points (10 Nov).

## Connected now

| Service | For | How | Where the secret lives |
|:--|:--|:--|:--|
| YouTube Data API v3 | Upload and schedule Shorts; upload long videos (private, unlisted, public or scheduled); read views. Several channels per project: `main` for Shorts, `a2`, `a3`, ... for more. Uploads have their own allowance since 1 June 2026: 100 a day per Google app; the swap uses at most 20 ([getting started](https://developers.google.com/youtube/v3/getting-started)). | The owner's own Google app (OAuth, PKCE, loopback). One app can be shared with every project. | `%STUDIO_DATA%\secrets\youtube_token.bin` and `youtube_token-a<N>.bin` (DPAPI on Windows); a shared app in `%STUDIO_HOME%\youtube_client.json` |
| Meta Graph API | Send Facebook Page Reels at their time (this computer must be on), post Instagram Stories and, once switched on, Instagram Reels; read views | The owner's own Meta app; the Page token has no expiry date | `%STUDIO_DATA%\secrets` |
| Bluesky (atproto) | Video posts. The studio sends each at its time. | "Sign in with Bluesky" (OAuth, about 2 weeks) or an app password | `%STUDIO_DATA%\secrets` |
| Mastodon (off until you switch it on) | Video posts on your own server. The studio sends each at its time. [How](#mastodon) | Your server's address and an access token you make there | `%STUDIO_DATA%\secrets`, sealed |
| Your own webhook (off until you switch it on) | Hands each booked video to n8n, Make, Zapier or your script. [How](#your-own-webhook) | A signed POST with the file (`py/studio/connectors/webhook.py`) | `%STUDIO_DATA%\secrets`, sealed |
| X (by hand until you connect it) | Video posts through X's paid API, with your own developer app. The studio sends each at its time and reads its numbers. [How](#x) | "Connect with X" (OAuth 2.0); the sign-in renews itself (`py/studio/connectors/x.py`) | `%STUDIO_DATA%\secrets`, sealed |
| Plugins (off until you turn one on) | A network somebody else wrote. [How](plugins.md) | A folder in `<STUDIO_HOME>/plugins` | Each plugin's own file in `%STUDIO_DATA%\secrets`, sealed |
| The owner's Chrome (Playwright extension) | Book TikTok, Google Maps, LINE, LinkedIn and Pinterest in each site's own scheduler (never X, which forbids it) | `server/helper.mjs`, [helper.md](helper.md) | `PLAYWRIGHT_MCP_EXTENSION_TOKEN` in `.env` |
| Google Photos Picker API | Import picked photos and videos | OAuth, read-only scope | `%STUDIO_DATA%\secrets` |
| Firecrawl | Learn › Research: web research, read-only | API key | `FIRECRAWL_API_KEY` in `.env` |
| OpenRouter | The AI reviewer (also the judge of a new version), Research angles, Words suggestions (the owner approves each), long-video chapter names | API key, inside the daily budget | `.env` |
| fal.ai | Paid AI tools on a reel (slow motion, sharpen, music, voice); the music bed of a long video | API key, priced first, inside the limits | `.env` |
| Together AI | Nothing yet: Settings checks and saves the key and the Log shows its balance, but no tool calls it | API key | `.env` |
| Openverse | CC0 and public-domain music | No key, 200 searches a day | — |
| Mushi Mushi (optional, off by default) | A bug-report button on the studio page: a report carries a screenshot, the console log and the page state to your own Mushi Mushi app, which explains it against this repo | The script tag from Mushi Mushi's Set up page, added to `<head>` only when both settings are set (`server/ui.mjs` `reportButton`) | `MUSHI_PROJECT_ID` and `MUSHI_API_KEY` in `.env` |
| Your calendar app (off until you make an address) | [Your bookings in your calendar](#your-calendar), read again by itself | A private address on this computer, or on a paired phone (`server/calendar.mjs`) | The address is shown once; only its SHA-256 is kept, in `%STUDIO_DATA%\calendar.json` |
| ntfy, or a webhook (off by default) | [Alerts](#alerts): tell a person away from the computer that something needs them | One HTTP POST per alert to the address you give (`server/notify.mjs`) | `%STUDIO_DATA%\secrets`, sealed |

## Mastodon

1. On your server, open **Preferences › Development › New application**. Tick `profile`, `write:media` and
   `write:statuses`, save, and copy **Your access token**.
2. In the studio: **Settings › Accounts**, switch Mastodon on, and paste the server's address and the token.

The studio reads from your server how many letters, how big a file and which kinds of video it takes, and keeps to
that. Every try of one post carries the same key, so a post that is tried again does not appear twice.

Other servers with the same API, such as Pixelfed or GoToSocial, may work. Nobody has tried them with the studio.

## X

X's rules forbid a script on its website, so the studio never posts, moves or deletes there in your Chrome. Without a connection you post on X
yourself. With one, the studio posts through X's paid API. You pay X directly; the studio never sees your card.

1. Open [console.x.com](https://console.x.com) and sign in with the account that should post. Read X's agreement and
   accept it if you agree.
2. **New App**: choose the type **Native App** with **Read and write**. Copy the callback address from the studio
   (**Settings › Accounts › X › Let the studio post here**) into it, exactly as shown.
3. **Billing**: buy a small amount of credits and set a monthly limit.
4. Copy the app's **Client ID** into the studio and press **Connect with X**.

What X charged on 31 December 2026 ([its price list](https://docs.x.com/x-api/getting-started/pricing)): about $0.015 a
post, $0.20 a post with a link, and $0.001 for each of your own posts whose numbers are read. For that reason the studio
leaves the link out unless you choose otherwise. The Post page shows the price and the text as it goes out.

If X's page says that something went wrong, the callback address or the Client ID differs. When an answer from X is lost,
the studio looks at your newest posts before it says anything, so one video is not posted twice.

## Your own webhook

For a network the studio does not know, or a workflow of your own. At the booked time the studio sends one POST to your
address. Your side posts it wherever you like.

**Settings › Accounts**, switch Webhook on, paste the address, press **Make a key**, and keep the key for your side. The
studio sends a small test first (`lazycow.test`) and connects only when your side answers 2xx.

The address must be `https://`. `http://` works only on this computer and your own network. The studio follows no
redirect.

The request is `multipart/form-data` with two parts: `event` (JSON) and `video` (the file). The studio cannot be reached
from outside, so it sends the file itself, not a link. Choose **Words and facts only** when your service takes small files only.

```json
{
  "type": "post.due",
  "timestamp": "2027-01-04T10:00:00Z",
  "data": {
    "id": "morning-coffee",
    "title": "Morning at the cafe",
    "text": "Good morning.\nhttps://cafe.example #cafe",
    "language": "en",
    "tags": ["cafe"],
    "link": "https://cafe.example",
    "video": { "name": "morning-coffee.mp4", "type": "video/mp4", "bytes": 8123456, "sha256": "…", "seconds": 14.2, "attached": true }
  }
}
```

When your address is on this very computer, `video.path` says where the file is.

It is signed as [Standard Webhooks](https://www.standardwebhooks.com/) says, over the text of the `event` part:

| Header | Means |
|:--|:--|
| `webhook-id` | The same for every try of one post. Act on each id once. |
| `webhook-timestamp` | Seconds since 1970. Refuse one older than five minutes. |
| `webhook-signature` | `v1,` and the base64 HMAC-SHA256 of `<id>.<timestamp>.<event>` |

```js
const key = Buffer.from(secret.replace("whsec_", ""), "base64");
const want = createHmac("sha256", key).update(`${id}.${timestamp}.${eventText}`).digest();
const got = Buffer.from(signature.replace("v1,", ""), "base64");
const ok = want.length === got.length && timingSafeEqual(want, got) && Math.abs(Date.now() / 1000 - timestamp) < 300;
// The signature covers the event. The event names the file's SHA-256: compare it with the file you got.
```

| Your answer | What the studio does |
|:--|:--|
| 2xx | Done. With `{"url": "https://…"}` in the answer, that link is kept as the post's address. |
| 429 or 5xx | Tries again later. A short `Retry-After` is waited out. |
| 410 | Sends nothing more until you connect again. |
| anything else | The post failed, with your words as the reason. |

## Your calendar

**Post › In my calendar › Make an address** gives one address for every booking of the open project: what is planned,
booked, and what went out in the last 60 days. Add it to your calendar app as a subscription. The file asks
to be read again every hour; each app decides that itself. Then a moved post moves there too. The address was tested with the
studio's own tests, not yet in each of these apps.

| Where | How |
|:--|:--|
| Apple Calendar on this Mac | **File › New Calendar Subscription**, paste the address ([Apple](https://support.apple.com/en-us/102301)) |
| iPhone or iPad | Open the studio on it ([Anywhere](anywhere.md)) and make the address there. Then add it in Calendar as a subscription ([Apple](https://support.apple.com/en-us/102301)) |
| Android | The same, with an app that subscribes to calendar files, such as [ICSx⁵](https://icsx5.bitfire.at/) |
| Google Calendar, Outlook on the web | Google takes only [public addresses](https://support.google.com/calendar/answer/37100), and this one answers only on your computer and your own devices. Press **Save as a file** and import it. It does not update by itself |

A calendar app sends no token and no cookie, so the address itself is the key. Whoever has it can read titles, networks
and times, and nothing else. It works only where it was made: on this computer, or through the door of a paired device,
where it ends when you remove that device. **New address** ends the one before. With `STUDIO_API_TOKEN` set, making one needs the token.
When another project is open, the address does not answer.

`POST /api/posts/calendar` with `{"on": true}` makes one. `GET /api/posts/ics?all=1` is the file. There is no MCP tool: an
address that opens without a sign-in is for a person to make.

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
| X | Pay per use: about $0.015 a post, $0.20 with a link. No scheduling found. | Built in December 2026 ([how](#x)): the studio sends at the booked time. Never Chrome. |
| Google Business Profile | Posts take photos only (no video). The Q&A API closed on 3 Nov 2025. Reviews API is active. | Keep Chrome for posts. Use the API later for reviews. |
| LINE | The Messaging API sends now and cannot schedule. LINE 投稿 (which replaced VOOM) has no API. | Keep Chrome. The studio calls it LINE short video; posting there waits until the account has it. |
| LinkedIn | The Community Management API is hard to get and accepts only "published now" posts. | Keep Chrome. |
| Threads | The API works for the owner as a tester on their own app, but cannot schedule. | Not built: you post on Threads by hand. |
| Instagram | Built, through the Facebook connection | Stories go out from the studio. Reels to the feed are off until you switch them on, because many accounts are run by someone else. |
| Xiaohongshu | No public posting API | Stay manual. |

## Worth adding later

| Integration | Value | Plan |
|:--|:--|:--|
| Tracking links (`utm_campaign=<reel>`) | High: count bookings per reel, not just views | Done: `visits.py` |
| Google reviews | High: answer reviews quickly, with replies approved by the owner | Done: Post › Comments |
| OpenTimelineIO export | Medium: fine-tune a reel in Premiere 25.6+ or DaVinci Resolve 18.5+ | Done: the reel's Files tab › For another editor (.otio), `GET /api/reel/otio` |
| iCloud, Drive or Dropbox folders | High and nearly free: the folder watcher already catalogues any folder | A how-to in the user guide |
| A calendar feed of bookings | Medium-low | Done: Post › In my calendar |

**Not worth building:** Klook, Rakuten, Jalan or Airbnb APIs (they are booking inventory, not publishing), Canva and CapCut (no useful API; export MP4 and SRT instead).

## Not applicable to a local tool

The studio runs only on 127.0.0.1, so search engines never see it, and a sitemap, SEO or AEO for the studio itself does nothing. Those belong to a public docs site, when the engine is released. The integrations research (section 3) covers docs-as-code, OpenAPI, Mermaid and llms.txt; Ahrefs found most llms.txt files are never read.
