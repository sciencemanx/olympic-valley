import * as T from "three";

// Crown, bark and branching are illustrative. Each instance retains its
// measured base and height. Unit tree coordinates run from ground to leader.
const turn = 2 * Math.PI;
function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Four procedural arrangements of short shoots along a central branch.
// Shared by both near and middle-distance geometry.
function sprays() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 320;
  const g = canvas.getContext("2d");
  const rand = sequence(357);
  g.lineCap = "round";
  function twig(x, y, dx, dy, width, brightness) {
    const tone = Math.floor(Math.min(255, brightness));
    g.strokeStyle = "rgb(" + tone + "," + tone + "," + tone + ")";
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx, y + dy);
    g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const left = 256 * i;
    g.save();
    g.beginPath();
    g.rect(left + 3, 3, 250, 250);
    g.clip();
    twig(left + 3, 128, 245, 0, 4, 133);
    for (let j = 0; j < 42; j++) {
      const u = (j + 0.45) / 42;
      const x = left + 3 + 230 * u;
      const side = j % 2 === 0 ? -1 : 1;
      const w =
        side *
        (0.56 + 0.44 * rand()) *
        (0.56 + 0.44 * Math.sin(Math.PI * u)) *
        98 *
        (1 - 0.78 * u);
      const h = (21 + 51 * rand()) * (1 - 0.81 * u);
      const tone = 140 + 49 * u + rand() * 34;
      twig(x, 128, h, w, 5, tone);
      for (let k = 0; k < 22; k++) {
        const f = k / 23;
        const reach = (0.54 + 0.46 * rand()) * (1 - 0.45 * f);
        const vx = reach * (h * 0.41 + (k % 2 ? 1 : -1) * w * 0.32);
        const vy = reach * (w * 0.4 - (k % 2 ? 1 : -1) * h * 0.32);
        twig(
          x + f * h,
          128 + f * w,
          vx,
          vy,
          3 + 3 * rand(),
          tone + 30 * f + 24 * rand(),
        );
      }
    }
    twig(left + 221, 128, 27, 0, 6, 234);
    g.restore();
  }
  // White swatch for the solid stem and distant crown.
  g.fillStyle = "white";
  g.fillRect(494, 282, 36, 36);
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}

function shape(variant, lod) {
  const rand = sequence(10987 + variant * 671);
  const xyz = [],
    rgb = [],
    uv = [],
    normals = [];
  const v = (angle, r, y) => [Math.cos(angle) * r, y, Math.sin(angle) * r];
  const white = [0.5, 0.9375];
  const atlas = (u, h, i = variant) => [(u + i) / 4, h * 0.8];
  function point(p, texture, brightness, normal, wood = false) {
    xyz.push(...p);
    uv.push(...texture);
    if (wood) rgb.push(brightness * 1.4, brightness * 0.65, brightness * 0.5);
    else rgb.push(brightness, brightness, brightness);
    normals.push(...normal);
  }
  function quad(points, tex, colors, norm, wood = false) {
    for (const i of [0, 1, 2, 0, 2, 3])
      point(points[i], tex?.[i] || white, colors[i], norm[i], wood);
  }
  const foot = 0.31 - 0.033 * variant;
  // Solid tapered stem extends below the survey base for contact on slopes.
  const sides = lod === 0 ? 8 : lod === 1 ? 5 : 3;
  for (let j = 0; j < sides; j++) {
    const a = (j * turn) / sides,
      b = ((j + 1) * turn) / sides;
    const norm = [v(a, 1, 0), v(a, 1, 0), v(b, 1, 0), v(b, 1, 0)];
    quad(
      [
        v(a, 0.082, -0.055),
        v(a, 0.017, 0.95),
        v(b, 0.017, 0.95),
        v(b, 0.082, -0.055),
      ],
      null,
      [1.23, 0.76, 0.76, 1.23],
      norm,
      true,
    );
  }
  if (lod !== 2) {
    // Two drooping wings per radial branch. Spiral phyllotaxis and staggered
    // heights break up the horizontal bands in near-ground silhouettes.
    const branches = lod === 0 ? 79 : 22;
    for (let j = 0; j < branches; j++) {
      const t = j / (branches - 1);
      const a = j * 2.39996 + rand() * 0.37;
      const b = a + Math.PI / 2;
      const h = foot + (0.98 - foot) * t + (0.5 - rand()) * 0.038 * (1 - t);
      const length =
        (0.73 + 0.35 * rand()) *
        (1 - 0.93 * t) *
        (0.96 + 0.31 * Math.sin(Math.PI * t));
      const tip = h + length * (0.094 * t - 0.063 + 0.052 * rand());
      const root = v(a, 0, h),
        end = v(a, length, tip);
      const dim = 0.82 + 0.5 * t + rand() * 0.22;
      const tile = j % 4;
      for (const sign of [-1, 1]) {
        const wing = (p, dy) => [
          p[0] + sign * length * 0.61 * Math.cos(b),
          p[1] - length * dy,
          p[2] + sign * length * 0.61 * Math.sin(b),
        ];
        const axis = a + sign * 0.52;
        const shade = v(axis, 1, 4.6);
        const up = v(a, 1, 8);
        const edge = sign === 1 ? 0.993 : 0.007;
        quad(
          [root, end, wing(end, 0.097), wing(root, 0.137)],
          [
            atlas(0, 0.5, tile),
            atlas(1, 0.5, tile),
            atlas(1, edge, tile),
            atlas(0, edge, tile),
          ],
          [dim * 0.63, dim * 1.31, dim * 1.22, dim * 0.88],
          [up, up, shade, shade],
        );
      }
    }
  }
  // Close the crown in plan view. At district scale this solid, gently
  // asymmetric envelope replaces the cutouts to avoid flicker on thin trees.
  const ringCount = lod === 0 ? 7 : lod === 1 ? 6 : 5;
  const width = lod === 0 ? 0.36 : lod === 1 ? 0.66 : 0.89;
  const ring = Array.from({ length: ringCount }, (_, i) =>
    v(
      (i * turn) / ringCount,
      width * (0.83 + 0.29 * rand()),
      foot + 0.05 + 0.06 * rand(),
    ),
  );
  if (lod === 2) {
    // A second offset whorl keeps distant silhouettes from reading as cones.
    const middle = ring.map((_, i) =>
      v(
        ((i + 0.5) * turn) / ringCount,
        0.58 + 0.18 * rand(),
        foot + 0.29 + 0.067 * rand(),
      ),
    );
    for (let j = 0; j < ringCount; j++) {
      for (const k of [(j + 1) % ringCount, j]) {
        point(middle[k], white, 0.76, v(((k + 0.5) * turn) / ringCount, 1, 4));
      }
      point([0, 1, 0], white, 1.17, v(((j + 0.5) * turn) / ringCount, 1, 10));
    }
  }
  for (let j = 0; j < ringCount; j++) {
    const end = (j + 1) % ringCount;
    for (const [k, h, shade] of [
      [end, false, 0.61],
      [j, false, 0.61],
      [j, true, 1.18],
    ]) {
      point(
        h ? [0, lod === 2 ? 0.9 : 1, 0] : ring[k],
        white,
        shade,
        v((k * turn) / ringCount, 1, h ? 10 : 2),
      );
    }
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, d] of [
    ["position", xyz, 3],
    ["color", rgb, 3],
    ["normal", normals, 3],
    ["uv", uv, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, d));
  geo.computeBoundingSphere();
  return geo;
}

export function forest(peaks) {
  const rand = sequence(179);
  const group = new T.Group();
  const shapes = Array.from({ length: 4 }, (_, i) =>
    [0, 1, 2].map((lod) => shape(i, lod)),
  );
  const leafy = new T.MeshLambertMaterial({
    map: sprays(),
    alphaTest: 0.385,
    vertexColors: true,
    side: T.DoubleSide,
  });
  // Both sides represent the same needle cluster, lit by its crown normal.
  leafy.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      "#include <normal_fragment_begin>\nnormal *= faceDirection;",
    );
  };
  const solid = new T.MeshLambertMaterial({
    vertexColors: true,
    side: T.DoubleSide,
  });
  const cells = new Map();
  for (let j = 0; j < peaks.length; j += 5) {
    const id =
      Math.floor(peaks[j] / 128) + "/" + Math.floor(peaks[j + 2] / 128);
    if (!cells.has(id)) cells.set(id, []);
    cells.get(id).push(j);
  }
  const a = new T.Object3D(),
    c = new T.Color();
  for (const ids of cells.values()) {
    const lod = shapes[Math.floor(rand() * shapes.length)];
    const tree = new T.InstancedMesh(lod[0], leafy, ids.length);
    ids.forEach((j, i) => {
      const r = peaks[j + 4] * (1.04 + 0.39 * rand());
      a.position.fromArray(peaks, j);
      a.rotation.y = turn * rand();
      a.scale.set(r, peaks[j + 3], r * (0.85 + 0.26 * rand()));
      a.updateMatrix();
      tree.setMatrixAt(i, a.matrix);
      tree.setColorAt(
        i,
        c.setHSL(
          0.253 + 0.107 * rand(),
          0.14 + 0.146 * rand(),
          0.252 + 0.108 * rand(),
          T.SRGBColorSpace,
        ),
      );
    });
    // A sphere stretched by trunk height overestimates the shadow range
    // on narrow conifers. Use an enclosing box for the distance test.
    tree.computeBoundingBox();
    tree.boundingSphere = tree.boundingBox.getBoundingSphere(new T.Sphere());
    tree.userData = { lod, leafy, solid };
    group.add(tree);
  }
  return group;
}
export function updateForest(trees, target, r) {
  const extent = Math.min(2400, Math.max(610, r * 1.35));
  for (const tree of trees.children) {
    const d = tree.boundingBox.distanceToPoint(target);
    tree.visible = d < extent;
    if (!tree.visible) continue;
    const level = r < 175 && d < 65 ? 0 : r < 490 && d < 214 ? 1 : 2;
    const { lod, leafy, solid } = tree.userData;
    tree.geometry = lod[level];
    tree.material = level === 2 ? solid : leafy;
    tree.castShadow = tree.receiveShadow = r < 190 && d < 65;
  }
}
