import * as T from "three";

// scripts/shells.py emits the fitted roof, vertical fascia, then soffit.
// The last two carry the negative panel flag. Some narrow footprints have
// no inset at all, so find the vertical quads rather than halving the run.
function roofs({ tops, reports, ranges, authored }) {
  const { position: p, uv } = tops.geometry.attributes;
  return reports
    .filter((r) => !authored.has(r.id))
    .map(({ id, xy: [x, n], peak }) => {
      const [first, count] = ranges[id][0],
        end = first + count;
      let rim = first;
      while (rim < end && uv.getX(rim) > -9999) rim += 3;
      let last = rim,
        radius = 1;
      while (last + 5 < end && p.getY(last + 1) - p.getY(last + 2) > 0.2) {
        radius = Math.max(
          radius,
          Math.hypot(p.getX(last) - x, p.getZ(last) + n),
        );
        last += 6;
      }
      return {
        first,
        rim,
        last,
        center: new T.Vector3(x, peak, -n),
        radius,
        depth: 0.36 + (0.075 * ((id * 48271) % 2147483647)) / 2147483647,
      };
    });
}

function buffers(capacity) {
  const g = new T.BufferGeometry();
  for (const [key, Type] of [
    ["position", Float32Array],
    ["normal", Int8Array],
    ["color", Uint8Array],
  ]) {
    const a = new T.BufferAttribute(
      new Type(capacity * 3),
      3,
      key !== "position",
    );
    g.setAttribute(key, a.setUsage(T.DynamicDrawUsage));
  }
  // Three rim vertices contribute twelve indices per edge.
  const Index = capacity > 65535 ? Uint32Array : Uint16Array;
  g.setIndex(
    new T.BufferAttribute(new Index(capacity * 4), 1).setUsage(
      T.DynamicDrawUsage,
    ),
  );
  g.boundingSphere = new T.Sphere();
  return g;
}

export function shellSnow(models) {
  const {
    position: p,
    normal,
    color: roofColor,
  } = models.tops.geometry.attributes;
  const mesh = new T.Mesh(
    new T.BufferGeometry(),
    new T.MeshLambertMaterial({ vertexColors: true }),
  );
  mesh.name = "Context roof snow";
  mesh.castShadow = mesh.receiveShadow = true;
  mesh.visible = false;
  models.tops.add(mesh);

  let rows, previous, stage;
  const origin = new T.Vector3();
  return (amount, storm, camera) => {
    const t = T.MathUtils.clamp(amount, 0, 1);
    if (!(t > 0.001)) {
      mesh.visible = false;
      previous = 0;
      return;
    }
    if (
      previous === t &&
      stage === storm &&
      origin.distanceToSquared(camera) < 24 * 24
    )
      return;
    previous = t;
    stage = storm;
    origin.copy(camera);
    rows ??= roofs(models);
    const nearby = [];
    let size = 0,
      reach = 0;
    for (const r of rows) {
      const distance = origin.distanceTo(r.center);
      if (distance >= 450) continue;
      // The existing shell material carries the distant surface color.
      const scale = t * (1 - T.MathUtils.smoothstep(distance, 300, 450));
      if (scale < 0.007) continue;
      nearby.push({ r, scale });
      reach = Math.max(reach, distance + r.radius + 2);
      size += r.rim - r.first + (r.last - r.rim) / 2;
    }
    mesh.visible = size > 0;
    if (!size) return;
    if (size > (mesh.geometry.attributes.position?.count ?? 0)) {
      mesh.geometry.dispose();
      mesh.geometry = buffers(Math.max(4096, T.MathUtils.ceilPowerOfTwo(size)));
    }
    const g = mesh.geometry;
    const { position, normal: normals, color } = g.attributes;
    const indices = g.index.array;
    let v = 0,
      i = 0;
    function vertex(x, y, z, nx, ny, nz, shade, cover = 1, k = 0) {
      position.setXYZ(v, x, y, z);
      normals.setXYZ(v, nx, ny, nz);
      if (cover === 1)
        color.setXYZ(v, 0.776 * shade, 0.863 * shade, 0.968 * shade);
      else
        color.setXYZ(
          v,
          T.MathUtils.lerp(roofColor.getX(k), 0.776, cover),
          T.MathUtils.lerp(roofColor.getY(k), 0.863, cover),
          T.MathUtils.lerp(roofColor.getZ(k), 0.968, cover),
        );
      ++v;
    }
    for (const { r, scale } of nearby) {
      // An affine drift keeps intermediate fascia splits on the same
      // plane as the longer roof edge above them, even at a gable.
      const depth =
        scale *
        (storm === "thaw"
          ? r.depth * (0.46 + 0.34 * t)
          : r.depth + (storm === "drift" ? 0.14 : 0));
      const wind = storm === "drift" ? (0.075 * scale) / r.radius : 0;
      const height = (x, z) =>
        depth + wind * ((x - r.center.x) * 0.8 - (z - r.center.z) * 0.6);
      for (let k = r.first; k < r.rim; k += 3) {
        const sign = normal.getY(k) < 0 ? -1 : 1;
        // Match the mean pitch and aspect response in weather.js so a
        // dusting doesn't switch to a white blanket at the near cutoff.
        const rate =
          t -
          0.33 * (1 - sign * normal.getY(k)) -
          0.091 * sign * normal.getZ(k);
        const cover =
          T.MathUtils.smoothstep(rate, 0.08, 0.52) *
          T.MathUtils.smoothstep(t, 0, 0.16);
        indices[i++] = v;
        indices[i++] = v + (sign < 0 ? 2 : 1);
        indices[i++] = v + (sign < 0 ? 1 : 2);
        for (let j = k; j < k + 3; j++) {
          const x = p.getX(j),
            z = p.getZ(j);
          vertex(
            x,
            p.getY(j) + height(x, z),
            z,
            sign * normal.getX(j),
            sign * normal.getY(j),
            sign * normal.getZ(j),
            1,
            cover,
            j,
          );
        }
      }

      // One shared rolled shoulder per corner. The fascia normals point
      // inward, and the lower blue band returns to the exact drip edge.
      const start = v;
      for (let k = r.rim; k < r.last; k += 6) {
        const prev = k === r.rim ? r.last - 6 : k - 6;
        const dx = -normal.getX(prev) - normal.getX(k),
          dz = -normal.getZ(prev) - normal.getZ(k);
        const len = Math.hypot(dx, dz) || 1;
        const nx = dx / len,
          nz = dz / len;
        const x = p.getX(k),
          z = p.getZ(k),
          y = p.getY(k),
          h = height(x, z);
        const a = v,
          b = k + 6 === r.last ? start : v + 3;
        // Pitch breaks can land only centimetres from a re-entrant
        // corner. Keep adjacent bulges from crossing at those notches.
        const lip = Math.min(
          0.18 * h,
          0.35 * Math.hypot(x - p.getX(prev), z - p.getZ(prev)),
          0.35 * Math.hypot(x - p.getX(k + 1), z - p.getZ(k + 1)),
        );
        vertex(x, y + h, z, 0.8 * nx, 0.6, 0.8 * nz, 0.98);
        vertex(x + lip * nx, y + 0.61 * h, z + lip * nz, nx, 0, nz, 0.86);
        vertex(x, y - 0.006, z, 0.96 * nx, -0.28, 0.96 * nz, 0.57);
        for (let j = 0; j < 2; j++) {
          indices[i++] = a + j;
          indices[i++] = a + j + 1;
          indices[i++] = b + j;
          indices[i++] = b + j;
          indices[i++] = a + j + 1;
          indices[i++] = b + j + 1;
        }
      }
    }
    g.boundingSphere.set(origin, reach);
    g.setDrawRange(0, i);
    for (const attr of [position, normals, color, g.index]) {
      attr.clearUpdateRanges();
      attr.addUpdateRange(0, attr === g.index ? i : v * 3);
      attr.needsUpdate = true;
    }
  };
}
