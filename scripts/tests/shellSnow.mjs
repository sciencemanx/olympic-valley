// Run after building the context mesh and publishing the detailed lots.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { shellSnow } from "../../src/shellSnow.js";

const read = (name) => readFileSync("dist/" + name);
const json = (name) => JSON.parse(read(name + ".json"));
const reports = json("buildings"),
  ranges = json("ranges");
const authored = new Set(
  json("map")
    .sites.filter((r) => r.apn)
    // A survey can be staged with a null manifest before its lot is published.
    .map((r) => json("lot/" + r.apn + "/model"))
    .filter(Boolean)
    .map((model) => model.object),
);
const source = new T.BufferGeometry();
for (const [key, name, Type] of [
  ["position", "tops", Float32Array],
  ["uv", "top-uv", Float32Array],
  ["color", "roof-colors", Uint8Array],
]) {
  const bytes = read(name + ".bin");
  source.setAttribute(
    key,
    new T.BufferAttribute(
      new Type(
        bytes.buffer,
        bytes.byteOffset,
        bytes.byteLength / Type.BYTES_PER_ELEMENT,
      ),
      key === "uv" ? 2 : 3,
      key === "color",
    ),
  );
}
source.computeVertexNormals();
const { position: p, uv } = source.attributes;
function batch(reports) {
  const tops = new T.Mesh(source);
  const update = shellSnow({ tops, reports, ranges, authored });
  assert.equal(tops.children.length, 1);
  const [mesh] = tops.children;
  assert(mesh.castShadow && mesh.receiveShadow && !mesh.visible);
  return { mesh, update };
}

// Test every published run at full detail in separate nearby groups,
// including buildings where the clipped soffit has no triangles.
const buckets = new Map();
for (const r of reports) {
  const key = [r.xy[0], r.peak, -r.xy[1]]
    .map((x) => Math.round(x / 300) * 300)
    .join(",");
  if (!buckets.has(key)) buckets.set(key, []);
  buckets.get(key).push(r);
}
let roofs = 0,
  edges = 0;
for (const [key, rows] of buckets) {
  const { mesh, update } = batch(rows);
  update(1, "fresh", new T.Vector3(...key.split(",").map(Number)));
  let v = 0,
    i = 0;
  for (const { id } of rows) {
    if (authored.has(id)) continue;
    roofs++;
    const [first, count] = ranges[id][0],
      end = first + count;
    const { position, color } = mesh.geometry.attributes;
    let j = first;
    // Read the raised top, followed by two shaded bands per vertical edge.
    for (; j < end && uv.getX(j) > -9999; j++, v++, i++) {
      assert.equal(position.getX(v), p.getX(j));
      assert.equal(position.getZ(v), p.getZ(j));
      const h = position.getY(v) - p.getY(j);
      assert(h > 0.35 && h < 0.44);
    }
    const firstEdge = v;
    for (
      ;
      j < end &&
      p.getX(j + 1) === p.getX(j + 2) &&
      p.getZ(j + 1) === p.getZ(j + 2);
      j += 6, v += 3, i += 12
    ) {
      edges++;
      assert.equal(position.getX(v), p.getX(j));
      assert.equal(position.getZ(v), p.getZ(j));
      assert(position.getY(v) > p.getY(j) + 0.35);
      assert(position.getY(v + 1) > p.getY(j) + 0.2);
      assert(Math.abs(position.getY(v + 2) - p.getY(j)) < 0.01);
      assert(
        color.getZ(v) > color.getZ(v + 1) &&
          color.getZ(v + 1) > color.getZ(v + 2),
      );
    }
    assert(v > firstEdge);
    assert.equal(mesh.geometry.index.array[i - 1], firstEdge + 2);
  }
  assert.equal(mesh.visible, i > 0);
  if (i) {
    const g = mesh.geometry;
    assert.equal(g.drawRange.count, i);
    assert(g.index.array.subarray(0, i).every((index) => index < v));
    assert(
      g.attributes.position.array.subarray(0, v * 3).every(Number.isFinite),
    );
    // Narrow notches must not turn the rolled shoulder inside out.
    const { position, normal } = g.attributes,
      ids = g.index.array;
    const a = new T.Vector3(),
      b = a.clone(),
      c = a.clone(),
      n = a.clone(),
      tmp = a.clone();
    for (let j = 0; j < i; j += 3) {
      a.fromBufferAttribute(position, ids[j]);
      b.fromBufferAttribute(position, ids[j + 1]).sub(a);
      c.fromBufferAttribute(position, ids[j + 2]).sub(a);
      n.fromBufferAttribute(normal, ids[j])
        .add(tmp.fromBufferAttribute(normal, ids[j + 1]))
        .add(tmp.fromBufferAttribute(normal, ids[j + 2]));
      assert(b.cross(c).dot(n) > 0);
    }
    g.dispose();
  }
  mesh.material.dispose();
}
assert.equal(roofs, reports.length - authored.size);
const camera = new T.Vector3(1600, 83, -1030);
const { mesh, update } = batch(reports);
update(1, "fresh", camera);
const g = mesh.geometry;
const count = g.drawRange.count / 3;
assert(count > 1000 && count < 12000);
const version = g.attributes.position.version;
const top = () => g.attributes.position.getY(0);
const full = top();
update(1, "fresh", camera.clone().addScalar(2));
assert.equal(g.attributes.position.version, version);
update(1, "plowed", camera);
assert.equal(top(), full);
update(1, "drift", camera);
assert(top() > full);
update(0.4, "fresh", camera);
const partial = top();
assert(partial < full);
update(0.4, "thaw", camera);
assert(top() < partial);
assert.equal(mesh.geometry, g);
update(0, "fresh", camera);
assert(!mesh.visible);
update(1, "fresh", new T.Vector3(1600, 5000, -1030));
assert(!mesh.visible);
update(1, "fresh", camera);
assert.equal(top(), full);
console.log({
  roofs,
  edges,
  authoredExcluded: authored.size,
  paintedViewTriangles: count,
});
