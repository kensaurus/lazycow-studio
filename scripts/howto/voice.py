"""
FILE: scripts/howto/voice.py
PURPOSE: The spoken lines of the how-to videos (scripts/howto-videos.mjs), by the studio's own local voices. Nothing is sent
         anywhere and nothing is paid.
OVERVIEW: Reads {"lang", "voice", "lines": [[words, file], ...]} on stdin and writes one WAV per line; prints {"voice", "gone"}:
          the voice that really spoke (AivisSpeech when it is installed and asked for, else the natural voice), and the lines that failed.
DEPENDENCIES: studio.natural_voice, studio.voice_models
USAGE: python scripts/howto/voice.py < job.json
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "py"))
from studio import natural_voice, voice_models  # noqa: E402

job = json.load(sys.stdin)
lines = {words: Path(dest) for words, dest in job["lines"]}
kind = job["voice"].partition(":")[0]
gone = voice_models.say(lines, job["voice"]) if kind == "aivis" else list(lines)  # not installed: the natural voice reads it
voice = "AivisSpeech" if kind == "aivis" and not gone else "Supertonic 3"
if gone:
    gone = natural_voice.say(lines, job["voice"] if kind == "natural" else "natural:F1", job["lang"], 0.95)
print(json.dumps({"voice": voice, "gone": gone}))
