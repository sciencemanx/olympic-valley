// 3041 River Road · northern shop only. See dossiers/096-230-036-000.md.
// Model the photographed frontage. Later permits do not identify this roof.
// Coordinates in helpers are local east, north, NAVD88 minus 1800 metres.
import * as T from "three";

export function build({ grade, lod }) {
  const lot = new T.Group();
  const layer = (name) => {
    const group = new T.Group();
    group.name = name;
    lot.add(group);
    return group;
  };
  const shell = layer("Store"),
    roof = layer("Hip roof"),
    face = layer("Shopfront"),
    signs = layer("Store signs"),
    yard = layer("Frontage");
  const materials = new Map(),
    cube = new T.BoxGeometry();
  const material = (color) => {
    if (!materials.has(color))
      materials.set(
        color,
        new T.MeshStandardMaterial({ color, side: T.DoubleSide }),
      );
    return materials.get(color);
  };
  function mesh(group, g, color) {
    const m = new T.Mesh(g, material(color));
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
    m.quaternion.setFromUnitVectors(
      new T.Vector3(0, 0, 1),
      end.sub(start).normalize(),
    );
  }
  // Batch flat surfaces by color. Kept separate from closed structural volumes.
  const batches = new Map();
  function quad(group, c, a, b, d, e) {
    // Panels with the same color can have different world transforms.
    const key = group.id + "/" + c;
    if (!batches.has(key)) batches.set(key, { group, c, p: [] });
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
  const trim = 0x482f24,
    cedar = 0x72523f,
    deep = 0x352920,
    concrete = 0x9d9586;
  const frame = 0x1d252a,
    glass = [0x324750, 0x394c51, 0x324550, 0x2a3941];
  const floor = 62.16,
    front = 404.8,
    back = 416.18,
    west = 1811.05,
    east = 1832.69;
  // Solid plinth below a level shop floor. Grade falls ~1.5 m across the rear.
  const walls = (x1, x2, y1, y2, z) => {
    let base = floor;
    for (const x of [x1, x2])
      for (const y of [y1, y2]) base = Math.min(base, grade(x, y) - 0.6);
    box(
      shell,
      0x8d8174,
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      (base + floor) / 2,
      x2 - x1,
      y2 - y1,
      floor - base,
    );
    box(
      shell,
      cedar,
      (x1 + x2) / 2,
      (y1 + y2) / 2,
      (floor + z) / 2,
      x2 - x1,
      y2 - y1,
      z - floor,
    );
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
  const tones = [0x65584d, 0x716357, 0x6c5f51, 0x796c5e, 0x5f554d, 0x6b5a50];
  function plane(a, b, c, d) {
    if (lod > 0) quad(roof, 0x706153, a, b, c, d);
    else {
      const rows = Math.ceil(v(a).distanceTo(v(d)) / 0.255);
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
            tones[Math.floor(rand() * tones.length)],
            mix(p, q, u),
            mix(p, q, t),
            mix(r, s, t),
            mix(r, s, u),
          );
          u = t;
        }
        if (j > 0) rail(roof, 0x574a40, p, q, 0.017);
      }
    }
    if (lod < 2)
      quad(roof, deep, ...[a, b, c, d].map(([x, y, z]) => [x, y, z - 0.12]));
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
    if (lod <= 1) rail(roof, deep, a, b, 0.065);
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
  // South fascia, projection and shadowed soffit. Band proportions match the
  // oblique 3041 photograph. Fascia thickness and offsets are estimated.
  box(face, deep, 1821.8, 404.21, 65.31, 22.36, 1.55, 1.095);
  box(face, trim, 1821.8, 403.41, 65.27, 22.39, 0.13, 1.035);
  if (lod < 3) {
    for (const [z, h, color] of [
      [65.53, 0.185, 0xe66c36],
      [65.255, 0.295, 0x15837f],
      [64.98, 0.187, 0xe62942],
    ])
      box(signs, color, 1821.8, 403.321, z, 22.27, 0.058, h);
    box(face, 0x765542, 1821.8, 403.305, 65.747, 22.4, 0.16, 0.165);
    box(face, 0x684834, 1821.8, 403.303, 64.82, 22.4, 0.155, 0.104);
    if (lod === 0)
      for (let i = 0; i < 13; i++)
        box(
          face,
          deep,
          1810.75 + i * 1.84,
          403.29,
          65.677,
          0.018,
          0.165,
          0.122,
        );
  }
  // Work in the local face of each sign, with the viewer on the positive Z side.
  // Simple block glyphs keep the sign/address legible without a texture or font.
  const glyph = {
    E: "111100110100111",
    L: "100100100100111",
    V: "101101101101010",
    N: "101111111111101",
    I: "111010010010111",
    C: "111100100100111",
    3: "111001111001111",
    0: "111101101101111",
    4: "101101111001001",
    1: "010110010010111",
  };
  function text(group, word, c, x, y, z, w, h) {
    const dx = w / (4 * word.length - 1),
      dy = h / 5;
    [...word].forEach((letter, i) => {
      [...glyph[letter]].forEach((bit, j) => {
        if (bit === "1")
          box(
            group,
            c,
            x - w / 2 + (i * 4 + (j % 3) + 0.5) * dx,
            y,
            z + (2 - Math.floor(j / 3)) * dy,
            dx * 1.005,
            0.008,
            dy * 1.004,
          );
      });
    });
  }
  // Model panel placement by photographed wall and fascia. The highway
  // freestanding sign awaits a surveyed position and is intentionally omitted.
  function logo(x, y, z, size, rot = 0) {
    const panel = new T.Group();
    panel.name = rot ? "Highway sign" : "Fascia sign";
    signs.add(panel);
    panel.position.set(x, z, -y);
    panel.rotation.y = rot;
    panel.scale.setScalar(size);
    box(panel, deep, 0, 0, 0, 1.15, 0.145, 1.16);
    box(panel, 0xfff9dc, 0, -0.087, 0, 0.982, 0.048, 1.01);
    box(panel, 0xf17c14, -0.086, -0.123, 0.313, 0.539, 0.02, 0.172);
    const stroke = [
      [0.33, 0.407],
      [0.33, 0.17],
      [0.13, 0.015],
      [-0.086, 0.015],
      [0.019, 0.239],
    ];
    const p = stroke.map(([u, h]) => [u, -0.142, h]);
    // Taper of the diagonal seven.
    for (let i = 1; i < 4; i++)
      quad(panel, 0xcd1434, p[0], p[i], p[i + 1], p[0]);
    box(panel, 0xd71838, 0.016, -0.128, -0.321, 0.23, 0.037, 0.277);
    if (lod === 0)
      text(panel, "ELEVEN", 0x04624e, 0, -0.156, -0.081, 0.731, 0.148);
    else box(panel, 0x04624e, 0, -0.156, -0.081, 0.704, 0.013, 0.12);
  }
  if (lod < 3) {
    logo(1821.55, 403.18, 65.285, 0.965);
    logo(1832.85, 408.1, 64.24, 1.54, Math.PI / 2);
  }
  // Staggered shingle courses around the shop. Rear remains plain and closed.
  const wood = [0x785742, 0x73523f, 0x694c3e, 0x714f40, 0x785944, 0x614738];
  function shakes(a, b, top) {
    const len = Math.hypot(a[0] - b[0], a[1] - b[1]);
    const dx = (b[0] - a[0]) / len,
      dy = (b[1] - a[1]) / len;
    const at = (t, offset, z) => [
      a[0] + dx * t + dy * offset,
      a[1] + dy * t - dx * offset,
      z,
    ];
    const count = Math.ceil((top - floor) / 0.234);
    for (let j = 0; j < count; j++) {
      const z = floor + ((top - floor) * j) / count,
        h = (top - floor) / count;
      if (lod === 0) {
        let u = 0;
        while (u < len) {
          const t = Math.min(len, u + 0.155 + 0.175 * rand());
          quad(
            shell,
            wood[Math.floor(rand() * wood.length)],
            at(u, 0.024, z),
            at(t, 0.024, z),
            at(t, 0.005, z + h),
            at(u, 0.005, z + h),
          );
          u = t;
        }
      }
      if (lod < 2)
        rail(shell, trim, at(0, 0.013, z), at(len, 0.013, z), 0.02, 0.011);
    }
  }
  if (lod < 2) {
    shakes([west, front], [1816.31, front], 64.8);
    shakes([1828.55, front], [east, front], 64.8);
    shakes([east, front], [east, back], 65.82);
    shakes([west, 407.42], [west, front], 65.55);
    shakes([1807.65, 415.7], [1807.65, 407.45], 64.25);
    for (const x of [west, east])
      for (const y of [front, back])
        box(shell, trim, x, y, 63.96, 0.105, 0.105, 3.62);
  }
  // Dark glazing, narrow west bank, double doors with transom and longer east
  // bank. Mullion spacing, opening widths and the door offset are approximate.
  const door = 1819.74;
  if (lod < 3) {
    box(face, frame, 1822.43, 404.765, 63.416, 12.35, 0.16, 2.53);
    const glazing = (a, b, count, doors = false) => {
      const w = (b - a) / count;
      for (let i = 0; i < count; i++) {
        const x = a + w * (i + 0.5);
        box(
          face,
          glass[i % 4],
          x,
          404.661,
          doors ? 63.385 : 63.525,
          w - 0.068,
          0.045,
          doors ? 2.21 : 2.11,
        );
        if (lod < 2) {
          box(
            face,
            frame,
            x,
            404.622,
            63.17,
            w - 0.036,
            0.047,
            doors ? 0.175 : 0.073,
          );
          if (doors) {
            box(
              face,
              0x98a6a1,
              x + (i ? -0.33 : 0.33),
              404.565,
              63.233,
              0.025,
              0.07,
              0.326,
            );
            box(face, 0x78828a, x, 404.636, 62.265, w - 0.053, 0.027, 0.176);
          } else {
            box(face, 0x283938, x, 404.631, 62.783, w - 0.07, 0.028, 0.577);
            if (lod === 0 && i !== count - 1) {
              box(face, 0xd0d1bc, x, 404.609, 64.029, 0.51, 0.019, 0.624);
              box(
                face,
                [0x406f73, 0x86372a, 0xb18c38][i % 3],
                x,
                404.592,
                63.91,
                0.432,
                0.021,
                0.249,
              );
              box(face, 0x46423b, x, 404.58, 64.175, 0.331, 0.015, 0.063);
            }
          }
        }
      }
    };
    glazing(1816.32, door - 0.988, 3);
    glazing(door - 0.98, door + 0.98, 2, true);
    glazing(door + 0.988, 1828.54, 7);
    if (lod === 0) {
      box(face, 0x251f1f, door, 404.59, 64.553, 0.451, 0.044, 0.136);
      text(face, "3041", 0xf8f4e2, door, 404.559, 64.553, 0.356, 0.099);
      box(face, 0x4d483e, door, 404.15, 62.168, 1.91, 0.89, 0.01);
    }
    // Returns near E 1833.7, N 412–415 and the highway view both support this
    // covered east opening. Its trim, door and specific dimensions are inferred.
    box(face, trim, 1832.735, 413.53, 63.32, 0.126, 1.38, 2.38);
    box(face, 0x59453b, 1832.82, 413.53, 63.269, 0.072, 1.171, 2.185);
    box(face, concrete, 1833.52, 413.53, 61.748, 1.76, 2.44, 0.757);
    box(face, trim, 1833.67, 413.55, 64.865, 2.121, 2.94, 0.168).rotation.z =
      -0.215;
    box(
      face,
      0x544c43,
      1833.688,
      413.55,
      64.986,
      2.16,
      2.99,
      0.097,
    ).rotation.z = -0.215;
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
    function mat(x0, x1, y0, y1, height, c, step) {
      const cols = Math.ceil((x1 - x0) / step),
        rows = Math.ceil((y1 - y0) / step);
      const at = (i, j) =>
        surface(
          x0 + ((x1 - x0) * i) / cols,
          y0 + ((y1 - y0) * j) / rows,
          height,
        );
      for (let i = 0; i < cols; i++)
        for (let j = 0; j < rows; j++) {
          quad(yard, c, at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        }
    }
    mat(1809.95, 1835.64, 395.8, 403.51, 0.039, 0x8c8980, lod === 2 ? 1.72 : 1);
    mat(
      1832.94,
      1835.64,
      403.51,
      411.85,
      0.039,
      0x8c8980,
      lod === 2 ? 1.72 : 1,
    );
    // Cast walk with a flush door ramp. West and east bays step up to curb.
    for (const [x1, x2] of [
      [1810.97, 1818.56],
      [1820.92, 1832.77],
    ])
      box(
        yard,
        concrete,
        (x1 + x2) / 2,
        403.907,
        floor - 0.221,
        x2 - x1,
        2.035,
        0.442,
      );
    box(yard, concrete, door, 404.152, floor - 0.221, 2.36, 1.532, 0.442);
    quad(
      yard,
      concrete,
      surface(1818.56, 402.643, 0.051),
      surface(1820.92, 402.643, 0.051),
      [1820.92, 403.39, floor],
      [1818.56, 403.39, floor],
    );
    if (lod < 2) {
      for (const x of [
        1811.02, 1813.91, 1816.8, 1822.68, 1825.57, 1828.46, 1831.35,
      ])
        mat(x - 0.055, x + 0.055, 397.74, 402.882, 0.061, 0xe4e2d6, 0.73);
      // Blue painted patch at the eastern end. The stripe count and stall
      // extents approximate the photographs. There is no inferred routing.
      mat(1826.44, 1827.61, 398.11, 399.28, 0.064, 0x266b9c, 0.56);
      if (lod === 0) {
        for (let i = 0; i < 8; i++) {
          const a = Math.PI * (0.46 + 0.177 * i),
            b = a + 0.177 * Math.PI;
          const arc = (t) =>
            surface(
              1826.956 + 0.248 * Math.cos(t),
              398.59 + 0.248 * Math.sin(t),
              0.081,
            );
          rail(yard, 0xefeadf, arc(a), arc(b), 0.05, 0.015);
        }
        for (const [x1, y1, x2, y2] of [
          [1826.91, 399.06, 1826.99, 398.614],
          [1826.974, 398.61, 1827.263, 398.62],
          [1827.244, 398.64, 1827.364, 398.396],
        ])
          rail(
            yard,
            0xefeadf,
            surface(x1, y1, 0.081),
            surface(x2, y2, 0.081),
            0.05,
            0.015,
          );
      }
      for (const x of [1813.26, 1816.62, 1818.316, 1821.14, 1825.97, 1829.25]) {
        const y = 402.83,
          z = grade(x, y);
        const post = mesh(
          yard,
          new T.CylinderGeometry(0.052, 0.061, 0.984, 8),
          0x736c61,
        );
        post.position.set(x, z + 0.473, -y);
      }
      if (lod === 0)
        for (const x of [
          1812.45, 1813.94, 1815.43, 1816.92, 1818.41, 1821.3, 1822.79, 1824.28,
          1825.77, 1827.26, 1828.75, 1830.24, 1831.73,
        ])
          box(yard, 0x69655e, x, 403.868, 62.163, 0.012, 1.94, 0.007);
    }
    // Western ice cabinet and eastern vending machine as photographed. These
    // movable objects may have changed since the available exterior views.
    if (lod < 2) {
      box(yard, 0xe4e3de, 1813.62, 403.979, 63.025, 1.96, 1.01, 1.73);
      box(yard, 0x671a1a, 1824.87, 404.042, 63.111, 1.08, 0.972, 1.902);
      box(yard, 0x952029, 1824.87, 404.042, 64.13, 1.17, 1.053, 0.238);
      box(yard, frame, 1825.059, 403.544, 63.405, 0.468, 0.058, 0.466);
      if (lod === 0) {
        for (const x of [1813.143, 1814.097]) {
          box(yard, 0xb5b6b1, x, 403.446, 63.018, 0.894, 0.065, 1.48);
          box(yard, 0xf0f0ec, x, 403.4, 63.018, 0.852, 0.064, 1.432);
          box(
            yard,
            0x68676b,
            x + (x < 1813.62 ? 0.35 : -0.35),
            403.335,
            63.04,
            0.047,
            0.109,
            0.179,
          );
        }
        box(yard, 0x31598b, 1813.62, 403.812, 64.05, 1.08, 0.523, 0.334);
        text(yard, "ICE", 0xf8eee6, 1813.62, 403.544, 64.05, 0.729, 0.205);
        box(yard, 0x315164, 1825.052, 403.51, 63.405, 0.344, 0.034, 0.288);
        box(yard, 0x9b3029, 1824.563, 403.53, 63.21, 0.317, 0.059, 1.371);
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
