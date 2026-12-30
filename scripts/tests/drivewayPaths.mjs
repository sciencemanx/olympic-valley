import assert from "node:assert/strict";
import * as T from "three";
import { drivewayPaths } from "../../src/drivewayPaths.js";

// Synthetic north-side house, road east into a feeder. No coarse raster,
// renderer or network required. The wall's outward normal points south.
function sample({
  id = 1,
  x = 0,
  y = 15,
  gap = false,
  slope = 0,
  wall = false,
  reverse = false,
  name = "LOCAL RD",
  garage = true,
} = {}) {
  const p = (a, b) => [x + a, y + b];
  const roads = [
    { name, xy: [p(-40, -15), p(0, -15), p(40, -15)] },
    { name: "OLYMPIC VALLEY RD", xy: [p(40, -15), p(40, -50)] },
  ];
  if (reverse) roads[0].xy.reverse();
  const position = new Float32Array(18);
  position.set([x - 7, 0, -y + (wall ? 7 : 0), x + 7, 0, -y + (wall ? 7 : 0)]);
  const world = {
    grade: (e) => e * slope,
    pavingAt: (e, n) =>
      +(Math.abs(e - x) < 4.8 && (!gap || Math.abs(n - y + 7) > 1.1)),
  };
  const w = { point: (u, d) => p(u, -d), facing: 1, distance: 15 };
  const reports = [{ id, openings: [{ garage, w, u: 0 }] }];
  const models = {
    world,
    reports,
    authored: new Set([2]),
    sides: {
      geometry: {
        attributes: {
          position: new T.BufferAttribute(position, 3),
          uv: new T.BufferAttribute(new Float32Array(12), 2),
        },
      },
    },
  };
  const result = [];
  drivewayPaths(models, roads, (points, meta) =>
    result.push({ points, ...meta }),
  );
  return result;
}

for (const reverse of [true, false]) {
  const result = sample({ reverse });
  assert.equal(result.length, 4);
  const unique = new Set();
  for (const { points, kind, phase } of result) {
    assert.equal(kind, "drive");
    const incoming = points[0][1] < 3;
    const end = incoming ? points[0] : points.at(-1);
    const start = incoming ? points.at(-1) : points[0];
    assert.deepEqual(start, [0, 13.6]);
    assert.equal(phase, end[0] > 0 ? 1 : 2);
    assert.equal(Math.sign(end[1]), Math.sign(end[0]) * (incoming ? 1 : -1));
    for (let i = 1; i < points.length; i++) {
      const [x, y] = points[i],
        [a, b] = points[i - 1];
      const d = Math.hypot(x - a, y - b);
      assert(d > 0.05 && d < 1.35);
      assert(Math.abs(x) < 4.8 || Math.abs(y) < 3.15);
    }
    unique.add([phase, incoming].join(","));
  }
  assert.equal(unique.size, 4);
}
for (const unsafe of [
  { id: 2 },
  { garage: false },
  { wall: true },
  { gap: true },
  { slope: 1 },
  { x: 1600, y: 1040 },
  { x: 1820, y: 260 },
  { name: "PAINTED ROCK CT" },
  { name: "RIVER RD" },
])
  assert.deepEqual(sample(unsafe), [], JSON.stringify(unsafe));
console.log(
  "Verified driveway turn orientation, feeder preference, pavement, obstacles and exclusions.",
);
