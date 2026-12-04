from __future__ import annotations

from typing import Dict, List, Optional, Set, Tuple

import networkx as nx

from flood_rescue.schemas.scene import RoadSegment, Scene


def is_blocked(road: RoadSegment) -> bool:
    if road.is_blocked:
        return True
    if road.type in ("flooded", "closed_bridge"):
        return True
    if road.status in ("flooded", "closed"):
        return True
    return False


def build_graph(scene: Scene, include_blocked: bool = False) -> nx.Graph:
    G = nx.Graph()
    for n in scene.nodes:
        G.add_node(n)
    # ensure hospital/house access nodes present
    G.add_node(scene.hospital["access_node"])
    for h in scene.houses:
        G.add_node(h.access_node)
    for inter in [f"N_{r}_{c}" for r in range(scene.grid.rows) for c in range(scene.grid.columns)]:
        G.add_node(inter)

    for road in scene.roads:
        if (not include_blocked) and is_blocked(road):
            continue
        u = road.from_node if hasattr(road, "from_node") else road.from_node
        # RoadSegment uses from_node/to_node
        src = road.from_node
        tgt = road.to_node
        if src not in G:
            G.add_node(src)
        if tgt not in G:
            G.add_node(tgt)
        G.add_edge(src, tgt, edge_id=road.id, road_type=road.type, status=road.status,
                    length=road.length, travel_time=road.travel_time)
    return G


def reachable_nodes(scene: Scene) -> Set[str]:
    G = build_graph(scene)
    src = scene.hospital["access_node"]
    if src not in G:
        return set()
    return set(nx.node_connected_component(G, src))


def ground_truth(scene: Scene) -> Dict[str, Any]:
    reach = reachable_nodes(scene)
    reachable_houses: List[str] = []
    unreachable_houses: List[str] = []
    shortest_paths: Dict[str, List[str]] = {}
    for h in scene.houses:
        if h.access_node in reach:
            reachable_houses.append(h.id)
        else:
            unreachable_houses.append(h.id)
    # shortest paths
    G = build_graph(scene)
    src = scene.hospital["access_node"]
    for h in scene.houses:
        if h.access_node in reach:
            try:
                path = nx.shortest_path(G, src, h.access_node, weight="travel_time")
                shortest_paths[h.id] = path
            except Exception:
                shortest_paths[h.id] = []
    reachable_houses_sorted = sorted(reachable_houses)
    unreachable_houses_sorted = sorted(unreachable_houses)
    return {
        "task_id": scene.task_id,
        "reachable_houses": reachable_houses_sorted,
        "unreachable_houses": unreachable_houses_sorted,
        "reachable_house_count": len(reachable_houses_sorted),
        "unreachable_house_count": len(unreachable_houses_sorted),
        "shortest_paths": shortest_paths,
    }
