import assert from "node:assert/strict";
import * as T from "three";
import { forest, forestClimate, updateForest } from "../../src/forest.js";

// Exercise the placement and draw selection independently of WebGL. The
// viewer test checks that the canvas atlas and shaders render in a browser.
const original = globalThis.document;
const ctx = new Proxy({}, { get: () => () => {} });
globalThis.document = { createElement: () => ({ getContext: () => ctx }) };
const sites = [];
for (let x = -280; x <= 280; x += 10)
  for (let z = -280; z <= 280; z += 10)
    sites.push(x, 74, z, 14 + Math.abs((x - z) % 22), 3.3);
let trees;
try {
  trees = forest(new Float32Array(sites));
} finally {
  if (original === undefined) delete globalThis.document;
  else globalThis.document = original;
}
const origin = new T.Vector3(0, 74, 0),
  eye = new T.Vector3(1, 85, 1);
forestClimate(trees, "winter", 0.64);
updateForest(trees, origin, 24, eye);
const { far, batches, deciduous, anchor } = trees.userData;
assert.equal(far.geometry.attributes.position.count, sites.length / 5);
assert(deciduous.every((g) => g.drawRange.count < g.attributes.position.count));
const active = () =>
  trees.children.filter((m) => m.isInstancedMesh && m.visible);
const meshSites = new Set();
const matrix = new T.Matrix4();
let caps = 0;
for (const mesh of active()) {
  const snow = mesh.children[0];
  if (snow?.visible) {
    assert.equal(mesh.userData.level, 0);
    assert.equal(snow.instanceMatrix, mesh.instanceMatrix);
    assert(snow.count <= mesh.count);
    assert(snow.geometry.index.count > 0);
    assert(snow.geometry.attributes.position.array.every(Number.isFinite));
    caps += snow.count;
  }
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, matrix);
    const m = matrix.elements,
      id = [m[12], m[13], m[14], m[5]].join("/");
    assert(!meshSites.has(id));
    meshSites.add(id);
    if (i < (snow?.count ?? 0))
      assert(
        Math.hypot(m[12] - eye.x, m[13] + m[5] * 0.55 - eye.y, m[14] - eye.z) <
          47,
      );
  }
}
assert(caps > 0 && caps < meshSites.size);
for (let i = 0; i < sites.length; i += 5) {
  const [x, y, z, h] = sites.slice(i, i + 4);
  const d = Math.hypot(x - anchor.x, y + h * 0.55 - anchor.y, z - anchor.z);
  assert.equal(meshSites.has([x, y, z, h].join("/")), d < 163);
}
// Small movement and season changes should not re-upload the transforms.
const versions = active().map((m) => m.instanceMatrix.version);
forestClimate(trees, "summer", 0);
updateForest(trees, origin, 24, eye.clone().addScalar(1));
assert.deepEqual(
  active().map((m) => m.instanceMatrix.version),
  versions,
);
assert(batches.every((b) => !b.caps?.visible));
assert(deciduous.every((g) => g.drawRange.count === Infinity));
updateForest(trees, origin, 780, new T.Vector3(0, 850, 0));
assert.equal(active().length, 0);
assert(far.visible);
forestClimate(trees, "winter", 0.64);
updateForest(trees, origin, 24, eye);
assert.equal(
  active().reduce((n, m) => n + m.count, 0),
  meshSites.size,
);
console.log(
  "Forest verified",
  sites.length / 5,
  "peaks,",
  meshSites.size,
  "branch meshes,",
  caps,
  "trees with snow, summer reset and distance cutoffs.",
);
