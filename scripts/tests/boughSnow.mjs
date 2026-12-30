// Pure geometry and material checks, independent of the renderer.
import assert from "node:assert/strict";
import * as T from "three";
import { boughDeposits, snowMaterial } from "../../src/boughSnow.js";

const centered = {
  a: 0.87,
  y: 0.34,
  tip: 0.394,
  length: 1.04,
  snow: 0.91,
  skirt: 0.097,
  tile: 2,
  width: 0.59,
};
const primary = {
  ...centered,
  primary: true,
  x: 0.18 * Math.cos(centered.a),
  z: 0.18 * Math.sin(centered.a),
};
const at = 0.41;
const twig = {
  x: primary.x + primary.length * at * Math.cos(primary.a),
  z: primary.z + primary.length * at * Math.sin(primary.a),
  y: T.MathUtils.lerp(primary.y, primary.tip, at),
  a: -0.32,
  tip: 0.321,
  length: 0.29,
  snow: 0.95,
  skirt: 0.14,
  tile: 3,
  width: 0.85,
};
const branches = [primary, twig];
const read = (attr, i) => new T.Vector3().fromBufferAttribute(attr, i);
function near(actual, expected) {
  assert(Math.abs(actual - expected) < 2e-6, `${actual} != ${expected}`);
}

// Project an actual point onto the two printed wings in forest.js. Each
// occupies +/-0.58 widths and crosses from the central UV to .007 or .993.
function project(b, p) {
  const c = Math.cos(b.a),
    s = Math.sin(b.a);
  const x = (p.x - (b.x ?? 0)) / b.length,
    z = (p.z - (b.z ?? 0)) / b.length;
  const u = x * c + z * s,
    v = (z * c - x * s) / b.width;
  assert(u >= 0 && u <= 1 && Math.abs(v) <= 0.58);
  return {
    u,
    v,
    atlasU: (u + b.tile) / 4,
    atlasV: ((0.5 + (v * (0.993 - 0.5)) / 0.58) * 256) / 576,
  };
}

function checkSurface(g) {
  const { position: p, shoot } = g.attributes,
    ids = g.index.array;
  const edges = new Map(),
    used = new Set();
  let volume = 0;
  for (let i = 0; i < ids.length; i += 3) {
    const tri = ids.subarray(i, i + 3);
    for (let j = 0; j < 3; j++) {
      const a = tri[j],
        b = tri[(j + 1) % 3];
      assert(a < p.count && a !== b);
      used.add(a);
      assert.equal(Math.floor(shoot.getX(a)), Math.floor(shoot.getX(b)));
      const edge = Math.min(a, b) * p.count + Math.max(a, b);
      // Exactly one incident face per direction, including both end caps.
      const side = a < b ? 1 : 2,
        seen = edges.get(edge) ?? 0;
      assert(!(seen & side), "repeated directed edge");
      edges.set(edge, seen | side);
    }
    const [a, b, c] = Array.from(tri, (j) => read(p, j));
    assert(new T.Triangle(a, b, c).getArea() > 1e-10);
    volume += a.dot(b.cross(c)) / 6;
  }
  assert(volume > 0);
  assert.equal(used.size, p.count);
  for (const directions of edges.values()) assert.equal(directions, 3);
}

function verify(seed, level) {
  const g = boughDeposits(branches, seed, level);
  const { position: p, shoot, drift, normal, color } = g.attributes;
  const repeat = boughDeposits(branches, seed, level);
  for (const attr of [p, shoot, drift, normal, color]) {
    assert.equal(attr.count, p.count);
    assert(attr.array.every(Number.isFinite));
  }
  for (const key of Object.keys(g.attributes))
    assert.deepEqual(g.attributes[key].array, repeat.attributes[key].array);
  assert.deepEqual(g.index.array, repeat.index.array);
  assert.notDeepEqual(
    p.array,
    boughDeposits(branches, seed + 1, level).attributes.position.array,
  );
  checkSurface(g);
  // The leading branch can begin farther down the same radial direction.
  // Translating its root should not reclassify that bough as a twig.
  const plain = boughDeposits([centered], seed, level);
  const spine = plain.attributes.position;
  for (let i = 0; i < spine.count; i++) {
    near(p.getX(i), spine.getX(i) + primary.x);
    near(p.getZ(i), spine.getZ(i) + primary.z);
    near(p.getY(i), spine.getY(i));
  }
  const footprint = [];
  for (const b of branches) {
    let start = 1,
      end = 0,
      rootPivot,
      tipPivot,
      onset,
      above = 0,
      below = 0,
      left = 0,
      right = 0;
    for (let i = 0; i < p.count; i++) {
      if (
        Math.floor(shoot.getX(i)) !== b.tile ||
        Math.abs(shoot.getY(i)) > 1e-6
      )
        continue;
      const u = shoot.getX(i) - b.tile;
      if (u < start) {
        start = u;
        rootPivot = shoot.getZ(i) - b.tile;
      }
      if (u > end) {
        end = u;
        tipPivot = shoot.getZ(i) - b.tile;
      }
    }
    for (let i = 0; i < p.count; i++) {
      if (Math.floor(shoot.getX(i)) !== b.tile) continue;
      const point = read(p, i),
        pivot = read(drift, i);
      const { u, v } = project(b, point),
        spine = project(b, pivot);
      near(spine.v, 0);
      near(pivot.y, T.MathUtils.lerp(b.y, b.tip, spine.u));
      near(shoot.getW(i), b.length);
      near(read(normal, i).length(), 1);
      // The root wing hangs lower than the tip wing. Account for the
      // diagonal between their triangles when checking vertical support.
      const lift = (point.y - T.MathUtils.lerp(b.y, b.tip, u)) / b.length;
      const wing = Math.abs(v) / 0.58;
      const drop = b.skirt * (0.58 * wing + 0.1 * Math.max(0, wing - u));
      assert(Math.abs(lift + drop) < 0.15);
      onset ??= drift.getW(i);
      assert.equal(drift.getW(i), onset);
      // The shader contracts each vertex around its own pivot. The atlas
      // sample must stay on the corresponding needles throughout melt.
      for (const size of [0, 0.43, 1]) {
        const uv = project(b, pivot.clone().lerp(point, size));
        near(
          0.25 * T.MathUtils.lerp(shoot.getZ(i), shoot.getX(i), size),
          uv.atlasU,
        );
        near(((0.5 + 0.85 * shoot.getY(i) * size) * 256) / 576, uv.atlasV);
      }
      left = Math.min(left, v);
      right = Math.max(right, v);
      if (Math.abs(v) > 1e-6) continue;
      // End caps face along the branch. Only test interior sections.
      if (u < start + 0.1 * (end - start) || u > end - 0.1 * (end - start))
        continue;
      assert(Math.abs(lift) < 0.09);
      if (lift > 0) above++;
      else below++;
      assert(normal.getY(i) * Math.sign(lift) > 0.45, "inverted spine normal");
    }
    assert(above && below && left < -0.08 && right > 0.08);
    assert(start < 0.55 && end > 0.75 && onset > -0.5 && onset < 1);
    assert(tipPivot - rootPivot > 0.2 * (end - start));
    footprint.push({ start, end, rootPivot, tipPivot, onset });
  }
  return { footprint, triangles: g.index.count / 3 };
}

for (let seed = 0; seed < 12; seed++) {
  const [fine, nearby, coarse] = [-1, 0, 1].map((tier) => verify(seed, tier));
  assert.deepEqual(fine.footprint, nearby.footprint);
  assert.deepEqual(coarse.footprint, nearby.footprint);
  assert(
    fine.triangles > nearby.triangles && nearby.triangles > coarse.triangles,
  );
  assert(
    fine.triangles <= 1200 &&
      nearby.triangles <= 450 &&
      coarse.triangles <= 220,
  );
}
// A mix of heavily and lightly laden branches must keep the same
// selection and melt timing even when a level has fewer vertices.
const mixed = [0.05, 0.29, 0.56, 0.88].map((snow, tile) => ({
  ...primary,
  tile,
  snow,
}));
for (let seed = 0; seed < 12; seed++) {
  const selected = (level) => {
    const { shoot, drift } = boughDeposits(mixed, seed, level).attributes;
    const loads = new Map();
    for (let i = 0; i < shoot.count; i++)
      loads.set(Math.floor(shoot.getX(i)), drift.getW(i));
    return loads;
  };
  assert.deepEqual(selected(-1), selected(0));
  assert.deepEqual(selected(0), selected(1));
}
assert.equal(boughDeposits([], 0).index.count, 0);
const climate = { value: new T.Vector4(0, 0, 1, 0.75) };
const needles = new T.Texture();
const shader = { ...T.ShaderLib.lambert, uniforms: {} };
snowMaterial(climate, needles).onBeforeCompile(shader);
assert.equal(shader.uniforms.forestWeather, climate);
climate.value.w = 0.11;
assert.equal(shader.uniforms.forestWeather.value.w, 0.11);
assert.equal(shader.uniforms.needleBed.value, needles);
const powder = shader.uniforms.boughPowder.value;
assert(powder.generateMipmaps);
assert.equal(powder.wrapS, T.RepeatWrapping);
assert.equal(powder.wrapT, T.RepeatWrapping);
assert.match(shader.vertexShader, /position\s*-\s*drift\.xyz/);
assert.match(shader.vertexShader, /shoot\.y/);
assert.match(shader.fragmentShader, /textureLod\s*\(\s*needleBed/);
console.log(
  "Bough snow verified across 12 seeds and three tiers, including twig placement, UVs during melt, closed shells and live weather bindings.",
);
