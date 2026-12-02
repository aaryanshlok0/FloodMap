from __future__ import annotations

import random
from typing import Any, Dict, List, Optional, Tuple

from flood_rescue.schemas.scene import (
    Difficulty, GridSpec, HouseSpec, RoadSegment, RoadStatus, RoadType, Scene, VisualConfig,
)


def difficulty_defaults(difficulty: str) -> Dict[str, Any]:
    d = difficulty.lower()
    if d == "easy":
        return dict(grid=5, houses=(4, 6), bridges=(1, 2), rivers=1, flooded=(1, 3), label_density="low")
    if d == "hard":
        return dict(grid=9, houses=(8, 12), bridges=(2, 4), rivers=(1, 3), flooded=(4, 8), label_density="high")
    return dict(grid=7, houses=(5, 10), bridges=(1, 3), rivers=(1, 2), flooded=(2, 6), label_density="normal")


def _node_id(r: int, c: int) -> str:
    return f"N_{r}_{c}"


def generate_scene(
    seed: int,
    difficulty: str = "medium",
    grid_rows: Optional[int] = None,
    grid_cols: Optional[int] = None,
    num_houses: Optional[int] = None,
    num_bridges: Optional[int] = None,
    num_rivers: Optional[int] = None,
    num_flooded: Optional[int] = None,
    rotation: int = 0,
    label_density: Optional[str] = None,
    map_width: int = 800,
    map_height: int = 800,
    task_id: Optional[str] = None,
) -> Scene:
    rng = random.Random(seed)
    dd = difficulty_defaults(difficulty)
    rows = grid_rows or dd["grid"]
    cols = grid_cols or dd["grid"]
    if num_houses is None:
        num_houses = rng.randint(*dd["houses"])
    if num_bridges is None:
        num_bridges = rng.randint(*dd["bridges"])
    if num_rivers is None:
        num_rivers = rng.randint(*dd["rivers"]) if isinstance(dd["rivers"], tuple) else dd["rivers"]
    if num_flooded is None:
        num_flooded = rng.randint(*dd["flooded"])
    if label_density is None:
        label_density = dd["label_density"]

    # Rivers: horizontal bands
    rivers: List[Dict[str, Any]] = []
    river_rows = set()
    for _ in range(num_rivers):
        rr = rng.randint(1, rows - 2)
        river_rows.add(rr)
        rivers.append({"orientation": "horizontal", "index": rr, "width": 1})
    # ensure at least
    if not rivers:
        rivers.append({"orientation": "horizontal", "index": rows // 2, "width": 1})
        river_rows.add(rows // 2)

    # Build grid edges
    roads: List[RoadSegment] = []
    road_counter = [0]

    def new_road_id() -> str:
        road_counter[0] += 1
        return f"R{road_counter[0]:04d}"

    # horizontal edges
    for r in range(rows):
        for c in range(cols - 1):
            src = _node_id(r, c)
            tgt = _node_id(r, c + 1)
            crosses = r in river_rows
            if crosses:
                rt = RoadType.bridge
            else:
                rt = RoadType.normal
            roads.append(RoadSegment(
                id=new_road_id(), from_node=src, to_node=tgt,
                type=rt, status=RoadStatus.open,
                is_bridge=crosses, crosses_water=crosses,
            ))
    # vertical edges
    for r in range(rows - 1):
        for c in range(cols):
            src = _node_id(r, c)
            tgt = _node_id(r + 1, c)
            crosses = c in {rr for rr in []}  # vertical rivers not used; keep false
            # mark vertical crossing if a river column? none
            roads.append(RoadSegment(
                id=new_road_id(), from_node=src, to_node=tgt,
                type=RoadType.normal, status=RoadStatus.open,
                is_bridge=False, crosses_water=False,
            ))

    # Convert some bridges to closed based on num_bridges? We have fixed bridge count from crossing rivers.
    # Ensure number of bridges roughly num_bridges by toggling some crossing edges to closed_bridge? 
    # Instead: randomly mark some bridge edges as closed_bridge type with status closed, but keep at least one open.
    bridge_edges = [rd for rd in roads if rd.is_bridge]
    # If too few bridges, promote some normal edges crossing nothing? skip
    # Mark closed bridges
    closed_count = max(0, len(bridge_edges) - num_bridges)
    if closed_count > 0 and bridge_edges:
        chosen = rng.sample(bridge_edges, min(closed_count, len(bridge_edges)))
        for rd in chosen:
            rd.type = RoadType.closed_bridge
            rd.status = RoadStatus.closed
            rd.is_blocked = True

    # Houses
    house_ids = [chr(ord("A") + i) for i in range(num_houses)]
    # ensure uniqueness if >26
    if num_houses > 26:
        house_ids = [f"H{i}" for i in range(num_houses)]
    houses: List[HouseSpec] = []
    house_access_nodes: Dict[str, str] = {}
    # choose distinct intersections for houses
    all_intersections = [_node_id(r, c) for r in range(rows) for c in range(cols)]
    rng.shuffle(all_intersections)
    chosen_intersections = all_intersections[:num_houses]
    for hid, inter in zip(house_ids, chosen_intersections):
        access = f"house_{hid}_access"
        houses.append(HouseSpec(id=hid, access_node=access))
        house_access_nodes[hid] = access
        # driveway edge
        roads.append(RoadSegment(
            id=new_road_id(), from_node=access, to_node=inter,
            type=RoadType.driveway, status=RoadStatus.open,
            is_bridge=False, crosses_water=False,
        ))

    # Hospital
    hospital_inter = rng.choice(all_intersections[num_houses:]) if len(all_intersections) > num_houses else all_intersections[0]
    hospital_access = "hospital_access"
    roads.append(RoadSegment(
        id=new_road_id(), from_node=hospital_access, to_node=hospital_inter,
        type=RoadType.driveway, status=RoadStatus.open,
        is_bridge=False, crosses_water=False,
    ))

    # Flood some roads: choose non-driveway? allow any except maybe hospital driveway. Ensure not all.
    candidate_roads = [rd for rd in roads if rd.type not in (RoadType.closed_bridge,)]
    # avoid flooding hospital driveway? allow but maybe keep
    rng.shuffle(candidate_roads)
    flooded_ids = set()
    flooded_count = 0
    for rd in candidate_roads:
        if flooded_count >= num_flooded:
            break
        # don't flood driveways of hospital? allow houses driveways for challenge
        rd.type = RoadType.flooded
        rd.status = RoadStatus.flooded
        rd.is_blocked = True
        flooded_ids.add(rd.id)
        flooded_count += 1

    nodes = sorted(set(
        [_node_id(r, c) for r in range(rows) for c in range(cols)]
        + [h.access_node for h in houses]
        + [hospital_access]
    ))

    scene = Scene(
        task_id=task_id or f"flood_{seed}",
        seed=seed,
        difficulty=difficulty,
        grid=GridSpec(rows=rows, columns=cols),
        hospital={"id": "HOSPITAL", "access_node": hospital_access},
        houses=houses,
        roads=roads,
        nodes=nodes,
        flood_zones=[],
        rivers=rivers,
        bridges=[rd.id for rd in roads if rd.is_bridge],
        visual_config=VisualConfig(rotation=rotation, label_density=label_density, map_width=map_width, map_height=map_height),
        metadata={
            "house_access_nodes": house_access_nodes,
            "hospital_intersection": hospital_inter,
            "flooded_road_ids": list(flooded_ids),
        },
    )
    return scene
