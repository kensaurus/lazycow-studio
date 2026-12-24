# App videos

Make an intro video for your app on your own computer: for Google Play and YouTube (16:9), for Reels, Shorts and TikTok (9:16), for feeds (1:1), or an App Store preview. It uses no AI unless you choose a voice of an AI service, and posts nothing. You get a file to upload yourself.

## Make one

1. In the studio, open **Make › Another kind of video › App video** (`#/product`).
2. Paste your app's link and press **Use this app**. The link can be:
   - its **App Store or Google Play page**: the studio reads the name, icon and pictures.
   - its **website**: when the site links to one app in a store, the studio reads that store page. Otherwise it opens the site once, at phone size, and takes up to seven pictures of it. A page that only asks you to sign in is refused, and the studio says why.
3. Choose where the video will go and press **Make the video**.

**No public page?** Drop screenshots, screen recordings and the app's icon on the same page and type the app's name. An exactly square picture of up to 1024 px is taken as the icon. The first 30 seconds of a recording are used.

**Change the words** under **Pictures and words**. On Windows the studio reads the words on store pictures by itself. On a Mac or Linux it cannot, so type a short line for each picture.

**App Store previews need a screen recording.** Apple allows only video captured in the app ([App Review Guideline 2.3.4](https://developer.apple.com/app-store/review/guidelines/#2.3.4)). The pictures on a store page are finished artwork, and pictures of a website are not the app. On an iPhone, record with Control Centre › Screen Recording, then press **Add recordings or screenshots**. Plain screenshots work too, but Apple may refuse a preview made from stills, and the studio says so.

Only use a link to an app that is yours, or whose pictures you may use.

## Look, sound and length

This part is for every format except the App Store previews, which show only the app itself.

**Each app gets its own look.** The studio measures the colours in the app's pictures and reads its words. From these it picks the lettering, colours, background, cuts, music, one of eight openings and one of four endings. In one opening, pieces of the app fly past; in another, headlines spin like a slot machine. It stays away from what your other apps' videos used. If you change nothing, making the video again gives the same video.

**Try another style** makes the next idea: a new look, new cuts and new music.

| Setting | What you can choose |
|---|---|
| Voice | **None** (the default). **Computer voice**: press **Compare voices**, and every voice reads a line of your own video; tick the one you like. Free, on your computer, nothing is sent: [AivisSpeech](https://github.com/Aivis-Project/AivisSpeech-Engine) (Japanese, 2.1 GB, also with the voices you add in AivisSpeech), [Irodori](https://huggingface.co/sakasegawa/Irodori-TTS-v5-Small-PDD-4step-GGUF) (Japanese, 1.8 GB, faster with a graphics card), [Phonon](https://huggingface.co/gradium/phonon-31m-en) (English, 75 MB), Supertonic (31 languages) and the voices Windows or macOS has. With an OpenRouter key also Google Gemini and ElevenLabs: the window shows the price, a line is paid once, and your spending limits hold. Say in your post that a natural voice is made by a computer. **My own voice**: record each line on the page, up to 20 seconds each. A line without a recording has no voice. |
| Music | **Made for this video** (the default): written on your computer, on the beat of the cuts, with nothing to pay or credit. You can pick its mood. Or a track from your music library, or **No music**. |
| Sound effects | **On**, **Soft** or **Off** |
| Length | **Short, about 15 s** (up to about 18 s with a voice). **Longer, about 30 s**: as many pictures as fit in about 34 s; the page names any that are left out. |

**Earlier videos.** When you make a video again, or change its words or pictures, the one before moves to **Earlier videos**. The studio keeps the last five for each app and format. Press one to compare it, download it or delete it.

**Send to Mushi (optional).** If the app has a project in [Mushi Mushi](https://kensaur.us/mushi-mushi/), your team can watch its videos there. On the App videos page, press **Connect Mushi**, then **Approve in Mushi**. Mushi shows the same code as the studio: press **Approve Lazycow** there. The studio then lists your apps, each with the Mushi project it seems to be. Correct them if needed and press **Connect**: all of them are connected at once, and the videos you already have can go along. After that, each new video of a connected app is sent by itself until you untick **Send new videos by themselves**. So is each explainer that shows the app's pictures. To let the team choose the voice, press **Compare in Mushi** in **Compare voices**: one line of the video in every voice that is here goes to Mushi, and the voice picked there reads the next video. If the key is removed in Mushi, press **Connect Mushi** again. Nothing is sent before you connect. An app's releases are connected together. Mushi gives each app a key for its videos only, and the approval itself ends after ten minutes. With an older Mushi, connect one app at a time: in Mushi, open the project's **App videos**, press **Connect Lazycow**, copy the code, and paste it under **Use a code instead**. If you deleted a video in Mushi, **Send again** puts it back. The code holds a key, so do not share it. The studio keeps the key encrypted on Windows and in the system's key store on a Mac or Linux; on Linux without one, in a file only your user can read. **Disconnect** removes it from this computer; to end the key itself, revoke "Lazycow videos" in Mushi.

## Stories

The intro shows an app. A **story** explains it: what a person presses, and what comes of it. An app can have up to eight.

1. On **Make › App videos**, press **New video** above the picture. It starts as a tour of your pictures.
2. Open **Scenes**. Pick a scene, then choose **Show**, **Press** or **Type**.
3. For a press, click the picture where the app is pressed. Then choose the picture that comes after it, and click where the result is.
4. Write 2 to 5 words for the screen, and one short sentence for the voice. The voice sets how long a scene lasts, and its words also show as subtitles.
5. Press **Make the video**.

| Kind | Length | What it does |
|---|---|---|
| Teaser | about 15 s | One promise |
| Feature | about 25 to 45 s | One thing the app does, step by step |
| Tour | about 60 to 90 s | The main things, one scene each |

A press always needs the real screen that comes after it, so a video cannot show something the app does not do. Typed words are the letters of the next picture.

**More kinds of scene** (from an agent or the API, for now):

| Field | What it does |
|---|---|
| `lift` | The part of a screen that comes off it, large enough to read on a small phone |
| `as`: `pile`, `wall`, `storm` with `pics` | Two to eight pictures at once: prints on a table, a wall, or flying past |
| `as`: `roll` with `others` | Short lines run past and stop on your words |
| `end.words` | The line under the app's name at the end |

In a wide video, the phone crosses to the other side with each scene, and the colour behind it changes.

**For Google Play.** Use the format `play-promo--<story id>`. The end then shows no button, price or store name, and the studio warns when the words ask people to download, or when the video is over 30 seconds: Google plays the first 30 by itself, without sound. The banner that covers the video (1024 x 500) is made in the same look:

```bash
echo '{"name":"quiet-notes","words":"Notes that stay quiet","pieces":[{"pic":"home","at":{"x":0,"y":0.1,"w":1,"h":0.3}},{"pic":"note"}]}' | python -m studio.product banner
```

It takes two to four parts of your pictures. The words leave the middle free, where Google puts its play button.

**How names are said.** A Japanese voice reads names in Latin letters badly. Under **Voice**, write such a name in kana (`Solo App`: `ソロアップ`). The words on the screen stay as they are. Common words, such as PDF and e-Tax, are already known ([shared/readings.json](../shared/readings.json)).

For agents: MCP `app_stories` reads and writes them, and `make_product_video` with `story` renders one. In the API, `POST /api/product/kit` takes `stories`, and a story's video has the format `social-9x16--<story id>` wherever a preset is named.

## Other ways to make one

- **From an agent (MCP):** `make_product_video({ link, preset })`, or `files` with `app`, or `kitUrl`. With only `name`, it makes a video of an app that is already in the studio. It returns a video id such as `pv-quiet-notes--social-9x16`.
  - `film` changes the look and sound (below), for example `film: { take: "next" }`.
  - Follow it with `job_status`. When it is done, the result holds the file's path and its link.
  - `connect_mushi({ step })` connects every app to its Mushi project: `start`, a person approves in Mushi, `check`, `connect`.
  - `send_video_to_mushi({ name, preset })`, or `explainer` instead of `preset`, sends a finished video to the app's Mushi project. With `voices: true` it sends the voices to compare instead.
  - `ai_estimate` (tools `["review"]`) and `ai_review` take the same id. They let the studio's AI reviewer watch the result, priced first and inside your AI limits. This is optional.
  - See [mcp.md](mcp.md).
- **From another tool:** open `http://127.0.0.1:4317/#/product?link=<your store link>` or `?kit=<a kit's link>&preset=social-9x16`. The box is filled in; the person presses the button.
- **Over HTTP:**
  1. `POST /api/product/kits {kitUrl}` adds the app from its link, or a release kit.
  2. `GET /api/product/plan?name=&preset=` shows the timeline without rendering. `film=` (as JSON) tries other settings and saves nothing.
  3. `POST /api/product/render {name, preset, film}` queues the render.
  4. `GET /api/product/file?name=&kind=video&preset=` fetches the file. `kind=version&version=` fetches an earlier one.
  - See [openapi.yaml](openapi.yaml) › Product videos.

`film` names only what to change; the rest stays as it was. The App Store presets do not use it.

| Field | Values |
|---|---|
| `take` | `"next"` for another style, or a take's number. An old number draws again and may not give the same video; the earlier video itself is kept. |
| `length` | `short`, `full` |
| `music`, `musicVolume` | `auto`, `off`, or the file name of a track in the audio library; 0.1-1 |
| `effects` | `full`, `soft`, `off` |
| `voice` | `{kind: off, computer or own, id, speed: 0.6-1.6, volume: 0.2-1.5}` |
| `look` | Parts to keep between styles: `type`, `words`, `pattern`, `texture`, `opening`, `ending`, `song`. The names to use are in the kit's `filmChoices`; `auto` lets a part go. |

A product video waits in the same render queue as reels, one render at a time.

## The release kit

For a video of what changed in a release, a tool can hand over a **release kit**: a folder with screenshots of each screen before and after, a few short screen recordings, the changelog lines, and the brand's colours, font and logo. [Mushi Mushi](https://kensaur.us/mushi-mushi/) exports one per release (`export_release_kit`). You can also make the folder by hand, then paste its path or link in the same box.

`manifest.json` follows [product-kit.schema.json](product-kit.schema.json). The same contract as a TypeScript type is [src/release-kit.ts](../src/release-kit.ts), which you can copy into the exporting side. The schema's `examples` entry is a complete kit.

```json
{
  "schema": "lazycow.release-kit",
  "version": 1,
  "app": { "name": "Quiet Notes", "tagline": "Notes that stay out of your way", "stores": ["app-store", "google-play"] },
  "release": { "version": "1.4.0" },
  "brand": { "colors": { "background": "#0f1115", "text": "#f4f5f7", "primary": "#5b8cff", "accent": "#7cf0c5" },
             "font": { "family": "DM Sans" }, "logo": { "url": "logo.png" }, "cta": "Try Quiet Notes" },
  "screens": [
    { "id": "home", "surface": "Home", "viewport": { "width": 393, "height": 852, "device": "phone", "platform": "ios" },
      "before": { "url": "home-before.png" }, "after": { "url": "home-after.png" } }
  ],
  "recordings": [
    { "id": "search-flow", "surface": "Search", "viewport": { "width": 393, "height": 852 }, "file": { "url": "search.mp4" } }
  ],
  "changelog": [{ "text": "A calmer home screen", "surface": "Home" }, "Search finds notes in under a second"]
}
```

| Field | Rules |
|---|---|
| `schema`, `version` | Must be `lazycow.release-kit`, version `1`. Unknown fields are ignored; another version is refused. |
| Screens | At most 24. Each has an `id` (lowercase, digits, dashes) and a `viewport` (size; `device` phone, tablet or desktop; `platform` ios, android or web) and an `after` picture. A screen marked android or web is never used in an App Store preview. `before`, `caption` and `focus` are optional. |
| Recordings | At most 8, each up to 120 s and 250 MB. Their sound is dropped. |
| Pictures | PNG, JPEG or WebP, at most 25 MB and 12000 px a side. A long page capture scrolls inside the device. |
| Logo | PNG, JPEG or WebP. No SVG. |
| Font | A file (woff2, woff, ttf, otf, at most 8 MB), which is used for the headlines; or the name of a face the studio already has (below). |
| Colours | `#rrggbb`. `background`, `primary` and `accent` lead; the video adds colours from the app's own pictures. Text is always in a colour that reads on its background (4.5:1). `text` is used in App Store previews. |
| Captions | A screen's own `caption` comes first. Otherwise the changelog line for its `surface`, else the next line not yet used. Up to three lines left over come on their own when there is room; an App Store preview leaves them out. |
| `labels` | `before` and `after` change the words on a before and after picture, for a kit in another language. |
| Links | `https://` only, on the public internet. A relative URL is read against the manifest's own link but inherits nothing from its query string: a kit served from signed links must give each file its own absolute signed URL. In a kit folder on the computer, files are paths inside that folder. |

**Fonts the studio already has:** DM Sans (the default), Jost, Fraunces, Playfair Display, Bodoni Moda, Cinzel, Anton, Bebas Neue, Barlow Condensed, IBM Plex Mono and, for Japanese, Zen Kaku Gothic New, Zen Maru Gothic, Zen Old Mincho, Kaisei Decol, Dela Gothic One and DotGothic16.

## What the studio does with a kit

Nothing in a kit is ever run. The studio:

- Downloads each file with a size cap, then checks what its bytes really are. It never trusts a file's name or claimed type.
- Checks `bytes` and `sha256` when the kit gives them.
- Re-saves pictures as PNG, which drops their metadata.
- Re-encodes recordings to H.264 at 30 fps, with no sound and no metadata.
- Never runs SVG, HTML or a script from a kit. A website is different: it opens in a closed browser with no sign-ins, which can reach only public `https://` addresses. Nothing is typed or pressed there.
- Re-checks each redirect, so a link cannot lead to this computer or your network.
- Never stores a link's query string, which holds a signed link's token.

A kit lives in `<data>/product/<name>/`, apart from your footage, which it never touches. Adding a kit of the same name replaces its files; the videos made from it move to **Earlier videos**.

## Presets

Every preset is in [shared/product-presets.json](../shared/product-presets.json). The studio checks the plan against the preset before rendering, and checks the finished file with ffprobe after.

| Preset | Size | Length | Look |
|---|---|---|---|
| `appstore-iphone` | 886×1920 | 15-30 s | iPhone with Face ID or Dynamic Island. The app full screen, captions on a glass band. |
| `appstore-iphone-55` | 1080×1920 | 15-30 s | iPhone 5.5" (Home button). The app full screen. |
| `appstore-ipad` | 1200×1600 | 15-30 s | iPad 13" and 11". The app full screen. |
| `play-promo` | 1920×1080 | 15-120 s | A film with its own look, music and effects ([above](#look-sound-and-length)), and an end card. |
| `social-9x16` | 1080×1920 | 6-90 s | The same, with captions inside the networks' safe zone. |
| `social-1x1` | 1080×1080 | 6-90 s | The same, square. |

Every preset renders H.264 High profile, yuv420p, with a stereo AAC track. Its default encoding meets its store (next section).

## Encoding

Each render's encoding is set in four layers. A layer changes only the fields it names:

1. **The preset's default**, which meets its store (below).
2. **The kit's hints**, the manifest's `encoding` (`default` for every preset, `presets` for one). A kit is someone else's file, so a hint that is out of range or unknown is left out with a warning. A kit never blocks a render.
3. **This project's default**, saved from the page (**Save as this project's default**) or with `POST /api/product/encoding/defaults`. It is kept in `<data>/product-encoding.json`.
4. **The render's own choice**, from the page's Encoding panel, `POST /api/product/render` `encoding`, or MCP `make_product_video` `encoding`.

| Field | Range | What it does |
|---|---|---|
| `rateControl` | `cbr`, `vbr`, `crf` | `cbr`: constrained CBR, one held rate. `vbr`: a target with a ceiling. `crf`: a quality. |
| `videoKbps` | 300-80000 | The target bit rate (`cbr`, `vbr`). |
| `minKbps` | 300-80000 | The floor (`vbr`, `crf`). A file that comes out under it is encoded again as constrained CBR at the floor. Under `cbr` it is the target. |
| `maxKbps` | 300-100000 | The ceiling (`vbr`, `crf`). Under `cbr` it is the target. |
| `bufsizeKbits` | 300-200000 | The VBV buffer. It must be at least 1/8 s of the ceiling. |
| `crf` | 0-51 | The quality under `crf`; lower is better. |
| `fps` | 24, 25, 30, 48, 50, 60 | The frame rate. The render's timeline is planned at this rate too. |
| `keyframeSec` | 0.25-10 | Seconds between keyframes. |
| `audioKbps` | 64-512 | The AAC bit rate. |
| `audioRate` | 44100, 48000 | The sample rate. |
| `audioBed` | `{kind: "dither"}` or `{kind: "music", id, volume}` | The sound under the picture. See [The sound](#the-sound). |

**Why constrained CBR:** libx264 ignores a minimum rate on its own, and plain VBR made 0.55 Mbps from a still screen (measured 27 Nov 2026). Under `cbr` the target, the minimum and the maximum are one rate, and x264 pads still screens with filler (`nal-hrd=cbr`). The same still screen then held 10.9 Mbps.

**The H.264 level** is the lowest level from the preset's (4.0) that fits the picture size, the frame rate, the ceiling and the buffer. For example, a 9:16 social cut at 60 fps is level 4.2. A store that caps the level (App Store: 4.0) refuses settings that need more. Under `crf` it also caps the peak rate at the level's limit: 25 Mbps and a 31,250 kbit buffer at level 4.0.

**Errors and warnings:** each store's rules are in `shared/product-presets.json` `encoding.stores`, with their source:

- **Error:** the store requires it. The page will not render, `POST /api/product/render` answers 400 with `errors` naming each field, and the check after the render refuses the file.
- **Warning:** the store recommends it. The render goes ahead, and the note is shown before and after.

| Store | Default | Requires (error) | Recommends (warning) |
|---|---|---|---|
| App Store ([spec](https://developer.apple.com/help/app-store-connect/reference/app-preview-specifications)) | Constrained CBR 11 Mbps, 11 Mbit buffer, 30 fps, a keyframe every 2 s, AAC 256 kbps at 48 kHz | At most 30 fps; H.264 up to High profile level 4.0 (a ceiling of at most 25 Mbps, a buffer of at most 31,250 kbit); AAC at least 256 kbps; 44.1 or 48 kHz; 15-30 s; at most 500 MB | A target of 10-12 Mbps (Apple: "Target bit rate"); AAC at 256 kbps, not more |
| Google Play ([YouTube upload settings](https://support.google.com/youtube/answer/1722171)) | VBR 10 Mbps, ceiling 12, floor 8, a keyframe every 0.5 s, AAC 384 kbps at 48 kHz | Nothing beyond the preset's size and length | 8 Mbps for 1080p at 24-30 fps, 12 Mbps at 48-60 fps; AAC 384 kbps; 48 kHz; a keyframe every 0.5 s (a closed GOP of half the frame rate) |
| Social | VBR 10 Mbps (1:1: 8 Mbps), ceiling 12 (1:1: 10), a keyframe every 2 s, AAC 256 kbps at 48 kHz | Nothing beyond the ranges | Nothing |

**After the render** the studio reads the file with ffprobe. It shows what it measured: the picture's and the sound's bit rates, the sample rate, channels, frame rate, profile, level and size. Each value is judged against the same rules, with a tolerance for the encoder's own rate control: 90 % for Apple's 256 kbps, 95 % for the other rates. It also warns when constrained CBR comes out more than 10 % under its target.

### The sound

This is `audioBed`. In the videos with their own music and effects it lies under them. Choosing `music` here also replaces the video's own music.

- **`dither`** (the default) is a quiet bed, not digital silence. Silence encodes to about 2 kbps whatever the encoder is told, and Apple lists 256 kbps AAC. So the studio lays one-step TPDF dither (about -90 dBFS, below hearing), with the encoder's intensity and mid/side stereo off. The track measures about 253 kbps.
- **`music`** mixes a track from the audio library (Make › Audio, by its file name) over that bed, at `volume` (0-1, default 0.5), with a 0.4 s fade in and a 1.5 s fade out. The bed keeps the bit rate up through the track's quiet moments.
  - A track whose licence is not CC0 or public domain gets a warning: make sure you may use it in a store listing.
  - A kit can name a library track but cannot send one. A named track that is not in the library falls back to the quiet bed, with a warning.

**App Store** ([app preview specifications](https://developer.apple.com/help/app-store-connect/reference/app-preview-specifications), read 27 Nov 2026):

- Previews are 15-30 s, at most 30 fps and at most 500 MB.
- [App Review Guideline 2.3.4](https://developer.apple.com/app-store/review/guidelines/#2.3.4) says previews may only use screen captures of the app itself, with text overlays. So App Store presets show the app full screen: no drawn device, no "before" screen, no title or What's new card. They use only screens and recordings of the matching device whose shape is close to the preset's.
- Upload the file in App Store Connect yourself.

**Google Play** takes its promo video as a YouTube link (Play Console › Main store listing › Video). Upload the `play-promo` file to YouTube, then paste the link there.

## Timing

**App Store previews** walk through the screens in order:

| Part | Length |
|---|---|
| Screen | 3.4 s |
| Recording | Its own length, 2.5-10 s |
| Last screen, with the app name and call to action | 2.0 s |

- Scenes dissolve over 0.5 s.
- A short kit holds its screens longer, toward the preset's target length and at least its minimum.
- A long kit leaves out its last screens, and the plan's warnings name them.

**The other presets** cut on the beat of their music. Each shot stays long enough to read its words, or to hear them when there is a voice. A before and after pair gets at least 4.2 s, and a recording at most about 9 s unless its words need longer.

## Licence

Lazycow Studio is Apache-2.0. It renders with [Remotion](https://www.remotion.dev), which has its own licence (remotion-dev/remotion `LICENSE.md`):

- It is free for individuals and for for-profit companies with up to 3 employees.
- **A company with more than 3 employees needs a [Remotion company licence](https://www.remotion.dev/license) to render product videos (or reels) with the studio.**

That licence is between you and Remotion. See [NOTICE](../NOTICE).
