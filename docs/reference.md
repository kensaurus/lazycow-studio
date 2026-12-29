# Reference

Everything the [README](../README.md) leaves out: running from the code, every feature, accounts and settings. In plain words, with videos: [how to use Lazycow](user-guide.md). Page by page: the [handbook](handbook.md). How it works inside: [Architecture](architecture.md).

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

1. [Download Lazycow](https://github.com/kensaurus/lazycow-studio/releases/latest/download/Lazycow-Studio.zip) (or a named version from [Releases](https://github.com/kensaurus/lazycow-studio/releases)) and unzip it somewhere you will keep it.
2. Open **README.TXT** first. Yes, really. It has the steps, and some jokes.
3. Double-click **Start Lazycow** (Mac, the first time: open **Start Lazycow.command** once, then System Settings › Privacy & Security › **Open Anyway**; right-click › Open stopped working in macOS 15). If Windows says "Windows protected your PC", choose **More info › Run anyway**: the file is new, not bad. You can read every line in [`scripts/bootstrap/windows.ps1`](../scripts/bootstrap/windows.ps1). On Linux, open a terminal in the unzipped folder and run `bash scripts/bootstrap/linux.sh` (or skip the zip: `npx lazycow install` does all of it).
4. A blue 1997-style setup screen asks where to keep the studio's work and where your footage is, then downloads pinned copies of Node, Python and ffmpeg (each checked against its SHA-256, kept in your user folder, no admin rights). It takes 10 to 30 minutes and downloads about 1.3 GB in all: about 0.65 GB during setup, and the 0.6 GB footage-search model the first time it searches.
5. The studio opens, and Lazy Kenji shows you around. Next time, double-click **Lazycow Studio** on your desktop.

Windows 10/11 (64-bit), a Mac with Apple silicon and macOS 14+, or 64-bit Linux (x86_64 or ARM) with glibc 2.35+ (Ubuntu 22.04, Debian 12, Fedora 36 or newer; no sudo, and the menu entry goes in `~/.local/share/applications`). If anything goes wrong, double-click Start Lazycow again: it carries on where it stopped, and `setup.log` says what happened. How it works: [scripts/bootstrap/README.md](../scripts/bootstrap/README.md).

### Update, repair, remove

**Update.** Close the studio, then run this where Node 20 or newer is installed:

```
npx lazycow@latest update
```

It downloads the newest version, checks it, and replaces the program's own files. Your reels, settings (`.env`), sign-ins and footage are not in a release, so they stay. The files it replaced are kept in `before-update-<old version>` in the studio folder; delete that folder once the studio opens and works. If a step fails, they are put back. It says where it looked; `--dir "<folder>"` names another folder.

**Without Node:** unzip the new version to a new folder, then copy everything in it into your studio folder and let the new files replace the old ones. On a Mac, do not drag the new folder over the old one: Finder then deletes what was in it, your settings and reels too. Copy from the terminal instead: `ditto "<new folder>" "<studio folder>"`. Then double-click **Start Lazycow**: it sees the new version, runs the setup for it, and opens the studio.

**Repair.** `npx lazycow@latest update --force` puts every program file back and runs the setup again, which checks every part and downloads what is missing. Without Node, run the setup yourself from the studio folder: right-click `scripts\bootstrap\windows.ps1` › **Run with PowerShell**, or `bash scripts/bootstrap/mac.sh` (`linux.sh` on Linux).

**Remove.** Nothing is installed for the whole computer. **First find your reels.** Open `.env` in the studio folder: the line `STUDIO_DATA=` names the folder that holds your reels, bookings and settings. With the suggested folders it is `Lazycow Studio` in your user folder, which can be **the same folder as the program**. Copy out what you want to keep: `renders` has the finished videos, and a [backup](handbook.md#backups-and-putting-one-back) has the plans, bookings and settings. Look for a `footage` or `imports` folder there too: the setup can make one for videos you bring in.

Then close the studio and delete:

1. The studio folder, and the folder `STUDIO_DATA` named if it is another one.
2. The runtimes: `%LOCALAPPDATA%\Lazycow` on Windows, `~/Library/Application Support/Lazycow` on a Mac, `~/.local/share/Lazycow` on Linux.
3. The shortcut **Lazycow Studio**: on the desktop (Windows, Mac), in the Start menu (Windows), or `~/.local/share/applications/lazycow-studio.desktop` (Linux).

Videos you keep in other folders are not touched. Posts already booked on a network stay there: take them back first with **Post › Schedule**.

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

4. Open **http://127.0.0.1:4317**. The first load takes 10 to 20 seconds while the search model starts. A new studio opens on **Today**, with one box for your videos. The number on the gear in the corner says what is left to set up.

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
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

![Claude Code asks "what is waiting for my review?"; the lazycow MCP server lists the 15 reels waiting and says approving stays with you](img/tour/07-agent.webp)

- **Claude Desktop:** open the downloaded `lazycow.mcpb` to install it as an extension. If the double-click setup installed the studio, leave its settings empty: it finds the port and token in the studio's `.env`. Otherwise, pick the studio folder.
- **Cursor, VS Code, Claude Code** and any other MCP client run `npx -y lazycow mcp` (`{ "mcpServers": { "lazycow": { "command": "npx", "args": ["-y", "lazycow", "mcp"] } } }`), which needs Node 20 or newer on your PATH. The double-click setup keeps its own Node out of your PATH, so use the lines in the studio's **Settings › Claude & API** instead: they have your paths filled in.
- **No MCP?** The same studio over HTTP: [OpenAPI 3.1](openapi.yaml), or `npx lazycow api GET /api/overview`.

The agent can check the studio, make reels, plan posts and publish approved reels. It has no approve tool. Every tool: [docs/mcp.md](mcp.md).

**Self-host with Docker.** From a clone, put an API token of 24 characters or more in `.env` (the studio will not start without one), then `docker compose up -d` runs it in a container (image `ghcr.io/kensaurus/lazycow-studio`). Footage folder, port and updates: [docs/self-host.md](self-host.md).

## The building blocks

| Building block | In plain words | You use it by… |
|:--|:--|:--|
| **Project** | One brand, client or trip, with its own footage, words, accounts and reels | pressing the project name beside the logo, then **New project** |
| **Footage** | Your photos and videos. The studio reads them and never changes them. | **Footage › Add footage › Choose a folder**, or **Add from Google Photos** |
| **A Short a day from a camera** | A camera's day as one upright time-lapse, with the date, a line of words and music. It takes clips, one long film a day, or a picture every few minutes. Black, blurred and frozen stretches are left out, and the speed follows from how much moves. It works for the project that is open, and starts with the day you turn it on. | **Footage › Add footage › Add a camera's folder**, then **Every day**. The gear sets the part of the picture, the hour, the length and the words |
| **Theme** | The story of a reel: a headline, two or three true lines, and the kind of shots each line needs | **Make › New video › New theme** |
| **Reel** | One short vertical video (9:16), with files cut for each network | **Make reels**, then **Review** |
| **Reel style** | The type pairing, colours, how the words arrive, the end card, and the colour grade. Each new reel draws its own. | the reel editor's **Type, colours and motion**, or **Surprise me** |
| **Approve** | Your yes. Only approved reels are booked or posted. | **Approve** in the editor, after you watch the reel |
| **Booking** | A post held for a set time, on the network or by the studio | **Post › Plan posts**, or **Runs by itself** |
| **Version** | A better cut of a reel that is already booked, made beside the live one | **Review › Better versions › Use the new version** or **Keep the live one** |
| **Swap** | The studio replaces an older booking with the newest approved render, at the same time slot | **Swap them by themselves** on the Posting page |
| **App video** | An intro video for an app, from its store page, its website or your screenshots ([how](product-kit.md)) | **Make › App videos** |
| **Long video** | A 5 to 15 minute (10 by default), 16:9 YouTube video from a trip, in parts with chapters | **Make › Long videos** |
| **Photo post** | A carousel (and a Story to share it) made from your photos in one of 22 looks, previewed per network with its captions | **Make › Photo posts** |
| **Chrome link** | Off on a new install. Where you turn it on, at your own risk, the studio fills in the TikTok, Google Maps, LINE, LinkedIn or Pinterest scheduler in your signed-in Chrome; never X ([why](network-rules.md)) | **Settings › Accounts › a network › Who posts it** ([how](helper.md)) |
| **MCP** | A way for an AI agent (Claude Code, Claude Desktop, Cursor) to use the studio. It cannot approve. | `claude mcp add --scope user lazycow -- npx -y lazycow mcp` ([how](mcp.md)) |

## How it works

![How a reel is made: your footage, tagged on your computer, words then clips with the plan checked, rendered in every size, you approve, booked within the posting rules; results decide what to try next](img/how-a-reel-is-made.svg)

| | |
|:--|:--|
| ![What you filmed: every clip a dot, placed by what it shows and coloured by how often reels used it](img/tour/01-footage.webp) **1. A folder of footage.** Point the studio at it. It only reads the files, tags them on your computer and finds them by words. | ![The Make reels panel: pick themes, then make them](img/make-reels.webp) **2. Make reels.** Pick a theme or two. Each reel gets clips that fit its words, licence-clean music and every size the networks want. |
| ![The review editor: the reel, its timeline of text, clips, music and effects](img/review.webp) **3. You review.** Watch it, trim it, swap a clip, change the words. The timeline shows every clip, caption, sound and effect. | ![Approve on a reel](img/tour/05-approve.webp) **4. You approve.** Nothing goes anywhere before this. Faces need Consent OK first. |
| ![Post › Week: a lane per network, a column per day, and approved reels waiting in a tray](img/posting-calendar.webp) **5. Booked.** At most one post a day and five a week per network, at the hour your audience is awake. Results come back a few days later. | ![Lazy Kenji's 1999-style pop-up tour over the Reels page](img/tour/08-tour.webp) **6. Help when you want it.** A guided tour, the Getting started list, Ctrl K to find anything, and a Problems list that says what went wrong. |

```mermaid
flowchart LR
  F[(Your footage<br/>read only)] --> T[Tag and search<br/>on this computer]
  T --> M[Make reels<br/>theme, approved words,<br/>a style of its own]
  M --> R{A person<br/>reviews}
  R -- Reject or edit --> M
  R -- Approve --> B[Book<br/>one post a day<br/>per network]
  B --> P[Posted<br/>YouTube, Facebook, Bluesky,<br/>TikTok, LINE ...]
  B -. a better cut is made .-> V{Versions:<br/>a person picks}
  V -- Use the new version --> S[Swap the bookings<br/>same time slot]
  S --> P
  T --> L[Long videos<br/>a trip in 16:9 parts]
  L --> Y[YouTube<br/>private, unlisted, public<br/>or on a schedule]
```

![The Reels page: the list on the left, the reel as tall as the window, its buttons and where it goes on the right](img/reels.webp)

Three programs run on one computer: a Node server and the studio page (`server/`), a Python pipeline (`py/studio/`), and Remotion for the words on screen (`src/`). More in [docs/architecture.md](architecture.md).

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
- The studio listens on `127.0.0.1` only, unless you turn on [server mode](self-host.md), which requires an API token. Nothing leaves your computer unless you connect a service: a network you post to, or a paid AI tool you add a key for.
- On a shared computer, set `STUDIO_API_TOKEN` so other programs need a token.

## What you need

| | Minimum (works, slowly) | Recommended |
|:--|:--|:--|
| Processor | 4 threads | 8 threads or more |
| Memory | 6 GB | 12 GB or more |
| Free disk to install | 6 GB | |
| Free disk for renders | 3 GB | 20 GB or more |
| Free disk in all | 9 GB | 26 GB or more |
| Screen | 1280 px wide | 1440 px or more |

Software: **Node 20** or newer, **Python 3.12** or newer, and **ffmpeg 5.1** or newer (`-fps_mode`, which frame sampling uses, arrived in 5.1, and the music ducking needs 5.0's `sidechaincompress`; Ubuntu 22.04's 4.4 and the 2021 builds still on many PATHs are too old). A current Chrome, Edge or Safari for the studio page. A Mac needs Apple silicon: PyTorch, which the footage search runs on, has had no Intel-Mac builds since 2.2.

The studio, its setup and `npx lazycow doctor` find ffmpeg by one rule: `STUDIO_FFMPEG` / `STUDIO_FFPROBE` if set, else the studio's tools folder (`STUDIO_TOOLS`, default the data folder's `bin`), else your PATH, but only if that one is 5.1 or newer. An older one is never used quietly: the System page says it is too old and how to fix it on your system.

Windows is where the studio is used every day. macOS and Linux work for the main flow but are tested less.

A 9-clip reel takes about 6 to 7 minutes on a 32-thread desktop, and roughly twice that on 8 threads. Press **System** in the top bar to see what your computer can do.

## More, when you need it

<details>
<summary><b>First run, in order</b></summary>

1. **System** (top bar): every line green or amber. A red line says what is missing.
2. **Footage › Add footage › Choose a folder**: pick your footage. Tagging starts by itself.
3. **Settings › General › This project**: your name, link, hashtags, and words the studio must never use.
4. **Make › New video**: pick the ready-made story closest to your place. Or press **Write my own**: a headline, two or three true lines, and the kind of shots each line needs.
5. **Make reels**, then **Review** each one: watch, trim, swap clips, then **Approve** or **Reject**.
6. **Settings › Accounts**: connect each network once. **Post › Plan posts** books approved reels: at most one a day and five a week per network.

The short guide with videos is [user-guide.md](user-guide.md); every page and task is in [handbook.md](handbook.md).

</details>

<details>
<summary><b>Try it with a made-up brand</b></summary>

Copy the four files in [`examples/cafe-kumo/`](../examples/cafe-kumo) (`brand.json`, `themes.json`, `words.json`, `profiles.json`) into your data folder before the first `npm run review`. The studio opens as "Cafe Kumo", with two themes and a word bank. Change them in **Settings › General › This project** when you start your own.

</details>

<details>
<summary><b>What costs money</b></summary>

Nothing, unless you choose it. The studio, its search model, the music and the posting are free.

| Optional service | What it adds | Needs |
|:--|:--|:--|
| [fal.ai](https://fal.ai) | Slow motion, sharpening, music made for a reel, a Japanese voice, a "living photo", sound effects, the music bed of a long video | Your key |
| [OpenRouter](https://openrouter.ai) | An AI reviewer that suggests fixes and judges a new version, suggested new lines for the word bank, post angles, chapter titles for long videos | Your key |
| [Together AI](https://together.ai) | Nothing yet: Settings checks and saves the key, but no tool uses it | Your key |
| [Firecrawl](https://firecrawl.dev) | **Research** (Learn › Research): reads the web for trends and events nearby (read-only) | Your key |

- Every paid call is priced first and refused over your limits: by default 2 USD a day, 2 USD a reel and 20 USD in total. Change them in **Settings › AI**.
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
| TikTok, Google Maps, LINE, LinkedIn, Pinterest | You post it; or, where you turn it on at your own risk, the studio fills in the site's scheduler in your Chrome ([rules](network-rules.md)) | Nothing, or the Chrome link ([docs/helper.md](helper.md)) |

- The studio posts only to accounts you connected, and only approved reels.
- Turn each network on or off for a project in **Settings › Accounts**. A new project starts with the six most people post to switched on; nothing goes out until you connect an account and approve a reel.
- Posts the studio sends itself (Bluesky, and posts marked "the studio sends it") go out for every project, whichever project is open. Leave the computer on at those times.
- **YouTube's upload allowance.** Since 1 June 2026, YouTube gives each Google Cloud app its own allowance of 100 uploads a day ([YouTube Data API](https://developers.google.com/youtube/v3/getting-started)). The automatic swap uses at most 20 of them a day. The rest are for new posts and long videos.

Details: [docs/integrations.md](integrations.md).

</details>

<details>
<summary><b>Several YouTube accounts, and long videos on YouTube</b></summary>

A project can connect more than one YouTube channel.

- **main** is the channel your Shorts post to.
- **a2, a3, ...** are more channels: a personal channel for long videos, or a second brand. Each has its own sign-in.
- Connect them in **Settings › AI**, in the box **YouTube: Google account and app**: press **Connect another account**. They are listed there under **Other YouTube accounts**.
- One Google app can serve every project. Press **Use this Google app in every project** in the same box. A project made in the studio can then connect its own channels without an app of its own.

Long videos upload from **Make › Long videos**. Pick the account and who can see them:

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
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

From a clone, without npm: `claude mcp add --scope user lazycow -- node C:\path\to\lazycow-studio\server\mcp.mjs`. **Settings › Claude & API** shows these lines with your paths filled in. Full guide: [docs/mcp.md](mcp.md).

</details>
