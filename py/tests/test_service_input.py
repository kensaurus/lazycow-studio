"""
FILE: py/tests/test_service_input.py
PURPOSE: The footage service's requests are read by the service alone. A program it starts (ffmpeg reads its input) once
         swallowed the request waiting behind the one being answered, and whoever asked waited ten minutes.
"""
import subprocess
import sys
from pathlib import Path

GREEDY = "import subprocess, sys; subprocess.run([sys.executable, '-c', 'import sys; sys.stdin.buffer.read()'], capture_output=True)"


def _read(first: str) -> str:
    """Two requests in the pipe; a child that reads its whole input is started before they are read."""
    code = f"import sys; sys.path.insert(0, {str(Path(__file__).parents[1])!r})\n{first}\n{GREEDY}\nprint([x.strip() for x in requests])"
    return subprocess.run([sys.executable, "-c", code], input="one\ntwo ✓\n", capture_output=True, encoding="utf-8",
                          env={**__import__("os").environ, "PYTHONUTF8": "1"}, timeout=60).stdout.strip()


def test_a_program_the_service_starts_cannot_read_the_next_request():
    assert _read("from studio.service import own_stdin; requests = own_stdin()") == "['one', 'two ✓']"


def test_without_it_the_requests_are_lost():
    """The fault itself, so this test cannot pass for another reason."""
    assert _read("requests = sys.stdin") == "[]"
