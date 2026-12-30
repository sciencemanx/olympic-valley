export const shifts = [
  [0, 0],
  [110, 0],
  [212, 1.03],
  [266, 0.77],
  [306, 0],
  [381, -0.87],
  [430, 0.35],
  [480, 0.62],
  [555, 0],
  [667, 0],
  [685, -0.46],
  [710, 0],
  [990, 0.06],
  [1080, 0.76],
  [1095, 0.45],
  [1102, 0],
  [1150, 0.53],
  [1158, 0],
];
// Visual paths in local east/north metres. Direction sets the side of a
// bend cut by a rear axle. Paths imply neither access nor observed trips.
const lerp = (a, b, t) => a + (b - a) * t;
const clamp = (x) => Math.max(0, Math.min(1, x));
const shift = (path, i, offset) => {
  const [x, y] = path[i],
    a = path[Math.max(0, i - 1)],
    b = path[Math.min(i + 1, path.length - 1)];
  const dx = b[0] - a[0],
    dy = b[1] - a[1],
    k = offset / (Math.hypot(dx, dy) || 1);
  return [x + dy * k, y - dx * k];
};
export function crossSection(rows, s) {
  const i = rows.findIndex((r) => r[0] >= s);
  if (i < 0) return rows.at(-1)[1];
  if (i === 0) return rows[0][1];
  const [a, x] = rows[i - 1],
    [b, y] = rows[i];
  return lerp(x, y, (s - a) / (b - a));
}
export function paintedPaths({ winding, court }, add) {
  // Stationed profiles increase from Olympic Valley to the Court join and
  // east from the join respectively. Follow the asymmetric travelled way.
  const lane = (survey, side) => {
    const pts = survey.profile;
    return pts.map((p, i) => {
      const s = (i * survey.length) / (pts.length - 1);
      const middle =
        survey === court
          ? crossSection(
              [
                [0, 0],
                [19, 0],
                [32, 0.95],
                [56, 1],
                [69, 0],
                [80, -0.54],
              ],
              s,
            )
          : crossSection(shifts, s);
      const clearance =
        survey === winding ? 0.71 * clamp(1 - Math.abs(s - 685) / 13) : 0;
      return shift(pts, i, middle + side * (1.57 + clearance));
    });
  };
  const incoming = lane(winding, 1),
    leaving = lane(winding, -1),
    east = lane(court, 1),
    west = lane(court, -1);
  // Keep both through flows. Keep departing and arriving ruts distinct.
  add(incoming.slice(0, -2), { kind: "local", phase: 0 });
  add(leaving.slice(0, -2).reverse(), { kind: "local", phase: 1 });
  const approach = incoming.filter(([x, y]) => y > 988 && y < 1017 && x > 1580);
  const out = leaving
    .filter(([x, y]) => y > 988 && y < 1018 && x > 1578)
    .reverse();
  const mouth = [
    [1601.7, 1019.8],
    [1604.2, 1021.85],
    [1607.5, 1022.4],
  ];
  add([...approach, ...mouth, ...east.slice(5, -2)], {
    kind: "local",
    phase: 0,
  });
  add(
    [
      ...west.slice(5, -2).reverse(),
      [1607.2, 1025.45],
      [1603.4, 1024.95],
      [1600.5, 1023.4],
      [1598.2, 1020.3],
      ...out,
    ],
    { kind: "local", phase: 1 },
  );
  // Primary approach from Winding Creek. A short S curve crosses the
  // flared mouth. Almost all arrivals use this side. The movement from
  // farther up the court appears only in the busy state.
  const inbound = [
    [1601.7, 1019.85],
    [1603.85, 1022.24],
    [1606.18, 1025.6],
    [1607.26, 1029.07],
    [1607.53, 1032.2],
  ];
  const exitWest = [
    [1606.12, 1032.25],
    [1605.54, 1028.64],
    [1603.42, 1025.94],
    [1600.23, 1023.3],
    [1598.16, 1020.33],
  ];
  const exitEast = [
    [1606.06, 1032.2],
    [1606.5, 1028.8],
    [1608.1, 1025.86],
    [1610.9, 1023.33],
    [1614.5, 1020.78],
  ];
  const common = [
    [1607.3, 1036.4],
    [1606.48, 1041.48],
    [1606.05, 1045.48],
  ];
  const lower = [
    ...common,
    [1606.62, 1048.74],
    [1608.17, 1050.95],
    [1610.6, 1051.99],
    [1613.27, 1052.16],
  ];
  const upper = [
    ...common,
    [1605.98, 1049.5],
    [1606.65, 1052.28],
    [1608.31, 1054.14],
    [1610.66, 1055.09],
    [1613.16, 1055.38],
  ];
  const returning = lower
    .map(([x, y], i) => [x - [1.16, 1.08, 0.82, 0.6, 0.25, 0, 0][i], y])
    .reverse();
  add([...approach, ...inbound, ...lower], { kind: "drive", phase: 0 });
  add([...returning, ...exitWest, ...out], { kind: "drive", phase: 1 });
  add([...approach, ...inbound, ...upper], { kind: "drive", phase: 1 });
  add([...upper.slice().reverse(), ...exitEast, ...east.slice(9, 22)], {
    kind: "drive",
    phase: 2,
  });
  add(
    [
      ...west.slice(8, 23).reverse(),
      [1613.3, 1024.65],
      [1610.2, 1026.38],
      [1608, 1029.45],
      inbound.at(-1),
      ...lower,
    ],
    { kind: "drive", phase: 2 },
  );
  // Into the neighborhood from the eastern approach of Olympic Valley Rd.
  // Match each direction to the offset valley lane. The last part
  // of the departure crosses the oncoming lane before straightening.
  add(
    [
      [853.32, 457.62],
      [841.42, 464.02],
      [829.66, 469.35],
      [827.54, 470.68],
      [826.13, 472.58],
      [825.54, 474.89],
      [825.86, 477.04],
      ...incoming.slice(5, 19),
    ],
    { kind: "turn", phase: 0 },
  );
  add(
    [
      ...leaving.slice(3, 20).reverse(),
      [821.25, 474.29],
      [821.44, 471.71],
      [822.64, 469.42],
      [824.62, 467.56],
      [828.24, 465.95],
      [839.78, 460.72],
      [851.5, 454.42],
    ],
    { kind: "turn", phase: 1 },
  );
}
// Join adjacent county features before calculating tangents. Both lanes
// continue across survey segment boundaries without resetting steering.
export function networkPaths(roads, add) {
  const lines = [];
  for (const { name, xy } of roads) {
    if (name === "WINDING CREEK RD" || name === "PAINTED ROCK CT") continue;
    const path = xy.filter(
      ([x, n]) =>
        !(
          (name === "RIVER RD" && n > 60 && n < 460.33) ||
          (name === "OLYMPIC VALLEY RD" && x > 1707.53)
        ),
    );
    if (path.length > 1) lines.push({ name, path });
  }
  const same = (p, q) => p[0] === q[0] && p[1] === q[1];
  while (lines.length) {
    const { name, path } = lines.pop();
    if (name)
      for (let i = 0; i < lines.length; i++) {
        const other = lines[i];
        if (other.name !== name) continue;
        const next = other.path;
        if (same(path.at(-1), next[0])) path.push(...next.slice(1));
        else if (same(path[0], next.at(-1))) path.unshift(...next.slice(0, -1));
        else if (same(path.at(-1), next.at(-1)))
          path.push(...next.slice(0, -1).reverse());
        else if (same(path[0], next[0]))
          path.unshift(...next.slice(1).reverse());
        else continue;
        lines.splice(i, 1);
        i = -1;
      }
    const highway = name === "RIVER RD",
      valley = name === "OLYMPIC VALLEY RD";
    if (
      (highway && path.at(-1)[1] < path[0][1]) ||
      (valley && path.at(-1)[0] > path[0][0])
    )
      path.reverse();
    for (const side of [1, -1]) {
      const pts = path.map(([x, n], i) => {
        if (highway && Math.abs(n - 60) < 0.1)
          return [side > 0 ? 1762.9 : 1758.7, 60];
        if (highway && n === 460.33) return [side > 0 ? 1882.45 : 1878.35, n];
        if (valley && x === 1707.53) return [x, side > 0 ? 255.55 : 251.9];
        const flare = valley ? clamp((x - 1150) / 540) : 0;
        return shift(
          path,
          i,
          (highway ? 2.12 : valley ? 1.84 : 1.49) * side + 2.12 * flare,
        );
      });
      if (side < 0) pts.reverse();
      add(pts, {
        kind: valley || highway ? "arterial" : "local",
        phase: side > 0 || valley || highway ? 0 : 1,
      });
    }
  }
}
