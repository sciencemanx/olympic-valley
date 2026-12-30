import assert from "node:assert/strict";
import * as T from "three";
import { understory } from "../../src/understory.js";

const camera = new T.Vector3(0, 8, 0);
const world = {
  grade(x, n) {
    return 1 + x * 0.003 + n * 0.005;
  },
  habitat(x, n) {
    return {
      water: x < -68 ? 1 : 0,
      road: n < -69 ? 1 : 0,
      house: x > 70 ? 1 : 0,
      paved: n > 68 ? 1 : 0,
      wet: x < 0 ? 0.92 : 0.08,
      shade: n < 0 ? 0.55 : 0,
      forest: n < 0 ? 0.84 : 0,
      rock: x > 45 ? 0.9 : 0,
    };
  },
};
const roads = [
  {
    name: "WINDING CREEK RD",
    xy: [
      [-100, 6],
      [100, 6],
    ],
  },
];
const water = [
  {
    name: "Truckee River",
    xy: [
      [-31, -100],
      [-31, 100],
    ],
  },
];
const plants = understory(world, {}, roads, water);
const update = plants.userData.update;
update(camera, "summer", 0);
const matrices = () =>
  plants.children.map((mesh) =>
    mesh.instanceMatrix.array.slice(0, mesh.count * 16),
  );
const snapshot = matrices();
assert.equal(plants.children.length, 6);
const point = new T.Vector3(),
  m = new T.Matrix4();
const occupied = new Set();
for (const mesh of plants.children) {
  assert(mesh.count > 0 && mesh.count <= mesh.instanceMatrix.count);
  for (let i = 0; i < mesh.count; i++) {
    mesh.getMatrixAt(i, m);
    point.setFromMatrixPosition(m);
    const x = point.x,
      n = -point.z;
    assert(Math.abs(world.grade(x, n) - point.y) < 1e-4);
    assert(x >= -68 && x <= 70 && n >= -69 && n <= 68);
    assert(Math.abs(n - 6) >= 7.2 && Math.abs(x + 31) >= 10);
    const id = [x, n].join("/");
    assert(!occupied.has(id));
    occupied.add(id);
    if (mesh.name === "Deadwood") assert(n < 0);
  }
}
// Add one surveyed trunk across each fallen log and re-evaluate placements.
const logs = plants.getObjectByName("Deadwood");
const peaks = [];
for (let i = 0; i < logs.count; i++) {
  logs.getMatrixAt(i, m);
  point.setFromMatrixPosition(m);
  peaks.push(point.x + 1, point.y, point.z, 10, 2);
}
const wooded = understory(
  world,
  { peaks: new Float32Array(peaks) },
  roads,
  water,
);
wooded.userData.update(camera, "summer", 0);
assert.equal(wooded.getObjectByName("Deadwood").count, 0);
update(camera, "winter", 1);
for (const child of plants.children)
  assert.equal(
    child.visible,
    ["Granite", "Deadwood", "Scrub"].includes(child.name),
  );
update(new T.Vector3(0, 150, 0), "summer", 0);
assert(plants.children.every((mesh) => !mesh.visible));
update(new T.Vector3(450, 5, -200), "autumn", 0.3);
update(camera, "summer", 0);
assert.deepEqual(matrices(), snapshot);
const open = {
  ...world,
  habitat() {
    return {
      water: 0,
      road: 0,
      house: 0,
      paved: 0,
      wet: 0,
      shade: 0,
      forest: 0,
      rock: 0,
    };
  },
};
for (const [x, n, x0, n0, x1, n1] of [
  [1620, 1053, 1590, 1027, 1641, 1071],
  [1821, 407, 1684, 286, 1853, 471],
  [821, 471, 805, 466, 839, 484],
]) {
  const scene = understory(open, {}, [], []);
  scene.userData.update(new T.Vector3(x, 12, -n), "summer", 0);
  for (const mesh of scene.children)
    for (let i = 0; i < mesh.count; i++) {
      mesh.getMatrixAt(i, m);
      point.setFromMatrixPosition(m);
      assert(point.x < x0 || point.x > x1 || -point.z < n0 || -point.z > n1);
    }
}
// The viewer passes the lens for culling and the denser near layer. Check
// that turns and climate changes cannot re-seed the grass or expose a road.
const lens = new T.PerspectiveCamera(53, 1.75, 0.3, 4000);
const blades = plants.getObjectByName("Grass blades");
function look(scene, x, n, az = 0, snow = 0) {
  lens.position.set(x, world.grade(x, n) + 4, -n);
  lens.lookAt(x + 12 * Math.sin(az), world.grade(x, n), -n - 12 * Math.cos(az));
  lens.updateMatrixWorld();
  scene.userData.update(lens.position, "summer", snow, lens);
}
look(plants, -23, 7);
const grassMatrices = () =>
  blades.instanceMatrix.array.slice(0, blades.count * 16);
const grassSnapshot = grassMatrices();
assert(blades.visible && blades.count > 100 && blades.count <= 9100);
let count = 0;
plants.traverseVisible((mesh) => {
  if (mesh.isInstancedMesh)
    count += (mesh.count * mesh.geometry.attributes.position.count) / 3;
});
assert(count < 100000);
for (let i = 0; i < blades.count; i++) {
  blades.getMatrixAt(i, m);
  point.setFromMatrixPosition(m);
  assert(Math.abs(point.z + 6) >= 7.2 && Math.abs(point.x + 31) >= 10);
  assert(Math.abs(point.y - world.grade(point.x, -point.z)) < 1e-4);
}
look(plants, -23, 7, Math.PI);
assert.notDeepEqual(grassMatrices(), grassSnapshot);
look(plants, -23, 7, 0, 0.6);
assert(!blades.visible);
look(plants, -23, 7);
assert.deepEqual(grassMatrices(), grassSnapshot);
const frontage = understory(open, {}, [], []);
look(frontage, 1618, 1032);
const lawn = frontage.getObjectByName("Grass blades");
assert(lawn.count > 500);
for (let i = 0; i < lawn.count; i++) {
  lawn.getMatrixAt(i, m);
  point.setFromMatrixPosition(m);
  const x = point.x,
    n = -point.z;
  if (x < 1590 || x > 1641 || n < 1027 || n > 1071) continue;
  assert(n > 1034 && n < 1046.5 && x > 1609);
  assert(Math.abs(x - 1616.3 - 0.72 * (n - 1032.64)) > 1.1);
}
console.log(
  "Understory verified",
  occupied.size,
  "distinct placements, six families, exclusion masks, snow, range and deterministic returns.",
);
