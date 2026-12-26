<div align="center">

<img src="server/brand/icon-192.png" width="88" height="88" alt="Lazycow Studio icon: a sleepy cow">

# Lazycow Studio

**You shot it. Lazycow edits it.**

It turns the phone videos you never edited into short posts. You press Approve. It posts them, or gets them ready for you to post.<br/>
Free. You approve every post. Your videos stay on your computer.

<a href="https://kensaur.us/lazycow/"><img src="docs/media/real-reels.webp" width="840" alt="Five finished reels playing side by side: takoyaki batter being poured, a lodge on a green field, a drawn explainer, autumn larches from above, and a black and white winter valley. Each has a Japanese title with English under it."></a>

*Five real reels Lazycow made. We approved and posted them for our own place. [See them larger](https://kensaur.us/lazycow/).*

<a href="https://github.com/kensaurus/lazycow-studio/releases/latest/download/Lazycow-Studio.zip"><img src="https://img.shields.io/badge/Download_Lazycow-4d6b45?style=for-the-badge" width="300" alt="Download Lazycow"></a>

Windows 10 or 11, Mac with Apple silicon, or Linux. No coding: download, unzip, double-click.

Made for small hotels, guesthouses, cafés, shops and creators · [日本語](README.ja.md)

</div>

## See the app

It opens in your browser and runs on your computer. Once you have added videos, the first page tells you what is booked and what needs you.

<p align="center"><img src="docs/img/pages/today.gif" width="840" alt="The Today page: a sleeping cow beside the words All quiet, your posts are booked. The next post plays in a phone. Below are five coloured cards: Footage, Make, Review, Post and Learn."></p>

<table>
<tr>
<td width="50%" valign="top">
<b>Footage</b><br/>
Every dot is a photo or video you filmed, grouped by what it shows. The list beside it says what to film next.<br/><br/>
<img src="docs/img/tour/01-footage.webp" alt="The Footage page: a map of dots in groups such as mountains, kitchen, tent and night, with a Film next list on the right">
</td>
<td width="50%" valign="top">
<b>Make</b><br/>
Pick a theme and press the button. Lazycow finds clips that fit the words, adds music and cuts the reel.<br/><br/>
<img src="docs/img/make-reels.webp" alt="The Make page: a row of themes with one picked, and the button Make 1 reel">
</td>
</tr>
<tr>
<td width="50%" valign="top">
<b>Review</b><br/>
Watch the reel. Change a clip, the words or the music if you want to.<br/><br/>
<img src="docs/img/review.webp" alt="The reel editor: the clip library, the player, and a timeline with rows for text, video, music and effects">
</td>
<td width="50%" valign="top">
<b>Post</b><br/>
See what goes out each day, at what time and on which network.<br/><br/>
<img src="docs/img/pages/wall.gif" alt="The Post page: the reels of the next days as large covers, each with its hour and its networks; the one pointed at plays">
</td>
</tr>
</table>

*This is our own studio, making reels for Tsumagoi Work&Camp in Gunma (everyone on camera agreed). The app is in English and Japanese. [Watch the 40-second demo](docs/media/lazycow-demo.mp4).*

## Before and after

<img src="docs/media/before-after.gif" width="720" alt="Today: a phone full of clips you never post. With Lazycow: it picks the good moments and makes a short reel. You press Approve, and five days of the week fill with posts, booked or ready for you to post.">

| Today | With Lazycow |
|:--|:--|
| Hundreds of clips on your phone, none posted | It finds the good moments in your folder |
| An evening per video in an editor | Short vertical reels, cut to free music |
| You forget to post for weeks | A week of posts after you approve each one: booked, or ready for you to post |
| You don't know what to film | It tells you what to film next |

- **Nothing is posted until you press Approve.** AI can make drafts. It cannot approve.
- **Your footage stays on your computer.** The studio only reads your files. Clips leave it only in posts you approve, or if you add a key for a paid AI tool.

## Three steps

### 1. Download and double-click

1. [Download Lazycow](https://github.com/kensaurus/lazycow-studio/releases/latest/download/Lazycow-Studio.zip) and unzip it somewhere you will keep it.
2. Double-click **Start Lazycow**.
   - Windows says "Windows protected your PC"? Choose **More info**, then **Run anyway**. The file is new, not bad. [Read every line of it](scripts/bootstrap/windows.ps1).
   - Mac, the first time: open **Start Lazycow.command** once, then **System Settings › Privacy & Security › Open Anyway**.
   - Linux: run `bash scripts/bootstrap/linux.sh` in the unzipped folder.
3. Press Enter at each question, and leave it. It downloads what it needs (about 1.3 GB, 10 to 30 minutes), then opens in your browser.

If anything goes wrong, double-click Start Lazycow again. It carries on where it stopped. Later: [update, repair or remove it](docs/reference.md#update-repair-remove).

<details>
<summary>Not sure your computer can run it? A 10-second check that installs nothing</summary>

It says READY, SLOW or BLOCKED, and why. The setup runs the same check first, so you can skip this.

Windows (PowerShell):

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

Mac or Linux (Terminal):

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

</details>

### 2. Add your videos

Drop them on the page, or choose a folder. Pick the story closest to your place: a cafe, an inn, a campsite, a shop. Your first reel starts by itself.

No videos at hand? Press **Try it with a sample cafe**: it makes a reel from ten photos of a cafe that does not exist.

### 3. Watch it, then press Approve

Trim it, swap a clip or change the words if you like. Then send it to your phone and post it yourself, or connect an account and Lazycow posts it for you. YouTube and Facebook need a one-time setup (about 10 minutes for YouTube).

![In Review a reel plays and the pointer rests on Approve; then the Posting week shows reels already booked, one a day per network](docs/img/approve.gif)

### Never lost

A small cow on every page says what the page is for, what to do next, and how to make better reels and reach more people. Press her for the whole way.

![The way: a pixel map of the five steps from footage to results; a press on a stop walks the cow there and shows what to do](docs/img/pages/way.gif)

Next: [your first reel](docs/first-reel.md), about ten minutes of your time. Then the [user guide](docs/user-guide.md), page by page, and the [filming guide](docs/filming-guide.md).

## What it posts for you

| Network | Who posts it, after you approve |
|:--|:--|
| YouTube Shorts, Facebook Page, Instagram Stories, Bluesky | The studio |
| TikTok, LinkedIn, Pinterest, Google Maps, LINE | You: the file and the words are ready. Your own Chrome can fill in the form instead. That is off until you turn it on, because those sites' terms forbid scripts. |
| X | You |

At most one post a day on each network, and five a week. Leave the computer on at posting times. Why some are yours to post: [how each network is posted](docs/network-rules.md).

## What it costs

Nothing, unless you choose it. The studio, its search, the music and the posting are free. Paid AI tools such as slow motion or a voice need your own key, and have a spending limit you set. [Optional services](docs/reference.md#more-when-you-need-it).

A reel takes about 6 to 7 minutes to make on a fast desktop, and about twice that on 8 threads. You need at least 6 GB of memory and 9 GB of free disk. [What you need](docs/reference.md#what-you-need).

## For developers and AI agents

Start the studio, then add it to your AI tool. The agent can make reels, plan posts and publish approved ones. It has no approve tool.

[![Claude Desktop: download lazycow.mcpb](https://img.shields.io/badge/Claude_Desktop-lazycow.mcpb-D97757?logo=claude&logoColor=white)](https://github.com/kensaurus/lazycow-studio/releases/latest/download/lazycow.mcpb)
[![Add lazycow to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=lazycow&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImxhenljb3ciLCJtY3AiXX0%3D)
[![Install lazycow in VS Code](https://img.shields.io/badge/VS_Code-Install_lazycow-0098FF?logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522lazycow%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522lazycow%2522%252C%2522mcp%2522%255D%257D)

```
claude mcp add --scope user lazycow -- npx -y lazycow mcp
```

Or as a plugin, which also teaches Claude the way from footage to an approved reel: `/plugin marketplace add kensaurus/lazycow-studio`,
then `/plugin install lazycow@lazycow-studio`.

| Read | For |
|:--|:--|
| [MCP](docs/mcp.md) | every tool an AI agent can use |
| [Assistant](docs/assistant.md) | let your own Claude Code make drafts |
| [HTTP API](docs/api.md) | start here; then [every route](docs/openapi.yaml) (OpenAPI 3.1) |
| [Self-hosting](docs/self-host.md) | Docker, or a server you own |
| [Reference](docs/reference.md) | run it from the code, every feature, accounts, several YouTube channels |
| [Architecture](docs/architecture.md) | how it works, which AI models run where, how to run it fully local |
| [Connected services](docs/integrations.md), [Chrome link](docs/helper.md) | each outside service and why it is used |
| [AI tools](docs/ai-api.md), [results](docs/perf-api.md), [research](docs/research-api.md) | those parts of the API |
| [Roadmap](docs/ROADMAP.md), [changes](CHANGELOG.md) | what is next and what changed |

## Support Lazycow

The studio is free and stays free. If it saves you evenings of editing, you can pay for its development.

| | |
|:--|:--|
| **Pay once** | [In yen](https://buy.stripe.com/28E4gB2AoalOaiIc6abII0c) · [In US dollars](https://buy.stripe.com/14A5kFa2Q0LeaiIeeibII0d) |
| **Monthly** | [Supporter ¥500 / $4](https://buy.stripe.com/cNifZj8YM0Le1McgmqbII0e) · [Backer ¥1,500 / $10](https://buy.stripe.com/00w00l2Ao0LecqQb26bII0f) · [Sponsor ¥5,000 / $35](https://buy.stripe.com/6oU6oJ3Es2TmduUgmqbII0g) |

What each plan includes, and how to cancel: [SUPPORTING.md](docs/SUPPORTING.md). Thank you to [everyone who does](docs/SUPPORTERS.md).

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

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-4d6b45)](LICENSE)
[![npm: lazycow](https://img.shields.io/npm/v/lazycow?label=npm%20lazycow&color=4d6b45)](https://www.npmjs.com/package/lazycow)
[![MCP registry: io.github.kensaurus/lazycow](https://img.shields.io/badge/MCP%20registry-io.github.kensaurus%2Flazycow-4d6b45)](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.kensaurus/lazycow)
[![Latest release](https://img.shields.io/github/v/release/kensaurus/lazycow-studio?color=4d6b45)](https://github.com/kensaurus/lazycow-studio/releases/latest)
[![kensaurus/lazycow-studio MCP server](https://glama.ai/mcp/servers/kensaurus/lazycow-studio/badges/score.svg)](https://glama.ai/mcp/servers/kensaurus/lazycow-studio)
