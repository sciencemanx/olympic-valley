import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as T from "three";
import { signals } from "../../src/signals.js";

const read = (path) => readFileSync(new URL("../../" + path, import.meta.url));
const approval = JSON.parse(read("reviews/signals.json"));
assert.equal(approval.approved, true);
for (const ext of ["md", "json"]) {
  const digest = createHash("sha256")
    .update(read("dossiers/streets/signals." + ext))
    .digest("hex");
  assert.equal(digest, approval.inputs[ext]);
}
const survey = JSON.parse(
  read("dossiers/streets/signals.json"),
).geometryEstimates;
const model = signals({
  grade: (e, n) =>
    survey.masts.find(({ base: [x, y] }) => Math.hypot(x - e, y - n) < 0.1)
      ?.base[2] ?? 64.4,
});
assert.ok(model.isGroup && model.children.length < 8);
for (const mesh of model.children) {
  assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite));
  if (mesh.isInstancedMesh)
    assert.ok(mesh.instanceMatrix.array.every(Number.isFinite));
}
const find = (name) => model.getObjectByName(name);
assert.equal(find("Visors").count, 46);
assert.equal(find("Red left arrows").count, 5);
assert.equal(find("Circular aspects").count, 8);
const boxes = find("Backplates and housings");
const heads = [],
  lamps = [];
for (let i = 0; i < boxes.count; i++) {
  const m = new T.Matrix4(),
    rgb = new T.Color();
  boxes.getMatrixAt(i, m);
  boxes.getColorAt(i, rgb);
  const center = new T.Vector3().setFromMatrixPosition(m);
  const normal = new T.Vector3(0, 0, 1).transformDirection(m);
  if (rgb.getHex() === 0xffb530) heads.push({ center, normal });
  if (rgb.getHex() === 0xede8ce) lamps.push(center);
}
assert.equal(lamps.length, 4);
assert.equal(heads.length, 15);
const toWorld = ([e, n, h]) => new T.Vector3(e, h, -n);
const facing = (normal, bearing) =>
  Math.abs((Math.atan2(normal.x, -normal.z) * 180) / Math.PI - bearing + 360) %
  360;
for (const mast of survey.masts) {
  const origin = toWorld(mast.base);
  assert.ok(lamps.some((p) => p.distanceTo(toWorld(mast.lamp)) < 0.15));
  const axis = toWorld(mast.tip).sub(origin).setY(0).normalize();
  for (const offset of mast.headOffsets) {
    const i = heads.findIndex(({ center, normal }) => {
      const delta = center.clone().sub(origin);
      const error = facing(normal, mast.facesGrid);
      return (
        delta.y > 5 &&
        Math.min(error, 360 - error) < 0.01 &&
        Math.abs(delta.dot(axis) - offset) < 0.15 &&
        delta.setY(0).distanceTo(axis.clone().multiplyScalar(offset)) < 0.5
      );
    });
    assert.notEqual(i, -1, mast.id + " arm at " + offset);
    heads.splice(i, 1);
  }
  for (const [, bearing] of mast.low) {
    const target = origin
      .clone()
      .add(new T.Vector3(0, survey.lowHeadCenterAGL, 0));
    const i = heads.findIndex(({ center, normal }) => {
      const error = facing(normal, bearing);
      return (
        Math.min(error, 360 - error) < 0.01 && center.distanceTo(target) < 0.75
      );
    });
    assert.notEqual(i, -1, mast.id + " lower head facing " + bearing);
    heads.splice(i, 1);
  }
}
assert.equal(heads.length, 0);
console.log(
  "Four masts, four lamps, all 15 head positions and bearings, and 13 observed indications passed",
);

// Both examples are inside an asphalt flare beyond the county buffer.
// The measured tree to the east of the spur must stay in the forest.
const { offJunction } = await import("../../src/streets.js");
const roots = new Float32Array([
  1835.5, 64, -305.5, 19, 2, 1848.5, 64, -304.5, 20, 2, 1853.5, 64, -268.5, 18,
  2,
]);
assert.deepEqual(Array.from(offJunction(roots)), [1853.5, 64, -268.5, 18, 2]);
