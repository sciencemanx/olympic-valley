import * as T from "three";
import { grass, uploadInstances } from "./grass.js";
import { stoneMap } from "./ground.js";

// Illustrative, camera-local ground cover. Each cached 20 m square is seeded
// by its metric cell and samples the same site masks as the ground shader.
const size = 20,
  span = 4,
  turn = Math.PI * 2;
function rng(seed) {
  let n = seed & 0x7fffffff || 1;
  return () => (n = (n * 16807) % 2147483647) / 2147483647;
}

// Exclude both reviewed parcels and their access aprons. The highway flares
// and landscaped tower bases also need wider exclusions than the centerline.
const reserves = [
  // Flared Winding Creek mouth and north approach to Painted Rock Ct.
  [805, 466, 839, 484],
  [1591, 1012, 1618, 1038],
  [1590, 1027, 1641, 1071],
  [1684, 286, 1853, 471],
  [1705, 229, 1854, 266],
  [1789, 273, 1805, 290],
  [1767, 199, 1782, 216],
];
function obstacles(roads, water) {
  const cells = new Map();
  function index({ name, xy }, river) {
    for (let i = 1; i < xy.length; i++) {
      const [a, b] = xy[i - 1],
        [c, d] = xy[i];
      const width = river
        ? name === "Truckee River"
          ? 10
          : 5.75
        : name === "RIVER RD"
          ? b > 55 && b < 460
            ? 15
            : 8
          : name === "OLYMPIC VALLEY RD"
            ? a > 1500
              ? 15
              : a > 920
                ? 12
                : 8
            : name === "PAINTED ROCK CT"
              ? 12
              : name === "WINDING CREEK RD"
                ? 7.2
                : 5.3;
      const x0 = Math.floor((Math.min(a, c) - width) / size),
        x1 = Math.floor((Math.max(a, c) + width) / size);
      const y0 = Math.floor((Math.min(b, d) - width) / size),
        y1 = Math.floor((Math.max(b, d) + width) / size);
      const dx = c - a,
        dy = d - b;
      const segment = {
        a,
        b,
        dx,
        dy,
        lengthSq: dx * dx + dy * dy || 1,
        clear: width * width,
      };
      for (let x = x0; x <= x1; x++)
        for (let y = y0; y <= y1; y++) {
          const key = x + "/" + y;
          if (!cells.has(key)) cells.set(key, []);
          cells.get(key).push(segment);
        }
    }
  }
  for (const line of roads) index(line, false);
  for (const line of water) index(line, true);
  return cells;
}
function blocked(x, y, edges) {
  if (x < -7998 || x > 2498 || y < -2748 || y > 3998) return true;
  for (const [w, s, e, n] of reserves)
    if (x >= w && x <= e && y >= s && y <= n) return true;
  if (edges)
    for (const { a, b, dx, dy, lengthSq, clear } of edges) {
      const u = x - a,
        v = y - b,
        t = Math.min(1, Math.max(0, (u * dx + v * dy) / lengthSq));
      if ((u - dx * t) ** 2 + (v - dy * t) ** 2 < clear) return true;
    }
  return false;
}

// Per-vertex material values are linear RGB. The fourth component encodes
// snow retention, with stems darker than upper leaf and granite surfaces.
function cluster(type, seed) {
  const rand = rng(seed);
  const xyz = [],
    colors = [],
    exposure = [];
  const radial = (a, r, h) => [Math.cos(a) * r, h, Math.sin(a) * r];
  const plus = (p, q) => [p[0] + q[0], p[1] + q[1], p[2] + q[2]];
  function tri(p, q, r, tint, light = 1) {
    xyz.push(...p, ...q, ...r);
    for (const value of [light * 0.76, light, light * 1.05]) {
      colors.push(tint[0] * value, tint[1] * value, tint[2] * value);
      exposure.push(tint[3]);
    }
  }
  function quad(p, q, r, s, tint, l) {
    tri(p, q, r, tint, l);
    tri(p, r, s, tint, l);
  }
  const yellow = [0.75, 0.565, 0.227, 0.29],
    green = [0.154, 0.27, 0.051, 0.22];
  if (type === "Sedge" || type === "Flowers") {
    const bloom = type === "Flowers";
    for (let i = 0; i < 17; i++) {
      const a = i * 2.4,
        base = radial(a, 0.14 * rand(), -0.045),
        h = 0.19 + 0.28 * rand();
      const blade = plus(base, radial(a, 0.065 + 0.15 * rand(), h));
      tri(
        plus(base, radial(a + 1.57, 0.018, 0)),
        blade,
        plus(base, radial(a - 1.57, 0.018, 0)),
        green,
        0.71 + 0.62 * rand(),
      );
      if (i >= (bloom ? 6 : 3)) continue;
      const head = radial(a, 0.11 + rand() * 0.19, h + 0.075);
      const stem = [0.219, 0.284, 0.083, 0.08];
      quad(
        base,
        head,
        plus(head, [0, 0, 0.011]),
        plus(base, [0, 0, 0.017]),
        stem,
        1,
      );
      if (bloom) {
        const petal =
          i % 3 ? [0.357, 0.231, 0.628, 0.57] : [0.875, 0.741, 0.331, 0.53];
        for (let j = 0; j < 4; j++)
          tri(
            head,
            plus(head, radial(j * 1.57, 0.068, 0.03)),
            plus(head, radial((j + 1) * 1.57, 0.069, 0.03)),
            petal,
            0.78 + 0.26 * rand(),
          );
      } else {
        tri(
          plus(head, [-0.017, 0, -0.014]),
          plus(head, radial(a, 0.032, 0.124)),
          plus(head, [0.017, 0, 0.014]),
          yellow,
          1,
        );
      }
    }
  }
  if (type === "Fern") {
    for (let j = 0; j < 6; j++) {
      const a = (turn * j) / 6 + 0.12 * rand(),
        reach = 0.38 + 0.15 * rand();
      const arc = (t) =>
        radial(a, t * reach, -0.028 + 0.26 * t + 0.163 * Math.sin(2.61 * t));
      const fern = [0.069, 0.223, 0.062, 0.2];
      for (let i = 0; i < 5; i++) {
        const t = i / 5,
          p = arc(t),
          q = arc(t + 0.2);
        for (const side of [-1, 1]) {
          const leaf = plus(
            q,
            radial(a + side * 1.19, 0.164 * (1 - t * 0.83), -0.024),
          );
          tri(p, q, leaf, fern, 0.68 + t * 0.62);
        }
      }
    }
  }
  if (type === "Scrub") {
    // Loose sprays of broad leaves on outward leaning woody stems. Darker
    // low leaves and lighter, smaller tips break up the silhouette.
    const wood = [0.134, 0.085, 0.043, 0.06];
    for (let k = 0; k < 8; k++) {
      const a = 2.4 * k,
        spread = 0.09 + 0.27 * rand(),
        height = 0.3 + 0.38 * rand();
      const branch = (t) => radial(a, spread * t, height * t - 0.04);
      tri(
        plus(branch(0), radial(a + 1.57, 0.013, 0)),
        branch(1.02),
        plus(branch(0), radial(a - 1.57, 0.013, 0)),
        wood,
      );
      const leaf = [
        0.082 + 0.054 * rand(),
        0.16 + 0.07 * rand(),
        0.046 + 0.035 * rand(),
        0.49,
      ];
      for (let j = 0; j < 6; j++) {
        const t = 0.22 + 0.14 * j,
          b = a + 2.4 * j,
          base = branch(t);
        const len = 0.24 - 0.087 * t,
          mid = plus(base, radial(b, len * 0.61, 0.077));
        const tip = plus(base, radial(b, len, 0.052 + 0.109 * t));
        quad(
          base,
          plus(mid, radial(b + 1.57, 0.061, -0.016)),
          tip,
          plus(mid, radial(b - 1.57, 0.06, -0.022)),
          leaf,
          0.56 + 0.84 * t,
        );
      }
    }
  }
  if (type === "Granite") {
    const tint = [0.318, 0.307, 0.278, 0.84];
    for (let k = 0; k < 3; k++) {
      const a = k * 2.4,
        center = radial(a, k ? 0.3 * rand() + 0.17 : 0, -0.1);
      const w = (k ? 0.138 + 0.151 * rand() : 0.34) * 1.1;
      const top = w * (0.73 + 0.52 * rand());
      const point = plus(center, radial(a, w * 0.38, top));
      const ring = Array.from({ length: 6 }, (_, j) =>
        plus(
          center,
          radial(
            a + (turn * j) / 6,
            w * (0.78 + 0.31 * rand()),
            top * (0.48 + 0.23 * rand()),
          ),
        ),
      );
      for (let j = 0; j < 6; j++) {
        const p = ring[j],
          q = ring[(j + 1) % 6];
        const light = 0.75 + 0.5 * rand();
        tri(p, point, q, tint, light);
        tri(p, q, center, tint, light * 0.66);
      }
    }
  }
  if (type === "Deadwood") {
    const bark = [0.149, 0.085, 0.045, 0.3],
      cut = [0.327, 0.206, 0.11, 0.6];
    for (let j = 0; j < 6; j++) {
      const rim = (k, x) => [
        x,
        0.043 + 0.096 * Math.sin((k * turn) / 6),
        0.096 * Math.cos((k * turn) / 6),
      ];
      quad(
        rim(j, -0.92),
        rim(j + 1, -0.92),
        rim(j + 1, 0.92),
        rim(j, 0.92),
        bark,
        0.68 + 0.32 * rand(),
      );
      for (const x of [-0.92, 0.92])
        tri(rim(j, x), rim(j + 1, x), [x, 0.043, 0], cut, 0.9);
    }
    for (const x of [-0.33, 0.47])
      tri([x, 0, 0], [x + 0.21, 0.24, 0.19], [x + 0.11, 0.09, 0], bark, 0.8);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("retention", new T.Float32BufferAttribute(exposure, 1));
  geo.computeVertexNormals();
  return geo;
}

function material(weather, leader, granite) {
  const m = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.season = weather;
    shader.uniforms.stem = leader;
    shader.vertexShader =
      `uniform vec4 season;
      uniform vec2 stem;
      attribute float retention, reach;
    ` +
      shader.vertexShader
        .replace(
          "#include <color_vertex>",
          `
      #include <color_vertex>
      vec3 tint = vColor.rgb;
      vec3 dormant=vec3(.294,.183,.065)*(.43+color.g*2.);
      tint*=1.+season.x*stem.x*vec3(.12,.23,.07);
      tint=mix(tint,dormant,stem.x*(season.y*.70+season.z*.95));
      float snowLoad=season.w*(.68+.32*retention);
      vColor.rgb=mix(tint,vec3(.645,.72,.8),smoothstep(.22,.91,snowLoad)*retention);
    `,
        )
        .replace(
          "#include <begin_vertex>",
          `
      #include <begin_vertex>
      float d=length(cameraPosition-instanceMatrix[3].xyz);
      float fade=1.-smoothstep(.54*reach,reach,d);
      transformed*=fade;
      transformed.y*=1.-stem.y*smoothstep(.13,.955,season.w);
    `,
        );
    if (granite && stoneMap()) {
      shader.uniforms.chips = stoneMap();
      shader.vertexShader =
        "varying vec2 faceUV;\n" +
        shader.vertexShader.replace(
          "#include <project_vertex>",
          `faceUV=(position.xz+position.y*vec2(.41,-.55))*.69+instanceMatrix[3].xz*.27;
        #include <project_vertex>`,
        );
      shader.fragmentShader =
        "uniform sampler2D chips; varying vec2 faceUV;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
        diffuseColor.rgb *= .29 + 1.28*texture2D(chips,faceUV).g;`,
        );
    }
  };
  m.customProgramCacheKey = () => (granite ? "granite" : "ground-cover");
  return m;
}

// The longest fallen stem is 2.5 m. Index standing trees by the same
// cells as the obstacles, with overlap to keep the check local at borders.
function standingTrees(peaks) {
  const cells = new Map();
  for (let i = 0; i < (peaks?.length ?? 0); i += 5) {
    const x = peaks[i],
      y = -peaks[i + 2];
    for (
      let a = Math.floor((x - 2) / size);
      a <= Math.floor((x + 2) / size);
      a++
    )
      for (
        let b = Math.floor((y - 2) / size);
        b <= Math.floor((y + 2) / size);
        b++
      ) {
        const key = a + "/" + b;
        if (!cells.has(key)) cells.set(key, []);
        cells.get(key).push(x, y);
      }
  }
  return cells;
}
function nearTrunk(x, y, trees) {
  for (let i = 0; i < (trees?.length ?? 0); i += 2)
    if ((x - trees[i]) ** 2 + (y - trees[i + 1]) ** 2 < 4) return true;
  return false;
}

function populate(world, edges, trunks, i, j) {
  const rand = rng(Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ 31511);
  const result = [];
  for (let k = 0; k < 100; k++) {
    const x = i * size + ((k % 10) + rand()) * 2;
    const y = j * size + (Math.floor(k / 10) + rand()) * 2;
    if (blocked(x, y, edges)) continue;
    const h = world.habitat(x, y);
    if (h.paved >= 0.25 || h.house > 0.68 || h.road > 0.68 || h.water > 0.045)
      continue;
    const wet = h.wet,
      shade = Math.max(h.forest * 0.82, h.shade);
    const clump =
      0.5 +
      0.25 * Math.sin(0.59 * x + 0.214 * y) +
      0.25 * Math.sin(0.816 * y - 0.301 * x);
    if (rand() > 0.055 + 0.76 * clump + 0.14 * wet - 0.1 * h.rock) continue;
    const dart = rand();
    let type;
    if (dart < 0.045 + 0.62 * h.rock) type = "Granite";
    else if (shade > 0.3 && rand() < 0.059 * shade) type = "Deadwood";
    else if (wet + shade > 0.66 && rand() < 0.17 + 0.44 * wet) type = "Fern";
    else if (rand() < 0.115 + 0.18 * shade + 0.14 * wet) type = "Scrub";
    else if (shade < 0.5 && rand() < 0.066 + 0.135 * wet) type = "Flowers";
    else type = "Sedge";
    const z = world.grade(x, y);
    let angle = turn * rand();
    if (type === "Deadwood") {
      const dzdx = world.grade(x + 0.5, y) - world.grade(x - 0.5, y);
      const dzdy = world.grade(x, y + 0.5) - world.grade(x, y - 0.5);
      angle = Math.atan2(dzdx, -dzdy);
      // Check both ends so a log cannot bridge a steep step or a drive.
      const dx = Math.cos(angle) * 1.25,
        dy = Math.sin(angle) * 1.25;
      if (
        [-1, 1].some((sign) => {
          const e = x + sign * dx,
            n = y + sign * dy;
          const tip = world.habitat(e, n);
          return (
            blocked(e, n, edges) ||
            Math.abs(world.grade(e, n) - z) > 0.075 ||
            tip.paved >= 0.25 ||
            tip.water > 0.045
          );
        })
      )
        continue;
    }
    const r = 0.67 + 0.67 * rand();
    const height =
      r * (0.81 + 0.4 * rand()) * (type === "Sedge" ? 1 + 0.62 * wet : 1);
    const brightness = (0.83 + 0.28 * rand()) * (1 - 0.32 * h.shade);
    if (type === "Deadwood" && nearTrunk(x, y, trunks)) continue;
    // Stagger the transition across clumps. Larger stems persist farther.
    const reach = 34 + 49 * (r - 0.67) + 10 * clump;
    result.push({ x, y, z, type, r, height, angle, brightness, reach });
  }
  return result;
}

export function understory(world, models, roads = [], water = []) {
  const root = new T.Group(),
    trunks = standingTrees(models?.peaks),
    masks = obstacles(roads, water);
  root.name = "Inferred ground cover";
  const weather = { value: new T.Vector4(0, 0, 0, 0) };
  const pools = {};
  for (const [name, limit, seasonal, burial] of [
    ["Sedge", 3200, 1, 1],
    ["Flowers", 900, 1, 1],
    ["Fern", 1800, 1, 0.96],
    ["Scrub", 1600, 0.86, 0.58],
    ["Granite", 1900, 0, 0.16],
    ["Deadwood", 400, 0, 0.54],
  ]) {
    const mesh = new T.InstancedMesh(
      cluster(name, limit + 1),
      material(
        weather,
        { value: new T.Vector2(seasonal, burial) },
        name === "Granite",
      ),
      limit,
    );
    mesh.geometry.setAttribute(
      "reach",
      new T.InstancedBufferAttribute(new Float32Array(limit), 1),
    );
    mesh.name = name;
    mesh.count = 0;
    mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    pools[name] = mesh;
    root.add(mesh);
  }
  const m = new T.Object3D(),
    color = new T.Color();
  const blades = grass(world, weather, rng, (x, y) =>
    blocked(x, y, masks.get(Math.floor(x / size) + "/" + Math.floor(y / size))),
  );
  pools.Sedge.add(blades);
  const view = new T.Frustum(),
    matrix = new T.Matrix4(),
    bounds = new T.Sphere(new T.Vector3(), 6);
  let current = "",
    cache = new Map();
  root.userData.update = (camera, season, snow, lens) => {
    const x = camera.x,
      y = -camera.z;
    const active = camera.y - world.grade(x, y) < 84;
    weather.value.set(
      +(season === "spring"),
      +(season === "autumn"),
      +(season === "winter"),
      snow,
    );
    for (const pool of root.children)
      pool.visible =
        active &&
        (snow < 0.945 || !["Fern", "Flowers", "Sedge"].includes(pool.name));
    if (!active) return;
    const u = Math.floor(x / size),
      v = Math.floor(y / size);
    // Inflate the frustum enough to reuse the batch across small moves.
    // Keep placement caches across turns. Culling only affects submission.
    let key = u + "/" + v;
    if (lens) {
      view.setFromProjectionMatrix(
        matrix.multiplyMatrices(lens.projectionMatrix, lens.matrixWorldInverse),
      );
      const e = lens.matrixWorld.elements;
      key = [
        x,
        y,
        camera.y,
        16 * e[8],
        16 * e[9],
        16 * e[10],
        16 * lens.aspect,
        lens.fov,
      ]
        .map(Math.round)
        .join("/");
    }
    blades.userData.update(camera, lens && view, key);
    if (current === key) return;
    current = key;
    for (const pool of root.children) pool.count = 0;
    const next = new Map();
    for (let i = u - span; i <= u + span; i++)
      for (let j = v - span; j <= v + span; j++) {
        const key = i + "/" + j;
        const records =
          cache.get(key) ??
          populate(world, masks.get(key), trunks.get(key), i, j);
        next.set(key, records);
        for (const p of records) {
          if (lens) {
            bounds.center.set(p.x, p.z, -p.y);
            if (
              bounds.center.distanceToSquared(camera) > (p.reach + 2) ** 2 ||
              !view.intersectsSphere(bounds)
            )
              continue;
          }
          const mesh = pools[p.type];
          if (mesh.count >= mesh.instanceMatrix.count) continue;
          m.position.set(p.x, p.z, -p.y);
          m.rotation.y = p.angle;
          m.scale.set(p.r, p.height, p.r);
          m.updateMatrix();
          mesh.setMatrixAt(mesh.count, m.matrix);
          mesh.setColorAt(mesh.count, color.setScalar(p.brightness));
          mesh.geometry.attributes.reach.setX(mesh.count, p.reach);
          mesh.count++;
        }
      }
    cache = next;
    for (const mesh of root.children) uploadInstances(mesh);
  };
  return root;
}
