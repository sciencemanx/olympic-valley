// Painted Rock Estates, lot 17. See the reviewed 096-630-017-000 dossier.
// House axes pivot at the LiDAR spine. X runs east, Y north. Z is NAVD88 minus 1800.
// Wall faces under eaves, window reveals, colors and hidden returns are photo estimates.
import * as T from "three";
import { lotMaterial } from "./materials.mjs";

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
  // Keep the photograph-matched palette independent of the assumed finish.
  // In particular, dark timber and the metal downpipe share a color.
  const materials = new Map();
  function finish(kind, color) {
    const key = kind + ":" + color;
    if (!materials.has(key)) materials.set(key, lotMaterial(kind, color));
    return materials.get(key);
  }
  const wood = finish("wood", 0xb37848),
    cedar = finish("wood", 0xa5693e),
    shadow = finish("wood", 0x805335),
    bark = finish("wood", 0x583b2e),
    trim = finish("paintedWood", 0x312929),
    hardware = finish("paintedMetal", 0x312929),
    metal = finish("paintedMetal", 0x24272a),
    sill = finish("wood", 0x604338),
    roof = finish("roof", 0x4c4949),
    edge = finish("paintedMetal", 0x312e31),
    glass = finish("glass", 0x486471),
    stone = finish("stone", 0x8d8174);
  const cube = new T.BoxGeometry(),
    column = new T.CylinderGeometry(1, 1, 1, close ? 12 : 6);
  let layer;
  function start(name) {
    layer = new T.Group();
    layer.name = name;
    lot.add(layer);
  }
  function add(g, material) {
    const m = new T.Mesh(g, material);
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
    if (close) {
      box(x, y, t - 0.065, 2.26 * r, 2.26 * r, 0.13, metal);
      const base = add(column, metal);
      base.position.set(x, b + 0.045, -y);
      base.scale.set(r + 0.022, 0.1, r + 0.022);
    }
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
  const gableSiding = new T.Group();
  gableSiding.name = "Gable siding";
  lot.add(gableSiding);
  function span(axis, start, end, lo, hi, section, bottom, c = wood) {
    const xyz = (x, y, z) => (axis === "x" ? [y, x, z] : [x, y, z]);
    const line = (x, y, z, u, v, t, r, col) =>
      strip(...xyz(x, y, z), ...xyz(u, v, t), r, col);
    for (let j = 1; j < section.length; j++) {
      // Optional third coordinate trims a rake where two roofs meet.
      const [a, h, aEnd = end] = section[j - 1],
        [b, k, bEnd = end] = section[j];
      face(
        [xyz(a, start, h), xyz(b, start, k), xyz(b, bEnd, k), xyz(a, aEnd, h)],
        roof,
      );
      const thickness = 0.19;
      for (const [y, v] of [
        [start, start],
        [aEnd, bEnd],
      ]) {
        face(
          [
            xyz(a, y, h),
            xyz(a, y, h - thickness),
            xyz(b, v, k - thickness),
            xyz(b, v, k),
          ],
          trim,
        );
        if (detail) {
          line(a, y, h - 0.035, b, v, k - 0.035, 0.075, edge);
          line(a, y, h - 0.188, b, v, k - 0.188, 0.066, bark);
        }
      }
      if (lod < 3)
        face(
          [
            xyz(a, aEnd, h - thickness),
            xyz(b, bEnd, k - thickness),
            xyz(b, start, k - thickness),
            xyz(a, start, h - thickness),
          ],
          bark,
        );
      if (detail) line(a, start, h, a, aEnd, h, 0.07, edge);
      if (close && Math.abs(h - k) > 0.3) {
        const steps = Math.round(Math.hypot(b - a, k - h) / 0.23);
        for (let l = 1; l < steps; l++) {
          const x = a + ((b - a) * l) / steps,
            z = h + ((k - h) * l) / steps;
          line(
            x,
            start + 0.04,
            z,
            x,
            T.MathUtils.lerp(aEnd, bEnd, l / steps) - 0.04,
            z,
            0.014,
            finish("roof", 0x423f40),
          );
        }
      }
      if (bottom !== null) {
        const roofLayer = layer;
        layer = gableSiding;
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
                h === k
                  ? l
                  : l + ((z - height(l)) * (r - l)) / (height(r) - height(l));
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
        layer = roofLayer;
      }
    }
    for (const [x, z, limit = end] of [section[0], section.at(-1)])
      face(
        [
          xyz(x, start, z),
          xyz(x, limit, z),
          xyz(x, limit, z - 0.19),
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
  // The front wall is set behind the two projecting gables. The east
  // walkout has a longer ground floor below the projecting glazed bay.
  brick(-6.55, -3.75, -2.74, 5.35, 71, 76.72, stone);
  brick(-2.74, -3.75, 7.28, 2.9, 71, 76.72, stone);
  brick(-2.74, 2.9, 12.95, 5.48, 70, 74, stone);
  brick(7.25, -3.7, 12.95, 2.9, 70, 74, stone);
  start("Cedar");
  shell(-6.55, -3.75, 7.32, 5.35, 76.7, 80.14, wood);
  shell(-2.74, 2.9, 7.3, 5.48, 73.96, 76.93, cedar);
  shell(7.3, -3.7, 12.95, 5.48, 73.96, 77.03, cedar);
  shell(7.23, -3.71, 13.36, 3.65, 77, 80.05, wood);
  shell(12.92, -2.21, 13.94, 2.21, 77.05, 80.18, wood);
  brick(13.28, -2.26, 14.01, 2.26, 76.87, 77.13, trim);
  // The upper central return looks east over the open deck. A recessed
  // wall behind it leaves room for the smaller upper balcony.
  shell(-1.63, 5.32, 7.31, 6.45, 76.88, 80.11, wood);
  shell(5.89, 1.16, 7.54, 6.94, 80.03, 83.38, wood);
  start("Roof");
  // West gable dies into the taller north and south cross gables. Trim
  // its eave near the garage balcony to the measured return at Z81.9.
  span(
    "x",
    -7.92,
    7.28,
    -7.12,
    7.25,
    [
      [-3.38, 81.75],
      [0, 84.66],
      [3.47, 81.65],
    ],
    79.98,
  );
  // The south plane meets the west pitch at the same elevation. Lap
  // only 4 cm under it so the rake cannot project through the balcony wall.
  const valleyEnd = (z) => (3.38 * (z - 84.66)) / (84.66 - 81.75) + 0.04;
  span(
    "y",
    -5.04,
    0,
    -4.65,
    -1.32,
    [
      [-7.34, 82.23, valleyEnd(82.23)],
      [-4.14, 84.69],
      [-2.13, 83.14],
      [0.56, 83.14],
      [2.54, 84.63],
      [5.67, 82.28],
    ],
    80.06,
  );
  // Separate the north wall from the extended western roof. The open
  // space below the west eave shelters the two runs of the stair.
  span(
    "y",
    2.64,
    7.41,
    2.78,
    6.55,
    [
      [-8.54, 81.2],
      [-6.53, 82.8],
    ],
    null,
  );
  span(
    "y",
    0,
    7.41,
    0.45,
    6.55,
    [
      [-6.53, 82.8],
      [-4.12, 84.71],
      [-2.61, 83.5],
      [3.16, 83.5],
      [4.7, 84.66],
      [6.19, 83.52],
      [7.94, 83.49],
    ],
    null,
  );
  span(
    "x",
    7.18,
    14.29,
    7.4,
    13.36,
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
    -8.02,
    -4.5,
    [
      [3.19, 80.13],
      [5.65, 82.08],
      [8.12, 80.13],
    ],
    79.96,
  );
  // Western canopy over the projecting corner and the porch perimeter.
  span(
    "x",
    -7.65,
    -6.45,
    -7.39,
    -6.61,
    [
      [-4.55, 81.76],
      [-2.92, 82.08],
    ],
    null,
  );
  brick(-8.01, -6.86, 7.98, -3.62, 79.94, 80.21, edge);
  brick(-8.01, -3.65, -6.44, 3.1, 79.96, 80.23, edge);
  brick(-3.4, 5.32, 7.7, 7.56, 79.93, 80.19, trim);
  // Main eaves beyond the offset cross gables, including the central
  // east-facing shed return and the recess over the east wing.
  span(
    "x",
    5.51,
    7.96,
    5.73,
    7.46,
    [
      [-4.75, 80.39],
      [-2.68, 82.38],
    ],
    80.1,
  );

  start("Cedar returns");
  shell(-6.52, 0.33, 5.95, 5.35, 80.01, 82.42, wood);
  // The central vertical return closes the gap below the flat north saddle.
  brick(-2.59, 2, 5.98, 5.32, 82.35, 83.36, wood);
  brick(-2.61, 5.32, 5.94, 6.465, 83.27, 83.38, wood);
  shell(-6.55, 5.33, -2.6, 5.95, 76.12, 80.12, wood);
  brick(-6.55, 5.33, -2.6, 5.95, 74.91, 76.13, stone);
  shell(-2.59, 5.31, 5.96, 6.47, 80.1, 83.28, wood);
  shell(-4.66, 5.31, -2.6, 5.92, 80.12, 83.24, cedar);
  // Close the two offset north gables, following the pitch to the rake.
  for (const [x, y, w, h] of [
    [-4.12, 5.35, 2.47, 84.71],
    [4.7, 6.47, 2.45, 84.66],
  ]) {
    face(
      [
        [x - w, y, 82.37],
        [x + w, y, 82.37],
        [x, y, h - 0.08],
      ],
      wood,
    );
    if (close)
      for (let z = 82.51; z < h - 0.17; z += 0.18) {
        const run = (w * (h - 0.08 - z)) / (h - 0.08 - 82.37);
        box(x, y + 0.009, z, run * 2, 0.017, 0.014, shadow);
      }
  }
  // Offset projecting bay on the east gable, under the end fascia.
  face(
    [
      [13.94, -2.21, 80.14],
      [13.94, 2.21, 80.14],
      [13.94, 2.21, 81.51],
      [13.94, 0.05, 83.32],
      [13.94, -2.21, 81.46],
    ],
    wood,
  );
  for (const y of [-2.21, 2.21])
    brick(13.35, y - 0.015, 13.94, y + 0.015, 80.05, 81.5, wood);
  if (close)
    for (let z = 80.23; z < 83.22; z += 0.18) {
      const halfWidth = Math.min(2.21, (83.32 - z) / 0.84);
      box(13.95, 0, z, 0.015, halfWidth * 2, 0.014, shadow);
    }
  // The projecting stack is cedar cased with a ventilated gable cap.
  shell(12.03, 2.42, 12.98, 3.45, 80.03, 84.16, wood);
  brick(11.96, 2.36, 13.05, 3.51, 84.11, 84.23, hardware);
  start("Roof cap");
  span(
    "x",
    11.82,
    13.19,
    12,
    13,
    [
      [2.23, 84.51],
      [2.94, 84.98],
      [3.64, 84.51],
    ],
    null,
  );
  if (detail) {
    for (const x of [12.01, 13])
      for (const y of [2.42, 3.46]) box(x, y, 84.33, 0.09, 0.09, 0.48, metal);
    for (const x of [11.97, 13.04]) {
      box(x, 2.94, 84.37, 0.076, 1.24, 0.07, metal);
      for (const dy of [-0.42, 0, 0.42])
        strip(
          x,
          2.94,
          84.36,
          x,
          2.94 + dy,
          84.86 - Math.abs(dy) * 0.66,
          0.053,
          metal,
        );
    }
  }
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
  const paving = finish("asphalt", 0xffffff);
  paving.vertexColors = true;
  add(asphalt, paving);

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
    finish("stone", 0xb5aa94),
    0.073,
  );
  start("Frontage");
  // Front plinth and two wide risers. The margin facing the lawn is
  // fieldstone in the listing. Individual stone shapes are illustrative.
  brick(-7.94, -6.83, 7.8, -4.55, 75.66, 77.06, stone);
  brick(-6.57, -4.57, 7.8, -3.72, 75.66, 77.06, stone);
  brick(3.49, -8.11, 7.83, -6.8, 75.19, 77.06, stone);
  brick(4.15, -8.44, 7.24, -8.07, 75.6, 76.88, stone);
  brick(4.15, -8.78, 7.24, -8.42, 75.67, 76.68, stone);
  if (detail) {
    const stoneTones = [
      0x9d846e, 0x917763, 0x806a59, 0xa58d78, 0x917361, 0x978472,
    ].map((color) => finish("stone", color));
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    function ledge(x, y, end, north = false) {
      for (let i = 0; i < (north ? 6 : 4); i++) {
        const z = 76.95 - i * 0.204;
        for (let u = x; u < end - 0.04; ) {
          const w = Math.min(end - u, 0.25 + random() * 0.32);
          const thick = 0.075 + random() * 0.05;
          const tone = stoneTones[Math.floor(random() * stoneTones.length)];
          if (north)
            box(y, u + w / 2, z - 0.094, thick, w - 0.012, 0.195, tone);
          else box(u + w / 2, y, z - 0.094, w - 0.012, thick, 0.195, tone);
          u += w;
        }
      }
    }
    ledge(-7.94, -6.84, 3.48);
    ledge(3.46, -8.12, 7.83);
    ledge(-8.12, 7.83, -3.75, true);
    ledge(-6.82, -7.95, -4.58, true);
    for (const [x, y, u, v] of [
      [-7.99, -6.92, 7.87, -4.54],
      [-6.56, -4.54, 7.87, -3.74],
      [3.43, -8.19, 7.87, -6.91],
      [4.08, -8.49, 7.31, -8.17],
      [4.08, -8.83, 7.31, -8.47],
    ]) {
      const z = y < -8.5 ? 76.68 : y < -8.2 ? 76.88 : 77.075;
      brick(x, y, u, v, z - 0.12, z, finish("stone", 0x988a7b));
      if (close) {
        for (let a = x; a < u - 0.03; a += 0.62)
          for (let b = y; b < v - 0.03; b += 0.42)
            brick(
              a,
              b,
              Math.min(a + 0.609, u),
              Math.min(b + 0.409, v),
              z - 0.007,
              z + 0.012,
              finish(
                "stone",
                [0x9d8d7d, 0x978575, 0xa08e7b][Math.floor(random() * 3)],
              ),
            );
      }
    }
    // Recessed plank soffits behind the deep dark fascia.
    for (const [l, b, r, t] of [
      [-7.98, -6.75, 7.83, -3.7],
      [-7.89, -3.71, -6.56, 3.05],
      [3.43, -8.06, 7.87, -6.73],
    ]) {
      brick(l, b, r, t, 79.886, 79.955, bark);
      if (close)
        for (let v = b + 0.12; v < t; v += 0.14)
          box((l + r) / 2, v, 79.881, r - l, 0.013, 0.014, shadow);
    }
    for (const [x, y, u, v] of [
      [-8.01, -6.86, 3.3, -6.86],
      [-8.01, -6.86, -8.01, 3.08],
      [3.26, -8.32, 8.08, -8.32],
    ]) {
      strip(x, y, 79.99, u, v, 79.99, 0.145, trim);
      strip(x, y, 80.17, u, v, 80.17, 0.091, metal);
    }
  }
  if (lod === 3) return lot;
  start("Joinery");
  const teal = finish("paintedWood", 0x244642),
    frame = finish("wood", 0x855533);
  // Individual opaque panes sit behind the casing, sash and sill. The
  // reflected sky tones are estimates from twilight photographs.
  function window(
    side,
    wall,
    a,
    z,
    width,
    h,
    partitions = [1, 1],
    tiers = 1,
    door = false,
  ) {
    const out = side === "w" || side === "s" ? -1 : 1;
    const part = (u, v, w, height, depth, offset, c) => {
      const t = wall + out * offset;
      if (side === "n" || side === "s")
        box(a + u, t, z + v, w, depth, height, c);
      else box(t, a + u, z + v, depth, w, height, c);
    };
    part(0, h / 2, width + 0.21, h + 0.22, 0.067, 0.033, frame);
    part(0, h / 2, width + 0.034, h + 0.02, 0.037, 0.079, teal);
    if (!detail) {
      part(0, h / 2, width - 0.09, h - 0.09, 0.02, 0.105, glass);
      return;
    }
    const sum = partitions.reduce((a, b) => a + b);
    let edge = -width / 2;
    for (const ratio of partitions) {
      const span = (width * ratio) / sum;
      for (let row = 0; row < tiers; row++) {
        const paneH = h / tiers,
          x = edge + span / 2,
          y = paneH * (row + 0.5);
        part(x, y, span - 0.057, paneH - 0.063, 0.018, 0.103, glass);
        if (close) {
          part(
            x,
            y + paneH * 0.48 - 0.025,
            span - 0.064,
            0.043,
            0.016,
            0.115,
            finish("glass", 0x263d42),
          );
          part(
            x,
            y - paneH * 0.48 + 0.05,
            span - 0.066,
            0.062,
            0.012,
            0.114,
            finish("glass", 0x5b737b),
          );
        }
      }
      part(edge, h / 2, 0.058, h + 0.04, 0.072, 0.128, teal);
      edge += span;
    }
    part(width / 2, h / 2, 0.058, h + 0.04, 0.072, 0.128, teal);
    for (let i = 0; i <= tiers; i++)
      part(0, (h * i) / tiers, width, 0.057, 0.062, 0.122, teal);
    for (const sign of [-1, 1])
      part(
        sign * (width / 2 + 0.097),
        h / 2,
        0.114,
        h + 0.24,
        0.145,
        0.084,
        finish("wood", 0xa47247),
      );
    part(
      0,
      h + 0.111,
      width + 0.342,
      0.145,
      0.185,
      0.108,
      finish("wood", 0xa97950),
    );
    part(
      0,
      door ? -0.034 : -0.088,
      width + 0.34,
      door ? 0.04 : 0.104,
      0.239,
      0.125,
      door ? metal : sill,
    );
    if (close && door) {
      part(0.067, 1.08, 0.042, 0.255, 0.078, 0.189, finish("metal", 0xb48c55));
      part(0, 0.082, width, 0.14, 0.064, 0.143, teal);
    }
  }
  // Glazed doors between sidelights, a separate high light in each
  // south gable, then the narrow window over the landing to the west.
  window("s", -4.65, -4.14, 80.33, 3.37, 2.08, [0.57, 1, 1, 0.57], 1, true);
  window("s", -4.65, -4.14, 82.79, 1.47, 0.89, [1, 1], 2);
  window("s", -4.65, 2.54, 80.96, 1.66, 1.41, [1, 1]);
  window("s", -4.65, 2.54, 82.72, 1.29, 0.87, [1, 1], 2);
  window("s", -4.65, -0.51, 81.26, 1.12, 0.91, [1, 1]);
  for (const [x, w] of [
    [-4.83, 1.53],
    [-1.24, 1.58],
    [1.63, 1.09],
  ])
    window("s", -3.75, x, 77.93, w, 1.23, [1, 1]);
  // The inset entrance is dark wood with narrow vertical side glazing.
  box(5.63, -3.82, 78.32, 1.39, 0.16, 2.48, bark);
  box(5.63, -3.92, 78.3, 1.11, 0.082, 2.34, trim);
  if (detail) {
    for (const x of [4.71, 6.55])
      window("s", -3.75, x, 77.38, 0.37, 1.93, [1], 2);
    for (let i = -2; i <= 2; i++)
      box(
        5.63 + i * 0.205,
        -3.978,
        78.29,
        0.192,
        0.038,
        2.26,
        finish("wood", 0x5d3826),
      );
    box(5.99, -4.03, 78.12, 0.039, 0.088, 0.35, finish("metal", 0xbf9165));
    brick(4.3, -4.01, 6.96, -3.74, 79.51, 79.69, trim);
  }
  window("w", -7.12, 0.14, 80.29, 1.35, 2.05, [1, 1], 1, true);
  window("e", 13.94, 0, 77.88, 3.44, 2.45, [0.56, 1.7, 0.56]);
  window("e", 13.94, 0, 80.65, 1.88, 0.93, [1, 1], 2);
  window("e", 12.95, -2.27, 75.03, 1.11, 1.21);
  window("e", 12.95, 2.62, 75.13, 2.7, 1.35, [0.52, 1.35, 0.52]);
  window("n", 3.65, 10.3, 77.34, 3.12, 2.32, [0.45, 1, 1, 0.45], 1, true);
  window("n", 3.65, 8.02, 77.62, 1.06, 1.98, [1, 1], 2);
  window("n", 5.48, 9.25, 74.26, 3.24, 2.32, [0.44, 1, 1, 0.44], 1, true);
  window("n", 5.48, 4.88, 74.66, 2.95, 1.98, [0.46, 1, 1, 0.46], 1, true);
  window("e", 7.54, 4.89, 81.11, 1.47, 1.35, [1, 1], 2);
  window("n", 6.47, 0.71, 80.86, 1.75, 1.69, [1, 1], 2);
  window("n", 6.47, 4.12, 80.27, 1.72, 2.26, [1, 1], 1, true);
  window("n", 6.45, 0.42, 77.38, 2.79, 2.25, [0.62, 1.25, 0.62]);
  window("n", 6.45, 5.53, 77.31, 1.28, 2.33, [1], 1, true);
  window("n", 5.92, -3.53, 80.34, 1.18, 2.13, [1], 1, true);
  // Framed exterior lighting next to both garage doors, the entrance
  // and the doors onto the east deck.
  function lantern(x, y, z) {
    if (!close) return;
    box(x, y, z, 0.16, 0.16, 0.24, finish("matte", 0xffd490));
    box(x, y, z + 0.158, 0.22, 0.22, 0.078, metal);
    box(x, y, z - 0.15, 0.2, 0.2, 0.064, metal);
    for (const i of [-0.08, 0.08])
      for (const j of [-0.08, 0.08])
        box(x + i, y + j, z, 0.021, 0.021, 0.24, hardware);
  }
  lantern(4.21, -3.97, 79.16);
  lantern(7.03, -3.97, 79.16);
  lantern(12.45, 3.81, 79.22);
  start("Garage");
  // Front corners and stair foot bound the two openings. Three glazed
  // panels per door with recessed vertical boards below the high rail.
  for (const y of [-1.98, 1.24]) {
    box(-6.605, y, 78.09, 0.145, 3.2, 2.76, bark);
    box(-6.691, y, 78.04, 0.07, 2.91, 2.52, cedar);
    if (detail) {
      for (const q of [-1, 1])
        box(-6.733, y + q * 1.506, 78.09, 0.24, 0.146, 2.79, shadow);
      box(-6.739, y, 79.42, 0.26, 3.28, 0.17, shadow);
      for (let i = -1; i <= 1; i++) {
        box(-6.751, y + i * 0.925, 78.96, 0.054, 0.815, 0.53, bark);
        box(
          -6.785,
          y + i * 0.925,
          78.96,
          0.02,
          0.75,
          0.462,
          finish("glass", 0x6b7776),
        );
      }
      if (close)
        for (let j = 0; j < 18; j++)
          box(
            -6.748,
            y - 1.36 + j * 0.16,
            77.75,
            0.045,
            0.151,
            1.83,
            finish("wood", [0x8c562f, 0x88502c, 0x865133][j % 3]),
          );
      for (const z of [76.87, 78.63, 79.28])
        box(-6.782, y, z, 0.081, 2.9, 0.091, cedar);
      for (const q of [-1, 0, 1])
        box(-6.785, y + 1.37 * q, 77.75, 0.08, 0.094, 1.85, cedar);
      for (const sign of [-1, 1])
        strip(
          -6.784,
          y,
          76.89,
          -6.784,
          y + sign * 1.33,
          78.59,
          0.103,
          finish("wood", 0xa46538),
        );
    }
  }
  for (const y of [-3.58, 2.87]) {
    box(-6.784, y, 78.92, 0.153, 0.093, 0.53, hardware);
    lantern(-6.903, y, 78.88);
  }
  start("Decks");
  function rail(x, y, u, v, b, t = b, vertical = false) {
    if (!detail) return;
    const length = Math.hypot(u - x, v - y),
      n = Math.ceil(length / 1.58);
    function upright(f, w, height, base, c) {
      box(
        mix(x, u, f),
        mix(y, v, f),
        mix(b, t, f) + base + height / 2,
        w,
        w,
        height,
        c,
      );
    }
    for (let i = 0; i <= n; i++) upright(i / n, 0.084, 1.086, -0.036, metal);
    strip(x, y, b + 1.04, u, v, t + 1.04, 0.082, metal);
    strip(x, y, b + 0.124, u, v, t + 0.124, 0.049, metal);
    if (!close) return;
    if (vertical) {
      const steps = Math.ceil(length / 0.14);
      for (let i = 1; i < steps; i++)
        upright(i / steps, 0.031, 0.904, 0.114, metal);
    } else {
      for (let j = 1; j < 8; j++)
        strip(
          x,
          y,
          b + 0.129 + j * 0.11,
          u,
          v,
          t + 0.129 + j * 0.11,
          0.012,
          finish("metal", 0x24272a),
        );
      for (let j = 1; j <= n; j++)
        upright((j - 0.5) / n, 0.025, 0.909, 0.104, metal);
    }
  }
  function balcony(x, y, u, v, b, vertical = false) {
    rail(x, y, u, y, b, b, vertical);
    rail(x, y, x, v, b, b, vertical);
    rail(u, y, u, v, b, b, vertical);
    if (close)
      for (let a = x + 0.12; a < u; a += 0.159)
        box(a, (y + v) / 2, b, 0.011, Math.abs(v - y), 0.012, bark);
  }
  for (const x of [-7.62, -3.79, 0.24, 3.66, 7.57])
    post(x, -6.52, 77.075, 79.95, 0.193);
  for (const x of [3.66, 7.57]) {
    post(x, -7.88, 77.07, 79.98, 0.19);
    if (detail) strip(x, -8.06, 80.05, 5.65, -8.06, 81.77, 0.161, bark);
  }
  if (detail) {
    // Large corner boards, fascia returns and ridge ends on the
    // three gables visible from the drive.
    for (const [x, y, z, h] of [
      [-6.9, -4.65, 80.2, 82.28],
      [5.2, -4.65, 80.2, 82.29],
      [-7.12, -2.95, 80.2, 81.86],
      [-7.12, 2.69, 80.2, 82.02],
      [13.94, -2.21, 77.05, 81.48],
      [13.94, 2.21, 77.05, 81.48],
    ])
      box(x, y, (z + h) / 2, 0.164, 0.164, h - z, trim);
    for (const [x, y, z] of [
      [-4.14, -5.07, 84.36],
      [2.54, -5.07, 84.32],
      [5.65, -8.38, 81.79],
    ])
      box(x, y + 0.183, z, 0.219, 0.583, 0.225, trim);
    box(-7.73, 0, 84.24, 0.73, 0.226, 0.247, trim);
    for (const y of [-2.04, 1.87])
      box(-7.59, y, 82.54, 0.89, 0.154, 0.182, bark);
    for (const x of [-7.64, -3.79, 0.24, 3.66, 7.57])
      box(x, -5.15, 79.79, 0.161, 3.24, 0.19, shadow);
  }
  brick(-6.87, -6.81, -1.54, -4.62, 80.19, 80.28, shadow);
  balcony(-6.76, -6.73, -1.59, -4.65, 80.28);
  rail(-7.94, -1.61, -7.94, 1.51, 80.24);
  for (const y of [-1.61, 1.51]) rail(-7.94, y, -7.13, y, 80.24);
  if (detail) {
    // Support the cantilever and terminate its joists at a common band.
    brick(-7.98, -3.68, -7.84, 3.09, 79.79, 79.99, trim);
    for (let y = -3.4; y < 3; y += 0.48)
      box(-7.22, y, 79.849, 1.38, 0.081, 0.178, bark);
    for (const y of [3.05, 4.5, 5.99, 7.18])
      strip(-8.44, y, 81.03, -6.52, y, 82.57, 0.154, bark);
    box(-8.14, 5.05, 81.214, 0.18, 4.81, 0.217, trim);
    // Dark downpipe at the projecting end beside the deck.
    post(13.407, 3.793, 77.03, 79.878, 0.062, hardware);
    strip(13.4, 3.8, 77.03, 13.05, 4.23, 76.56, 0.088, hardware);
    post(13.054, 4.23, 74.2, 76.58, 0.058, hardware);
    box(13.054, 4.23, 74.19, 0.16, 0.13, 0.1, metal);
  }
  // East deck and its north return over the walkout level.
  brick(-2.52, 5.46, 7.35, 8.34, 76.92, 77.2, trim);
  brick(7.35, 3.64, 13.87, 7.64, 76.92, 77.2, trim);
  if (detail) {
    for (const [x, y, u, v] of [
      [-2.51, 6.42, 7.33, 8.29],
      [7.33, 3.65, 13.81, 7.61],
    ]) {
      brick(x, y, u, v, 77.182, 77.214, sill);
      if (close)
        for (let k = x + 0.12; k < u; k += 0.156)
          box(k, (y + v) / 2, 77.217, 0.01, v - y, 0.013, shadow);
      for (let k = x + 0.24; k < u; k += 0.54)
        box(k, (y + v) / 2, 76.87, 0.106, v - y, 0.189, bark);
    }
    brick(-2.5, 7.89, 7.35, 8.14, 76.71, 76.93, trim);
    brick(7.35, 7.17, 13.87, 7.48, 76.71, 76.93, trim);
    brick(7.14, 7.14, 7.45, 7.98, 76.71, 76.93, trim);
    brick(-2.55, 6.49, 7.69, 7.5, 79.87, 79.96, bark);
    box(13.34, 3.65, 78.56, 0.144, 0.144, 2.91, trim);
    // The patio edge drops toward the east. Preserve the measured slope.
    for (let j = 0; j < 4; j++)
      for (let k = 0; k < 17; k++) {
        const x = 1.51 + k * 0.71,
          y = 5.49 + j * 0.72;
        face(
          [
            [x, y],
            [x + 0.71, y],
            [x + 0.71, y + 0.72],
            [x, y + 0.72],
          ].map(([a, b]) => [a, b, ground(a, b) + 0.055]),
          finish("stone", 0x937d68),
        );
      }
    for (let j = 0; j < 18; j++) {
      const y = -3.69 + j * 0.51;
      face(
        [
          [12.93, y],
          [13.74, y],
          [13.74, y + 0.51],
          [12.93, y + 0.51],
        ].map(([a, b]) => [a, b, ground(a, b) + 0.051]),
        finish("stone", 0x75695f),
      );
    }
  }
  for (const x of [-2.31, 1.53, 5.63, 7.19, 10.49, 13.11]) {
    const y = x > 7.2 ? 7.35 : 8.02;
    post(x, y, ground(x, y) - 0.16, 76.99, 0.166);
    if (x < 7.2) post(x, y - 0.74, 77.2, 79.96, 0.144);
  }
  rail(-2.43, 8.25, 7.32, 8.25, 77.21);
  rail(7.32, 8.25, 7.32, 7.56, 77.21);
  rail(7.32, 7.56, 13.8, 7.56, 77.21);
  rail(13.8, 7.56, 13.8, 3.65, 77.21);
  rail(13.8, 3.65, 13.35, 3.65, 77.21);
  balcony(2.34, 7.48, 5.91, 6.49, 80.2, true);
  // Direct returns on the stair west of the garage rise northward from
  // (-7.90,3.40,76.99) to a landing near (-7.88,5.91,78.82) then east.
  function stairs(x, y, u, v, width, z, t, n, openSide = 0) {
    const dx = u - x,
      dy = v - y,
      length = Math.hypot(dx, dy),
      run = length / n;
    const point = (f, offset) => [
      x + dx * f - (offset * dy) / length,
      y + dy * f + (offset * dx) / length,
    ];
    if (!detail) {
      strip(x, y, z, u, v, t, 0.35, shadow);
      return;
    }
    for (let i = 1; i <= n; i++) {
      const [a, b] = point((i - 0.5) / n, 0),
        h = mix(z, t, i / n);
      box(
        a,
        b,
        h - 0.052,
        dx ? run + 0.025 : width,
        dy ? run + 0.025 : width,
        0.104,
        cedar,
      );
      if (close)
        box(
          ...point((i - 1) / n, 0),
          h - 0.019,
          dx ? 0.052 : width,
          dy ? 0.052 : width,
          0.045,
          sill,
        );
    }
    for (const side of [-1, 1]) {
      const [a, b] = point(0, side * (width / 2 - 0.045)),
        [c, d] = point(1, side * (width / 2 - 0.045));
      strip(a, b, z - 0.094, c, d, t - 0.094, 0.182, trim);
      if (side !== openSide) rail(a, b, c, d, z, t, true);
    }
  }
  const stairBase = ground(-7.49, 3.04) + 0.166;
  brick(-8.32, 2.86, -6.56, 3.71, 76.39, stairBase, stone);
  brick(-8.33, 5.71, -7.91, 6.14, 76.32, 76.86, stone);
  brick(-8.33, 6.92, -7.91, 7.37, 76.32, 76.86, stone);
  brick(-8.24, 5.91, -6.55, 7.26, 78.59, 78.81, sill);
  brick(-4.68, 5.9, -2.53, 7.26, 79.94, 80.24, sill);
  stairs(-7.4, 3.38, -7.4, 5.92, 1.53, stairBase, 78.81, 11, -1);
  stairs(-6.56, 6.58, -4.67, 6.58, 1.31, 78.81, 80.24, 8, -1);
  rail(-8.14, 5.91, -8.14, 7.19, 78.81);
  rail(-8.14, 7.19, -6.56, 7.19, 78.81);
  rail(-4.67, 7.19, -2.53, 7.19, 80.24);
  for (const [x, y, t] of [
    [-8.14, 3.36, 81.29],
    [-8.14, 5.92, 81.29],
    [-8.14, 7.15, 81.29],
    [-6.62, 7.14, 78.74],
    [-4.6, 7.12, 80.14],
    [-2.62, 7.1, 80.07],
  ])
    post(x, y, ground(x, y) - 0.19, t, 0.147);
  brick(-5.31, 7.39, -2.5, 8.47, 76.92, 77.22, shadow);
  // A short retaining cheek carries the western end over sloping ground.
  brick(-5.37, 7.42, -2.61, 7.71, 74.64, 77.09, stone);
  brick(-5.37, 7.69, -5.11, 8.39, 74.64, 77.06, stone);
  if (detail) {
    for (let i = 0; i < 5; i++) {
      for (let j = 0; j < 6; j++) {
        const x = -5.1 + j * 0.45,
          z = 76.84 - 0.268 * i;
        if (z + 0.14 < ground(x, 7.78)) continue;
        box(
          x,
          7.735,
          z,
          0.443,
          0.105,
          0.263,
          finish("stone", [0x978271, 0x817467, 0x8a7665][(i + j) % 3]),
        );
      }
    }
  }
  brick(-7.11, 7.28, -6.48, 8.55, 75.99, ground(-6.69, 7.94) + 0.063, stone);
  rail(-5.28, 8.34, -2.43, 8.34, 77.22);
  stairs(-6.69, 7.94, -5.31, 7.94, 1.06, ground(-6.69, 7.94) + 0.04, 77.22, 4);

  return lot;
}
