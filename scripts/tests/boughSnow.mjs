// Pure geometry and material checks, independent of the renderer.
import assert from "node:assert/strict";
import * as T from "three";
import {
  snowMaterial,
  snowPillows,
  smoothPillows,
} from "../../src/boughSnow.js";

const branches = Array.from({ length: 85 }, (_, i) => {
  const length = 1.11 - i * 0.012,
    y = 0.18 + i * 0.009;
  const skirt = [0.132, 0.092, 0.115, 0.158][i % 4];
  return {
    a: i * 2.39996,
    length,
    skirt,
    y,
    tip: y + length * (0.044 - 0.00191 * i),
    snow: 0.35 + (0.54 * ((i * 239) % 67)) / 67,
  };
});
const read = (p, i) => new T.Vector3().fromBufferAttribute(p, i);
function verify(level, variant) {
  const g = snowPillows(branches, variant, level);
  const { position: p, normal, color, drift } = g.attributes;
  assert(g.index.count / 3 <= (level ? 960 : 2000));
  assert.deepEqual(
    p.array,
    snowPillows(branches, variant, level).attributes.position.array,
  );
  assert.notDeepEqual(
    p.array,
    snowPillows(branches, variant + 1, level).attributes.position.array,
  );
  checkSurface(g);
  if (!level) {
    const smooth = smoothPillows(g);
    assert.equal(smooth.index.count, 4 * g.index.count);
    assert.equal(smooth.attributes.position.count, p.count + g.index.count / 2);
    assert.deepEqual(
      smooth.attributes.drift.array.subarray(0, drift.array.length),
      drift.array,
    );
    assert.notDeepEqual(
      smooth.attributes.position.array.subarray(0, p.array.length),
      p.array,
    );
    checkSurface(smooth);
  }
  const selected = new Map();
  let lobes = 0;
  for (let i = 0; i < p.count;) {
    lobes++;
    const anchor = read(drift, i);
    let end = i + 1;
    while (end < p.count && anchor.equals(read(drift, end))) end++;
    assert.equal((end - i - 2) % 6, 0);
    const branch = branches.findIndex(
      ({ a }) =>
        Math.abs(anchor.x * Math.sin(a) - anchor.z * Math.cos(a)) < 1e-6,
    );
    assert(branch >= 0);
    const b = branches[branch];
    const folded = level ? 0.81 * b.length * b.skirt : 0;
    const u = (p) => (p.x * Math.cos(b.a) + p.z * Math.sin(b.a)) / b.length;
    const f = u(anchor);
    assert(f > 0 && f < 1);
    assert(Math.abs(anchor.y - (b.y + (b.tip - b.y) * f - folded)) < 1e-6);
    selected.set(branch, drift.getW(i));
    for (let j = i; j < end; j++) {
      assert.equal(drift.getW(i), drift.getW(j));
      assert(Math.abs(read(normal, j).length() - 1) < 1e-5);
    }
    // The continuous crest and keel must straddle the pivot. The affine
    // scale around that pivot therefore retains contact throughout melt.
    let k = i + 1;
    while (k + 6 < end - 1 && u(read(p, k + 6)) < f) k += 6;
    const t = (f - u(read(p, k))) / (u(read(p, k + 6)) - u(read(p, k)));
    assert(t > 0 && t < 1);
    const at = (off) =>
      T.MathUtils.lerp(p.getY(k + off), p.getY(k + 6 + off), t);
    assert(at(0) > anchor.y && at(3) < anchor.y);
    assert(normal.getY(k) > 0 && normal.getY(k + 3) < 0);
    assert(color.getX(k) > color.getX(k + 3));
    i = end;
  }
  assert.equal(lobes, level ? 40 : 48);
  assert.equal(selected.size, 40);
  return selected;
}

// Shoot up and down from each actual melt pivot against its own shell.
function checkSurface(g) {
  const { position: p, drift, normal, color } = g.attributes;
  const hits = new Map();
  const up = new T.Vector3(0, 1, 0),
    origin = new T.Vector3(),
    hit = new T.Vector3(),
    ray = new T.Ray(origin, up);
  const indices = g.index.array,
    edges = new Set();
  for (let i = 0; i < indices.length; i += 3) {
    const [a, b, c] = indices.subarray(i, i + 3);
    const face = new T.Triangle(read(p, a), read(p, b), read(p, c));
    assert(face.getArea() > 1e-9);
    origin.fromBufferAttribute(drift, a);
    const key = origin.toArray().join(",");
    let bits = hits.get(key) || 0;
    if (
      !(bits & 1) &&
      ray.intersectTriangle(face.a, face.b, face.c, false, hit)
    )
      bits |= 1;
    up.y = -1;
    if (
      !(bits & 2) &&
      ray.intersectTriangle(face.a, face.b, face.c, false, hit)
    )
      bits |= 2;
    up.y = 1;
    hits.set(key, bits);
    for (const [u, v] of [
      [a, b],
      [b, c],
      [c, a],
    ]) {
      assert(read(drift, u).equals(read(drift, v)));
      const forward = u * p.count + v,
        reverse = v * p.count + u;
      assert(!edges.has(forward));
      if (!edges.delete(reverse)) edges.add(forward);
    }
  }
  assert.equal(edges.size, 0);
  for (const [key, bits] of hits)
    assert.equal(bits, 3, "pivot outside shell at " + key);
  for (let i = 0; i < p.count; i++) {
    assert(Math.abs(read(normal, i).length() - 1) < 1e-5);
    assert(Number.isFinite(read(color, i).length()));
  }
}

for (let i = 0; i < 12; i++) assert.deepEqual(verify(0, i), verify(1, i));
assert.equal(snowPillows([], 0).index.count, 0);
const climate = { value: new T.Vector4(0, 0, 1, 0.75) };
const shader = { ...T.ShaderLib.lambert, uniforms: {} };
snowMaterial(climate).onBeforeCompile(shader);
assert.equal(shader.uniforms.forestWeather, climate);
assert(shader.uniforms.boughPowder.value.generateMipmaps);
assert(shader.vertexShader.includes("position-drift.xyz"));
console.log(
  "Verified 12 bough variants across three tiers, melt pivot containment, closed surfaces and triangle budgets.",
);
