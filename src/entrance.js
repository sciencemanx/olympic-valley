import * as T from "three";
import { torch } from "./torch.js";

// Reviewed axes and crests from dossiers/streets/entrance.json. Transient
// flags, traffic and changing displays are outside this study.
// The north face follows the restored display in dossiers/streets/torch.md.
// Retain the older southern study and surveyed bow in reviews/entrance-photo.md.
export function entrance(terrain) {
  const group = new T.Group();
  group.name = "Olympic Valley Road entrance";
  const north = tower(terrain, true, 1797.53, 281.78, 64.1, 84.26, 29.82);
  const fixture = torch();
  north.add(fixture);
  group.userData.flame = fixture.userData.flame;
  group.add(
    north,
    tower(terrain, false, 1774.2, 207.05, 64.76, 84.95, -70.01 + 180),
  );
  return group;
}

const V = T.Vector3,
  ivory = 0xf4f3ea,
  edge = 0xcdcfc7;
const yAxis = new V(0, 1, 0);
function tower(terrain, north, e, n, base, crest, axis) {
  const root = new T.Group();
  root.name = north ? "North emblem tower" : "South sports tower";
  root.rotation.y = T.MathUtils.degToRad(axis);
  root.position.set(e, base, -n);
  const c = Math.cos(root.rotation.y),
    s = Math.sin(root.rotation.y);
  const floor = (x, z) =>
    terrain.grade(e + x * c + z * s, n + x * s - z * c) - base;
  const batches = new Map();
  function part(shape, x, y, z, w, h, d, color, angle = 0) {
    if (!batches.has(shape)) batches.set(shape, []);
    const q =
      typeof angle === "number"
        ? new T.Quaternion().setFromAxisAngle(yAxis, angle)
        : angle;
    batches
      .get(shape)
      .push([
        new T.Matrix4().compose(new V(x, y, z), q, new V(w, h, d)),
        new T.Color(color),
      ]);
  }
  const block = (...args) => part("frame", ...args);
  function strut(p, q, w, color = ivory) {
    const from = new V(...p),
      to = new V(...q);
    const m = from.clone().lerp(to, 0.5);
    const rot = new T.Quaternion().setFromUnitVectors(
      yAxis,
      to.clone().sub(from).normalize(),
    );
    block(m.x, m.y, m.z, w, to.distanceTo(from), w, color, rot);
  }

  // A reverse bow in plan. Fit to the repeated narrow horizontal returns,
  // keeping the original center, axis, and the independent crest height.
  const top = north ? 16.24 : 16.06,
    step = north ? 1.825 : 1.84;
  const bow = (x) => (north ? -0.69 : -0.61) + 0.087 * x * x;
  const posts = [-3.26, -1.69, 0, 1.69, 3.26];
  const low = top - 8 * step;
  for (const x of posts) {
    const z = bow(x);
    block(x, (top + low) / 2, z, 0.116, top - low + 0.07, 0.15, ivory);
    block(x, low + 0.031, z, 0.215, 0.112, 0.253, edge);
  }
  const atlas = faces(root, north ? 8 : 7);
  for (let i = 0; i < 4; i++) {
    const a = posts[i],
      b = posts[i + 1],
      x = (a + b) / 2,
      z = (bow(a) + bow(b)) / 2;
    const angle = -Math.atan2(bow(b) - bow(a), b - a),
      pitch = Math.hypot(b - a, bow(b) - bow(a));
    const at = (u, h, d = 0) => [
      x + u * Math.cos(angle) + d * Math.sin(angle),
      h,
      z - u * Math.sin(angle) + d * Math.cos(angle),
    ];
    for (let r = 0; r <= 8; r++) {
      const y = top - step * r;
      block(x, y, z, pitch, 0.093, 0.129, ivory, angle);
      if (north ? r >= 7 : ![0, 1, 3].includes(r)) continue;
      const id = 4 * r + i;
      const silhouette = north ? badges[id] : "square";
      const w = !north ? 1.12 : silhouette === "disc" ? 1.09 : 0.94;
      const h = !north ? 1.12 : silhouette === "disc" ? 1.09 : 1.13;
      const cy = y - step / 2;
      // Four diagonal corner ties suspend each panel in the open bays.
      for (const du of [-1, 1])
        for (const dv of [-1, 1]) {
          strut(
            at((du * pitch) / 2, cy + (dv * step) / 2),
            at(du * w * 0.3, cy + dv * h * 0.3, 0.016),
            0.039,
          );
        }
      const p = at(0, cy, 0.065);
      const mount =
        silhouette === "disc"
          ? new T.Quaternion().setFromEuler(
              new T.Euler(Math.PI / 2, angle, 0, "YXZ"),
            )
          : angle;
      if (silhouette === "disc") part("disc", ...p, w, 0.072, h, edge, mount);
      else if (silhouette === "shield")
        part("shield", ...p, w, h, 0.072, edge, mount);
      else block(...p, w, h, 0.072, edge, angle);
      atlas.paint(at(0, cy, 0.114), angle, w, h, i, r, 1, silhouette, (g) =>
        north ? emblem(g, id) : pictogram(g, id),
      );
    }
  }

  // Two thin bearing posts, a wider crest, and open air over the middle bays.
  const radius = 1.145,
    tube = 0.053,
    high = crest - base - radius - tube;
  const front = north ? 0.22 : 0.32;
  for (const [x, drop, color] of [
    [-3.16, 0, 0x199cdc],
    [0, 0, 0x282729],
    [3.16, 0, 0xe14148],
    [-1.58, 1.38, 0xf5b63d],
    [1.58, 1.38, 0x18965e],
  ]) {
    part("crest", x, high - drop, front + (drop ? 0.094 : 0), 1, 1, 1, color);
    if (Math.abs(x) > 3)
      strut(
        [Math.sign(x) * 3.26, top, bow(3.26)],
        [x, high - radius, front],
        0.087,
      );
  }

  if (!north) {
    // A translucent mesh-like lower screen, with a small motif over its rails.
    // The fine inscription in the screen is unresolved.
    const screenTop = top - 6 * step;
    const glass = new T.Mesh(
      new T.PlaneGeometry(6.47, screenTop - low),
      new T.MeshStandardMaterial({
        color: 0xc2c5c3,
        transparent: true,
        opacity: 0.52,
        roughness: 0.58,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    glass.position.set(0, (screenTop + low) / 2, 0.539);
    glass.name = "Lower screen";
    root.add(glass);
    for (let j = 0; j <= 3; j++)
      block(
        0,
        low + ((screenTop - low) * j) / 3,
        0.49,
        6.55,
        0.056,
        0.091,
        edge,
      );
    for (const x of [-3.23, 3.23])
      block(
        x,
        (screenTop + low) / 2,
        0.38,
        0.086,
        screenTop - low,
        0.34,
        ivory,
      );
    for (const [x, h] of [
      [-0.61, 0],
      [0, 0],
      [0.61, 0],
      [-0.305, -0.27],
      [0.305, -0.27],
    ])
      part(
        "crest",
        x,
        screenTop - 0.55 + h,
        0.575,
        0.207,
        0.207,
        0.207,
        0x785539,
      );
    const y = top - step * 5.5;
    block(0, y, 0.515, 6.61, step, 0.32, edge);
    atlas.paint(
      [0, y, 0.688],
      0,
      6.36,
      step - 0.23,
      0,
      5,
      4,
      "square",
      wordmark,
    );
  }
  const foundation = terrace(north, low, floor, part);
  atlas.paint(
    [0, low - 0.33, foundation],
    0,
    10.12,
    0.69,
    0,
    north ? 7 : 6,
    4,
    "square",
    (g) => {
      const inscription = north
        ? "HOME OF THE 1960 WINTER OLYMPICS"
        : "INTERNATIONAL MOUNTAIN RESORT";
      g.fillStyle = north ? "#112440" : "#855643";
      g.fillRect(-384, -96, 768, 192);
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.font = "bold 44px Georgia, serif";
      g.scale(1, 2.47);
      g.fillStyle = north ? "#061223" : "#39281f";
      g.fillText(inscription, 2, 4, 697);
      g.fillStyle = "#e6dfd0";
      g.fillText(inscription, 0, 1, 697);
    },
  );
  atlas.finish();
  const shield = new T.Shape();
  outline.shield.forEach(([x, y], i) =>
    i ? shield.lineTo(x, y) : shield.moveTo(x, y),
  );
  const shapes = {
    frame: new T.BoxGeometry(),
    crest: new T.TorusGeometry(radius, tube, 8, 64),
    shield: new T.ExtrudeGeometry(shield, {
      depth: 1,
      bevelEnabled: false,
    }).translate(0, 0, -0.5),
    disc: new T.CylinderGeometry(0.5, 0.5, 1, 32),
    stone: new T.DodecahedronGeometry(0.59, 0),
  };
  const material = new T.MeshStandardMaterial({ roughness: 0.75 });
  for (const [key, items] of batches) {
    const mesh = new T.InstancedMesh(shapes[key], material, items.length);
    items.forEach(([matrix, col], i) => {
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, col);
    });
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.name = key;
    root.add(mesh);
  }
  return root;
}

// Stepped fieldstone planter, shelving towards the highway. The low return
// cloud resolves the front rim to about half a metre, not individual stones.
function terrace(north, low, floor, part) {
  const block = (...p) => part("frame", ...p);
  let seed = north ? 83 : 113;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const colors = [0xb39982, 0x9c816b, 0x938778, 0xc2ad96, 0x80715f, 0x716a62];
  function course(x0, x1, top, front, bottom) {
    const rows = Math.ceil((top - bottom) / 0.236);
    for (let j = 0; j < rows; j++) {
      const h = (top - bottom) / rows;
      for (let x = x0; x < x1;) {
        let w = 0.25 + rnd() * 0.37;
        if (x + w > x1 - 0.21) w = x1 - x;
        const u = x + w / 2;
        part(
          "stone",
          u,
          top - h * (j + 0.5),
          front(u),
          w * 1.08,
          h * (1.04 + rnd() * 0.15),
          0.39 + rnd() * 0.13,
          colors[Math.floor(rnd() * colors.length)],
          new T.Quaternion().setFromEuler(
            new T.Euler(rnd() * 0.4, rnd() - 0.5, (rnd() - 0.5) * 0.34),
          ),
        );
        x += w;
      }
    }
  }
  const face = 1.61,
    cap = low - 0.69;
  const toe = Math.min(
    -0.6,
    ...[-6, -3, 0, 3, 6].map((x) => floor(x, -1) - 0.15),
  );
  block(0, (toe + cap) / 2, 0.035, 11.36, cap - toe, 3.05, 0x655542);
  block(0, low - 0.33, 0.155, 10.26, 0.7, 2.87, north ? 0x112440 : 0x805240);
  course(-5.72, 5.72, cap, () => face, 0);
  course(-5.72, 5.72, cap, () => -1.5, toe);
  const width = 7.76;
  const lip = (x) => (north ? 5.55 : 6.05) - 0.045 * x * x;
  for (let i = -24; i < 24; i++) {
    const w = width / 24,
      x = (i + 0.5) * w,
      d = lip(x);
    const h = Math.min(-0.31, floor(x, d) - 0.09);
    block(x, (h + 0.392) / 2, d / 2, w + 0.002, 0.392 - h, d, 0x67664b);
  }
  course(-width, width, 0.486, lip, -0.56);
  // Low planting within the curb and clumps flanking the sign.
  for (let i = 0; i < 93; i++) {
    const x = (rnd() * 2 - 1) * 7.47,
      z = 1.92 + rnd() * (lip(x) - 2.3);
    const h =
      0.16 +
      rnd() * 0.23 +
      T.MathUtils.smoothstep(Math.abs(x), 4.4, 6.4) * rnd() * 1.6;
    part(
      "stone",
      x,
      0.33 + h * 0.31,
      z,
      0.58 + rnd() * 0.43,
      h,
      0.61 + rnd() * 0.53,
      [0x777343, 0x9a9555, 0x62613b, 0x5c672f][i % 4],
      rnd() * 3,
    );
  }
  // Pole silhouettes are visible at the sides. Omit transient fabric.
  for (const side of [-1, 1]) {
    const x = side * 6.54;
    const foot = floor(x, 0.43) - 0.11;
    block(x, (15.5 + foot) / 2, 0.43, 0.106, 15.5 - foot, 0.106, edge);
    part("stone", x, 15.55, 0.43, 0.163, 0.166, 0.163, 0xc19857);
  }
  return 1.608;
}

const outline = {
  square: [
    [-0.5, -0.5],
    [0.5, -0.5],
    [0.5, 0.5],
    [-0.5, 0.5],
  ],
  shield: [
    [0, -0.5],
    [0.36, -0.39],
    [0.5, -0.25],
    [0.5, 0.5],
    [-0.5, 0.5],
    [-0.5, -0.25],
    [-0.36, -0.39],
  ],
  disc: Array.from({ length: 32 }, (_, k) => [
    Math.cos((k * Math.PI) / 16) * 0.5,
    Math.sin((k * Math.PI) / 16) * 0.5,
  ]),
};
// One atlas per tower. Silhouettes are cut into the geometry, keeping the
// gaps around discs and shields open from the rear as well as the front.
function faces(root, rows) {
  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = rows * 192;
  const g = canvas.getContext("2d"),
    vertices = [],
    uv = [],
    idx = [];
  function paint([x, y, z], angle, w, h, col, row, span, shape, draw) {
    const start = vertices.length / 3;
    for (const [i, j] of outline[shape]) {
      vertices.push(
        x + Math.cos(angle) * w * i,
        y + j * h,
        z - Math.sin(angle) * w * i,
      );
      uv.push(
        (col + span / 2 + i * (span - 0.04)) / 4,
        1 - (row + 0.5 - j * 0.96) / rows,
      );
    }
    for (let i = 2; i < outline[shape].length; i++)
      idx.push(start, start + i - 1, start + i);
    g.save();
    g.translate(col * 192, row * 192);
    g.beginPath();
    g.rect(0, 0, 192 * span, 192);
    g.clip();
    g.translate(span * 96, 96);
    g.fillStyle = "#faf7eb";
    g.fillRect(-span * 96, -96, span * 192, 192);
    draw(g);
    g.restore();
  }
  function finish() {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const map = new T.CanvasTexture(canvas);
    map.colorSpace = T.SRGBColorSpace;
    map.anisotropy = 4;
    const mesh = new T.Mesh(
      geo,
      new T.MeshStandardMaterial({ map, roughness: 0.78 }),
    );
    mesh.name = "Street-facing lettering and emblems";
    mesh.receiveShadow = true;
    root.add(mesh);
  }
  return { paint, finish };
}

function disc(g, x, y, r, shade) {
  g.fillStyle = shade;
  g.beginPath();
  g.arc(x, y, r, 0, 2 * Math.PI);
  g.fill();
}
function line(g, tint, width, ...points) {
  g.strokeStyle = tint;
  g.lineWidth = width;
  g.lineJoin = g.lineCap = "round";
  g.beginPath();
  for (const [x, y] of points) g.lineTo(x, y);
  g.stroke();
}

function wordmark(g) {
  g.fillStyle = "#292741";
  g.fillRect(-384, -96, 768, 192);
  const orange = "#ef8754",
    cream = "#eee6da";
  disc(g, -319, 0, 42, orange);
  disc(g, -326, 6, 32, "#292741");
  line(g, cream, 8, [-357, 6], [-347, 24], [-325, 37], [-314, 37]);
  line(g, orange, 11, [-342, -3], [-326, -17], [-297, -17], [-284, -5]);
  g.font = "bold 92px Arial, sans-serif";
  g.textBaseline = "middle";
  g.fillStyle = orange;
  g.fillText("PALISADES", -259, 5, 352);
  g.strokeStyle = cream;
  g.lineWidth = 3;
  g.strokeText("TAHOE", 96, 5, 245);
}

// Broad colours and forms only. The bottom row follows the new Apple
// close-up. Upper placement and heraldic details are estimates.
const badges = [
  "disc",
  "shield",
  "disc",
  "disc",
  "square",
  "square",
  "shield",
  "shield",
  "shield",
  "disc",
  "shield",
  "disc",
  "shield",
  "square",
  "square",
  "shield",
  "square",
  "disc",
  "disc",
  "shield",
  "disc",
  "shield",
  "disc",
  "shield",
  "shield",
  "shield",
  "disc",
  "disc",
];

function emblem(g, id) {
  const cream = "#faf5df",
    red = "#cb3d36",
    green = "#34785e",
    blue = "#3671ae",
    ochre = "#c69b43",
    ink = "#393e48";
  function rays(count, fill, l) {
    for (let k = 0; k < count; k++) {
      g.rotate((2 * Math.PI) / count);
      line(g, fill, 7, [0, -23], [0, -l]);
    }
  }
  function eagle(fill) {
    for (const sign of [-1, 1]) {
      g.save();
      g.scale(sign, 1);
      for (let j = 0; j < 5; j++)
        line(g, fill, 9, [4, 0], [44, -37 + j * 8], [65 - j * 5, -42 + 18 * j]);
      line(g, fill, 9, [0, -19], [13, -53], [28, -47]);
      line(g, fill, 10, [0, 12], [30, 52], [12, 45]);
      g.restore();
    }
    disc(g, 0, 2, 19, ochre);
  }
  switch (id) {
    case 0:
      disc(g, 0, 0, 79, ochre);
      disc(g, 0, 0, 68, cream);
      disc(g, 0, -5, 48, blue);
      disc(g, 0, -25, 9, ochre);
      line(g, ochre, 10, [-15, 25], [0, -10], [15, 25]);
      line(g, red, 15, [-41, 52], [0, 61], [41, 52]);
      break;
    case 1:
      g.fillStyle = red;
      g.fillRect(-96, -96, 192, 46);
      g.fillRect(-96, 50, 192, 46);
      line(g, green, 8, [0, -28], [0, 37]);
      for (let y = -22; y <= 20; y += 12)
        line(g, green, 12, [y * -0.5 - 20, y], [y * 0.5 + 20, y]);
      break;
    case 2:
    case 17:
      disc(g, 0, 0, 96, id === 2 ? ochre : blue);
      rays(12, cream, 49);
      disc(g, 0, 0, 25, cream);
      break;
    case 3:
      line(g, ink, 8, [-38, -28], [-30, -5], [0, -24], [23, -3], [34, -34]);
      line(g, ink, 9, [-23, 15], [0, 23], [23, 15]);
      break;
    case 4:
      disc(g, 0, 0, 66, ochre);
      disc(g, 0, 0, 58, blue);
      disc(g, 0, 0, 50, cream);
      line(g, red, 19, [-34, -22], [34, -22]);
      line(g, green, 19, [-34, 22], [34, 22]);
      break;
    case 7:
    case 8:
    case 9:
    case 10:
    case 11:
    case 12:
    case 22: {
      const palette = {
        7: [ochre, cream, red],
        8: [red, cream, red],
        9: [blue, cream, red],
        10: [green, cream, red],
        11: [cream, blue, cream],
        12: [red, cream, blue],
        22: [blue, ochre, blue],
      };
      const colors = palette[id];
      for (let i = 0; i < 3; i++) {
        g.fillStyle = colors[i];
        if (id === 9 || id === 10) g.fillRect(-96 + i * 64, -96, 64, 192);
        else g.fillRect(-96, -96 + i * 64, 192, 64);
      }
      if (id === 11) line(g, blue, 28, [-29, -93], [-29, 93]);
      if (id === 22) line(g, ochre, 26, [-24, -96], [-24, 96]);
      break;
    }
    case 6:
    case 24:
    case 21:
      g.fillStyle = id === 24 ? cream : red;
      g.fillRect(-96, -96, 192, 192);
      eagle(id === 24 ? ink : cream);
      break;
    case 25:
      g.fillStyle = red;
      g.fillRect(-96, -96, 192, 192);
      g.fillStyle = cream;
      g.fillRect(-68, -27, 136, 43);
      g.fillRect(-23, -68, 46, 123);
      break;
    case 15:
      g.fillStyle = red;
      g.fillRect(-58, -44, 116, 100);
      line(g, ochre, 15, [-39, -60], [41, -60]);
      line(g, cream, 13, [-17, 28], [15, 20], [7, -26], [-12, -15]);
      break;
    case 20:
      disc(g, 0, 0, 43, red);
      g.fillStyle = blue;
      g.beginPath();
      g.arc(0, 0, 43, 0, Math.PI);
      g.fill();
      disc(g, -21, 0, 21, red);
      disc(g, 21, 0, 21, blue);
      break;
    case 26:
      disc(g, 0, 0, 91, red);
      disc(g, -9, 0, 52, cream);
      disc(g, 5, -4, 45, red);
      g.fillStyle = cream;
      g.beginPath();
      for (let i = 0; i < 10; i++) {
        const theta = (i * Math.PI) / 5,
          r = i % 2 === 0 ? 16 : 7;
        g.lineTo(42 + r * Math.cos(theta), r * Math.sin(theta));
      }
      g.fill();
      break;
    case 27:
      disc(g, 0, 0, 88, cream);
      disc(g, 0, 0, 80, ochre);
      disc(g, 0, 0, 66, red);
      disc(g, 0, -3, 48, blue);
      g.strokeStyle = ochre;
      g.lineWidth = 13;
      g.beginPath();
      g.arc(0, -6, 36, -1.2, 2.5);
      g.stroke();
      line(g, ochre, 10, [28, 33], [-17, -11]);
      line(g, ochre, 15, [-29, 0], [-7, -22]);
      for (const side of [-1, 1]) {
        for (let j = 0; j < 4; j++)
          line(g, red, 6, [side * 55, -39 + j * 21], [side * 73, -28 + j * 21]);
      }
      disc(g, 0, -72, 10, red);
      break;
    default: {
      const palette = {
        5: green,
        13: blue,
        14: green,
        16: red,
        18: ink,
        19: ochre,
        23: ink,
      };
      const tone = palette[id];
      for (const side of [-1, 1]) {
        line(
          g,
          tone,
          7,
          [side * 17, -45],
          [side * 46, -28],
          [side * 56, 10],
          [side * 36, 50],
        );
        if (id === 5 || id === 16)
          for (let i = 0; i < 4; i++)
            disc(g, side * (48 + i * 2), i * 13 - 25, 11, tone);
      }
      disc(g, 0, -53, 12, ochre);
      if (id !== 14) line(g, tone, 12, [-22, 8], [0, -22], [25, 8]);
      line(g, id === 5 ? red : ochre, 8, [-46, 54], [0, 65], [46, 54]);
    }
  }
}

// Each square is individually drawn from the road-facing subject in its bay.
// Exact poses, lettering and colors remain approximate.
function pictogram(g, id) {
  const paper = "#f3f2df",
    blue = "#244d9b";
  const stroke = (w, ...pts) => line(g, paper, w, ...pts);
  const dot = (x, y, r) => disc(g, x, y, r, paper);
  g.fillStyle = blue;
  g.fillRect(-96, -96, 192, 192);
  switch (id) {
    case 0:
    case 3:
    case 6:
      if (id === 3) {
        g.scale(-1, 1);
        g.rotate(0.32);
      }
      if (id === 6) g.rotate(-0.36);
      dot(28, -52, 12);
      stroke(18, [11, -35], [-22, -10], [13, 12], [-6, 38]);
      stroke(10, [-40, -49], [8, -28], [46, -8]);
      stroke(8, [-61, 14], [42, 61], [58, 54]);
      stroke(4, [46, -8], [15, 32]);
      break;
    case 1:
      stroke(5, [-61, -37], [55, -68]);
      stroke(8, [0, -52], [-18, -15], [18, -15], [0, -52]);
      g.fillStyle = paper;
      g.fillRect(-58, -8, 116, 58);
      g.fillStyle = blue;
      for (let i = 0; i < 5; i++) g.fillRect(-48 + i * 20, 2, 14, 28);
      break;
    case 2:
      dot(0, 0, 64);
      line(g, blue, 8, [-19, -46], [-19, 42]);
      for (let i = -1; i <= 1; i++)
        line(g, blue, 5, [-19 + i * 9, -41], [-19 + i * 9, -13], [-19, -4]);
      line(g, blue, 10, [17, 41], [17, -39], [10, 1], [18, 0]);
      break;
    case 4:
      for (let j = 0; j < 6; j++) {
        g.rotate(Math.PI / 3);
        stroke(7, [0, 0], [0, -63]);
        stroke(6, [-17, -51], [0, -35], [17, -51]);
      }
      break;
    case 5:
      stroke(11, [-56, -32], [-56, 42], [-56, 21], [56, 21], [56, 42]);
      dot(-34, -10, 10);
      g.fillStyle = paper;
      g.fillRect(-18, -18, 74, 24);
      break;
    case 7:
      g.fillStyle = paper;
      g.fillRect(-47, -11, 94, 68);
      g.strokeStyle = paper;
      g.lineWidth = 7;
      g.beginPath();
      g.arc(0, -10, 25, Math.PI, 2 * Math.PI);
      g.stroke();
      break;
    case 12:
      for (const x of [-27, 24]) {
        const h = x < 0 ? 12 : 0;
        dot(x + 11, -45 + h, 10);
        stroke(12, [x + 8, -27 + h], [x - 5, 7], [x - 24, 51]);
        stroke(11, [x - 5, 7], [x + 17, 48]);
        stroke(8, [x + 2, -21 + h], [x + 24, -4]);
        stroke(5, [x + 26, -17], [x + 20, 54]);
      }
      break;
    case 13:
      dot(4, -46, 12);
      stroke(19, [5, -26], [4, 3]);
      stroke(13, [-18, 53], [4, 0], [33, 51]);
      stroke(10, [15, -18], [-26, -45]);
      stroke(5, [-26, -45], [-57, 0], [-42, 4]);
      break;
    case 14:
      for (const x of [-43, 43]) {
        g.beginPath();
        g.arc(x, 17, 30, 0, Math.PI * 2);
        g.lineWidth = 7;
        g.strokeStyle = paper;
        g.stroke();
      }
      stroke(7, [-43, 17], [-18, -19], [1, 17], [-43, 17]);
      stroke(7, [-18, -19], [26, -19], [1, 17]);
      stroke(7, [43, 17], [19, -42], [42, -42]);
      stroke(8, [-38, -27], [-15, -27]);
      break;
    case 15:
      dot(34, -13, 13);
      stroke(17, [-44, -29], [-14, -40], [5, -6], [-21, 11]);
      stroke(8, [-56, 21], [-29, 11], [-2, 21], [25, 11], [54, 21]);
      break;
  }
}
