// Clip in local coordinates. Keep the polygon until the last intersection so
// rotated ancestors do not enlarge the result at every level.
export function corners({ x, y, width, height }) {
  return [[x, y], [x + width, y], [x + width, y + height], [x, y + height]];
}

function cross([x, y], [u, v], [px, py]) {
  return (u - x) * (py - y) - (v - y) * (px - x);
}

function clipEdge(points, a, b, direction) {
  const result = [];
  let prev = points[points.length - 1];
  let from = direction * cross(a, b, prev);
  for (const point of points) {
    const to = direction * cross(a, b, point);
    if ((from < 0) !== (to < 0)) {
      const t = from / (from - to);
      result.push([prev[0] + t * (point[0] - prev[0]), prev[1] + t * (point[1] - prev[1])]);
    }
    if (to >= 0) result.push(point);
    prev = point;
    from = to;
  }
  return result;
}

// Each clip is a rectangle projected into the target's local pixel space.
export function visibleBounds(bounds, clips) {
  if (!bounds.width || !bounds.height) return undefined;
  let points = corners(bounds);
  const empty = { x: bounds.x, y: bounds.y, width: 0, height: 0 };
  for (const clip of clips) {
    const direction = Math.sign(cross(clip[0], clip[1], clip[2]));
    if (!Number.isFinite(direction)) return { unavailable: true };
    if (!direction) return empty;
    for (let i = 0; i < 4; i++) {
      points = clipEdge(points, clip[i], clip[(i + 1) % 4], direction);
      if (!points.length) return empty;
    }
  }
  const xs = points.map(p => p[0]), ys = points.map(p => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  const width = Math.max(...xs) - x, height = Math.max(...ys) - y;
  if (width <= 0 || height <= 0) return empty;
  // Ignore subpixel round-off from native matrix conversions.
  if (bounds.width - width < 0.001 && bounds.height - height < 0.001) return undefined;
  return { x, y, width, height };
}
