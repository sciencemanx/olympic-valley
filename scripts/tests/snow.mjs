import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { Vector4 } from "three";
import { rings, snowWeights } from "../../src/snow.js";
import { loading } from "../../src/weather.js";
const info = JSON.parse(readFileSync("dist/snow.json"));
assert.deepEqual(info.scenarios, ["fresh", "plowed", "drift", "thaw"]);
assert.deepEqual(
  info.grids.map((g) => g.key),
  ["frame", "east", "court", "store"],
);
let court;
for (const grid of info.grids) {
  const blob = readFileSync("dist/snow-" + grid.key + ".gz");
  assert.equal(createHash("sha256").update(blob).digest("hex"), grid.sha256);
  const data = gunzipSync(blob);
  assert.equal(data.length, grid.w * grid.h * 4);
  assert(!data.includes(255));
  const { budget } = grid;
  assert(
    budget.residualKg.every((r) => Math.abs(r) / budget.receivedKg < 2e-6),
  );
  assert(budget.plowedKg > 0 && budget.meltKg > 0);
  if (grid.key === "court")
    court = (e, n) => {
      const i =
        (Math.floor((grid.y - n) / grid.step) * grid.w +
          Math.floor((e - grid.x) / grid.step)) *
        4;
      return new Vector4().fromArray(data, i).multiplyScalar(1 / 255);
    };
}
const depth = (point, residual = 0, refill = 0) => {
  const { left, after } = loading({
    storm: "plowed",
    snow: 0.64,
    residual,
    refill,
  });
  return point.dot(
    snowWeights(new Vector4(), info, "plowed", 0.64, left, after),
  );
};
for (const lane of [court(1607, 1041), court(1607, 1031)]) {
  assert(depth(lane) < 0.015);
  assert(depth(lane, 20) > 0.035);
  assert(depth(lane, 20, 12) > depth(lane, 20) + 0.045);
  for (const bank of [court(1603, 1041), court(1610, 1041)]) {
    assert(depth(bank) > 0.55);
    assert(depth(bank) > depth(bank, 20));
    assert(depth(bank, 20, 12) > depth(bank, 20));
    assert(depth(bank, 20, 12) > depth(lane, 20, 12) + 0.33);
  }
}
assert.equal(
  loading({ storm: "thaw", snow: 0.6, residual: 30, refill: 40 }).total,
  0.6,
);
assert.equal(
  loading({ storm: "plowed", snow: 0, residual: 30, refill: 40 }).total,
  0,
);
// Weld projected edges across adjacent clipmap levels, independent of index offsets.
const g = rings(),
  pos = g.attributes.position,
  index = g.index.array;
const edges = new Set();
const id = (i) => (pos.getX(i) * 8 + 2304) * 5000 + pos.getZ(i) * 8 + 2304;
let area = 0;
for (let k = 0; k < index.length; k += 3) {
  const [a, b, c] = index.subarray(k, k + 3);
  const dx = (i) => pos.getX(i) - pos.getX(a),
    dz = (i) => pos.getZ(i) - pos.getZ(a);
  const twiceArea = dz(b) * dx(c) - dx(b) * dz(c);
  assert(twiceArea > 0);
  area += twiceArea / 2;
  for (const [j, l] of [
    [a, b],
    [b, c],
    [c, a],
  ]) {
    const f = id(j) * 25e6 + id(l),
      r = id(l) * 25e6 + id(j);
    if (!edges.delete(r)) {
      assert(!edges.has(f));
      edges.add(f);
    }
  }
}
assert.equal(area, 576 ** 2);
assert.equal(edges.size, 144 * 4);
console.log(
  "Verified four depth fields, snow budgets, post-pass accumulation, bank profiles and ring seams.",
);
