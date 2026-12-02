from __future__ import annotations

import io
import math
import re
from typing import Dict, List, Tuple

from PIL import Image, ImageDraw, ImageFont

from flood_rescue.schemas.scene import RoadSegment, Scene


def _font(size: int):
    try:
        return ImageFont.truetype("arial.ttf", size)
    except Exception:
        try:
            return ImageFont.truetype("DejaVuSans.ttf", size)
        except Exception:
            return ImageFont.load_default()


def _node_positions(scene: Scene) -> Dict[str, Tuple[float, float]]:
    rows = scene.grid.rows
    cols = scene.grid.columns
    w = scene.visual_config.map_width
    h = scene.visual_config.map_height
    margin = 60
    cell_x = (w - 2 * margin) / max(cols - 1, 1)
    cell_y = (h - 2 * margin) / max(rows - 1, 1)

    pos: Dict[str, Tuple[float, float]] = {}
    for r in range(rows):
        for c in range(cols):
            pos[f"N_{r}_{c}"] = (margin + c * cell_x, margin + r * cell_y)

    # access nodes: connect to intersection via roads
    for road in scene.roads:
        src, tgt = road.from_node, road.to_node
        if src in pos and tgt not in pos:
            pos[tgt] = pos[src]
        if tgt in pos and src not in pos:
            pos[src] = pos[tgt]
    # fallback
    for n in scene.nodes:
        if n not in pos:
            pos[n] = (w / 2, h / 2)
    return pos


def _road_color(road: RoadSegment, difficulty: str):
    # returns (fill, width)
    if road.type in ("flooded",) or road.status == "flooded":
        return (70, 130, 180), 6  # blue flood
    if road.type in ("closed_bridge",) or road.status == "closed":
        return (120, 120, 120), 6
    if road.is_bridge:
        return (139, 90, 43), 8  # brown bridge deck
    if road.type == "driveway":
        return (160, 160, 160), 3
    return (60, 60, 60), 5


def render_scene(scene: Scene) -> Image.Image:
    w = scene.visual_config.map_width
    h = scene.visual_config.map_height
    img = Image.new("RGB", (w, h), (245, 242, 235))
    draw = ImageDraw.Draw(img)
    pos = _node_positions(scene)

    # Rivers: draw blue bands
    river_rows = set()
    for rv in scene.rivers:
        if rv.get("orientation") == "horizontal":
            river_rows.add(rv.get("index"))
    # draw river as horizontal band across
    for rr in river_rows:
        if 0 <= rr < scene.grid.rows:
            # y around row
            y = pos[f"N_{rr}_0"][1]
            draw.rectangle([(0, y - 18), (w, y + 18)], fill=(100, 170, 220))

    # Roads
    for road in scene.roads:
        u = road.from_node
        v = road.to_node
        if u not in pos or v not in pos:
            continue
        x1, y1 = pos[u]
        x2, y2 = pos[v]
        color, width = _road_color(road, scene.difficulty)
        draw.line([(x1, y1), (x2, y2)], fill=color, width=width)
        # flooded overlay pattern
        if road.type == "flooded" or road.status == "flooded":
            # dashed blue overlay
            pass
        # closed bridge X
        if road.type == "closed_bridge" or road.status == "closed":
            mx, my = (x1 + x2) / 2, (y1 + y2) / 2
            draw.text((mx, my), "X", fill=(200, 0, 0), font=_font(14), anchor="mm")

    # Bridges: draw deck highlight for open bridges
    for road in scene.roads:
        if road.is_bridge and not (road.type == "closed_bridge" or road.status == "closed"):
            u, v = road.from_node, road.to_node
            if u in pos and v in pos:
                x1, y1 = pos[u]; x2, y2 = pos[v]
                draw.line([(x1, y1), (x2, y2)], fill=(180, 140, 90), width=4)

    # Intersections
    for r in range(scene.grid.rows):
        for c in range(scene.grid.columns):
            x, y = pos[f"N_{r}_{c}"]
            draw.ellipse([(x - 4, y - 4), (x + 4, y + 4)], fill=(40, 40, 40))

    # Houses
    for house in scene.houses:
        x, y = pos[house.access_node]
        # house square
        draw.rectangle([(x - 12, y - 12), (x + 12, y + 12)], fill=(220, 200, 160), outline=(100, 80, 40), width=2)
        draw.text((x, y - 22), house.id, fill=(40, 40, 40), font=_font(16), anchor="mm")

    # Hospital
    hx, hy = pos[scene.hospital["access_node"]]
    draw.rectangle([(hx - 16, hy - 16), (hx + 16, hy + 16)], fill=(220, 60, 60), outline=(120, 20, 20), width=2)
    draw.text((hx, hy), "+", fill=(255, 255, 255), font=_font(22), anchor="mm")
    draw.text((hx, hy + 26), "HOSPITAL", fill=(120, 20, 20), font=_font(12), anchor="mm")

    # Ambulance icon at hospital
    draw.text((hx + 24, hy - 24), "A", fill=(30, 30, 30), font=_font(14), anchor="mm")

    # Title
    draw.text((w / 2, 20), f"FloodRescue Map {scene.task_id}", fill=(20, 20, 20), font=_font(18), anchor="mm")
    # North arrow
    draw.text((w - 30, 30), "N", fill=(20, 20, 20), font=_font(16), anchor="mm")
    draw.line([(w - 30, 40), (w - 30, 60)], fill=(20, 20, 20), width=2)

    # Legend
    lx, ly = 20, h - 110
    draw.text((lx, ly), "Legend:", fill=(20, 20, 20), font=_font(12))
    items = [
        ("Normal road", (60, 60, 60)),
        ("Flooded road", (70, 130, 180)),
        ("Open bridge", (139, 90, 43)),
        ("Closed bridge", (120, 120, 120)),
    ]
    for i, (label, color) in enumerate(items):
        y = ly + 16 + i * 16
        draw.line([(lx, y), (lx + 20, y)], fill=color, width=4)
        draw.text((lx + 28, y), label, fill=(20, 20, 20), font=_font(11), anchor="lm")

    # Rotation
    rot = scene.visual_config.rotation % 360
    if rot:
        img = img.rotate(-rot, expand=False, fillcolor=(245, 242, 235))

    return img


def render_to_bytes(scene: Scene, fmt: str = "PNG") -> bytes:
    img = render_scene(scene)
    buf = io.BytesIO()
    img.save(buf, format=fmt)
    return buf.getvalue()


def render_to_file(scene: Scene, path: str) -> str:
    img = render_scene(scene)
    img.save(path)
    return path
