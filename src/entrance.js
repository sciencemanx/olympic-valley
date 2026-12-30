import * as T from "three";

// Surveyed crest heights and frame axes from dossiers/streets/entrance.json.
// An axis is undirected. Orient the decorated local +Z face toward the highway.
// The individual badges and figures are illustrative. Their designs, member
// sections, sign proportions and the unobserved backs are estimates.
export function entrance(terrain) {
  const group = new T.Group();
  group.name = "Olympic Valley Road entrance";
  group.add(
    tower(terrain, true, 1797.53, 281.78, 64.1, 84.26, 29.82),
    tower(terrain, false, 1774.2, 207.05, 64.76, 84.95, -70.01 + 180),
  );
  return group;
}

function tower(terrain, north, e, n, base, crest, axis) {
  const root = new T.Group();
  root.name = north ? "North emblem tower" : "South sports tower";
  root.rotation.y = T.MathUtils.degToRad(axis);
  root.position.set(e, base, -n);

  // Batch stonework, structural members and sign trays by primitive.
  const boxes = [],
    rings = [],
    material = new T.MeshStandardMaterial({
      roughness: 0.77,
    });
  function batch(shape, records) {
    const mesh = new T.InstancedMesh(shape, material, records.length);
    records.forEach(([x, y, z, w, h, d, color], i) => {
      mesh.setMatrixAt(
        i,
        new T.Matrix4().makeScale(w, h, d).setPosition(x, y, z),
      );
      mesh.setColorAt(i, new T.Color(color));
    });
    mesh.castShadow = mesh.receiveShadow = true;
    root.add(mesh);
  }
  const stone = [0x918171, 0xc7b49d, 0xa39380, 0x847e74, 0xb2a192];
  const white = 0xf3f2e7,
    edge = 0xc8c7bd;
  const a = root.rotation.y,
    c = Math.cos(a),
    s = Math.sin(a);
  const low = Math.min(
    ...[-4.5, 0, 4.5].flatMap((x) =>
      [-1, 1].map(
        (z) => terrain.grade(e + x * c + z * s, n + x * s - z * c) - base,
      ),
    ),
  );
  const courses = Math.max(5, Math.ceil((1.38 - low) / 0.31) + 1);
  boxes.push([
    0,
    1.38 - courses * 0.155,
    0,
    8.82,
    courses * 0.31,
    1.85,
    0x736d62,
  ]);
  for (let j = 0; j < courses; j++) {
    let x = -4.45;
    for (let i = 0; x < 4.45; i++) {
      const k = (j * 7 + i * 13 + i * j) % 5;
      let size = 0.63 + k * 0.142;
      if (x + size > 4.08) size = 4.45 - x;
      boxes.push([
        x + size / 2,
        1.225 - j * 0.31,
        0,
        size - 0.018,
        0.295,
        1.89 + k * 0.03,
        stone[k],
      ]);
      x += size;
    }
  }
  boxes.push([0, 1.47, 0, 9.04, 0.18, 2.08, 0xc9c1ac]);

  const top = crest - base - 3.91,
    step = (top - 1.88) / 7;
  for (let i = -2; i <= 2; i++) {
    const outer = Math.abs(i) === 2;
    boxes.push([
      i * 2.08,
      (top + 1.55) / 2,
      0,
      outer ? 0.22 : 0.135,
      top - 1.55,
      outer ? 0.46 : 0.32,
      white,
    ]);
    boxes.push([i * 2.08, 1.665, 0, 0.38, 0.21, 0.61, edge]);
  }
  for (let row = 0; row <= 7; row++) {
    boxes.push([
      0,
      top - row * step,
      0,
      8.52,
      row === 0 || row === 7 ? 0.18 : 0.125,
      0.35,
      white,
    ]);
  }
  // Ring crest. Stagger the planes slightly for the crossings.
  const Y = crest - base - 1.3;
  for (const [x, offset, color] of [
    [-2.78, 0, 0x009ade],
    [0, 0, 0x202129],
    [2.78, 0, 0xf43541],
    [-1.39, 1.2, 0xffc113],
    [1.39, 1.2, 0x16ae62],
  ]) {
    rings.push([x, Y - offset, offset ? 0.075 : -0.075, 1, 1, 1, color]);
    boxes.push([
      x,
      (top + Y - offset - 1.21) / 2,
      offset ? 0.075 : -0.075,
      0.09,
      Y - offset - 1.21 - top,
      0.1,
      edge,
    ]);
  }

  const canvas = document.createElement("canvas");
  canvas.width = 768;
  canvas.height = 1344;
  const ctx = canvas.getContext("2d");
  const vertices = [],
    uv = [];
  function plaque(col, row, span, w, h, fill, paint) {
    const x = (col + span / 2 - 2) * 2.08,
      y = top - (row + 0.5) * step;
    if (span === 1) boxes.push([x, y, 0.02, 0.08, step, 0.1, edge]);
    boxes.push([x, y, 0.13, w + 0.052, h + 0.052, 0.18, edge]);
    // Separate opaque quads leave daylight between panels and rails.
    for (const [i, j] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 0],
      [1, 1],
      [0, 1],
    ]) {
      vertices.push(x + (i - 0.5) * w, y + (j - 0.5) * h, 0.226);
      uv.push(
        (col + 0.02 + i * (span - 0.04)) / 4,
        1 - (row + 0.98 - j * 0.96) / 7,
      );
    }
    ctx.save();
    ctx.translate(col * 192, row * 192);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, span * 192, 192);
    ctx.translate(span * 96, 96);
    paint(ctx);
    ctx.restore();
  }
  for (let row = 0; row < (north ? 7 : 5); row++) {
    if (!north && ![0, 1, 3].includes(row)) continue;
    for (let col = 0; col < 4; col++) {
      const id = row * 4 + col;
      if (north)
        plaque(col, row, 1, 1.53, 1.53, "#f6f3de", (g) => emblem(g, id));
      else plaque(col, row, 1, 1.73, 1.73, "#1168a5", (g) => sport(g, id));
    }
  }
  if (north) {
    // A low blue fascia on the masonry. Lettering remains unresolved.
    boxes.push(
      [0, 1.02, 1.048, 6.75, 0.89, 0.1, edge],
      [0, 1.02, 1.11, 6.63, 0.78, 0.05, 0x135693],
    );
  } else {
    plaque(0, 5, 4, 8.18, step - 0.15, "#252c32", (g) => {
      g.fillStyle = "#faf8ec";
      g.font = "bold 82px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("PALISADES TAHOE", 0, 4, 676);
    });
    boxes.push([0, top - 6.5 * step, 0.138, 8.17, step - 0.17, 0.19, 0x838689]);
  }
  batch(new T.BoxGeometry(), boxes);
  batch(new T.TorusGeometry(1.21, 0.09, 8, 48), rings);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(vertices, 3));
  geometry.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  geometry.computeVertexNormals();
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  const signs = new T.Mesh(
    geometry,
    new T.MeshStandardMaterial({ map, roughness: 0.84 }),
  );
  signs.receiveShadow = true;
  root.add(signs);
  return root;
}

function disc(g, x, y, r, color) {
  g.fillStyle = color;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

function emblem(g, id) {
  const colors = [
    "#be4032",
    "#368093",
    "#e2aa31",
    "#203d60",
    "#7c8642",
    "#82828e",
    "#9a5b41",
  ];
  const shade = colors[id % 7];
  disc(g, 0, 0, 83, shade);
  disc(g, 0, 0, 74, "#fbf4d6");
  disc(g, 0, 0, 66, colors[(id * 3 + 1) % 7]);
  g.rotate(id * 0.35);
  const blades = 4 + (id % 6);
  for (let i = 0; i < blades; i++) {
    g.rotate((2 * Math.PI) / blades);
    g.fillStyle = "#fff8de";
    g.beginPath();
    g.moveTo(-12, 0);
    g.lineTo(0, -60);
    g.lineTo(12, 0);
    g.fill();
  }
  disc(g, 0, 0, 20, shade);
}

function sport(g, id) {
  if (id % 2 === 1) g.scale(-1, 1);
  g.rotate(((id % 4) - 1.5) * 0.17);
  const ink = "#fcf9e8";
  const lean = (id % 3) * 11;
  disc(g, 17 + lean, -48, 13, ink);
  g.strokeStyle = ink;
  g.lineCap = g.lineJoin = "round";
  function line(width, ...points) {
    g.lineWidth = width;
    g.beginPath();
    for (const [x, y] of points) g.lineTo(x, y);
    g.stroke();
  }
  line(18, [6 + lean, -26], [-21, 10]);
  line(13, [-21, 10], [16, 22], [-7, 49], [-51, 46 - lean]);
  line(10, [-46, -27 + lean], [6 + lean, -26], [21, 0], [53, -19 + lean]);
  line(5, [-71, 58], [59, 58], [72, 48]);
  line(4, [53, -19 + lean], [-15, 54]);
}
