# One prompt setup

[日本語](one-prompt-setup.ja.md)

A drawing of a small studio and a few short questions. With each answer another part of it is built: the name as a sign on the roof, the
clock of your place, a postbox for each network, your first video on the screen outside. At the end you check it, press once, and it opens.

> I run a small bakery in Lyon called Petit Four. Two short videos a week on Instagram and TikTok, no prices.

![The setup chat: on the left the list to check, on the right the finished studio "Petit Four" with its sign, clock, postbox and first video](img/one-prompt-setup.webp)

## Three steps

1. **Answer.** An empty project opens with the chat. You can skip it, and find it again on Settings › Overview.
   Each question says what it is for, and mostly which answer we would choose and why. Point at an answer to see it in the drawing first.
   Changed your mind? Say it: *"Name it Mill Street. Sorry, Mill Lane."* The last word counts. *"Go back"* opens the question before,
   *"Start over"* empties the plan. Typing slips are fine, a link becomes your link, and *"Why do you ask?"* gets an answer.
   *Choose for me*, *Skip this* and *Fill in the rest for me* are always there. One sentence can answer several questions at once.
   Press a part of the drawing to change it.
2. **Check it.** Every change is listed before and after, with the reason. Untick what you do not want.
3. **Press Set it up.** *Undo all*, on Settings › Overview, puts everything back.

You can leave in the middle: Today shows the plan that waits. A plan you threw away can be brought back.

## Later: say what to change

Once your studio is set up, the same box on Settings › Overview changes it. Write only what is new:

| You write | What changes |
|:--|:--|
| *Post on LinkedIn too* | LinkedIn is added. The others stay. |
| *TikTok instead of YouTube* | One goes, one comes. |
| *Three videos a week* | Both goals, making and posting. |
| *Rename it to Mill Lane* | The name. |
| *Change the clock to New York* | The time zone. |
| *Hashtags #bread #oven* · *Never say "cheap"* | The tags under your posts. The words that never appear. |
| *Book approved videos by themselves* | The daily booking. |

You see the same list, before and after, and nothing changes until you press.

## Lost? Ask

The same chat helps you find your way. Press **?** at the top, or **Ask me** beside the cow at the bottom. On a phone, press the lamp, then **Ask me**.
A question never changes a setting. Only a clear wish does ("Post on LinkedIn too"), or what you say about yourself ("We run a bakery now", "I moved to Berlin"), and only after you press.

| You ask | You get |
|:--|:--|
| *Where do I add videos?* | The way there in two sentences, and a button that opens the page. |
| *Why is nothing going out?* | The real reason in your project: a sign-in that ended, a video that waits for your yes, or no clips yet. |
| *What should I do now?* | The next step, and its page. |
| *How do I change the music in my video?* | What to press, by the names on the buttons. |
| *Find my snow videos* | The page with the search box, and the word to put in it. |

Questions and wishes can go into the same box: *"Post on LinkedIn too"* changes, *"How do I post on LinkedIn?"* explains. It works
without Claude as well, for the sixty or so things people ask most. It never posts, deletes or signs in for you.

## Who asks the questions

| | |
|:--|:--|
| Claude Code on this computer | A real chat, on the plan you are signed in with. An answer took 2 to 6 seconds when we measured it (29 Dec 2026). It gets no tools: it can only write lines, and the studio checks each one. |
| Your own agent | Press *Use my own AI agent* in the chat and copy the request. [Connect it](mcp.md) first. You talk there, and the page here fills while you do. |
| No agent | The studio asks seven questions of its own. They cover less, and need no account and no internet. |

Nothing changes before you press. The studio refuses that press from an agent that is connected to it ([how far that goes](#for-agents-and-scripts)).

## What kind of videos

The first question. Twenty-four kinds in four groups: open a group, press up to three; new videos take turns. It is not a label: it changes what is made.

| Kind | How its reels are made |
|:--|:--|
| **Sell and tell** | |
| Advert · App or product | quick cuts to music, words as captions, the best shot late |
| Review | short cuts under a voice, points that stack up |
| Events · News and announcements | one day in order, or the news first; music, captions |
| Behind the scenes | long shots in the order they happened, with their own sound |
| **Teach and explain** | |
| How-to and lessons · Cooking and recipes | even pace, words that stack up step by step |
| Language lesson | one word or phrase at a time, calm, with a voice; the row on Make leads to its own page |
| Fitness | one move, counted, cut to the beat |
| Interview or podcast clip | long takes in the person's own voice, one line on top |
| Explainer | short reels too, and the row on Make leads to Explainers, where scenes are drawn |
| **Entertain** | |
| Viral short · Gaming | the quickest, a strong first second, a countdown |
| Comedy sketch | short cuts with their own sound, the turn at the end |
| Animation | drawn scenes, made in Explainers |
| Pets and animals | the clip's own sound, few words |
| Storytelling | how it began, what changed, how it ended; a calm end |
| **Mood and places** | |
| Vlog · Travel | long shots, a day from morning to evening, few words |
| Background music · Relax and ASMR | one or two held shots; one track, or only the sound of the clip |
| DJ and live sets | the set's own sound, cut with energy |
| Before and after | the old one, the work, then the new one, to music |

Change them any time in the row on top of Make. When your clips cannot carry the first choice, for example a vlog from clips without sound,
the studio takes the next one and says so under the reel (*why*).

## What it can set

| | |
|:--|:--|
| Your project | name, one line about it, link, hashtags, account name, home place, words never used, no prices, time zone, simple or full page |
| Making videos | kinds of video, themes (ready-made or new), a footage folder on this computer, drafts from new footage, how much to try something new |
| Posting | which networks you use, booking approved videos by itself, how far ahead, how often |
| Each week | goals, the next filming day |

## What stays yours

Signing in, AI keys and spending, approving, posting and deleting. The plan lists what is left for you, with the page for each.

## When something is not as planned

| You see | It means |
|:--|:--|
| *Not set*, with a reason | That one was refused. The others are set. |
| *You changed this meanwhile* | The setting was different from when the plan was made, so your value stays. |
| *You changed this since* (after Undo) | You changed it after the plan was set, so your value stays. |
| The studio restarts | The plan had a new time zone. The page comes back by itself. |

Undo works for the last plan. It takes out the themes and the folder the plan added, not the videos in the folder.

## For agents and scripts

Two tools: `setup_options` lists every setting with its value now and its limits. `propose_setup` sends a plan, or with `add: true` one
more piece of the plan that waits, so the person watches it grow. The same over HTTP is
`GET` and `POST /api/setup` ([openapi.yaml](openapi.yaml)). `GET /api/setup?lang=ja` gives the studio's own questions in Japanese, so two
open pages can each read the chat in their language.

```json
{ "action": "propose",
  "wish": "I run a small bakery in Lyon called Petit Four. No prices.",
  "changes": [
    { "set": "project.name", "to": "Petit Four", "why": "You called it that." },
    { "set": "project.noPrices", "to": true, "why": "You asked for no prices." } ] }
```

A question can help with its answer: `why`, `choices`, `best` with `because`, a `hint`, and `sets`, the setting it is about.

With `add`: `say` is a sentence for the person, `take_out` removes settings again, `ready` says you have no more questions. A setting named
again takes the place of the first. What the person says on the page is in the plan's `wish`, which `setup_options` shows.

One value that is not allowed refuses the whole call and names it. Anything that looks like a key or a password is refused.

The page's own calls (`open`, `ask`, `say`, `apply`, `undo`, `drop`, `back`) are refused when they carry the header every MCP client sends. That keeps an agent from
pressing by mistake. **It is no lock.** A program on this computer that leaves the header out can press. An app on a server needs a real one:
see [one-prompt-standard.md](one-prompt-standard.md).

Other apps can follow the same pattern: [one-prompt-standard.md](one-prompt-standard.md). The code is `server/setup.mjs` (the
plan) and `server/setup-chat.mjs` (the chat); a new setting is one line in `SETTINGS`.
