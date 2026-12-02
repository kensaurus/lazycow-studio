<p align="center"><img src="server/brand/icon-192.png" width="96" height="96" alt="Lazycow Studio icon: a sleepy cow"></p>

# Lazycow Studio

**You shot it. Lazycow edits it.**

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-4d6b45)](LICENSE)
[![npm: lazycow](https://img.shields.io/npm/v/lazycow?label=npm%20lazycow&color=4d6b45)](https://www.npmjs.com/package/lazycow)
[![MCP registry: io.github.kensaurus/lazycow](https://img.shields.io/badge/MCP%20registry-io.github.kensaurus%2Flazycow-4d6b45)](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.kensaurus/lazycow)
[![Latest release](https://img.shields.io/github/v/release/kensaurus/lazycow-studio?color=4d6b45)](https://github.com/kensaurus/lazycow-studio/releases/latest)

The footage you never edited becomes reels and trip films. You only press **Approve**.

Lazycow Studio finds the right clips in your photos and videos, cuts short vertical reels on the beat of free music, and builds long YouTube videos in parts, with maps and chapters. Then it books the posts. It runs on your own computer.

Lazycow Studio is made by **[kensaurus](https://kensaur.us)**. It is free and open source under Apache-2.0.

- **Your footage stays on your computer.** Tagging and search run on your own processor. The studio only reads your files. Nothing leaves your computer unless you connect a network or add a key for a paid AI tool.
- **A person approves every post.** Nothing is booked or posted until you press **Approve**. AI agents can make drafts and post approved reels. They cannot approve.
- **Your AI agent can drive it.** An MCP server, an HTTP API ([OpenAPI](docs/openapi.yaml)) and an npm package. One click connects Claude Desktop, Cursor or VS Code; one line, Claude Code.

**Who it is for:** a small hotel, guesthouse, café or shop, or a creator, with a folder of footage and no time to edit it. You do not need to code: download, unzip, double-click.

**What it does for you each week:** it makes as many good reels as your fresh footage allows (often three to five, not dozens), stops a reel whose words sit over the wrong picture, posts at most five a week on each network, and tells you **what to film next** so next week has something new. It posts to YouTube, Facebook, Instagram Stories and Bluesky through their own sign-ins. For X, TikTok, LinkedIn, Pinterest, Google Maps and LINE it gets the file and the words ready for you to post: their rules forbid posting by a script in the browser ([how each network is posted](docs/network-rules.md)).

**[Download](https://github.com/kensaurus/lazycow-studio/releases/latest)** · [Quick start](#quick-start) · [Use it from your AI tool](#use-it-from-your-ai-tool) · [User guide](docs/user-guide.md) · [Support Lazycow](#support-lazycow) · [日本語](README.ja.md)

![In Review a reel plays and the pointer rests on Approve; then the Posting week shows reels already booked, one a day per network](docs/img/approve.gif)

*Review, Approve, booked. Recorded in our own studio, which makes the reels for Tsumagoi Work&Camp in Gunma (everyone on camera agreed). ▶ **[Watch the 40-second demo](docs/media/lazycow-demo.mp4)**: its footage, reels being made, a person reviewing, the posting week, results and the workflow.*

## How it works under the hood

The studio has three parts. A Node server (`server/review.mjs`, listening on `127.0.0.1:4317` only, unless you turn on [server mode](docs/self-host.md)) serves the page and an HTTP API. A Python engine (`python -m studio …`) catalogs, tags and picks clips. Remotion and ffmpeg render the reels. Tagging and search use OpenCLIP on your own processor, so the main flow needs no key and no LLM. Cloud AI runs only when you add a key: on OpenRouter, a reviewer and suggested lines; on fal.ai, tools such as slow motion, music and voice. The writing jobs and the picture questions can run on your own model instead: any OpenAI-compatible server, local (Ollama, LM Studio, vLLM, llama.cpp) or hosted (Settings › Keys & AI › Your own AI model, or `STUDIO_LLM_BASE_URL` in `.env`). The agent you connect over MCP can use any model.

```mermaid
flowchart LR
  UI["Studio page<br/>server/editor.html"] -- "HTTP" --> N["Node server<br/>server/review.mjs<br/>127.0.0.1:4317"]
  AG["Your AI agent,<br/>any model"] -- "MCP" --> N
  N --> PY["Python engine<br/>python -m studio<br/>CLIP search on your CPU"]
  F[("Footage<br/>read only")] --> PY
  PY --> R["Remotion and ffmpeg<br/>render"]
  PY --> D[("Data folder<br/>catalog, renders, secrets")]
  N -. "approved reels only" .-> P["YouTube, Facebook, Bluesky,<br/>Instagram Stories; the rest you post"]
  PY -. "only with your keys" .-> C["OpenRouter, fal.ai"]
```

Read more in [Architecture](docs/architecture.md): [the reel pipeline](docs/architecture.md#the-reel-pipeline), [every AI and ML model](docs/architecture.md#ai-and-ml-models), [run it fully local](docs/architecture.md#run-it-fully-local), [use your own LLM](docs/architecture.md#use-your-own-llm) and [what leaves your computer](docs/architecture.md#what-leaves-your-computer).

**Filming for it?** The studio describes each file by three frames and takes at most one 1-4 s shot from a file per reel, so many short takes beat long recordings. [How it picks which moments to use](docs/architecture.md#how-it-picks-which-moments-to-use) · [Filming guide](docs/filming-guide.md): clip length, framing, settings, a checklist.

## Contents

- [How it works under the hood](#how-it-works-under-the-hood): the parts, the models, running fully local
- [Quick start](#quick-start)
- [Use it from your AI tool](#use-it-from-your-ai-tool): Claude Desktop, Cursor, VS Code, Claude Code, the HTTP API, Docker
- [The building blocks](#the-building-blocks)
- [How it works](#how-it-works)
- [Every page, in motion](#every-page-in-motion): a GIF of each page
- [A person approves every post](#a-person-approves-every-post)
- [Everything stays on your computer](#everything-stays-on-your-computer)
- [What you need](#what-you-need)
- [More, when you need it](#more-when-you-need-it): first run, a made-up brand, costs, accounts, YouTube, a second studio, AI agents
- [Documentation](#documentation)
- [More from kensaurus](#more-from-kensaurus): Mushi Mushi, kenji skills, Tsumagoi Work&Camp and the other apps
- [Licence](#licence), [credit](#credit-and-contributing) and [support](#support-lazycow)

## Quick start

### First: can this computer run it? (10 seconds, nothing installed)

Paste one line. It checks the system, processor, memory, free disk and whether the download sites answer, then says **READY**, **SLOW** or **BLOCKED** with the reason and the fix. Nothing is downloaded.

Windows (PowerShell):

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

macOS or Linux (Terminal):

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

Already have Node? `npx lazycow doctor` does the same and adds a 3-second processor test that estimates the minutes per reel (scaled from 364 real builds, median 357 s, on a 32-thread Ryzen 9 5950X). Add `--json` for scripts; it exits 0 (ready), 1 (slow) or 2 (blocked). The setup below runs the same check as its step 1 and stops before downloading anything when the answer is BLOCKED (an Intel Mac, for example: PyTorch has had no Intel-Mac builds since 2.2). `--force` (`-Force` on Windows) installs anyway.

### The easy way: download, unzip, double-click

No terminal, no Node, no Python to install first. Just like 1997, minus the CD.

1. Download **Lazycow-Studio-&lt;version&gt;.zip** from the [latest release](https://github.com/kensaurus/lazycow-studio/releases/latest) and unzip it somewhere you will keep it.
2. Open **README.TXT** first. Yes, really. It has the steps, and some jokes.
3. Double-click **Start Lazycow** (Mac: right-click **Start Lazycow.command** › Open, the first time). If Windows says "Windows protected your PC", choose **More info › Run anyway**: the file is new, not bad. You can read every line in [`scripts/bootstrap/windows.ps1`](scripts/bootstrap/windows.ps1). On Linux, open a terminal in the unzipped folder and run `bash scripts/bootstrap/linux.sh` (or skip the zip: `npx lazycow install` does all of it).
4. A blue 1997-style setup screen asks where to keep the studio's work and where your footage is, then downloads pinned copies of Node, Python and ffmpeg (each checked against its SHA-256, kept in your user folder, no admin rights). It takes 10 to 30 minutes and downloads about 1.3 GB in all: about 0.65 GB during setup, and the 0.6 GB footage-search model the first time it searches.
5. The studio opens, and Lazy Kenji shows you around. Next time, double-click **Lazycow Studio** on your desktop.

Windows 10/11 (64-bit), a Mac with Apple silicon and macOS 14+, or 64-bit Linux (x86_64 or ARM) with glibc 2.35+ (Ubuntu 22.04, Debian 12, Fedora 36 or newer; no sudo, and the menu entry goes in `~/.local/share/applications`). If anything goes wrong, double-click Start Lazycow again: it carries on where it stopped, and `setup.log` says what happened. How it works: [scripts/bootstrap/README.md](scripts/bootstrap/README.md).

### For developers: the terminal way

You need Node 20+, Python 3.12+ and a current ffmpeg ([details](#what-you-need)).

1. Get the code:

   ```
   git clone https://github.com/kensaurus/lazycow-studio.git
   cd lazycow-studio
   npm ci
   ```

2. Set up this computer. This writes `.env`, makes the Python environment, and fetches the picture-quality model and some free music:

   ```
   npm run setup
   ```

3. Start the studio:

   ```
   npm run review
   ```

4. Open **http://127.0.0.1:4317**. The first load takes 10 to 20 seconds while the search model starts. Follow the **Getting started** list on the page.

`npm run setup` ends with a list of anything still missing and the exact fix. Usually that is ffmpeg 5.1 or newer: put `ffmpeg` and `ffprobe` (`.exe` on Windows) in the data folder's `bin`, install one on your PATH (`brew install ffmpeg`; `sudo apt install ffmpeg` on Debian 12 or Ubuntu 24.04 and newer), or point `STUDIO_FFMPEG` and `STUDIO_FFPROBE` at one. Run it again any time. `npm run setup -- --check` only reports.

To choose where things go on a first run:

```
npm run setup -- --data D:\studio-data --footage "D:\My Footage"
```

Both are optional. By default everything the studio makes goes in `./data` beside the code. Your footage is never moved or changed.

## Use it from your AI tool

Start the studio first. Then add it to your tool in one click, or one line in Claude Code:

[![Claude Desktop: download lazycow.mcpb](https://img.shields.io/badge/Claude_Desktop-lazycow.mcpb-D97757?logo=claude&logoColor=white)](https://github.com/kensaurus/lazycow-studio/releases/latest/download/lazycow.mcpb)
[![Add lazycow to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=lazycow&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImxhenljb3ciLCJtY3AiXX0%3D)
[![Install lazycow in VS Code](https://img.shields.io/badge/VS_Code-Install_lazycow-0098FF?logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522lazycow%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522lazycow%2522%252C%2522mcp%2522%255D%257D)

```
claude mcp add lazycow -- npx -y lazycow mcp
```

![Claude Code asks "what is waiting for my review?"; the lazycow MCP server lists the 15 reels waiting and says approving stays with you](docs/img/tour/07-agent.webp)

- **Claude Desktop:** open the downloaded `lazycow.mcpb` to install it as an extension. If the double-click setup installed the studio, leave its settings empty: it finds the port and token in the studio's `.env`. Otherwise, pick the studio folder.
- **Cursor, VS Code, Claude Code** and any other MCP client run `npx -y lazycow mcp` (`{ "mcpServers": { "lazycow": { "command": "npx", "args": ["-y", "lazycow", "mcp"] } } }`), which needs Node 20 or newer on your PATH. The double-click setup keeps its own Node out of your PATH, so use the lines in the studio's **Settings › Keys & AI › Use with Claude or Cursor** instead: they have your paths filled in.
- **No MCP?** The same studio over HTTP: [OpenAPI 3.1](docs/openapi.yaml), or `npx lazycow api GET /api/overview`.

The agent can check the studio, make reels, plan posts and publish approved reels. It has no approve tool. Every tool: [docs/mcp.md](docs/mcp.md).

**Self-host with Docker.** From a clone, put an API token of 24 characters or more in `.env` (the studio will not start without one), then `docker compose up -d` runs it in a container (image `ghcr.io/kensaurus/lazycow-studio`). Footage folder, port and updates: [docs/self-host.md](docs/self-host.md).

## The building blocks

| Building block | In plain words | You use it by… |
|:--|:--|:--|
| **Project** | One brand, client or trip, with its own footage, words, accounts and reels | pressing the project name beside the logo, then **New project** |
| **Footage** | Your photos and videos. The studio reads them and never changes them. | **Footage › Add a folder**, or **Add from Google Photos** |
| **Theme** | The story of a reel: a headline, two or three true lines, and the kind of shots each line needs | **Reels › Make reels › New theme** |
| **Reel** | One short vertical video (9:16), with files cut for each network | **Make reels**, then **Review** |
| **Reel style** | The type pairing, colours, how the words arrive, and the colour grade. Each new reel draws its own. | the reel editor's **Type, colours and motion**, or **Surprise me** |
| **Approve** | Your yes. Only approved reels are booked or posted. | **Approve** in the editor, after you watch the reel |
| **Booking** | A post held for a set time, on the network or by the studio | **Posting › Plan posts**, or **Runs by itself** |
| **Version** | A better cut of a reel that is already booked, made beside the live one | **Posting › Versions › Use the new version** or **Keep the live one** |
| **Swap** | The studio replaces an older booking with the newest approved render, at the same time slot | **Swap them by themselves** on the Posting page |
| **Long video** | A 5 to 15 minute (10 by default), 16:9 YouTube video from a trip, in parts with chapters | **Reels › Long videos** |
| **Photo post** | A carousel (and a Story to share it) made from your photos in one of 22 looks, previewed per network with its captions | **Reels › Photo posts** |
| **Chrome link** | Off on a new install. Where you turn it on, at your own risk, the studio fills in the TikTok, Google Maps, LINE, LinkedIn or Pinterest scheduler in your signed-in Chrome; never X ([why](docs/network-rules.md)) | **Settings › Accounts › a network › Who posts it** ([how](docs/helper.md)) |
| **MCP** | A way for an AI agent (Claude Code, Claude Desktop, Cursor) to use the studio. It cannot approve. | `claude mcp add lazycow -- npx -y lazycow mcp` ([how](docs/mcp.md)) |

## How it works

![How a reel is made: your footage, tagged on your computer, words then clips with the plan checked, rendered in every size, you approve, booked within the posting rules; results decide what to try next](docs/img/how-a-reel-is-made.svg)

| | |
|:--|:--|
| ![The Footage page: days of posts left, a map of where the clips were filmed, and every clip marked used or unused](docs/img/tour/01-footage.webp) **1. A folder of footage.** Point the studio at it. It only reads the files, tags them on your computer and finds them by words. | ![The Make reels panel: pick themes, then make them](docs/img/make-reels.webp) **2. Make reels.** Pick a theme or two. Each reel gets clips that fit its words, licence-clean music and every size the networks want. |
| ![The review editor: the reel, its timeline of text, clips, music and effects](docs/img/review.webp) **3. You review.** Watch it, trim it, swap a clip, change the words. The timeline shows every clip, caption, sound and effect. | ![Approve on a reel](docs/img/tour/05-approve.webp) **4. You approve.** Nothing goes anywhere before this. Faces need Consent OK first. |
| ![Posting › Week: a lane per network, a column per day, and approved reels waiting in a tray](docs/img/posting-calendar.webp) **5. Booked.** One post a day per network at the hour your audience is awake. Results come back a few days later. | ![Lazy Kenji's 1999-style pop-up tour over the Reels page](docs/img/tour/08-tour.webp) **6. Help when you want it.** A guided tour, the Getting started list, Ctrl K to find anything, and a Problems list that says what went wrong. |

```mermaid
flowchart LR
  F[(Your footage<br/>read only)] --> T[Tag and search<br/>on this computer]
  T --> M[Make reels<br/>theme, approved words,<br/>a style of its own]
  M --> R{A person<br/>reviews}
  R -- Reject or edit --> M
  R -- Approve --> B[Book<br/>one post a day<br/>per network]
  B --> P[Posted<br/>YouTube, Facebook, Bluesky,<br/>X, TikTok, LINE ...]
  B -. a better cut is made .-> V{Versions:<br/>a person picks}
  V -- Use the new version --> S[Swap the bookings<br/>same time slot]
  S --> P
  T --> L[Long videos<br/>a trip in 16:9 parts]
  L --> Y[YouTube<br/>private, unlisted, public<br/>or on a schedule]
```

![The Reels page: reels waiting for review, each with its first frame and its words](docs/img/reels.webp)

Three programs run on one computer: a Node server and the studio page (`server/`), a Python pipeline (`py/studio/`), and Remotion for the words on screen (`src/`). More in [docs/architecture.md](docs/architecture.md).

## Every page, in motion

Recorded in the author's own studio, which makes the reels for 嬬恋牧場Work&Camp in Gunma (everyone on camera agreed). Each GIF opens, scrolls and plays a page; none of them presses Approve, Book or Apply.

| | |
|:--|:--|
| ![Today: what goes out today, what waits for review, what finished overnight, and this week's views against last week's](docs/img/pages/today.gif) **Today.** What goes out today and how, what waits for you, what finished overnight, this week's views against last week's, and how much footage is left. | ![Settings › Workflow: every step a reel goes through as connected blocks, each with its AI service and cost per reel, plus templates](docs/img/pages/workflow.gif) **Workflow.** Every step a reel goes through, as blocks: which AI service runs each one, local or cloud, and its cost per reel. Click a block to switch its service. Templates such as "Local and free" or "Pro polish" show what would change and the cost before you apply them. |
| ![Reels: the Studio Monitor and the week grid by state; pointing at a reel scrubs through it](docs/img/pages/reels.gif) **Reels.** The Studio Monitor shows reels by stage, the next posts, and a 7-day grid coloured by state. Point at any reel to scrub through it. Below, every reel, grouped by the day it was made. | ![Review: a reel plays beside its clips and words, with Approve, New words and Open](docs/img/pages/review.gif) **Review.** Watch each reel beside its clips and its words. Chips name the networks and the first free day it would land on. |
| ![The reel editor: library, player, properties and a timeline with an issues lane](docs/img/pages/editor.gif) **The reel editor.** Library, player, properties and a timeline of words, clips, music and effects. An issues lane marks each problem at its time; click one to jump to it. | ![Posting › Week: one lane per network, a column per day, posts by state, and approved reels in a tray](docs/img/pages/posting.gif) **Posting.** A lane per network and a column per day, each post shown by state. Drag a post the studio sends to another day. Drop an approved reel from the tray onto a slot, and it is booked only when you press Book it. |
| ![Results: views by network, each post's predicted range against its real views, and a best-time-to-post heatmap](docs/img/pages/results.gif) **Results.** Views by network, the networks showing your posts to nobody, each post's predicted range against its real views, and the best time to post, from your own numbers. | ![Footage: days of posts left, a map of where the clips were filmed, and every clip marked used or unused](docs/img/pages/footage.gif) **Footage.** How many days of posts the footage still holds, with a film-by date, a map of where you filmed, and which clips no reel has used yet. |
| ![Versions: a better cut of a booked reel, shot by shot, with the changed shots lit](docs/img/pages/versions.gif) **Versions.** When a better cut of a booked reel is ready, the two show side by side, shot by shot, with what changed lit up. | ![Words: every headline with a wear bar and how the reels using it did](docs/img/pages/words.gif) **Words.** Every headline and line, how worn it is, and how the reels using it did, so new reels pick fresh ones. |
| ![Activity log: one lane per kind of job over the last day, coloured by result](docs/img/pages/log.gif) **Activity log.** Every job of the last day or week, one lane per kind, coloured by result. Click a bar for its log lines. | |
| ![Settings › Accounts: each network, how it gets posted, and the one step left](docs/img/pages/accounts.gif) **Settings › Accounts.** Each network, how it gets posted (by the studio, in your Chrome, or by hand), and the one step left. | ![The setup wizard, InstallShield style, with a step list and a progress bar](docs/img/pages/setup.gif) **Setup.** A 1998 InstallShield-style wizard walks through each step, with Lazy Kenji. |
| ![The DO NOT CLICK pop-up tour: 1999-style pop-up windows explain each page](docs/img/pages/popups.gif) **DO NOT CLICK.** The opt-in pop-up tour: Lazy Kenji explains every page in 1999 browser pop-ups. Esc stops it. | The same GIFs are in the [user guide](docs/user-guide.md#a-tour-page-by-page), page by page. Make your own with `node scripts/docs-gifs.mjs`. |

## A person approves every post

This is the one rule the studio never breaks.

- A new reel is a draft. It cannot be booked, uploaded or posted until a person presses **Approve**.
- A reel with a face in it cannot be approved until someone confirms the person agreed (**Consent OK**), or blurs the face.
- A reel whose AI review found words over the wrong picture waits until a person re-cuts it or ticks **I checked the words**. There is no "approve all".
- When a reel's words change, it goes back to review.
- A new version replaces a booked reel only when a person presses **Use the new version**.
- AI tools, agents and scripts can make drafts and suggest changes. They cannot approve.

## Everything stays on your computer

- Your footage is only read, never changed, and never uploaded to be tagged. Search and tagging run on your own processor (OpenCLIP).
- Keys and sign-ins stay in `.env` and in your data folder. They are never in git.
- The studio listens on `127.0.0.1` only, unless you turn on [server mode](docs/self-host.md), which requires an API token. Nothing leaves your computer unless you connect a service: a network you post to, or a paid AI tool you add a key for.
- On a shared computer, set `STUDIO_API_TOKEN` so other programs need a token.

## What you need

| | Minimum (works, slowly) | Recommended |
|:--|:--|:--|
| Processor | 4 threads | 8 threads or more |
| Memory | 6 GB | 12 GB or more |
| Free disk to install | 6 GB | |
| Free disk for renders | 3 GB | 20 GB or more |
| Screen | 1280 px wide | 1440 px or more |

Software: **Node 20** or newer, **Python 3.12** or newer, and **ffmpeg 5.1** or newer (`-fps_mode`, which frame sampling uses, arrived in 5.1, and the music ducking needs 5.0's `sidechaincompress`; Ubuntu 22.04's 4.4 and the 2021 builds still on many PATHs are too old). A current Chrome, Edge or Safari for the studio page. A Mac needs Apple silicon: PyTorch, which the footage search runs on, has had no Intel-Mac builds since 2.2.

The studio, its setup and `npx lazycow doctor` find ffmpeg by one rule: `STUDIO_FFMPEG` / `STUDIO_FFPROBE` if set, else the studio's tools folder (`STUDIO_TOOLS`, default the data folder's `bin`), else your PATH, but only if that one is 5.1 or newer. An older one is never used quietly: the System page says it is too old and how to fix it on your system.

Windows is where the studio is used every day. macOS and Linux work for the main flow but are tested less.

A 9-clip reel takes about 6 to 7 minutes on a 32-thread desktop, and roughly twice that on 8 threads. Press **System** in the top bar to see what your computer can do.

## More, when you need it

<details>
<summary><b>First run, in order</b></summary>

1. **System** (top bar): every line green or amber. A red line says what is missing.
2. **Footage › Add a folder**: pick your footage. Tagging starts by itself.
3. **Settings › Keys & AI › This project**: your name, link, hashtags, and words the studio must never use.
4. **Reels › Make reels › New theme**: a headline, two or three true lines, and the kind of shots each line needs.
5. **Make reels**, then **Review** each one: watch, trim, swap clips, then **Approve** or **Reject**.
6. **Settings › Accounts**: connect each network once. **Posting › Plan posts** books approved reels, one a day per network.

The step-by-step guide is [docs/user-guide.md](docs/user-guide.md).

</details>

<details>
<summary><b>Try it with a made-up brand</b></summary>

Copy the four files in [`examples/cafe-kumo/`](examples/cafe-kumo) (`brand.json`, `themes.json`, `words.json`, `profiles.json`) into your data folder before the first `npm run review`. The studio opens as "Cafe Kumo", with two themes and a word bank. Change them in **Settings › Keys & AI › This project** when you start your own.

</details>

<details>
<summary><b>What costs money</b></summary>

Nothing, unless you choose it. The studio, its search model, the music and the posting are free.

| Optional service | What it adds | Needs |
|:--|:--|:--|
| [fal.ai](https://fal.ai) | Slow motion, sharpening, music made for a reel, a Japanese voice, a "living photo", sound effects, the music bed of a long video | Your key |
| [OpenRouter](https://openrouter.ai) | An AI reviewer that suggests fixes and judges a new version, suggested new lines for the word bank, post angles, chapter titles for long videos | Your key |
| [Together AI](https://together.ai) | Nothing yet: Settings checks and saves the key, but no tool uses it | Your key |
| [Firecrawl](https://firecrawl.dev) | **Research** (Posting › Research): reads the web for trends and events nearby (read-only) | Your key |

- Every paid call is priced first and refused over your limits: by default 2 USD a day, 2 USD a reel and 20 USD in total. Change them in **Settings › Keys & AI**.
- AI never changes an approved reel. It makes a new draft, which a person reviews again.
- AI suggestions are suggestions. New words are used only after a person presses **Use it**.
- Free music comes from [Openverse](https://openverse.org) (CC0 and public domain only, 200 searches a day, no key).

</details>

<details>
<summary><b>Connect your accounts</b></summary>

| Network | How the studio posts | You need |
|:--|:--|:--|
| YouTube Shorts | Uploads as private; YouTube publishes at the time | Your own Google Cloud app (about 10 minutes; the studio walks you through it) |
| Facebook Page | Sends the Page Reel at its time through Meta's API (this computer must be on: reels booked ahead on Facebook reached almost no one) | Your own Meta app's ID and secret |
| Bluesky | Sends it at the time (this computer must be on) | Sign in with Bluesky |
| Instagram | Stories through the Facebook connection; feed Reels only when you switch them on | The Facebook connection |
| X | You post it: the file and the words are ready in Posting, and the studio reminds you. X's rules forbid scripting its website | Nothing |
| TikTok, Google Maps, LINE, LinkedIn, Pinterest | You post it; or, where you turn it on at your own risk, the studio fills in the site's scheduler in your Chrome ([rules](docs/network-rules.md)) | Nothing, or the Chrome link ([docs/helper.md](docs/helper.md)) |

- The studio posts only to accounts you connected, and only approved reels.
- Turn each network on or off for a project in **Settings › Accounts**. A new project starts with all of them off.
- Posts the studio sends itself (Bluesky, and posts marked "the studio sends it") go out for every project, whichever project is open. Leave the computer on at those times.
- **YouTube's upload allowance.** Since 1 June 2026, YouTube gives each Google Cloud app its own allowance of 100 uploads a day ([YouTube Data API](https://developers.google.com/youtube/v3/getting-started)). The automatic swap uses at most 20 of them a day. The rest are for new posts and long videos.

Details: [docs/integrations.md](docs/integrations.md).

</details>

<details>
<summary><b>Several YouTube accounts, and long videos on YouTube</b></summary>

A project can connect more than one YouTube channel.

- **main** is the channel your Shorts post to.
- **a2, a3, ...** are more channels: a personal channel for long videos, or a second brand. Each has its own sign-in.
- Connect them in **Settings › Keys & AI**, in the box **YouTube: Google account and app**: press **Connect another account**. They are listed there under **Other YouTube accounts**.
- One Google app can serve every project. Press **Use this Google app in every project** in the same box. A project made in the studio can then connect its own channels without an app of its own.

Long videos upload from **Reels › Long videos**. Pick the account and who can see them:

| Choice | What happens |
|:--|:--|
| Private | Only you see it in YouTube Studio |
| Unlisted | Only people with the link can watch |
| Public | On the channel and in search at once |
| Go public on a schedule | Private until each part's time, then public. The first part goes at the time you pick, then one every N days. |

The title, the description with chapters, the tags and the thumbnail go with it. The link shows on the part when it is up. From a terminal in the `py` folder, with the studio's Python (the venv in your data folder):

```
python -m studio youtube accounts
python -m studio youtube upload-vlog --part 1 --account a2 --privacy unlisted
python -m studio youtube upload-vlog --part 2 --account a2 --at 2026-12-01T19:00
```

`--at` is this computer's local time. The part stays private until then.

</details>

<details>
<summary><b>A second studio for another project</b></summary>

Work on a second project without switching the main studio away. Start a second studio pinned to that project, on its own port:

```
STUDIO_PROJECT=my-trip STUDIO_PORT=4318 STUDIO_QUIET=1 npm run review
```

On Windows (cmd), set each variable first: `set STUDIO_PROJECT=my-trip`, `set STUDIO_PORT=4318`, `set STUDIO_QUIET=1`. Then run `npm run review`.

- `STUDIO_PROJECT` is the project's id (its folder name under `~/.lazycow/projects`). The pinned studio never switches project.
- `STUDIO_QUIET=1` makes it a studio for looking and editing only. It does not post, book, swap or check by itself. The main studio still sends due posts for every project.
- Connect YouTube in the main studio on port 4317 (see the note in `.env.example`).

</details>

<details>
<summary><b>Use it from Claude Code, Claude Desktop or Cursor (MCP)</b></summary>

The studio has an MCP server. An AI agent can check the studio, make reels, watch renders, plan posts and publish **approved** reels. It has no approve tool.

```
npm run review
claude mcp add lazycow -- npx -y lazycow mcp
```

From a clone, without npm: `claude mcp add lazycow -- node C:\path\to\lazycow-studio\server\mcp.mjs`. **Settings › Keys & AI › Use with Claude or Cursor** shows these lines with your paths filled in. Full guide: [docs/mcp.md](docs/mcp.md).

</details>

## Documentation

| Read | When you want to |
|:--|:--|
| [User guide](docs/user-guide.md) | use the studio page by page, or fix a problem |
| [Filming guide](docs/filming-guide.md) | film footage the studio cuts well: take length, framing, settings, a checklist |
| [Architecture](docs/architecture.md) | know how the pieces fit, which AI models run where, how to run it fully local, and where data lives |
| [MCP](docs/mcp.md) | let an AI agent use the studio |
| [Chrome link](docs/helper.md) | schedule TikTok, Google Maps, LINE, LinkedIn and Pinterest where you turn it on (never X) |
| [How each network is posted](docs/network-rules.md) | each network's door and what its rules say |
| [Connected services](docs/integrations.md) | see each outside service and why it is used |
| [AI tools](docs/ai-api.md), [results](docs/perf-api.md), [research](docs/research-api.md) | call those parts of the HTTP API |
| [HTTP API](docs/openapi.yaml) | see every route (OpenAPI 3.1) |
| [Self-hosting](docs/self-host.md) | run the studio in Docker or on a server you own |
| [Roadmap](docs/ROADMAP.md), [changes](CHANGELOG.md) | see what is next and what changed |

## More from kensaurus

Lazycow Studio is one of the apps made by [kensaurus](https://kensaur.us/?view=portfolio&utm_source=lazycow&utm_medium=readme&utm_campaign=family), the small company that also runs the campsite in the GIFs above. If Lazycow helps you, these might too:

| App | What it does | Get it |
|:--|:--|:--|
| **[Mushi Mushi](https://kensaur.us/mushi-mushi/?utm_source=lazycow&utm_medium=readme&utm_campaign=family)** | Tells you why your AI-built app broke, and hands the fix to your editor. One package: an SDK and a setup wizard for any app. Your users' bug reports become a plain-language diagnosis and a fix prompt; it works from Claude Code and Cursor too. | [`npm i mushi-mushi`](https://www.npmjs.com/package/mushi-mushi) · [GitHub](https://github.com/kensaurus/mushi-mushi) |
| **[kenji skills](https://kensaur.us/notes/kenji-skills/en/?utm_source=lazycow&utm_medium=readme&utm_campaign=family)** | Step-by-step playbooks that keep AI coding assistants on track, for Claude Code, Cursor and Codex CLI. Free and open source. | [`@kensaurus/skills`](https://www.npmjs.com/package/@kensaurus/skills) · [GitHub](https://github.com/kensaurus/skills) |
| **[Tsumagoi Work&Camp](https://tsumagoi.kensaur.us/?utm_source=lazycow&utm_medium=readme&utm_campaign=family)** | A 24-hour mountain lounge at 1,444 m in Gunma, run by us. Lazycow was built to post its reels every day. | [Visit](https://tsumagoi.kensaur.us/?utm_source=lazycow&utm_medium=readme&utm_campaign=family) · [How we built it](https://kensaur.us/notes/lazycow-studio/en/?utm_source=lazycow&utm_medium=readme&utm_campaign=family) |

Every app, with the story of why it exists: [kensaur.us](https://kensaur.us/?view=portfolio&utm_source=lazycow&utm_medium=readme&utm_campaign=family) (Solo Boss for one-person companies' books, glot.it for Thai, yen-yen, help her take photo, lets-talk, the wanting mind and more).

## Licence

The studio's code is under the **[Apache License 2.0](LICENSE)**.

> **Remotion is not open source in the same way.** The studio uses [Remotion](https://www.remotion.dev) to draw the words on screen and to render product videos. Remotion has its own licence (remotion-dev/remotion `LICENSE.md`): it is free for individuals, non-profits and for-profit companies with up to 3 employees. **A company with more than 3 employees needs a [Remotion company licence](https://www.remotion.dev/license) to make reels or product videos with the studio.** That licence is between you and Remotion; the studio's Apache licence does not cover it. See [NOTICE](NOTICE).

Every other component, model, font and piece of music, with its licence, is listed in [THIRD_PARTY_NOTICES.md](docs/THIRD_PARTY_NOTICES.md). The fonts in `public/fonts` each have their licence file beside them. Each reel's music credit travels with it in `credits.txt`.

The names "Lazycow" and "Lazycow Studio" and the icon are trademarks of kensaurus LLC and are not covered by the licence. A fork needs its own name and icon: see [TRADEMARKS.md](docs/TRADEMARKS.md).

## Credit and contributing

Lazycow Studio is made by **Kenji Sakuramoto ([kensaurus](https://kensaur.us))** and contributors, and published by kensaurus LLC.

- **Using it?** Nothing to do. A link back to https://kensaur.us is always appreciated.
- **Forking it?** Keep `LICENSE` and [`NOTICE`](NOTICE), give your fork its own name and icon, and please keep "Based on Lazycow Studio by kensaurus" in your About screen.
- **Helping?** Read [CONTRIBUTING.md](.github/CONTRIBUTING.md) and the [Code of Conduct](.github/CODE_OF_CONDUCT.md). Security problems: [SECURITY.md](.github/SECURITY.md).
- **Writing about it?** Use "Cite this repository" on GitHub ([CITATION.cff](CITATION.cff)).

## Support Lazycow

The studio is free and stays free. If it saves you evenings of editing, you can pay for its development: once, any
amount, or monthly with small benefits (your requests looked at first, your name or logo in the About window).

| | |
|:--|:--|
| **Pay once** | [In yen](https://buy.stripe.com/28E4gB2AoalOaiIc6abII0c) · [In US dollars](https://buy.stripe.com/14A5kFa2Q0LeaiIeeibII0d) |
| **Monthly** | [Supporter ¥500 / $4](https://buy.stripe.com/cNifZj8YM0Le1McgmqbII0e) · [Backer ¥1,500 / $10](https://buy.stripe.com/00w00l2Ao0LecqQb26bII0f) · [Sponsor ¥5,000 / $35](https://buy.stripe.com/6oU6oJ3Es2TmduUgmqbII0g) |

What each plan includes, and how to cancel: [SUPPORTING.md](docs/SUPPORTING.md). Thank you to [everyone who does](docs/SUPPORTERS.md).
