# Story boxes

A story box is a small file with stories to film, for one season and one kind of place. You open it, tick what you like, and the stories stand in **What to film**. Anybody can make one from their own stories and pass it on.

[日本語](story-boxes.ja.md)

## Open a box

1. Go to **Make** and press **Open a story box**. You need no clips yet.
2. Press **Choose a file**, or take the box that comes with Lazycow: **Winter, for cafes**, eight stories.
3. Look inside. Each story says when to film it, what to film, and which words will be on the video. In the winter box each thing to film is drawn too: press **5 things to film** to read them.
4. Tick the ones you like and press **Add**.

Then press **See what to film**. Each story that needs new clips has its list of scenes there. For a story from the winter box you see a drawing of the first scene, marked **Drawing**, until you have a clip of your own. Film them, bring the clips in, and press **Make reels**. A story you already have clips for is not on that list: it is ready in **Make reels**.

The stories are now your own themes. Change any word with the pencil on the story, and delete what isn't true for your place.

**Nothing happens by itself.** Opening a box makes no video, books no post and sends nothing anywhere.

## Good to know

| You see | What it means |
|:--|:--|
| Already in this project | You added this story before, so it is not added again. Delete the theme and you can add it once more. |
| Its name is taken here | The new story gets a number, "Soup 2". Your own story stays as it is. |
| Your project does not use the words "…" | You set this rule in Settings. Only this story stays out. The others come in. |
| This box was made for a newer Lazycow | Update Lazycow, then open the box again. Nothing was added. |
| That is not a story box, or the file is damaged | Ask for the file again. A story box usually ends in `.storybox.json`. |
| This box is made for 1 December to 28 February | It is only a hint. You can add the stories at any time. South of the equator, a winter box fits half a year later. |

**The Japanese words in the winter box have not been read by a native speaker yet.** Please read them before you use them. If you find something odd, [tell us](https://github.com/kensaurus/lazycow-studio/issues).

## Make a box from your own stories

1. Press **Open a story box**, then **Save my stories as a box**.
2. Give the box a name. Say what kind of place it is for, and when, if you like.
3. Tick the stories and press **Save the file**.

The file is in your downloads. Send it any way you like.

Only words go in: headlines, lines, what to film and hashtags. No video, no picture, and not your project's name. The drawings of the winter box are part of the app and do not travel in a file. A story with a link in it stays out.

**Before you share it**, read it as a stranger would. Take out prices, dates, names and anything that is only true for you. Ask for hands, things and places, because not everybody wants to be filmed.

## Is it safe to open a box from somebody else?

A box is plain text. Lazycow reads a few known fields and leaves out the rest. A box can't run a program, open a page or reach a file of yours. A story with a link, a file path or an invisible character in it is refused, and Lazycow says why. The largest box is 256 KB with 40 stories.

The words are still somebody else's. Read them before they go on your video.

## Write one by hand

Save this as `soup.storybox.json` and open it:

```json
{
  "format": "lazycow-story-box",
  "version": 1,
  "name": "Soup days",
  "season": "Winter",
  "from": "12-01",
  "to": "02-28",
  "stories": [
    {
      "date": "01-20",
      "about": "Just before lunch, when the pot is full.",
      "theme": {
        "title": "Soup of the day",
        "hook": { "en": "Cold day.\nHot soup.", "ja": "寒い日。\n熱いスープ。" },
        "lines": [{ "en": "Straight from the pot.", "ja": "鍋から、そのまま。" }],
        "shots": ["steam over a soup pot", "a ladle filling a bowl", "a bowl on a wooden table", "a spoon in soup"],
        "shotsJa": ["スープ鍋の湯気", "おたまで器に注ぐところ", "木のテーブルの上の器", "スープに入れたスプーン"],
        "tags": ["#soup"],
        "style": "lower"
      }
    }
  ]
}
```

| Field | What goes in |
|:--|:--|
| `format`, `version` | Always as above |
| `name` | The name of the box, up to 60 characters |
| `place`, `season`, `note` | Optional: the kind of place, the season (60 characters each), and a line to read first (200) |
| `from`, `to`, `date` | Optional: month and day, `12-01`. Only shown, never acted on |
| `about` | Optional: when and how to film the story, up to 200 characters |
| `title` | A short name, up to 60 characters. Without one, the headline is the name |
| `hook` | The headline on the video, up to 80 characters. `\n` starts a new row |
| `lines` | Up to six lines, 80 characters each |
| `shots` | 4 to 12 things to film, 120 characters each, in English if you can: the picture search reads English |
| `shotsJa` | Optional: the same list in Japanese, in the same order |
| `tags` | Up to six hashtags |
| `style` | Where the words stand: `column`, `centre`, `lower` or `split` |

Words can be plain text, or `{ "en": "…", "ja": "…" }` for both languages. For any other two languages, write `{ "first": "…", "second": "…" }`.
