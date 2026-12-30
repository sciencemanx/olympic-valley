import assert from "node:assert/strict";
import { terrainIndex } from "../../src/terrainLod.js";
for (const [n, m] of [
  [60, 60],
  [120, 120],
  [300, 150],
  [600, 100],
]) {
  for (const step of [1, 2, 3, 4, 5, 6, 10, 12, 15, 20, 25, 30, 50].filter(
    (k) => m % k === 0,
  )) {
    const b = n - m,
      row = n + 1;
    const id = terrainIndex(n, b, b, m, step).array;
    const edges = new Map();
    let area = 0;
    for (let i = 0; i < id.length; i += 3) {
      const [a, c, d] = id.subarray(i, i + 3);
      const x = (p) => (p % row) - b,
        y = (p) => Math.floor(p / row) - b;
      const size =
        (y(c) - y(a)) * (x(d) - x(a)) - (y(d) - y(a)) * (x(c) - x(a));
      assert(size > 0);
      area += size;
      for (const [s, t] of [
        [a, c],
        [c, d],
        [d, a],
      ]) {
        assert(Math.min(x(s), y(s)) >= 0 && Math.max(x(s), y(s)) <= m);
        const f = s * 1e6 + t,
          r = t * 1e6 + s;
        if (!edges.delete(r)) edges.set(f, [s, t]);
      }
    }
    assert.equal(area, 2 * m * m);
    assert.equal(edges.size, m * 4);
    for (const [a, b] of edges.values())
      assert([1, row].includes(Math.abs(a - b)));
  }
}
console.log("Terrain winding, bounds and seams passed");
