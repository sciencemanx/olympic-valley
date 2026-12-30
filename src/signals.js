import * as T from "three";

// See dossiers/streets/signals.json, approved in reviews/signals.json.
// Positions are E, N, local Z. Faces point towards the approaching driver.
// Fixed October 2022 panorama. No phase cycle, turn rule or access inference.
// Head brackets, sign offsets, pads and obscured hardware are approximations.
const masts = [
  {
    id: "NE",
    base: [1844.15, 251.25, 64.35],
    tip: [1829.4, 254.5, 71.75],
    lamp: [1839.5, 252.35, 75.05],
    face: 197,
    heads: [
      [7.9, "green"],
      [11.8, "green"],
      [14.9, "left"],
    ],
    low: [
      [197, "left"],
      [197, "green"],
    ],
  },
  {
    id: "SW",
    base: [1811.95, 231.65, 64.64],
    tip: [1820.85, 229.1, 71.95],
    lamp: [1816.6, 230.05, 75.25],
    face: 17,
    heads: [
      [3.7, "green"],
      [9, "left"],
    ],
    low: [
      [17, "left"],
      [17, "green"],
    ],
  },
  {
    id: "SE",
    base: [1837.7, 231.85, 64.74],
    tip: [1839.15, 239, 71.85],
    lamp: [1838.7, 235.65, 75.15],
    face: 276,
    heads: [[7, "red"]],
    low: [
      [276, "red"],
      [17, "unknown"],
    ],
  },
  {
    id: "NW",
    base: [1818.05, 251.35, 64.31],
    tip: [1816.85, 245.45, 71.4],
    lamp: [1816.95, 246.8, 74.95],
    face: 96,
    heads: [[5.6, "red", 4]],
    low: [
      [197, "left"],
      [96, "unknown"],
    ],
  },
];

const V = T.Vector3,
  Q = T.Quaternion,
  up = new V(0, 1, 0);
const point = ([e, n, h]) => new V(e, h, -n);
const face = (bearing) =>
  new Q().setFromAxisAngle(up, T.MathUtils.degToRad(180 - bearing));
const local = (p, q, x, y, z) => new V(x, y, z).applyQuaternion(q).add(p);
const steel = 0xb8babe,
  zinc = 0x828a8e,
  dark = 0x202329,
  hood = 0x12161a,
  yellow = 0xffb530;
const cap = new Q().setFromAxisAngle(new V(1, 0, 0), -Math.PI / 2);
const v = (x, y, z) => new V(x, y, z);

export function signals(terrain) {
  const group = new T.Group();
  group.name = "SR 89 signals · October 2022";
  const boxes = [],
    cylinders = [],
    hoods = [],
    lenses = [],
    arrows = [],
    plates = [];
  const box = (center, q, w, h, d, color) =>
    boxes.push([center, q, w, h, d, color]);
  function pipe(a, b, width, color = steel) {
    const q = new Q().setFromUnitVectors(up, b.clone().sub(a).normalize());
    cylinders.push([
      a.clone().lerp(b, 0.5),
      q,
      width,
      a.distanceTo(b) + 0.004,
      width,
      color,
    ]);
  }
  function post(p, start, end, width, color) {
    pipe(p.clone().setY(start), p.clone().setY(end), width, color);
  }
  function plate(p, bearing, w, h, key) {
    const q = face(bearing);
    box(p, q, w, h, 0.054, 0x8c9293);
    const offset = key === 2 ? 0.21 : key === 3 ? 0.19 : 0;
    pipe(
      local(p, q, 0, offset, -0.253),
      local(p, q, 0, offset, -0.02),
      0.076,
      zinc,
    );
    plates.push([local(p, q, 0, 0, 0.033), q, w, h, key]);
  }
  function signalHead(center, bearing, phase, count = 3) {
    const q = face(bearing),
      lensQ = q.clone().multiply(cap);
    const at = (x, y, z) => local(center, q, x, y, z);
    const h = 0.39 * count + 0.21;
    box(at(0, 0, 0), q, 0.666, h, 0.066, yellow);
    box(at(0, 0, 0.04), q, 0.578, h - 0.084, 0.04, dark);
    box(at(0, 0, -0.092), q, 0.407, h - 0.147, 0.189, 0x34393c);
    for (let i = 0; i < count; i++) {
      const y = ((count - 1) * 0.5 - i) * 0.39;
      box(at(0, y, 0.086), q, 0.368, 0.378, 0.082, 0x303438);
      cylinders.push([at(0, y, 0.129), lensQ, 0.344, 0.047, 0.344, hood]);
      cylinders.push([
        at(0, y, 0.156),
        lensQ,
        0.296,
        0.023,
        0.296,
        i === 0 ? 0x381d20 : i === 1 ? 0x352d22 : 0x13262a,
      ]);
      hoods.push([at(0, y, 0.28), lensQ, 0.352, 0.304, 0.352, hood]);
      if (phase === "left" && i === 0)
        arrows.push([at(0, y, 0.175), q, 1, 1, 1, 0xff3025]);
      if (
        (phase === "red" && i === 0) ||
        (phase === "green" && i === count - 1)
      ) {
        lenses.push([
          at(0, y, 0.176),
          lensQ,
          0.28,
          0.016,
          0.28,
          phase === "red" ? 0xff3026 : 0x22ffae,
        ]);
      }
    }
  }

  for (const mast of masts) {
    const {
      id,
      base: [east, north, z],
      heads,
      low,
    } = mast;
    const p = point(mast.base),
      q = face(mast.face);
    const grade = terrain.grade(east, north);
    const footing = grade + 0.285;
    const at = (x, y, d) => local(p, q, x, y, d);
    // The two west posts occupy the island noses. Small pads meet the
    // existing asphalt layer, whose approximate island outlines stop short.
    post(p, grade - 0.19, footing, 1.48, 0xbcb6a8);
    // Short post across the SW cut-through. Visible in the 226° view.
    // The precise base, button and accessible island outline are unresolved.
    if (id === "SW") {
      const h = terrain.grade(1809.65, 233.15);
      const pin = v(1809.65, h, -233.15);
      post(pin, h + 0.12, h + 0.31, 0.32, zinc);
      post(pin, h + 0.25, h + 1.59, 0.096, steel);
      box(pin.clone().add(v(0, 1.19, 0)), face(96), 0.166, 0.26, 0.15, dark);
    }
    if (id === "NW") {
      box(
        v(1816.22, grade + 0.126, -251.8),
        face(195),
        4.95,
        0.214,
        1.4,
        0xb9b4a8,
      );
    }
    post(p, footing - 0.04, footing + 0.1, 0.64, zinc);
    post(p, footing + 0.06, footing + 0.37, 0.446, zinc);
    for (const dx of [-0.182, 0.182])
      for (const dz of [-0.182, 0.182]) {
        post(
          p.clone().add(v(dx, 0, dz)),
          footing + 0.096,
          footing + 0.148,
          0.054,
          steel,
        );
      }
    post(p, footing + 0.34, z + 5.47, 0.342, steel);
    post(p, z + 5.45, z + 9.44, 0.231, steel);
    post(p, z + 9.44, z + 9.51, 0.276, zinc);
    for (const h of [3.06, 4.13, 5.13, 5.54, 9.25])
      post(p, z + h, z + h + 0.058, h < 5.4 ? 0.377 : 0.277, zinc);

    // Interpolate the surveyed arm runs. The lower arm levels out before
    // the tip. Both arms carry their own short mounting flanges.
    function arm(target, light) {
      const end = point(target);
      const start = p.clone().setY(z + (light ? 9.4 : 5.3));
      const len = Math.hypot(end.x - start.x, end.z - start.z);
      const sample = (t) => {
        const u = Math.min(t / (light ? 0.84 : 0.89), 1);
        // Match the broad arch at mid-run with a horizontal tangent near the tip.
        const rise = 1.55 * u - 0.1 * u * u - 0.45 * u * u * u;
        const h = T.MathUtils.lerp(start.y, end.y, rise);
        return start.clone().lerp(end, t).setY(h);
      };
      const width = light ? 0.128 : 0.263;
      pipe(start, sample(0.35 / len), width * 1.48, zinc);
      const segments = light ? 10 : 18;
      for (let k = 0; k < segments; k++) {
        const a = sample(k / segments),
          b = sample((k + 1) / segments);
        pipe(a, b, width * (1 - (0.46 * k) / segments));
      }
      return (run) => sample(run / len);
    }
    const onArm = arm(mast.tip, false);
    arm(mast.lamp, true);
    const lamp = point(mast.lamp);
    const lampQ = new Q().setFromAxisAngle(
      up,
      Math.atan2(p.z - lamp.z, lamp.x - p.x),
    );
    box(lamp, lampQ, 0.855, 0.143, 0.389, zinc);
    box(local(lamp, lampQ, 0, -0.083, 0), lampQ, 0.75, 0.046, 0.34, 0xede8ce);

    for (const [run, phase, count = 3] of heads) {
      const mount = onArm(run);
      const center = local(mount, q, 0, count === 4 ? -0.49 : -0.38, 0.353);
      pipe(mount, local(center, q, 0, 0.38, -0.135), 0.093, zinc);
      signalHead(center, mast.face, phase, count);
    }
    for (let i = 0; i < low.length; i++) {
      const [bearing, phase] = low[i];
      const origin = p.clone().setY(z + 3.6);
      const paired = low[0][0] === low[1][0];
      const center = local(
        origin,
        face(bearing),
        paired ? (i - 0.5) * 0.745 : 0,
        0,
        paired ? 0.417 : 0.652,
      );
      for (const dy of [-0.49, 0.49]) {
        pipe(
          origin.clone().add(v(0, dy, 0)),
          local(center, face(bearing), 0, dy, -0.14),
          0.068,
          zinc,
        );
      }
      signalHead(center, bearing, phase);
    }
    if (id === "NE" || id === "SW") {
      plate(at(0, 5.53, 0.264), mast.face, 1.38, 1.04, id === "SW" ? 0 : 1);
    }
    if (id === "NE")
      plate(local(onArm(13.45), q, 0, -0.21, 0.22), mast.face, 0.83, 1.05, 2);
    if (id === "SE")
      plate(local(onArm(5.52), q, 0, -0.19, 0.24), mast.face, 1.02, 1.08, 3);
    if (id === "NW" || id === "NE") {
      const bearing = 197;
      const front = face(bearing);
      plate(local(p, front, 0, 2.35, 0.241), bearing, 0.58, 0.68, 4);
      if (id === "NW")
        plate(local(p, front, 0, 1.827, 0.238), bearing, 0.58, 0.318, 5);
    }
  }
  const metal = new T.MeshStandardMaterial({
    roughness: 0.67,
    metalness: 0.15,
  });
  const luminous = new T.MeshBasicMaterial();
  function batch(name, geo, items, material = metal) {
    const mesh = new T.InstancedMesh(geo, material, items.length);
    mesh.name = name;
    items.forEach(([pos, q, w, h, d, color], i) => {
      mesh.setMatrixAt(i, new T.Matrix4().compose(pos, q, new V(w, h, d)));
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = material !== luminous;
    group.add(mesh);
  }
  const cyl = new T.CylinderGeometry(0.5, 0.5, 1, 16);
  batch("Masts and brackets", cyl, cylinders);
  batch("Backplates and housings", new T.BoxGeometry(), boxes);
  batch(
    "Visors",
    new T.CylinderGeometry(0.5, 0.5, 1, 18, 1, true, -2.22, 4.44),
    hoods,
    new T.MeshStandardMaterial({ roughness: 0.79, side: T.DoubleSide }),
  );
  batch("Circular aspects", cyl, lenses, luminous);
  const arrow = new T.Shape();
  arrow.moveTo(-0.128, 0);
  for (const [x, y] of [
    [-0.027, 0.101],
    [0.002, 0.071],
    [-0.047, 0.023],
    [0.122, 0.023],
    [0.122, -0.023],
    [-0.047, -0.023],
    [0.002, -0.071],
    [-0.027, -0.101],
  ])
    arrow.lineTo(x, y);
  batch("Red left arrows", new T.ShapeGeometry(arrow), arrows, luminous);
  if (typeof document !== "undefined") group.add(signFaces(plates));
  return group;
}

function signFaces(plates) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 512;
  const g = canvas.getContext("2d");
  const ink = "#181e22",
    white = "#f6f5eb";
  function stroke(width, ...points) {
    g.lineCap = g.lineJoin = "round";
    g.lineWidth = width;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.stroke();
  }
  for (let key = 0; key < 6; key++) {
    g.save();
    g.translate(128 + 256 * (key % 3), 128 + 256 * Math.floor(key / 3));
    g.fillStyle = key < 2 ? "#186a4b" : white;
    g.fillRect(-128, -128, 256, 256);
    g.strokeStyle = g.fillStyle = key < 2 ? white : ink;
    g.lineWidth = 5;
    g.strokeRect(-117, -117, 234, 234);
    g.textAlign = "center";
    g.textBaseline = "middle";
    if (key < 2) {
      const dir = key === 0 ? 1 : -1;
      g.font = "bold 42px Arial,sans-serif";
      for (const [i, label] of ["Olympic", "Valley", "Road"].entries())
        g.fillText(label, -dir * 31, (i - 1) * 59, 153);
      g.scale(dir, 1);
      stroke(12, [49, 0], [99, 0]);
      stroke(12, [80, -30], [102, 0], [80, 30]);
    } else if (key === 2) {
      // Only the U-turn glyph was resolved here.
      g.lineWidth = 21;
      g.beginPath();
      g.arc(0, -23, 57, Math.PI, 2 * Math.PI);
      g.stroke();
      stroke(21, [57, -23], [57, 85]);
      stroke(21, [-57, -23], [-57, 52]);
      stroke(18, [-89, 20], [-57, 57], [-25, 20]);
    } else if (key === 3) {
      for (const x of [-47, 48]) {
        stroke(16, [x + 18, 25], [x + 18, -45], [x - 26, -45]);
        stroke(16, [x - 1, -74], [x - 30, -45], [x - 1, -16]);
      }
      g.font = "bold 42px Arial,sans-serif";
      g.fillText("NO U TURN", 0, 73, 206);
    } else if (key === 4) {
      g.beginPath();
      g.arc(6, -52, 15, 0, Math.PI * 2);
      g.fill();
      stroke(23, [5, -27], [-8, 9]);
      stroke(13, [-44, 61], [-8, 9], [36, 63]);
      stroke(12, [-39, 2], [3, -27], [42, 6]);
      g.strokeStyle = "#d12425";
      g.lineWidth = 16;
      g.beginPath();
      g.arc(0, 0, 84, 0, 2 * Math.PI);
      g.stroke();
      stroke(15, [-57, -57], [57, 57]);
    } else {
      g.font = "bold 56px Arial,sans-serif";
      g.fillText("USE", 26, -46, 122);
      stroke(11, [-28, -46], [-87, -46]);
      stroke(11, [-66, -72], [-89, -46], [-66, -20]);
      g.fillText("CROSSWALK", 0, 43, 205);
    }
    g.restore();
  }
  const xyz = [],
    uv = [],
    indices = [];
  for (const [center, q, w, h, key] of plates) {
    const idx = xyz.length / 3;
    for (const [u, v] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      xyz.push(...local(center, q, (u - 0.5) * w, (v - 0.5) * h, 0).toArray());
      uv.push(
        ((key % 3) + 0.01 + u * 0.98) / 3,
        1 - (Math.floor(key / 3) + 0.99 - v * 0.98) / 2,
      );
    }
    indices.push(idx, idx + 1, idx + 2, idx, idx + 2, idx + 3);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const tex = new T.CanvasTexture(canvas);
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  const signs = new T.Mesh(geo, new T.MeshLambertMaterial({ map: tex }));
  signs.name = "Roadside plates";
  signs.receiveShadow = true;
  return signs;
}
