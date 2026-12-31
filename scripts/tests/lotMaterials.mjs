import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as T from "three";
import { pack } from "../lots/pack.mjs";
import { lotMaterial, finishes } from "../lots/materials.mjs";
import { sourceHash } from "../lot-source.mjs";
import { applyExteriorLight } from "../../src/exteriorLight.js";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
// Identical tints must still export different finishes, and multiple colors
// of a finish share a draw. Work in linear light with nested transforms.
const root = new T.Group(),
  layer = new T.Group();
root.position.x = 12;
layer.name = "Window";
root.add(layer);
const pane = new T.PlaneGeometry();
pane.setAttribute(
  "color",
  new T.Float32BufferAttribute(Array(12).fill(0.5), 3),
);
for (const kind of ["wood", "glass", "wood"]) {
  const m = lotMaterial(kind, 0x7793ae);
  m.vertexColors = true;
  layer.add(new T.Mesh(pane, m));
}
const { result, count } = pack(root);
assert.equal(count, 6);
const parts = result.getObjectByName("Window").children;
assert.equal(parts.length, 2);
const lit = parts[1].material;
assert.equal(lit.name, "glass");
assert.equal(parts[0].geometry.attributes.color.count, 12);
assert.equal(parts[1].geometry.attributes.position.getX(0), 11.5);
assert(
  Math.abs(
    parts[1].geometry.attributes.color.getX(0) - new T.Color(0x7793ae).r * 0.5,
  ) < 1e-6,
);
applyExteriorLight(lit);
const color = lit.color.clone();
applyExteriorLight(lit);
assert(lit.color.equals(color) && lit.envMap.isTexture);
assert.equal(applyExteriorLight(lotMaterial("metal")).envMap, lit.envMap);
assert.equal(applyExteriorLight(lotMaterial("wood")).envMap, null);
assert.throws(() => lotMaterial("toString"));
layer.children[0].material.transparent = true;
assert.throws(() => pack(root), /opaque/);

// Inspect actual glTF data without relying on Three's material defaults.
for (const site of read("dist/map.json").sites.filter((s) => s.apn)) {
  const dir = "dist/lot/" + site.apn + "/",
    model = read(dir + "model.json");
  if (!model) continue;
  assert.equal(
    model.sourceSha256,
    sourceHash(site.apn),
    "Stale lot export " + site.apn,
  );
  for (const [lod, level] of model.levels.entries()) {
    const bytes = readFileSync(dir + level.file);
    const g = JSON.parse(bytes.subarray(20, 20 + bytes.readUInt32LE(12)));
    const kinds = g.materials.map((m) => m.name);
    assert.deepEqual(kinds.sort(), level.materials);
    if (!lod && ["painted", "seven"].includes(site.id)) {
      for (const key of ["glass", "paintedMetal", "roof", "wood", "metal"])
        assert(kinds.includes(key));
    }
    for (const m of g.materials) {
      const preset = finishes[m.name];
      const pbr = m.pbrMetallicRoughness;
      assert.equal(pbr.roughnessFactor, preset.roughness);
      assert.equal(pbr.metallicFactor, preset.metalness);
      assert.equal(m.alphaMode ?? "OPAQUE", "OPAQUE");
    }
    const batches = new Set();
    let triangles = 0;
    for (const node of g.nodes.filter((n) => n.mesh !== undefined)) {
      const [prim] = g.meshes[node.mesh].primitives;
      const layer = node.extras.lotLayer;
      const key = layer + "/" + prim.material;
      assert(layer && !batches.has(key));
      batches.add(key);
      const vertices = g.accessors[prim.attributes.POSITION].count;
      assert.equal(vertices, g.accessors[prim.attributes.COLOR_0].count);
      assert.equal(vertices, g.accessors[prim.attributes.NORMAL].count);
      triangles += vertices / 3;
    }
    assert.equal(triangles, level.count);
    console.log(
      site.id,
      lod,
      kinds.length,
      "finishes,",
      batches.size,
      "batches",
    );
  }
}
