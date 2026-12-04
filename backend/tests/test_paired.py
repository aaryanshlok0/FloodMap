import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from flood_rescue.generator.paired_generator import generate_pair
from flood_rescue.graph.graph_builder import ground_truth


def test_exactly_one_change():
    a, b, edge, o, m, gta, gtb = generate_pair(seed=10, difficulty="easy")
    # compare roads
    ra = {r.id: r for r in a.roads}
    rb = {r.id: r for r in b.roads}
    diffs = [rid for rid in ra if ra[rid].status != rb[rid].status or ra[rid].type != rb[rid].type]
    assert diffs == [edge]


def test_others_identical():
    a, b, edge, o, m, gta, gtb = generate_pair(seed=11, difficulty="easy")
    # grid, houses, hospital same
    assert a.grid.model_dump() == b.grid.model_dump()
    assert [h.model_dump() for h in a.houses] == [h.model_dump() for h in b.houses]
    assert a.hospital == b.hospital


def test_answer_differs():
    a, b, edge, o, m, gta, gtb = generate_pair(seed=12, difficulty="medium")
    assert set(gta["reachable_houses"]) != set(gtb["reachable_houses"])


def test_edge_critical():
    a, b, edge, o, m, gta, gtb = generate_pair(seed=13, difficulty="medium")
    # changed edge should be in roads
    assert any(r.id == edge for r in a.roads)


def test_changed_road_is_visible():
    """The changed road must be drawn, so the pair is answerable from the image."""
    from PIL import ImageChops

    from flood_rescue.renderer.map_renderer import render_scene

    a, b, edge, o, m, gta, gtb = generate_pair(seed=10, difficulty="easy")
    ia, ib = render_scene(a), render_scene(b)
    # Skip the map title, which always differs by the A/B suffix.
    diff = ImageChops.difference(ia, ib).crop((0, 60, ia.width, ia.height)).convert("L")
    changed_pixels = sum(diff.histogram()[10:])
    assert changed_pixels > 100, f"changed road {edge} is invisible in the rendered pair"
