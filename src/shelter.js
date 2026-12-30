import * as T from "three";

// Top silhouette of a published exterior, independent of sun direction.
// Rasterize once after decoding. The same world coordinates occur in the
// flattened GLB and the material. The data remains local to this level.
export function shelter(root) {
  const box = new T.Box3().setFromObject(root);
  const n = 256;
  const span = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) + 6;
  const step = span / n;
  const left = box.min.x - 3,
    top = box.min.z - 3;
  const field = new Float32Array(n * n).fill(-100);
  root.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position;
    const index = o.geometry.index;
    const id = (i) => (index ? index.getX(i) : i);
    for (let i = 0; i < (index?.count ?? pos.count); i += 3) {
      const a = id(i),
        b = id(i + 1),
        c = id(i + 2);
      const x = (pos.getX(a) - left) / step - 0.5,
        y = (pos.getZ(a) - top) / step - 0.5;
      const ax = (pos.getX(b) - pos.getX(a)) / step,
        ay = (pos.getZ(b) - pos.getZ(a)) / step;
      const bx = (pos.getX(c) - pos.getX(a)) / step,
        by = (pos.getZ(c) - pos.getZ(a)) / step;
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 0.001) continue;
      const u0 = Math.ceil(x + Math.min(0, ax, bx)),
        u1 = x + Math.max(0, ax, bx);
      const v0 = Math.ceil(y + Math.min(0, ay, by)),
        v1 = y + Math.max(0, ay, by);
      const z = pos.getY(a),
        za = pos.getY(b) - z,
        zb = pos.getY(c) - z;
      for (let v = v0; v <= v1; v++)
        for (let u = u0; u <= u1; u++) {
          const ta = ((u - x) * by - (v - y) * bx) / det;
          const tb = ((v - y) * ax - (u - x) * ay) / det;
          if (ta >= 0 && tb >= 0 && ta + tb <= 1)
            field[v * n + u] = Math.max(
              field[v * n + u],
              z + ta * za + tb * zb,
            );
        }
    }
  });
  const texture = new T.DataTexture(field, n, n, T.RedFormat, T.FloatType);
  texture.needsUpdate = true;
  return { texture, frame: new T.Vector3(left, top, 1 / span) };
}
