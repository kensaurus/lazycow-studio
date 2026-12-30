"""
FILE: py/studio/natural_voice.py
PURPOSE: A natural read-aloud voice that runs on this computer: Supertonic 3 (Supertone Inc.), ten voices, 31 languages.
OVERVIEW: status(), install(on_line), remove(): about 400 MB from Hugging Face, one pinned version, every file checked
          against its SHA-256, kept once for all projects in <tools>/voice. voices(lang) lists its voices when it is here.
          say(lines, id, lang, speed) -> {line: Path}: one 44.1 kHz WAV a line, no graphics card needed, nothing sent.
          spoken(text, lang): the numbers in words first ("12,480" -> "twelve thousand four hundred eighty"), because the
          model reads a comma in a number as a pause.
DEPENDENCIES: onnxruntime, numpy, soundfile
USAGE: from studio import natural_voice; natural_voice.say(["Split the bill."], "natural:F1", "en", 1.0, folder)
NOTES: The way the four networks are called follows Supertone's own example (github.com/supertone-inc/supertonic, MIT).
       The model's licence (BigScience OpenRAIL-M) allows commercial use and asks that whoever hears the voice is told a
       computer made it: LABEL goes into the video's own notes, and YouTube's altered-content box is ticked on upload.
"""
from __future__ import annotations

import errno
import functools
import hashlib
import http.client
import json
import os
import re
import shutil
import sys
import unicodedata
import urllib.request
from pathlib import Path

from studio.config import TOOLS

HOME = TOOLS / "voice" / "supertonic-3"
NAME, LICENSE = "Supertonic 3", "OpenRAIL-M"
PAGE = "https://huggingface.co/Supertone/supertonic-3"
VERSION = "3cadd1ee6394adea1bd021217a0e650ede09a323"
LABEL = "Voice made by a computer (Supertonic 3)"
STEPS = 8        # passes over the sound: 5 is rougher, more than 8 was not clearer
PART = {"ja": 120, "ko": 120}  # letters said in one go (300 in any other language)
LANGS = "en ja ko ar bg cs da de el es et fi fr hi hr hu id it lt lv nl pl pt ro ru sk sl sv tr uk vi".split()
WHO = [("F1", "Female"), ("F2", "Female"), ("F3", "Female"), ("F4", "Female"), ("F5", "Female"), ("M1", "Male"), ("M2", "Male"), ("M3", "Male"), ("M4", "Male"), ("M5", "Male")]
CLEAR = {"ja": ("F1", "F2", "F3", "F4", "F5", "M4")}  # the other men were not understood in Japanese (speech recogniser, 22 Dec 2026)
# name: (bytes, SHA-256), measured on the pinned version
FILES = {
    "LICENSE": (15007, "0d944a9110fed9a9602d60e0423a272903e7bd21ab060490774efc77c2275e9f"),
    "onnx/duration_predictor.onnx": (3700147, "c3eb91414d5ff8a7a239b7fe9e34e7e2bf8a8140d8375ffb14718b1c639325db"),
    "onnx/text_encoder.onnx": (36416150, "c7befd5ea8c3119769e8a6c1486c4edc6a3bc8365c67621c881bbb774b9902ff"),
    "onnx/tts.json": (8253, "42078d3aef1cd43ab43021f3c54f47d2d75ceb4e75f627f118890128b06a0d09"),
    "onnx/unicode_indexer.json": (277676, "9bf7346e43883a81f8645c81224f786d43c5b57f3641f6e7671a7d6c493cb24f"),
    "onnx/vector_estimator.onnx": (256534781, "883ac868ea0275ef0e991524dc64f16b3c0376efd7c320af6b53f5b780d7c61c"),
    "onnx/vocoder.onnx": (101424195, "085de76dd8e8d5836d6ca66826601f615939218f90e519f70ee8a36ed2a4c4ba"),
    "voice_styles/F1.json": (292046, "bbdec6ee00231c2c742ad05483df5334cab3b52fda3ba38e6a07059c4563dbc2"),
    "voice_styles/F2.json": (292423, "7c722c6a72707b1a77f035d67f0d1351ba187738e06f7683e8c72b1df3477fc6"),
    "voice_styles/F3.json": (290794, "12f6ef2573baa2defa1128069cb59f203e3ab67c92af77b42df8a0e3a2f7c6ab"),
    "voice_styles/F4.json": (291808, "c2fa764c1225a76dfc3e2c73e8aa4f70d9ee48793860eb34c295fff01c2e032b"),
    "voice_styles/F5.json": (291479, "45966e73316415626cf41a7d1c6f3b4c70dbc1ba2bee5c1978ef0ce33244fc8d"),
    "voice_styles/M1.json": (291748, "e35604687f5d23694b8e91593a93eec0e4eca6c0b02bb8ed69139ab2ea6b0a5b"),
    "voice_styles/M2.json": (292055, "b76cbf62bac707c710cf0ae5aba5e31eea1a6339a9734bfae33ab98499534a50"),
    "voice_styles/M3.json": (290198, "ea1ac35ccb91b0d7ecad533a2fbd0eec10c91513d8951e3b25fbba99954e159b"),
    "voice_styles/M4.json": (291522, "ca8eefad4fcd989c9379032ff3e50738adc547eeb5e221b82593a6d7b3bac303"),
    "voice_styles/M5.json": (291469, "dd22b92740314321f8ae11c5e87f8dd60d060f15dd3a632b5adf77f471f77af2"),
}
BYTES = sum(size for size, _ in FILES.values())


def installed() -> bool:
    """Every file is here at its full size (install() checked what is in them)."""
    try:
        return all((HOME / name).stat().st_size == size for name, (size, _) in FILES.items())
    except OSError:
        return False


def status() -> dict:
    return {"installed": installed(), "name": NAME, "megabytes": round(BYTES / 1e6), "license": LICENSE, "page": PAGE, "label": LABEL, "folder": str(HOME)}


def voices(lang: str = "") -> list[dict]:
    """[{"id", "name", "lang", "gender", "natural"}] in the shape of studio.voice, or [] when it is not installed."""
    if not installed():
        return []
    langs = [lang[:2].lower()] if lang else ["en", "ja"]
    return [{"id": f"natural:{k}", "name": f"Natural {'woman' if sex == 'Female' else 'man'} {k[1]}", "lang": x, "gender": sex, "natural": k}
            for x in langs if x in LANGS for k, sex in WHO if k in CLEAR.get(x, k)]


# ---------- the download ----------
def _sha(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        while block := f.read(1 << 20):
            h.update(block)
    return h.hexdigest()


def _fetch(name: str, size: int, sha: str, moved) -> None:
    fetch(f"{PAGE}/resolve/{VERSION}/{name}", HOME / name, size, sha, moved)


def fetch(url: str, dest: Path, size: int, sha: str, moved) -> None:
    """One file of a voice, taken only when it is the size and has the SHA-256 that were written down for it."""
    import ssl

    import certifi

    name = dest.name
    dest.parent.mkdir(parents=True, exist_ok=True)
    part, why = dest.with_name(f"{dest.name}.{os.getpid()}.part"), ""  # its own, so that two downloads at once do not write into one file
    for _ in range(3):
        if dest.is_file() and dest.stat().st_size == size and _sha(dest) == sha:
            return moved(size)
        got = 0
        try:
            with urllib.request.urlopen(url, timeout=60, context=ssl.create_default_context(cafile=certifi.where())) as src, part.open("wb") as out:
                while (block := src.read(1 << 20)) and got + len(block) <= size:
                    out.write(block)
                    got += len(block)
                    moved(len(block))
            if got == size and not block and _sha(part) == sha:
                os.replace(part, dest)
                return None
            why = "it is not the file that was asked for"
        except (OSError, http.client.HTTPException) as err:
            if getattr(err, "errno", None) == errno.ENOSPC:
                part.unlink(missing_ok=True)
                raise RuntimeError("The disk is full. Free some space and press the button again: what is here is kept.") from None
            why = str(getattr(err, "reason", "") or err) or type(err).__name__
        moved(-got)
    part.unlink(missing_ok=True)
    raise RuntimeError(f"The voice could not be downloaded ({name}: {why}). Check the connection and press the button again: what is here is kept.")


def _clear_parts() -> None:
    """Halves of files that a stopped download left. One that is still being written cannot be removed, and stays."""
    for f in [*HOME.glob("*.part"), *HOME.glob("*/*.part")]:
        try:
            f.unlink()
        except OSError:
            pass


def install(on_line=None) -> dict:
    """Download what is missing. Safe to run again after a stop: a finished file is not fetched twice."""
    free = shutil.disk_usage(next(p for p in (HOME, *HOME.parents) if p.exists())).free
    if not installed() and free < BYTES * 1.2:
        raise RuntimeError(f"The voice needs {round(BYTES / 1e6)} MB and this disk has {round(free / 1e6)} MB free.")
    _clear_parts()
    done, told = 0, -1

    def moved(n: int) -> None:
        nonlocal done, told
        done += n
        if on_line and done // 4_000_000 != told:
            told = done // 4_000_000
            on_line(round(done / 1e6), round(BYTES / 1e6))

    for name, (size, sha) in sorted(FILES.items(), key=lambda x: x[1][0]):
        _fetch(name, size, sha, moved)
    _model.cache_clear()
    if not installed():
        raise RuntimeError("The voice was removed while it was downloading. Press the button again.")
    return status()


def remove() -> dict:
    """Free the space. Only the files install() put there."""
    _model.cache_clear()
    for name in FILES:
        (HOME / name).unlink(missing_ok=True)
    _clear_parts()
    for folder in (HOME / "onnx", HOME / "voice_styles", HOME):
        if folder.is_dir() and not any(folder.iterdir()):
            folder.rmdir()
    return status()


# ---------- numbers in words ----------
# The model misreads digits with a comma, a point or a slash, and a wrong price is worse than no price: what cannot be put
# into words for certain is not read at all (UNSURE, in _letters).
ONES = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split()
TENS = "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split()
KANJI = "〇一二三四五六七八九"
UNITS = {"$": ("dollar", "dollars", "ドル"), "€": ("euro", "euros", "ユーロ"), "£": ("pound", "pounds", "ポンド"), "¥": ("yen", "yen", "円")}
CENTS = {"$": ("cent", "cents"), "€": ("cent", "cents"), "£": ("penny", "pence")}
WHOSE = {"US": ("US ", "米"), "A": ("Australian ", "オーストラリア"), "AU": ("Australian ", "オーストラリア"), "C": ("Canadian ", "カナダ"), "CA": ("Canadian ", "カナダ"),
         "NZ": ("New Zealand ", "ニュージーランド"), "S": ("Singapore ", "シンガポール"), "HK": ("Hong Kong ", "香港")}
SCALE = {"K": 3, "THOUSAND": 3, "M": 6, "MILLION": 6, "BN": 9, "B": 9, "BILLION": 9}
PER = {"mo": "month", "mth": "month", "yr": "year", "y": "year", "wk": "week", "hr": "hour", "h": "hour", "d": "day", "min": "minute", "sec": "second", "s": "second"}
JA_PER = {"月": "ひと月", "年": "一年", "週": "一週間", "日": "一日", "人": "一人"}
METRES = {"km": ("kilometers", "キロメートル"), "m": ("meters", "メートル"), "kg": ("kilograms", "キログラム"), "cm": ("centimeters", "センチ"), "mm": ("millimeters", "ミリ")}
ENDS = {"one": "first", "two": "second", "three": "third", "five": "fifth", "eight": "eighth", "nine": "ninth", "twelve": "twelfth"}
HALVES = {"1/2": "one half", "1/3": "one third", "2/3": "two thirds", "1/4": "one quarter", "3/4": "three quarters"}
READING = 2  # raise it when spoken() reads something in another way: lines made before are then made again
_N = r"(?:\d{1,3}(?:,\d{3})+|\d{1,12})(?:\.\d+)?"
NUMBER = re.compile(r"(?:(?<![A-Za-z0-9_.,:/-])((?:US|AU?|CA?|NZ|S|HK)?\$|[€£¥])?|((?:US|AU?|CA?|NZ|S|HK)?\$|[€£¥]))(\d{1,3}(?:,\d{3})+|\d{1,12})(\.\d+)?"
                    r"(?:(%)|(?: ?(million|billion|thousand)|(K|M|Bn?))(?![A-Za-z0-9]))?(?!\d|[:/-]\d|\.\d|,\d)", re.I)
LENGTH = re.compile(rf"(?<![\d.,A-Za-z])({_N})(\s?)(km|m|kg|cm|mm)(?![A-Za-z0-9/²³])")
ORDINAL = re.compile(r"(?<![A-Za-z0-9_.,:/$€£¥-])(\d{1,3}(?:,\d{3})+|\d{1,6})(?:st|nd|rd|th)\b", re.I)
UNSURE = re.compile(r"[$€£¥]\s*\d|\d\s*[€£]|\d,\d{3}|\d[.,]\d+\s*(?:%|dollars?|euros?|pounds?|yen|USD|EUR|GBP|JPY|円|ドル)", re.I)
WIDE = str.maketrans("０１２３４５６７８９％＄￥／．＋−", "0123456789%$¥/.+-")


def _english(n: int) -> str:
    if n < 20:
        return ONES[n]
    if n < 100:
        return TENS[n // 10] + (f"-{ONES[n % 10]}" if n % 10 else "")
    for size, word in ((10**9, "billion"), (10**6, "million"), (1000, "thousand"), (100, "hundred")):
        if n >= size:
            return f"{_english(n // size)} {word}" + (f" {_english(n % size)}" if n % size else "")
    return ""


def _ordinal(n: int) -> str:
    head, last = re.fullmatch(r"(.*?)([a-z]+)", _english(n)).groups()
    return head + (ENDS.get(last) or (last[:-1] + "ieth" if last.endswith("y") else last + "th"))


def _japanese(n: int) -> str:
    if n == 0:
        return "ゼロ"
    out = ""
    for power, word in ((10**16, "京"), (10**12, "兆"), (10**8, "億"), (10**4, "万"), (1, "")):
        k, n = divmod(n, power)
        if not k:
            continue
        four = ""
        for size, unit in ((1000, "千"), (100, "百"), (10, "十"), (1, "")):
            d, k = divmod(k, size)
            if d:
                four += (KANJI[d] if d > 1 or size == 1 or (size == 1000 and word) else "") + unit
        out += four + word
    return out


def _plain(text: str, lang: str) -> str:
    """The many ways to write a price or a range, as the few that NUMBER knows."""
    money = r"(?:(?:US|AU?|CA?|NZ|S|HK)?\$|[€£¥])"
    text = re.sub(r"(?<=\d)，(?=\d{3})", ",", text.translate(WIDE))
    text = re.sub(rf"({money})\s+(?=[\d.])", r"\1", text)
    text = re.sub(rf"({money})(?=\.\d)", r"\g<1>0", text)
    text = re.sub(r"(?<![\d.,])(\d+),(\d\d)(?=\s?€)", r"\1.\2", text)  # 4,99 €
    text = re.sub(rf"(?<![\d.,$€£¥])({_N})\s?([€£])(?!\d)", r"\2\1", text)
    to = "から" if lang == "ja" else " to "
    text = re.sub(rf"({money})({_N})\s?[-–—~〜～]\s?({_N})(?![\d-])", rf"\1\2{to}\1\3", text)
    text = re.sub(rf"(?<=\d)\s?[-–—~〜～]\s?(?={money}\d)", to, text)
    text = re.sub(r"(?<![\d.,-])(\d{1,3})\s?[-–—~〜～]\s?(\d{1,3})(?=%)", rf"\1{to}\2", text)
    text = re.sub(rf"(?<![\w-])-(?={money}\d)", "マイナス" if lang == "ja" else "minus ", text)
    if lang == "ja":
        text = re.sub(r"(?<![\d./])([123])/([234])(?![\d./])", lambda m: f"{KANJI[int(m[2])]}分の{KANJI[int(m[1])]}" if m[0] in HALVES else m[0], text)
        text = re.sub(r"(?<![\d./,])(\d+\.\d+)/(5|10|100)(?![\d./])", r"\2点満点中\1点", text)
        return re.sub(r"(?<=[\d円])\s?/\s?([月年週日人])", lambda m: f"、{JA_PER[m[1]]}", text)
    text = re.sub(r"(?<![\d./,$€£¥-])(\d+\.\d+|10(?=/10)|5(?=/5)|100(?=/100))\s?/\s?(5|10|100)(?![\d./])", r"\1 out of \2", text)
    text = re.sub(r"(?<![\d./])([123]/[234])(?![\d./])", lambda m: HALVES.get(m[1], m[1]), text)
    def per(m: re.Match) -> str:
        units = [PER.get(x.lower(), x) for x in re.findall(r"[A-Za-z]+", m[1])]
        return "".join(f" per {x}" for x in units) + ("." if m[2] and m.end() == len(m.string) else "")

    return re.sub(r"(?<=[\dKMBkmbn%])((?:\s?/\s?[A-Za-z]+)+)\b(\.?)", per, text)


def _length(m: re.Match, lang: str) -> str:
    """"1,444 m" and "5km" in words. An "m" is also a million or a minute: after a currency sign it is never a length
    ("$5m", "$3-5m"), and in English only "5 m" and "1,444m" are ("5m users", "in 5m")."""
    n, gap, unit = m[1], m[2], m[3]
    if re.search(r"[$€£¥]\s?[\d.,]*\s?[-–~〜]?\s?$", m.string[:m.start()]) or re.match(r"\s?(?:USD|EUR|GBP|JPY|dollars?|euros?|pounds?|yen|円|ドル|ユーロ)", m.string[m.end():]):
        return m[0]
    if lang == "ja":
        return n + METRES[unit][1]
    if unit == "m" and not gap and "," not in n:
        return m[0]
    return f"{n} {METRES[unit][0][:-1] if n == '1' else METRES[unit][0]}"


def spoken(text: str, lang: str) -> str:
    """The numbers of an English or Japanese line in words. Times, dates, versions and phone numbers stay as they are."""
    if lang not in ("en", "ja"):
        return re.sub(r"(?<=\d),(?=\d{3})", "", text)
    if lang == "en":
        text = re.sub(r"[\u3040-\u30ff\u3400-\u9fff\uff66-\uff9f]+", " ", text)  # an English voice cannot read Japanese: "Acme合同会社" is "Acme"
    text = re.sub(r"\s*[&＆]\s*", "アンド" if lang == "ja" else " and ", text)
    text = _plain(text, lang)
    text = LENGTH.sub(lambda m: _length(m, lang), text)
    if lang == "en":
        text = ORDINAL.sub(lambda m: _ordinal(int(m[1].replace(",", ""))), text)

    def words(m: re.Match) -> str:
        sign, whole, part, pct, scale = (m[1] or m[2] or "").upper(), m[3], m[4], m[5], (m[6] or m[7] or "").upper()
        n = int(whole.replace(",", ""))
        if len(whole) > 1 and whole[0] == "0":
            return m[0]
        rest = ""
        if m[7] and not sign:  # "4K", "10M": what the letter means is not known
            scale, rest = "", m[7]
        elif m[6] and not sign:
            scale, rest = "", m[0][m.start(6) - m.start() - (m[0][m.start(6) - m.start() - 1] == " "):]
        whose, sign = WHOSE.get(sign[:-1], ("", "")), sign[-1:]
        after = m.string[m.end():m.end() + 1]
        if lang == "ja":
            if not (sign or part or pct or scale) and len(whole) < 3:
                return m[0]  # "3人", "2日": how it is said depends on what is counted, and the model knows the common ones
            if scale:
                tail = (part or ".")[1:]
                if len(tail) > SCALE[scale]:
                    return m[0]
                n, part = int(f"{n}{tail.ljust(SCALE[scale], '0')}"), None
            said = _japanese(n) + (("点" + "".join(KANJI[int(d)] for d in part[1:])) if part else "")
            return said + (whose[1] + UNITS[sign][2] if sign else "") + ("パーセント" if pct else "") + rest
        if not (sign or part or pct) and "," not in whole and 1900 <= n <= 2099:
            return m[0]  # a year
        said = _english(n) + ((" point " + " ".join(ONES[int(d)] for d in part[1:])) if part else "")
        if sign and scale:
            said += f" {({3: 'thousand', 6: 'million', 9: 'billion'})[SCALE[scale]]} {whose[0]}{UNITS[sign][1]}"
        elif sign in CENTS and part and len(part) == 3:
            c = int(part[1:])
            small = f"{_english(c)} {CENTS[sign][c != 1]}" if n == 0 or 0 < c < 10 else _english(c) if c else ""
            said = small if n == 0 and c else f"{_english(n)} {whose[0]}{UNITS[sign][n != 1]}" + ((" and " if c < 10 else " ") + small if c else "")
        elif sign:
            said += f" {whose[0]}{UNITS[sign][n != 1 or bool(part)]}"
        return said + (" percent" if pct else "") + (" " + rest.strip() if rest else "") + (" " if after.isalpha() else "")

    return NUMBER.sub(words, text)


# ---------- the voice ----------
DASHES = str.maketrans({"–": "-", "‑": "-", "—": "-", "“": '"', "”": '"', "‘": "'", "’": "'", "_": " ", "[": " ", "]": " ", "|": " ", "/": " ", "#": " ", "→": " ", "←": " ", "*": "", "<": " ", ">": " ", "©": "", "\\": ""})


def _letters(text: str, lang: str) -> str:
    text = spoken(text, lang)
    if UNSURE.search(text):
        raise ValueError("a price or number in it could not be put into words for certain")
    text = unicodedata.normalize("NFKD", text.translate(DASHES))
    text = "".join(c for c in text if unicodedata.category(c) not in ("So", "Cs", "Co", "Cc") or c.isspace())
    text = re.sub(r"\s+", " ", re.sub(r" ([,.!?;:])", r"\1", text)).strip()
    if not any(c.isalnum() for c in text):
        return ""  # only a picture or marks: there is nothing to say
    return text if re.search(r"[.!?;:,'\")…。」』】〉》›»]$", text) else text + "."


def _parts(text: str, most: int) -> list[str]:
    """Sentences packed into parts the model reads in one go."""
    out: list[str] = []
    for s in re.findall(r".+?(?:[.!?]+(?=\s|$)|[。！？]+|$)\s*", text, re.S):
        while len(s) > most:
            cut = max(s.rfind(c, 0, most) for c in " 、,") + 1 or most
            out, s = [*out, s[:cut]], s[cut:]
        if out and len(out[-1]) + len(s) <= most:
            out[-1] += s
        elif s.strip():
            out.append(s)
    return [x.strip() for x in out if x.strip()]


@functools.lru_cache(maxsize=1)
def _model() -> tuple:
    import onnxruntime as ort

    o = ort.SessionOptions()
    o.intra_op_num_threads = max(1, min(8, (os.cpu_count() or 2) // 2))
    o.log_severity_level = 3
    nets = [ort.InferenceSession(str(HOME / "onnx" / f"{n}.onnx"), o, providers=["CPUExecutionProvider"]) for n in ("duration_predictor", "text_encoder", "vector_estimator", "vocoder")]
    return nets, json.loads((HOME / "onnx" / "tts.json").read_text(encoding="utf-8")), json.loads((HOME / "onnx" / "unicode_indexer.json").read_text(encoding="utf-8"))


def _one(text: str, lang: str, style: dict, speed: float, seed: int):
    import numpy as np

    (length, reader, painter, sounder), cfg, index = _model()
    rate, chunk = cfg["ae"]["sample_rate"], cfg["ae"]["base_chunk_size"] * cfg["ttl"]["chunk_compress_factor"]
    dim = cfg["ttl"]["latent_dim"] * cfg["ttl"]["chunk_compress_factor"]
    # A letter the model does not know is left out: one wrong mark must not lose the line.
    ids = [index[ord(c)] for c in f"<{lang}>{text}</{lang}>" if ord(c) < len(index) and index[ord(c)] >= 0]
    ids, mask = np.array([ids], np.int64), np.ones((1, 1, len(ids)), np.float32)
    ttl, dp = (np.array(style[k]["data"], np.float32).reshape(style[k]["dims"]) for k in ("style_ttl", "style_dp"))
    sec = float(length.run(None, {"text_ids": ids, "style_dp": dp, "text_mask": mask})[0][0]) / speed
    emb = reader.run(None, {"text_ids": ids, "style_ttl": ttl, "text_mask": mask})[0]
    n = max(1, int((sec * rate + chunk - 1) // chunk))
    x, on = np.random.default_rng(seed).standard_normal((1, dim, n)).astype(np.float32), np.ones((1, 1, n), np.float32)
    for i in range(STEPS):
        x = painter.run(None, {"noisy_latent": x, "text_emb": emb, "style_ttl": ttl, "text_mask": mask, "latent_mask": on,
                               "current_step": np.array([i], np.float32), "total_step": np.array([STEPS], np.float32)})[0]
    return sounder.run(None, {"latent": x})[0][0][: int(sec * rate)], rate


def say(lines: dict[str, Path], who: str, lang: str, speed: float = 1.0) -> list[str]:
    """Write each line as a WAV: {line: where}. Returns the lines that could not be made. The same line in the same voice
    always sounds the same."""
    import numpy as np
    import soundfile as sf

    kind = who.partition(":")[2]
    if kind not in dict(WHO) or lang[:2] not in LANGS or not installed():
        return list(lines)
    lang, gone = lang[:2], []
    style = json.loads((HOME / "voice_styles" / f"{kind}.json").read_text(encoding="utf-8"))
    for line, dest in lines.items():
        try:
            seed, out = int(hashlib.sha256(f"{kind}|{line}".encode()).hexdigest()[:8], 16), []
            for part in _parts(_letters(line, lang), PART.get(lang, 300)):
                wave, rate = _one(part, lang, style, speed, seed)
                out += [wave, np.zeros(int(rate * 0.25), np.float32)]
            if not out:
                raise ValueError("nothing to say")
            sf.write(str(dest), np.concatenate(out[:-1]), rate, subtype="PCM_16")
        except Exception as err:  # noqa: BLE001 - the line is named to the person; the reason goes to the log
            print(f"WARN the natural voice could not read a line: {type(err).__name__}: {err}", file=sys.stderr, flush=True)
            gone.append(line)
    return gone


def tell(lang: str) -> str:
    """The line that says so in a post's own words, short enough for any network."""
    return "ナレーション：AI音声" if lang == "ja" else "Narration: AI voice"


HELLO = {"en": "Hello. This is how I sound in your video.", "ja": "こんにちは。あなたの動画を、この声で読み上げます。"}


def sample(req: dict) -> dict:
    """One line in any voice of studio.voice, to hear it before a video is made: {"file"}. {id, lang, line?, app?, say?, speed?, paid?}:
    with an app its names are said its way (say, speed: as the page has them now, before they are saved), and the line is
    kept in its folder, so its video uses it as it is. paid: true is
    needed for a voice of an AI service: it costs."""
    from studio import aivis, voice, voice_models

    lang = next((x for x in voice.LANGS if x == str(req.get("lang") or "")[:2]), "en")
    who_id = str(req.get("id") or "")
    if who_id.startswith("paid:") and req.get("paid") is not True:
        return {"error": "That voice costs money. Send paid: true to hear it."}
    line = " ".join(str(req.get("line") or "").split())[:300] or HELLO.get(lang, "")
    if not line:
        return {"error": "Give the line to read: there is no example in that language."}
    ours = voice_models.voices(lang) + voices(lang)
    here = ours if who_id.partition(":")[0] in ("natural", *voice_models.ENGINES) else voice.voices(lang, paid=who_id.startswith("paid:"))  # asking Windows for its list takes seconds
    who = next((v for v in here if v["id"] == who_id), None)
    if not who:
        return {"error": "That voice is not on this computer."}
    folder, say, speed = voice.SAMPLES, None, 1.0
    if req.get("app"):
        from studio import product

        try:
            kit = product.load_kit(str(req["app"]))
        except product.KitError as err:
            return {"error": str(err)}
        want = product.film_settings(kit)["sound"]["voice"]
        folder, say, speed = product.HOME / kit["name"] / "voice", want["say"], float(want["speed"])
    if isinstance(req.get("say"), dict):
        from studio import reading

        say = reading.own(req["say"])
    if isinstance(req.get("speed"), (int, float)) and 0.6 <= req["speed"] <= 1.6:
        speed = round(float(req["speed"]), 2)
    why: list[str] = []
    try:
        got, _ = voice.speak([line], who, speed, folder, say, why, again=True)
    finally:
        if who.get("engine") == "aivis":
            aivis.stay()
    return {"file": got[line]["file"]} if got else {"error": " ".join(["That voice could not be played.", *(why or ["Choose another one."])])}


def like(req: dict) -> dict:
    from studio import voice

    try:
        return {"liked": voice.like(str(req.get("lang") or ""), str(req.get("id") or ""))}
    except ValueError as err:
        return {"error": str(err)}


def add(req: dict) -> dict:
    """A voice of the service's own library, by its ID: {service, voice, name}; {forget: id} takes it out of the list."""
    from studio import paid_voice

    try:
        if req.get("forget"):
            paid_voice.forget(str(req["forget"]))
            return {"id": ""}
        return {"id": paid_voice.add(str(req.get("service") or ""), str(req.get("voice") or ""), str(req.get("name") or ""))}
    except ValueError as err:
        return {"error": str(err)}


def everything() -> dict:
    """What there is, for a page or an assistant: every voice that can read now, per language, and what can be fetched."""
    from studio import paid_voice, voice

    return {"voices": voice.voices(paid=False) + [v for lang in ("ja", "en") for v in paid_voice.voices(lang)], "liked": voice.liked(), "paid": paid_voice.services()}


def main(argv: list[str]) -> int:
    """python -m studio.natural_voice status|remove|sample|like|add, JSON on stdin (server/review.mjs pyJson). Installing is a
    job: python -m studio voice install."""
    action = argv[0] if argv else "status"
    req = json.loads((sys.stdin.read() if not sys.stdin.isatty() else "") or "{}")
    from studio import voice_models

    if action in ("sample", "like", "add"):
        print(json.dumps({"sample": sample, "like": like, "add": add}[action](req), ensure_ascii=False))
        return 0
    if action == "remove" and req.get("engine") in voice_models.ENGINES:
        voice_models.remove(req["engine"])
    out = remove() if action == "remove" and not req.get("engine") else status()
    print(json.dumps({**out, "engines": voice_models.status(), **everything()}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv[1:]))
