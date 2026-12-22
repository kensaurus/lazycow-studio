"""
FILE: py/studio/lock.py
PURPOSE: One program at a time: two processes of the studio that would do the same thing at once take turns.
OVERVIEW: with only(folder, "name.lock", seconds) as mine: ... mine is False when it did not come free in time.
NOTES: The system frees the lock when its program ends, however that happens, so nothing is left behind by a crash.
"""
from __future__ import annotations

import contextlib
import os
import time
from pathlib import Path


@contextlib.contextmanager
def only(folder: Path, name: str, wait: float):
    f, mine, end = open(folder / name, "a+b"), False, time.monotonic() + wait  # noqa: SIM115
    try:
        while not mine:
            try:
                _lock(f, True)
                mine = True
            except OSError:
                if time.monotonic() >= end:
                    break
                time.sleep(0.1)
        yield mine
    finally:
        if mine:
            with contextlib.suppress(OSError):
                _lock(f, False)
        f.close()


def _lock(f, on: bool) -> None:
    if os.name == "nt":
        import msvcrt

        f.seek(0)
        msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK if on else msvcrt.LK_UNLCK, 1)
    else:
        import fcntl

        fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB if on else fcntl.LOCK_UN)
