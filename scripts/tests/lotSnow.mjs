// Run with node scripts/tests/lotSnow.mjs after publishing both lots.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { lotSnow } from "../../src/lotSnow.js";

const loader = new GLTFLoader();
for (const apn of ["096-630-017-000", "096-230-036-000"]) {
  const dir = "dist/lot/" + apn + "/";
  const { levels } = JSON.parse(readFileSync(dir + "model.json", "utf8"));
  const house = apn.startsWith("096-630");
  for (const [lod, level] of levels.entries()) {
    const data = readFileSync(dir + level.file);
    const { scene } = await loader.parseAsync(
      data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength),
      "",
    );
    scene.getObjectByName("Driveway")?.removeFromParent();
    const group = lotSnow(scene, lod);
    const update = group.userData.update;
    update(0);
    assert.equal(group.visible, false);
    update(1, "fresh");
    if (lod === 3) {
      assert.equal(group.children.length, 0);
      continue;
    }
    assert.equal(group.visible, true);
    assert.equal(group.children.length, 1);
    const [mesh] = group.children;
    const geometry = mesh.geometry;
    assert(mesh.castShadow && mesh.receiveShadow);
    const triangles = geometry.index.count / 3;
    assert(triangles > 0 && triangles < [50000, 20000, 8000][lod]);
    assert(
      geometry.index.array.every((i) => i < geometry.attributes.position.count),
    );
    for (const attr of [
      ...Object.values(geometry.attributes),
      ...geometry.morphAttributes.position,
    ])
      assert(attr.array.every(Number.isFinite));
    // Probe the house spine or the middle of the store's long hip.
    const [x, n, h] = house ? [1620.2, 1054.34, 84.66] : [1820, 410.24, 68.59];
    const ray = new T.Raycaster(
      new T.Vector3(x, 100, -n),
      new T.Vector3(0, -1, 0),
    );
    const hit = (amount, stage) => {
      update(amount, stage);
      return ray.intersectObject(mesh)[0]?.point.y;
    };
    const full = hit(1, "fresh");
    assert(full > h + 0.07 && full < h + 0.95);
    assert.equal(hit(1, "plowed"), full);
    assert(hit(0.8, "thaw") < hit(0.8, "fresh"));
    assert(hit(1, "drift") > full);
    assert.equal(mesh.geometry, geometry);
    if (!lod && house) {
      // Open north deck and its narrow handrail, plus the sheltered
      // porch where the lower stone surface must remain clear.
      function sample(x, y) {
        const a = (1.7 * Math.PI) / 180;
        ray.ray.origin.set(
          1620.2 + x * Math.cos(a) - y * Math.sin(a),
          100,
          -1054.34 - x * Math.sin(a) - y * Math.cos(a),
        );
        return ray.intersectObject(mesh).map((r) => r.point.y);
      }
      update(1, "fresh");
      assert(sample(10.1, 6.2).some((y) => y > 77.3 && y < 77.9));
      assert(sample(10.1, 7.56).some((y) => y > 78.29 && y < 78.5));
      assert(sample(-4.4, -6.1).every((y) => y > 80));
      const repeated = lotSnow(scene, lod).children[0].geometry;
      assert.deepEqual(
        repeated.attributes.position.array,
        geometry.attributes.position.array,
      );
    }
    console.log(apn, lod, triangles, "triangles");
  }
}
