const MARGIN = 60;
const ACCESS_OFFSET = 36;
const SCALE = 80;

const EMPTY = {
  roads: [],
  houses: [],
  hospital: null,
  rivers: [],
  bounds: { width: 10, depth: 10 },
  counts: { roads: 0, houses: 0, bridges: 0 },
};

export function buildCity(scene) {
  if (!scene || !scene.grid) return EMPTY;

  const rows = Math.max(1, scene.grid.rows || 1);
  const columns = Math.max(1, scene.grid.columns || 1);
  const width = scene.visual_config?.map_width || 800;
  const height = scene.visual_config?.map_height || 800;
  const cellX = (width - 2 * MARGIN) / Math.max(columns - 1, 1);
  const cellY = (height - 2 * MARGIN) / Math.max(rows - 1, 1);

  const pixels = new Map();
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      pixels.set(`N_${row}_${column}`, {
        x: MARGIN + column * cellX,
        y: MARGIN + row * cellY,
      });
    }
  }

  const offset = (point) => {
    const dx = point.x < width - 70 ? ACCESS_OFFSET : -ACCESS_OFFSET;
    const dy = point.y > 70 ? -ACCESS_OFFSET : ACCESS_OFFSET;
    return {
      x: Math.min(Math.max(point.x + dx, 28), width - 28),
      y: Math.min(Math.max(point.y + dy, 40), height - 36),
    };
  };

  const sceneRoads = scene.roads || [];
  for (let pass = 0; pass < 4; pass += 1) {
    sceneRoads.forEach((road) => {
      const from = pixels.get(road.from);
      const to = pixels.get(road.to);
      if (from && !to) pixels.set(road.to, offset(from));
      if (to && !from) pixels.set(road.from, offset(to));
    });
  }

  const centreX = width / 2;
  const centreY = height / 2;
  const world = (point) => ({
    x: (point.x - centreX) / SCALE,
    z: (point.y - centreY) / SCALE,
  });

  const roads = [];
  let bridges = 0;

  sceneRoads.forEach((road) => {
    const from = pixels.get(road.from);
    const to = pixels.get(road.to);
    if (!from || !to) return;

    const closed = road.type === "closed_bridge" || road.status === "closed";
    const flooded = road.type === "flooded" || road.status === "flooded";
    let kind = "normal";
    if (closed) kind = "closed";
    else if (flooded) kind = "flooded";
    else if (road.type === "driveway") kind = "driveway";
    else if (road.is_bridge) kind = "bridge";

    if (road.is_bridge) bridges += 1;

    roads.push({
      id: road.id,
      kind,
      status: road.status,
      from: road.from,
      to: road.to,
      a: world(from),
      b: world(to),
    });
  });

  const houses = (scene.houses || [])
    .map((house) => {
      const point = pixels.get(house.access_node);
      if (!point) return null;
      return { id: house.id, ...world(point) };
    })
    .filter(Boolean);

  const hospitalPoint = pixels.get(scene.hospital?.access_node);
  const hospital = hospitalPoint ? world(hospitalPoint) : null;

  const rivers = (scene.rivers || [])
    .map((river) => {
      if (river.orientation !== "horizontal") return null;
      const index = Number(river.index);
      if (!Number.isFinite(index)) return null;
      const y = MARGIN + index * cellY;
      return { z: (y - centreY) / SCALE, depth: 36 / SCALE };
    })
    .filter(Boolean);

  return {
    roads,
    houses,
    hospital,
    rivers,
    bounds: { width: width / SCALE, depth: height / SCALE },
    counts: { roads: roads.length, houses: houses.length, bridges },
  };
}
