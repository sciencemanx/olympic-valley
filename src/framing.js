// Select an unobstructed oblique view on demand. The angle is a viewing
// convenience and makes no claim about the entrance or public access.
export function framing(report, models, roads, ground, scale) {
  const [x, y] = report.xy;
  const level = ground.grade(x, y);
  const height = Math.min(12, Math.max(2.5, (report.peak - level) * 0.46));
  const distance =
    Math.max(34, 2.65 * Math.sqrt(report.area), 2.2 * (report.peak - level)) *
    scale;
  let nearest = Infinity,
    az = 0;
  for (const road of roads) {
    if (
      x < road.x1 - 120 ||
      x > road.x2 + 120 ||
      y < road.y1 - 120 ||
      y > road.y2 + 120
    )
      continue;
    for (let i = 1; i < road.xy.length; i++) {
      const [a, b] = road.xy[i - 1],
        [c, d] = road.xy[i];
      const dx = c - a,
        dy = d - b;
      const t = Math.min(
        1,
        Math.max(0, ((x - a) * dx + (y - b) * dy) / (dx * dx + dy * dy || 1)),
      );
      const east = a + t * dx - x,
        north = b + t * dy - y;
      const len = Math.hypot(east, north);
      if (len < nearest) {
        nearest = len;
        az = Math.atan2(east, -north);
      }
    }
  }
  const obstacles = [];
  for (const item of models.reports) {
    if (item === report) continue;
    const [u, v] = item.xy;
    const rad = Math.sqrt(item.area) * 0.64;
    if (Math.hypot(u - x, v - y) < distance + rad)
      obstacles.push([u - x, v - y, item.peak - level - height, rad]);
  }
  if (models.trees.visible) {
    const p = models.peaks;
    for (let i = 0; i < p.length; i += 5) {
      const a = p[i] - x,
        b = -p[i + 2] - y;
      if (a * a + b * b < (distance + 6) ** 2)
        obstacles.push([
          a,
          b,
          p[i + 1] + p[i + 3] - level - height,
          p[i + 4] * 1.15,
        ]);
    }
  }
  let best = Infinity,
    choice;
  for (const tilt of [0.49, 0.69, 0.86]) {
    const extent = distance * Math.cos(tilt);
    for (let i = 0; i < 24; i++) {
      const angle = az + (2 * Math.PI * i) / 24,
        s = Math.sin(angle),
        c = -Math.cos(angle);
      let penalty = (1 - Math.cos(angle - az)) * 0.66 + tilt * 1.7;
      for (const [a, b, z, r] of obstacles) {
        const t = a * s + b * c;
        if (t <= 0 || t > extent + r) continue;
        const margin =
          Math.min(6, Math.sqrt(report.area) * 0.32) * (1 - t / extent) + r;
        const across = Math.abs(a * c - b * s);
        const clearance = z - t * Math.tan(tilt);
        if (across < margin && clearance > -2)
          penalty += (1 - across / margin) * Math.min(4, clearance + 2);
      }
      if (penalty < best) {
        best = penalty;
        choice = { distance, height, angle, phi: Math.PI / 2 - tilt };
      }
    }
  }
  return choice;
}
