from __future__ import annotations

import random
import re
from typing import Any, Dict, List, Optional, Tuple

from flood_rescue.schemas.scene import (
    Difficulty, DistrictSpec, FloodZone, GridSpec, HouseSpec, RoadSegment, RoadStatus,
    RoadType, Scene, ShelterSpec, VisualConfig,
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

    # Districts: the grid is split into four named quadrants so overlays can
    # refer to a region instead of a single intersection.
    districts: List[DistrictSpec] = []
    mid_row = max(1, rows // 2)
    mid_col = max(1, cols // 2)
    quadrant_bounds = [
        ("D1", "Northwest", 0, mid_row - 1, 0, mid_col - 1),
        ("D2", "Northeast", 0, mid_row - 1, mid_col, cols - 1),
        ("D3", "Southwest", mid_row, rows - 1, 0, mid_col - 1),
        ("D4", "Southeast", mid_row, rows - 1, mid_col, cols - 1),
    ]
    for did, name, r0, r1, c0, c1 in quadrant_bounds:
        districts.append(DistrictSpec(
            id=did, name=name, row_start=r0, row_end=max(r0, r1),
            col_start=c0, col_end=max(c0, c1),
        ))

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
                length=1.35 if crosses else 1.0,
                travel_time=1.8 if crosses else 1.0,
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
                length=1.0, travel_time=1.0,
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
            length=0.4, travel_time=0.8,
        ))

    # Hospital
    hospital_inter = rng.choice(all_intersections[num_houses:]) if len(all_intersections) > num_houses else all_intersections[0]
    hospital_access = "hospital_access"
    roads.append(RoadSegment(
        id=new_road_id(), from_node=hospital_access, to_node=hospital_inter,
        type=RoadType.driveway, status=RoadStatus.open,
        is_bridge=False, crosses_water=False,
        length=0.4, travel_time=0.8,
    ))

    # Emergency shelters: each one sits beside an intersection that no house
    # already uses, exposes a capacity and is drawn like a destination.
    shelter_nodes = all_intersections[num_houses + 1:] if len(all_intersections) > num_houses + 1 else []
    shelters: List[ShelterSpec] = []
    srng = random.Random(seed * 7919 + 13)
    for si, inter in enumerate(shelter_nodes[:max(1, rows // 3)]):
        sid = f"S{si + 1}"
        access = f"shelter_{sid}_access"
        shelters.append(ShelterSpec(
            id=sid, access_node=access, capacity=srng.choice([40, 60, 80, 100, 120, 160]),
        ))
        roads.append(RoadSegment(
            id=new_road_id(), from_node=access, to_node=inter,
            type=RoadType.driveway, status=RoadStatus.open,
            is_bridge=False, crosses_water=False,
            length=0.4, travel_time=0.8,
        ))

    # Flood some roads: choose non-driveway? allow any except maybe hospital driveway. Ensure not all.
    candidate_roads = [
        rd for rd in roads
        if rd.type not in (RoadType.closed_bridge,)
        and "shelter_" not in rd.from_node and "shelter_" not in rd.to_node
    ]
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

    # Flood-zone polygons: a risk rectangle around flooded roads plus a fringe
    # band along each river. Coordinates are grid cells, so the renderer can map
    # them to pixels at any map size or rotation.
    flood_zones: List[FloodZone] = []
    road_by_id = {rd.id: rd for rd in roads}
    grid_roads = [
        rd for rd in (road_by_id[rid] for rid in sorted(flooded_ids))
        if re.fullmatch(r"N_\d+_\d+", rd.from_node) and re.fullmatch(r"N_\d+_\d+", rd.to_node)
    ]
    for zone_index, rd in enumerate(grid_roads[:4], start=1):
        r_from, c_from = map(int, rd.from_node.split("_")[1:])
        r_to, c_to = map(int, rd.to_node.split("_")[1:])
        flood_zones.append(FloodZone(
            id=f"FZ{zone_index}", level="high", source="flooded_road",
            row_start=min(r_from, r_to) - 0.4, row_end=max(r_from, r_to) + 0.4,
            col_start=min(c_from, c_to) - 0.4, col_end=max(c_from, c_to) + 0.4,
        ))
    for zone_index, rv in enumerate(rivers, start=len(flood_zones) + 1):
        row = rv.get("index", rows // 2)
        flood_zones.append(FloodZone(
            id=f"FZ{zone_index}", level="fringe", source="river",
            row_start=row - 0.5, row_end=row + 0.5,
            col_start=-0.2, col_end=cols - 0.8,
        ))

    nodes = sorted(set(
        [_node_id(r, c) for r in range(rows) for c in range(cols)]
        + [h.access_node for h in houses]
        + [s.access_node for s in shelters]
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
        flood_zones=flood_zones,
        rivers=rivers,
        bridges=[rd.id for rd in roads if rd.is_bridge],
        shelters=shelters,
        districts=districts,
        visual_config=VisualConfig(rotation=rotation, label_density=label_density, map_width=map_width, map_height=map_height),
        metadata={
            "house_access_nodes": house_access_nodes,
            "hospital_intersection": hospital_inter,
            "flooded_road_ids": list(flooded_ids),
        },
    )
    return scene
