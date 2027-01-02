# Handbook

Every page, every setting and every task, with all the details. It is long: look things up in it, there is no need to read it through.

**New here? Read [How to use Lazycow](user-guide.md) first.** It is short, in plain words, and has videos.

- **Know your way round?** Jump to [Tasks](#tasks) or [When something goes wrong](#when-something-goes-wrong).

The [README](../README.md) says what the studio is. [architecture.md](architecture.md) explains how it is built.

Open the studio at **http://127.0.0.1:4317** on the studio computer. If the page does not load, open a terminal in the studio folder and run `npm run review`.


## Find your page

Which page are you looking at? Its colour in the app is the colour here. Press a picture.

<table>
<tr>
<td width="33%" valign="top"><a href="#today"><img src="img/pages/today.gif" alt="The Today page, yellow: a cow and your next videos"></a><br/><b><a href="#today">Today</a></b><br/>What needs you now · <a href="#the-pasture">The pasture</a></td>
<td width="33%" valign="top"><a href="#footage"><img src="img/tour/01-footage.webp" alt="The Footage page, green: a map of what you filmed"></a><br/><b><a href="#footage">1 · Footage</a></b><br/><a href="#add-new-footage">Add footage</a> · <a href="#change-a-picture-that-does-not-fit-its-words">Change a picture</a> · <a href="#never-use-a-clip-again">Never use a clip</a></td>
<td width="33%" valign="top"><a href="#make"><img src="img/make-reels.webp" alt="The Make page, pink: themes and the button Make 1 reel"></a><br/><b><a href="#make">2 · Make</a></b><br/><a href="#make-new-reels">New reels</a> · <a href="#the-reel-editor">The editor</a> · <a href="#photo-posts-carousels-from-your-photos">Photo posts</a> · <a href="#a-long-video-from-a-trip">Long videos</a></td>
</tr>
<tr>
<td width="33%" valign="top"><a href="#review"><img src="img/tour/05-approve.webp" alt="The Review page, black: a reel plays beside the green Approve button"></a><br/><b><a href="#review">3 · Review</a></b><br/><a href="#fix-one-reel">Fix one reel</a> · <a href="#someone-is-on-camera">Someone is on camera</a> · <a href="#words-over-the-wrong-picture">Wrong picture</a></td>
<td width="33%" valign="top"><a href="#post"><img src="img/posting-calendar.webp" alt="The Post page, blue: a week with a row for each network"></a><br/><b><a href="#post">4 · Post</a></b><br/><a href="#when-to-post">When to post</a> · <a href="#post-one-reel-now-by-hand">Post one now</a> · <a href="#who-posts-on-each-network">Who posts where</a></td>
<td width="33%" valign="top"><a href="#learn"><img src="img/pages/results.gif" alt="The Learn page, violet: views and what the numbers say"></a><br/><b><a href="#learn">5 · Learn</a></b><br/><a href="#website-visits-from-each-reel">Website visits</a> · <a href="#what-each-count-counts">What each count counts</a></td>
</tr>
</table>

| Something else? | |
|:--|:--|
| 🔴 **It went wrong** | [When something goes wrong](#when-something-goes-wrong) |
| ⚙ **A setting** | [Settings](#settings) · [AI](#settings--ai) · [Projects](#switch-keep-share-or-merge-a-project) · [Backups](#backups-and-putting-one-back) |
| 📅 **The routine** | [Your first day](#your-first-day) · [Every week](#every-week-10-minutes) · [Every month](#every-month-20-minutes) |
| 🔤 **A word you do not know** | [Words used in the studio](#words-used-in-the-studio) |

## Contents

- [Your first day](#your-first-day)
- [A tour, page by page](#a-tour-page-by-page)
- [Every week and every month](#every-week-10-minutes)
- [What runs by itself](#what-runs-by-itself)
- [Tasks](#tasks)
- [When something goes wrong](#when-something-goes-wrong)
- [What the studio will not do](#what-the-studio-will-not-do)
- [Words used in the studio](#words-used-in-the-studio)

## Your first day

![In Review a reel plays and the pointer rests on Approve; then the Posting week shows reels already booked, one a day per network](img/approve.gif)

*The whole idea in one loop: review, Approve, booked. The [short films](https://kensaur.us/lazycow/guide/#idea) show the rest, from the footage to the results. The picture is from the author's own studio (everyone on camera agreed).*

**The way to your first reel** is on a page of its own: [Your first reel](first-reel.md), about ten minutes of your time. Not sure what to write on the blank page? [Pick the one closest to you](use-cases.md).

After the first reel, set these once:

1. **Settings › General › This project**: your name, link and hashtags, and the words the studio must never use. **Tell others about Lazycow** can add one line under your posts on YouTube, Facebook and LinkedIn; it is off until you turn it on.
2. **Settings › Accounts**: connect each network once.
3. **Post › Plan posts**: the studio books your approved reels, at most one post a day and five a week per network.

**Something looks wrong with the computer?** **⋯ › System** (top bar) has a line for each part. A red line says what is missing.

**Longer than a loop.** Under **More options** on **Make reels** you choose the length: the short loop (16-25 s), the long explainer (40-60 s) or **Slow shots (25-40 s)**: five slow shots with the headline from the first frame and the loop ending. Slow shots need at least three clips of about 6 s or more; film slow, steady shots of 10 s or longer for them.

| | |
|:--|:--|
| ![Settings › Overview: six cards, one for each thing a studio needs, with what is set and what is left](img/pages/setup.gif) *Settings is the gear in the corner. The number on it says how much is left.* | ![The pop-up tour: 1999-style windows explain each page](img/pages/popups.gif) *The 90s pop-up tour explains every page. Find it with Ctrl K; Esc or **MAKE IT STOP** ends it.* |

*The GIFs in this guide are recorded in the author's own studio, for the author's own business. They open, scroll and play pages; none of them approves or books anything. `node scripts/docs-gifs.mjs` records them again.*

```mermaid
flowchart LR
  A[Footage] --> B[Make reels]
  B --> C[To review]
  C -- Approve --> D[Plan posts]
  D --> E[Posted]
  C -- Reject --> B
```

## A tour, page by page

The top bar reads in the order you work, from left to right: Today, then the five steps a video goes through. The gear in the corner is Settings, which you need once:

| | Step | What you do there | Its pages |
|:--|:--|:--|:--|
| | **Today** | See where everything stands and press the one filled button | Overview, The way, The pasture, History |
| 1 | **Footage** | Film and add clips | What to film, Add footage, Library, By day, By subject, Repeats |
| 2 | **Make** | Turn clips into videos | Videos, Explainers, Long videos, App videos, Photo posts, Words, Assistant |
| 3 | **Review** | Watch, then approve or reject | To review, Better versions |
| 4 | **Post** | See when and where each video goes out, and answer the people who write | Schedule, Comments, YouTube channel |
| 5 | **Learn** | See what worked and what to try next | Results, Research |
| ⚙ | **Settings**, in the corner | Set the studio up, once | Overview, Accounts, AI, General, Claude & API |

Keys 1 to 5 open the steps, 0 opens Today and 6 opens Settings. The small number beside a step is what is in it now: videos being made, videos waiting for your yes, posts booked. It lights up once when it grows. Every older address and bookmark still opens its page.

**Simple or all tools.** A new project starts **simple**: the menus show the everyday tools (the five steps with their first pages, Accounts and General), and everything else waits one click away on **⋯ › More tools**. A project that has already made reels, long videos or posts shows **all tools** until you choose. Switch with **Show all tools** on More tools or in **Settings › General › Everyday**; it is saved per project. A hidden tool still opens from its link, a bookmark or Ctrl K, with one line saying it is hidden in simple mode. The **⋯** button at the end of the bar holds the rest on every level: More tools, the colours, the system check and About. Every keyboard shortcut works in both.

**The small ?** beside a title says what the thing is and how it is counted: point at it, or tap it. Numbers and icons say their name the same way.

**What the buttons' colours mean:** black saves or confirms, pink makes a video, dark blue-green sends something out (post, book, download, copy), lilac asks an AI service, light blue-green brings something in, red removes or stops. In dark colours black turns white. The colour is in the button's icon; only the main button of a page may be filled with it. A button with an arrow and no coloured icon only takes you somewhere.

**Finding your place:** the underlined word is the page you are on, the light cell on a soft bar is the part of it that is open, and the dark chip is the filter in use. The next page's numbers are read while you point at its tab, so it opens at once.

### Today

![Today: the five steps with their numbers and pictures, what needs you, and what goes out next](img/pages/today.gif)

`#/` opens Today. An empty studio opens with the setup chat; **Skip** leaves it ([how it works](one-prompt-setup.md)). Then Today shows one box, under **Let's make your first video.**: drag photos and videos onto it, press **Choose a folder** (the folder picker, on Footage › Add footage) or **Choose files**. When the project's footage folder already holds photos or videos the studio has not read, a box above it says how many, with **Read these N files now** (a new studio reads its folder by itself a few seconds after it first starts; a look-only studio never reads by itself, so there the button is the way). In the folder picker, a folder that is already one of your footage folders offers **Check for new files here**, then **Read these N files now**. Once footage is in, Today asks **What is it about?** and shows ready-made stories; the cards are Cafe, Guesthouse or inn, Campsite, Shop and **Something else**, for a place that is none of those. A number on the Settings gear says how many setup steps are left. No sign-in stands before the first reel: until you approve your first reel, What needs you and Posting hold back sign-in and connect reminders for networks, and the first review comes first. Until the project has a reel of its own, Today puts one next step on top: **Make your first reel** (**Open Make reels**; a project with no themes yet gets the starter stories under it).

While the first video is made, the card says how far it is. Four things can appear in it:

- **Watch a first look**: the upright picture is ready long before the wide shapes and the music.
- **Clips that were left out**: when too few fit, each one is shown with its reason (too short, people in it, little to see). **Use these N** lets them in and starts the video.
- **The words may not fit**: most pictures show something else than the story says. Change the words, take a story that fits anything, or press **It is fine**.
- **Stop** ends this video and keeps your clips.

Opened with data from a newer Lazycow, the studio says so in red, and posts and makes nothing by itself. **Get the newest** updates it. **Use this older one** makes a backup first, then goes on.

Once there are videos, Today starts with one sentence, one button and your next videos. Below them stands **Your videos, step by step**: the five steps side by side, each with its number, a picture of what is in it and one button. The step that waits for you has the filled button. The arrows show the way, and what did well in step 5 shapes the next videos in step 2. The **?** beside a step says more: the last drafts the studio made by itself, how many posts are measured, the newest lesson and the next test hour.

Under it:

- **What needs you**: each thing in words, with its cause and one button that fixes it. A network that reaches almost no one says how many posts are still booked there and offers **Stop the N booked**; nothing stops until you confirm.
- **Since yesterday evening**: what went out, what was made, and what stopped, each failed job named with its reason.
- **Going out next**: the next posts with their time, network and reel, and the last 7 days' views.

The other tabs are **The way** (a map of the five steps, see [the bar at the foot of the page](#the-bar-at-the-foot-of-the-page)), **The pasture** and **History**.

### More tools

Every tool that simple mode keeps off the menus, grouped by step, one card each with what it is for. Each card says how often this project used it and when last. These counts stay on your computer (`<data>/usage.json`) and are never sent anywhere; **Settings › General › About and usage** shows them as a table.

Under the top bar, on every page, **What needs you** says in one row what to do, worst first, each with one button that fixes it. Red means something is broken: a post or a render will not happen until you fix it. Amber means it will become a problem, for example a sign-in that ends in a few days. A plain item is a to-do, such as reels waiting for review. **All N** opens the whole list in place, with each item's detail; × hides the row until something new comes up. When nothing needs you, it says so, and how posting runs by itself.

The maps, the lanes and the other graphics move a little: footage and posts flow along the wires, dots breathe, entrances play once. **Settings › General › This studio › Motion on the graphics** sets it: **Auto** follows your system's reduced-motion setting, **On** moves them anyway, **Reduced** keeps everything still. When Auto keeps them still, a note above the first graphic says so, with **turn them on**.

### Footage

![Footage: how many days of new scenes are left, then a picture card for each scene to film next](img/pages/footage.gif)

Every photo and video the studio can use, with its tags. Six tabs, each with one number: **What to film** (how many days of new scenes are left, and a picture card for each scene to film next; **All scenes** on a card lists the rest of its story), **Library** (the filters and every clip, grouped, the newest group open and the rest folded, ten groups at a time), **By subject** (a map of your clips), **By day**, **Repeats** and **Add footage** (every way in, and where footage comes from). The **Library** tab says how many clips came in since your last visit (for example "8 new since 21 Nov"; this browser remembers the visit), and the **New** filter beside **All** shows just those. Opening Footage shows What to film when footage is running low, otherwise the Library; each tab has its own address (`#/footage/health`, `#/footage/library`, `#/footage/sources`), and typing in the search box opens the Library. **Add footage** holds every way in, and under it **Where footage comes from**: a map with the project in the middle and each place it reads as a branch (a Drive folder, the Google Photos picks, the drop box, files dropped on the page, a Google Form), with its clips, how many are unused, when it was last checked and whether it is watched. A soft pulse moves along the line of each place the studio watches, towards the project; a dashed line means nothing comes in from there yet (red: the studio cannot read it). If your computer is set to reduce motion, nothing on the maps moves. Click a place for its details, **Look for new files**, **Browse this folder** or **Stop reading this folder**. **What to film** starts with the days left, drawn as one block a day: red when there are fewer than about three weeks. Under it, each card is a scene your stories need and have too little of: a frame of an earlier video, what to film, how many are left and which camera did it best. Reels, Today and **Settings › AI** show the same number of reels left; a place on the Add footage map counts all its files, photos too, not in any reel or long video. The folds under the cards hold the details; they are listed further down.

Three more ways to keep your videos from looking alike:

- **By day** (`#/footage/days`): a reel about one thing that happened. The days with the most pictures nobody has seen come first. Tap four or more pictures in the order they should play, write the title, give a picture a line if you like, press **Make it**. The title is on the first picture and your name on the last. Photos always move and stay at most 1.5 seconds. The reel then waits in **To review**. From code or an agent: `GET` and `POST /api/happenings`, `find_happenings`, `make_happening`.
- **Repeats** (`#/footage/seen`): for each channel, how much of every video its viewers had seen before, what is shown too often, and what nobody has seen. It compares pictures, not file names, and counts explainers too. **Plan posts** does not book a reel that repeats more than 55% of what a channel showed in the last 60 days, or that shows another season, and says why. The switch **Don't book repeats** turns that off (`plan.skipSeen` in the API).
- **A camera that deletes its films** (in **Add footage**): sky and trail cameras often keep a film for some days only. Give the folder, here or on another computer of yours (`name@computer:folder`, over SSH with the key you already use; connect to it once by hand first, so your computer knows it). The studio copies the new films at every look for new footage, can cut a title card off the start and the end, and keeps the whole original in its data folder under `kept`.

**The runway, cameras and where it was filmed** holds:

- **Footage runway**: about how many days of posts are left. It counts the days already booked, then how long the reels your fresh footage can still make would last at the pace the schedule uses new reels (different reels booked over the next 14 days). The bar shows booked days (solid), days from fresh footage (hatched) and what reusing clips could add (dashed). The yellow **Film by** flag is three days before it runs out; press it (or the button) to jump to **Film next**, whose first three lines are shown under it.
- **Where it was filmed**: a real map (OpenStreetMap) with your home place as a dashed circle. Each dot is the footage filmed within about 100 m of one spot (no file's own position is shown), bigger for more files; the green part is not used in a reel yet, the grey part is. Dots close together on screen merge; zoom in to split them. Drag the map (or use the arrow keys) to move it, **+** and **−** to zoom; **Whole area** fits every dot, **Close up** the home place. Click a dot for a note on the map: its place, how many files (with their own GPS, estimated), how many are unused, the days it was filmed, **Open in Google Maps** and **Show in Library** (only its files in the Library tab; the yellow **Filmed** chip beside the tags clears it).
  - **Where the positions come from.** Photos carry GPS in their EXIF; phone videos carry it in the file (the studio reads it as it catalogues them); a DJI drone video takes the first fix of its own `.SRT` flight log. A file with none gets an **estimated** position when a GPS file (any camera) was filmed within 90 minutes of it on the same day and those GPS files lie within 2 km of each other; it shows as a **hollow** dot, and the note says, for example, "Position estimated from a photo filmed 12 min earlier". A real position is never replaced by an estimate. Run `python -m studio media backfill-gps` once to fill positions in files catalogued before this (it only fills empty ones).
  - **Why some files have no place.** The line under the map says how many came through **Google Photos**, which removes the location from every file it hands to other apps; copy from the phone with Google Drive for Desktop or a USB cable to keep it. Hover the line for the count per camera.
  - **Place names** (optional, offline): press **Get place names: world towns (11 MB)** under the map to download GeoNames' list of towns of 1,000+ people worldwide into the studio's data folder (`places`); once the studio knows which country your footage is in, **More detail for Japan (5 MB)** (or your country) adds villages, mountains and lakes, so a dot reads "Kanbara · Yunomaru-yama". Nothing downloads until you press it. Without names, a dot says how far and which way it is from home. Place names: GeoNames (CC BY 4.0).
  - **The map squares** come from OpenStreetMap through the studio, which keeps each one at least 7 days in its data folder (`tiles`) and never downloads more than the views you look at; offline, the squares you saw before still show. To use another map provider, see [self-host](self-host.md#map-tiles).

- **By subject** (`#/footage/map`): every clip as a dot, placed by what it shows, so clips of the same kind of thing sit together, with a name on each group (*kitchen*, *night*, *tent*). **How often used** colours a dot by how many reels used it (not yet, once, three or more); **Season** by the month it was filmed. Point at a dot for the clip; a crowd of red dots is a subject the reels have worn out, a green one is footage still waiting. The groups come from the same picture tags the search uses, on your computer.
- **A closer look** (the line above the map): the tags say roughly what a clip shows, but cannot read a sign or say what happens. Turn this on and each clip's three frames go once to **your own vision model** (Settings › AI › Your own model, for example Ollama with a vision model): it writes down the words in the picture, what happens in one sentence, and the time of day. A clip whose sign says "rental" is then found by *rental*, and the clip card shows what was seen. It never uses a paid service: without your own model the line says so and links to the setting. **Look at N now** does the next batch (40 by default); new footage gets its look after tagging.

**Add from Google Photos** opens Google's picker: since March 2025 an app can only read the photos you pick there, so a renamed or new album is not seen until you pick its items. Search does not find album names in the picker; open the album in Google Photos to see what is in it.

**A folder that syncs from the cloud** (iCloud Drive, Google Drive, Dropbox, OneDrive) works like any other folder: press **Choose a folder** and pick it. Two things to set first, in the sync app and not in the studio:

1. Keep the files on this computer (**Always keep on this device**, **Available offline**, **Make available offline** or **Keep Downloaded**, by the app's name for it). A file that is only in the cloud has to download first, so reading a new folder can take very long or stop part way.
2. Let the first sync finish before you press **Read these files now**. Later files are found by the check every 30 minutes.

The studio only reads the folder. It never changes, moves or deletes your files, so nothing changes in the cloud either.

### Make

![Make › Videos: every video as a picture, and the chosen one playing beside them](img/pages/reels.gif)

**Videos** and **Explainers** open on the wall: every video as a picture. One search box finds a word in the title, the theme or anywhere on screen (press `/`). One tab per stage (not made yet, being made, to review, approved, scheduled, posted, not posting) shows how many there are, and the count follows the search. Hover a picture to preview it. Click it to play it beside the wall, with its facts, where it went and what you can do. Double-click, or press Enter, to open it. The arrow keys move, Space plays, Esc closes. The key at the right of the search is the next step for that tab: review what waits, make ten drafts, open the week, or see the results. The address keeps the search, so Back and a bookmark return to it.

The buttons at the top right choose how to look: small pictures, large pictures, or **One at a time** (a window 1200 px and wider): the list on the left, the reel as tall as the window, and on the right what it is and where it went. There J and K go through the reels and F fills the screen.

The line beside the tabs says how many reels your unused footage is still enough for, and how many more by reusing clips. A measured reel says how it did as a multiple of a typical post (**1.4×**). The date on a picture marks the first one of a day, a week or a month.

![Make › New video: pick themes, then make them; the reels waiting for review below](img/make-reels.webp)

| Tab | What it is for |
|:--|:--|
| **Videos** | Every video, with its words, its state and its booked time |
| **Being made** | Reels that render now, and those waiting their turn. Each has a strip of its real stages (in line, best moments, 9:16, 4:5, 16:9, sound, network copies, review sheet, ready): the live one moves, with the time in that stage, the time so far and, once there are past runs to go by, the time left. A sound-only remix skips the picture stages. A failed reel shows the stage it stopped at in red, the cause in plain words and **Try again** |
| **Words** | The word bank: every approved headline and line, and how often reels repeat them |
| **Assistant** | Your own Claude Code looks at the footage and makes draft reels, new lines, or a report on the drafts that wait ([assistant.md](assistant.md)) |
| **Explainers** | Short videos drawn from your facts (see [Explainers](#explainers-facts-and-drawn-graphics)) |
| **Long videos** | Long YouTube videos from a trip (see [A long video from a trip](#a-long-video-from-a-trip)) |
| **App videos** | Videos for an app, from its store link (see [An intro video for your app](#an-intro-video-for-your-app)) |
| **Photo posts** | Carousels from your photos (see [Photo posts](#photo-posts-carousels-from-your-photos)) |

#### The reel editor

![The reel editor: the library on the left, the player, the reel's properties, and the timeline of words, clips, music and effects](img/pages/editor.gif)

Open a reel to edit it. The editor has the clips on a timeline, the words, the music and the reel's style.

**Where this reel is** sits at the top of **Properties**: made, approved, booked and live, each with its date, and the step it waits on marked in yellow. Under it is one small logo for each network the reel is booked on or out on, with a dot for its state (green: out, blue: booked, amber: a reminder, red: not found). Click a logo to open **Exports** at that network.

**How it did, and what it was made of** follows once the reel is out: its views on each network as a multiple of a typical post there, the choices it was made with (look, text, recipe, length, cut, pace), and how the other reels with each choice did. **Make another like this** opens Make reels with those choices kept. One reel mixes all its choices, so this shows what happened, not which choice did it; the studio acts on a choice only once it is 90% sure (Learn › What to try next).

**Issues** is the lane right under the time ruler: every issue at its place in the reel. Red stops **Save & render** (a rule: a clip used twice, too many photos, a shot over 4 s, no headline in the first half second, the wrong length). Yellow is worth a look before approving: the clip checks (the same warning signs as on the clips), the AI review's captions over the wrong picture or claims not among the approved facts, words too many to read in their time or on screen for under a second, black, frozen or silent stretches from the quality check, and clips enlarged from a small source. A thin band along the lane is a whole-reel issue. Click an issue: the playhead jumps there, its clip or caption is selected and a note says what it is. The chip in the timeline's tool row (**3 to look at**, **All clear**, or the first red rule) and the **Rules** line in **Properties** count the same list; click the chip to go to the first one.

**Each reel has its own style.** A new reel draws one of each:

| Part | Choices |
|:--|:--|
| Type | 10 type pairings: Mincho classic, Editorial, Clean gothic, Soft rounded, Bold poster, Handwritten journal, Brush, Decorative, Condensed sport, Retro pixel |
| Colours | 6: Paper, Snow and sky, Amber, Meadow, Sunset, Black and white |
| Words arrive | 5: Typed letter by letter, Lines rise, Letters pop, Out of focus into focus, Wiped on |
| End card | 4: Name in the middle, Small signature, Large, at the left, One line |
| Colour grade | 16, of which 15 are drawn: House film look, Warm, Cool and clear, Soft matte, Crisp and vivid, Print film, Teal and amber, Golden hour, Cool morning, Bleach bypass, Faded pastel, Deep greens, Dry gold, Vivid, Warm black and white. **As it was filmed** is never drawn: no mood filter, no dark corners, no shade over the lower half. Choose it when the place is the picture (snow, sky, sea) |

The draw rarely repeats what the last four reels used. Night and fire reels keep the house grade, so their dark stays dark. To change a style, open the reel and find **Type, colours and motion**. Pick from each list, or press **Surprise me** for a new set. Then press **Save & render**. Reels made before styles existed look as they did. When the studio kept why it chose a reel's look (a look that did well, one being tried, or a random draw), **Why this look** says so at the top of **Properties** and under **Type, colours and motion**.

### Review

![To review: a reel plays beside its clips and its words; Approve, New words and Open on the right](img/pages/review.gif)

The reels waiting for you stand on the left. The one you pick fills the right: the reel (press it to play), its score, its **storyboard** (every clip with the words read over it) and what to check, such as faces that need consent. After a yes or a no, the next reel takes its place.

- **Approve** says the reel may go out. **Reject** asks why: **The start is weak**, **Wrong clip**, **Repeats another reel**, or your own note. The reason stays with the reel, and the foot of the queue sums up the last 30 days.
- **Every scene** of an explainer shows a real frame with its words. Press one and the video plays from there.
- **Compare with before** shows the version before beside the new one, when there is one.
- **Undo**: while more than one reel waits, a yes or a no is sent after eight seconds, or with your next one. Until then you can take it back.
- **First free day** shows, for each connected network, the first day this reel could take. Click a day to see it in **Post › Week**. Nothing is booked from here.

| Key | What it does |
|:--|:--|
| ← → | Step through the scenes of an explainer |
| C | Compare with the version before |
| U | Undo the last yes or no |
| J, K | Next and previous reel |
| A, R, N | Approve, Reject, New words |
| Space, Enter | Play, open |

**Many at once.** On this page every video gets its own yes. A script of yours can approve up to 50 you have already watched, with `POST /api/reels/approve` ([the API](openapi.yaml)); AI tools have no tool for it.

<details>
<summary>The marks and the rarer buttons</summary>

- **The first second** has two marks, because people decide there whether to stay: are the words on the first frame, and does the picture move at once? They advise only. **Open on movement** makes a second video that opens on a clip that moves, and keeps the first.
- **Give the lines time** appears when lines are too fast to read. It keeps their pictures longer and makes the reel again; no word changes.
- **I checked the words: approve** stands in place of Approve when a line may be over the wrong picture. The A key then only points at it.
- **Post in** holds a reel for its season: a green picnic waits for summer. *Any season it suits* goes by its pictures, which show snow and autumn leaves but not summer.
- **First free day** keeps to the rules of the daily plan: one post per network a day, five a week, each site's booking limit and posting times, no headline twice on a network within two weeks, no people on Google Maps, LinkedIn only for the long cut. **later** means no free slot within that site's limit yet; **not suited** lists the networks it will not go to; **not connected** are the ones the studio cannot post to now.
- **With no network connected**, Approve still approves the reel and copies its files to the ready folder. The first approval asks **Where should this go?**, with **Connect** for each network and **Not now (keep it approved)**. Once one is connected, the plan books the approved reels from its next run.
- **Why this look** says why the reel looks the way it does: a look that did well on your posts, one being tried out, or one drawn at random. **made by itself** marks a reel the studio made from new footage.
- Move the mouse across the reel's picture to run through it.

</details>

**Better versions** is the second tab: a new cut of a booked video beside the one it would replace. Keep the new one or the old one; nothing changes until you choose.

### Post

![Post › Week: one lane per network and a column per day, each post shown by state, and approved reels waiting in the tray](img/pages/posting.gif)

**Post › Week** opens first: one row per network, one column per day, today in yellow, holidays and events over their day. Each post is a chip with its time and reel: solid = booked on the site, hatched = the studio sends it, amber outline = a reminder, red = failed or missing, green = out, and a dashed box is an empty slot from that network's posting times.

- **Fill an empty slot**: click it. The tray then shows only the approved reels that fit that network and day, those already going out elsewhere first. Click one, then **Book**. Esc goes back.
- **Move a post**: drag a hatched or outlined chip to another day of its row (the same time of day). It moves at once; **Undo** in the note moves it back. A post booked on the site itself says why it does not move (move it there). Keyboard: arrow keys move between cells, Enter opens a post, Alt+← and Alt+→ move the focused post a day.
- **Book a reel**: drag an approved reel from **Approved, waiting** beside the lanes onto an empty slot (or press the reel, then a green slot). A card says what will happen (for example "Booked on TikTok through your Chrome"), and nothing is booked until you press **Book it**. The rules of **Plan posts** apply: one post per network a day, how far ahead each site takes bookings, no reel twice on one network, no people on Google Maps.

*Post › Calendar. Each icon is one booked post. A solid border means the network holds it; a dashed border means the studio sends it. Each day shows its post times and the reel it uses on the most networks; past weeks with nothing in them are left out.*

![Post › List: large covers with their hours, the days between them like leaves of a calendar; the cover pointed at plays](img/pages/wall.gif)

| Tab or link | What it is for |
|:--|:--|
| **Week**, **Calendar** and **List** | Every booked post by day: the week as lanes, a month, or the list: a wall of covers with the days between them, as many as your window holds (‹ › turn the page; point at a cover and it plays; a network's mark opens the post there). Each has its own address (`#/posting/week`, `#/posting/calendar`, `#/posting/list`; add a network, `#/posting/list/tiktok`). Filter by network with the row of network buttons. A post with a dashed **test** badge goes out at one of its network's other listed hours instead of the usual one: every 4th booking does, so Learn › Best time can compare the hours. |
| **Where each video is** | One square per network for each reel: posted, booked, a reminder, or not yet. 12 reels a page, the soonest to go out first |
| **Sent** | What is out, as a wall: one cover for each video, with the networks it reached (press a mark to open the post), when it last went out and the views YouTube counted |
| **YouTube channel** | Your channel's videos and playlists: the newest seven open, the rest under **N more videos**. Each card has a views bar. Its total is YouTube's own count now for the newest 15 uploads (any video, the studio's or not); Results counts only the Shorts the studio posted in the last 60 days, as last read, so the two numbers differ. Learn › **YouTube channel** shows the channel's all-time total |
| **Coming weeks** (over the schedule) | Eight weeks at a glance: which days have a post, the first empty day, the last booked one. **Approved videos have no day: why?** groups the waiting ones by reason (a repeat, another season, no free place this week, no connected network) |
| **Booked, not approved** (a yellow line, only when there are any) | Videos that changed after they were booked. Watch each one, then **Approve and swap**: the bookings that hold the old video get the new one. When people can be seen in it, the studio first asks whether everybody agreed |
| **Plan posts** (**Fill empty days** when a coming day has none) | Shows a proposal: one cover per video and day. Leave out what you do not want; nothing is booked until you press the button under it |

Under the schedule: the swap of older bookings, booked reels whose sound is off the level (**Fix their sound**), better versions, and **Runs by itself**. What needs a look among them is also in **What needs you** at the top, counted by the same rule (a post that did not go out in the last two weeks and was not booked again on that network since). **Runs by itself › Preview** lists each booking it would make in columns (when, where, the reel's headline, a **test hour** badge) and names any network it leaves out because nobody sees its posts.

**Plan posts** leaves out a network whose posts nobody sees: every post measured on the account in use now at 0, three or more of them, the oldest two days out (Learn › Results names it). Its button says **paused** and a line says why; tick it to book anyway. It books there again by itself once a post is seen. When you replace an account (a new name on Settings › Accounts), only the new account's posts count; the old ones stay in the log as history. Bookings dropped with a note that the old account was deleted count the same way.

**Research › For your website** (`#/ideas/website`) makes things to paste into your own website. Nothing here is posted.

- **Video embeds**: every reel that is out on YouTube, with its player and the schema.org `VideoObject` data Google reads to show a video result. Pick one on the left, press **Copy**, paste it into the page it belongs on.
- **llms.txt**: a short file for your site's root (`yoursite/llms.txt`) that AI assistants read to learn what your place is. It is built only from your project's name, link, the facts you approved (each with its source) and your videos; it lists what is missing.
- **Google searches**: what people searched on Google before they found your website, and before they found your videos (**Web** or **Video**), from Google Search Console. Press **Allow Search Console** once: it adds that permission to the YouTube sign-in you already have. If your channel is a Brand Account, Google refuses it there, so the studio asks you to pick your own Google account instead (the one that owns the site in Search Console); your channel stays as it is. Under the table, one line names the search worth a reel or a page: shown often, clicked less than your other searches.
- **Page speed**: Google Lighthouse on a phone, for your home page and booking page: four scores out of 100, how long the main picture takes, and the fixes worth most. Google now runs these checks only with a key: in your Google Cloud project enable **PageSpeed Insights API**, make an API key (free) and paste it in the box. It is kept in `.env` as `PAGESPEED_API_KEY`.

**Comments › Mentions** (`#/comments/mentions`) lists other people's Bluesky posts and YouTube videos that name your place in the last 14 days: your project's names, handle and website, not your own posts. With an AI model set up, each is sorted as a question, complaint, praise, visit or plain mention, and questions and complaints come first. The studio only reads: open the post to reply. The list is kept for an hour; **Read again** reads now.

**Comments › Reply on Bluesky** (`#/comments/find`, or Ctrl K and type *reply*) is a short list for growing on Bluesky, where a new account is found by replying and following in its niche, not by posting more. **Reply to these today** shows up to 12 recent Japanese posts from the last 48 hours on your project's topics (its own hashtags and place names), one per person, from accounts with 10 to 5,000 followers where a reply is read. Each card has the author and their follower count, the text, how long ago, likes and replies, and **Open on Bluesky**. Under it, **Accounts worth following** names a few more people in the same niche you do not follow yet. Spend 10 to 15 minutes a day: a real reply in Japanese, no links, and follow the people you reply to. The studio only reads: it never posts, likes or follows, and you reply on Bluesky yourself. The list is kept for an hour; **Read again** reads Bluesky now (about 15 requests, through your connected Bluesky account, because Bluesky's search needs a signed-in account). If Bluesky is not connected, the page says so and links to **Settings › Accounts**. Ads, announcements, drawings, games and news are left out, and posts that use more of the niche's words come first.

### Learn

![Results: views this week; views by network; the networks that show posts to nobody; What to try next with each post's predicted range against its real views and the best time to post](img/pages/results.gif)

Two tabs: **Results**, described here, and **Research** with two of its own: **Look things up** (ideas and trends, what is on nearby, your website against your reels, another place's page: these need a Firecrawl key; **Check links** is free), **For your website** (described under [Post](#post)).

**Results** has five tabs, each with its own address, so a link or Ctrl K lands on the right one: **Overview** (`#/results`), **What to try next** (`#/results/next`), **Where views come from** (`#/results/where`), **Every post** (`#/results/posts`) and **YouTube channel** (`#/results/youtube`). Each fits in about two screens. Ctrl K finds these parts by name too: try next, what worked, best time, experiments, predicted, where views come from, every post, and the Act settings elsewhere (runs by itself, learned looks, the loop, accounts map, photo posts).

**Overview** answers "is it working?": the four numbers, one sentence on where the views come from, **What the numbers say** (the insight cards) and the top two **Try next** suggestions. **Views this week** is one number, the same as on Today: the views so far on the posts that went out in the last 7 days (7 × 24 hours), against what the posts of the 7 days before had at this same point last week. New posts keep gaining views for days, so like is compared with like; replaced or deleted uploads are not counted. With fewer than 3 posts with views last week it says so instead of a percentage. Open an insight card for its detail; a card with a fair test (an opening phrase that broke out, how long people watch) has **Set up this test**: two reels alike but for that one thing, booked at the same hour on two days next to each other. **Open Make reels for this test** only opens Make reels with the test noted; nothing is made or booked until you press Make and book them yourself. A card also says what the studio already does about it where that is true (for example, Plan posts uses the score only to break ties).

**What the numbers say** compares the kinds of video first. When your other uploads do better than the studio's reels it names them (for example time-lapses) and says by how much. **By type** under it has one row per kind, uploads made outside the studio too.

**Only what is proven is called a finding.** A choice counts as proven when it has 10 measured posts and is at least 90% likely to beat the others; the studio acts on nothing less. Everything else is folded under **early hints, not findings**.

**What to try next** is where results turn into the next reel. **Try next** lists the suggestions (look, recipe, text layout, length and hour; "Worked before" or "Not tried yet"), each with **Make a reel like this**: it opens Make reels with the suggestion kept, and says what it was. **What worked** sits beside it: what helped and what held back, how many posts are measured, and how sure each finding is. Then **Best time to post** (below). If fewer posts are measured than the findings need, one line says how many and about when there will be enough; once there are enough, that line goes.

**Where views come from** holds the picture of posts in and views out, each network side by side, then where people went after a reel (**Website visits**, **Short links** and **Google Maps listing**, one switch each; see below), and **Out and booked** (folded: posts out and booked per network, with each one's next post). **Every post** is the table of every post with its latest numbers and a **vs typical** column (how many times a typical post on that network), then **Predicted and actual**; typing numbers in by hand and **Import a CSV** sit under it.

The top of Overview says how many people saw your posts this week and on which networks. **Each network, side by side** is one line naming the network with the most views per post; click it for the table (posts, views per post, reactions, views by week, best post). **Posts in, views out** draws it as one band per network: from its posts on the left to the views they brought on the right. A dashed red band means the network shows your posts to nobody; a dashed grey one means the studio cannot read its numbers. Point at a band to lift it, or click it (or press Enter) for the reason and the numbers. On a phone the same shows as bars. Under the picture's legend, one red line names any network that shows your posts to nobody; press **why?** for what to check there. A network's name on the left opens its row in **Post › Week**; so does **See its week in Posting** in its details. Networks that give the studio no numbers at all (Instagram Stories, Google Maps, LINE) are not drawn as bands: they sit in one short **No numbers to read** line under the picture. The views column counts only posts the studio sent, over the last 60 days. **Each network, side by side** compares posts, views per post, reactions, **Views by week** (a small line of the views on each week's posts, with last week's change against the week before; with too few views it shows both numbers instead of a percentage) and the best post. **Every post** lists each post with its latest numbers.

On **Every post**, **Predicted and actual** shows each measured post as a grey band (the 80% range frozen when it was booked), a tick for what was expected and a dot for what it did, on one scale from 0.1× to 10× a typical post on that network, grouped by network and oldest first. The dot is green above the range, black inside it and orange below. The line above it says plainly how good the predictions are, from the rank correlation (−1 always the opposite, 0 a coin toss, +1 always right): in November 2026 it was −0.22, about as good as a coin toss, even though 18 of 20 posts landed inside their range. It improves with more posts. Point at a row for its numbers; click it to open the reel. On **What to try next**, **Best time to post** is a day × hour grid of your own numbers: views per post at each hour (point at a cell for how many posts), with tabs per network. **All networks** compares each post with its own network's average, so YouTube does not drown the rest. The slots **Plan posts** books are outlined, so you can see whether they sit where the numbers are good. A network with fewer than about 10 posts says there is not enough data yet. Under the grid, **Experiments running** lists each hour being tested: a booking or post at one of a network's listed hours other than its usual one (booking by itself puts every 4th post there; ones booked there by hand count too), for example "Testing 12:00 on X against the usual 19:00: 3 of 8 posts out, read about Sat 5 Dec", with an early "so far 2.6× the usual hour" once two posts there have numbers. Under the predictions, one line says what the score is used for: Plan posts uses it only to choose between reels that fit a slot equally well, and while it tracks views this weakly that choice is close to random.

Numbers come about 3 days after a post. They mean little before about 15 measured posts.

**Today › History** lists every finished job, one line each, with how long it took and why it failed (point at a cut-off message for all of it). Above the list, **Jobs over time** draws the last 24 hours (or **7 days**) as one lane per kind of job, each job a bar from its start to its end: green done, red failed, grey stopped. Point at a bar for what it was; click it (or use the arrow keys and Enter) for its times, its last line and, for a reel's make, its own log lines, with **Open** for the reel. The other project's due-post runs (they go out from this studio every few minutes) are hidden by default, in the lanes and in the list; tick **Show … jobs** to see them.

### Settings

![Settings › Accounts: each network grouped by what is left to do, one button on each card](img/pages/accounts.gif)

**Ready** (networks with nothing left to do) folds to one line with their logos while anything needs a step; click it for the cards. On a phone the map **How each network gets its post** starts folded under its title (how many networks are in use and booked); press the title to open it. Under the map, **Needs a setup** is one row per network with one main button: **Open … in my Chrome**, **Connect**, or, for a sign-in that ends before posts booked after it, **Add app password** (its form opens in the row; **Sign in again instead** is the other way). Its badge then says **Connected · expires 1 Dec**. **Ready** is one small card per network: its account, how it posts and one line; **How to post here · Settings** folds the playbook, the on/off switch and **Disconnect**.

The six networks most people post to (YouTube Shorts, TikTok, Instagram, Facebook, X and LinkedIn) come first, and a new project starts with those six on. Bluesky, which the studio posts to itself, is under **More networks**: it needs your Bluesky account and an app password, so you turn it on when you want it. Posting's **N need attention** counts the same sign-ins as What needs you. The others fold under **More networks (N)**, two to a row with their on/off switch; the fold opens by itself when one of them is on.

**Connection check** at the top asks every network the project uses (the same ones the map counts as in use, even before anything is booked) and counts the same way as the groups below: a network still under **Needs a setup** counts as **need one step below**, never as fine, so it reads for example "1 fine · 5 need one step below" beside "1 Ready · 5 Needs one step"; the same finding on several networks is one line naming them all.

The Facebook card also says whether **Instagram Stories** are on: every reel booked on YouTube then goes out as a story (shown for 24 hours) at the same time. They use the Facebook connection; **Connect again with Instagram** asks for the two Instagram permissions.

**Instagram reels go out from the studio too** once that Facebook connection carries *instagram_content_publish* (and the Instagram professional account is linked to the Page). The Instagram card then says **The studio sends each reel to Instagram at its time, with its post text**, the plan books Instagram like the other daily networks (12:00 and 19:00 Japan time), and the studio sends each reel at its time with the reel's Instagram post text as the caption (at most 30 hashtags and 2,200 characters). Without the permission nothing changes: Instagram stays a reminder you post in the Instagram app, and the Facebook card's **More** says why. Instagram allows a limited number of posts through the API a day; when they are used up the reel is not sent and the posting log says so.

**Post Instagram reels as trial reels first** (on the Instagram card): a trial reel is shown to people who do not follow you yet; when it does well, Instagram shares it with your followers too. It is on by default for an account under 1,000 followers and off above that; switch it on or off for this project. With it off, each reel goes to your profile, the Feed and the Reels tab at once.

**Publish your Meta app once you are connected.** A new Meta app starts in *Development mode*, and reels an app posts while in development may be shown to almost nobody (the studio's own reels read 0 plays for nine days that way). Connect first, then on developers.facebook.com › My apps › your app add a privacy policy URL (App settings › Basic) and press **Publish**, until it shows *Mode: Live*. The Facebook card and **What needs you** say *Your Meta app is still in development* while it is not. Your Page stays connected after publishing: the Page token made with the App secret does not run out. The **Connect with Facebook** window works only while the app is in development (Meta allows its `http://localhost` return address only then), so with a Live app connect again through **Other way**: paste a token from Graph API Explorer.

| Tab | What it is for |
|:--|:--|
| **Overview** | One card for each thing a studio needs: your project (name, language, time zone), your footage, where it goes, AI helpers, what runs by itself, and Claude & API. Each says how it stands now and has one button; its numbers are the ones Accounts and General show. The sentence above them says what is next |
| **Accounts** | **How each network gets its post**: a map with the project in the middle, the three ways a post leaves the studio (the studio posts it, your Chrome posts it, you post it from a reminder) and each network on its way, with its next booking and when its sign-in ends. A pulse moving out along a line means posts go out that way; a dashed, still line and an amber dot mean one step is left. Click a network for its details, **Show its card** or **See its posts**. The middle counts every booking still to go out, as Posting does, and says how many are Instagram Stories. Under the map, each network: on or off for this project, connected or not, and a button for anything that needs one step |
| **AI** | Every step a reel goes through, as a picture you can click (see [Settings › AI](#settings--ai) below): which AI helpers are on, which service each uses, on this computer or in the cloud, what one reel costs, templates (folded; the fold names the one in use), and this month's AI spend |
| **General** | **Everyday settings** (`#/keys/general`: tools shown, language, time zone for posting, footage folders, posting by itself, starting with the computer, the **render engine** (see [Your own reel design (HyperFrames)](#your-own-reel-design-hyperframes)) and the networks in use, each with its one control), **This studio** (motion on the graphics: Auto, On or Reduced; **Colours**: Auto, Light or Dark; Ctrl K also has them), **This project** (your name, link and words), the **Chrome link**, **YouTube: Google account and app**, and **About and usage** (the version and the private usage counts). A side list shows each section with its state (for example "Light · motion Auto"). **Find a setting** above it narrows the list by a word, in English or Japanese; Enter opens the first match |
| **Claude & API** | Connect Claude, Cursor or another agent, use the API, test the connection, and see the last calls with what went wrong (see [Agents](mcp.md)) |

#### Settings › AI

Six parts on one bar: **What AI does** (the pipeline as a picture), the **keys** of your AI services, the **spending limits**, the **AI helpers** (one row per AI job: its service and model, the price per reel, on or off, and **Change** to pick another service), **your own model**, and **when one is down** (the switch to a backup service, how much dearer a backup may be, and each service's state with **Try again** and **Top up**).

![Settings › AI: the pipeline as connected blocks with each one's service and cost per reel, a block's detail, and the templates](img/pages/workflow.gif)

**What AI does** (`#/workflow`) draws the whole pipeline left to right, like a node editor: **Footage → Pick and cut → Words →
Sound (voice-over, music, natural sound) → Picture (sharpen, slow motion, moving photo, cut-out) → Render → Review (AI
review and you) → Networks → Results**. Each block shows whether it is on, which service runs it, whether that is
**this computer** (green), **the cloud** (blue) or the studio itself (gold), and what it adds to one 15-second reel. A
block that is off is dashed, and its wire carries nothing; with motion on, a flow runs along the wires of the blocks that
are on.

Click a block for its details: what it does, its service and model, its key, its price per reel and what it cost this
month, and every other service that can do the same job, each with a link to its own documentation and the date its
entry was checked. **Use** switches to it (the same as Settings › AI › AI helpers). A service marked **unofficial** asks you
to read why and tick **I accept the risk** first; one with **no price yet** (Luma bills in credits) asks for your price
before it can be picked. **Switch off** / **Switch on** and **Back to the default** are under the details. **Not offered,
and why** lists the services the studio looked at and left out, with the reason.

**Templates** are ways people who make reels for a living mix the blocks: *Local and free* (your own model writes and
reviews from still frames, nothing paid), *Voice-over storyteller*, *Music-first mood reels*, *Low-cost cloud* (the
cheapest service you have a key for, per job), *Pro polish* (Topaz, FILM slow motion, the most expressive voice) and
*Studio defaults*. Each card shows its nine blocks as bricks and its cost per reel against yours. **Preview** lists what
would change (and marks those blocks on the graph); nothing changes until you press **Apply**. **Undo** puts the
previous workflow back. Templates are files in `shared/workflows/`; the choices are saved in the project's
`workflow.json`.

**If a service runs out or is down.** When an AI service is out of credit, refuses its key, is busy or not answering,
the studio uses the next service in that block's backup list, and every other block on that service does the same
until it is back (6 hours for credit, until you paste a new key for a key problem, 10 minutes for busy or down). It
never switches when a request is refused for what it shows. Each AI helper on the graph says **backup: …**; a block
running on its backup has an amber outline and **switched**. Click it: **If this service runs out or is down** has the
block's **Auto-switch**, its backups in order (each with its key, price per reel and docs; move up or down, add,
remove, or go back to the studio's order: services with a key and a price, the default first, then the cheapest) and a
line such as "Using Runway since 14:02: fal.ai is out of credit". **Voice-over** does not switch until you turn it on,
because another service reads in another voice. A backup that would cost more than twice the first choice (you can
change this in Settings › AI › When one is down) is skipped, and each attempt still keeps to your AI limits; one result is never paid twice.
**Needs you** then says, for example, "fal.ai is out of credit, so 3 jobs used Runway instead" (amber), or in red which
blocks have no backup, with **Try fal.ai again** and **Top up**.

**AI this month** (on this page, in AI helpers, and as **AI $…** in the status bar) adds up what was really paid this
calendar month, by job and by service, against the month's budget (the daily budget × the days in the month), with a
mark for an even pace to today and the AI limit that is left. On this page the top shows the total and the bar; the
section at the bottom (folded to one line; click it) adds the month's pace and the split by service.

![Settings › AI › Spending limits: the limit per reel, per day and in total, and what has been spent](img/keys-ai.webp)

### The bar at the foot of the page

![Today › The way: a pixel map of the five steps; a press on a stop walks the cow there and shows what to do](img/pages/way.gif)

It says what the studio does now, what the page is for, and which page comes next. Press **Another tip** for tips on better videos and on reaching more people, or the x to hide them; **Tips** brings them back. The whole way is a map: **Today › The way**. On a phone, press the round key with the light bulb. Tips about a network link to that network's own page.

The number on a tab says how much is in it. Yellow means something waits for you.

### The pasture

![Today › The pasture: flowers for clips, a barn and a windmill for videos, letters in the sky for posts, and three goals for the week](img/pages/pasture.gif)

**Today › The pasture** shows everything you have made as a place that grows, with three small goals for the week. Press **+** and **-** to choose how big they are. **Filming day** keeps a day, a time and what you want to film. **Dress up** has things for the cow, and new ones come as you go on. A missed week takes nothing away. Each goal also stands in the card of its step on Today; **Weekly goals on Today** at the foot of the panel switches that off. Why it works like this: [The pasture](pasture.md).

## Every week (10 minutes)

1. **Review**: play each reel, then press **Approve** or **Reject** (say why).
2. **Review › Better versions**: compare any better cuts, and choose (see [Versions of a booked reel](#versions-of-a-booked-reel)).
3. **Post › Week**: check the coming days. A red post failed. Open it to see why, fix the cause (usually a sign-in), and book it again.
4. **Settings › Accounts**: anything under **Needs a setup** has one button. Press it.

If **Runs by itself** is off, also open **Post** once a week, press **Plan posts** (or **Fill … empty days**), look at the proposal and book it. TikTok accepts bookings only 10 days ahead.

## Every month (20 minutes)

1. **Learn › Results**: which cut styles, themes and lengths did better on each network.
2. **Footage**: **What to film**. When it is low, the list under it says what to film next and with which camera.
3. **Learn › Research**: **What is on nearby** (events to post about) and **Check links** (broken links in posts and profiles).

## What runs by itself

**Post › Runs by itself** shows every job the studio does on its own, with a switch for each one and the time it last ran.

| Job | What it does | How often |
|:--|:--|:--|
| Book posts | Books the next days' posts from approved reels on every network the studio posts to. Each network gets at most one post a day at its own hour and five a week (Monday to Sunday), and never the same reel twice. TikTok is booked 9 days ahead; **TikTok a day** can still allow more on TikTok, within the five a week. Explainers share the day's one slot (a slot of their own beside the reel is off since 0.36.0). A network with ten or more posts in 30 days that reached almost no one is paused, with one line saying why, and tried again a month on. A LINE message to all friends is booked only while the month's free messages last, once you enter the friend count (**Settings › Accounts › LINE**). Networks set to **You post it** are not booked (X is one of them until you connect [its paid service](integrations.md#x)): the file and the words wait in Posting. Networks your Chrome posts wait until the Chrome link is on. | Once a day, after the hour you set |
| Check posts went out | Confirms each booked post on its network (YouTube, Facebook, and your Chrome for the others). A post still not seen 6 hours after its time goes to **Needs a look** and to **What needs you** (the bell lists it as news but does not count it). | Every hour |
| Send late posts | Sends posts that came due while the computer was off, if they are up to 2 hours late. Later posts are marked missed, so nothing goes out days late without warning. | When the studio starts |
| Set aside failures | Marks a failed booking "replaced" when the same day was booked again. | Every hour |
| Check sign-ins | Warns days before a Facebook token or a Bluesky sign-in runs out. | Once a day |
| Approve explainers that pass the fact check | Off until you turn it on. Before each plan, approves the rendered explainers whose render is of the script as it is now, whose render passed its quality check, whose every on-screen number comes from a sourced fact, and with no face on screen. An explainer with **Ask me before it goes out** ticked (Captions; AI agents tick it by themselves) always waits. The others wait in **Review**; the fold lists each with the reason. Reels made from footage always wait for you. | Before each **Book posts** |
| Start with Windows | Starts the studio when you sign in, so all of the above keeps running. | At sign-in |

Two more jobs run with no switch on that list:

- **Posts the studio sends itself** (Bluesky, and posts marked "the studio sends it") go out at their time for every project, whichever project is open. The studio checks every 5 minutes.
- **The swap.** When a booked reel gets new words, new sound or a new version, the studio replaces the older booking with the newest approved render at the same time slot. Facebook and YouTube go by API; TikTok goes through your Chrome when your Chrome posts there. On X, a booking the studio sends itself goes out in the newest version; one you made on X's own site is never changed. YouTube swaps take at most 20 of the 100 uploads YouTube allows each Google app a day. LINE, LinkedIn and Google Maps bookings cannot be taken off from the studio. Turn the swap on or off with **Swap in the newest version by itself** under **Runs by itself**.

**Making reels by itself** (Settings › AI › **Runs by itself: making reels**, one fold):

- **Make draft reels from new footage**: when new clips come in (the folder check every 30 minutes, or a Google Photos import), the studio makes up to 2 draft reels a day (choose 1 to 10) and renders them. They wait in To review; nothing goes out without you. The fold says how many it made today and when it last ran.
- **Use what worked**: from 15 measured posts, new reels (its own drafts and Make reels by default) take what did best; **Try something new** sets how many of them try one thing with few results instead: a look, a kind of headline or a length (30 % by default).
- A `STUDIO_AUTO_DRAFTS` or `STUDIO_PERF_STEER` line in `.env` wins over these switches while it is there; the fold says so.

**Needs a look** lists posts that did not go out as booked. Each one has three buttons:

- **Book again**
- **It is out**: the post is there after all
- **Set aside**: keep it as history; nothing is deleted

**Preview** shows what **Book now** would book, without booking anything.

## Tasks

### Make new reels

**Make › New video**: tick themes, choose how recent the footage should be, then press **Make N reels**. **Surprise me** picks a random set of themes, a footage window and a cut. Each card shows its progress; you can keep working. A reel takes about six minutes. The themes you tick stay ticked for this project, after a reload too.

**Start from a story** shows nine ready-made stories by kind of place, in English and Japanese. One press saves the story as your own theme (headline and lines in the page's language; change any word later with the pencil) and makes its first reel when at least four different clips fit it, or ticks it ready to make. **Make N reels** stays grey, with the reason under it, while the library holds fewer than four clips or none of the ticked themes finds four that fit; the reason stays on the page (also after a press that made nothing) with **Use a story that fits anything** and **Add footage**. What to film next shows each story's shots in Japanese on the Japanese page, whichever language you picked the story in. A project with no themes shows them straight away; the stories on Today open the same thing.

**Open a story box**, beside it, opens a small file with stories to film. You see what is in it, tick what you like and press **Add**; the stories are then your own themes, and **Footage › What to film** lists their scenes. One box comes with the studio, **Winter, for cafes**. **Save my stories as a box**, in the same window, writes your own stories to a file for somebody else. [All about story boxes](story-boxes.md).

**What to film** can be written in Japanese. The studio's picture search reads English, so each Japanese line gets an English search form when the theme is saved: written by your AI service when a key is set, otherwise from a built-in list of common filming words (it works with no key). The page keeps your own words, and Footage › What to film shows them on the Japanese page. A Japanese word typed in the footage search box is read the same way. Headlines and lines stop at 80 characters (120 in the second language); a longer one is refused by name.

The reel estimate (Footage › What to film) counts the clips Make reels can actually use and is counted again after each new reel. Under 40 usable clips it shows no number: Make reels says reels will repeat instead.

Each theme shows its full headline on two lines and a badge for how its posts did: **1.4×** means about 1.4 times a typical post on the same network (green when it beats the other themes, red when it trails them; point at it for the number of posts and how sure that is), **new** means no measured post yet, **worn** means its headline is already out on most networks within two weeks (rest it, or give it new words on Words). Two themes with the same headline show their names. The best themes come first. **Ideas for new themes** opens Learn › Research (shown with every tool on; simple mode offers **Start from a story** instead).

**Use what worked** (beside **Make them**, on once 15 posts are measured on the network that steers: YouTube, or your busiest one when YouTube has nothing to learn from) makes the new reels take the look and text layout that did best so far, once one is at least 90 % likely to beat the others (until then they keep a random choice, and Results says how many posts it would take); about 30 % of them try one thing with few results on purpose (a look, a kind of headline or a length), so the studio keeps learning. Untick it for one batch; the default is in **Settings › AI › Runs by itself: making reels** (in simple mode, where Workflow is hidden, the same default is a switch on that line: **every batch by default: on / off**). A reel made from **Make a reel like this** on Results says so above the button and takes that look, layout and recipe (**Not this time** drops it). Every reel made this way remembers who made it (you, or the studio by itself) and why it looks the way it does ("Learned: the Ember look did about 1.7× a typical post", "Trying something new: the Ridge look is not tried yet", or "Picked at random"); the review page shows that line.

### Fix one reel

Open the reel. Then:

![The review editor: the reel on the left, its properties on the right, and a timeline of text, clips, music and effects](img/review.webp)

- Drag a clip from **Library** onto the timeline to swap it.
- Change words in **Properties**.
- Press **Save & render** (about six minutes).

To change only the music, use the **Audio** tab, then **Apply sound** (about 30 seconds).

### Versions of a booked reel

![Versions: the live and the new cut side by side, then What changed, shot by shot](img/pages/versions.gif)

A booked reel keeps posting while the studio makes a better cut beside it. A re-cut keeps the words, music and length. It changes only the shots the AI review found under the wrong caption. Each of those shots is searched again with the caption's own words, and a new shot is kept only when it matches clearly better.

1. Open **Review › Better versions**. Booked reels with captions over the wrong picture are shown with their covers; press one to open it. Press **Re-cut these N**. A reel still waiting in **Review** can be re-cut too: when its plan check finds words over the wrong picture, press **Re-cut the wrong pictures** there, and the new cut appears in Versions (nothing to move, since it has no bookings yet). An explainer is made of your pictures and text, not footage, so it is never re-cut: when its review finds a caption over the wrong picture, Versions links to it, and you pick another picture for that line in its editor.
2. Each new cut is rendered at 9:16, checked, and watched by the AI reviewer. It is offered only when the reviewer finds it better.
3. One reel is shown at a time; the row above it lists every reel with a better cut ready, a click away. Booked reels kept as they are fold into one line under the summary. Watch **Live** and **New** side by side. Each changed shot shows its caption, the old and new file, and how well each matches. Beside the players, **What changed** lines up both versions as shot strips on one time axis, with their words under them: a new clip is outlined in yellow, the same clip at a new time is dashed blue, new words are yellow. The chips above say which of clips, words, timing, look and music changed. Each version's review score says what it was based on (**watched the video** or **from still frames**); when the two differ, the studio cannot say which is better and says so.
4. Choose:
   - **Switch to the new version**: the studio renders every size and network file (about 10 minutes), approves it, and swaps its bookings at the same times. Your press is the approval. While it renders, the card shows how far it has got, even after the page reloads.
   - **Keep the live one**: the new cut is set aside. Nothing changes.

Good to know:

- A re-cut that was not better is not offered. The page lists those reels.
- When the footage has no clearly better shot for a reel, the studio remembers. It does not offer the same search again until the reel's review changes, or 14 days pass.
- A re-cut whose run stopped half way (the studio closed, the computer slept) counts as interrupted after 45 minutes. Press **Re-cut** again.

From a terminal in the `py` folder, with the studio's Python: `python -m studio versions recut --booked` and `python -m studio versions list --slug <reel>`. Only a person makes a version live.

### A booking holds an older version

After a reel gets new words, a sound fix, a better version, or (for an explainer) a changed script rendered again, **Post › Calendar** marks its earlier bookings "An older version is booked here". With the swap on, the studio replaces them by itself. To do it now, press **Replace with the new version**. A reel waiting for review is replaced after you approve it.

### Reels say the same thing

![Make › Words: every headline with its wear bar, last and next use, and how the reels using it did](img/pages/words.gif)

**Make › Words** shows how many reels repeat another reel's words, in four tabs, each at its own address: **Headlines** (`#/words/headlines`), **Lines** (`#/words/lines`: every kept line, filtered by kind or by a word, 20 at a time), **Suggestions waiting** (`#/words/waiting`: ask for new lines, add your own, approve or reject suggestions) and **Same words** (`#/words/same`). Headlines is a table, 20 headlines a page, sorted by wear (click a column to sort by uses, last time out, result or the words); click a headline, or move with the arrow keys, and its reels, its numbers and every post that carries it open in the panel beside the table.

**How worn each headline is** gives every headline one bar: its posts already out (solid) and booked (hatched), when it last went out and next goes out, how many networks show it within two weeks either side of today, and how its posts did against a typical post on the same network (once at least two have numbers). **Worn** (red) means it is on most of your networks in those two weeks; Plan posts keeps a headline off a network for two weeks, so a worn one barely gets a slot. Pick fresh words for new reels, or press **Stop using**. Click a row for the reels that use it.

- **New words for all N** gives each one fresh approved words, keeping its footage. Then press **Render the N with new words**, and approve them again.
- To add variety for good, add your own lines (**Add a line**), or press **Suggest new lines** and press **Use it** on the good ones.

In the editor, **Properties › Words › Draw new words** does the same for one reel. Then press **Save & render**.

### Words that read as machine-written

**Make › Words › Plain words** (`#/words/plain`) lists the lines in your bank that read as if a machine wrote them: brochure phrases ("hidden gem", 特別なひととき), inflated words ("delve", 唯一無二), set-ups instead of facts ("not just X, it's Y", だけでなく…も), chat leftovers ("I hope this helps") and punctuation habits. Each comes with why, and what a person would write instead. Paste any caption, line or reply into **Check** to read it the same way.

- **How strict**: **Warn** (the default) keeps AI-suggested lines with a sign out of the bank and marks the lines you write; **Strict** also refuses to save one of your lines until you rewrite it; **Off** checks nothing.
- **Patterns checked**: switch off a pattern whose word is right for your trade (a "journey" on a hiking site).
- **Your own phrases**: add the words your trade overuses; they are flagged like the built-in ones and named in every AI writer's brief.

### Change a picture that does not fit its words

In **Review**, each shot shows the words read over it. A red frame means the AI review saw something else there. Press a shot: the studio looks through your footage and offers three other clips for those words. **Use this** puts a clip in and makes the reel again; it comes back to To review when it is done. **Keep this one** closes the row. The words, the lengths and the music stay as they are. An approved or booked reel does not change here: **Review › Better versions** makes a new cut beside it.

### Check a plan before it renders

Before a render, the studio reads the reel's plan for what makes a reel hard to watch or feel generated: lines too fast to read, shots that repeat an earlier picture (a slideshow), every shot the same length, and machine-written words. The findings show in the editor's issue list as you edit, and in the render's log. In **Words › Plain words › Before a render**:

- **Warn** (the default) notes them and renders; **Refuse** stops a plan with something to fix until you change it; **Off** skips the check.
- **Characters a second**: the reading limits. The defaults, 4 for Japanese and 20 for other text, come from Netflix's timed-text guides; a line over 1.5 times the limit is a fix. The sign-off card is not timed.

### Website visits from each reel

Every link the studio posts carries the reel and the network (`utm_campaign` and `utm_source`). **Learn › Where views come from › Website visits** reads them from the tool that counts your website's visits: pick **Umami**, **Plausible** or **Google Analytics 4**, fill in what it asks for, and press **Save and check**. It then lists visits per reel over 30 days (GA4 adds key events such as bookings) and the posted reels that brought nobody. The key stays in this project's data folder and is never shown again.

- **Umami**: your Umami address (or `https://api.umami.is/v1` for Umami Cloud), the website ID and an API key or login token. Visits are counted per network (`utm_source`) and per reel (`utm_campaign`); a visit whose link had no network shows as *no network in the link*.
- **Plausible**: the address (`https://plausible.io` or your own), the site's domain and a Stats API key.
- **Google Analytics 4**: the property ID (digits) and a service account's JSON key, pasted whole. Add the service account's e-mail to the property as a Viewer first.

### Clicks on each reel's links (short links)

Website analytics miss the clicks made inside apps (a LINE message, a Pin). **Learn › Where views come from › Short links** counts every click on the links the studio posts through your own **Shlink** server (free, open source: one Docker container, or a host that offers it). Make an API key there (`shlink api-key:generate`), paste the server's address and the key, and new posts get short links from then on. Each link is tagged with the reel and the network; the panel shows clicks per reel, on the first day and in the first week, bots left out. If Shlink cannot be reached when a post is made, the post keeps its long link: a short link never stops a post.

### Your Google Maps listing around each update

**Learn › Where views come from › Google Maps listing** shows how often your Google Business Profile was seen on Google Search and Maps, and how often people pressed **Website**, **Call** or **Directions**, as a bar per day with a dot on each day you posted an update. Under it: the week after each update against the week before. With fewer than 3 updates it says it is too soon to tell. Press **Allow Google Business Profile** once (it adds that permission to your YouTube sign-in, or, when the channel is a Brand Account, to your own Google account). With one listing the studio uses it; with several it asks which. Google gives this API to a Cloud project only after its **Application for Basic API Access** is approved; until then the panel says so. Google's numbers arrive about 3 days late.

The listing's **reviews** come into **Post › Comments** with their stars, beside the YouTube, Bluesky and Facebook comments. A reply is drafted only from your saved answers, as for any comment, and goes out only when you press **Send**: a reply to a review is public on Maps, so *Answer plain questions for me* never sends one. Google checks each reply before it shows.

### When to post

**Learn › best time** colours each hour of the week by how its posts did. Under it, the model's reading holds each post's other choices apart (its look, length, network) and names a best day or hour only when at least 10 posts on each side back it. When it names a best hour band and one of a network's listed hours falls in it, **Plan posts** makes that hour the network's usual one; each such booking says why ("12:00: your posts at 10-13 did better"), and every 4th booking still goes to another hour, so the finding keeps being checked. Days and hours are read on your audience's clock: set it under **Settings › General › time zone** (`STUDIO_TZ`), or the studio uses this computer's zone.

### Your own reel design (HyperFrames)

Reels are drawn by **Remotion**, the studio's built-in looks, unless you choose otherwise in **Settings › General › Everyday › Render engine**:

| Choice | What it does |
|---|---|
| **Remotion (built-in looks)** | The default. Every look, type kit, layer and end card. |
| **HyperFrames (your own design)** | [HyperFrames](https://github.com/heygen-com/hyperframes) draws each reel from an HTML page you can change: the shots back to back with their own sound, and each line on screen at its time. The music, sound levels, checks and the copy for every network work as before. Looks, type kits, layers and the headline behind the subject are Remotion's and do not carry over. |
| **Both, to compare** | Remotion makes the reel; HyperFrames also makes a tall copy, `raw_9x16_hyperframes.mp4`, in the reel's render folder. Only the Remotion reel is reviewed and posted. Each reel takes about a minute longer. |

HyperFrames is not installed with the studio. Press **Install HyperFrames** in that row once: it puts a pinned HyperFrames and its own headless Chrome in the studio, about 420 MB, and takes a few minutes. The other two choices stay greyed out until it is installed.

To make your own design, copy the folder `engines/hyperframes/starter`, change its `index.html` (the styles, the fonts in `media/fonts`, the GSAP motion), and give the copy's folder in **Your design folder**. Keep the `<!-- lazycow:scene -->` line: the studio writes the reel there. Explainers, long videos and product videos are always drawn by Remotion. The same setting is `GET`/`POST /api/render-engine` and the `render_engine` MCP tool.

### Layers (On top)

The **On top** row on the timeline holds cutaways (a detail shot for about a second) and insets (a paper print of a second clip). Click one to change it to the other kind, or to remove it. Then press **Save & render**.

### Words follow the voice, natural sound, headline behind

- **Words follow the voice.** When a reel has the AI voice, each word on screen lights up as it is said. The timing comes from the voice clips, so there is no extra cost. To switch it off, use the "Words follow the voice" toggle on the reel.
- **Natural sound for silent shots** (AI tab). MMAudio V2 makes the sound of what is on screen, with no music and no voices. It is used only for shots with no sound: photos, slow motion, 360 shots, or clips quieter than −50 dB. It costs about $0.001 a second, and each shot is made once.
- **Headline behind the subject** (AI tab). The opening shot's subject is cut out from its own picture, so the headline sits behind it. It costs about $0.03 a reel. It works with no look or the ember look, after one render.
- **Whip and zoom looks** use a real camera motion blur on their cuts, with no extra render time.

### Explainers: facts and drawn graphics

**Make › Explainers** makes short explainers (15-60 s, 9:16) from a script: a paper page with lines that draw
themselves, numbers with their source, and a few of your own pictures. **New video › Explainer** opens a new script;
the scripts you have are listed on the left. **Check** says what is wrong in plain words, **Preview frames** draws every
scene once on one picture (about half a minute), and **Save & render** puts it in the render queue. A made explainer
waits in **Review** like every reel: only the ones you approve are planned and posted (Shorts, Instagram Reels and
Stories, Facebook, Bluesky), and their numbers show on their cards with every other video's. To have the studio approve
the ones that pass every check, turn on **Post › Runs by itself › Approve explainers that pass the fact check**.

**Start from a question.** A new script opens with five short lines: what people ask you, the short answer, the reason
that surprises, what you do about it, and one thing to do next. Choose how it opens (question, myth, mistake, number or
mystery) and press **Write the script**: the scenes, the captions and a moving clip for the first picture are filled in,
and you change what you like. Beside it stands **What people ask**: questions from the comments the studio has read, the
ones you add yourself, and the topics under **Your answers**. The ones no video answers yet come first.

**Or from a template.** Two more tabs stand beside it. **Play** has a quiz, a top three told backwards, this or that, two people
texting, and a small sum. **Teach a language** has eight lessons in fifteen languages, with a card for each word, its sound and
its tones, and a place to record your own voice line by line. [templates.md](templates.md) shows each one.

**Will people stay and press?** Above the storyboard are up to twelve marks: the first line gives a reason to stay, it is
short, the first picture moves, no more than 7 seconds in a row pass without a picture, the answer comes early, a reason follows, your name comes last, there is one thing to do
next, the idea is shown and not only written, an app's screen is seen whole, the film is not built like the ones around it,
and it opens differently from your last ones. Press a mark to read why it matters, with the source where there is
one; a mark that needs a look also opens its scene. They are advice: a script can be saved without them, and no recipe
can promise views. In Review, a reel's headline gets the same look (`GET /api/opening`). The recipes and the words of the
marks are in `shared/pulls.json`; the reading is `py/studio/pull.py`. An AI agent has the same three steps as tools:
`video_ideas`, `check_script` and `save_script`.

**Start with a picture.** A headline over a clip looks like every other video. This tab on the start page gives six films that one picture idea carries: a toy
machine that keeps giving the same thing until the last capsule, a small museum for odd things, paper that tears open to the next place, a board that
turns to the same view on another day, round food played as a record, and things cut out with scissors that land on bold paper. They are made from your own pictures, and they play at once as a rough. An idea your
viewers have seen lately moves to the end of the row. Press *Other pictures* for other ones, or *Use this idea* to change the words, the pictures and their
order, the piece of each picture that is seen, the colours, the music and the sounds. The rough follows as you type.

The words that are there only name what is in the picture. Write your own: short, dry, and one thing nobody expects. The finished film has your clips moving, music that fits
the pace of the set, and a sound for each thing that moves. It always waits for your own yes. For the paper cut-outs, take pictures with one clear thing in them. The studio finds its edge by itself; a picture it cannot
cut cleanly is shown as a round print, and a clip gives the one still it starts with. The film has the same cut-outs as the rough. If the wrong thing is cut out, choose a smaller piece of the picture around the right one. End with one question
people can answer in a word. *Let the assistant write it* gives the whole job to Claude Code on your computer. No idea can promise views; *Learn* shows which ones people stayed for.
Agents use `picture_ideas` and `save_script`, programs `GET /api/tricks` (`py/studio/trick.py`, `src/trick/`, the sets in `shared/tricks.json`).

**A film you finished elsewhere.** On the start page of a new explainer, *Choose the film* takes in a video from any editor: upright 9:16, up to three
minutes. Play it, press *New words from here* where the words change, and write down what stands there. The studio cannot read words inside a
finished picture, and its fact check needs them. The film is brought to 1080 x 1920 at the usual loudness, and from there it is like every other
video: Review, calendar, results. It always waits for your own yes. The files are kept in `<data>/films` and are not part of a backup.
AI agents use `add_film`, programs `POST /api/explainers/film` (`py/studio/finished.py`).

A script is one JSON file:

```json
{ "slug": "cafe-lunch-101", "title": "Lunch in three numbers #Shorts", "accent": "#c8321f", "snow": false, "music": "auto",
  "scenes": [
    { "kind": "cover", "sec": 4, "src": "lib:752@2+8", "kicker": "Explained", "ja": "見出しは2行まで\n*大事な言葉*", "en": "The headline", "big": "12:00" },
    { "kind": "number", "sec": 5, "value": 30, "unit": "席", "ja": "席は*30*", "en": "30 seats", "source": "where the number comes from" },
    { "kind": "end", "sec": 4, "src": "lib:1246", "mascot": "tr", "ja": "また*あした*", "en": "See you tomorrow", "lines": ["search words"] } ],
  "yt": "The YouTube description (hashtags go in tags)", "ig": "The Instagram and Facebook caption", "tags": ["cafe", "lunch"] }
```

`ja` is the main line on screen, in any language; `en` is a smaller line under it, and can stay empty. A cover and an end
need no picture. Pictures come from the library: `lib:<id>` for a photo, `lib:<id>@<start>+<seconds>` for a clip (**Footage › Library**
shows each id). `app:<app>/<picture>` is a picture of an app you added under **Make › App videos**. Words between `*` get the highlighter. Every scene has `kind`, `sec` (2-10), `ja`, optional `en` and
`kicker`; then, by kind: `cover` (src?, big?, source?, mascot?), `number` (value, unit?, decimals?, src?, source?), `tally`
(count 1-45), `checklist` / `nogo` (items 1-4, note?), `card` (src, label?), `route` (from, to, via?), `pair` (left,
right: a photo or one of the icons), `thermo` (value, unit?, label?, compare?, min?, max?, source?), `compare` (left,
right: value and words, vs?, src?), `clock` (hours: 3-6 of `{at: "07:00", ja, en}`), `bars` (2-5 of `{value, ja, en, shown?}`,
unit?), `icons` (3-6 of `{icon, ja, en}`: tent, car, kotatsu, laptop, wifi, shower, fire, star, snowflake, mountain,
mug, sun, moon, toilet, dumbbell, parking), `steps` (2-4, src?), `quote` (src?, by?) and `end` (src?, lines? up to 3, mascot?, ending? `page`, `print`, `stamp`, `split` or `shade`: how the
closing picture is shown; left out, a new film gets the one seen least lately).
Eight more: `capacity` (value of `of` 1-12 slots fill with a drawn icon?, unit?, source?), `elevation` (value, unit?,
base?, from?, to?, source?: a line climbs to the height), `plan` (1-6 pins `{ja, en, x?, y?}` on a drawn site plan, a
numbered key under it), `myth` (myth and fact, each `{ja, en}`, src?: the myth struck through, the fact stamped), `type` (one
big phrase, up to 3 lines, src?), `report` (src: the picture full screen with the date it was shot and 朝 昼 夕 夜 from the
library; tod? and stamp? override them) `inout` (left and right, each `{ja, en, icon | src, items?}` with up to 3
short lines) `screen` (src: an app's screen, as wide as the words above it; a tall one moves up while it is read) and `draw` (a moving
drawing: `things`, a list of `{is, x, y}` with a size, a motion, a mood, a time and a path; `sky?`, `ground?`, `weather?`; every
name is in `shared/drawings.json`, and each page style finishes the picture its own way: cut paper, print dots, chalk). Their numbers are held to the cited facts like every other scene's.
With a `src`, a number, a quote, a big phrase, steps, a comparison or a myth stands on that clip or photo under a dark veil; without one it is on the style's page.
A whole explainer runs 15 to 60 seconds with 3 to 12 scenes.

**The look.** `"skin"` picks one of seven visual styles: `paper` (hand drawn on paper, the first one), `contour`
(topographic lines), `blueprint` (white lines on a blue grid), `chalk` (a slate board), `riso` (two-ink print),
`signboard` (a station sign) and `cutout` (torn paper on the script's accent colour). Each has its own colours, page,
type, line weight and the way a scene comes in, and treats the cover's title its own way. Leave `skin` out (or choose
**Auto** in the Storyboard's Look row) and the studio picks the style people have seen least in the explainers around
now, then keeps it for that explainer, so a new render looks the same and explainers posted the same weeks differ.

**The mix.** On top of the look, every new film gets its own typeface, title place, side, size, way for scenes and words to
come in, and progress mark. They are drawn with a seed made from the film's name, so the same film always gets the same mix.
The draw is not blind: a typeface has to suit the look, words keep off the busiest part of a picture, at most one choice is
loud, and a mix close to what your films around now already have is unlikely. In the **Mix** row, **Another mix** draws
again, **Choose parts** fixes one part and leaves the rest to the draw, and **Plain** switches it off. In a script:
`"mix": {"turn": 2}`, `{"turn": 2, "face": "kaisei", "side": "center"}`, `"auto"` or `"off"`. The table is `shared/mix.json`.
Picture films (**Start with a picture**) have a mix of their own: typeface, where the words stand, how things lean, the frame.
Cut-outs also get an **art style**: paper, comic, pixel art, woodblock or folded paper. Each has its own edges, movement and sounds, and a new film does not get the one of the two made before it, unless you choose it.
Films made before 31 December 2026, lessons, drawn films and finished films keep their look until you ask for a mix.

**Wording.** Every script is read for signs people notice in machine-written text: big empty words, a set-up before the point,
four sentences in a row that end alike, "not this but that" again and again, commas everywhere. The Storyboard shows each
line and what to do about it. **Say it like a person** asks your connected AI to write only those lines again; a new line
that loses a number or a name, or grows too long, is not offered (a name written only in kanji may slip through, so read
both lines), and nothing changes until you press **Use this**. A
script from an AI agent with such lines is sent back to the agent once. A sign is a reason to look again, not proof. If one
is right for your trade, switch it off in Settings (the same list as for reels).

**The sound.** The row under the look has three settings; a script can hold them too, and every one can be left out.

| Setting | In a script | What it does |
|---|---|---|
| Voice | `"voice": "off"` (the default), or `{ "kind": "computer", "id": "", "speed": 1 }`, and `"readings": { "0℃": "れい度" }` for words it says wrong (the screen keeps yours) | Reads each scene's main line aloud with the natural voice (once downloaded in **App videos › Voice**) or one Windows or macOS already has. Free, and nothing is sent. The music steps back while it speaks. A line too long for its scene is read a little faster; if it still does not fit, that scene stays silent and **Check** says so beforehand. |
| Music | `"music": "auto"` (the default), `"made"`, `"off"` or `{ "id": "<file name>" }` | A track from your audio library (CC0 or public domain only), or a piece written on your computer for this explainer. With no track in the library, `auto` writes one. |
| Sound effects | `"effects": "full"` (the default), `"soft"` or `"off"` | A sound at each change of scene that suits what the scene does, never the same one twice in a row. |

To add many at once, put the script files in one folder and use **Add a folder of scripts** on the page, or run
`python -m studio explainer add <folder> --queue http://127.0.0.1:4317`: each script that passes becomes a draft and
its render waits its turn, one at a time, on the cards and the status bar; the ones that do not pass are listed with
what to fix. `python -m studio explainer check <files>` checks without saving.

#### Facts, repeats and filler

**Facts.** A project can keep a fact registry: `<data>/facts.json` (the studio's own workspace keeps its in its overlay).
Each fact is one checked sentence with every number it allows and where it comes from:

```json
{ "facts": [ { "id": "cafe-seats", "topic": "property", "ja": "席は30。", "en": "30 seats.", "numbers": ["30"],
    "source": { "title": "Menu", "publisher": "Cafe Kumo", "url": "https://example.com/menu", "read": "2026-11-20", "short": "Cafe Kumo" },
    "expires": "2027-03-31", "note": "optional" } ] }
```

`topic` is `property`, `area`, `winter` or `camping`; `expires` is optional (after that day a script citing it does not
pass); `source.short` is optional (the words under a number on screen). A script cites facts with a top-level
`"facts": ["id", ...]` (for every scene) or a scene's own `"facts"`. **Check** then refuses an id the registry has not
got, an expired fact, and any number on screen (headline, English line, big number, values, labels, items, hours,
end lines, source line) that is not in the `numbers` of a fact the script or that scene cites. Numbers are compared
however they are written: full-width digits, commas, minus signs and dashes, `21:00` = `21時` = `9pm`, `12/8` = `12月8日`
= `8 Dec`. Not counted: kicker counters (`2 / 4`), links and handles, a "1" that reads "per" (`1日5台`), and a count
that matches the scene's own list (`3つ` over three items). A scene that shows a source line (cover, number, tally,
thermo, compare, bars) and has none written gets its first cited fact's short publisher and read date, and the YouTube
description ends with **出典 / Sources**: each cited fact's publisher and page, once each. `python -m studio explainer
facts` lists the registry and says what is wrong with it (`--check` only the problems). A script that cites no facts
at all still loads: its numbers are listed in one note instead of refused.

**Repeats.** Check compares the script with the other explainers made, approved, scheduled or posted in the last 30
days (not the ones sent back): a fact cited by 3 or more of them is a note ("used in 4 other explainers"), the same
on-screen line (8 characters or more; the link and name line aside) in 3 or more of them does not pass (a note for a
script with no facts), and the same first words as another explainer are a note. The counts are also in the check
result's `repeats`.

**Filler.** Stock phrases (魅力たっぷり, 絶景, 〜してみませんか, まるで…のよう, "nestled", "hidden gem", "whether you're … or
…" and others), an exclamation mark or an emoji on screen are notes: say the plain fact instead. The list is
`shared/spec.json` `slop` (`ja`, `en`: phrases, Latin ones as whole words; `patterns`: `{re, say}`); a project adds
its own in its brand overlay under the same key.

### An intro video for your app

**Make › App videos** makes one from the app's store page, its website, or your own screenshots and recordings. Nothing is posted: you get a file to upload yourself.

1. Paste the link and press **Use this app**, or drop the files and type the app's name.
2. Choose where the video will go: tall, wide or square. An App Store preview needs a screen recording.
3. Press **Make the video**.

The look, the music and the sound effects are made for that app. Beside the picture you can add a voice (your own or the computer's; **Compare voices** lets you hear them, and get more that sound like people), change the music and choose the length. **Try another style** makes a different one, and the video before it stays under **Earlier videos**. More: [App videos](product-kit.md).

### Photo posts: carousels from your photos

**Make › Photo posts › Make 10, all different** draws ten carousels (and a Story that shares each) from your photos, in
ten of 22 looks: seamless panorama, polaroids, film strip, magazine, photo dump, scrapbook, gallery, vertical poem, a
numbered guide, newspaper, bento grid, arch windows, neo-brutal, risograph zine, photo in the letters, travel tickets,
contact sheet (the roll, then the picks), aura, poster grid, "in numbers", phone widgets and a pixel game. It takes about a minute and a half.
Pick one look or one subject to make three of just that. The list says under each set when it went out and its views ("out 21 Nov · 44 views") or when it is booked, and the bar above names the next booked Story.

- **Crops keep the subject:** each photo gets a focal point (faces first, then what CLIP sees as the subject, then what
  stands out), and every frame centres it. Japanese lines break between phrases, never mid-word.
- **Which photos:** found by meaning for the subject (autumn, places to stay, views, work, food, night, winter), with no
  faces, no near-duplicates and no cluttered shelves. A subject your photos don't show is skipped, so a safari trip gets
  no "First snow". The best bright photo is the cover. Small people far away can still slip in: look before you post.
- **Check it the way people will see it:** the Instagram post (swipe it), the profile grid (only the middle 3:4 of slide 1
  shows), the Story, Facebook, Threads, X and Bluesky, each with its own caption and a length counted the network's way.
- **Post it as a Story:** **Schedule Story** books the set for the next free lunchtime (12:15, one photo Story a day;
  reels' Stories go at 19:00) and the studio sends it then; **Take back** cancels it. **Post now** sends it at once,
  after asking. Either way it is a short 9:16 video with the slides one after another, about 3 seconds each (the one the
  Story tab plays), sent to the Instagram account linked to your Facebook Page, once per set. A set whose slides show a
  face is not booked unless you say yes: a Story goes out to everyone. Bookings show on Posting as "Story (photo post)".
- **Post it on Facebook or Bluesky:** the Facebook and Bluesky tabs have **Schedule on …** and **Post now**. It goes out as
  one post with every slide and that tab's caption, each slide with a description for people who cannot see it, and the
  files go straight from your computer. A booking takes the next free lunchtime that is not beside one of your videos. After
  sending, the studio looks whether the post is there. Once per set and network, and a face needs your yes here too.
- **Its numbers are kept:** an hour after it goes out, then about every 6 hours and once more before it disappears, the
  studio reads the Story's views, reach, profile visits and how people moved through it; the Story tab shows them and
  they stay after the Story is gone. The Story tab also lists the looks so far, best first.
  From three measured Stories on, a look is drawn up to twice or half as often as the others; every look stays in the
  mix, and the Story tab says why this one was picked.
- **Or post it by hand:** **Approve and send to Drive** copies the slides in order, the Story and one caption file per
  network to the ready folder. Post them in the Instagram app and add music there (carousels with music can show in
  Reels). The studio does not post carousels to the Instagram feed.
- **All slides** shows the set side by side, with a download for each slide; the bin deletes the set. **Other sizes** there
  downloads the set for a site where you post by hand: **Xiaohongshu 3:4** (every slide, nothing cut off) and **Nap camp
  3:2** (the set's own photos without words, for a campsite's page).
- Words come from your brand: your name, handle and hashtags. The ranch workspace has its own subjects and true facts;
  any other project gets neutral words and never made-up numbers.

### A long video from a trip

For a trip, not a reel: 16:9 parts of about 5 to 10 minutes, made from the trip's own clips and photos.

![The Long videos page before the first plan: a whole trip, in 10-minute episodes, with the button Plan long videos and its price](img/long-videos.webp)

1. **Make a project for the trip.** Press the project name beside the logo, then **New project**. Add the footage, or pick an album with **Add from Google Photos**. Wait until the scan has finished.
2. **Open Make › Long videos.** The top says what your footage can become: videos, moving minutes, photos and days.
3. **Write the trip notes.** One row per day:
   - **Where were you?** goes on screen with the day and into the YouTube description. Leave it blank to show no place.
   - **Country** (for a series): the country that day was in, as on a map (Italy, Austria). The map pin follows the place by itself; pins are approximate park, gate and airport positions.
   - **What happened (your words)** (optional): "a birthday", "a first sighting". Chapter names may use it where the pictures show it.
   - **Names may mention personal moments**. Off: titles say only what is seen, unless you wrote what happened. On: they may also name a moment the pictures clearly show (a proposal, a birthday).
   - **Use private-looking pictures**. Off (the default): pictures that look private, such as a hospital bed or a passport, stay out of every video. On: they may be used like any other picture.
4. **Pick a plan.** The first option is a **series** (see the next task): parts of the same length, in the order the trip happened. Each option says how many parts, how long, and how much of the time moves. Films that are not a series sit under **More looks (separate films, not a series)**; each of those parts can have its own look (for example Field guide, Black and white, Slow safari, Road movie).
5. **Build.** Parts build one at a time, about 20 minutes each, with a cold open, a title, chapters by day, the clips' own sound and a quiet music bed. Each part gets a quality check, a title, a description with chapters, and a thumbnail. Building a part's music costs about $0.60, inside the AI limits.
   What a build does for you, so a part does not go out looking or sounding home-made:
   - **Blurry and shaky pictures stay out.** A picture under the trip's own sharpness floor is left out (a sharp animal against a soft background stays), and so is a clip too shaky to steady. The first time, run `python -m studio quality scan` (it measures every file once).
   - **Wind.** Each clip's sound is measured. A windy stretch with nobody speaking is turned right down, so the music carries it; with someone speaking, the wind is cut and the noise lowered; calm sound only loses its low rumble. The music dips for speech, not for every breeze.
   - **Music, always.** New AI music inside the limits, then music this part already paid for, then free CC0 tracks: the bed covers the whole film. A part that should have music and has none stops instead of going out silent. The description credits the music really used.
   - **Captions checked.** Every animal label, note and chapter title is checked against the very frame on screen, by the AI reviewer: what it does not see is dropped or renamed. The quality check says how many.
6. **Watch each part once.**
7. **Upload** (see the next task), or press **Copy title and description** and upload it yourself.

**The yardstick.** Under your videos, the page shows how much of the footage they use (clips, moving minutes, photos), and how many more videos the rest can make. **From what is left** makes new videos only from moments and photos no video uses yet. No moment of a clip is shown twice across videos.

From a terminal in the `py` folder:

```
python -m studio vlog plan --parts 4 --minutes 8 --name "My trip"
python -m studio vlog build 1
```

Each part's files are in `renders/vlogs/vlog-<n>/` in the project's data folder: `master.mp4`, `youtube.json` (title, tags, chapters), `description.txt` and `thumbnail.jpg`.

### A trip as a series

A series tells the trip in order, in parts of the same length. Each day of the trip is in exactly one part, and every
part has the same look (documentary).

1. **Set the length.** On **Make › Long videos**, step 2, type **Length of each episode** (5 to 15 minutes, 10 by
   default). The page shows how many episodes that makes ("≈ 4 episodes") and saves the length with the trip.
2. **Check the trip notes.** Places and countries draw the maps. Days are counted in the trip's own time: clips keep
   UTC and photos keep their camera's clock, so a camera set to another country's time is moved back to the trip's
   days (the trip notes' `tz` and `clocks`; `python -m studio vlog clocks` measures each camera's clock).
3. **Press Make this** on **A series in story order**. The studio picks the fewest parts the footage can fill honestly
   at that length, keeps the day something happened with the day before it, and never changes country in the middle
   of a part, except on the flight home.
4. **What each part holds:**
   - a cold open from its strongest moment (the day you noted something happened, if there is one);
   - from Part 2 on, "Previously": a few moments of the part before, with the route so far on a map;
   - the title over a map of the trip, with this part's leg drawing itself;
   - a place tag at each chapter: the day ("Day 4 of 10 · Wed 16 Sep"), the place, the country, or the border crossed
     ("Italy → Austria"), with a small map; a flight day shows the flight's arc;
   - the last 20 seconds: the next part's opening, its name and its leg. The right side is kept clear for YouTube's
     end screen. Part 4 points back to Part 1.
   - music in the mood of its place in the story; long clips may give two or three moments, each from its own stretch.
5. **Each built part says whether it kept to its length** ("on length (10 min)"). A part that came out long loses its
   weakest shots; a short one lets its best clips hold longer.

The YouTube description says where the part sits in the series ("Part 2 of 4"), has **Where and when** (day, date,
place, country) and chapters named by what they show. The links to the part before, the part after and the playlist
are added once the parts are on YouTube (below).

From a terminal in the `py` folder:

```
python -m studio vlog plan --series --target 10 --name "My trip"
python -m studio vlog plan --series --target 10 --name "My trip" --titles '["", "", "The River Crossing and a Birthday", ""]'
python -m studio vlog build 1
```

`--titles` sets your own episode titles, in order; an empty one is named from the pictures.

A day you noted a moment for (the **Moment** column, for example "A birthday by the river") ends on it: its own chapter, titled
in your words, from that day's pictures of people. The AI never renames it.

### Where you went, from Google Maps Timeline

Long videos › step 1 › **Bring in where you went**. The maps then draw the real road, the place tags say how long you
stayed ("2 nights"), and each episode's description lists the day's stops ("4 h 20 min drive · 212 km → River
Camp · 2 nights").

1. Export Timeline on your phone. **Android**: phone Settings › Location › Location services › Timeline › Export
   Timeline data. **iPhone**: Google Maps › your picture › Settings › Location & Privacy › Export Timeline data.
   Do it soon after a trip: Timeline deletes old days by itself (3 months unless you changed it).
2. Send the `.json` file to this computer and choose it on the card. Older Takeout files and GPX tracks work too.
3. Name the places you want named (each has a **See it in Google Maps** link; Google's file has no names) and untick
   any you would rather not show. **Save names and choices.**

What the studio keeps: this trip's days only. Home and work, raw GPS fixes and Wi-Fi scans are never kept, and the file
you chose is deleted after reading. Countries are worked out on this computer. Nothing is sent anywhere.
**Remove the Timeline** deletes all of it; your own trip notes stay. From a terminal: `python -m studio timeline import
--file Timeline.json`, `timeline show`, `timeline forget`.

### Upload long videos to YouTube

On **Make › Long videos**, the YouTube box uploads one part (**Upload to YouTube**) or every ready part (**Upload N ready parts**).

1. **Account**: the channel. "Shorts post here" marks the main one. **Connect another account** adds a channel (a2, a3, ...).
2. **Who can see them**:
   - **Private (only you)**
   - **Unlisted (anyone with the link)**
   - **Public**: on the channel and in search at once
   - **Go public on a schedule**: private until each part's time, then public. Pick the first one's time, then "every N days".
3. Press the upload button and confirm. Parts upload one after another. The link shows on each part when it is up.

The schedule's first time must be at least 20 minutes away. A part already on YouTube is not uploaded twice. Each Google app may upload 100 videos a day; the swap of Shorts uses at most 20 of them.

**A series** uploads the same way, best as **Private** first. Each part also gets its English captions (what people say
in the clips). A series uses the same folders as earlier plans: a video an earlier plan uploaded stays on YouTube as it
is, and its record is kept beside the new one (`uploaded-<id>.json`).

### Link a series on YouTube

Once every part is on YouTube, the box **Do in YouTube Studio** appears on **Make › Long videos**.

1. **Link the series.** Makes the playlist "<trip> · the series" with the parts in order, then puts the links to the
   part before, the part after and the playlist into every description. Only the parts this plan uploaded are changed.
   The playlist is as private as the most private part: unlisted parts give an unlisted playlist (a public one would show
   them to anyone).
2. **Post the pin comments** (once the parts are public or unlisted: YouTube allows no comments on private videos):
   "Part 2 of 4: … Next: Part 3, …".
3. Then, in YouTube Studio (no app can do these), tick each step when it is done:
   - **Playlist**: Settings › Ordering › Manual; then **Set as official series**, or Options › **Add show features** › Serial.
   - Each part's **End screen**: a video (the next part; Part 4: Part 1), the playlist and Subscribe, placed on the faint frames.
   - **Pin the comment** on each part.
   - **Shorts**: in each Short about a part, set **Related video** to that part.
   - **Make it public**: Part 1 first and the rest every 2 to 3 days, or all at once.

From a terminal: `python -m studio youtube link-series --account main` (add `--dry-run` to see the descriptions first)
and `python -m studio youtube series-comments --account main`.

### Several YouTube accounts in one project

**Settings › General › YouTube: Google account and app**:

- **Connect YouTube** connects the main channel. Shorts post there.
- **Connect another account** adds more channels (a2, a3, ...). They are listed under **Other YouTube accounts**, each with **Disconnect**.
- **Use this Google app in every project** shares this project's Google app. Other projects (a trip, a second brand) can then connect their own channels without making a Google app.

### Work on two projects at once

Start a second studio pinned to the other project, on another port. It opens that project whatever the main studio has open, and never switches.

```
STUDIO_PROJECT=my-trip STUDIO_PORT=4318 STUDIO_QUIET=1 npm run review
```

Then open http://127.0.0.1:4318. With `STUDIO_QUIET=1` it does not post, book, check or make draft reels by itself (footage you add there is still catalogued); the main studio still sends due posts for every project. The chat under **?** answers questions there; settings are changed in the main studio. Connect YouTube in the main studio (port 4317).

### Know what is going out

The bell in the top bar shows the next post and counts down. Open it for the next five posts (by headline) and what happened; its dot counts posts that went out since you last looked. Problems are not counted here: they are in **What needs you**, and the bell's panel links to them. Allow desktop notifications there to hear about a post that goes live or fails while the studio tab is in the background.

### Hear about problems away from the computer

**Settings › General › Everyday › Alerts** tells your phone, or another program, when something needs you. It is off
until you give it an address.

On your phone:

1. Install the free **ntfy** app (Android or iPhone).
2. In the studio press **Set up**, then **Make a name**. The name is copied, and only somebody who knows it can read your alerts.
3. In the app add a topic with that name. In the studio press **Save**, then **Send a test**.

For Zapier, Make, n8n, Slack or your own program, choose **A webhook** and paste its address. [What it receives](integrations.md#alerts).

- **What you hear about**, each with its own switch: a post failed, a post was missed, a sign-in is ending, a reel waits
  for your yes or no, and once a week what to film.
- Each thing is told once. Several at the same time come as one message. What went on before you switched it on is not sent.
- A message holds what happened, the reel's name, the network and the project's name. No keys, sign-ins, e-mail addresses or folders.
- This computer must be on, and it covers the project that is open. If it was off, you hear about it when it is on again.
- If a message cannot be delivered, posting goes on; the row says why, and the studio tries again later.

### Switch, keep, share or merge a project

Press the project name beside the logo. **Projects** shows one row for each project, with the apps in it, how many posts are booked and when the next one goes out. Press a row to open that project. Posts the studio sends itself go out whichever project is open; new bookings and checks wait until you open the project again.

The dots at the end of a row show what you can do with that project, whether it is open or not:

- **Save as a file**: one file with its reel plans, words, explainers, and apps with their videos. Footage, finished reels, sign-ins and keys are not in it.
- **Invite someone**: that file, and a message to send with it. They get their own copy; later changes are not shared.
- **Back up now**: a backup you can put back (see *Backups, and putting one back*).
- **Settings › General › Your files** shows where all of it lies, opens each folder, says what leaves the computer, and lists the steps to remove Lazycow.
- **Merge into another**: copies everything in it into the project you choose. Nothing there is replaced, and the first project stays as it is. Accounts, bookings and finished reels do not move.
- **Name, colour and footage folder**: change them there.
- **Take off the list** hides a project you do not need; its files stay.

**Import a project file**, at the bottom, makes a new project from a file someone sent you.

**Move an app to its own project.** On the app's page (Make › App videos), press **Move or copy**, choose a project or **a new project of its own**, then **Move** or **Copy**. Its pictures, videos and explainers go with it.

### Never use a clip again

Click the clip, then **Never auto-pick** in its Properties. You can still add it by hand.

### Someone is on camera

The card says **needs consent**. If the person agreed, press **Consent OK**. To hide faces instead, turn on **Blur faces** in Properties, then press **Save & render**. The studio never blurs faces by itself.

### Post one reel now, by hand

Open the reel, then **Exports**, then the network. Press **Copy text** and **Download**, and post it in the app. Back in the studio, press **Mark posted** and paste the link.

### Instagram

With Facebook connected and its Instagram permissions allowed (**Settings › Accounts › Facebook**, see above), the studio posts reels to Instagram itself: as trial reels first while **Post Instagram reels as trial reels first** is on, and an Instagram Story beside each reel booked on YouTube. Its numbers (plays, reach, likes, comments, shares, saves and average watch time) are read into **Results** like Facebook's; allow *instagram_manage_insights* when you connect.

Booking a reel as an Instagram Story has one more tick, off at first: **Three parts: cover, reel, last picture**. The reel's cover stands for 2.5 seconds, then the reel plays, then its last picture stays for 3. The three go out as one video, so they stay in order. A Story holds 60 seconds, so the reel may be 54 at most.

Without those permissions the studio does not post to Instagram. Approved reels appear in the ready folder (`STUDIO_READY`, by default `<data>\ready`) under `<date>_<reel>\`: each video once, the text and cover for Instagram in its folder `instagram`, and a `README.txt` that says which video is for which network. Point `STUDIO_READY` at a shared Drive folder if someone else posts them, and type their numbers in **Results** (or import a CSV).

**A send that fails for a passing reason is tried again.** When the studio sends a post itself (Instagram reels and Stories, Bluesky, a Facebook post due now) and it fails on a dropped connection, a network error or an upload that did not finish, the post waits and is sent again 5 minutes later, then 10 minutes after that. The posting log says *retry 1/2 after …* meanwhile. After the third failure, or for a post more than an hour late, it stays **failed** with the reason and *(tried 3 times)*. A clear refusal (a missing permission, a sign-in that ran out, the network's rules or rate limit, a missing file) is never tried again: fix what it says and book it again.

### Add new footage

**Footage › Add footage** starts with one drop zone:

- Drag photos and videos onto it (or press **Choose files**), up to 8 GB each. They land in the studio inbox and are catalogued about 20 s after the last one.
- Or press **Choose a folder**: a folder the studio keeps watching. In the folder picker, type or paste a path (quotes from Windows' **Copy as path** are fine, `~` is your home folder) and press **Open**; the studio checks that it exists and is a folder. **Show hidden folders** also lists folders whose name starts with a dot and ones the system hides, such as AppData. Before a folder is added, the studio shows what is in it. It asks **Placed by GPS** or **Shot here** only when the project has a home place; without one, every photo and video in the folder is used.

**Other ways** (folded; the page remembers whether you opened it) holds the rest, one colour for each kind, and the map of where footage comes from (its title folds it on its own: open on a wide screen, folded on a phone until you open it, and remembered):

- **Cloud**: **Google Drive folder** (a Drive folder synced by Drive for desktop) or **Add from Google Photos** (pick the items).
- **Phones and other people**: the drop box (a QR code for phones on this Wi-Fi) or your Google Form.

A way this project already uses (Google Photos connected or a Drive folder added; the drop box opened or a form saved) stays above the fold. Or put files in a dated folder inside your footage folder (`2026\20261123_winter-open\`). The studio finds them within 30 minutes. Adding from a link (a shared video URL) is not built yet.

While the studio is away (restarting, or not answering), Footage shows **…** in place of its counts until they come back.

Short takes work best: 5 to 15 seconds, one subject each, with a still second at the start and end. Why, and the rest of the camera settings: [Filming guide](filming-guide.md).

### A Short a day from a camera

For a camera that films a garden, a bay or a street all day. It works with short clips, one long film, or a picture every few minutes.

1. **Footage › Add footage › Add a camera's folder**. Choose the folder the camera saves to, then **Use this folder**.
2. Tick **Every day**. It is off until you do. **Make one now** shows you the first one at once.
3. Each day at the hour under **Look at** (20:00 to begin with), the studio picks the stretch with the most light and movement and makes one upright time-lapse of it, 24 seconds long, with the date, a line of your approved words and music.
4. It waits in **Review**. Nothing goes out without your **Approve**.

**Many days in one film.** Press **Many days** on the camera's row. The strip shows which days are in the folder. Choose the first and last day and press **Make the film**: it takes a moment of each day, as near the same hour as your files allow, and joins them in order. The last day stays a little longer.

- Four days are enough, and short clips will do. From a long folder it takes two days for each second (48 in 24 seconds), spread evenly.
- One photo a day works too: a plant, a building site, a tree.
- **Show the date** lets the date run along at the top. Switch it off when your camera writes its own.
- Days that were too dark or too blurred are left out, and the message says which.

The settings of each camera: which part of the picture to use, the length, the words, only some file names, and **Blur faces**. A day that was too dark, too bright or without movement makes nothing, and the card says why. **Remove** forgets the folder; its films and reels stay.

### Quality check, colour match and steadying

Every render is checked when it finishes, at 9:16, 4:5 and 16:9. The result is in the render's `manifest.json` as `qa` (one entry per aspect). A check marked **bad** only flags the reel for you; nothing is blocked or deleted.

| Check | Passes when | Level when it misses |
|---|---|---|
| `format` | size, H.264, 30 fps, AAC 48 kHz match the aspect | bad |
| `loudness` | within ±1.5 LU of −14 LUFS | warn up to ±3 LU, then bad |
| `peak` | true peak at or below −1 dBTP | warn up to 0 dBTP, then bad |
| `black` | no black run over 0.4 s (the last 1.5 s, the end card's fade, is not counted) | bad |
| `freeze` | no still run over 2.5 s | warn only: photo shots are still on purpose |
| `silence` | the reel is not silent | bad when music was chosen, else warn |

Two project settings change how shots are graded (both are plain fields in the project file):

- `colorMatch` (default `true`): before grading, each shot's colour cast is measured and pulled half way toward the reel's middle value, so cuts between cameras do not jump in colour. No colour channel changes by more than 8 %, and brightness by no more than 6 %. Night shots and 360 shots are left as they are. `false` grades exactly as before.
- `stabilize`: `"auto"` (default) steadies a handheld clip when its measured shake is clearly visible; `"on"` steadies every handheld clip; `"off"` never. Drone (DJI), 360, photo and AI clips are never steadied. Steadying zooms in slightly so no edge shows.

How a new reel moves is a plain field in the project file too:

- `pushes`: `"few"` in every reel planned since 1 January 2027. At most one shot in three pushes in slowly, and only where the picture itself stands still; a punch-in, a 360 move or a travelling photo counts as that one. A reel without the field keeps a push on every shot, so an older reel looks the same when it is made again. The lines on screen come in on a note of the music when one lies close to their cut; the headline is always there from the first frame.
- `ambience`: `true` in every reel planned since 1 January 2027. One quiet, even stretch of the clips' own sound goes on under the whole reel, so the sound falls away and jumps less at a cut. Nothing is added when no clip has one worth hearing: silence, wind and sound that swings between loud and quiet are passed over, and so is a clip whose own sound is left out. It goes by level and cannot tell talking from other sound, so listen before you approve. **Place sound** in the editor's sound panel switches it, for older reels too. The loudness target and the peak limit of the finished reel stay the same.

Each shot in `manifest.json` records what was done: `shots[].color` (measured values, the target, the gains) and `shots[].stab` (the measured shake, the threshold, and whether it was steadied, with the reason).

### Backups, and putting one back

The studio copies its own records once a day while it is on: bookings, results, reel plans, words and settings. It keeps
the newest seven copies of each project. Footage, finished videos, keys and sign-ins are not in a copy.

**Settings › General › Everyday › Backups** says when the last copy was made, and has **Back up now**. The copies
are made beside the studio's data, so a dead disk would take both. Type a folder on another disk, or one that a cloud
drive copies, and press **Save**. If a copy fails, **What needs you** says so.

**To put one back, press its day** under Backups, then **Put back**. The studio restarts and is back in about a minute, with
everything as it was in that copy. Posts that went out since stay counted. **Undo** beside it goes back.

If the studio notices that its catalog or one of your lists (themes, words, networks) is damaged, or that all your posts are
gone, it says so under **What needs you**, and keeps the damaged file beside the new one.

On a new computer, or when the studio does not start, use a command:

1. Close the studio. The command refuses to run while it is open.
2. Open a terminal in the studio's folder and run `npm run backup -- restore "<the zip>"`. If you installed with **Start
   Lazycow** on Windows, run `"%LOCALAPPDATA%\Lazycow\node\node.exe" scripts\backup.mjs restore "<the zip>"` in a Command
   Prompt instead.
3. Start the studio again. On a new computer, connect your accounts, short links and website visits again, because
   sign-ins and keys are not in the copy.

The copy goes back into the project it was made from, whichever one is open. On a new computer, make that project in the
studio first, then add `--project` and its id (the command lists them). Either everything is put back or nothing is.

What was there before is kept in a zip named `before-restore-…`, in the same folder. `npm run backup -- status`
lists the copies of the main project.

## When something goes wrong

![Today › History: every job of the last day, one lane per kind, coloured by result; a bar opens its log lines](img/pages/log.gif)

First look at **What needs you** under the top bar. It is the one list of everything that needs you, and it stays until
each thing is fixed, even if the page was closed when it happened. The **red or amber button** next to the bell counts the
problems in that same list (stopped ones and ones worth a look; its tooltip says how many of each) and opens it at them.
The bell itself is news only: what went out, what was booked, the next posts. Its dot counts posts that went out; when
there are problems, its panel starts with a link to them.

**All N** opens the list over the page (it closes when you scroll on, change page, press Esc or click outside). A row of
filters on top: **All**, **Stopped**, **Worth a look**, **To do**. Below them five groups: **Sign-ins**, **Posting**,
**Making**, **Numbers** and **Ideas**. Each line has one fix button; a second link opens the network itself where that
helps, and × dismisses what may be dismissed.

| Colour | Means | For example |
|:--|:--|:--|
| Red | Broken: something will not happen until you fix it | a booked reel that is not approved; a post that did not go out, or was not seen live hours after its time; a sign-in that has ended, ends within a day, or ends within 3 days with posts booked after it; a job that stopped with an error |
| Amber | It will become a problem, or works worse than it could | a sign-in (Bluesky's lasts about two weeks) that ends within two weeks with posts booked after it; a network nobody sees (by the rule Plan posts uses, on the account in use now: it says booking there is paused); a network booked through your Chrome that nobody has checked is signed in (LINE, Pinterest: press **Open … in my Chrome**, then **I'm signed in**); reading the view numbers that did not finish (in **Numbers**: nothing you made or booked is affected; see the log, and keep Chrome open with the helper linked); long videos that repeat days or vary a lot in length |

Each one has a **Fix** button that opens the right page, and some have a second one that opens the network itself
(**Look on Google Maps**, **Open TikTok Studio**). On **Posting**, the panel under the schedule has **Book again**,
**It is out** and **Set aside** for a post that was not seen. Problems about the future (a sign-in, red or amber) cannot
be dismissed, only fixed; the strip's × hides it until something new goes wrong (the button stays), and it moves out
of the way while you scroll.

<details>
<summary><b>The page says "the studio is not answering"</b></summary>

The server stopped, or a browser extension blocked a request. The page first asks the studio's health address and says which request was blocked.

- If the server stopped, run `npm run review` in the studio folder.
- If an ad blocker blocked a request, allow `127.0.0.1` in it.

Renders that were waiting need **Save & render** again.

</details>

<details>
<summary><b>An amber bar asks to restart the studio</b></summary>

The studio's code changed on disk. Press **Restart the studio**. During a long job the restart waits for a safe point (a long video restarts between two parts and carries on). Nothing is lost.

</details>

<details>
<summary><b>A sign-in ran out</b></summary>

**Settings › Accounts** shows which one.

| Network | What to do |
|:--|:--|
| YouTube | **Connect YouTube** again |
| Facebook | **Connect with Facebook** again (the sign-in lasts about 60 days). If your Meta app is published (Live), use **Other way** and paste a token from Graph API Explorer: the sign-in window works only for an app in development |
| Bluesky | **Sign in with Bluesky** again (it lasts about two weeks) |
| TikTok, Google Maps, LINE, LinkedIn, Pinterest (when your Chrome posts them) | Open the site in your normal Chrome and sign in |

</details>

<details>
<summary><b>A post is red, or is under "Needs a look"</b></summary>

Open it to read why. The cause is usually a sign-in (above) or the computer being off.

- **Book again** books it again.
- **It is out** says the post is there after all.
- **Set aside** keeps it as history.

Posts that came due while the computer was off go out when the studio starts, if they are up to 2 hours late.

</details>

<details>
<summary><b>A YouTube upload failed</b></summary>

Read the message on the post or the part.

- "Quota" or "limit": YouTube's daily allowance is used up. It resets at midnight Pacific time. Each Google app may upload 100 videos a day.
- A sign-in error: connect that account again in **Settings › General › YouTube: Google account and app**.
- A long video "already on YouTube": the part was uploaded before. The link shows on the part.

</details>

<details>
<summary><b>TikTok, Google Maps, LINE or LinkedIn did not book</b></summary>

These go through the Chrome link. Check **Settings › General › Chrome link** says "Linked to your Chrome". If a small Chrome window titled "Welcome" is open, press **Allow & select** in it, and keep that window open. To skip that click for good, save the Chrome link key there once. More in [helper.md](helper.md).

</details>

<details>
<summary><b>A re-cut stays "re-cutting" for a long time</b></summary>

A re-cut renders one reel at a time, a few minutes each. If its run stopped (the studio closed, the computer slept), it counts as interrupted after 45 minutes. Press **Re-cut** again.

</details>

<details>
<summary><b>Research says "Add your Firecrawl key"</b></summary>

Paste your Firecrawl key in **Settings › AI**. Research reads the web through Firecrawl.

</details>

<details>
<summary><b>The second studio will not switch project</b></summary>

A studio started with `STUDIO_PROJECT` shows only that project. Press **Open** on another project, and the main studio opens it and this window goes there. If the main studio is not running, start it first.

</details>

### Who posts on each network

**Settings › Accounts**, press a network, **Who posts it**. On TikTok, LinkedIn, Pinterest, Google Maps and LINE you choose between **You post it** (the studio keeps the file and the words ready and reminds you) and **Your Chrome posts it**, which fills in the site's own scheduler in your signed-in Chrome. Those sites' terms forbid scripts, so it is off on a new install and on only at your own risk; the panel quotes each site's rule. X never goes through Chrome: its rules name permanent suspension for scripting its website. You post there yourself, or [connect X's paid service](integrations.md#x) and the studio does it. On LINE, enter the friend count there too: a message to all friends uses one of the month's messages per friend (200 free a month in Japan), and the studio books only what fits. More: [How each network is posted](network-rules.md).

### Words over the wrong picture

When the AI review of a reel finds words that do not fit the picture at that moment, **Approve** stops at that reel in Review and says where ("at 0:10", the line, why). **Re-cut in Versions** makes a version with a clip that fits; **I checked the words: approve** approves it once you have watched it. The **A** key never presses that second button for you.

## What the studio will not do

- Post a reel nobody approved.
- Make a new version live without a person's press.
- Post to Instagram without the Instagram permissions on your Facebook connection, or to a network switched off in Settings.
- Write new claims about your place or business. Every line comes from your approved words.
- Change or delete your original footage.
- Spend money on AI over the limits in **Settings › AI**.

## Words used in the studio

| Word | Meaning |
|:--|:--|
| Reel | One short vertical video |
| Theme | The story of a reel: its headline and the kind of shots it needs |
| Look | How one shot becomes the next (whip, glitch, film …) |
| Style | A reel's type pairing, colours, how its words arrive, its end card, and its colour grade |
| Approve | Your yes. Only approved reels are posted. |

### What each count counts

The same word can sit on different counts (30 Nov 2026: an outside review found 2,731, 2,185, 1,732 and 1,089 for "the library"). Each page names its count; this is what they mean.

| Count | Where | What it counts |
|:--|:--|:--|
| Files in the library | Footage › Library, Settings | Every photo and video the studio has catalogued, from every folder, at any place |
| Files filmed here | Footage header, What to film | The library files whose place (GPS, or a folder marked as this place) is your place; only these make reels |
| Usable videos | Footage health | Files filmed here that are videos, long enough, not vetoed and not junk |
| Clips | Make reels, reel cards | Pieces of video the picker can use, after cuts; one file can give several |
| Reels and videos | Reels header | Every reel, slow-shots reel, explainer and long video of the project; photo posts are counted on their own |
| Reels made | Workflow | Reels with a finished render, set aside or not; drafts not yet rendered are not counted |
| Approved | Reels chips, Workflow | Reels a person approved; the chip counts those still waiting to be booked, Workflow counts every one ever approved |
| Networks in use | Settings, Accounts | The networks switched on in Settings › Accounts: the ones under Ready and Needs a setup together. Stories belong to their network and are not counted again |
| Networks ready | Settings › Overview, Accounts | The networks in use with nothing left to do: the studio or your Chrome can post there, or you post by hand and the upload page is known. The same number as **Ready** on Accounts |
| Keys saved | Settings › Overview, General | AI service keys saved on this computer, with those of services you added yourself. General also says out of how many |
| Networks with a way out | Accounts map | The switched-on networks the studio can post to or reminds you about |
| Networks in Results | Learn › Where | Networks with at least one post in the window, including ones switched off since |
| AI tools on reels so far | Spending limit | Money spent on AI tools used on reels (what the limit stops) |
| Every paid AI call this month | Workflow, status bar | Every paid AI call this calendar month: reviews, words, moving photos, music |
| Headlines in use | Words | Headlines that at least one reel carries; "approved" counts the approved lines in the word bank, used or not |
| Booked / scheduled | The network has it and will publish it at the time |
| Queued | The studio itself will post it at the time (Bluesky), so leave the computer on |
| Version | Another cut of the same reel. The live one posts; a new one waits for your choice. |
| Swap | Replacing an older booking with the newest approved render, at the same time slot |
| Long video | A 16:9 YouTube video from a trip, in parts with chapters |
| Main / a2, a3 | A project's YouTube channels: main gets the Shorts, the others are extra channels |
| House reel | One of four fixed reels (view, fire, field, winter) that you review one by one (the original ranch workspace only) |
| Word bank | Every approved headline and line (Make › Words) |
| On top / layer | A second picture over the main shots: a cutaway or an inset |
