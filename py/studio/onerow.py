"""
FILE: py/studio/onerow.py
PURPOSE: The rows of a headline as one row of text (titles, captions, lists).
OVERVIEW: Japanese rows join with nothing between them; two Latin words need their space back ("Coffee,\\nmade slowly."
          was titled "Coffee,made slowly.").
USAGE: from studio.onerow import one_row
"""

from __future__ import annotations

import re

_BETWEEN_LATIN = re.compile(r"(?<=[!-~\u00a1-\u024f])[ \t]*\n[ \t]*(?=[!-~\u00a1-\u024f])")


def one_row(text: str) -> str:
    return _BETWEEN_LATIN.sub(" ", text).replace("\n", "")
