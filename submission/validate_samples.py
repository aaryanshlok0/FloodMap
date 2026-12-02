from __future__ import annotations

import json
import subprocess
import sys
from pathlib import Path

from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

from flood_rescue.graph.graph_builder import ground_truth

SAMPLES = ROOT / "submission" / "sample_tasks"
REPORT = ROOT / "submission" / "validation" / "validation_results.json"

results = []
all_ok = True

for task_dir in sorted(p for p in SAMPLES.iterdir() if p.is_dir()):
    task_path = task_dir / "task.json"
    image_path = task_dir / "image.png"
    entry = {"task": task_dir.name, "checks": {}}
    try:
        task = json.loads(task_path.read_text(encoding="utf-8"))
        entry["checks"]["task_json_valid"] = True
    except Exception as e:
        entry["checks"]["task_json_valid"] = str(e)
        all_ok = False
        results.append(entry)
        continue

    # image
    try:
        img = Image.open(image_path)
        img.load()
        entry["checks"]["image_opens"] = True
        entry["checks"]["image_size"] = list(img.size)
        entry["checks"]["image_mode"] = img.mode
    except Exception as e:
        entry["checks"]["image_opens"] = str(e)
        all_ok = False

    # question
    entry["checks"]["question_present"] = bool(task.get("question"))
    if not entry["checks"]["question_present"]:
        all_ok = False

    # ground truth recomputation
    try:
        from flood_rescue.schemas.scene import Scene
        scene = Scene.model_validate(task["scene"])
        recomputed = ground_truth(scene)
        entry["checks"]["ground_truth_recomputes"] = True
        entry["checks"]["ground_truth_matches"] = recomputed == task["ground_truth"]
        if not entry["checks"]["ground_truth_matches"]:
            all_ok = False
    except Exception as e:
        entry["checks"]["ground_truth_recomputes"] = str(e)
        all_ok = False

    # answer consistency
    try:
        gt = task["ground_truth"]
        ans = task["expected_answer"]
        qtype = task["question_type"]
        if qtype == "accessibility":
            ok = ans.get("reachable_houses") == gt["reachable_houses"]
        elif qtype == "inaccessibility":
            ok = ans.get("unreachable_houses") == gt["unreachable_houses"]
        elif qtype == "destination":
            house = task["metadata"].get("destination_house") or task.get("destination_house")
            # destination house is not stored separately; infer from question text
            import re
            m = re.search(r"House ([A-Za-z0-9]+)", task["question"])
            house = m.group(1) if m else None
            ok = ans.get("reachable") == (house in gt["reachable_houses"]) if house else False
        else:
            ok = True
        entry["checks"]["answer_consistent"] = ok
        if not ok:
            all_ok = False
    except Exception as e:
        entry["checks"]["answer_consistent"] = str(e)
        all_ok = False

    results.append(entry)

# pytest
pytest_proc = subprocess.run(
    [sys.executable, "-m", "pytest", "-q"],
    cwd=BACKEND,
    capture_output=True,
    text=True,
)
pytest_summary = pytest_proc.stdout.strip().splitlines()[-1] if pytest_proc.stdout.strip() else ""
pytest_ok = pytest_proc.returncode == 0

# image folder validation summary
image_dir = ROOT / "flood_maps"
image_files = list(image_dir.glob("*.png")) if image_dir.exists() else []
image_check = {
    "directory": str(image_dir),
    "count": len(image_files),
    "all_open": True,
}
for f in image_files:
    try:
        im = Image.open(f)
        im.load()
    except Exception:
        image_check["all_open"] = False
        break

report = {
    "all_sample_checks_passed": all_ok,
    "sample_tasks": results,
    "pytest": {
        "returncode": pytest_proc.returncode,
        "summary": pytest_summary,
        "passed": pytest_ok,
    },
    "generated_image_folder": image_check,
}

REPORT.parent.mkdir(parents=True, exist_ok=True)
REPORT.write_text(json.dumps(report, indent=2), encoding="utf-8")
print(json.dumps(report, indent=2))