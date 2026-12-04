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


ACCESS_OFFSET = 36
MARGIN = 60


def _access_position(anchor: Tuple[float, float], w: int, h: int) -> Tuple[float, float]:
    """Place a house/hospital/shelter access node just off its intersection.

    Houses used to be drawn exactly on the intersection, which made every
    driveway a zero-length edge: flooding it changed the graph but left no
    visible mark on the image. Offsetting the access node keeps the driveway
    visible, so flooding it is visible too.
    """
    x, y = anchor
    # A constant diagonal offset keeps neighbouring markers at their original
    # spacing; it only flips near the right/top edges so nothing leaves the plot.
    dx = ACCESS_OFFSET if x < w - 70 else -ACCESS_OFFSET
    dy = -ACCESS_OFFSET if y > 70 else ACCESS_OFFSET
    x = min(max(x + dx, 28), w - 28)
    y = min(max(y + dy, 40), h - 36)
    return (x, y)


def _geometry(scene: Scene):
    rows = scene.grid.rows
    cols = scene.grid.columns
    w = scene.visual_config.map_width
    h = scene.visual_config.map_height
    cell_x = (w - 2 * MARGIN) / max(cols - 1, 1)
    cell_y = (h - 2 * MARGIN) / max(rows - 1, 1)
    return w, h, rows, cols, cell_x, cell_y


def _grid_box(scene: Scene, r0: float, c0: float, r1: float, c1: float):
    w, h, _, _, cell_x, cell_y = _geometry(scene)
    x0 = MARGIN + c0 * cell_x
    x1 = MARGIN + c1 * cell_x
    y0 = MARGIN + r0 * cell_y
    y1 = MARGIN + r1 * cell_y
    return (
        max(MARGIN - 10, min(x0, x1)), max(40, min(y0, y1)),
        min(w - MARGIN + 10, max(x0, x1)), min(h - 12, max(y0, y1)),
    )


def _node_positions(scene: Scene) -> Dict[str, Tuple[float, float]]:
    w, h, rows, cols, cell_x, cell_y = _geometry(scene)

    pos: Dict[str, Tuple[float, float]] = {}
    for r in range(rows):
        for c in range(cols):
            pos[f"N_{r}_{c}"] = (MARGIN + c * cell_x, MARGIN + r * cell_y)

    # access nodes: sit beside their intersection, linked by a driveway
    for road in scene.roads:
        src, tgt = road.from_node, road.to_node
        if src in pos and tgt not in pos:
            pos[tgt] = _access_position(pos[src], w, h)
        if tgt in pos and src not in pos:
            pos[src] = _access_position(pos[tgt], w, h)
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


def _dashed_rect(draw: ImageDraw.ImageDraw, box, color, width=2, dash=10, gap=6):
    x0, y0, x1, y1 = box
    for x in range(int(x0), int(x1), dash + gap):
        draw.line([(x, y0), (min(x + dash, x1), y0)], fill=color, width=width)
        draw.line([(x, y1), (min(x + dash, x1), y1)], fill=color, width=width)
    for y in range(int(y0), int(y1), dash + gap):
        draw.line([(x0, y), (x0, min(y + dash, y1))], fill=color, width=width)
        draw.line([(x1, y), (x1, min(y + dash, y1))], fill=color, width=width)


def _draw_layers(img: Image.Image, scene: Scene):
    """Flood zones and district boundaries, beneath the roads."""
    w, h = img.size
    overlay = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    od = ImageDraw.Draw(overlay)

    for zone in scene.flood_zones:
        box = _grid_box(scene, zone.row_start, zone.col_start, zone.row_end, zone.col_end)
        if zone.level == "fringe":
            od.rectangle(box, fill=(90, 170, 215, 40), outline=(70, 140, 190, 120), width=2)
        else:
            od.rectangle(box, fill=(70, 130, 180, 55), outline=(50, 105, 155, 160), width=2)

    for district in scene.districts:
        box = _grid_box(
            scene, district.row_start, district.col_start,
            district.row_end, district.col_end,
        )
        _dashed_rect(od, box, (140, 150, 175, 170), width=2)

    return Image.alpha_composite(img.convert("RGBA"), overlay).convert("RGB")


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
            y = pos[f"N_{rr}_0"][1]
            draw.rectangle([(0, y - 18), (w, y + 18)], fill=(100, 170, 220))

    img = _draw_layers(img, scene)
    draw = ImageDraw.Draw(img)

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
                x1, y1 = pos[u]
                x2, y2 = pos[v]
                draw.line([(x1, y1), (x2, y2)], fill=(180, 140, 90), width=4)

    # Intersections
    for r in range(scene.grid.rows):
        for c in range(scene.grid.columns):
            x, y = pos[f"N_{r}_{c}"]
            draw.ellipse([(x - 4, y - 4), (x + 4, y + 4)], fill=(40, 40, 40))

    # Districts: name inside the dashed boundary
    for district in scene.districts:
        x0, y0, x1, y1 = _grid_box(
            scene, district.row_start, district.col_start,
            district.row_end, district.col_end,
        )
        draw.text(
            ((x0 + x1) / 2, (y0 + y1) / 2), district.name, fill=(80, 90, 120),
            font=_font(13), anchor="mm", stroke_width=3, stroke_fill=(245, 242, 235),
        )

    # Houses
    for house in scene.houses:
        x, y = pos[house.access_node]
        # house square
        draw.rectangle([(x - 12, y - 12), (x + 12, y + 12)], fill=(220, 200, 160), outline=(100, 80, 40), width=2)
        draw.text((x, y - 22), house.id, fill=(40, 40, 40), font=_font(16), anchor="mm",
                  stroke_width=2, stroke_fill=(245, 242, 235))

    # Shelters: green square with a white cross and the capacity
    for shelter in scene.shelters:
        x, y = pos[shelter.access_node]
        draw.rectangle([(x - 14, y - 14), (x + 14, y + 14)], fill=(46, 125, 50), outline=(20, 70, 24), width=2)
        draw.line([(x - 7, y), (x + 7, y)], fill=(255, 255, 255), width=3)
        draw.line([(x, y - 7), (x, y + 7)], fill=(255, 255, 255), width=3)
        if x > w - 130:
            draw.text((x - 20, y), f"{shelter.id} \u00b7 {shelter.capacity}", fill=(20, 70, 24), font=_font(13), anchor="rm",
                      stroke_width=2, stroke_fill=(245, 242, 235))
        else:
            draw.text((x + 20, y), f"{shelter.id} \u00b7 {shelter.capacity}", fill=(20, 70, 24), font=_font(13), anchor="lm",
                      stroke_width=2, stroke_fill=(245, 242, 235))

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
    lx, ly = 20, h - 218
    draw.text((lx, ly), "Legend:", fill=(20, 20, 20), font=_font(12))
    items = [
        ("Normal road", (60, 60, 60)),
        ("Flooded road", (70, 130, 180)),
        ("Open bridge", (139, 90, 43)),
        ("Closed bridge", (120, 120, 120)),
        ("Flood zone (fringe)", (90, 170, 215)),
        ("District boundary", (140, 150, 175)),
        ("Shelter + capacity", (46, 125, 50)),
    ]
    for i, (label, color) in enumerate(items):
        y = ly + 18 + i * 15
        draw.line([(lx, y), (lx + 20, y)], fill=color, width=5)
        draw.text((lx + 28, y), label, fill=(20, 20, 20), font=_font(11), anchor="lm")
    weight_y = ly + 22 + len(items) * 15
    draw.text((lx, weight_y), "Edge weight = travel time (bridge 1.8, road 1.0, driveway 0.8).",
              fill=(45, 45, 45), font=_font(10), stroke_width=2, stroke_fill=(245, 242, 235))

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
