# lazycow

**Your phone videos, made into short reels on your own computer. You press Approve.**

![In Review a reel plays and the pointer rests on Approve; then the Posting week shows reels already booked, one a day per network](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/approve.gif)

This package installs [Lazycow Studio](https://github.com/kensaurus/lazycow-studio), and connects it to your AI agent or your code.

| You want to… | Run |
|:--|:--|
| **Make reels** from your videos | `npx lazycow install` |
| **Let an AI agent** help (Claude, Cursor) | `claude mcp add --scope user lazycow -- npx -y lazycow mcp` |
| **Write a script** | `import { createClient } from "lazycow"` |

Not sure your computer can run it? `npx lazycow doctor` tells you, and downloads nothing.

[Watch how it works: short films](https://kensaur.us/lazycow/guide/#idea) · [See every page in motion](#every-page-in-motion) · [Prefer to click? Download, unzip, double-click](https://github.com/kensaurus/lazycow-studio#three-steps)

## Say it in one sentence, and it sets itself up

Open the studio and a blank page asks what you do. *"I run a small bakery in Lyon called Petit Four. Two short videos a week on Instagram and TikTok, no prices."* It builds the studio in front of you, shows every change before it happens, and waits for one press.

<a href="https://github.com/kensaurus/lazycow-studio/blob/main/docs/one-prompt-setup.md"><img src="https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/one-prompt-setup.webp" width="840" alt="The setup chat. On the left, the questions and answers. On the right, a small studio drawn from them: its name on the roof, a clock, a postbox for each network and the first video on a screen."></a>

Your own agent can do it too: connect it (the second line of the table), then say *"Set up my Lazycow studio"* and what you do. It proposes; you press. [How it works](https://github.com/kensaurus/lazycow-studio/blob/main/docs/one-prompt-setup.md)

## Your first reel

<p align="center"><img src="https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/first-reel.svg" width="480" alt="Your first reel in five steps, one square for each minute of your time. 1, Install: 2 minutes, then the computer works alone for 10 to 30. 2, Add your videos: 1 minute, then a wait. 3, Make a reel: 1 minute, then 6 to 14. 4, Watch, then Approve: 5 minutes. 5, Post it: 2 minutes."></p>

```
npx lazycow install
```

**No videos at hand?** When the studio opens, press **Try it with a sample cafe** on Today. It makes a reel from ten ready photos. Step by step, with pictures: [your first reel](https://github.com/kensaurus/lazycow-studio/blob/main/docs/first-reel.md).

Free under Apache-2.0. One part has its own licence: [Remotion](https://www.remotion.dev/license), which draws the words, is free for people and for companies of up to 3 employees; **a larger company needs a Remotion company licence**.

## How it works

<p align="center"><img src="https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/how-it-works.svg" width="480" alt="You in a browser, an AI agent over MCP and your script over HTTP all reach one studio on your computer, at 127.0.0.1:4317. It reads your photos and videos without changing them, picks moments with CLIP on your own processor, and makes the reel with Remotion and ffmpeg. You press Approve. Then the reel goes to the networks you use. Cloud AI is off until you add your own paid key."></p>

- **No key, no account.** Finding clips, words, music and the finished video need neither.
- **Approve is yours.** An agent has no tool for it, and a script should leave it to you.
- **Paid AI is a choice.** With your own key: a reviewer and suggested lines (OpenRouter), slow motion, music and voice (fal.ai).
- **Or use your own model** for the writing and the picture questions: Ollama, LM Studio, vLLM, llama.cpp, or any OpenAI-compatible server (Settings › AI, or `STUDIO_LLM_BASE_URL` in `.env`).

| Read more | |
|:--|:--|
| [What leaves your computer](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md#what-leaves-your-computer) | [Run it fully local](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md#run-it-fully-local) |
| [How it picks moments](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md#how-it-picks-which-moments-to-use) | [Every AI and ML model](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md#ai-and-ml-models) |
| [Use your own LLM](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md#use-your-own-llm) | [Architecture](https://github.com/kensaurus/lazycow-studio/blob/main/docs/architecture.md) |

**What to film:** many short takes of 5 to 15 seconds. A reel uses at most one shot of 1 to 4 seconds from each file. [Filming guide](https://github.com/kensaurus/lazycow-studio/blob/main/docs/filming-guide.md) · [撮影ガイド](https://github.com/kensaurus/lazycow-studio/blob/main/docs/filming-guide.ja.md)

## Check this computer first

```
npx lazycow doctor
```

One screen, and nothing is downloaded. It ends with one word:

| It says | It means | Exit code |
|:--|:--|:--|
| ✅ **READY** | Go on: `npx lazycow install` | 0 |
| 🐢 **SLOW** | It will run, slower or with less room. The line says why | 1 |
| ⛔ **BLOCKED** | It cannot run here yet. The line says why, and what to do | 2 |

An Intel Mac is BLOCKED: the footage search runs on PyTorch, which has had no Intel-Mac (macOS x86) builds since 2.2.

<details>
<summary><b>What it checks, and what it prints</b></summary>

System and processor type, threads, memory, free disk where the studio goes, graphics, any Python, Node or ffmpeg already there, and whether each download site answers (5 s each, all at once). A 3-second processor test then estimates the time per reel from the reference PC (Ryzen 9 5950X, 32 threads: a median 357 s over 364 real builds). Shortened, it looks like this:

```
Lazycow check · Windows 11 x64 · 32 threads · 64 GB RAM
✓ Free space on C: 774 GB (needs 6 GB to install, 20 GB for renders)
✓ Downloads reachable: github.com, nodejs.org, pypi.org, … (10 of 10)
! Graphics: AMD found. Lazycow renders on the processor today.
Estimated time per reel: about 6 minutes
Verdict: READY. Install downloads about 1.3 GB and takes 10–30 minutes.
```

`--json` for scripts, `--dir <folder>` to check another drive, `--offline` to skip the network.

</details>

<details>
<summary><b>No Node yet? The same core check in one line</b></summary>

Windows PowerShell:

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

macOS, Linux:

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

</details>

## Install the studio

```
npx lazycow install
```

1. It runs the check above. BLOCKED downloads nothing (`--force` installs anyway).
2. It downloads this version from GitHub and checks it against the SHA-256 built into this package.
3. It unpacks to `~/Lazycow Studio` and starts the setup, which brings its own Node, Python and ffmpeg: 10 to 30 minutes.

**It never deletes or overwrites anything.** A folder with something in it is refused, and so is a file of that name.

| Option | What it does |
|:--|:--|
| `--dir <folder>` | Installs into another folder, new or empty |
| `--yes` | Takes every suggestion |
| `--force` | Installs on a BLOCKED computer |

On Linux, and on a Mac with `--yes`, the setup runs in the same terminal; when it stops, the command exits 1. If unpacking fails, the checked download is kept and the message has the command that uses it.

Prefer to click? Download the zip from [Releases](https://github.com/kensaurus/lazycow-studio/releases), unzip it, read `README.TXT`, and double-click **Start Lazycow**.

## Update, repair, remove

An open studio is closed for it (from 0.72; an older one asks you to restart the computer first).

| | Run |
|:--|:--|
| **Update** to the newest version | `npx lazycow@latest update` |
| **Repair**: the program files as they were released | `npx lazycow@latest update --force` |
| **Remove** | [How to remove it](https://github.com/kensaurus/lazycow-studio/blob/main/docs/reference.md#update-repair-remove) |

Only the program's files change. Your reels, settings, sign-ins and footage stay. The files it replaced are kept in `before-update-<old version>` in the studio folder until you delete them, and are put back if a step fails.

## Connect an AI agent (MCP)

<p align="center"><img src="https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/agent.svg" width="480" alt="You: make one reel from my folder. Your agent: your draft is ready, watch it here; it picked the clips and nothing is posted. You press Approve; there is no tool for this. Your agent: booked, on the networks you chose."></p>

**Claude Code** (`--scope user` makes it work in every folder):

```
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

**Claude Desktop or Cursor** (`claude_desktop_config.json` / `.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "lazycow": {
      "command": "npx",
      "args": ["-y", "lazycow", "mcp"]
    }
  }
}
```

**Then say what you want:**

- *"What is waiting for my review?"*
- *"Open the sample cafe in Lazycow and tell me when the reel is ready."*
- *"Add my folder C:\Videos\Shop to Lazycow, start from the shop story and make one reel."*

**It does not work?** `npx lazycow doctor --mcp` checks the port, the studio, the token and the tools one after another, and says what to do about the first one that is wrong. More in [It does not work](https://github.com/kensaurus/lazycow-studio/blob/main/docs/mcp.md#it-does-not-work).

The server finds the studio by itself: `STUDIO_PORT` and `STUDIO_API_TOKEN` when set, else the `.env` in `LAZYCOW_DIR`, else the folder the setup recorded. So your agent config never holds a copy of the token. It calls no model itself, so your agent can use any model.

### The tools

Your agent sees 15 everyday tools, plus `find_tools`, `use_read_tool` and `use_write_tool`, which reach the others when it needs them. Set `LAZYCOW_MCP_TOOLS=all` to list every tool at once.

<details>
<summary><b>The 117 tools, by area</b></summary>

"Reads" change nothing "spends" means paid AI, priced first and kept inside the studio's limits.

| Area | Tools |
|:--|:--|
| The studio | `studio_status`, `anywhere` (is it open to your phone, and how safe are the connections), `studio_guide` (what to do next, and tips for better videos and more viewers), `weekly_goals` (this week's three small goals, and the day to film next), `setup_options` and `propose_setup` (set the studio up in a chat: the person watches it build, and presses), `list_projects`, `switch_project`, `read_log` (reads, except switching); `back_up` (how the backups are, or one now, of any project); `alerts` (tell a phone or a webhook when something needs a person); `export_project`, `import_project` (a whole project as one file), `merge_projects`, `move_app` (an app into another project, or one of its own) |
| Reels | `video_kinds` (the broad kinds the project makes), `list_reels`, `reel_details`, `list_themes` (reads, with the genre presets), `pick_diverse_reels`, `reel_storyboard` (each line beside the picture it is read over, and other pictures for a shot) (reads); `swap_shot` (puts one of those in), `set_words` (your own words on a picture), `slow_lines` (gives fast lines time to be read), `set_season` (when a reel is posted), `render_reel` (a reel planned with `render: false`); `add_theme_preset` (a genre such as a common myth, which one? or just the sound, as a theme); `make_reels`, `make_reel`, `make_happening` (one real event, from the pictures you choose, in your words), `other_opening` (the same reel, opening on a clip that moves), `three_openings` (three files that differ only in the opening; a person picks), `question_in_reel` (it ends on a question, or answers one), `remix_reel` (render in the background) |
| Trip films | `trip_films` (reads: the films planned and built, and what the footage can become), `make_trip_films` (plans or builds long videos in the background; music spends) |
| Photo posts | `make_photo_posts` (carousels, or 9:16 Story formats such as a poll or a quiz frame that leave room for a sticker added by hand; posts nothing), `export_photo_set` (a set's pictures in Xiaohongshu's or Nap camp's size, to post by hand), `book_photo_set` (books a set a person approved as one post with every slide on Facebook or Bluesky; lists them, or takes a booking back) |
| App videos | `make_product_video` (an app's intro video for Google Play, YouTube, social or an App Store preview, from its store page or website, screenshots and recordings, or a release kit; `film` changes the look, music, voice and length; no AI, posts nothing), `app_stories` (explanation films told scene by scene: press this, and that appears), `app_video_extras` (earlier videos, and your own recording of a line), `natural_voice` (reads; downloads natural read-aloud voices that run on your computer), `connect_mushi` (every app to its Mushi project, after one approval there), `send_video_to_mushi` (puts a finished one in the app's Mushi project, once a person has connected it) |
| Footage | `add_footage_folder` (a folder with your photos and videos; they stay where they are), `keep_camera_films` (copies the films a camera deletes after some days), `daily_short` (one upright time-lapse a day from a camera's folder, waiting in Review), `footage_map` (what was filmed, grouped, and what to film next), `find_happenings` (what was filmed day by day, and what nobody has seen of it), `look_at_pictures` (the pictures themselves, for a model that can see), `seen_again` (what each channel's viewers saw again, and what nobody has seen yet), `closer_look` (reads; turns the opt-in look on your own vision model on or off), `closer_look_run` (starts it), `moments` (how much footage is read into moments), `index_moments` (reads the rest: each video split into the stretches that show one thing) |
| Render engine | `render_engine` (reads; chooses Remotion, HyperFrames with your own HTML design, or both to compare) |
| Jobs | `job_status`, `render_next` (a waiting video goes first), `cancel_job` |
| The assistant | `assistant_status` (reads), `ask_assistant` (hands a job to the Claude Code on the studio's computer: draft reels, new lines, or a look at the drafts; it never approves or posts) |
| Posting | `undo_review` (take back a yes or a no), `list_posts`, `free_days` (empty days, and what fits them), `unused_videos` (approved, but not booked, and why), `bookings_to_watch` (booked, but nobody has approved it yet), `list_accounts`, `check_connections`, `list_plugins` (networks that somebody else wrote; only a person turns one on) (reads); `plan_post`, `move_post`, `publish_reel`, `schedule_reel` (approved reels only), `stop_bookings` (a day on; dry run unless confirmed) |
| Research | `research_ideas`, `research_events`, `research_page`, `research_site_check`, `research_links` (reads the web through the studio; suggestions, never posted) |
| Versions | `reel_versions` (reads); `recut_reels` (a better cut beside the live one, in the background); `keep_live_version` (throws one candidate away). Switching to a better cut approves it, so a person does that in the studio |
| AI assist | `ai_estimate`, `ai_review` (reads); `ai_run` (spends, never changes an approved reel) |
| Ask, then answer | `reel_questions` (reads: the questions, and what is owed an answer), `propose_question` (a suggestion for a person to approve) |
| Scripts | `video_ideas` (the questions people ask, and recipes to start from), `picture_ideas` (films carried by one picture idea, from your own pictures), `read_script` (list them, or read one to mend), `check_script` (will people stay and press?), `add_film` (bring in a film you finished elsewhere), `save_script` (keep one as a draft, and make its video if asked) |
| Words and plans | `check_words` (any text: does it read as machine-written?), `check_plan` (a reel's plan before it renders), `word_bank` (how deep the bank is per topic), `replay_lines` (after a change to the words-and-picture rule: which judged lines it now gets wrong) (reads); `suggest_lines` (new lines from the approved copy, saved as suggested for a person to approve; spends), `add_lines` (the same with lines you wrote yourself, at no cost) |
| Results | `perf_summary`, `perf_insights` (what the numbers say, each with its test), `perf_predictions` (are the predictions better than chance), `perf_suggest`, `perf_posts`, `perf_reel` (one reel beside its recipe), `best_times`, `visits_by_reel`, `short_link_clicks`, `gbp_performance`, `gbp_applied`, `youtube_channel`, `list_comments`, `mentions` (reads) |
| Your website | `website_snippets` (video embeds with schema.org data, an llms.txt draft, page speed), `website_searches` (Search Console), `youtube_metadata` (what a reel is uploaded with) (reads) |

`find_tools` takes a few words in English or Japanese ("re-edit a reel", 「予約をずらしたい」), or a tool's name. It answers with the best match in full and the names of others, and marks every tool that can cost money.

</details>

Every tool, its inputs and examples: [docs/mcp.md](https://github.com/kensaurus/lazycow-studio/blob/main/docs/mcp.md). The same studio over HTTP, for scripts: [docs/api.md](https://github.com/kensaurus/lazycow-studio/blob/main/docs/api.md).

Each tool answers with a plain sentence and the data, and the same data as `structuredContent` for programs (a list arrives as `{ "items": [...] }`). Account secrets never leave the studio.

Listed in the official MCP Registry as `io.github.kensaurus/lazycow`.

## Use the API from code

```js
import { createClient } from "lazycow";

const studio = createClient();
// or createClient({ port: 4318, token: "..." })

const health = await studio.health();
const { reels } = await studio.overview();
const posts = await studio.request("GET", "/api/posts");
```

From a shell:

| Run | You get |
|:--|:--|
| `npx lazycow status` | Is it running? `--json` prints only JSON and exits 1 when it is not |
| `npx lazycow api GET /api/posts` | Any route's answer |
| `npx lazycow open` | The studio in your browser |

- **Every route:** the studio's [OpenAPI document](https://github.com/kensaurus/lazycow-studio/blob/main/docs/openapi.yaml).
- **Every failure** is a `StudioError` with `status`, `path` and `body`: a refusal, a studio that is not running (`status` is 0), and an answer that was cut off or is not valid JSON (`status` is what the studio sent, such as 200).
- **Typed answers:** `Health`, `Overview`, `Reel`, `Post` and more. For any other route, name the type: `studio.get<MyType>("/api/…")`.

## Every page, in motion

Recorded in the author's own studio (everyone on camera agreed). Each GIF opens, scrolls and plays a page; none presses Approve, Book or Apply.

| | |
|:--|:--|
| ![Today: what needs you, what happened since yesterday evening, what goes out next](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/today.gif) **Today.** What needs you and how to fix it, what happened since yesterday evening, what goes out next, and this week's views. | ![Settings › AI: every step as blocks, with each AI service and its cost per reel](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/workflow.gif) **Workflow.** Every step as blocks: which AI service runs it, local or cloud, the cost per reel, and templates you preview before applying. |
| ![Reels: the list, the reel as tall as the window, and where it goes](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/reels.gif) **Reels.** Every reel by kind and stage, with how it did against a typical post; J and K go through them, Space plays, F fills the screen. | ![Review: a reel plays beside its clips and words](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/review.gif) **Review.** Each reel beside its clips and words, and the networks Approve books it on. |
| ![The reel editor: library, player, properties and timeline](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/editor.gif) **The reel editor.** Library, player, properties and a timeline of words, clips, music and effects. | ![Post › Week: a lane per network, a column per day, approved reels in a tray](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/posting.gif) **Posting.** A lane per network and a column per day; drop an approved reel on a slot, then press Book it. |
| ![Results: views by network, predicted against actual, best time to post](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/results.gif) **Results.** Views by network, each post's predicted range against its real views, and the best time to post. | ![Footage: what to film next, how many reels are left, and a map of what you filmed](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/footage.gif) **Footage.** What to film next, how many reels your unused clips are enough for, and what you filmed. |
| ![Settings › Accounts: each network and the one step left](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/accounts.gif) **Accounts.** Each network, how it gets posted, and the one step left. | ![Settings › Overview: six cards, what is set and what is left](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/setup.gif) **Settings.** Six cards: what is set up, and what is left. |
| ![The DO NOT CLICK 1999 pop-up tour](https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/docs/img/pages/popups.gif) **DO NOT CLICK.** The opt-in 1999 pop-up tour of every page. Esc stops it. | More in the [handbook](https://github.com/kensaurus/lazycow-studio/blob/main/docs/handbook.md#a-tour-page-by-page). |

## More from kensaurus

Lazycow is one of the [kensaurus](https://kensaur.us/?view=portfolio&utm_source=lazycow&utm_medium=npm&utm_campaign=family) apps. Also on npm:

| Package | What it does |
|:--|:--|
| [**mushi-mushi**](https://www.npmjs.com/package/mushi-mushi) | Tells you why your AI-built app broke, and hands the fix to your editor. One package: an SDK and a setup wizard for any app; your users' bug reports become a diagnosis and a fix prompt, from Claude Code or Cursor too. [Site](https://kensaur.us/mushi-mushi/?utm_source=lazycow&utm_medium=npm&utm_campaign=family) |
| [**@kensaurus/skills**](https://www.npmjs.com/package/@kensaurus/skills) | Step-by-step playbooks that keep AI coding assistants (Claude Code, Cursor, Codex CLI) on track. Free and open source. |

And [Tsumagoi Work&Camp](https://tsumagoi.kensaur.us/?utm_source=lazycow&utm_medium=npm&utm_campaign=family), the mountain lounge Lazycow was built for; every app is on [kensaur.us](https://kensaur.us/?view=portfolio&utm_source=lazycow&utm_medium=npm&utm_campaign=family).

## Requirements

Node 20 or newer. The studio itself runs on Windows 10/11 (64-bit), macOS 14+ on Apple silicon (not Intel Macs), and 64-bit Linux, with 4 threads and 6 GB of memory at least (8 and 12 recommended) and 6 GB free to install. It brings its own Python and ffmpeg; one you already have is used only if it is ffmpeg 5.1 or newer. `npx lazycow doctor` checks all of it.

## Credits and licence

Made by **kensaurus** (Kenji Sakuramoto, [kensaur.us](https://kensaur.us)). Apache-2.0: if you redistribute it or build on it, keep the `NOTICE` file, and please keep the line "Based on Lazycow Studio by kensaurus". "Lazycow" and the sleepy-cow icon are trademarks of kensaurus LLC ([TRADEMARKS.md](https://github.com/kensaurus/lazycow-studio/blob/main/docs/TRADEMARKS.md)).

Like it? [Support Lazycow](https://github.com/kensaurus/lazycow-studio/blob/main/docs/SUPPORTING.md): supporters get their feature requests looked at first.
