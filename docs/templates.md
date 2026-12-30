# Templates for drawn videos

A video without footage: letters, cards and a voice. Pick a template, fill in a few words, press **Write the script**. The scenes, the
captions and the timing are done. Then change what you like.

**Make › Explainers › New script.** *Fill in an example* shows you a finished one first.

![Frames from the thirteen templates, each in its own look: a quiz on pale paper, a Thai word on a collage, tones drawn as curves on a chalkboard, two people texting on a map](img/templates.webp)

## Play

| Template | What people see |
|:--|:--|
| Guess first | a question, three answers, a countdown, and the right one lights up |
| Top three, backwards | third, second, and then number one |
| This or that | two sides, one reason each, and the viewer takes a side |
| Two people texting | a small story in four messages |
| This + that = ? | two things meet and make a third |

## Teach a language

For teachers, and for anyone who speaks a language others want to learn. You choose the language you teach. The captions are in the language of
your page.

| Template | What people see |
|:--|:--|
| Word of the day | the word in big letters, its sound, time to say it, and when it is used |
| One sound, three words | words that sound almost the same, with the tone of each drawn as a line |
| Say it after me | three words, and a ring that empties while the viewer speaks |
| Say this instead | the schoolbook line beside the more casual one |
| Tiny conversation | four short lines between two people, then the viewer answers |
| Build a word | two small words click together into a new one |
| What does it mean? | one word, three meanings, a countdown |
| Five in a row | numbers, colours, food, and then a question |

**Languages:** Thai, Chinese, Vietnamese, Korean, Japanese, English, Spanish, French, German, Italian, Portuguese, Indonesian, Russian,
Arabic and Hindi. Tones can be drawn for Thai, Chinese and Vietnamese. Press the curves under a word, one for each syllable.

### Your own voice

Under the scenes is **Record your voice**. Every line of the video is listed there. Press the microphone, say the line, listen to it, or record it
again. A line you recorded once is used in every video that says it.

No voice on your computer speaks the language? Then the lines in that language stay silent until you record them, and the page says so. Lines in your
own language can still be read by the computer.

### Or a natural voice in the language you teach

With an OpenRouter key (**Settings › AI › Keys**), **Voice for Thai** (or your language) lists ElevenLabs v4 and Google's voices, with the price
beside the name: about $0.08 for 1,000 letters, so a lesson costs a cent or two. Every line is paid once.

1. Choose a voice, then press the loudspeaker to hear one line of your lesson.
2. Press the tick, and every new lesson in that language starts with it.
3. The ready-made voices may have an accent. For a native one, press **+** and paste the ID of a voice from ElevenLabs' library.

### For your own recordings

- Record in a quiet room, close to the microphone. A phone headset works.
- Leave half a second before you speak.
- The recordings stay on this computer.

### Before you teach from an example

The examples were checked by an AI, not by a teacher. The Vietnamese tones are those of Hanoi. Some lines are what a man says or what a woman says: change
*ครับ* to *ค่ะ* where it should be your own.

## The look

Each template has a few looks that suit it, and takes the one your videos use least. So two lessons in a row do not look the same. Change it
in the editor, under **Look**.

The end card repeats what was learned, and says one thing to do next.

## For agents and scripts

`video_ideas` lists every template with its fields and an example. `save_script` fills one in:

```json
{ "recipe": "word", "learn": "th", "lang": "en",
  "fields": { "word": { "t": "ขอบคุณ", "read": "khàawp-khun", "ja": "thank you", "tones": ["low", "mid"] },
              "l1": { "t": "นี่ค่ะ", "read": "nîi khâ", "ja": "Here you are." },
              "l2": { "t": "ขอบคุณค่ะ", "read": "khàawp-khun khâ", "ja": "Thank you." } } }
```

In a word, `t` is its letters, `read` its sound and `ja` its meaning in the viewer's language, whatever that language is. Over HTTP it is
`GET /api/pulls` and `POST /api/pulls/script`; the recordings are `/api/explainers/lines` and `/api/explainers/voice`
([openapi.yaml](openapi.yaml)).

A new template is one entry in `shared/templates.json`; a language is one entry in `shared/tongues.json`. `py/studio/templates.py` fills
them in, and `src/lesson.tsx` draws the cards.
