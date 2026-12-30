import * as T from "three";

// Longitudinal station, left and right limits in metres, positive right.
// The eight clear-section readings are from dossiers/streets/winding.json.
// Intermediate limits and flares are interpolated or estimated on 2024 NAIP.
// These are survey surfaces. No assertion about routing or access.
const limits = {
  winding: [
    [4.3, -12.8, 11],
    [6, -9.8, 8.1],
    [9, -6.8, 6.5],
    [14, -4.5, 5.1],
    [22, -3.6, 3.9],
    [45, -3.6, 3.4],
    [112, -3.3, 3.6],
    [198, -2.7, 4.5],
    [232, -2.5, 5],
    [306, -3.3, 3.7],
    [385, -4.5, 2.5],
    [440, -3, 4],
    [445, -3.4, 4],
    [449, -6.2, 4],
    [455, -6.2, 4],
    [460, -3, 4],
    [480, -2.5, 4],
    [512, -2.7, 4],
    [518, -2.7, 5.8],
    [525, -2.9, 6],
    [530, -3.1, 3.5],
    [580, -3.3, 3.4],
    [649, -3.7, 3.4],
    [667, -4.5, 3.9],
    [675, -5.5, 4.8],
    [684, -5.4, 4.4],
    [694, -4.6, 3.4],
    [720, -3.3, 3.6],
    [803, -3.5, 3.5],
    [900, -3.2, 3.6],
    [960, -3.4, 3.7],
    [966, -5.3, 5.1],
    [969, -7.1, 6.9],
    [973, -7.1, 7.2],
    [977, -4, 4.5],
    [983, -3.2, 3.8],
    [1005, -3, 4],
    [1083, -2.5, 4.5],
    [1093, -3.9, 4.6],
    [1099, -5.6, 5.7],
    [1104, -5.6, 5.4],
    [1110, -4.5, 4.2],
    [1116, -2.9, 4],
    [1133, -2.5, 4.5],
    [1147, -2.6, 4.2],
    [1155, -3.1, 3.6],
    [1159, -3, 3],
    // The last bend is partly in shadow. Round off the mapped end conservatively.
    [1160.4, -2.7, 2.7],
    [1161.6, -1.8, 1.8],
    [1162.2, -0.3, 0.3],
  ],
  court: [
    // The 2024 aerial shows asphalt up to N1034, then curving south.
    // Overlap the private apron starter and meet the walk at E1616.3 N1032.64.
    [0, -9.9, 7.8],
    [5, -10.35, 6.1],
    [10, -10.55, 5.2],
    [13, -10.42, 5.05],
    [15, -7.2, 4.9],
    [22, -4.8, 4.4],
    [32, -2.6, 4.5],
    [39, -2.5, 4.5],
    [54, -2.5, 4.5],
    // East court widens asymmetrically with drive branches. The tree-shadowed
    // limit is approximate. Stop before the drives diverge from the road.
    [60, -2.8, 4.4],
    [66, -4.1, 4.6],
    [75, -6, 4.2],
    [80, -6.3, 4.5],
    [84, -5.6, 4.9],
    [87, -4, 4.1],
    [89.5, -2.3, 2.6],
    [90.43, -0.3, 0.7],
  ],
};

const mix = (a, b, t) => a + (b - a) * t;
function frame({ profile, length }, station) {
  function pt(s) {
    const u = T.MathUtils.clamp(s / length, 0, 1) * (profile.length - 1);
    const k = Math.min(Math.floor(u), profile.length - 2);
    return [0, 1].map((i) => mix(profile[k][i], profile[k + 1][i], u - k));
  }
  const [x, y] = pt(station),
    [a, b] = pt(station - 2),
    [c, d] = pt(station + 2);
  const theta = Math.atan2(c - a, d - b),
    sin = Math.sin(theta),
    cos = Math.cos(theta);
  return {
    theta,
    at: (r, t = 0) => [x + r * cos + t * sin, y - r * sin + t * cos],
  };
}

function grain() {
  // Repeating mineral grain only. Weathering patterns are illustrative.
  const n = 128,
    data = new Uint8Array(n * n * 4);
  let seed = 23009;
  for (let k = 0; k < data.length; k += 4) {
    seed = (seed * 16807) % 2147483647;
    data[k] =
      data[k + 1] =
      data[k + 2] =
        181 + Math.floor((74 * seed) / 2147483647);
    data[k + 3] = 255;
  }
  const map = new T.DataTexture(data, n, n);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}
function surface(name, survey, terrain, map) {
  const xyz = [],
    rgb = [],
    uv = [],
    indices = [],
    offset = [],
    rows = limits[name],
    cols = 18;
  const color = new T.Color();
  let j = 0;
  const section = (s, a, b) => {
    const f = frame(survey, s);
    const t = (s - a[0]) / (b[0] - a[0]);
    const left = mix(a[1], b[1], t),
      right = mix(a[2], b[2], t);
    for (let i = 0; i <= cols; i++) {
      const edge = Math.min(i, cols - i);
      const r =
        mix(left, right, i / cols) +
        (edge === 0 && right - left > 3 ? 0.08 * Math.sin(s * 2.7 + i) : 0);
      const [x, y] = f.at(r);
      // A small draw offset leaves the measured DEM and drive profiles untouched.
      const up = terrain.grade(x, y) + (name === "court" ? 0.093 : 0.072);
      xyz.push(x, up, -y);
      offset.push(r);
      uv.push((x - 1400) / 5, (y - 800) / 5);
      color.set(edge === 0 ? 0x998e74 : edge === 1 ? 0x797773 : 0x6a6966);
      const track = (1 + Math.cos(((r - 0.8) * Math.PI) / 0.94)) * 0.023;
      color.multiplyScalar(
        1 +
          0.05 * Math.sin(s * 0.43 + r * 0.65) +
          0.03 * Math.sin(s * 0.08) -
          track,
      );
      rgb.push(color.r, color.g, color.b);
      if (j && i) {
        const k = j * (cols + 1) + i;
        indices.push(k - cols - 2, k - cols - 1, k - 1, k - 1, k - cols - 1, k);
      }
    }
    j++;
  };
  for (let k = 1; k < rows.length; k++) {
    const a = rows[k - 1],
      b = rows[k];
    const n = Math.ceil((b[0] - a[0]) / 0.58);
    for (let q = k === 1 ? 0 : 1; q <= n; q++)
      section(mix(a[0], b[0], q / n), a, b);
  }
  const g = new T.BufferGeometry();
  g.setIndex(indices);
  for (const [key, arr, size] of [
    ["position", xyz, 3],
    ["color", rgb, 3],
    ["uv", uv, 2],
    ["crossRoad", offset, 1],
  ])
    g.setAttribute(key, new T.Float32BufferAttribute(arr, size));
  g.computeVertexNormals();
  const obj = new T.Mesh(
    g,
    new T.MeshLambertMaterial({
      map,
      vertexColors: true,
      side: T.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -2,
    }),
  );
  obj.name = survey.name;
  return obj;
}

// Junction details use observations from June 2025 Google road imagery.
// Locations, proportions and type are provisional, including the two support
// clusters. No inferred moving barrier, sign backs or access state.
function approaches(terrain, survey) {
  const group = new T.Group();
  group.name = "Approach observations";
  const box = new T.BoxGeometry(),
    colors = new Map();
  function block(pos, width, height, depth, base, angle, hex) {
    const [x, y] = pos;
    if (!colors.has(hex))
      colors.set(hex, new T.MeshLambertMaterial({ color: hex }));
    const mesh = new T.Mesh(box, colors.get(hex));
    mesh.position.set(x, terrain.grade(x, y) + height * 0.5 + base, -y);
    mesh.rotation.y = -angle;
    mesh.scale.set(width, height, depth);
    group.add(mesh);
    return mesh;
  }
  function face(pos, width, height, base, theta, bg, fg, lines) {
    const panel = block(pos, width, height, 0.07, base, theta, bg);
    if (typeof document === "undefined") return;
    const canvas = document.createElement("canvas");
    canvas.width = 512;
    canvas.height = Math.round((512 * height) / width);
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = fg;
    const total = lines.reduce((s, [, v]) => s + v, 0);
    let y = 0;
    for (const [label, ratio] of lines) {
      const h = (canvas.height * ratio) / total;
      ctx.font = "bold " + Math.round(h * 0.78) + "px sans-serif";
      ctx.fillText(label, 256, y + h * 0.52, 476);
      y += h;
    }
    const tex = new T.CanvasTexture(canvas);
    tex.colorSpace = T.SRGBColorSpace;
    const m = new T.Mesh(
      new T.PlaneGeometry(width, height),
      new T.MeshLambertMaterial({ map: tex }),
    );
    m.position.copy(panel.position);
    m.rotation.y = panel.rotation.y;
    m.translateZ(0.037);
    group.add(m);
  }
  const mouth = frame(survey, 10);
  // Faded outbound stop stripe and tall narrow stencil on the western half.
  const paint = [];
  function band(x1, y1, x2, y2, width) {
    const dx = x2 - x1,
      dy = y2 - y1,
      n = Math.hypot(dx, dy);
    const pt = (s, h) => {
      const [x, y] = mouth.at(
        mix(x1, x2, s) + (dy * h) / n,
        mix(y1, y2, s) - (dx * h) / n,
      );
      return [x, terrain.grade(x, y) + 0.115, -y];
    };
    const rows = Math.ceil(n / 0.35);
    for (let q = 0; q < rows; q++) {
      const a = pt(q / rows, -width / 2),
        b = pt(q / rows, width / 2);
      const c = pt((q + 1) / rows, -width / 2),
        d = pt((q + 1) / rows, width / 2);
      paint.push(...a, ...b, ...c, ...b, ...c, ...d);
    }
  }
  band(-5.2, 0, -0.1, 0, 0.32);
  // STOP paths on a 2 × 2 grid from the outbound driver's lower left.
  [["220201212000"], ["0222", "1210"], ["0020220200"], ["0002222101"]].forEach(
    (strokes, idx) => {
      for (const points of strokes) {
        const xy = (k) => [
          -0.72 - idx * 0.78 - 0.255 * Number(points[k]),
          4.35 - Number(points[k + 1]) * 1.2,
        ];
        for (let k = 2; k < points.length; k += 2)
          band(...xy(k - 2), ...xy(k), 0.105);
      }
    },
  );
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(paint, 3));
  const stencil = new T.Mesh(
    g,
    new T.MeshBasicMaterial({ color: 0xd4d0ba, side: T.DoubleSide }),
  );
  stencil.name = "Outbound stop";
  group.add(stencil);
  const speed = frame(survey, 20);
  block(speed.at(4.75), 0.073, 2.6, 0.07, 0, speed.theta, 0x77756c);
  face(speed.at(4.75), 0.61, 0.8, 1.78, speed.theta, "#e7e4d8", "#242720", [
    ["SPEED", 1],
    ["LIMIT", 1],
    ["25", 2.35],
  ]);
  const signs = mouth.at(-7.6, 1.8);
  block(signs, 0.115, 2.8, 0.12, 0, 0, 0x735136);
  face(signs, 1.45, 0.2, 2.55, mouth.theta, "#246454", "#e8e9db", [
    ["WINDING CREEK", 1],
  ]);
  face(signs, 1.45, 0.2, 2.8, mouth.theta + Math.PI / 2, "#246454", "#e8e9db", [
    ["OLYMPIC VALLEY", 1],
  ]);
  // Camera projects to s=674, with the visible uprights farther up the road.
  const entry = frame(survey, 685);
  block(entry.at(-0.5), 0.87, 0.18, 3.7, 0.06, entry.theta, 0xa7a196);
  for (const [t, h] of [
    [-1.3, 1.06],
    [-0.68, 1.54],
    [1.3, 1.25],
  ])
    block(entry.at(-0.5, t), 0.48, h, 0.42, 0.22, entry.theta, 0x998970);
  for (const r of [5.0, 6.45])
    block(entry.at(r), 0.13, 2, 0.13, 0, entry.theta, 0x4c3827);
  face(entry.at(5.72), 1.9, 0.77, 1.44, entry.theta, "#534435", "#d7bd84", [
    ["Painted Rock", 2],
    ["E S T A T E S", 1],
  ]);
  face(entry.at(5.72), 1.6, 0.36, 0.98, entry.theta, "#493b32", "#e4d8c5", [
    ["the ASPENS", 1],
  ]);
  const notice = entry.at(4.95, -2.2);
  block(notice, 0.07, 1.92, 0.07, 0, entry.theta, 0x77756c);
  face(notice, 0.47, 0.82, 1.18, entry.theta, "#253444", "#eeefe9", [
    ["PRIVATE", 1],
    ["PROPERTY", 1],
    ["15", 2],
    ["MPH MAX", 1],
  ]);
  return group;
}
export function winding(terrain, surveys, roads) {
  const group = new T.Group();
  group.name = "Winding Creek";
  const map = grain();
  for (const name of ["winding", "court"]) {
    const s = surveys[name];
    if (!s.joins.every((id) => roads.some((r) => r.id === id)))
      throw Error("Missing surveyed road " + s.name);
    group.add(surface(name, s, terrain, map));
  }
  group.add(approaches(terrain, surveys.winding));
  return group;
}
