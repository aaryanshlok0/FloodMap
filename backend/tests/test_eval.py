import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from flood_rescue.evaluation.response_parser import parse_response, normalize_ids
from flood_rescue.evaluation.scoring import score_prediction


def test_parse_json():
    r = parse_response('{"reachable_houses": ["A", "C"], "reasoning_summary": "x"}', {"A","B","C"})
    assert r["reachable_houses"] == ["A", "C"]
    assert r["valid"] is True


def test_invalid_json():
    r = parse_response("not json", {"A"})
    assert r["valid"] is False
    assert r["error"] == "invalid_json"


def test_invalid_ids():
    r = parse_response('{"reachable_houses": ["Z"]}', {"A"})
    assert r["valid"] is False


def test_scoring():
    m = score_prediction(["A", "C"], ["A", "B", "C"], {"A","B","C"})
    assert m["exact_set_accuracy"] == 0.0
    assert m["recall"] < 1.0
    m2 = score_prediction(["A", "B", "C"], ["A", "B", "C"], {"A","B","C"})
    assert m2["exact_set_accuracy"] == 1.0
    assert m2["f1"] == 1.0


def test_extra_text():
    r = parse_response('Here is answer: {"reachable_houses": ["A"]} end', {"A"})
    assert r["reachable_houses"] == ["A"]
