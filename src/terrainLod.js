import * as T from "three";

// Every sector retains every perimeter vertex. A ring of fans connects
// that boundary to a decimated interior, regardless of its neighbors' tier.
export function terrainIndex(n, x, y, m, step) {
  const row = n + 1;
  const a = [];
  for (let j = 0; j < m; j += step)
    for (let i = 0; i < m; i += step) {
      const p = (j + y) * row + i + x,
        q = p + step,
        r = p + row * step,
        s = r + step;
      if (step === 1 || (i && j && i + step < m && j + step < m)) {
        a.push(p, r, q, r, s, q);
        continue;
      }
      const center = p + Math.floor(step / 2) * (row + 1);
      const tie = (b, e, stride, outer) => {
        if (!outer) a.push(center, b, e);
        else
          for (let k = b; k !== e; k += stride) a.push(center, k, k + stride);
      };
      tie(p, r, row, !i);
      tie(r, s, 1, j + step === m);
      tie(s, q, -row, i + step === m);
      tie(q, p, -1, !j);
    }
  return new T.BufferAttribute(
    n > 254 ? new Uint32Array(a) : new Uint16Array(a),
    1,
  );
}

export function terrainLod(world) {
  const sectors = [],
    shared = new Map();
  for (const tile of Object.values(world.tiles)) {
    const { n, mesh } = tile;
    const m = n === 600 ? 100 : n === 300 ? 150 : n;
    const scale = world.size / n;
    // Reuse measured positions, full-resolution normals and imagery coordinates.
    // Only the element array varies. Keep tile.mesh as the shared material owner.
    world.scene.remove(mesh);
    const src = mesh.geometry;
    for (let y = 0; y < n; y += m)
      for (let x = 0; x < n; x += m) {
        const g = new T.BufferGeometry();
        for (const [key, a] of Object.entries(src.attributes))
          g.setAttribute(key, a);
        const box = new T.Box3(),
          v = new T.Vector3();
        for (let j = y; j <= y + m; j++)
          for (let i = x; i <= x + m; i++)
            box.expandByPoint(
              v.fromBufferAttribute(src.attributes.position, j * (n + 1) + i),
            );
        g.boundingBox = box;
        g.boundingSphere = box.getBoundingSphere(new T.Sphere());
        const piece = new T.Mesh(g, mesh.material);
        piece.receiveShadow = true;
        piece.name = "Terrain";
        world.scene.add(piece);
        const key = [n, m, x, y].join("/");
        if (!shared.has(key)) shared.set(key, new Map());
        sectors.push({
          n,
          m,
          x,
          y,
          scale,
          box,
          g,
          indices: shared.get(key),
          steps: [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 25, 30, 50].filter(
            (k) => m % k === 0,
          ),
        });
      }
  }
  const last = new T.Vector3(Infinity, Infinity, Infinity);
  return (eye) => {
    if (eye.distanceToSquared(last) < 144) return;
    last.copy(eye);
    for (const s of sectors) {
      const { n, m, x, y, scale, box, g, indices, steps } = s;
      const d = box.distanceToPoint(eye);
      // A 12 m sample projects to about 10 pixels at 1200 m on a 900 px screen.
      // Extra density at short range keeps draped roads connected to the grade.
      const spacing = Math.min(50, Math.max(1, d * 0.0105));
      let step = 1;
      for (const k of steps) if (k * scale <= spacing) step = k;
      if (s.step === step) continue;
      if (step > s.step && step * scale * 1.12 > spacing) continue;
      s.step = step;
      if (!indices.has(step)) indices.set(step, terrainIndex(n, x, y, m, step));
      g.setIndex(indices.get(step));
    }
  };
}
