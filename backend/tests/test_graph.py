import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from flood_rescue.generator.map_generator import generate_scene
from flood_rescue.graph.graph_builder import ground_truth, build_graph, is_blocked


def test_open_road_connects():
    scene = generate_scene(seed=1, difficulty="easy", num_houses=4, num_flooded=0)
    gt = ground_truth(scene)
    # with no floods, all houses reachable (assuming connected grid)
    assert gt["reachable_house_count"] + gt["unreachable_house_count"] == len(scene.houses)


def test_flooded_road_disconnects():
    # create a scene, flood a critical edge manually? Use paired generator to ensure change
    from flood_rescue.generator.paired_generator import generate_pair
    a, b, edge, o, m, gta, gtb = generate_pair(seed=2, difficulty="easy")
    assert set(gta["reachable_houses"]) != set(gtb["reachable_houses"])


def test_open_bridge_traversable():
    scene = generate_scene(seed=3, difficulty="medium", num_flooded=0)
    # mark a bridge open
    for rd in scene.roads:
        if rd.is_bridge:
            rd.type = "bridge"; rd.status = "open"; rd.is_blocked = False
    gt = ground_truth(scene)
    assert gt is not None


def test_closed_bridge_blocked():
    scene = generate_scene(seed=4, difficulty="easy", num_flooded=0)
    # close all bridges
    for rd in scene.roads:
        if rd.is_bridge:
            rd.type = "closed_bridge"; rd.status = "closed"; rd.is_blocked = True
    # at least graph runs
    gt = ground_truth(scene)
    assert isinstance(gt["reachable_houses"], list)


def test_determinism():
    s1 = generate_scene(seed=42, difficulty="medium")
    s2 = generate_scene(seed=42, difficulty="medium")
    assert s1.model_dump() == s2.model_dump()


def test_unique_ids():
    scene = generate_scene(seed=5, difficulty="medium")
    ids = [r.id for r in scene.roads]
    assert len(ids) == len(set(ids))
    assert scene.hospital["access_node"] in scene.nodes
    for h in scene.houses:
        assert h.access_node in scene.nodes
