import * as T from "three";

// Surface study, not routing data. The entrance cross sections and paint below
// were traced on m_3912055_nw_10_060_20240812.tif in the shared local E,N frame.
// Allow ~2 m uncertainty and more under tree cover. See dossiers/streets/entrance.md.
// Signals are a separate survey. Bridge decks and current permissions are unresolved.
const mix = T.MathUtils.lerp;
const between = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t)];
const span = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);

// Station, west edge, east edge. The flares come together beneath the
// island noses. Separate strips below continue west and up to the two shops.
const river = [
  [60, 1754.8, 1766.8],
  [90, 1765, 1779.5],
  [120, 1773.5, 1793.5],
  [150, 1783, 1803],
  [180, 1793, 1812],
  [196, 1798, 1817],
  [207, 1800, 1821],
  [216, 1799.6, 1824],
  [221, 1798, 1826],
  [225, 1795, 1827.5],
  [230, 1789, 1829],
  [235, 1777, 1830.5],
  [250, 1794, 1835],
  [258, 1802, 1837.5],
  [263, 1810, 1839],
  [269, 1817, 1841],
  [275, 1820, 1843],
  [290, 1825, 1847],
  [315, 1832, 1853.5],
  [340, 1839, 1860],
  [365, 1845, 1866],
  [385, 1849, 1871],
  [400, 1855, 1874],
  [425, 1866, 1879],
  [460.33, 1874.4, 1886.4],
];
// Station, south edge, north edge.
const valley = [
  [1707.53, 236.5, 262.7],
  [1720, 236.2, 262],
  [1750, 235.2, 261.3],
  [1772, 235, 260],
  [1779, 234.6, 259.8],
  [1788, 231, 259.6],
  [1795, 230, 260],
  [1802, 230, 261.4],
  [1808, 231, 263.2],
  [1815, 232, 268],
  [1820, 232, 274],
];

// West and east bounds of the visible paved spur, then near and far edges
// of the highway turnout. Leave the shop's own graded frontage intact.
const spur = [
  [258, 1748, 1776],
  [264, 1750, 1771],
  [277, 1754, 1768],
  [297, 1759, 1769],
  [310, 1761, 1772],
  [322, 1764, 1779],
  [331, 1766, 1786],
  [337, 1768, 1795],
  [343, 1774, 1802],
  [349, 1781, 1809],
  [355, 1788, 1813],
  [361, 1794, 1810],
  [368, 1800, 1811],
  [376, 1806, 1816],
  [385, 1808, 1820],
];
const turnout = [
  [1808, 375, 384],
  [1817, 375, 382],
  [1823, 372, 383],
  [1827, 369, 385],
  [1833, 372, 386],
  [1840, 373, 385],
  [1845, 372, 387],
  [1850, 365, 392],
  [1855, 365, 400],
  [1860, 365, 402],
];

// The county centerline buffer is narrower than the traced flares. A
// measured crown can extend above the road without its trunk growing
// through the asphalt. Keep the candidate survey intact on disk.
export function offJunction(peaks) {
  function within(profile, station, across) {
    if (station < profile[0][0] || station > profile.at(-1)[0]) return false;
    for (let i = 1; i < profile.length; i++) {
      const [s, a, b] = profile[i - 1],
        [t, c, d] = profile[i];
      if (station > t) continue;
      const u = (station - s) / (t - s);
      return across >= mix(a, c, u) && across <= mix(b, d, u);
    }
    return false;
  }
  let to = 0;
  for (let j = 0; j < peaks.length; j += 5) {
    const x = peaks[j],
      n = -peaks[j + 2];
    if (
      x > 1700 &&
      x < 1890 &&
      n > 58 &&
      n < 462 &&
      (within(river, n, x) ||
        within(valley, x, n) ||
        within(spur, n, x) ||
        within(turnout, x, n))
    )
      continue;
    if (to !== j) for (let k = 0; k < 5; k++) peaks[to + k] = peaks[j + k];
    to += 5;
  }
  return peaks.subarray(0, to);
}

function grain() {
  const n = 128,
    data = new Uint8Array(n * n * 4);
  let seed = 89;
  for (let i = 0; i < data.length; i += 4) {
    seed = (seed * 16807) % 2147483647;
    data[i] = data[i + 1] = data[i + 2] = 194 + (60 * seed) / 2147483647;
    data[i + 3] = 255;
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

export function streets(terrain, roads) {
  const pos = [],
    rgb = [],
    uv = [],
    idx = [],
    offset = [],
    color = new T.Color();
  // A few tight bends in the county polylines reverse the inner shoulder.
  // Face each road facet upward, even where the projected edge doubles back.
  function facet(a, b, c) {
    const ax = pos[3 * a],
      az = pos[3 * a + 2],
      bx = pos[3 * b],
      bz = pos[3 * b + 2],
      cx = pos[3 * c],
      cz = pos[3 * c + 2];
    const area = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
    if (Math.abs(area) < 1e-7) return;
    if (area > 0) idx.push(a, b, c);
    else idx.push(a, c, b);
  }
  // Indexed strips drape the width as well as the length over the local DEM.
  // Small offsets separate abutting surfaces, paint, and the terrain.
  function strip(rows, cols, step, lift, shade, edge = 0) {
    let last;
    function section(a, b) {
      const k = pos.length / 3;
      for (let j = 0; j <= cols; j++) {
        const [x, y] = between(a, b, j / cols);
        pos.push(x, terrain.grade(x, y) + lift, -y);
        uv.push(x / 5, y / 5);
        // Suppress tire bands across the painted junction, islands and
        // lane markings where individual vehicle paths are unresolved.
        offset.push(
          cols >= 4 && cols <= 12 ? (j / cols - 0.5) * span(a, b) : 100,
        );
        color.set(edge && (j === 0 || j === cols) ? edge : shade);
        if (edge)
          color.multiplyScalar(
            1 +
              0.039 * Math.sin(x * 0.57 + y * 0.37) +
              0.024 * Math.sin(y * 0.115 - x * 0.087),
          );
        rgb.push(color.r, color.g, color.b);
        if (last !== undefined && j) {
          const p = last + j,
            q = k + j;
          facet(p - 1, q - 1, q);
          facet(p - 1, q, p);
        }
      }
      last = k;
    }
    section(...rows[0]);
    for (let i = 1; i < rows.length; i++) {
      const [a, b] = rows[i - 1],
        [c, d] = rows[i];
      const count = Math.max(
        1,
        Math.ceil(Math.max(span(a, c), span(b, d)) / step),
      );
      for (let j = 1; j <= count; j++)
        section(between(a, c, j / count), between(b, d, j / count));
    }
  }
  const asphalt = 0x686867,
    shoulder = 0x827e74;
  function patch(
    profile,
    vertical,
    cols,
    lift,
    shade = asphalt,
    edge = shoulder,
  ) {
    strip(
      profile.map(([s, a, b]) =>
        vertical
          ? [
              [b, s],
              [a, s],
            ]
          : [
              [s, a],
              [s, b],
            ],
      ),
      cols,
      0.82,
      lift,
      shade,
      edge,
    );
  }
  patch(river, true, 34, 0.111);
  patch(valley, false, 30, 0.084);
  patch(spur, true, 20, 0.07, 0x727170);
  patch(turnout, false, 17, 0.081, 0x7a7975);
  patch(
    [
      [382, 1824, 1836],
      [390, 1825, 1834],
      [394, 1820, 1835],
      [395.85, 1810, 1835.64],
    ],
    true,
    20,
    0.051,
    0x898782,
  );

  // Elsewhere use county centerlines. Approximate widths taper from the
  // wide eastern valley approach to the narrower Winding Creek junction.
  // Give adjacent segments the same end tangent to avoid hairline gaps.
  const ends = new Map();
  for (const { name, xy } of roads) {
    for (const [pt, adj] of [
      [xy[0], xy[1]],
      [xy.at(-1), xy.at(-2)],
    ]) {
      const key = name + pt;
      if (!ends.has(key)) ends.set(key, []);
      ends.get(key).push(adj);
    }
  }
  for (const road of roads) {
    const highway = road.name === "RIVER RD",
      main = road.name === "OLYMPIC VALLEY RD";
    const path = road.xy.filter(
      ([x, y]) => !((highway && y > 60 && y < 460.33) || (main && x > 1707.53)),
    );
    if (path.length < 2) continue;
    const rows = path.map(([x, y], i) => {
      if (highway && Math.abs(y - 60) < 0.1)
        return [
          [1766.8, 60],
          [1754.8, 60],
        ];
      if (highway && y === 460.33)
        return [
          [1886.4, y],
          [1874.4, y],
        ];
      if (main && x === 1707.53)
        return [
          [x, 262.7],
          [x, 236.5],
        ];
      let a = path[Math.max(0, i - 1)],
        b = path[Math.min(path.length - 1, i + 1)];
      if (i === 0 || i === path.length - 1) {
        const adj = ends.get(road.name + path[i]);
        if (adj?.length === 2) {
          if (i === 0) a = adj.find((pt) => pt !== b) ?? a;
          else b = adj.find((pt) => pt !== a) ?? b;
        }
      }
      const r = highway
        ? 6
        : main
          ? 5.85 +
            T.MathUtils.smoothstep(x, 920, 1350) * 4.3 +
            T.MathUtils.smoothstep(x, 1570, 1710) * 2.9
          : 3.15;
      const k = r / Math.max(0.01, span(a, b)),
        dx = (b[1] - a[1]) * k,
        dy = (a[0] - b[0]) * k;
      return [
        [x + dx, y + dy],
        [x - dx, y - dy],
      ];
    });
    const near = main && path[0][0] > 750;
    strip(
      rows,
      near ? 12 : main || highway ? 6 : 4,
      near ? 1.4 : 2.35,
      main ? 0.089 : highway ? 0.101 : 0.069,
      main || highway ? asphalt : 0x6a6966,
      shoulder,
    );
  }

  // Hand-traced road paint. Dashes, arrows and crossing bars are visual
  // approximations of August 2024, with uncertain occluded sections omitted.
  const chalk = 0xe5e2ce,
    ochre = 0xe6b655;
  function line(path, width = 0.18, tint = chalk, lift = 0.162) {
    strip(
      path.map(([x, y], i) => {
        const a = path[Math.max(0, i - 1)],
          b = path[Math.min(path.length - 1, i + 1)];
        const k = width / Math.max(0.001, 2 * span(a, b)),
          dx = k * (b[1] - a[1]),
          dy = k * (a[0] - b[0]);
        return [
          [x + dx, y + dy],
          [x - dx, y - dy],
        ];
      }),
      1,
      0.65,
      lift,
      tint,
    );
  }
  line(
    [
      [1689, 254.5],
      [1720, 253],
      [1750, 251.4],
      [1780, 249.1],
      [1798, 247.2],
      [1812, 244.6],
    ],
    0.26,
    ochre,
  );
  line([
    [1688, 251.1],
    [1720, 249.8],
    [1750, 247.9],
    [1780, 245.6],
    [1810, 242.6],
  ]);
  line([
    [1688, 247.5],
    [1720, 246.1],
    [1750, 244.3],
    [1780, 242],
    [1809, 238.8],
  ]);
  line([
    [1688, 243.8],
    [1720, 242.3],
    [1750, 240.7],
    [1782, 238.5],
  ]);
  line(
    [
      [1768, 253.4],
      [1787, 251.6],
      [1802, 250],
      [1813, 248],
    ],
    0.25,
  );
  line([
    [1800, 250.1],
    [1805, 250.9],
    [1811, 253],
    [1817, 256.5],
    [1822, 261],
    [1826, 268],
    [1836, 304],
    [1845, 343],
  ]);
  line([
    [1770, 257.3],
    [1795, 256],
    [1802, 256.5],
    [1808, 259.5],
    [1816, 267],
    [1821, 275],
    [1832, 314],
  ]);
  line([
    [1787, 240.5],
    [1793, 239],
    [1799, 236.7],
    [1804, 232],
    [1807, 226],
    [1808, 218],
    [1806.5, 207],
    [1790, 157],
  ]);
  line([
    [1775, 235.8],
    [1784, 234.6],
    [1791, 231],
    [1796, 226],
    [1799, 220],
    [1800, 211],
    [1799, 201],
    [1783.5, 152],
  ]);
  line(
    [
      [1809, 237],
      [1813, 248],
    ],
    0.43,
  );
  line(
    [
      [1817, 256.4],
      [1828, 253.4],
    ],
    0.4,
  );
  line(
    [
      [1820.4, 226.7],
      [1834, 225],
    ],
    0.43,
  );
  line(
    [
      [1812, 231],
      [1835, 228],
    ],
    0.21,
  );
  line(
    [
      [1811, 234.6],
      [1835.5, 231.6],
    ],
    0.21,
  );
  for (let i = 0; i < 20; i++) {
    const x = 1812.7 + i * 1.13,
      y = 231 - (x - 1812) * 0.13;
    line(
      [
        [x, y],
        [x + 0.97, y + 3.54],
      ],
      0.49,
    );
  }
  line(
    [
      [1793, 224],
      [1808, 234],
    ],
    0.19,
  );
  line(
    [
      [1795, 221],
      [1810, 231],
    ],
    0.19,
  );
  line([
    [1808, 260],
    [1812, 254],
  ]);
  line([
    [1812, 262],
    [1816.4, 255.5],
  ]);
  for (const offset of [-0.18, 0.18]) {
    for (const p of [
      [
        [1766, 72],
        [1780, 110],
        [1794, 150],
        [1808, 191],
        [1819.4, 226.35],
      ],
      [
        [1830, 255],
        [1841, 293],
        [1850, 327],
        [1859, 362],
        [1864, 390],
        [1875, 438],
      ],
    ])
      line(
        p.map(([x, y]) => [x + offset, y]),
        0.145,
        ochre,
      );
  }
  line([
    [1775, 110],
    [1789, 150],
    [1804, 194],
    [1815.9, 228.8],
  ]);
  line([
    [1824.2, 256.4],
    [1835, 291],
    [1845, 327],
    [1854, 363],
    [1864, 390],
  ]);
  line([
    [1834.8, 255.5],
    [1837, 263],
    [1849, 305],
  ]);
  line([
    [1786, 112],
    [1800, 153],
    [1813, 194],
    [1824, 226],
  ]);
  for (let i = 0; i < 8; i++) {
    const y = 260 + i * 11,
      x = 1833.5 + i * 3;
    line([
      [x, y],
      [x + 0.96, y + 3.35],
    ]);
  }
  // Left-turn arrows in pairs on the valley approach.
  for (const [x, y] of [
    [1691, 252.4],
    [1742, 249.6],
    [1805, 244.0],
  ]) {
    for (const shift of [0, -3.65]) {
      const z = y + shift;
      line(
        [
          [x - 3, z],
          [x + 0.2, z - 0.22],
          [x + 1.7, z + 0.72],
        ],
        0.31,
      );
      line(
        [
          [x + 0.34, z + 0.79],
          [x + 1.78, z + 0.81],
          [x + 1.16, z - 0.35],
        ],
        0.43,
      );
    }
  }
  // Raised island shapes. The signal layer adds local pads at the fitted shafts.
  patch(
    [
      [249, 1812.7, 1813.1],
      [250, 1807, 1813.5],
      [252, 1811, 1814.6],
      [254.6, 1815.3, 1815.8],
    ],
    true,
    7,
    0.206,
    0xb2aca0,
    0xe1d9bd,
  );
  patch(
    [
      [228.7, 1810.6, 1811],
      [232, 1808.1, 1812],
      [235, 1805.8, 1812.8],
      [236.5, 1805.6, 1809],
    ],
    true,
    7,
    0.206,
    0xb2aca0,
    0xe1d9bd,
  );

  const geo = new T.BufferGeometry();
  geo.setIndex(idx);
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setAttribute("crossRoad", new T.Float32BufferAttribute(offset, 1));
  geo.computeVertexNormals();
  const mesh = new T.Mesh(
    geo,
    new T.MeshLambertMaterial({
      map: grain(),
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    }),
  );
  mesh.name = "Road surfaces and surveyed entrance";
  mesh.receiveShadow = true;
  return mesh;
}
