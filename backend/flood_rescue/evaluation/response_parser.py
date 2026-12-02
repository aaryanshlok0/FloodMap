from __future__ import annotations

import json
import re
from typing import Any, Dict, Optional


def extract_json(text: str) -> Optional[Dict[str, Any]]:
    if not text:
        return None
    text = text.strip()
    # try direct
    try:
        return json.loads(text)
    except Exception:
        pass
    # find fenced code block
    m = re.search(r"```(?:json)?\s*(\{.*?\})\s*```", text, re.DOTALL)
    if m:
        try:
            return json.loads(m.group(1))
        except Exception:
            pass
    # find first {...}
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if m:
        try:
            return json.loads(m.group(0))
        except Exception:
            pass
    return None


def normalize_ids(values) -> list:
    out = []
    if not isinstance(values, list):
        return out
    for v in values:
        if v is None:
            continue
        s = str(v).strip().upper()
        # strip house prefix
        s = s.replace("HOUSE ", "").replace("HOUSE_", "").strip()
        if s:
            out.append(s)
    # dedup preserving order
    seen = set()
    dedup = []
    for v in out:
        if v not in seen:
            seen.add(v)
            dedup.append(v)
    return dedup


def parse_response(text: str, valid_ids: Optional[set] = None) -> Dict[str, Any]:
    data = extract_json(text)
    result = {
        "raw": text,
        "json": data,
        "reachable_houses": [],
        "reasoning_summary": "",
        "valid": False,
        "error": None,
    }
    if data is None:
        result["error"] = "invalid_json"
        return result
    # accept multiple keys
    houses = None
    for key in ("reachable_houses", "reachable", "houses", "answer"):
        if key in data:
            houses = data.get(key)
            break
    if houses is None and isinstance(data, dict):
        # maybe boolean for destination; keep
        pass
    result["reachable_houses"] = normalize_ids(houses) if houses is not None else []
    result["reasoning_summary"] = str(data.get("reasoning_summary", data.get("reasoning", "")))
    # validity check
    if valid_ids is not None:
        invalid = [h for h in result["reachable_houses"] if h not in valid_ids]
        if invalid:
            result["error"] = "invalid_ids:" + ",".join(invalid)
    result["valid"] = result["error"] is None
    return result
