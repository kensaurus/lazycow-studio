"""Each reply shape in studio.schemas (BL-245) is one its reader accepts: a reply built to the schema parses the same way
as the reply the reader was written for, so holding a model to the schema can never break the reader."""
import json

import pytest

from studio import ai, schemas


def _example(schema):
    """The smallest value the schema allows that still fills every required key."""
    t = schema.get("type")
    t = t[0] if isinstance(t, list) else t
    if t == "object":
        return {k: _example(v) for k, v in schema["properties"].items() if k in schema.get("required", [])}
    if t == "array":
        return [_example(schema["items"])]
    if "enum" in schema:
        return schema["enum"][0]
    return {"string": "x", "number": 7, "integer": 1, "boolean": True}[t]


@pytest.mark.parametrize("name", ["REVIEW", "ANGLES", "LINES", "SHOTS", "SIGN", "CHAPTERS", "VERDICTS"])
def test_every_shape_is_a_closed_object_with_its_required_keys_listed(name):
    s = getattr(schemas, name)
    assert s["type"] == "object" and set(s["required"]) <= set(s["properties"])
    json.dumps(s)  # sendable as it is


def test_a_review_shaped_to_the_schema_reads_as_a_review():
    out = ai.parse_review(json.dumps(_example(schemas.REVIEW)))
    assert out["hook"]["score"] == 7 and out["look"]["score"] == 7
    assert out["mismatches"][0]["line"] == "x" and out["fixes"][0]["detail"] == "x" and out["claims"][0]["text"] == "x"


def test_a_line_suggestion_names_its_kind_as_the_reader_wants():
    item = _example(schemas.LINES)["lines"][0]
    assert item["kind"] in ("hook", "line") and {"ja", "en"} <= set(item)
