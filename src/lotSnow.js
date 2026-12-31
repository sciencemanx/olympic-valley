// Snow on the published lot exteriors. Positions in the flattened GLBs
// are already in the viewer frame. Depth, wind and melt are illustrative.
import * as T from "three";

// Repeatable, continuous fields in metres. Broad drifts and finer bumps
// have different orientations to avoid stripes along a roof course.
function hash(x, z) {
  let v = Math.imul(x, 1327217885) ^ Math.imul(z, 1597334677);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  v = Math.imul(v ^ (v >>> 16), 0x45d9f3b);
  return ((v ^ (v >>> 16)) >>> 0) / 4294967296;
}
function field(u, v) {
  const x = Math.floor(u),
    z = Math.floor(v),
    s = u - x,
    t = v - z;
  const a = s * s * (3 - 2 * s),
    b = t * t * (3 - 2 * t);
  return (
    ((1 - a) * hash(x, z) + a * hash(x + 1, z)) * (1 - b) +
    ((1 - a) * hash(x, z + 1) + a * hash(x + 1, z + 1)) * b
  );
}

// Horizontal rectangular top facets from the house's 82 mm handrails.
// The longest triangle edge spans the diagonal of the rectangular bar.
function handrail(p, i, rails) {
  const pts = [i, i + 1, i + 2].map((k) =>
    new T.Vector3().fromBufferAttribute(p, k),
  );
  const lengths = pts.map((v, k) => v.distanceTo(pts[(k + 1) % 3]));
  const width = Math.min(...lengths),
    length = Math.max(...lengths);
  if (Math.abs(width - 0.082) > 0.002 || length < 0.41) return;
  const j = lengths.indexOf(width),
    k = lengths.indexOf(length);
  const mid = pts[k].clone().lerp(pts[(k + 1) % 3], 0.5);
  const start = pts[j].clone().lerp(pts[(j + 1) % 3], 0.5);
  // Deduplicate the two triangles, keeping a consistent orientation.
  const end = mid.clone().multiplyScalar(2).sub(start);
  if (
    start.x < end.x - 0.01 ||
    (Math.abs(start.x - end.x) < 0.01 && start.z < end.z)
  )
    rails.push([start, end]);
}

// Sample the sky-facing envelope with a grid parallel to the eaves.
// Separate tiers are never bridged across a wall. Filter the small applied
// trim from the height field so individual shingle lips don't cause spikes.
function envelope(scene, lod) {
  const step = [0.15, 0.27, 0.47][lod];
  let a = 0;
  scene.traverse((o) => {
    if (Number.isFinite(o.userData.eaveAngle)) a = o.userData.eaveAngle;
  });
  const sin = Math.sin(a),
    cos = Math.cos(a);
  const roofs = [],
    layerBase = new Map();
  const bounds = new T.Box3(),
    point = new T.Vector3();
  scene.traverse((o) => {
    const layer = o.userData.lotLayer || o.name;
    if (
      !o.isMesh ||
      !(/roof/i.test(layer) || layer === "Decks" || layer === "Shopfront")
    )
      return;
    roofs.push(o);
    const g = o.geometry;
    if (!g.boundingBox) g.computeBoundingBox();
    const { min, max } = g.boundingBox;
    layerBase.set(layer, Math.min(layerBase.get(layer) ?? Infinity, min.y));
    for (const x of [min.x, max.x])
      for (const z of [min.z, max.z])
        bounds.expandByPoint(
          point.set(x * cos - z * sin, 0, x * sin + z * cos),
        );
  });
  if (!roofs.length) return null;
  const x0 = bounds.min.x - 2 * step,
    z0 = bounds.min.z - 2 * step;
  const nx = Math.ceil((bounds.max.x - x0) / step) + 4,
    nz = Math.ceil((bounds.max.z - z0) / step) + 4;
  const heights = new Float32Array(nx * nz).fill(-Infinity);
  const terrace = new Uint8Array(nx * nz);
  const rails = [];
  for (const obj of roofs) {
    const p = obj.geometry.attributes.position,
      layer = obj.userData.lotLayer || obj.name,
      deck = layer === "Decks",
      shop = layer === "Shopfront";
    for (let i = 0; i < p.count; i += 3) {
      const x = p.getX(i),
        z = p.getZ(i),
        y = p.getY(i);
      const ax = p.getX(i + 1) - x,
        az = p.getZ(i + 1) - z,
        ay = p.getY(i + 1) - y;
      const bx = p.getX(i + 2) - x,
        bz = p.getZ(i + 2) - z,
        by = p.getY(i + 2) - y;
      const det = ax * bz - az * bx;
      if (deck && lod === 0 && det < -0.03 && !ay && !by) handrail(p, i, rails);
      // Leave ground-level patios and the concrete entry slab to the terrain.
      if ((shop || deck) && y < layerBase.get(layer) + 1.2) continue;
      if (Math.abs(det) < (deck ? 0.33 : shop ? 0.7 : 0.004)) continue;
      const u = (x * cos - z * sin - x0) / step,
        v = (x * sin + z * cos - z0) / step;
      const au = (ax * cos - az * sin) / step,
        av = (ax * sin + az * cos) / step;
      const bu = (bx * cos - bz * sin) / step,
        bv = (bx * sin + bz * cos) / step;
      const c0 = Math.ceil(u + Math.min(0, au, bu)),
        c1 = u + Math.max(0, au, bu);
      const r0 = Math.ceil(v + Math.min(0, av, bv)),
        r1 = v + Math.max(0, av, bv);
      const inv = (step * step) / det;
      for (let r = r0; r <= r1; r++)
        for (let c = c0; c <= c1; c++) {
          const f = ((c - u) * bv - (r - v) * bu) * inv,
            g = ((r - v) * au - (c - u) * av) * inv;
          if (f < -0.00001 || g < -0.00001 || f + g > 1.00001) continue;
          const id = r * nx + c,
            h = y + ay * f + by * g;
          if (h > heights[id]) {
            heights[id] = h;
            terrace[id] = deck ? 1 : 0;
          }
        }
    }
  }
  return { step, cos, sin, x0, z0, nx, nz, heights, terrace, rails };
}

// Attach once to a published lot after detaching its drive. Call
// group.userData.update(amount, scenario) as conditions change. Fresh
// and plowed share a roof profile. Drift and thaw redistribute it.
export function lotSnow(scene, lod) {
  const group = new T.Group();
  group.name = "Accumulation";
  group.visible = false;
  group.userData.update = () => {};
  const grid = lod < 3 && envelope(scene, lod);
  if (!grid) return group;
  const { step, cos, sin, x0, z0, nx, heights, terrace, rails } = grid;
  const count = heights.length;
  const positions = [],
    clear = [],
    wind = [],
    colors = [],
    index = [];
  // Base shape is the fully settled mantle. The two relative targets
  // let depth and redistribution change without remeshing on input.
  function vertex(x, h, z, width, sweep, light, dx = 0, dz = 0) {
    const id = positions.length / 3;
    positions.push(x, h, z);
    clear.push(-dx, -width, -dz);
    wind.push(0, sweep, 0);
    colors.push(0.776 * light, 0.863 * light, 0.968 * light);
    return id;
  }
  const ids = new Int32Array(count).fill(-1);
  const slope = step * 1.2 + 0.09;
  const sample = (i, j) =>
    Math.abs(heights[i] - heights[j]) < slope ? heights[j] : heights[i];
  for (let i = nx + 1; i < count - nx - 1; i++) {
    const h = heights[i];
    if (!Number.isFinite(h)) continue;
    const u = x0 + (i % nx) * step,
      v = z0 + Math.floor(i / nx) * step;
    const x = u * cos + v * sin,
      z = v * cos - u * sin;
    const l = sample(i, i - 1),
      r = sample(i, i + 1),
      b = sample(i, i - nx),
      f = sample(i, i + nx);
    const ax = ((r - l) / step) * 0.5,
      az = ((f - b) / step) * 0.5;
    const steep = Math.min(1, ax * ax + az * az);
    const sun = T.MathUtils.clamp(0.52 * ax - 0.61 * az, -1, 1);
    const lee = field(x * 0.26 - z * 0.18, z * 0.26 + x * 0.18);
    const billow = field(x * 0.66 + z * 0.29, z * 0.66 - x * 0.29);
    const powder = field(x * 1.2 - z * 0.87, z * 1.2 + x * 0.87);
    const drift = 0.17 * (billow - 0.5) + 0.052 * (powder - 0.5);
    const scale = terrace[i] ? 0.55 : 1;
    const depth =
      scale * (0.405 - 0.145 * steep - 0.043 * sun + 0.18 * lee + drift);
    // Smooth hip intersections and fill valleys while preserving the ridge.
    const soften = Math.max(-0.042, 0.165 * (l + r + b + f - 4 * h));
    const melt = Math.min(
      0.14,
      0.025 +
        0.052 * steep +
        0.016 * sun +
        0.086 * (1 - lee) +
        0.041 * (1 - billow),
    );
    ids[i] = vertex(
      x,
      h + depth + soften,
      z,
      depth + soften + melt,
      scale * (0.035 + 0.235 * lee - 0.066 * sun),
      0.971 + 0.042 * lee + 0.15 * drift,
    );
  }
  // Cancel paired triangle edges, leaving only the external eaves and
  // the breaks between distinct tiers. Normals at a corner are averaged.
  // A grid node has four possible forward edges, including diagonals.
  // Signed incidence avoids allocating a map entry for every triangle.
  const incidence = new Int8Array(count * 4);
  const directions = [1, nx - 1, nx, nx + 1];
  function edge(a, b) {
    const d = Math.abs(b - a);
    incidence[Math.min(a, b) * 4 + (d === 1 ? 0 : d - nx + 2)] +=
      a < b ? 1 : -1;
  }
  function triangle(a, b, c) {
    if (ids[a] < 0 || ids[b] < 0 || ids[c] < 0) return;
    const high = Math.max(heights[a], heights[b], heights[c]),
      low = Math.min(heights[a], heights[b], heights[c]);
    if (high - low > slope) return;
    index.push(ids[a], ids[b], ids[c]);
    edge(a, b);
    edge(b, c);
    edge(c, a);
  }
  for (let i = nx; i < count - nx - 1; i++) {
    if (ids[i] < 0 && ids[i + 1] < 0) continue;
    if (Math.abs(heights[i] - heights[i + 1 + nx]) < slope) {
      triangle(i, i + nx, i + nx + 1);
      triangle(i, i + nx + 1, i + 1);
    } else {
      triangle(i, i + nx, i + 1);
      triangle(i + 1, i + nx, i + nx + 1);
    }
  }
  const outward = new Map(),
    firstRing = new Int32Array(count);
  function direction(i, dx, dz) {
    if (!outward.has(i)) outward.set(i, new T.Vector2());
    const n = outward.get(i);
    n.x += dx;
    n.y += dz;
  }
  const boundary = [];
  for (let k = 0; k < incidence.length; k++) {
    if (!incidence[k]) continue;
    const start = k >> 2,
      end = start + directions[k & 3];
    const a = incidence[k] > 0 ? start : end,
      b = start + end - a;
    boundary.push(a, b);
    const i = ids[a] * 3,
      j = ids[b] * 3;
    const dx = positions[i + 2] - positions[j + 2],
      dz = positions[j] - positions[i];
    direction(a, dx, dz);
    direction(b, dx, dz);
  }
  const profile =
    lod === 0
      ? [
          [0.55, 0.9, 0.99],
          [0.92, 0.66, 0.94],
          [1, 0.32, 0.86],
          [0.82, 0.08, 0.76],
          [0.08, -0.04, 0.69],
        ]
      : [
          [0.9, 0.72, 0.97],
          [1, 0.21, 0.85],
          [0.08, -0.04, 0.72],
        ];
  for (const [node, n] of outward) {
    const id = ids[node],
      i = id * 3;
    n.normalize();
    const x = positions[i],
      z = positions[i + 2],
      h = heights[node];
    const depth = positions[i + 1] - h,
      melt = clear[i + 1] + depth;
    const width = 0.52 * step + Math.min(0.16, 0.29 * depth);
    const first = positions.length / 3;
    // Carry the cap over the lip and curl it back into the fascia. The
    // bottom has a subdued blue ambient shadow, including on sunny eaves.
    for (const [radius, lift, light] of profile) {
      const reach = width * radius,
        dx = n.x * reach,
        dz = n.y * reach;
      vertex(
        x + dx,
        h + depth * lift,
        z + dz,
        depth * lift - melt,
        wind[i + 1] * Math.max(lift, 0),
        light,
        dx,
        dz,
      );
    }
    firstRing[node] = first;
  }
  for (let q = 0; q < boundary.length; q += 2) {
    const a = boundary[q],
      b = boundary[q + 1];
    const baseA = firstRing[a],
      baseB = firstRing[b];
    let i = ids[a],
      j = ids[b];
    for (let row = 0; row < profile.length; row++) {
      const k = baseA + row,
        l = baseB + row;
      index.push(i, k, j, k, l, j);
      i = k;
      j = l;
    }
  }

  // Separate narrow rolls on exposed handrails. Cut individual lengths
  // at overhangs instead of running snow beneath the porch.
  for (const [a, b] of rails) {
    const length = a.distanceTo(b),
      segments = Math.ceil(length / 0.16);
    const nxr = (b.z - a.z) / length,
      nzr = (a.x - b.x) / length;
    let prev = -1;
    for (let i = 0; i <= segments; i++) {
      const f = i / segments,
        x = a.x + (b.x - a.x) * f,
        z = a.z + (b.z - a.z) * f;
      const u = Math.round((x * cos - z * sin - x0) / step),
        v = Math.round((x * sin + z * cos - z0) / step);
      if (heights[u + nx * v] > a.y + 0.05) {
        prev = -1;
        continue;
      }
      const base = positions.length / 3,
        d =
          (0.085 + 0.014 * Math.sin(x * 3 - z * 5)) *
          (i === 0 || i === segments ? 0.47 : 1);
      for (let k = 0; k <= 6; k++) {
        const t = (k * Math.PI) / 6,
          offset = 0.063 * Math.cos(t);
        const depth = d * Math.sin(t) - 0.006;
        const dx = offset * nxr,
          dz = offset * nzr;
        vertex(
          x + dx,
          a.y + depth,
          z + dz,
          depth + 0.022,
          0.017 * Math.sin(t),
          0.84 + 0.16 * Math.sin(t),
          dx * 0.53,
          dz * 0.53,
        );
        if (prev >= 0 && k) {
          const j = base + k,
            p = prev + k;
          index.push(p - 1, j, j - 1, p - 1, p, j);
        }
      }
      prev = base;
    }
  }
  if (!index.length) return group;
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setIndex(index);
  geo.computeVertexNormals();
  geo.morphTargetsRelative = true;
  geo.morphAttributes.position = [clear, wind].map(
    (a) => new T.Float32BufferAttribute(a, 3),
  );
  const material = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.95,
    side: T.DoubleSide,
  });
  const mesh = new T.Mesh(geo, material);
  mesh.name = "Snow mantle";
  mesh.castShadow = mesh.receiveShadow = true;
  group.add(mesh);
  group.userData.update = (amount, scenario) => {
    const t = T.MathUtils.clamp(amount, 0, 1);
    group.visible = t > 0.001;
    mesh.morphTargetInfluences[0] =
      1 - (scenario === "thaw" ? t * (0.5 + 0.5 * t) : t);
    mesh.morphTargetInfluences[1] =
      t * (scenario === "drift" ? 1 : scenario === "thaw" ? -0.37 : 0);
  };
  return group;
}
