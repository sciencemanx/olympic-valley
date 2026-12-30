import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import * as T from "three";
import { torch } from "../../src/torch.js";

const read = (file) => readFileSync(new URL("../../" + file, import.meta.url));
const survey = JSON.parse(read("dossiers/streets/torch.json"));
const approval = JSON.parse(read("reviews/torch.json"));
assert.equal(approval.approved, true);
assert.equal(
  new Set([approval.researcher, approval.builder, approval.reviewer]).size,
  3,
);
for (const ext of ["md", "json"]) {
  const hash = createHash("sha256")
    .update(read("dossiers/streets/torch." + ext))
    .digest("hex");
  assert.equal(hash, approval.inputs[ext]);
}
const anchor = new T.Group();
const {
  originENU: [x, y, z],
  axisDegreesCCWFromEast,
} = survey.fit.north;
anchor.position.set(x, z, -y);
anchor.rotation.y = T.MathUtils.degToRad(axisDegreesCCWFromEast);
const fixture = torch();
anchor.add(fixture);
const [e, n, h] = survey.placement.surfaceCenterENU;
assert(
  fixture
    .getWorldPosition(new T.Vector3())
    .distanceTo(new T.Vector3(e, h, -n)) < 0.01,
);
const bowl = fixture.getObjectByName("Shallow steel cauldron");
const flame = fixture.getObjectByName("Simulated torch flame");
const tripod = fixture.getObjectByName("Braced tripod");
const size = new T.Box3().setFromObject(bowl, true).getSize(new T.Vector3());
assert(size.x > 2 && size.x < 2.2 && size.y < 0.3);
assert.equal(tripod.count, 12);
fixture.userData.flame(0, false);
assert(!flame.visible && bowl.visible && tripod.visible);
assert.equal(bowl.material.emissive.getHex(), 0);
fixture.userData.flame(3.75, true);
assert(flame.visible && bowl.material.emissive.r > 0);
assert.equal(flame.material.uniforms.seconds.value, 3.75);
console.log("Verified north torch fit, rim, supports, lit and unlit display.");
