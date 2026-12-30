import { crossSection, shifts } from "./trafficPaths.js";

// Illustrative tracks only. A garage, its apron and a road-facing wall are
// independent estimates, so skip doubtful connections and incomplete turns.
// All positions are in local east/north metres.
const len = (a, b) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2);
const move = ([x, y], [dx, dy], s) => [x + s * dx, y + s * dy];
const unit = (a, b) => {
  const k = 1 / (len(a, b) || 1);
  return [(b[0] - a[0]) * k, (b[1] - a[1]) * k];
};
const right = ([a, b]) => [b, -a];
const reserved = (x, y) =>
  (x > 1690 && x < 1900 && y > 45 && y < 475) ||
  (x > 1578 && x < 1645 && y > 1003 && y < 1077);

// Compare distance to the arterial network at both ends of a county
// segment. Never bridge between roads merely because their ends are near.
function network(roads) {
  const nodes = new Map();
  function node(p, feeder) {
    const key = p.join(",");
    if (!nodes.has(key)) nodes.set(key, { cost: Infinity });
    const n = nodes.get(key);
    if (feeder) n.cost = 0;
    return n;
  }
  const lines = [];
  for (const road of roads) {
    const { xy, name } = road;
    if (xy.length < 2) continue;
    const feeder = [
      "OLYMPIC VALLEY RD",
      "RIVER RD",
      "ALPINE MEADOWS RD",
    ].includes(name);
    const stations = [0];
    for (let i = 1; i < xy.length; i++)
      stations.push(stations[i - 1] + len(xy[i - 1], xy[i]));
    lines.push({
      ...road,
      stations,
      length: stations.at(-1),
      a: node(xy[0], feeder),
      b: node(xy.at(-1), feeder),
    });
  }
  let changed = true;
  while (changed) {
    changed = false;
    for (const { a, b, length } of lines) {
      if (a.cost > b.cost + length) {
        a.cost = b.cost + length;
        changed = true;
      }
      if (b.cost > a.cost + length) {
        b.cost = a.cost + length;
        changed = true;
      }
    }
  }
  return lines;
}

function at(line, s) {
  const { xy, stations } = line;
  let i = 1;
  while (i + 1 < xy.length && s > stations[i]) i++;
  const a = xy[i - 1],
    b = xy[i];
  const t = (s - stations[i - 1]) / (stations[i] - stations[i - 1] || 1);
  return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
}

function project(a, b, x, y) {
  const dx = b[0] - a[0],
    dy = b[1] - a[1];
  return Math.min(
    1,
    Math.max(0, ((x - a[0]) * dx + (y - a[1]) * dy) / (dx * dx + dy * dy || 1)),
  );
}

function nearest(lines, [x, y]) {
  let best = Infinity,
    result;
  for (const line of lines) {
    const { xy, x1, x2, y1, y2 } = line;
    if (x < x1 - 38 || x > x2 + 38 || y < y1 - 38 || y > y2 + 38) continue;
    for (let i = 1; i < xy.length; i++) {
      const [a, b] = xy[i - 1],
        dx = xy[i][0] - a,
        dy = xy[i][1] - b;
      const t = project(xy[i - 1], xy[i], x, y);
      const d = (x - a - dx * t) ** 2 + (y - b - dy * t) ** 2;
      if (d >= best) continue;
      best = d;
      result = {
        line,
        s: line.stations[i - 1] + t * (line.stations[i] - line.stations[i - 1]),
      };
    }
  }
  return result;
}

// Index the fitted wall edges, including walls without garage openings.
// Include margin for the rear axle cutting across the inside of the turn.
// The horizontal part of each wall quad is the first pair of vertices.
function obstacles(models) {
  const { position: p, uv } = models.sides.geometry.attributes;
  const bins = new Map(),
    cell = (x) => Math.floor(x / 16);
  for (let i = 0; i < p.count; i += 6) {
    const x = p.getX(i),
      y = -p.getZ(i);
    while (i + 6 < p.count && uv.getX(i + 6) > 0) i += 6;
    const a = p.getX(i + 1),
      b = -p.getZ(i + 1);
    const dx = a - x,
      dy = b - y;
    const edge = { x, y, dx, dy, inv: 1 / (dx * dx + dy * dy || 1) };
    for (
      let u = cell(Math.min(x, a) - 1.85);
      u <= cell(Math.max(x, a) + 1.85);
      u++
    )
      for (
        let v = cell(Math.min(y, b) - 1.85);
        v <= cell(Math.max(y, b) + 1.85);
        v++
      ) {
        const k = u * 1024 + v;
        if (!bins.has(k)) bins.set(k, []);
        bins.get(k).push(edge);
      }
  }
  return (x, y, radius) => {
    const edges = bins.get(cell(x) * 1024 + cell(y));
    if (!edges) return false;
    for (const e of edges) {
      const a = x - e.x,
        b = y - e.y;
      const t = Math.min(1, Math.max(0, (a * e.dx + b * e.dy) * e.inv));
      if ((a - e.dx * t) ** 2 + (b - e.dy * t) ** 2 < radius * radius)
        return true;
    }
    return false;
  };
}

// Cubic approach aligned with the garage, then a separately fitted
// right-hand lane transition. A departure is not a reversed arrival.
function turn(start, normal, line, s, dir, incoming) {
  const lane = (t) => {
    const center = at(line, t),
      axis = unit(at(line, t - 1), at(line, t + 1));
    let width = 1.49,
      middle = 0;
    if (line.name === "OLYMPIC VALLEY RD") {
      width = 1.84;
      middle =
        Math.sign(axis[0]) *
        Math.min(1, Math.max(0, (center[0] - 1150) / 540)) *
        2.12;
    } else if (line.name === "WINDING CREEK RD") {
      // All six county segments run opposite the uphill survey profile.
      // Use distance to the feeder so the shift also works if reversed.
      const up = line.a.cost < line.b.cost ? 1 : -1;
      const station = line.a.cost + up * t;
      middle = up * crossSection(shifts, station);
      width = 1.57 + 0.71 * Math.max(0, 1 - Math.abs(station - 685) / 13);
    }
    return move(
      center,
      right(axis),
      dir * (incoming ? -1 : 1) * width + middle,
    );
  };
  const q = lane(s),
    axis = unit(start, q),
    distance = len(start, q);
  const along = unit(q, lane(s + dir * 4));
  const dot = axis[0] * along[0] + axis[1] * along[1];
  if (distance < 5.1 || dot < -0.5 || dot > 0.55) return;
  const take = Math.min(
    distance * 0.71,
    4.8 * Math.sqrt((1 - dot) / (1 + dot)),
  );
  if (
    take < 2.8 ||
    s + dir * (take + 4) < 1 ||
    s + dir * (take + 4) > line.length - 1
  )
    return;
  const a = move(q, axis, -take),
    b = lane(s + dir * take);
  const tangent = unit(lane(s + dir * (take - 1)), lane(s + dir * (take + 1)));
  const pts = [start];
  function curve(c, d, end) {
    const p = pts.at(-1);
    const n = Math.ceil((len(p, c) + len(c, d) + len(d, end)) / 0.6);
    for (let i = 1; i <= n; i++) {
      const t = i / n,
        u = 1 - t;
      const l = u * u * u,
        m = 3 * u * u * t,
        r = 3 * u * t * t,
        h = t * t * t;
      pts.push([
        l * p[0] + m * c[0] + r * d[0] + h * end[0],
        l * p[1] + m * c[1] + r * d[1] + h * end[1],
      ]);
    }
  }
  const run = distance - take;
  curve(move(start, normal, run / 3), move(a, axis, -run / 3), a);
  curve(move(a, axis, 0.56 * take), move(b, tangent, -0.56 * take), b);
  for (let i = 1; i <= 8; i++) pts.push(lane(s + dir * (take + i * 0.5)));
  return pts;
}

function overRoad(line, x, y, radius) {
  const { xy } = line;
  for (let i = 1; i < xy.length; i++) {
    const a = xy[i - 1],
      b = xy[i],
      t = project(a, b, x, y);
    if (
      (a[0] + t * (b[0] - a[0]) - x) ** 2 +
        (a[1] + t * (b[1] - a[1]) - y) ** 2 <=
      radius * radius
    )
      return true;
  }
  return false;
}

function clear(points, line, world, blocked) {
  const half =
    line.name === "OLYMPIC VALLEY RD"
      ? 5.6
      : line.name === "WINDING CREEK RD"
        ? 2.45
        : 3.0;
  for (let i = 0; i < points.length; i++) {
    const [x, y] = points[i],
      a = points[i - 1] ?? points[i],
      b = points[i + 1] ?? points[i];
    const step = len(points[i], a),
      chord = len(a, b);
    const k =
      i && i + 1 < points.length
        ? (2 * ((x - a[0]) * (b[1] - y) - (y - a[1]) * (b[0] - x))) /
          (step * len(points[i], b) * chord)
        : 0;
    // Avoid turns sharper than ~3.3 m radius, extreme terrain gradients
    // and conflicts with the two separately authored priority approaches.
    if (!(Math.abs(k) < 0.3) || reserved(x, y)) return false;
    const turn = Math.min(0.52, Math.abs(k) * 3.85);
    if (blocked(x, y, 1.28 + turn)) return false;
    // The 2.26 m garage ramp and explicit road strips cover the ends
    // even where the 1 m classified pavement raster shadows out.
    if (len(points[0], points[i]) < 0.73) continue;
    const ex = (b[1] - a[1]) / chord,
      ey = (a[0] - b[0]) / chord;
    // Sweep the probable wheel envelope with extra clearance on the
    // inside of bends for the rear axle. All samples must be supported.
    for (let side = -1; side <= 1; side++) {
      const offset = side * (1.08 + (side * k < 0 ? turn : 0));
      const u = x + ex * offset,
        v = y + ey * offset;
      if (world.pavingAt(u, v) < 0.5 && !overRoad(line, u, v, half))
        return false;
    }
  }
  // Check gradients only once a fully supported approach has been found.
  // Sample at roughly wheelbase scale rather than at each mask query.
  let last = points[0],
    height = world.grade(...last);
  for (let i = 4; i < points.length + 3; i += 4) {
    const p = points[Math.min(i, points.length - 1)];
    const next = world.grade(...p);
    if (Math.abs(next - height) > 0.26 * len(last, p)) return false;
    last = p;
    height = next;
  }
  return true;
}

export function drivewayPaths(models, roads, add) {
  const lines = network(roads),
    blocked = obstacles(models);
  for (const report of models.reports) {
    if (models.authored.has(report.id)) continue;
    const garage = report.openings?.find((o) => o.garage);
    if (!garage || garage.w.facing < 0.72 || garage.w.distance > 36) continue;
    const { w, u } = garage;
    const start = w.point(u, 1.4),
      normal = unit(start, w.point(u, 5));
    if (reserved(...start)) continue;
    const near = nearest(lines, w.point(u, 5));
    if (!near) continue;
    const { line, s } = near;
    if (
      line.name === "PAINTED ROCK CT" ||
      line.name === "RIVER RD" ||
      line.name.startsWith("BRIDGE ")
    )
      continue;
    if (s < 3 || s > line.length - 3) continue;
    const center = at(line, s),
      heading = unit(at(line, s - 2), at(line, s + 2));
    const across = right(heading);
    const alignment = normal[0] * across[0] + normal[1] * across[1];
    if (Math.abs(alignment) < 0.75) continue;
    const distance =
      ((center[0] - start[0]) * across[0] +
        (center[1] - start[1]) * across[1]) /
      alignment;
    if (distance < 7 || distance > 37) continue;
    // Reject a disconnected apron before probing alternative radii.
    if (models.world.pavingAt(...w.point(u, 3.1)) < 0.5) continue;
    const target = move(start, normal, distance);
    const shift =
      (target[0] - center[0]) * heading[0] +
      (target[1] - center[1]) * heading[1];
    const feeder = line.a.cost + s < line.b.cost + line.length - s ? -1 : 1;
    let selected = [],
      score = 0;
    for (const delta of [0, -1.5, 1.5, -3, 3]) {
      const mouth = s + shift + delta;
      if (mouth < 3 || mouth > line.length - 3) continue;
      const target = at(line, mouth);
      // The tyre tracks need a connected corridor halfway to this mouth.
      if (
        models.world.pavingAt(
          (target[0] + start[0]) * 0.5,
          (target[1] + start[1]) * 0.5,
        ) < 0.4
      )
        continue;
      const valid = [];
      for (const dir of [feeder, -feeder]) {
        for (const incoming of [true, false]) {
          const pts = turn(start, normal, line, mouth, dir, incoming);
          if (pts && clear(pts, line, models.world, blocked))
            valid.push({
              points: incoming ? pts.reverse() : pts,
              phase: dir === feeder ? 1 : 2,
            });
        }
      }
      const total = valid.reduce((n, r) => n + (r.phase === 1 ? 3 : 1), 0);
      if (total > score) {
        selected = valid;
        score = total;
        if (score >= 6) break;
      }
    }
    // Validate at sub-metre spacing, then retain alternate controls for
    // the caller’s Catmull-Rom resampling, preserving both endpoints.
    for (const { points, phase } of selected)
      add(
        points.filter((_, i) => i % 2 === 0 || i === points.length - 1),
        { kind: "drive", phase },
      );
  }
}
