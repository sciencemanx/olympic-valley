// 3041 River Road · northern shop only. See dossiers/096-230-036-000.md.
// Model the photographed frontage. Later permits do not identify this roof.
// Coordinates in helpers are local east, north, NAVD88 minus 1800 metres.
import * as T from "three";
import { lotMaterial } from "./materials.mjs";

export function build({ grade, lod }) {
  const lot = new T.Group();
  // Plain palette entries inherit the layer's finish. Tag exceptions where
  // the part is modeled, so e.g. graphics and glass can share a tint.
  const layerKinds = new Map();
  const layer = (name, kind, parent = lot) => {
    const group = new T.Group();
    group.name = name;
    layerKinds.set(group, kind);
    parent.add(group);
    return group;
  };
  const shell = layer("Store", "wood"),
    roof = layer("Hip roof", "roof"),
    face = layer("Shopfront", "paintedWood"),
    signs = layer("Store signs", "paint"),
    yard = layer("Frontage", "concrete"),
    stock = layer("Photographed fixtures", "matte");
  const materials = new Map(),
    cube = new T.BoxGeometry();
  const finish = (kind, color) => {
    const key = kind + "/" + color;
    if (!materials.has(key)) materials.set(key, lotMaterial(kind, color));
    return materials.get(key);
  };
  const metal = (c) => finish("metal", c);
  const paintedMetal = (c) => finish("paintedMetal", c);
  const material = (group, c) => (c.isMaterial ? c : finish(layerKinds.get(group), c));
  function mesh(group, g, c) {
    const m = new T.Mesh(g, material(group, c));
    group.add(m);
    return m;
  }
  function box(group, c, x, y, z, w, d, h) {
    const m = mesh(group, cube, c);
    m.position.set(x, z, -y);
    m.scale.set(w, h, d);
    return m;
  }
  const v = ([x, y, z]) => new T.Vector3(x, z, -y);
  function rail(group, c, a, b, w, h = w) {
    const start = v(a),
      end = v(b),
      center = start.clone().lerp(end, 0.5);
    const m = box(group, c, 0, 0, 0, w, start.distanceTo(end), h);
    m.position.copy(center);
    m.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), end.sub(start).normalize());
  }
  // Batch flat surfaces by finish and tint, separate from closed volumes.
  const batches = new Map();
  function quad(group, c, a, b, d, e) {
    // Panels with the same color can have different world transforms.
    const mat = material(group, c);
    const key = group.id + "/" + mat.id;
    if (!batches.has(key)) batches.set(key, { group, c: mat, p: [] });
    const { p } = batches.get(key);
    // Hip tips and 7 glyph sections terminate in triangles.
    for (const [u, w] of [
      [b, d],
      [d, e],
    ]) {
      if (
        v(w)
          .sub(v(a))
          .cross(v(u).sub(v(a)))
          .lengthSq() < 1e-12
      )
        continue;
      for (const [x, y, z] of [a, u, w]) p.push(x, z, -y);
    }
  }
  const mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  let seed = 23009;
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const choose = (palette) => palette[Math.floor(rand() * palette.length)];
  const shade = (c, k) => new T.Color(c).multiplyScalar(k).getHex();
  // Small applied graphics and contrast in opaque glazing. Work on planes
  // instead of building a pile of overlapping boxes for each printed mark.
  function patch(group, c, x, y, z, w, h, kind = "paint") {
    quad(
      group,
      finish(kind, c),
      [x - w / 2, y, z - h / 2],
      [x + w / 2, y, z - h / 2],
      [x + w / 2, y, z + h / 2],
      [x - w / 2, y, z + h / 2],
    );
  }
  function round(group, c, x, y, z, top, base, h, n = 10) {
    const m = mesh(group, new T.CylinderGeometry(top, base, h, n), c);
    m.position.set(x, z, -y);
    return m;
  }
  const trim = finish("paintedWood", 0x49332b),
    cedar = 0x664537,
    deep = 0x352920,
    concrete = finish("concrete", 0xb9b0a0);
  const frame = paintedMetal(0x171d21),
    bronze = metal(0x303639),
    silver = metal(0xa5a79f);
  const floor = 62.16,
    front = 404.8,
    back = 416.18,
    west = 1811.05,
    east = 1832.69;
  // Solid plinth below a level shop floor. Grade falls ~1.5 m across the rear.
  const walls = (x1, x2, y1, y2, z) => {
    let base = floor;
    for (const x of [x1, x2]) for (const y of [y1, y2]) base = Math.min(base, grade(x, y) - 0.6);
    box(shell, finish("concrete", 0x857e71), (x1 + x2) / 2, (y1 + y2) / 2, (base + floor) / 2, x2 - x1, y2 - y1, floor - base);
    box(shell, cedar, (x1 + x2) / 2, (y1 + y2) / 2, (floor + z) / 2, x2 - x1, y2 - y1, z - floor);
  };
  walls(west, east, front, back, 65.96);
  walls(1807.65, west, 407.45, 415.7, 64.57);
  // The wedge under the western extension follows the lower hip.
  const wingZ = (x) => 68.59 + (x - 1817.1) * 0.409 - 0.03;
  for (const n of [407.45, 415.7])
    quad(
      shell,
      cedar,
      [1807.65, n, 64.57],
      [west, n, 64.57],
      [west, n, wingZ(west)],
      [1807.65, n, wingZ(1807.65)],
    );
  quad(
    shell,
    cedar,
    [1807.65, 407.45, 64.57],
    [1807.65, 415.7, 64.57],
    [1807.65, 415.7, wingZ(1807.65)],
    [1807.65, 407.45, wingZ(1807.65)],
  );
  const A = [1817.1, 410.23, 68.59],
    B = [1826.61, 410.26, 68.59];
  const sw = [1810.6, 403.45, 65.89],
    se = [1833, 403.51, 65.93],
    ne = [1832.97, 416.6, 66.06],
    nw = [1810.58, 416.54, 65.99];
  const G = [1807.2, 407, 64.54],
    H = [1807.2, 416, 64.54];
  const K = mix(sw, nw, (407 - sw[1]) / (nw[1] - sw[1])),
    L = mix(sw, nw, (416 - sw[1]) / (nw[1] - sw[1]));
  // Fitted 4-plane hip. Preserve a short horizontal ridge, minor rotation and
  // projected west edge. Courses are color variation only, not a material claim.
  const tones = [0x655c54, 0x766961, 0x6d625b, 0x847469, 0x5f5652, 0x706258, 0x6f625d];
  function plane(a, b, c, d) {
    if (lod > 0) quad(roof, 0x6e615a, a, b, c, d);
    else {
      const rows = Math.ceil(v(a).distanceTo(v(d)) / 0.211);
      for (let j = 0; j < rows; j++) {
        const p = mix(a, d, j / rows),
          q = mix(b, c, j / rows),
          r = mix(a, d, (j + 1) / rows),
          s = mix(b, c, (j + 1) / rows);
        const cols = Math.max(1, Math.round(v(p).distanceTo(v(q)) / 0.36));
        let u = 0;
        for (let k = 0; k < cols; k++) {
          const t = k === cols - 1 ? 1 : (k + 1 + rand() * 0.48 - 0.24) / cols;
          quad(
            roof,
            shade(choose(tones), 0.83 + 0.16 * rand()),
            mix(p, q, u),
            mix(p, q, t),
            mix(r, s, t),
            mix(r, s, u),
          );
          u = t;
        }
        if (j > 0) {
          // Recessed butt under the short shingle courses.
          const lip = (t) => mix(mix(p, q, t), mix(r, s, t), 0.085);
          const lower = (a) => [a[0], a[1], a[2] + 0.004];
          quad(roof, 0x413934, lower(p), lower(q), lower(lip(1)), lower(lip(0)));
        }
      }
    }
    if (lod < 2) quad(roof, finish("wood", deep), ...[a, b, c, d].map(([x, y, z]) => [x, y, z - 0.12]));
  }
  plane(sw, se, B, A);
  plane(se, ne, B, B);
  plane(ne, nw, A, B);
  plane(nw, sw, A, A);
  plane(G, H, L, K);
  for (const [a, b] of [
    [sw, se],
    [se, ne],
    [ne, nw],
    [nw, L],
    [L, H],
    [H, G],
    [G, K],
    [K, sw],
  ]) {
    const down = ([x, y, z]) => [x, y, z - 0.21];
    quad(roof, trim, a, b, down(b), down(a));
    if (lod <= 1) rail(roof, paintedMetal(deep), a, b, 0.065);
  }
  if (lod <= 1)
    for (const [a, b] of [
      [sw, A],
      [se, B],
      [ne, B],
      [nw, A],
      [A, B],
    ])
      rail(roof, 0x564539, a, b, 0.12);
  // The closest frame puts the fascia underside about 2.6 m above the
  // raised walk. Its dark returns get cladding down to the soffit.
  box(face, deep, 1821.8, 404.21, 65.342, 22.36, 1.55, 1.097);
  box(face, trim, 1821.8, 403.41, 65.33, 22.39, 0.13, 1.1);
  if (lod < 3) {
    const band = (z, h, c) => box(signs, c, 1821.8, 403.32, z, 22.27, 0.058, h);
    band(65.556, 0.176, 0xef6437);
    band(65.284, 0.267, 0x12a1c9);
    band(65.004, 0.185, 0xfa3353);
    box(face, 0x906958, 1821.8, 403.32, 65.768, 22.4, 0.18, 0.158);
    box(face, 0x805c47, 1821.8, 403.32, 64.845, 22.4, 0.18, 0.109);
    if (lod === 0) {
      box(face, 0x372821, 1821.8, 403.314, 65.873, 22.43, 0.24, 0.051);
      box(face, 0x996e5d, 1821.8, 403.214, 64.896, 22.4, 0.05, 0.022);
      for (let i = 1; i < 8; i++) {
        const x = 1810.6 + i * 2.8;
        for (const [z, h] of [
          [65.76, 0.154],
          [64.84, 0.101],
        ])
          box(face, 0x47342d, x, 403.22, z, 0.016, 0.024, h);
        // Short metal clips at the upper frame, below the drip edge.
        box(face, metal(0x84695a), x - 0.012, 403.19, 65.66, 0.042, 0.063, 0.174);
        if (i % 2) box(face, paintedMetal(0x54342d), x, 403.274, 65.28, 0.009, 0.04, 0.76);
      }
      for (const x of [1810.61, 1832.99])
        for (let i = 0; i < 7; i++)
          box(
            face,
            finish("wood", choose([0x604135, 0x664436, 0x614234])),
            x,
            404.208,
            64.878 + i * 0.152,
            0.076,
            1.57,
            0.146,
          );
      for (let i = 0; i < 10; i++)
        box(face, i % 2 ? 0x432f29 : 0x402c26, 1821.8, 403.49 + i * 0.136, 64.786, 22.35, 0.13, 0.019);
    }
  }
  // Work in the local face of each sign, with the viewer on the positive Z side.
  // Stroke the actual letters at sign scale, including the diagonal V and
  // narrow stems. Adjacent strokes are joined on a single plane.
  const glyph = {
    E: [
      [
        [1, 1],
        [0.1, 1],
        [0.1, 0],
        [1, 0],
      ],
      [
        [0, 0.5],
        [0.88, 0.5],
      ],
    ],
    L: [
      [
        [0.1, 1],
        [0.1, 0],
        [1, 0],
      ],
    ],
    V: [
      [
        [0, 1],
        [0.41, 0],
        [0.59, 0],
        [1, 1],
      ],
    ],
    N: [
      [
        [0.09, 0],
        [0.09, 1],
        [0.91, 0],
        [0.91, 1],
      ],
    ],
    I: [
      [
        [0.5, 1],
        [0.5, 0],
      ],
      [
        [0, 1],
        [1, 1],
      ],
      [
        [0, 0],
        [1, 0],
      ],
    ],
    C: [
      [
        [0.98, 0.91],
        [0.8, 1],
        [0.22, 1],
        [0.07, 0.84],
        [0.07, 0.16],
        [0.22, 0],
        [0.8, 0],
        [0.98, 0.12],
      ],
    ],
    3: [
      [
        [0, 0.92],
        [0.18, 1],
        [0.77, 1],
        [0.96, 0.87],
        [0.96, 0.61],
        [0.67, 0.5],
        [0.25, 0.5],
        [0.74, 0.5],
        [0.96, 0.37],
        [0.96, 0.13],
        [0.77, 0],
        [0.18, 0],
        [0, 0.09],
      ],
    ],
    0: [
      [
        [0.2, 1],
        [0.8, 1],
        [1, 0.85],
        [1, 0.15],
        [0.8, 0],
        [0.2, 0],
        [0, 0.15],
        [0, 0.85],
        [0.2, 1],
      ],
    ],
    4: [
      [
        [0.8, 0],
        [0.8, 1],
        [0, 0.34],
        [1, 0.34],
      ],
    ],
    1: [
      [
        [0.15, 0.83],
        [0.55, 1],
        [0.55, 0],
      ],
      [
        [0.1, 0],
        [1, 0],
      ],
    ],
  };
  function text(group, word, c, x, y, z, w, h, weight = 0.16) {
    const dx = w / word.length,
      thick = h * weight;
    [...word].forEach((letter, i) => {
      const at = ([u, t]) => [x - w / 2 + (i + 0.5 + (u - 0.5) * 0.65) * dx, z + (t - 0.5) * (h - thick)];
      for (const points of glyph[letter]) {
        for (let j = 1; j < points.length; j++) {
          const [u, v] = at(points[j - 1]),
            [s, t] = at(points[j]);
          const k = thick / (2 * Math.hypot(s - u, t - v)),
            a = (s - u) * k,
            b = (t - v) * k;
          quad(
            group,
            finish("paint", c),
            [u - b - a * 0.35, y, v + a - b * 0.35],
            [u + b - a * 0.35, y, v - a - b * 0.35],
            [s + b + a * 0.35, y, t - a + b * 0.35],
            [s - b + a * 0.35, y, t + a + b * 0.35],
          );
        }
      }
    });
  }
  // Model panel placement by photographed wall and fascia. The highway
  // freestanding sign awaits a surveyed position and is intentionally omitted.
  function logo(x, y, z, size, rot = 0) {
    const panel = layer(rot ? "Highway sign" : "Fascia sign", "paint", signs);
    panel.position.set(x, z, -y);
    panel.rotation.y = rot;
    panel.scale.setScalar(size);
    box(panel, paintedMetal(deep), 0, 0, 0, 1.133, 0.145, 1.113);
    box(panel, 0xfffdf7, 0, -0.087, 0, 0.94, 0.048, 0.965);
    box(panel, 0xf47710, -0.107, -0.123, 0.312, 0.476, 0.02, 0.2);
    const stroke = [
      [0.338, 0.415],
      [0.338, 0.158],
      [0.101, -0.002],
      [-0.128, -0.002],
      [-0.01, 0.213],
    ];
    const p = stroke.map(([u, h]) => [u, -0.142, h]);
    // Taper of the diagonal seven.
    for (let i = 1; i < 4; i++) quad(panel, 0xcd1434, p[0], p[i], p[i + 1], p[0]);
    box(panel, 0xd71838, -0.023, -0.128, -0.32, 0.227, 0.037, 0.239);
    if (lod === 0) text(panel, "ELEVEN", 0x035742, 0, -0.156, -0.097, 0.742, 0.151, 0.185);
    else box(panel, 0x04624e, 0, -0.156, -0.081, 0.704, 0.013, 0.12);
  }
  if (lod < 3) {
    logo(1821.8, 403.18, 65.31, 0.916);
    logo(1832.85, 408.1, 64.24, 1.54, Math.PI / 2);
  }
  // Staggered courses in the shadow of the eaves. Rear openings remain unknown.
  const wood = [0x755543, 0x745141, 0x61463c, 0x6c4d3d, 0x775641, 0x644338];
  function shakes(a, b, top, topEnd = top) {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const dx = (b[0] - a[0]) / len,
      dy = (b[1] - a[1]) / len;
    const at = (t, offset, z) => [a[0] + dx * t + dy * offset, a[1] + dy * t - dx * offset, z];
    const height = (t) => top + ((topEnd - top) * t) / len;
    const h = 0.177;
    for (let z = floor; z < Math.max(top, topEnd); z += h) {
      let start = 0,
        end = len;
      if (z > top) start = (len * (z - top)) / (topEnd - top);
      if (z > topEnd) end = (len * (z - top)) / (topEnd - top);
      if (end - start < 0.005) continue;
      if (lod === 0) {
        for (let u = start; u < end; ) {
          const next = u + 0.145 + 0.135 * rand(),
            t = next > end - 0.042 ? end : next;
          const shadow = 0.43 + 0.57 * Math.min(1, (height(t) - z) * 0.72);
          const c = shade(choose(wood), shadow);
          quad(
            shell,
            c,
            at(u, 0.026, z),
            at(t, 0.026, z),
            at(t, 0.006, Math.min(height(t), z + h)),
            at(u, 0.006, Math.min(height(u), z + h)),
          );
          if (u > start)
            quad(
              shell,
              deep,
              at(u, 0.027, z),
              at(u + 0.006, 0.027, z),
              at(u + 0.006, 0.007, Math.min(height(u), z + h)),
              at(u, 0.007, Math.min(height(u), z + h)),
            );
          u = t;
        }
      }
      // Exposed lower edge of each course.
      quad(
        shell,
        0x36251f,
        at(start, 0.026, z),
        at(end, 0.026, z),
        at(end, 0.001, z - 0.012),
        at(start, 0.001, z - 0.012),
      );
    }
  }
  const glassL = 1816.4,
    glassR = 1829.385;
  if (lod < 2) {
    shakes([west, front], [glassL, front], 64.79);
    shakes([glassR, front], [east, front], 64.79);
    shakes([east, front], [east, back], 65.82);
    shakes([west, 407.45], [west, front], 65.73);
    shakes([1807.65, 415.7], [1807.65, 407.45], 64.52);
    shakes([1807.65, 407.45], [west, 407.45], wingZ(1807.65) - 0.11, wingZ(west) - 0.11);
    for (const x of [west, east])
      for (const y of [front, back]) {
        const h = y === front ? 2.615 : 3.64;
        box(shell, trim, x, y, floor + h / 2, 0.105, 0.105, h);
      }
    for (const y of [407.45, 415.7]) box(shell, trim, 1807.65, y, 63.34, 0.111, 0.109, 2.39);
  }
  // Reprojecting the photographed corners to the storefront gives about
  // 13 m of glazing with two narrow doors west of the fascia sign.
  const door = 1819.84;
  if (lod < 3) {
    box(face, frame, (glassL + glassR) / 2, 404.755, 63.426, glassR - glassL, 0.148, 2.536);
    const glassY = 404.653;
    const pane = (c, x, z, w, h, offset = 0, kind = "glass") =>
      patch(face, c, x, glassY - offset, z, w, h, kind);
    function sticker(x, z, w, h, c, back = 0xdddcd1) {
      // Paper colors only. Offers and notices in the two photos differ.
      const mark = (t, u, v, s, b, k) =>
        pane(t, x + u * w, z + v * h, w * s, h * b, 0.047 + k * 0.004, "matte");
      mark(back, 0, 0, 1, 1, 0);
      mark(c, 0, -0.203, 0.93, 0.54, 1);
      mark(0x27363b, -0.098, 0.302, 0.632, 0.084, 1);
      mark(0x525150, -0.144, 0.197, 0.561, 0.033, 1);
      mark(0xf7f5df, 0.09, -0.14, 0.235, 0.292, 2);
      mark(0xeee4be, -0.222, -0.24, 0.226, 0.209, 2);
      mark(0x374c4b, 0.09, -0.12, 0.202, 0.084, 3);
    }
    function glazing(a, b, count, doors = false) {
      const step = (b - a) / count;
      for (let i = 0; i < count; i++) {
        const x = a + step * (i + 0.5),
          w = step - (doors ? 0.096 : 0.054);
        const jamb = x - step / 2;
        if (lod < 2) {
          box(face, frame, jamb, 404.607, 63.425, 0.047, 0.093, 2.494);
          if (lod === 0) box(face, bronze, jamb - 0.017, 404.555, 63.425, 0.009, 0.018, 2.494);
        }
        pane(choose([0x273636, 0x233337, 0x222e32]), x, 63.388, w, 2.199);
        // Muted sky and wooded skyline in the upper, dark opaque glass.
        // The colors suggest reflections without copying imagery or interiors.
        if (lod === 0) {
          const top = doors ? 64.239 : 64.539;
          for (let j = 0; j < 2; j++) {
            const row = (t) => 63.877 + j * 0.149 + 0.042 * Math.sin(1.76 * t) + 0.037 * Math.cos(5.91 * t);
            const points = 17;
            let low = row(x - w / 2);
            const c = finish("glass", choose(j ? [0x505a60, 0x475962, 0x576069] : [0x3d4b50, 0x36454e, 0x394653]));
            for (let k = 0; k < points; k++) {
              const p = k / points,
                q = (k + 1) / points;
              const next = Math.min(top - 0.002, row(x + w * (q - 0.5)) + 0.07 * (rand() - 0.5));
              const pt = (t, z) => [x + w * (t - 0.5), glassY - 0.004 - j * 0.004, z];
              quad(face, c, pt(p, low), pt(q, next), pt(q, top), pt(p, top));
              low = next;
            }
          }
          for (const [z, h, c] of [
            [63.672, 0.044, 0x405055],
            [62.757, 0.097, 0x3f4743],
            [62.483, 0.071, 0x303d3c],
          ])
            pane(c, x, z, w, h, 0.009);
          if (!doors) {
            const u = x - w / 2,
              v = x + w / 2;
            quad(
              face,
              finish("glass", 0x1a262a),
              [u, 404.639, 64.325],
              [v, 404.639, 64.395],
              [v, 404.639, 64.54],
              [u, 404.639, 64.54],
            );
          }
        }
        if (doors) {
          box(face, frame, x, 404.615, 64.272, step, 0.087, 0.062);
          pane(0x303d45, x, 64.411, w, 0.19, 0.018);
          box(face, frame, x, 404.597, 63.125, step, 0.099, 0.208);
          if (lod === 0) {
            const side = i ? -1 : 1,
              hx = x + side * 0.339;
            box(face, bronze, x, 404.593, 62.275, step - 0.043, 0.099, 0.178);
            box(face, finish("matte", 0x202020), x, 404.531, 62.196, step - 0.043, 0.013, 0.032);
            box(face, silver, hx, 404.478, 63.179, 0.022, 0.022, 0.214);
            for (const z of [63.072, 63.286]) box(face, silver, hx, 404.511, z, 0.026, 0.089, 0.022);
            box(face, metal(0x2c2922), hx - side * 0.107, 404.531, 63.12, 0.075, 0.018, 0.081);
            patch(face, 0xf2ede3, hx - side * 0.107, 404.519, 63.12, 0.048, 0.047);
            sticker(x, 63.551, 0.548, 0.52, i ? 0x52685b : 0x576446, i ? 0x969ca0 : 0xbacdd3);
            if (!i) sticker(x, 62.607, 0.56, 0.401, 0x823b34);
          }
        } else if (lod < 2) {
          // Vertical wood kick panels and the thin stripes across the glazing.
          const h = 0.521;
          box(face, trim, x, 404.619, 62.16 + h / 2, w, 0.083, h);
          box(face, frame, x, 404.586, 62.69, step, 0.089, 0.074);
          if (lod === 0) {
            const n = Math.ceil(w / 0.093);
            for (let j = 0; j < n; j++)
              box(
                face,
                finish("wood", choose(wood)),
                x + w * ((j + 0.5) / n - 0.5),
                404.567,
                62.413,
                w / n - 0.008,
                0.023,
                0.478,
              );
            for (const [z, c, t] of [
              [63.143, 0xc7bda3, 0.177],
              [63.195, 0xc16a44, 0.022],
              [63.143, 0x1b4437, 0.034],
              [63.093, 0x91312f, 0.021],
            ])
              pane(c, x, z, w, t, t > 0.1 ? 0.021 : 0.025, "paint");
            if (a > door && i < 3) sticker(x, 63.975, 0.628, 0.874, [0x568344, 0x50793e, 0x47606a][i]);
            if (a > door && i === count - 1) sticker(x, 63.938, 0.422, 0.498, 0xa73030, 0x9f2520);
          }
        }
      }
    }
    glazing(glassL + 0.032, door - 0.973, 3);
    glazing(door - 0.962, door + 0.962, 2, true);
    glazing(door + 0.973, glassR - 0.032, 8);
    if (lod === 0) {
      box(face, paintedMetal(0x181d1d), door, 404.538, 64.416, 0.338, 0.037, 0.123);
      text(face, "3041", 0xfffced, door, 404.508, 64.416, 0.27, 0.084, 0.126);
      box(face, metal(0x747673), door, 404.548, 62.175, 1.969, 0.292, 0.029);
      box(face, finish("matte", 0x413e3a), door, 404.061, 62.171, 1.882, 0.701, 0.018);
      for (let j = 0; j < 19; j++) box(face, finish("matte", 0x292c2f), door, 403.74 + 0.034 * j, 62.183, 1.855, 0.013, 0.006);
      // Notices on the shingle piers. Wording is deliberately omitted.
      for (const [x, z, w, h, c] of [
        [1811.98, 64.39, 0.37, 0.389, 0x662927],
        [1815.83, 64.14, 0.46, 0.594, 0x562923],
        [1815.83, 63.583, 0.619, 0.427, 0x7a3630],
        [1829.94, 63.977, 0.379, 0.685, 0x383e42],
        [1830.44, 64.207, 0.328, 0.367, 0x494c4d],
        [1828.99, 64.515, 0.269, 0.31, 0x164570],
        [1823.18, 64.612, 0.368, 0.172, 0x3a3430],
      ]) {
        const y = x > glassL && x < glassR ? 404.512 : 404.743;
        patch(face, 0xccc6b7, x, y, z, w, h);
        for (let j = 0; j < 5; j++)
          patch(
            face,
            c,
            x,
            y - 0.005,
            z + h * (0.324 - 0.16 * j),
            w * (j % 2 ? 0.715 : 0.802),
            h * (j ? 0.046 : 0.112),
          );
      }
    }
    // Returns near E 1833.7, N 412–415 and the highway view both support this
    // covered east opening. Its trim, door and specific dimensions are inferred.
    box(face, trim, 1832.735, 413.53, 63.32, 0.126, 1.38, 2.38);
    box(face, 0x59453b, 1832.82, 413.53, 63.269, 0.072, 1.171, 2.185);
    box(face, concrete, 1833.52, 413.53, 61.748, 1.76, 2.44, 0.757);
    box(face, trim, 1833.67, 413.55, 64.865, 2.121, 2.94, 0.168).rotation.z = -0.215;
    box(face, finish("roof", 0x544c43), 1833.688, 413.55, 64.986, 2.16, 2.99, 0.097).rotation.z = -0.215;
    if (lod === 0) {
      // Trim and threshold complete the covered opening. No claim about
      // door swing, access or a route around the back of the shop.
      box(face, metal(0x5a4c43), 1832.86, 413.53, 62.155, 0.363, 1.276, 0.066);
      box(face, deep, 1832.776, 413.53, 64.428, 0.224, 1.448, 0.127);
      box(face, paintedMetal(0x514439), 1832.859, 413.53, 62.327, 0.025, 1.164, 0.259);
      box(face, 0x453630, 1834.22, 413.55, 64.615, 0.172, 2.746, 0.156);
      box(face, 0x42362f, 1834.724, 413.55, 64.712, 0.078, 3.019, 0.165);
      for (const y of [412.42, 414.68]) {
        box(face, metal(0x4f4742), 1834.218, y, 62.218, 0.17, 0.17, 0.191);
        box(face, 0x6b503f, 1833.683, y, 64.812, 2.08, 0.119, 0.151).rotation.z = -0.215;
      }
    }
    if (lod <= 1)
      for (const y of [412.42, 414.68]) {
        box(face, trim, 1834.218, y, 63.36, 0.14, 0.14, 2.55);
        rail(face, trim, [1834.218, y, 63.87], [1833.59, y, 64.794], 0.123);
      }
  }
  // This is the immediate forecourt only. End it before the island, public
  // roadway and neighboring buildings. Surface subdivisions track the local DEM.
  if (lod < 3) {
    const surface = (x, y, z) => [x, y, grade(x, y) + z];
    const asphalt = finish("asphalt", 0x74716c);
    function mat(x0, x1, y0, y1, height, c, step) {
      const cols = Math.ceil((x1 - x0) / step),
        rows = Math.ceil((y1 - y0) / step);
      const at = (i, j) => surface(x0 + ((x1 - x0) * i) / cols, y0 + ((y1 - y0) * j) / rows, height);
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          // Very slight wear across the forecourt. No inferred cracks.
          const tint =
            c === asphalt && lod === 0
              ? finish("asphalt", shade(c.color, 0.978 + 0.015 * Math.sin(i * 0.43 + j * 0.76) + 0.059 * rand()))
              : c;
          quad(yard, tint, at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        }
    }
    mat(1809.95, 1835.64, 395.8, 403.51, 0.039, asphalt, lod === 0 ? 0.36 : lod === 2 ? 1.72 : 1);
    mat(1832.94, 1835.64, 403.51, 411.85, 0.039, asphalt, lod === 0 ? 0.36 : lod === 2 ? 1.72 : 1);
    // Raised sidewalk, with the edge tapering back at the double doors.
    for (const [a, b] of [
      [1810.985, door - 1.235],
      [door + 1.235, 1832.76],
    ]) {
      box(yard, concrete, (a + b) * 0.5, 403.93, floor - 0.236, b - a, 1.9, 0.472);
      box(yard, 0xc5b9a7, (a + b) * 0.5, 403.01, floor - 0.068, b - a, 0.099, 0.135);
      if (lod === 0) {
        const n = Math.ceil((b - a) / 1.6);
        for (let i = 0; i < n; i++) {
          const x = a + ((b - a) * i) / n;
          box(yard, 0x777267, x, 403.918, floor + 0.001, 0.013, 1.902, 0.004);
          box(yard, 0x8a8377, x, 402.955, floor - 0.063, 0.013, 0.017, 0.127);
        }
      }
    }
    box(yard, concrete, door, 404.162, floor - 0.237, 2.47, 1.49, 0.474);
    for (let i = 0; i < 8; i++) {
      const a = door - 1.235 + (2.47 * i) / 8,
        b = a + 2.47 / 8;
      quad(
        yard,
        concrete,
        surface(a, 402.47, 0.051),
        surface(b, 402.47, 0.051),
        [b, 403.42, floor],
        [a, 403.42, floor],
      );
    }
    // The below-grade side of the ramp joins the adjacent curb.
    for (const x of [door - 1.235, door + 1.235]) {
      quad(
        yard,
        concrete,
        surface(x, 402.47, 0.049),
        [x, 403.42, floor],
        [x, 403.42, 61.79],
        [x, 402.47, 61.79],
      );
    }
    if (lod < 2) {
      // White stripes and blue access aisle, positioned from the two
      // photographs. Their worn endpoints and stall widths are estimates.
      const paint = finish("paint", 0xcdc8bf),
        blue = finish("paint", 0x357bb2);
      for (const x of [1810.99, 1813.53, 1816.24, 1818.97, 1821.38, 1823.75, 1826.11, 1829.39, 1831.98])
        mat(x - 0.048, x + 0.048, 397.83, 402.866, 0.059, paint, 0.7);
      mat(1826.925, 1828.56, 398.59, 399.99, 0.065, blue, 0.49);
      mat(1829.355, 1829.474, 397.83, 402.87, 0.069, blue, 0.57);
      if (lod === 0) {
        for (let i = 0; i < 5; i++) {
          const y = 398.02 + 0.968 * i;
          quad(
            yard,
            blue,
            surface(1829.455, y, 0.072),
            surface(1831.938, y + 0.693, 0.072),
            surface(1831.938, y + 0.761, 0.072),
            surface(1829.455, y + 0.068, 0.072),
          );
        }
        const cx = 1827.742,
          cy = 399.265;
        const mark = (x, y) => surface(cx + x, cy + y, 0.082);
        for (const side of [-1, 1]) {
          mat(
            cx + side * 0.813 - 0.031,
            cx + side * 0.813 + 0.031,
            cy - 0.694,
            cy + 0.722,
            0.076,
            paint,
            0.48,
          );
          mat(
            cx - 0.817,
            cx + 0.817,
            cy + side * 0.691 - 0.01,
            cy + side * 0.691 + 0.049,
            0.076,
            paint,
            0.48,
          );
        }
        const arc = (t) => mark(-0.103 + 0.315 * Math.cos(t), -0.158 + 0.315 * Math.sin(t));
        const head = (t) => mark(-0.205 + 0.104 * Math.cos(t), 0.424 + 0.104 * Math.sin(t));
        for (let i = 0; i < 14; i++) {
          const a = (Math.PI * 2 * i) / 14,
            b = (Math.PI * 2 * (i + 1)) / 14;
          rail(yard, paint, arc(0.54 * Math.PI + a * 0.847), arc(0.54 * Math.PI + b * 0.847), 0.072, 0.014);
          quad(yard, paint, mark(-0.205, 0.424), head(a), head(b), mark(-0.205, 0.424));
        }
        for (const [x, y, u, v] of [
          [-0.21, 0.345, -0.12, -0.091],
          [-0.121, -0.093, 0.242, -0.093],
          [0.217, -0.062, 0.356, -0.36],
          [0.351, -0.348, 0.463, -0.314],
          [-0.177, 0.131, 0.143, 0.131],
        ])
          rail(yard, paint, mark(x, y), mark(u, v), 0.077, 0.013);
      }
      // Only the shorter posts that can be picked out in the views.
      for (const x of [1814.286, 1817.29]) {
        const y = 402.917,
          z = grade(x, y);
        round(yard, paintedMetal(0x605951), x, y, z + 0.571, 0.049, 0.056, 1.074);
        if (lod === 0) {
          round(yard, paintedMetal(0x393433), x, y, z + 0.064, 0.077, 0.086, 0.047);
          round(yard, silver, x, y, z + 1.082, 0.052, 0.053, 0.059);
          round(yard, metal(0xada99a), x, y, z + 1.119, 0.044, 0.05, 0.019);
        }
      }
    }

    // Movable frontage objects shown in the undated 3041 photograph.
    // Reconstruct one arrangement, preserving the clear entrance.
    if (lod < 2) {
      const ice = 1814.255,
        kiosk = 1825.34;
      box(stock, paintedMetal(0xe0e1df), ice, 404.043, 62.946, 1.861, 1.054, 1.572);
      box(stock, paintedMetal(0xbabeb9), ice, 403.792, 63.873, 0.858, 0.526, 0.301);
      box(stock, paintedMetal(0x791821), kiosk, 404.148, 63.12, 1.605, 0.919, 1.917);
      box(stock, paintedMetal(0x9c2630), kiosk, 404.109, 64.103, 1.712, 1.065, 0.242);
      box(stock, finish("paint", 0xf4f2e9), kiosk, 403.563, 64.178, 1.687, 0.039, 0.104);
      for (const x of [1812.564, 1813.042]) box(stock, 0x155b39, x, 404.073, 63.137, 0.442, 0.633, 1.951);
      for (const x of [1815.983, 1823.38]) box(stock, 0x4b3c34, x, 403.965, 62.737, 0.634, 0.714, 1.129);
      if (lod === 0) {
        // Freezer cabinet, split doors, hinges, latches and raised ICE header.
        box(stock, paintedMetal(0x525451), ice, 403.495, 62.22, 1.837, 0.052, 0.12);
        box(stock, paintedMetal(0xf3f4f6), ice, 403.491, 62.335, 1.854, 0.062, 0.16);
        for (const sign of [-1, 1]) {
          const x = ice + sign * 0.433;
          box(stock, metal(0x909693), x, 403.496, 63.068, 0.804, 0.071, 1.114);
          box(stock, paintedMetal(0xf6f7f6), x, 403.438, 63.068, 0.772, 0.068, 1.091);
          for (const z of [62.663, 63.476])
            box(stock, silver, x + sign * 0.39, 403.414, z, 0.034, 0.071, 0.123);
          box(stock, metal(0xc5c6c0), x - sign * 0.369, 403.373, 63.019, 0.089, 0.059, 0.116);
          box(stock, metal(0x656462), x - sign * 0.387, 403.32, 63.016, 0.119, 0.058, 0.033);
        }
        patch(stock, 0x28559a, ice, 403.517, 63.875, 0.783, 0.234);
        text(stock, "ICE", 0xcc273c, ice, 403.511, 63.873, 0.586, 0.158);
        text(stock, "ICE", 0xfff5e7, ice + 0.013, 403.502, 63.917, 0.591, 0.132);
        // Stacked green trays west of the chest.
        for (const x of [1812.564, 1813.042]) {
          for (let i = 0; i < 22; i++) {
            const z = 62.243 + i * 0.091;
            box(
              stock,
              i === 15 ? 0xa46226 : choose([0x107549, 0x23764c, 0x16633d]),
              x,
              404.05,
              z,
              0.469,
              0.675,
              0.028,
            );
            box(stock, 0x0e482a, x, 403.727, z + 0.038, 0.26, 0.048, 0.045);
          }
          for (const s of [-1, 1]) box(stock, 0x247e51, x + s * 0.187, 403.699, 63.161, 0.026, 0.033, 1.984);
        }
        // Sloped-lid receptacles, one on either side of the entry ensemble.
        for (const x of [1815.983, 1823.38]) {
          box(stock, 0x392f2a, x, 403.965, 62.211, 0.649, 0.728, 0.089);
          box(stock, 0x594a42, x, 403.931, 63.282, 0.674, 0.72, 0.339);
          box(stock, 0x716052, x, 403.931, 63.455, 0.678, 0.729, 0.037);
          box(stock, 0x251f1e, x, 403.56, 63.292, 0.439, 0.043, 0.146);
          patch(stock, 0xd2c7a4, x, 403.531, 63.314, 0.177, 0.031);
          box(stock, 0x403832, x, 403.556, 63.078, 0.616, 0.091, 0.054);
        }
        // Split wood on a black rack. Irregular facets and end-grain.
        const logs = 1817.31;
        box(stock, paintedMetal(0x261f1a), logs, 404.067, 62.261, 1.774, 0.69, 0.15);
        for (const side of [-1, 1]) {
          box(stock, frame, logs + side * 0.869, 404.094, 62.74, 0.042, 0.094, 1.119);
          rail(
            stock,
            frame,
            [logs + side * 0.87, 403.797, 62.282],
            [logs + side * 0.87, 404.539, 63.33],
            0.039,
          );
        }
        for (let j = 0; j < 8; j++) {
          const count = j === 7 ? 6 : j === 6 ? 9 : 11 - (j % 2);
          for (let i = 0; i < count; i++) {
            const x = logs + 0.148 * (i - (count - 1) / 2) + 0.045 * (rand() - 0.5),
              z = 62.413 + 0.128 * j + 0.043 * (rand() - 0.5);
            const r = 0.069 + 0.026 * rand(),
              y = 403.761 + rand() * 0.081;
            const log = round(
              stock,
              finish("wood", choose([0x46362c, 0x57463a, 0x664934, 0x635343])),
              x,
              y + 0.286,
              z,
              r,
              r * 0.858,
              0.572,
              6,
            );
            log.rotation.x = Math.PI * 0.5;
            log.rotation.y = rand();
            const cut = round(
              stock,
              finish("wood", choose([0xc8b082, 0xbea78b, 0x97806a, 0xdec299])),
              x,
              y - 0.004,
              z,
              r * 0.912,
              r * 0.948,
              0.012,
              6,
            );
            cut.rotation.copy(log.rotation);
          }
        }
        // Pallet of blue-wrapped water cases right of the doorway.
        const water = 1822.106;
        box(stock, finish("wood", 0x956e48), water, 403.888, 62.223, 1.336, 0.797, 0.116);
        for (let j = 0; j < 3; j++)
          for (let i = 0; i < (j === 2 ? 2 : 3); i++) {
            const x = water + (i - 1) * 0.425,
              z = 62.394 + 0.225 * j;
            box(stock, 0x194c7f, x, 403.879, z, 0.412, 0.679, 0.212);
            for (let k = 0; k < 5; k++) {
              const px = x - 0.164 + 0.082 * k;
              round(stock, 0x6c9eb4, px, 403.535, z, 0.039, 0.039, 0.196, 6);
              round(stock, 0x1261a3, px, 403.535, z - 0.012, 0.041, 0.041, 0.111, 6);
              round(stock, 0xe3e5dd, px, 403.535, z + 0.101, 0.024, 0.024, 0.023, 6);
            }
            patch(stock, 0xd5e2e7, x, 403.478, z - 0.011, 0.225, 0.047);
          }
        // Red kiosk. Offset display, side cabinet and framed marquee.
        box(stock, paintedMetal(0x312627), kiosk, 403.678, 62.205, 1.603, 0.053, 0.072);
        box(stock, paintedMetal(0x57131d), kiosk - 0.154, 403.641, 63.067, 0.051, 0.113, 1.723);
        box(stock, paintedMetal(0xa1222e), kiosk + 0.322, 403.579, 63.205, 0.781, 0.255, 1.354);
        box(stock, paintedMetal(0x371e21), kiosk + 0.322, 403.445, 63.615, 0.639, 0.066, 0.472);
        box(stock, finish("glass", 0x596a7b), kiosk + 0.322, 403.403, 63.615, 0.551, 0.029, 0.385);
        box(stock, paintedMetal(0x4b2129), kiosk + 0.322, 403.387, 63.297, 0.416, 0.162, 0.081);
        box(stock, paintedMetal(0x3a161d), kiosk + 0.322, 403.441, 63.024, 0.432, 0.073, 0.067);
        box(stock, 0xe6d5bd, kiosk - 0.469, 403.66, 63.756, 0.431, 0.075, 0.311);
        for (let i = 0; i < 5; i++)
          patch(stock, 0x93454a, kiosk - 0.469, 403.61, 63.857 - 0.047 * i, 0.342, 0.027);
        for (let j = 0; j < 11; j++)
          patch(stock, 0x5e433e, kiosk - 0.718 + j * 0.145, 403.534, 64.18, 0.098, 0.025);
      }
    }
  }
  for (const { group, c, p } of batches.values()) {
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.computeVertexNormals();
    mesh(group, g, c);
  }
  return lot;
}
