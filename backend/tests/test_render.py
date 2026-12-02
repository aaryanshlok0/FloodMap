import sys, os
sys.path.insert(0, os.path.dirname(os.path.dirname(__file__)))

from flood_rescue.generator.map_generator import generate_scene
from flood_rescue.renderer.map_renderer import render_scene, render_to_bytes
from PIL import Image


def test_render_valid():
    scene = generate_scene(seed=7, difficulty="easy")
    img = render_scene(scene)
    assert isinstance(img, Image.Image)
    assert img.width > 0 and img.height > 0
    b = render_to_bytes(scene)
    assert len(b) > 1000


def test_rotation():
    scene = generate_scene(seed=8, difficulty="easy", rotation=90)
    img = render_scene(scene)
    assert img.width == scene.visual_config.map_width
