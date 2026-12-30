import assert from "node:assert/strict";
import * as T from "three";
import { canopyLoad } from "../../src/weather.js";
import {
  crownRange,
  forest,
  forestClimate,
  updateForest,
} from "../../src/forest.js";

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
assert.equal(crownRange(6), 292);
assert.equal(crownRange(22), 394);
assert.equal(crownRange(60), 515);
assert.equal(far.material.uniforms.crowns.value.image.width, 8 * 96);
assert.equal(far.material.uniforms.crowns.value.image.height, 6 * 160);
assert.equal(trees.userData.leafy.map.image.width, 2048);
assert.deepEqual(
  new Set(active().map((m) => m.userData.level)),
  new Set([0, 1, 2]),
);
const meshSites = new Set();
const matrix = new T.Matrix4();
let caps = 0;
for (const mesh of active()) {
  const snow = mesh.children[0];
  if (snow?.visible) {
    assert(mesh.userData.level < 2);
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
          119,
      );
  }
}
assert(caps > 0 && caps < meshSites.size);
for (let i = 0; i < sites.length; i += 5) {
  const [x, y, z, h] = sites.slice(i, i + 4);
  const d = Math.hypot(x - anchor.x, y + h * 0.55 - anchor.y, z - anchor.z);
  assert.equal(meshSites.has([x, y, z, h].join("/")), d < crownRange(h));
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
// The offscreen portion can still cast shadows, but its snow triangles
// should be skipped. Turning in place needs to restore the new sector.
const camera = new T.PerspectiveCamera(46, 1.52, 0.36, 2500);
camera.position.copy(eye);
const shown = () => {
  camera.updateMatrixWorld();
  updateForest(trees, origin, 24, eye, camera);
  return new Set(batches.flatMap((b) => (b.caps?.visible ? b.close : [])));
};
const front = shown();
assert(front.size > 0 && front.size < caps);
camera.rotation.y = Math.PI;
const back = shown();
assert([...front].some((id) => !back.has(id)));
assert([...back].some((id) => !front.has(id)));
// Some offscreen trees do not cast at this camera radius. The retained
// set must still include every visible tree as well as every caster.
assert(active().reduce((n, m) => n + m.count, 0) < meshSites.size);
const checkCoverage = () => {
  const submitted = new Set();
  for (const b of batches)
    for (const id of [...b.close, ...b.ids]) submitted.add(id);
  const frustum = new T.Frustum().setFromProjectionMatrix(
    camera.projectionMatrix.clone().multiply(camera.matrixWorldInverse),
  );
  for (let i = 0; i < sites.length / 5; i++) {
    const center = new T.Vector3().fromBufferAttribute(
      trees.userData.centers,
      i,
    );
    const h = sites[i * 5 + 3];
    const d = center.distanceTo(eye);
    if (d >= crownRange(h)) continue;
    const casts =
      trees.userData.shadows > 0 &&
      d < (trees.userData.shadows === 1 ? 53 + 0.86 * h : 126 + 1.56 * h);
    if (casts || frustum.intersectsSphere(new T.Sphere(center, h * 0.6)))
      assert(submitted.has(i));
  }
};
checkCoverage();
for (const radius of [80, 205, 24]) {
  updateForest(trees, origin, radius, eye, camera);
  checkCoverage();
}
const state = {
  snow: 0.64,
  canopy: "auto",
  storm: "plowed",
  refill: 3,
  residual: 47,
};
const load = (values) => canopyLoad({ ...state, ...values });
assert(load({ storm: "fresh" }) > load({}));
assert(load({}) > load({ storm: "drift" }));
assert(load({ storm: "drift" }) > load({ storm: "thaw" }));
assert.equal(load({ canopy: "shed" }), 0);
assert(load({ canopy: "light" }) < load({}));
assert(load({ canopy: "heavy" }) > load({}));
assert.equal(load({ snow: 0, canopy: "heavy" }), 0);
assert(load({ refill: 36 }) > load({}));
assert.equal(load({ residual: 0 }), load({ residual: 60 }));
console.log(
  "Forest verified",
  sites.length / 5,
  "peaks,",
  meshSites.size,
  "branch meshes,",
  caps,
  "trees with snow, summer reset and distance cutoffs.",
);
