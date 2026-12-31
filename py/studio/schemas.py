"""
FILE: py/studio/schemas.py
PURPOSE: The JSON shape each AI question expects back, as JSON Schema, so your own model server (Ollama, LM Studio,
         vLLM, llama.cpp) is held to that shape instead of being asked for "some JSON" (BL-245).
OVERVIEW: One constant per question, named for what it answers. Each lists only the keys its caller reads (the reader
          still cleans and caps every value: a schema shapes the reply, it does not make it true). Sent as
          response_format json_schema by openai_chat.json_formats(); a server that refuses a schema is asked again with
          plain JSON mode, then in plain text.
DEPENDENCIES: none
USAGE: from studio.schemas import REVIEW; vision_json(..., schema=REVIEW) / research._llm(..., schema=ANGLES)
NOTES: Keep each shape in step with its reader: ai.parse_review (REVIEW), research._llm_angles (ANGLES),
       wording.suggest_lines (LINES), shotwords._ai_english (SHOTS), vlog place_hints (SIGN), vlog names (CHAPTERS),
       vlog caption check (VERDICTS). py/tests/test_schemas.py checks each against a reply its reader accepts.
"""
from __future__ import annotations


def _obj(props: dict, required: list[str] | None = None) -> dict:
    return {"type": "object", "properties": props, "required": list(props) if required is None else required}


_STR = {"type": "string"}
_STR_OR_NULL = {"type": ["string", "null"]}
_STRS = {"type": "array", "items": _STR}
_SCORE = _obj({"score": {"type": "number", "minimum": 0, "maximum": 10}, "notes": _STR})

# The AI reviewer (video or still frames): ai.parse_review.
REVIEW = _obj({
    "hook": _SCORE,
    "look": _SCORE,
    "mismatches": {"type": "array", "items": _obj({"line": _STR, "at": {"type": ["number", "null"]}, "shows": _STR, "why": _STR})},
    "claims": {"type": "array", "items": _obj({"text": _STR, "why": _STR})},
    "fixes": {"type": "array", "items": _obj({"action": _STR, "detail": _STR})},
    "summary": _STR,
})

# Post angles in Ideas: research._llm_angles (an angle without a source URL it was given is dropped there).
ANGLES = _obj({"angles": {"type": "array", "items": _obj({"title": _STR, "why": _STR, "sources": _STRS})}})

# Suggested lines for the word bank: wording.suggest_lines (the bank keeps a Japanese and an English form of each line).
LINES = _obj({"lines": {"type": "array", "items": _obj({
    "ja": _STR, "en": _STR, "kind": {"type": "string", "enum": ["hook", "line"]}, "from": _STR}, ["ja", "en", "kind"])}})

# Lines written again so that they sound like a person: tells.humanize.
REWRITES = _obj({"lines": {"type": "array", "items": _obj({"n": {"type": "integer"}, "text": _STR}, ["n", "text"])}})

# Notes about what to film, as picture-search phrases: shotwords._ai_english.
SHOTS = _obj({"shots": _STRS})

# A signboard read on a long video's day: vlog place hints.
SIGN = _obj({"place": _STR_OR_NULL, "read": _STR_OR_NULL})

# Chapter names, captions and titles of one part of a long video: vlog names.
CHAPTERS = _obj({"chapters": _STRS, "captions": _STRS, "title": _STR, "summary": _STR, "hook": _STR, "thumb": _STR},
                ["chapters", "captions", "title"])

# Captions checked against their pictures: vlog caption check.
VERDICTS = _obj({"verdicts": {"type": "array", "items": _obj({"n": {"type": "integer"}, "true": {"type": "boolean"}, "fix": _STR}, ["n", "true"])}})
