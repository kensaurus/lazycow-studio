# Let an AI agent run the studio (MCP)

Claude Code, Claude Desktop, Cursor or any other MCP client can make reels for you, watch the renders, plan posts and
publish what you approved. Three steps:

1. **Have the studio on this computer.** Not yet? `npx lazycow install` (a download of about 1.3 GB, usually 10 to 30
   minutes), or the double-click setup in the [README](../README.md). It must be running: **Start Lazycow** on the desktop.
2. **Connect your agent.** Claude Code: `claude mcp add --scope user lazycow -- npx -y lazycow mcp`. Claude Desktop, Cursor
   and VS Code have [one-click links](#install-it-in-one-click). [It does not work?](#it-does-not-work)
3. **Say what you want.** No videos at hand? *"Open the sample cafe in Lazycow and tell me when the reel is ready."* With
   your own: *"Add my folder C:\\Videos\\Shop to Lazycow, start from the shop story and make one reel."*

The agent answers with a link when the reel is done. You watch it and press **Approve**: Lazycow gives agents no tool
for that. (An agent you allow to run any command on this computer can do whatever you can. Keep its permissions tight.)

![Claude Code asks "what is waiting for my review?"; the lazycow server lists the reels and says approving stays with a person](img/tour/07-agent.webp)

*A real answer from the author's own studio (the author's own business project): one question, the `list_reels` tool, and an answer that ends with "Approving has to be done by you in the studio".*

## What the agent can do

The agent does not see every tool at once: a long list fills its context and makes it choose worse. It sees the everyday
ones (`studio_status`, `list_reels`, `reel_details`, `make_reels`, `job_status`, `list_posts`, `plan_post`, `publish_reel`,
`list_accounts`, `list_themes`, `setup_options`, `propose_setup`, `perf_summary`, `perf_suggest`, `check_words`) and three that
reach the rest:

| Tool | What it does | Changes anything? |
| --- | --- | --- |
| `find_tools` | Finds the studio's other tools by a few words, in English or Japanese ("move a booking", 「予約をずらしたい」), or by name. The best match comes in full, up to five others by name; `detail: "full"` gives every match's arguments. Tools that can cost money are marked | no |
| `use_read_tool` | Runs one of them that only reads and costs nothing (the research tools spend search credits, so they run with the next one) | no |
| `use_write_tool` | Runs one of them that makes, changes, posts, stops or pays for something | as that tool |

They are two runners so that a client set to always allow reading does not also allow writing: each refuses the other's
tools. To list every tool instead, set `LAZYCOW_MCP_TOOLS=all` (in the client's `env` or the studio's `.env`; in Claude
Desktop the extension's **List every tool** switch). Either way a tool still answers when a script calls it by its own name.
One or more tool names with commas between list only those, and then no other tool can be called (a name nobody knows gives none): a narrow door for an
agent that runs by itself (`LAZYCOW_MCP_TOOLS=list_reels,look_at_pictures`).

The full list is [at the end](#every-tool).

**Research is read-only.** The `research_*` tools return suggestions with their source URLs; their words are not
approved copy and nothing is posted. They need a Firecrawl key in the studio (Settings › AI); answers are cached
24 h. Shapes and errors: `docs/research-api.md`.

**Some work stays in the studio's page.** The agent has no tool for these; a person does them in the studio:

| Work | Where |
|:--|:--|
| Approve or reject a reel | Review › To review |
| Make a better version live (**Switch to the new version**) or keep the live one | Review › Better versions |
| Upload long videos to YouTube | Make › Long videos |
| Connect YouTube accounts, share a Google app with every project | Settings › General › YouTube |
| Write a theme in your own words (an agent adds the ready-made stories) | Make › New video › New theme |

**Look before a render.** `make_reels({ render: false })` plans without rendering. `reel_storyboard` then shows which line is
read over which picture, `reel_storyboard({ shot: 3 })` offers other clips for a shot, `swap_shot` puts one in, and
`render_reel` makes the reel. The match number only orders the offers: on 605 lines an AI reviewer had judged, it could not
tell the good pairs from the bad ones. So the agent should look at the pictures, or ask.

**AI tools spend money only inside the studio's limits.** `ai_run` prices the tools first and refuses (nothing spent)
over the per-reel, total or daily limit, or above its own `max_usd`; it never changes an approved or scheduled reel (pass
`into` for a copy). A voice or a living photo needs the platform's AI label when posted. Shapes: `docs/ai-api.md`.

**Approving stays with a person.** There is no approve tool. `publish_reel` checks the reel's review
status first and refuses anything that is not "approved". Approve reels in the studio's page.

Switching a reel to a better cut approves it, and approving stays a person's press in the studio (Review › Better versions › **Switch to the new version**), so no tool does it. `reel_versions`, `recut_reels` and `keep_live_version` declare an `outputSchema`: their `structuredContent` follows it, so a program can read the answer without parsing the text (MCP 2025-06-18 and later).

## Install it in one click

| Tool | How |
|:--|:--|
| Claude Desktop | Download [lazycow.mcpb](https://github.com/kensaurus/lazycow-studio/releases/latest/download/lazycow.mcpb) from the latest release and open it. Claude Desktop installs it as an extension. Its settings are optional: **Studio port**, **Studio API token**, **Studio folder** and **List every tool**. Leave them empty when the double-click setup installed the studio; otherwise pick the studio folder, and the extension reads the port and token from its `.env`. |
| Cursor | [Add lazycow to Cursor](https://cursor.com/install-mcp?name=lazycow&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImxhenljb3ciLCJtY3AiXX0%3D) |
| VS Code | [Install lazycow in VS Code](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522lazycow%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522lazycow%2522%252C%2522mcp%2522%255D%257D) |
| Claude Code | `claude mcp add --scope user lazycow -- npx -y lazycow mcp` (below), or the plugin: `/plugin marketplace add kensaurus/lazycow-studio`, then `/plugin install lazycow@lazycow-studio` (not both) |

The Cursor and VS Code links add `npx -y lazycow mcp`, so they need Node 20 or newer on your PATH, like the lines below.
The same server is in the official MCP Registry as `io.github.kensaurus/lazycow`, for clients that install from it.

## Add it to Claude Code

The quickest way: open the studio's **Settings › Claude & API**. It has the line for each app with this computer's paths
already filled in, a **Test** button, and the last calls that reached the studio.

Run this once in a terminal. It needs Node 20 or newer and nothing else: the `lazycow` npm package carries the
same MCP server and finds the studio on this computer by itself.

```bash
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

`--scope user` makes it work in every folder. Without it, Claude Code has the tools only in the folder where you ran the
line.

Or point at the copy in your studio folder (no download; it always matches the studio's version):

```bash
claude mcp add --scope user lazycow -- node C:\path\to\lazycow-studio\server\mcp.mjs
```

If your studio runs on a different port (`STUDIO_PORT`), pass the same port to the MCP server:

```bash
claude mcp add --scope user lazycow-4318 -e STUDIO_PORT=4318 -- node C:\path\to\lazycow-studio\server\mcp.mjs
```

The same works for a second studio pinned to one project (`STUDIO_PROJECT=<id> STUDIO_PORT=4318 npm run review`). Give it
its own name, as above: with a name that is taken, Claude Code answers `MCP server lazycow already exists` and adds
nothing. Its tools then act on that project only.

Check it: ask *"Is the studio running?"*, press **Test** in Settings › Claude & API, or run `npx lazycow doctor --mcp`.
`claude mcp list` is not enough: it says Connected as soon as the MCP server starts, also when no studio runs.

## Add it to Claude Desktop

The extension above is the easy way. To write the config by hand instead, open Settings › Developer › Edit Config. That opens `claude_desktop_config.json`
(Windows: `%APPDATA%\Claude\claude_desktop_config.json`; macOS:
`~/Library/Application Support/Claude/claude_desktop_config.json`). Add the `lazycow` entry, then restart
Claude Desktop:

```json
{
  "mcpServers": {
    "lazycow": {
      "command": "node",
      "args": ["C:\\path\\to\\lazycow-studio\\server\\mcp.mjs"],
      "env": { "STUDIO_PORT": "4317" }
    }
  }
}
```

In JSON, a Windows path needs double backslashes. `env` is optional; 4317 is the default.

With the npm package instead of a path: `"command": "npx", "args": ["-y", "lazycow", "mcp"]`. It finds
the studio by `STUDIO_PORT` / `STUDIO_API_TOKEN`, else the `.env` in `LAZYCOW_DIR`, else the folder the double-click
setup recorded.

## If the studio asks for a token

With `STUDIO_API_TOKEN` set in the studio's `.env` (useful on a shared computer), every caller must carry the token.
Whether you have to do something depends on how the MCP server starts:

| It starts as | The token |
|:--|:--|
| `node …/lazycow-studio/server/mcp.mjs` | Read from that folder's `.env`. Nothing to do |
| `npx lazycow mcp` or the Claude Desktop extension, studio set up by the double-click installer | Found through the folder the installer recorded. Nothing to do |
| `npx lazycow mcp` or the extension, any other studio folder | Set `LAZYCOW_DIR` to the studio's folder (the extension: **Studio folder**), or `STUDIO_API_TOKEN` to the token |

Put either in the client's `env`, or after `-e` in the Claude Code line.

## It does not work

Start here: `npx lazycow doctor --mcp`. It goes through the line from your app to the studio, one step at a time, says where
each setting came from and what to do about the first thing that is wrong. It never prints the token, and it exits 1 when
something is wrong (`--json` for scripts).

```
✓ Settings  port 4317 (the default), token set (from STUDIO_API_TOKEN in this environment)
✓ MCP       lazycow mcp 0.59.0 starts
✓ Studio    the studio answers at http://127.0.0.1:4317
✗ Token     the one in use is not the studio's
    → copy STUDIO_API_TOKEN from the .env in the studio's folder
- Tools     not reached
```

It sees the settings of the terminal you run it in and of the studio's `.env`, not the `env` block in your app's config. The
**Test** button in Settings › Claude & API starts the line shown on that page.

| The agent says | What it means | Do this |
|:--|:--|:--|
| It has no Lazycow tools | Added for another folder, or the app has not been restarted | Add it again with `--scope user`, then restart the app |
| `MCP server lazycow already exists` | The name is taken, often by another studio | Use another name (`lazycow-4318`), or `claude mcp remove lazycow` first |
| Lazycow Studio is not running at … | Nothing answers on that port | Start the studio. If it prints another port, set `STUDIO_PORT` to that one |
| … answered a moment ago and does not now | The studio restarts after some changes; each call waits up to 15 seconds for it | Try again in half a minute; then start the studio |
| Something else answers at … | Another program has that port | Set `STUDIO_PORT` to the port in the studio's own address |
| STUDIO_PORT is "…", which is not a port | A typing mistake in the setting | Write the number only, such as `4317` |
| … asks for its API token, and this MCP server has none | The studio has a token, the app does not | [Give it the token](#if-the-studio-asks-for-a-token) |
| … refused the API token this MCP server sent | An old or mistyped token | Copy `STUDIO_API_TOKEN` from the studio's `.env` again |
| This MCP server is … and the studio is … | The app still runs the version from before an update | Restart the app |

Settings › Claude & API › **Last calls** lists what reached the studio, with **Errors only**. A call that never got there is not
in it; that is one of the first five rows above.

## Add it to Cursor

Use the link above, or put the same `mcpServers` block in `.cursor/mcp.json` (this project) or `~/.cursor/mcp.json`
(every project). In VS Code the block is called `servers`, in `.vscode/mcp.json`.

## Things to ask it

- "Is the studio running? What is waiting for my review?"
- "Make reels for the fire and aerial themes from footage since 1 November, and tell me when they finish."
- "Which approved reels have no post planned? Plan each one on YouTube at 19:00 Japan time, one a day."
- "Which days are still free in the next two weeks? Show me what fits, and book the ones I say yes to."
- "Read the script about cold coffee and make the first line shorter."
- "Publish fire-1107 to Bluesky now."
- "Why did the last render fail?"

## How it works

The MCP server speaks JSON-RPC 2.0 over stdio, one message per line. It supports the current MCP
revision (2026-07-28: the version is sent on every request, `server/discover`) and the earlier
`initialize` handshake (2025-11-25, 2025-06-18, 2025-03-26, 2024-11-05). Each tool is one or a few calls
to the studio's HTTP API on `127.0.0.1` (see `server/00_readme.md`), so the studio enforces every rule
the page does: disk space, render rules, consent before approval, network connections.

The everyday tools, the storyboard, versions and trip films also declare the shape of their answer (`outputSchema`).
Every tool answers with text for the model: one plain sentence, then the data as JSON. The same data also comes as
`structuredContent` (an object; a list arrives as `{ "items": [...] }`), so a program can read it without parsing the
text. Account secrets are removed from both. A failed call answers `isError: true` with a sentence that says what to do.
Arguments are checked against each tool's schema first; a bad one never reaches the studio.

Tests (`npm test`):

- `test/mcp.test.mjs`: the protocol, the refusals (no approve tool, unapproved reels, AI over the limits), no secrets.
- `test/mcp-every-tool.test.mjs`: all 117 tools, each called once against a fake studio, through `server/mcp.mjs` and
  through the npm package (`npx lazycow mcp`); the short list, `find_tools` and the two runners; and every route the tools call is in `docs/openapi.yaml`.
- `test/lazycow-package.test.mjs`: the npm package (files, attribution, client, installer).

## Every tool

| Tool | What it does | Changes anything? |
| --- | --- | --- |
| `studio_status` | Is the studio up, which project, what it holds and what comes next, can this computer render, what is rendering | no |
| `studio_guide` | Where something is and how it is done (`question`, in your own words), what to do next, what a page is for, and tips for better videos and more viewers, each network's advice with its own page | no |
| `weekly_goals` | This week's three small goals, how many of the last 12 weeks had something done, and the next filming day; sets their size or the day | only the goals and the day |
| `list_reels` | Reels with their review status (draft, rendered, approved, rejected, reroll, making) | no |
| `reel_details` | One reel: shots, music, network files and whether each fits its network, review notes, render job | no |
| `reel_storyboard` | Each line of a reel beside the picture it is read over, before or after a render, with what the AI review saw there; with `shot`, the clips that would suit that line best | no |
| `swap_shot` | Put one of those clips in, and render again (`render: false` saves the plan only). Refused for an approved, booked or posted reel | yes, on this computer |
| `set_words` | Write your own words over one shot, and render again; the title and the post that quote the old words follow, and the old line's English goes out of the post. Refused for an approved, booked or posted reel | yes, on this computer |
| `set_season` | The season a reel is posted in: `summer` keeps a picnic out of January; `auto` goes by its pictures. Nothing is rendered or posted | yes, on this computer |
| `slow_lines` | Lines too fast to read (`check_plan`) stay up longer: the shots under them run on, then the reel renders again. No word and no picture changes | yes, on this computer |
| `render_reel` | Render a reel planned with `render: false` | yes, on this computer |
| `pick_diverse_reels` | k reels that are fresh and unlike each other (MMR over freshness and sameness), from a review status or a list | no |
| `setup_options` | Every setting an agent may propose, with its value now and its limits; what stays with the person; the plan that waits | no |
| `propose_setup` | Sends a setup plan, or adds to the one that waits. Nothing changes until the person presses ([one-prompt-setup.md](one-prompt-setup.md)) | only the waiting plan |
| `list_themes` | Themes a reel can be made for (a theme made from a genre preset names its genre), and the genre presets any project can add | no |
| `add_footage_folder` | Add a folder with your photos and videos; the studio reads it and keeps watching it. The files stay where they are | yes, on this computer |
| `add_theme_preset` | Save a starter story (`cafe`, `guesthouse`, `campsite`, `shop`, `restaurant`, `app`, `day-here`, `how-made`, `come-visit`) or a genre preset as this project's own theme: `myth` (a common myth about us), `before` (before you come, counted down), `which` (which one? two pictures side by side), `sound` (just the sound, no music), `take` (one take: two long shots), `note` (the owner's note: a few first-person words in handwriting). Its music, cut, look, recipe and letters are used by `make_reels` and `make_reel` | yes, on this computer (renders and posts nothing) |
| `make_reels` | One new reel per theme from the newest footage, queued to render. Each reel draws what kind of reel it is (`format`, `sound`, `text`, all `auto` by default; `cut: "auto"` draws the cut too), the kinds seen least lately first. A drawn format its footage cannot carry is replaced by another before the reel goes without one; a sound, text or cut it cannot carry falls back to the plain one. `recipe` stages them all with one word recipe (`countdown` `timeline` `pov` `altitude` `report` `myth` `packing` `route` `quiz`, or `none`) | yes, on this computer |
| `video_kinds` | The broad kinds of video this project makes (advert, product, review, event, behind, news, explainer, teaching, language, recipe, fitness, interview, viral, comedy, animation, gaming, pets, story, vlog, travel, music, dj, relax, beforeafter), up to three; new reels take turns at them | yes, on this computer |
| `make_reel` | One new reel for one theme under a name you choose | yes, on this computer |
| `other_opening` | Make a second reel from one that opens on another clip, one that moves | yes, on this computer |
| `three_openings` | Three files of one reel that differ only in the first shot or the headline, kept with it to compare; `make: false` shows them. A person picks the one that is posted | yes, on this computer |
| `reel_questions` | The questions reels can end on, which reel asks and which answers, and what is still owed; with `could`, the reels whose footage shows an answer | no |
| `propose_question` | Suggest a question with a one-word answer; no reel uses it before a person approves it | yes, as a suggestion |
| `question_in_reel` | A reel in Review ends on an approved question (`ask`), answers one (`answer`) or loses either (`off`), and is made again | yes, on this computer |
| `remix_reel` | Re-render only a reel's sound; `ambience` switches the quiet sound of the place under the cuts on or off | yes, on this computer |
| `reel_versions` | Better cuts waiting beside their live reels (what changed, the AI review before and after, the first booking), reels a re-cut could help, and those that stay as they are; with `slug`, every version of one reel | no |
| `recut_reels` | Make a better cut beside the live one (`slug`, `slugs` or `booked: true`) as a background job (`job_status` slug `versions`); nothing live changes | yes, on this computer |
| `keep_live_version` | Throw away one candidate cut (`slug`, `n`) and keep the live one; its files are deleted | yes, on this computer |
| `trip_films` | The long videos planned and built from a trip's footage; with `ideas: true`, what the footage can become, with minutes and price | no |
| `make_trip_films` | Plan long videos, or build one (`build_film`), in the background. A plan that is there is replaced only with `replace: true` | yes, on this computer (chapter names and music cost a little, inside the AI limits) |
| `make_product_video` | An intro video for an app, from its store page or website (`link`), your own `files`, or a release kit; with only `name`, for an app that is already in. Tall, wide, square, or an App Store preview from screen recordings; `film` changes its look, music, effects, voice and length ([product-kit.md](product-kit.md)). Returns the video id for `job_status` | yes, on this computer |
| `app_stories` | An app's feature films, scene by scene: which screen, what is pressed, where the result is, the words and the voice. Read them, or replace them; `readings` says how a Japanese voice says names; `files` adds screenshots. Then `make_product_video` with `story` ([product-kit.md](product-kit.md#stories)) | yes, on this computer |
| `app_video_extras` | An app's earlier videos and the lines its video says; keep your own recording of a line, or delete an earlier video | yes, on this computer |
| `connect_mushi` | Connect the apps to their Mushi projects, all at once and with no code to copy. `step`: `start` answers a page a person approves in Mushi, `check` lists each app with the project it seems to be, `connect` connects the pairs in `apps`, once the person agreed to them | yes (makes a key in Mushi for each app's videos) |
| `send_video_to_mushi` | Send a finished app video (`name`, `preset`), or an explainer that shows the app (`explainer`), to the app's Mushi project, where the team can watch it. Connect the app first with `connect_mushi`, or on the App videos page. Mushi keeps one copy of a file, so sending it again is safe | yes (uploads the video to Mushi) |
| `make_photo_posts` | Photo posts from the project's own photos: carousels in the studio's looks, or 9:16 Instagram Stories in one format (`storyFormat`: poll, quiz, sequence, slider, trio, countdown, addyours). A sticker format leaves an empty zone and names the sticker to add by hand in the Instagram app (the publishing API cannot add one); follow with `job_status` slug `stills` | yes, on this computer (posts nothing) |
| `book_photo_set` | Book a photo post a person **approved** as one post with every slide on the Facebook Page or Bluesky (`id`, `network`, `at`; without `at` the next free lunchtime), or take the booking back (`take_back`). Without `id`, the sets, which are approved and where each is booked or out. A slide with a face is left to a person | yes, **posts to the internet** at its time |
| `export_photo_set` | Make a photo post's pictures in the size another site asks for (`size`: `xiaohongshu` 3:4, or `nap-camp` 3:2 without words), to download and post by hand. Posts nothing. |
| `job_status` | Progress of a render, remix, upload or post | no |
| `render_next` | Put a video that waits to be made at the front of the line, or back in its own place; the one being made is not stopped | yes, on this computer |
| `cancel_job` | Stop a render or remix | yes, on this computer |
| `list_posts` | The posting log | no |
| `plan_post` | Add a "post this then" reminder (posts nothing) | yes, on this computer |
| `undo_review` | Take back the person's yes or no, so the video waits for review again. Refused once a booking used it | yes |
| `unused_videos` | Approved videos without a booking, and why each one waits: ready, the week is full, out of season, too close to one like it, already posted, marked Don't post, or not connected | no |
| `bookings_to_watch` | Booked videos that no person has approved yet: how many days are left, what goes out on the day, what is missing, and the link to approve each one | no |
| `move_post` | Move a booking to another time (a Short scheduled on YouTube moves there too) | yes, and on YouTube |
| `stop_bookings` | Stop every booking from a day on (a dry run unless `confirm`; `done` for by-hand ones) | yes, on the networks |
| `list_accounts` | Networks on or off, account names, which ones are connected. Never passwords, tokens or keys | no |
| `list_plugins` | The plugins on this computer ([plugins.md](plugins.md)): which are on, which went off because a file changed, and what is wrong with one. Only a person can turn one on, on the studio's own page. Read-only | nothing |
| `check_connections` | Before posting: each sign-in still works, carries every permission the studio uses, Chrome is linked, how long the sign-in still lasts (where the network says), whether a post will go out, and the latest failed post per network, each with its fix. Read-only | no |
| `publish_reel` | Post an **approved** reel now, or schedule it (`three`: an Instagram Story with the cover before the reel and its last picture after it) | yes, **posts to the internet** |
| `schedule_reel` | Schedule an **approved** reel on TikTok or Google Maps through the browser helper ([helper.md](helper.md)) | yes, **schedules on the internet** |
| `list_projects` / `switch_project` | See projects, open another one (the studio restarts on it). The id `sample` makes and opens the sample cafe, to try the studio without footage of your own. A switch is refused while a job runs, and always in a studio pinned with `STUDIO_PROJECT` | switch: yes |
| `export_project` / `import_project` | Save a whole project as one file (plans, words, apps, videos; never footage, sign-ins or keys), and make a project from such a file. |
| `merge_projects` | Copy everything in one project into another. Nothing there is replaced; it is backed up first. |
| `move_app` | Move or copy an app, with its videos and explainers, to another project or to a new one of its own. |
| `alerts` | Alerts to a phone or a webhook: how they are, switch them or single events on and off, send a test. The address is typed by a person in Settings, never through a tool | yes, on this computer; a test goes out |
| `anywhere` | Whether the studio is open to your own phone and laptop, the address, the paired devices; with `connections`, which services use a post-quantum key exchange ([anywhere.md](anywhere.md)) | no |
| `back_up` | The project's backups: the last one, where they are, whether that is another disk; `now: true` makes one, of another project too with `project` | yes with `now`, on this computer |
| `read_log` | Finished jobs, AI spend, how reels were made, YouTube uploads (today's count against the 100-a-day upload allowance) | no |
| `research_ideas` | Recent web pages and news on a topic, hashtags, keywords, 3-5 post angles with sources, and ideas from your own footage (`own: true`: only those, free) | no (reads the web, uses Firecrawl credits) |
| `research_site_check` | The brand website's prices, altitude, inclusions and booking link against the approved copy's facts | no (reads the web) |
| `research_page` | One page's summary, selling points, and what it says that the approved copy does not | no (reads the web) |
| `research_events` | Upcoming events near the project's home place, with a post-by date | no (reads the web) |
| `research_links` | Whether every link in planned or scheduled posts and the profile kit still loads | no (reads the web) |
| `ai_estimate` | The price of AI tools on one reel (per tool, total) against the per-reel, total and daily limits; a product video id takes `review` only | no |
| `ai_review` | A video model watches a rendered reel: hook and look scores, captions that do not match their shot, unapproved claims, 1-3 fixes | yes for the reel (suggestions only; one review costs about $0.01, cached per render) |
| `ai_run` | Apply AI tools (sharpen, slowmo, living, foley, behind, music, voice) to a reel or an AI copy (`into`), then render; refuses over a limit | yes, on this computer (spends money inside the limits; never approves or posts) |
| `perf_summary` | What worked and what did not across posted reels (look, recipe, layout, length, hook, posting time) in plain sentences with their uncertainty ([perf-api.md](perf-api.md)) | no |
| `perf_predictions` | Every booking's frozen prediction beside its result, and whether the predictions order posts better than chance (rank correlation with a 90% range, per network) | no |
| `perf_insights` | What the numbers say: other uploads vs the studio's (rank test), rising or falling results (trend), an opening phrase only when it beats chance (permutation test), live vs Shorts subscribers | no |
| `perf_suggest` | Next-reel suggestions (look, recipe, layout, length, posting hour) by Thompson sampling, 30% exploring | no (suggestions only) |
| `perf_reel` | One reel's result beside its recipe: each post as a multiple of a typical post, and how other reels with the same look, layout, recipe, length, cut and mood did. | no |
| `perf_posts` | Every post of the last days with its latest numbers (views, likes, comments, shares, saves, % watched), the newest 40 unless `limit` says more, or one `network`; the best of each network marked | no |
| `youtube_channel` | Each connected YouTube channel: totals, Shorts / long / live summed, the newest uploads with views, engaged views, watch time and % watched | no |
| `list_comments` | Comments from YouTube, Bluesky and the Facebook Page, sorted into questions (by topic), praise and spam, with the reply drafted from the owner's saved answers | no (replying is a person's action in the studio) |
| `free_days` | The next days without a post on each network in use, and what the studio would book there (approved reels, a day and a good hour), with the tool that books each one. It books nothing: the person says yes first | no |
| `best_times` | Which weekdays and hour bands have done best, from the project's own measured posts, on the audience's clock; names a best one only when enough posts back it; a named hour band becomes the usual posting hour in Plan posts | no |
| `visits_by_reel` | Website visits per posted reel and network, from the project's own analytics (Umami, Plausible or GA4) reading the `utm_campaign` and `utm_source` on every posted link | no |
| `word_bank` | How deep the word bank is: approved headlines and lines, suggestions waiting, word sets in use, and per topic the approved lines and how often each was used (thin or worn topics first); `write: true` adds what you need to write lines yourself | no |
| `suggest_lines` | New on-screen lines from the approved copy only (the project's AI line-writer, inside the AI limits), checked and saved as suggested; a person approves them on the Words page. Without a topic it aims at the thin topics | yes (suggested lines only) |
| `check_words` | Signs that texts read as machine-written (brochure phrases, inflated words, set-ups, chat leftovers; English and Japanese), each with why and what to write instead, under the project's level | no |
| `replay_lines` | After a change to the words-and-picture rule: the judged lines it answers differently now (bad words that pass again, good words refused), and how many it never agreed with | no |
| `youtube_metadata` | The title, description, tags (fitted to YouTube's 500-character limit), language and localizations a reel would be uploaded with | no |
| `look_at_pictures` | Library files (`ids`) or a finished reel (`reel`) as numbered pictures the model can see; a video shows three of its moments | no |
| `assistant_status` | The Claude Code on the studio's computer ([assistant.md](assistant.md)): signed in or not, how much of the plan is used, the job it does and the last ones | no |
| `ask_assistant` | Hand it a job: `reels`, `lines` or `check`; `stop: true` ends it. It uses that computer's plan, and never approves or posts | yes (drafts and suggestions) |
| `add_lines` | Save on-screen lines you wrote yourself, each with the approved sentence it rests on; checked, and saved as suggested for a person to approve | yes (suggestions) |
| `find_happenings` | What was filmed, day by day, the days with the most never-shown pictures first; `where` lists every file of one day | no |
| `make_happening` | A draft about one real event from the files you choose, in order, with your own title and lines; photos move and stay at most 1.5 s | yes (a draft; `render: false` plans only, and `replace: true` plans that one again) |
| `seen_again` | Per channel, the share of its videos it had already shown in the days before, sent and booked; the scenes shown most and those never shown | no |
| `keep_camera_films` | Cameras that delete their films after some days: the places the studio copies new ones from at every look, and how many it kept; `from` adds a folder on this computer, `remove` stops one (what was copied stays). A folder on another computer is added by a person | only its own list; copies files into your data folder |
| `daily_short` | A camera's folder becomes one upright time-lapse a day, with the date, a line of words and music; also `make` one day now, join many days into one film (`many_days`), or change the hour, length, crop, words and limits | its own list, films in your data folder, and drafts; never approves or posts |
| `footage_map` | Every clip placed by what it shows and grouped into themes, how often each was used, the seasons covered, and up to five suggestions of what to film next | no |
| `closer_look` | Whether the closer look is on (the project's own vision model reads signs and says what happens in each clip; never a paid service), how many clips it has looked at; `on` and `perRun` change it | only its own setting |
| `closer_look_run` | Start the closer look on the next batch of clips (a background job) | starts a job on your computer |
| `moments` | How many videos are read into moments (each video split into the stretches that show one thing) | read-only |
| `index_moments` | Read the videos not read yet into moments (a background job); `force` reads all again | starts a job on your computer |
| `render_engine` | Which engine draws reels: `remotion` (the built-in looks, default), `hyperframes` (your own HTML composition; installed in Settings › General › Render engine) or `both` (Remotion, plus a HyperFrames copy at 9:16 to compare); `engine` and `template` change it | only its own setting |
| `natural_voice` | The read-aloud voices: with nothing, what can read now and which one new videos start with. `like` chooses that one per language. `install`: `aivis` (Japanese, 2.1 GB), `irodori` (Japanese, 1.8 GB), `phonon` (English, 75 MB) or `supertonic` (31 languages, 400 MB), once for all projects; `remove` frees the space | downloads or deletes its own files |
| `website_snippets` | For the project's own website: `videos` (each YouTube reel as an embed with its schema.org VideoObject), `llms` (an llms.txt draft from approved facts), `speed` (Lighthouse on the home and booking pages; needs a free PageSpeed key) | no |
| `website_searches` | The top Google web or video searches that showed the website, from its own Search Console | no |
| `gbp_performance` | The Google Business Profile's daily numbers and each update's 7 days after against the 7 before | no |
| `gbp_applied` | Record that the person applied for Google's Basic API Access (`case`, `on`), so the studio waits for Google instead of offering the form again; `remove: true` forgets it | no |
| `short_link_clicks` | Clicks (bots apart) on the studio's short links through the project's own Shlink server, per reel and network, first day and first week | no |
| `mentions` | Other people's recent Bluesky posts and YouTube videos that name the project, sorted into praise, question, complaint, visit, mention | no |
| `video_ideas` | What a script can start from: the questions people ask (the ones no video answers yet first), templates for questions, games and language lessons with their fields, and what each mark means. `keep` adds a question somebody asked | yes, on this computer |
| `read_script` | The project's explainer scripts, or one whole script to mend: read it, change it, `check_script`, then `save_script` with `replace: true` | no |
| `check_script` | An explainer script before it is made: errors, warnings, and marks for whether people stay and press | no |
| `save_script` | Keep a script as a draft: a whole one, or a template with your words (`learn: "th"` for a Thai lesson). `render: true` also queues the video. One that is there already under the same slug is written over only with `replace: true`. Nothing is approved or posted | yes, on this computer |
| `picture_ideas` | Films carried by one picture idea (a toy machine, a museum, torn paper, a turning board, a record, paper cut-outs), made from pictures this library has, the least seen first. Each comes as a script; write the words, then `save_script` | yes |
| `add_film` | Bring in a film that is finished already (any editor, 9:16, up to 3 minutes), with the words that stand in it. It waits in Review like every video | no |
| `check_plan` | One reel's plan before it renders: lines too fast to read, repeated pictures, an even rhythm, machine-written words; each ok, look or fix. Once rendered, also its first second: words on the first frame, and movement | no |

**App videos need no AI and post nothing.** `make_product_video({ link, preset })` reads an app's App Store or Google Play
page, or photographs its website at phone size, and makes its intro video. Or give `files` (screenshots, screen recordings
and the app icon on this computer) with `app`, or `kitUrl`, a release kit. With only `name`, it makes a video of an app
that is already in. Each app gets its own look, music and effects. `film` changes them: `film: { take: "next" }` makes
another style, and the video before it is kept (the last five of each format). It downloads what it needs (https only; every file is checked and size-capped; nothing in it is run) and queues the render behind any reel. It
returns an id such as `pv-quiet-notes-1-4-0--appstore-iphone`. Follow it with `job_status`; when it is done, the
result holds `file` (the path on this computer), `url` (the studio's link), and the checked spec (`width`, `height`,
`seconds`, `fps`, `profile`, `level`, `ok`, `problems`, `warnings`), the `encoding` it used and what ffprobe `measured`
(`videoKbps`, `audioKbps`, `audioRate`, ...). `encoding` is optional: rate control (`cbr`, `vbr`, `crf`), bit rates,
buffer, frame rate, keyframe interval, AAC bit rate and sample rate, and the sound bed. Anything left out keeps the
preset's store-compliant default. A rule the store requires refuses the call, naming the field; a rule it recommends
comes back as a note ([product-kit.md › Encoding](product-kit.md#encoding)). `ai_estimate` with `tools: ["review"]` and `ai_review` take the
same id, inside the AI limits. Presets, the kit's schema and the App Store and Google Play rules: [product-kit.md](product-kit.md).
