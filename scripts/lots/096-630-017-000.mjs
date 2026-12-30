// Painted Rock Estates, lot 17. See the reviewed 096-630-017-000 dossier.
// House axes pivot at the LiDAR spine. X runs east, Y north. Z is NAVD88 minus 1800.
// Wall faces under eaves, window reveals, colors and hidden returns are photo estimates.
import * as T from "three";

const wood = 0xa56943,
  cedar = 0x98613d,
  shadow = 0x74452e,
  bark = 0x583b2e,
  trim = 0x302829,
  metal = 0x24272a,
  sill = 0x604338,
  roof = 0x514949,
  edge = 0x393336,
  glass = 0x486471,
  stone = 0x8d8174;
const E = 1620.2,
  N = 1054.34,
  A = (1.7 * Math.PI) / 180,
  C = Math.cos(A),
  S = Math.sin(A);

export function build({ grade, lod }) {
  const lot = new T.Group();
  lot.position.set(E, 0, -N);
  lot.rotation.y = A;
  const ground = (x, y) => grade(E + C * x - S * y, N + S * x + C * y);
  const local = (e, n) => [
    (e - E) * C + (n - N) * S,
    (n - N) * C - (e - E) * S,
  ];
  const close = lod === 0,
    detail = lod < 2;
  const material = new Map();
  const cube = new T.BoxGeometry(),
    column = new T.CylinderGeometry(1, 1, 1, close ? 12 : 6);
  let layer;
  function start(name) {
    layer = new T.Group();
    layer.name = name;
    lot.add(layer);
  }
  function add(g, c) {
    if (!material.has(c))
      material.set(
        c,
        new T.MeshStandardMaterial({ color: c, side: T.DoubleSide }),
      );
    const m = new T.Mesh(g, material.get(c));
    layer.add(m);
    return m;
  }
  function box(x, y, z, w, d, h, c) {
    const m = add(cube, c);
    m.scale.set(w, h, d);
    m.position.set(x, z, -y);
    return m;
  }
  function brick(x, y, u, v, b, t, c) {
    return box(
      (x + u) / 2,
      (y + v) / 2,
      (b + t) / 2,
      Math.abs(x - u),
      Math.abs(y - v),
      Math.abs(b - t),
      c,
    );
  }
  function post(x, y, b, t, r, c = trim) {
    const m = add(column, c);
    m.position.set(x, (b + t) / 2, -y);
    m.scale.set(r, t - b, r);
    if (close) box(x, y, t - 0.08, 2.26 * r, 2.26 * r, 0.15, metal);
  }
  function strip(x, y, z, u, v, t, r, c) {
    const delta = new T.Vector3(u - x, t - z, y - v),
      m = box((x + u) / 2, (y + v) / 2, (z + t) / 2, r, r, delta.length(), c);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  }
  function face(points, c) {
    const a = [];
    for (let i = 1; i + 1 < points.length; i++)
      for (const [x, y, z] of [points[0], points[i], points[i + 1]])
        a.push(x, z, -y);
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(a, 3));
    g.computeVertexNormals();
    add(g, c);
  }
  // Extrude a sequence of fitted cross sections. Separate perpendicular volumes
  // let the visible valleys follow the competing pitches, including the shed infills.
  function span(axis, start, end, lo, hi, section, bottom, c = wood) {
    const xyz = (x, y, z) => (axis === "x" ? [y, x, z] : [x, y, z]);
    const line = (x, y, z, u, v, t, r, col) =>
      strip(...xyz(x, y, z), ...xyz(u, v, t), r, col);
    for (let j = 1; j < section.length; j++) {
      const [a, h] = section[j - 1],
        [b, k] = section[j];
      face(
        [xyz(a, start, h), xyz(b, start, k), xyz(b, end, k), xyz(a, end, h)],
        roof,
      );
      const thickness = 0.19;
      for (const y of [start, end]) {
        face(
          [
            xyz(a, y, h),
            xyz(a, y, h - thickness),
            xyz(b, y, k - thickness),
            xyz(b, y, k),
          ],
          trim,
        );
        if (detail) line(a, y, h - 0.035, b, y, k - 0.035, 0.075, edge);
      }
      if (lod < 3)
        face(
          [
            xyz(a, end, h - thickness),
            xyz(b, end, k - thickness),
            xyz(b, start, k - thickness),
            xyz(a, start, h - thickness),
          ],
          bark,
        );
      if (detail) line(a, start, h, a, end, h, 0.07, edge);
      if (close && Math.abs(h - k) > 0.3) {
        const steps = Math.round(Math.hypot(b - a, k - h) / 0.23);
        for (let l = 1; l < steps; l++) {
          const x = a + ((b - a) * l) / steps,
            z = h + ((k - h) * l) / steps;
          line(x, start + 0.04, z, x, end - 0.04, z, 0.022, 0x453e3f);
        }
      }
      if (bottom !== null) {
        const l = a + (j === 1 ? 0.42 : 0),
          r = b - (j === section.length - 1 ? 0.42 : 0);
        const height = (u) => h + ((u - a) * (k - h)) / (b - a) - 0.1;
        for (const y of [lo, hi]) {
          face(
            [
              xyz(l, y, bottom),
              xyz(r, y, bottom),
              xyz(r, y, height(r)),
              xyz(l, y, height(l)),
            ],
            c,
          );
          if (close) {
            for (
              let z = bottom + 0.18;
              z < Math.max(height(l), height(r));
              z += 0.18
            ) {
              const u =
                l + ((z - height(l)) * (r - l)) / (height(r) - height(l));
              let p = l,
                q = r;
              if (z > height(l)) p = u;
              if (z > height(r)) q = u;
              if (q - p > 0.025) line(p, y, z, q, y, z, 0.015, shadow);
            }
          }
        }
        if (j === 1 || j === section.length - 1) {
          const x = j === 1 ? l : r;
          face(
            [
              xyz(x, lo, bottom),
              xyz(x, hi, bottom),
              xyz(x, hi, height(x)),
              xyz(x, lo, height(x)),
            ],
            c,
          );
        }
      }
    }
    for (const [x, z] of [section[0], section.at(-1)])
      face(
        [
          xyz(x, start, z),
          xyz(x, end, z),
          xyz(x, end, z - 0.19),
          xyz(x, start, z - 0.19),
        ],
        trim,
      );
  }
  function shell(l, b, r, t, z0, z1, c) {
    brick(l, b, r, t, z0, z1, c);
    if (detail) {
      for (const x of [l, r])
        for (const y of [b, t])
          box(x, y, (z0 + z1) / 2, 0.145, 0.145, z1 - z0, trim);
      if (close)
        for (let z = z0 + 0.18; z < z1; z += 0.18) {
          for (const x of [l, r])
            box(x, (b + t) / 2, z, 0.014, t - b, 0.017, shadow);
          for (const y of [b, t])
            box((l + r) / 2, y, z, r - l, 0.014, 0.017, shadow);
        }
    }
  }
  start("Foundation");
  // The interpolated ground descends toward the east walkout level.
  brick(-6.55, -4.6, 7.32, 3.05, 71, 76.7, stone);
  brick(-6.55, 3.05, -2.69, 5.66, 71, 76.7, stone);
  brick(7.25, -3.7, 13.56, 3.65, 70, 73.97, stone);
  start("Cedar");
  shell(-6.55, -4.6, 7.32, 5.66, 76.7, 80.17, wood);
  shell(7.23, -3.7, 13.56, 3.65, 73.96, 80.05, cedar);
  shell(-2.7, 3, 7.3, 5.64, 73.96, 76.69, cedar);
  brick(-2.71, 3, 7.26, 5.65, 70, 73.97, stone);
  // West stair landing and the clad back wall over the steep grade.
  brick(-6.5, 5.62, 7.31, 6.54, 76.8, 80.2, cedar);
  start("Roof");
  span(
    "x",
    -8.6,
    7.97,
    -7.74,
    7.28,
    [
      [-4.84, 80.45],
      [0, 84.66],
      [4.8, 80.5],
    ],
    79.98,
  );
  span(
    "y",
    -4.97,
    0.02,
    -4.65,
    -0.5,
    [
      [-7.34, 82.23],
      [-4.14, 84.69],
      [-2.13, 83.14],
      [0.56, 83.14],
      [2.54, 84.63],
      [5.67, 82.28],
    ],
    80.06,
  );
  span(
    "y",
    -0.01,
    7.41,
    0.45,
    6.55,
    [
      [-8.51, 81.23],
      [-4.12, 84.71],
      [-2.61, 83.5],
      [3.16, 83.5],
      [4.7, 84.66],
      [7.94, 82.2],
    ],
    80.08,
    cedar,
  );
  span(
    "x",
    7.18,
    14.29,
    7.4,
    13.56,
    [
      [-4.1, 80.02],
      [0.05, 83.42],
      [4.16, 80.05],
    ],
    79.96,
  );
  span(
    "y",
    -8.35,
    -3.65,
    -5,
    -4.6,
    [
      [3.19, 80.13],
      [5.65, 82.08],
      [8.12, 80.13],
    ],
    null,
  );
  brick(-8.34, -6.86, 7.98, -4.52, 79.9, 80.22, edge);
  brick(-8.34, -4.56, -6.48, 2.64, 79.88, 80.2, edge);
  brick(-3.4, 5.67, 7.7, 7.56, 79.88, 80.19, trim);
  // Wood-clad chimney on the north slope of the east wing.
  brick(11.94, 2.39, 13.01, 3.55, 79.7, 84.54, wood);
  brick(11.81, 2.29, 13.13, 3.67, 84.55, 84.99, metal);
  // Keep private access in the distance model, independent of house detailing.
  start("Driveway");
  // NAIP m_3912055_nw_10_060_20240812. Sections [north, west E, east E].
  // The east edge under roof shadow follows the door plane with a small
  // overlap into the foundation. The shadowed northern return follows the
  // continuous low-gradient strip of LiDAR returns to about E1612.
  const wall = (n) => E + (-6.5 - (n - N) * S) / C;
  const sections = [
    [1031.21, 1603.5, 1610.6], // beneath the higher court surface
    [1034.5, 1603.9, 1610.4],
    [1036.5, 1604.6, 1609.9],
    [1038.4, 1604.4, 1609.5],
    [1041.5, 1603.9, 1608.6],
    [1044.5, 1603.3, 1608.3],
    [1046.5, 1602.9, 1608.6],
    [1047.4, 1602.7, 1609.1],
    [1048, 1602.6, 1610.2],
    [1048.4, 1602.5, 1611.7],
    [1048.65, 1602.45, 1612.5],
    [1049.4, 1602.3, wall(1049.4)],
    [1052, 1602.1, wall(1052)],
    [1054.5, 1602.4, wall(1054.5)],
    [1056.6, 1603.2, wall(1056.6)],
    [1058, 1603.9, wall(1058)],
    [1059.1, 1604.6, wall(1059.1)],
    [1060.2, 1605.1, 1613.2],
    [1061.4, 1605.9, 1612.8],
    [1062.7, 1606.6, 1612.7],
    [1064, 1607.9, 1612.4],
    [1064.5, 1608.6, 1612.2],
    [1065, 1609.3, 1611.7],
    [1065.3, 1610.2, 1611.1],
  ];
  const positions = [],
    colors = [],
    indices = [];
  const cols = [16, 10, 6, 6][lod],
    spacing = [0.36, 0.6, 1, 1.8][lod];
  const mix = T.MathUtils.lerp;
  let seed = 155;
  for (let i = 1; i < sections.length; i++) {
    const a = sections[i - 1],
      b = sections[i];
    const rows = Math.ceil(
      Math.max(b[0] - a[0], Math.abs(b[2] - a[2])) / spacing,
    );
    for (let j = i === 1 ? 0 : 1; j <= rows; j++) {
      const [n, left, right] = a.map((v, k) => mix(v, b[k], j / rows));
      // Pale shoulder against the cut slope, much thinner on the lawn side.
      // Color and wear are estimates. No raised curb is established.
      const west = 0.45 + 0.1 * Math.sin(n * 1.8);
      // Retain the terrain break beside the back steps at coarse levels.
      const east = Math.max(0.18, right - 1612.5);
      for (let k = 0; k <= cols; k++) {
        const e =
          k === 0
            ? left
            : k === cols
              ? right
              : mix(left + west, right - east, (k - 1) / (cols - 2));
        const [x, y] = local(e, n);
        const color = new T.Color(0x70706e);
        if (k === 0) color.setHex(0xb6a993);
        else if (k === cols && n < 1048.5) color.setHex(0x958c7e);
        seed = (seed * 16807) % 2147483647;
        color.multiplyScalar(0.935 + (seed / 2147483647) * 0.13);
        const idx = positions.length / 3;
        positions.push(x, grade(e, n) + 0.055, -y);
        colors.push(color.r, color.g, color.b);
        if (idx > cols && k > 0) {
          const prev = idx - cols - 1;
          indices.push(prev - 1, prev, idx, prev - 1, idx, idx - 1);
        }
      }
    }
  }
  const asphalt = new T.BufferGeometry();
  asphalt.setIndex(indices);
  asphalt.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  asphalt.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  asphalt.computeVertexNormals();
  layer.add(
    new T.Mesh(
      asphalt,
      new T.MeshStandardMaterial({
        vertexColors: true,
        side: T.DoubleSide,
      }),
    ),
  );

  // Distinct stone walk between the court and entry steps.
  function ribbon(nodes, color, offset) {
    const curve = new T.CatmullRomCurve3(
      nodes.map(([x, y, w]) => new T.Vector3(...local(x, y), w)),
    );
    const steps = detail ? 32 : lod === 2 ? 17 : 10,
      across = detail ? 4 : 2;
    let prev = [];
    for (let i = 0; i <= steps; i++) {
      const u = i / steps,
        p = curve.getPoint(u),
        d = curve.getTangent(u);
      const norm = Math.hypot(d.x, d.y);
      const row = [];
      for (let j = 0; j <= across; j++) {
        const f = ((j / across - 0.5) * p.z) / norm,
          x = p.x - f * d.y,
          y = p.y + f * d.x;
        row.push([x, y, ground(x, y) + offset]);
        if (i && j) face([prev[j - 1], prev[j], row[j], row[j - 1]], color);
      }
      prev = row;
    }
  }
  ribbon(
    [
      [1616.3, 1032.64, 1.34],
      [1619.45, 1036.74, 1.37],
      [1622.6, 1041, 1.39],
      [1625.86, 1045.96, 1.47],
    ],
    0xb5aa94,
    0.073,
  );
  start("Frontage");
  // Porch slabs, stone bases, two wide risers to the path.
  brick(-7.94, -6.83, 7.8, -4.52, 75.88, 77.07, stone);
  brick(3.49, -8.11, 7.83, -6.8, 75.19, 77.06, stone);
  brick(4.15, -8.44, 7.24, -8.07, 75.6, 76.88, stone);
  brick(4.15, -8.78, 7.24, -8.42, 75.67, 76.68, stone);
  if (detail) {
    brick(-7.96, -6.88, 7.85, -4.5, 76.97, 77.09, 0xaea18e);
    brick(3.43, -8.15, 7.87, -6.82, 76.97, 77.08, 0xafa08c);
    for (const [x, y, len] of [
      [-7.75, -6.85, 11.19],
      [3.5, -8.12, 4.32],
    ]) {
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < len - 0.15; j += 0.57) {
          const w = Math.min(0.55, len - j);
          box(
            x + j + w / 2,
            y,
            76.86 - i * 0.2,
            w,
            0.06,
            0.18,
            [0x948573, 0x807365, 0xa48d7a][(i + Math.round(j / 0.57)) % 3],
          );
        }
      }
    }
  }
  if (lod === 3) return lot;
  start("Joinery");
  if (detail) {
    for (const x of [11.93, 13.02])
      for (const y of [2.38, 3.56]) box(x, y, 82.2, 0.11, 0.11, 4.7, trim);
    for (const x of [-6.85, 5.2]) box(x, -4.65, 81.22, 0.18, 0.18, 2.28, trim);
    for (const x of [-8, 7.51]) box(x, 6.55, 80.85, 0.17, 0.17, 2.03, trim);
    brick(11.78, 2.25, 13.16, 3.69, 84.49, 84.62, trim);
    brick(-7.76, -4.64, -6.3, -3.33, 80.12, 81.05, cedar);
    brick(-7.94, -4.76, -6.28, -3.3, 81.04, 81.22, roof);
  }
  // Openings in the three visible facades. Glass is an opaque blue-grey.
  function window(side, wall, a, z, w, h, n = 2, m = 1, col = glass) {
    const out = side === "w" || side === "s" ? -1 : 1;
    const part = (u, v, width, height, d, o, c) => {
      const t = wall + out * o;
      if (side === "n" || side === "s")
        box(a + u, t, z + v, width, d, height, c);
      else box(t, a + u, z + v, d, width, height, c);
    };
    part(0, h / 2, w + 0.18, h + 0.17, 0.09, 0.047, bark);
    part(0, h / 2, w, h, 0.045, 0.112, col);
    if (!detail) return;
    part(0, -0.046, w + 0.3, 0.105, 0.25, 0.123, sill);
    part(0, h + 0.058, w + 0.26, 0.119, 0.185, 0.115, trim);
    for (let i = 0; i <= n; i++)
      part(
        -w / 2 + (w * i) / n,
        h / 2,
        i === 0 || i === n ? 0.083 : 0.057,
        h + 0.04,
        0.11,
        0.16,
        metal,
      );
    for (let i = 0; i <= m; i++)
      part(0, (h * i) / m, w, 0.048, 0.09, 0.156, metal);
    if (close) part(0, h - 0.065, w - 0.05, 0.061, 0.015, 0.145, 0x354853);
  }
  window("s", -4.65, -4.14, 80.34, 3.18, 2.1, 4);
  window("s", -4.65, -4.14, 82.83, 1.53, 1, 2, 2, 0x6f8997);
  window("s", -4.65, 2.54, 80.93, 1.78, 1.53);
  window("s", -4.65, 2.54, 82.8, 1.45, 0.94, 2, 2);
  window("s", -4.65, -0.21, 81.08, 0.98, 1.32);
  for (const x of [-4.82, -0.76, 2.52]) window("s", -4.6, x, 77.85, 1.32, 1.23);
  window("s", -4.6, 5.6, 77.15, 1.63, 2.28, 2, 1, 0x324350);
  window("w", -7.74, -1.3, 80.21, 1.68, 2.29);
  window("w", -7.74, -1.3, 82.69, 1.03, 0.6);
  window("e", 13.56, 0, 77.58, 3.71, 2.87, 4);
  window("e", 13.56, 0, 80.72, 1.98, 1.41, 2, 2);
  window("e", 13.56, -1.93, 74.38, 0.94, 1.64);
  window("e", 13.56, 0.55, 74.38, 1.67, 1.56);
  window("n", 3.65, 9.71, 77.39, 2.76, 2.24, 3);
  window("n", 3.65, 10.87, 74.2, 2.61, 2.28, 3);
  window("n", 3.65, 8.49, 74.43, 0.91, 1.65);
  window("n", 6.55, 0.1, 81.18, 1.78, 1.48, 2, 2);
  window("n", 6.55, 4.53, 80.32, 1.74, 2.3);
  window("n", 6.55, -4.12, 81.1, 1.51, 1.53);
  for (const x of [-4.5, 0.99, 4.76])
    window("n", 6.54, x, 77.49, 2.31, 2.09, 3);
  window("n", 5.64, 4.55, 74.11, 2.39, 2.21, 3);
  window("n", 5.64, -0.35, 74.44, 1.81, 1.56);
  start("Garage");
  // Two westward doors. The widths split the measured clear apron.
  for (const y of [-2.74, 0.56]) {
    box(-6.621, y, 78.05, 0.14, 3.14, 2.69, bark);
    box(-6.713, y, 77.99, 0.075, 2.91, 2.52, cedar);
    if (detail) {
      for (let i = -1; i <= 1; i++)
        box(-6.755, y + i * 0.93, 78.78, 0.061, 0.77, 0.42, 0x52636a);
      for (let i = 0; i <= 4; i++)
        box(-6.77, y - 1.39 + i * 0.695, 77.99, 0.053, 0.034, 2.5, bark);
      for (const z of [76.8, 77.6, 78.45, 79.18])
        box(-6.785, y, z, 0.054, 2.88, 0.075, shadow);
      for (const dir of [-1, 1])
        strip(-6.79, y, 76.78, -6.79, y + dir * 1.33, 78.44, 0.082, sill);
    }
  }
  start("Decks");
  function rail(x, y, u, v, b, t = b) {
    if (!detail) return;
    const n = Math.ceil(Math.hypot(x - u, y - v) / 1.75);
    for (let i = 0; i <= n; i++)
      box(
        x + ((u - x) * i) / n,
        y + ((v - y) * i) / n,
        b + ((t - b) * i) / n + 0.54,
        0.088,
        0.088,
        1.08,
        metal,
      );
    strip(x, y, b + 1.06, u, v, t + 1.06, 0.085, metal);
    if (close)
      for (let i = 1; i <= 7; i++)
        strip(x, y, b + 0.128 * i, u, v, t + 0.128 * i, 0.019, metal);
  }
  function balcony(x, y, u, v, b, dir) {
    rail(x, y, u, y, b);
    rail(x, y, x, v, b);
    rail(u, y, u, v, b);
    if (close && dir === "rear")
      for (let j = x + 0.14; j < u; j += 0.18)
        box(j, (y + v) / 2, b + 0.002, 0.014, Math.abs(v - y), 0.007, bark);
  }
  for (const x of [-7.62, -3.79, 0.24, 3.66, 7.57])
    post(x, -6.52, 77.04, 79.96, 0.16);
  for (const x of [3.66, 7.57]) {
    post(x, -7.88, 77.05, 80.22, 0.17);
    if (detail) strip(x, -7.88, 79.97, 5.65, -7.88, 81.73, 0.19, bark);
  }
  for (const x of [-7.68, 7.45]) post(x, -5, 76.6, 79.94, 0.14);
  brick(-6.8, -6.81, -1.53, -4.19, 80.2, 80.28, bark);
  balcony(-6.76, -6.73, -1.59, -4.65, 80.28);
  rail(-8.24, -2.51, -8.24, 0.31, 80.21);
  rail(-8.24, -2.51, -7.65, -2.51, 80.21);
  rail(-8.24, 0.31, -7.65, 0.31, 80.21);
  // Lower wraparound deck on the exposed downhill level.
  brick(-2.52, 5.58, 7.38, 8.34, 76.94, 77.21, trim);
  brick(7.35, 3.64, 13.87, 7.64, 76.93, 77.2, bark);
  for (const x of [-2.31, 1.53, 5.63, 7.19, 10.49, 13.57]) {
    const y = x > 7.2 ? 7.38 : 8.02;
    post(x, y, ground(x, y) - 0.22, 77, 0.145);
    if (x < 7.2) post(x, y - 0.74, 77.2, 79.92, 0.15);
  }
  rail(-2.43, 8.25, 7.31, 8.25, 77.21);
  rail(7.31, 8.25, 7.31, 7.56, 77.21);
  rail(7.31, 7.56, 13.8, 7.56, 77.2);
  rail(13.8, 7.56, 13.8, 3.62, 77.2);
  balcony(2.74, 7.5, 6.37, 6.53, 80.19, "rear");
  // Steps rising from western apron to upper side landing, bounded by a dark rail.
  function stairs(x, y, x1, width, z, t, n) {
    const run = (x1 - x) / n,
      rise = (t - z) / n;
    if (detail) {
      for (let j = 1; j <= n; j++)
        box(
          x + run * (j - 0.5),
          y,
          z + j * rise - 0.055,
          run + 0.019,
          width,
          0.11,
          sill,
        );
      for (const side of [-1, 1]) {
        const yy = y + side * (width / 2 - 0.04);
        strip(x, yy, z - 0.14, x1, yy, t - 0.14, 0.19, trim);
        rail(x, yy, x1, yy, z, t);
      }
    } else strip(x, y, z, x1, y, t, 0.34, bark);
  }
  brick(-7.82, 2.23, -6.47, 3.91, 79.91, 80.19, trim);
  post(-7.71, 3.76, 76.22, 80.02, 0.16);
  stairs(-12.03, 3.11, -7.79, 1.37, ground(-12.03, 3.1) + 0.02, 80.2, 18);
  stairs(-5.11, 7.1, -2.5, 1.51, ground(-5.11, 7.1), 77.21, 9);
  return lot;
}
