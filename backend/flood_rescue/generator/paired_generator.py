from __future__ import annotations

import copy
import random
from typing import Any, Dict, Optional, Tuple

from flood_rescue.generator.map_generator import generate_scene
from flood_rescue.graph.graph_builder import ground_truth, is_blocked
from flood_rescue.schemas.scene import RoadSegment, RoadStatus, RoadType, Scene


def _scene_copy_with_edge_flooded(scene: Scene, edge_id: str) -> Scene:
    s = copy.deepcopy(scene)
    for rd in s.roads:
        if rd.id == edge_id:
            rd.type = RoadType.flooded
            rd.status = RoadStatus.flooded
            rd.is_blocked = True
    s.task_id = scene.task_id + "_B"
    s.metadata = dict(s.metadata or {})
    s.metadata["variant"] = "B"
    s.metadata["changed_edge_id"] = edge_id
    return s


def find_critical_edge(scene: Scene) -> Optional[str]:
    base_gt = ground_truth(scene)
    base_set = set(base_gt["reachable_houses"])
    # candidate open, non-driveway? allow all open roads
    candidates = [
        rd for rd in scene.roads
        if not is_blocked(rd)
        and "shelter_" not in rd.from_node and "shelter_" not in rd.to_node
    ]
    # prefer roads that are not driveways? but driveways can be critical
    random.Random(scene.seed).shuffle(candidates)
    for rd in candidates:
        variant = _scene_copy_with_edge_flooded(scene, rd.id)
        vgt = ground_truth(variant)
        if set(vgt["reachable_houses"]) != base_set:
            return rd.id
    return None


def generate_pair(
    seed: int,
    difficulty: str = "medium",
    max_attempts: int = 50,
    **config: Any,
) -> Tuple[Scene, Scene, str, str, str, Dict[str, Any], Dict[str, Any]]:
    attempt = 0
    cur_seed = seed
    while attempt < max_attempts:
        scene = generate_scene(seed=cur_seed, difficulty=difficulty, task_id=f"flood_{cur_seed}", **config)
        edge_id = find_critical_edge(scene)
        if edge_id is not None:
            scene_a = copy.deepcopy(scene)
            scene_a.task_id = f"flood_{cur_seed}_A"
            scene_a.metadata = dict(scene_a.metadata or {})
            scene_a.metadata["variant"] = "A"
            scene_b = _scene_copy_with_edge_flooded(scene_a, edge_id)
            scene_b.task_id = f"flood_{cur_seed}_B"
            # fix task ids
            scene_a.task_id = f"flood_{cur_seed}_A"
            scene_b.task_id = f"flood_{cur_seed}_B"
            gt_a = ground_truth(scene_a)
            gt_b = ground_truth(scene_b)
            if set(gt_a["reachable_houses"]) != set(gt_b["reachable_houses"]):
                return scene_a, scene_b, edge_id, "open", "flooded", gt_a, gt_b
        attempt += 1
        cur_seed = seed + attempt * 997
    raise RuntimeError("Could not find critical edge after attempts")
