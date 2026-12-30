// Keep the same edge, sill, and window bay coordinates in the near geometry
// and the distant material. All frontage choices are illustrative.
function walls(geometry, [start, n]) {
  const { position: p, uv, facade: f } = geometry.attributes;
  const result = [];
  for (let i = start; i < start + n;) {
    let end = i + 6;
    while (end < start + n && uv.getX(end) > 0) end += 6;
    const j = end - 5,
      x = p.getX(i),
      z = p.getZ(i),
      width = f.getX(i);
    const ux = (p.getX(j) - x) / width,
      uz = (p.getZ(j) - z) / width;
    const seed = Math.round(f.getZ(i) * 4096) / 4096;
    const columns = Math.max(
      1,
      Math.floor(width / (2.85 + 1.22 * seed) + 0.42),
    );
    const first = i;
    function level(u, ground = false) {
      let k = first;
      while (k + 6 < end && uv.getX(k + 1) < u) k += 6;
      const frac = (u - uv.getX(k)) / (uv.getX(k + 1) - uv.getX(k));
      const val = (idx) => (ground ? f.getW(idx) : p.getY(idx));
      return val(k) * (1 - frac) + val(k + 1) * frac;
    }
    result.push({
      x,
      z,
      ux,
      uz,
      seed,
      i,
      end,
      width,
      columns,
      span: width / columns,
      level,
      datum: p.getY(i) - uv.getY(i),
      height: f.getY(i),
      // Shell rings are CCW in east/north, so forward is the right normal.
      point: (u, d) => [x + ux * u - uz * d, -z - uz * u - ux * d],
    });
    i = end;
  }
  return result;
}

function nearest(roads, x, y) {
  let d = Infinity,
    dx,
    dy;
  for (const { xy, x1, x2, y1, y2 } of roads) {
    if (x < x1 - 100 || x > x2 + 100 || y < y1 - 100 || y > y2 + 100) continue;
    for (let i = 1; i < xy.length; i++) {
      const [a, b] = xy[i - 1],
        ex = xy[i][0] - a,
        ey = xy[i][1] - b;
      const t = Math.max(
        0,
        Math.min(1, ((x - a) * ex + (y - b) * ey) / (ex * ex + ey * ey || 1)),
      );
      const tx = a + ex * t - x,
        ty = b + ey * t - y;
      const len = tx * tx + ty * ty;
      if (len < d) {
        d = len;
        dx = tx;
        dy = ty;
      }
    }
  }
  return { d: Math.sqrt(d), dx, dy };
}

// Width matters as well as proximity. Require a road-connected pavement
// component and a drive-width run normal to the wall, including the apron.
// A facing road on its own never triggers a garage.
function apron(w, u, width, world) {
  let sum = 0,
    close = 0,
    connected = 0;
  for (let row = 0; row < 7; row++) {
    let strip = 0;
    for (let col = -2; col <= 2; col++) {
      const value = world.pavingAt(
        ...w.point(u + width * 0.205 * col, 1.18 + row),
      );
      strip += value;
      if (value > 0.76) connected++;
    }
    sum += strip;
    if (row < 3) close += strip;
  }
  if (connected < 13 || close < 6.3 || sum < 20) return 0;
  return (sum + close) / 50;
}

function cut(w, u, width, garage, world) {
  const a = u - width * 0.5 - 0.14,
    b = u + width * 0.5 + 0.14;
  if (a < 0.15 || b > w.width - 0.15) return;
  const outside = garage ? 1.55 : 1.12;
  const sample = (s, d) => world.grade(...w.point(s, d));
  const levels = [
    sample(a, 0),
    sample(b, 0),
    sample(u, 0),
    sample(u, outside),
    sample(a, outside),
    sample(b, outside),
  ];
  const high = Math.max(...levels),
    low = Math.min(...levels);
  if (high - low > (garage ? 0.52 : 0.65)) return;
  if (garage && Math.abs(sample(u, 5) - high) > 1.04) return;
  const base = high + (garage ? 0.025 : 0.14);
  const headroom = Math.min(w.level(a), w.level(b)) - base;
  if (headroom < (garage ? 2.39 : 2.31)) return;
  return {
    w,
    u,
    width,
    base,
    height: garage ? Math.min(2.47, headroom - 0.21) : 2.09,
    headroom,
    rampEnd: garage
      ? Math.min(sample(a, 2.25), sample(b, 2.25), sample(u, 2.25)) - base
      : 0,
    garage,
  };
}

function locate(walls, report, roads, world) {
  if (report.area < 28) return [];
  let garage, entry;
  for (const w of walls) {
    if (w.width < 2.3) continue;
    const { dx, dy, d } = nearest(roads, ...w.point(w.width * 0.5, 0));
    if (d < 2 || d > 95) continue;
    w.facing = -(dx * w.uz + dy * w.ux) / d;
    w.distance = d;
    if (
      report.area < 70 ||
      report.area > 490 ||
      w.height > 10.5 ||
      d > 55 ||
      d < 8 ||
      w.facing < -0.36
    )
      continue;
    for (const width of [2.82, 5.22]) {
      const margin = width * 0.5 + 0.33;
      for (let u = margin; u < w.width - margin; u += 0.42) {
        const support = apron(w, u, width, world);
        if (!support) continue;
        const score = support + 0.085 * width + 0.09 * w.facing - 0.002 * d;
        if (garage && garage.score >= score) continue;
        const fit = cut(w, u, width, true, world);
        if (fit) garage = { ...fit, score, support };
      }
    }
  }
  for (const w of walls) {
    if (!(w.facing > -0.02)) continue;
    for (let i = 0; i < w.columns; i++) {
      const u = (i + 0.5) * w.span;
      const [x, y] = w.point(u, 1);
      if (garage) {
        const [a, b] = garage.w.point(garage.u, 1);
        if (Math.hypot(a - x, b - y) < garage.width * 0.5 + 1.55) continue;
      }
      const path = world.pavingAt(...w.point(u, 2.5));
      const score =
        w.facing +
        0.47 * path -
        0.011 * w.distance -
        0.014 * Math.abs(w.width * 0.5 - u) +
        (garage?.w === w ? 0.32 : 0);
      if (entry && entry.score >= score) continue;
      const fit = cut(w, u, 1.12, false, world);
      if (fit) entry = { ...fit, score };
    }
  }
  return [garage, entry].filter(Boolean);
}

export function planFronts(models, roads, world) {
  const geo = models.sides.geometry;
  const { entry, bay } = geo.attributes;
  const plans = [];
  for (const report of models.reports) {
    if (models.authored.has(report.id)) continue;
    const runs = walls(geo, models.ranges[report.id][1]);
    const openings = locate(runs, report, roads, world);
    for (const feature of openings) {
      const { w, u, width, height, base, garage } = feature;
      const attr = garage ? bay : entry;
      for (let i = w.i; i < w.end; i++)
        attr.setXYZ(i, u, width * 0.5, base + height + 0.3 - w.datum);
    }
    report.openings = openings;
    plans.push({ runs, openings, report });
  }
  entry.needsUpdate = bay.needsUpdate = true;
  return plans;
}
