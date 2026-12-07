<div align="center">

<img src="server/brand/icon-192.png" width="88" height="88" alt="Lazycow Studio icon: a sleepy cow">

# Lazycow Studio

**You shot it. Lazycow edits it.**

It turns the phone videos you never edited into short posts. You press Approve. It posts them, or gets them ready for you to post.<br/>
Free. You approve every post. Your videos stay on your computer.

<img src="docs/media/before-after.gif" width="720" alt="Today: a phone full of clips you never post. With Lazycow: it picks the good moments and makes a short reel. You press Approve, and five days of the week fill with posts, booked or ready for you to post.">

<a href="https://github.com/kensaurus/lazycow-studio/releases/latest"><img src="https://img.shields.io/badge/Download_Lazycow-4d6b45?style=for-the-badge" width="300" alt="Download Lazycow"></a>

Windows 10 or 11, Mac with Apple silicon, or Linux. No coding: download, unzip, double-click.

Made for small hotels, guesthouses, cafés, shops and creators · [日本語](README.ja.md)

</div>

## Before and after

| Today | With Lazycow |
|:--|:--|
| Hundreds of clips on your phone, none posted | It finds the good moments in your folder |
| An evening per video in an editor | Short vertical reels, cut to free music |
| You forget to post for weeks | A week of posts after you approve each one: booked, or ready for you to post |
| You don't know what to film | It tells you what to film next |

- **Nothing is posted until you press Approve.** AI can make drafts. It cannot approve.
- **Your footage stays on your computer.** The studio only reads your files. Clips leave it only in posts you approve, or if you add a key for a paid AI tool.

## Three steps

### 1. Check your computer (10 seconds)

Paste one line. It says READY, SLOW or BLOCKED, and why. It installs nothing.

Windows (PowerShell):

```
irm https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.ps1 | iex
```

Mac or Linux (Terminal):

```
curl -fsSL https://raw.githubusercontent.com/kensaurus/lazycow-studio/main/scripts/bootstrap/doctor.sh | sh
```

You can skip this. The setup runs the same check first.

### 2. Download and double-click

1. Copy the videos from your phone to a folder on your computer.
2. Download **Lazycow-Studio-&lt;version&gt;.zip** from the [latest release](https://github.com/kensaurus/lazycow-studio/releases/latest). Unzip it somewhere you will keep it.
3. Double-click **Start Lazycow**.
   - Mac, the first time: right-click **Start Lazycow.command**, then **Open**.
   - Windows says "Windows protected your PC"? Choose **More info**, then **Run anyway**. The file is new, not bad. [Read every line of it](scripts/bootstrap/windows.ps1).
   - Linux: run `bash scripts/bootstrap/linux.sh` in the unzipped folder.
4. The setup asks where your videos are, then downloads what it needs (about 1.3 GB, 10 to 30 minutes).

If anything goes wrong, double-click Start Lazycow again. It carries on where it stopped.

### 3. Approve your first reel

1. Press **Make reels** and pick a theme.
2. Watch the reel. Trim it, swap a clip or change the words if you like.
3. Press **Approve**. Connect your accounts once, and it books the posts.

![In Review a reel plays and the pointer rests on Approve; then the Posting week shows reels already booked, one a day per network](docs/img/approve.gif)

*Our own studio, making reels for Tsumagoi Work&Camp in Gunma (everyone on camera agreed). [Watch the 40-second demo](docs/media/lazycow-demo.mp4).*

Next: the [user guide](docs/user-guide.md), page by page, and the [filming guide](docs/filming-guide.md).

## What it posts for you

| It posts these, after you approve | You post these (the file and the words are ready) |
|:--|:--|
| YouTube Shorts, Facebook Page, Instagram Stories, Bluesky | X, TikTok, LinkedIn, Pinterest, Google Maps, LINE |

At most five posts a week on each network. Leave the computer on at posting times. Why some are yours to post: [how each network is posted](docs/network-rules.md).

## What it costs

Nothing, unless you choose it. The studio, its search, the music and the posting are free. Paid AI tools such as slow motion or a voice need your own key, and have a spending limit you set. [Optional services](docs/reference.md#more-when-you-need-it).

A reel takes about 6 to 7 minutes to make on a fast desktop, and about twice that on 8 threads. You need at least 6 GB of memory and 9 GB of free disk. [What you need](docs/reference.md#what-you-need).

## For developers and AI agents

Start the studio, then add it to your AI tool. The agent can make reels, plan posts and publish approved ones. It has no approve tool.

[![Claude Desktop: download lazycow.mcpb](https://img.shields.io/badge/Claude_Desktop-lazycow.mcpb-D97757?logo=claude&logoColor=white)](https://github.com/kensaurus/lazycow-studio/releases/latest/download/lazycow.mcpb)
[![Add lazycow to Cursor](https://cursor.com/deeplink/mcp-install-dark.svg)](https://cursor.com/install-mcp?name=lazycow&config=eyJjb21tYW5kIjoibnB4IiwiYXJncyI6WyIteSIsImxhenljb3ciLCJtY3AiXX0%3D)
[![Install lazycow in VS Code](https://img.shields.io/badge/VS_Code-Install_lazycow-0098FF?logo=visualstudiocode&logoColor=white)](https://vscode.dev/redirect?url=vscode%3Amcp%2Finstall%3F%257B%2522name%2522%253A%2522lazycow%2522%252C%2522command%2522%253A%2522npx%2522%252C%2522args%2522%253A%255B%2522-y%2522%252C%2522lazycow%2522%252C%2522mcp%2522%255D%257D)

```
claude mcp add lazycow -- npx -y lazycow mcp
```

| Read | For |
|:--|:--|
| [MCP](docs/mcp.md) | every tool an AI agent can use |
| [HTTP API](docs/openapi.yaml) | every route (OpenAPI 3.1) |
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

## More apps from the same maker

<!-- apps:start (generated from kensaur.us/apps.json: node scripts/gen-readme-apps.mjs) -->
| | |
| --- | --- |
| <img src="https://tsumagoi.kensaur.us/apple-touch-icon.png" width="20" height="20" alt="Tsumagoi Work&Camp icon"> **[Tsumagoi Work&Camp](https://tsumagoi.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: A 24-hour mountain lounge, run by us | <img src="https://kensaur.us/mushi-mushi/docs/apple-touch-icon.png" width="20" height="20" alt="Mushi Mushi icon"> **[Mushi Mushi](https://kensaur.us/mushi-mushi/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: One place to improve your AI-built app |
| <img src="https://solo-boss.kensaur.us/apple-touch-icon.png" width="20" height="20" alt="Solo Boss icon"> **[Solo Boss](https://solo-boss.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Bookkeeping through to tax filing, for one-person companies | <img src="https://kensaurus.github.io/skills/logo.png" width="20" height="20" alt="kenji skills icon"> **[kenji skills](https://github.com/kensaurus/skills?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Step-by-step playbooks that keep AI coding assistants on track |
| <img src="https://kensaur.us/tsumagoi-plan/cabbage-icon.svg" width="20" height="20" alt="Ranch Plan icon"> **[Ranch Plan](https://kensaur.us/tsumagoi-plan/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: The business plan behind Tsumagoi Work&Camp | <img src="https://kensaur.us/daily-reports/favicon.svg" width="20" height="20" alt="Project Ledger icon"> **[Project Ledger](https://kensaur.us/daily-reports/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: A daily work log for a team’s projects |
| <img src="https://kensaur.us/skin-analysis/apple-touch-icon.png" width="20" height="20" alt="Skin Analysis icon"> **[Skin Analysis](https://kensaur.us/skin-analysis/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Skin scores and care tips from one selfie | <img src="https://kensaur.us/project-flow/favicon.svg" width="20" height="20" alt="ProjectFlow icon"> **[ProjectFlow](https://kensaur.us/project-flow/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Projects, estimates, invoices and delivery in one place |
| <img src="https://kensaur.us/glot-it/icon-512.png" width="20" height="20" alt="glot.it icon"> **[glot.it](https://kensaur.us/glot-it/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: A Thai learning app with an AI tutor | <img src="https://kensaur.us/cheezu/assets/apple-touch-icon.png" width="20" height="20" alt="Cheezu icon"> **[Cheezu](https://kensaur.us/cheezu/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Every guest gets a disposable camera |
| <img src="https://kensaur.us/yen-yen/apple-icon.png" width="20" height="20" alt="yen-yen icon"> **[yen-yen](https://kensaur.us/yen-yen/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: A shared household money book, no bank login | <img src="https://kensaur.us/the-wanting-mind/pwa-512x512.png" width="20" height="20" alt="the wanting mind icon"> **[the wanting mind](https://kensaur.us/the-wanting-mind/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: A book about why we want, free to read online |
| <img src="https://talk.kensaur.us/pwa-192.png" width="20" height="20" alt="lets-talk icon"> **[lets-talk](https://talk.kensaur.us/?utm_source=lazycow-studio&utm_medium=referral&utm_campaign=kensaurus-family)**: Score a tense text before you send |  |
<!-- apps:end -->

[![Licence: Apache-2.0](https://img.shields.io/badge/licence-Apache--2.0-4d6b45)](LICENSE)
[![npm: lazycow](https://img.shields.io/npm/v/lazycow?label=npm%20lazycow&color=4d6b45)](https://www.npmjs.com/package/lazycow)
[![MCP registry: io.github.kensaurus/lazycow](https://img.shields.io/badge/MCP%20registry-io.github.kensaurus%2Flazycow-4d6b45)](https://registry.modelcontextprotocol.io/v0/servers?search=io.github.kensaurus/lazycow)
[![Latest release](https://img.shields.io/github/v/release/kensaurus/lazycow-studio?color=4d6b45)](https://github.com/kensaurus/lazycow-studio/releases/latest)
[![kensaurus/lazycow-studio MCP server](https://glama.ai/mcp/servers/kensaurus/lazycow-studio/badges/score.svg)](https://glama.ai/mcp/servers/kensaurus/lazycow-studio)
