from __future__ import annotations

import json
import sys
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BACKEND = ROOT / "backend"
sys.path.insert(0, str(BACKEND))

from flood_rescue.generator.map_generator import generate_scene
from flood_rescue.generator.paired_generator import generate_pair
from flood_rescue.graph.graph_builder import ground_truth
from flood_rescue.questions.question_generator import generate_question
from flood_rescue.renderer.map_renderer import render_to_file

OUT = ROOT / "submission" / "sample_tasks"
OUT.mkdir(parents=True, exist_ok=True)


def write_task(task_dir: Path, scene, question_type: str, house: str = "A", paired: bool = False, extra: dict | None = None):
    task_dir.mkdir(parents=True, exist_ok=True)
    image_name = "image.png"
    image_path = task_dir / image_name
    render_to_file(scene, str(image_path))

    gt = ground_truth(scene)
    q = generate_question(scene, question_type, house=house)

    if question_type == "accessibility":
        answer = {"reachable_houses": gt["reachable_houses"], "reasoning_summary": "Derived from the unblocked road graph in the generated scene."}
    elif question_type == "inaccessibility":
        answer = {"unreachable_houses": gt["unreachable_houses"], "reasoning_summary": "Derived from the unblocked road graph in the generated scene."}
    elif question_type == "destination":
        answer = {"reachable": house in gt["reachable_houses"], "reasoning_summary": f"Ground truth reachability for House {house}."}
    else:
        answer = {}

    payload = {
        "task_id": scene.task_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "image_file": image_name,
        "question_type": q["question_type"],
        "question": q["question"],
        "expected_answer": answer,
        "ground_truth": gt,
        "metadata": {
            "seed": scene.seed,
            "difficulty": str(scene.difficulty),
            "grid_rows": scene.grid.rows,
            "grid_columns": scene.grid.columns,
            "num_houses": len(scene.houses),
            "num_roads": len(scene.roads),
            "num_bridges": len(scene.bridges),
            "num_flooded_roads": len(scene.metadata.get("flooded_road_ids", [])),
            "rotation": scene.visual_config.rotation,
            "label_density": scene.visual_config.label_density,
            "map_width": scene.visual_config.map_width,
            "map_height": scene.visual_config.map_height,
            "hospital_access_node": scene.hospital["access_node"],
            "house_ids": [h.id for h in scene.houses],
            "variant": scene.metadata.get("variant"),
            "changed_edge_id": scene.metadata.get("changed_edge_id"),
        },
        "scene": scene.model_dump(by_alias=True),
    }
    if extra:
        payload.update(extra)
    (task_dir / "task.json").write_text(json.dumps(payload, indent=2), encoding="utf-8")
    return payload


# 1. Basic accessibility task
scene = generate_scene(seed=202501, difficulty="easy", rotation=0, map_width=800, map_height=800, task_id="flood_submission_accessibility")
write_task(OUT / "task_accessibility_easy", scene, "accessibility")

# 2. Single-destination task
scene2 = generate_scene(seed=202502, difficulty="hard", rotation=0, map_width=900, map_height=900, task_id="flood_submission_destination")
target_house = scene2.houses[1].id if len(scene2.houses) > 1 else scene2.houses[0].id
write_task(OUT / "task_destination_hard", scene2, "destination", house=target_house)

# 3. Paired counterfactual task
scene_a, scene_b, edge_id, orig, mod, gt_a, gt_b = generate_pair(
    seed=202503,
    difficulty="medium",
    rotation=0,
    map_width=800,
    map_height=800,
)
scene_a.visual_config.rotation = 0
scene_b.visual_config.rotation = 0
write_task(OUT / "task_paired_counterfactual_A", scene_a, "accessibility", extra={
    "paired_task_id": scene_b.task_id,
    "changed_edge_id": edge_id,
    "original_status": orig,
    "modified_status": mod,
    "counterfactual_ground_truth": gt_b,
})
write_task(OUT / "task_paired_counterfactual_B", scene_b, "accessibility", extra={
    "paired_task_id": scene_a.task_id,
    "changed_edge_id": edge_id,
    "original_status": orig,
    "modified_status": mod,
    "base_ground_truth": gt_a,
})

print("Built sample tasks in", OUT)