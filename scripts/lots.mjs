// Bake approved, deterministic lot generators to independent local GLBs.
import * as T from "three";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import {
  readFileSync,
  writeFileSync,
  mkdirSync,
  renameSync,
  existsSync,
} from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { Terrain } from "../src/world.js";
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const hash = (bytes) => createHash("sha256").update(bytes).digest("hex");
function publish(f, bytes) {
  writeFileSync(f + ".new", bytes);
  renameSync(f + ".new", f);
}
globalThis.FileReader = class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};
const owners = read("surveys/owners.json").lot;
const terrain = { manifest: read("dist/terrain.json"), tiles: {} };
const {
  frame: { bounds, origin, tile },
} = terrain.manifest;
Object.assign(terrain, {
  size: tile,
  left: bounds[0] - origin[0],
  top: bounds[3] - origin[1],
});
function grade(x, y) {
  const k =
    Math.floor((terrain.top - y) / tile) +
    "-" +
    Math.floor((x - terrain.left) / tile);
  const n = terrain.manifest.tiles[k];
  assert(n, "Lot needs staging on fine terrain");
  if (!terrain.tiles[k]) {
    const b = readFileSync("dist/" + k + ".bin");
    terrain.tiles[k] = {
      n,
      h: new Uint16Array(b.buffer, b.byteOffset, b.byteLength / 2),
    };
  }
  return Terrain.prototype.grade.call(terrain, x, y);
}
function pack(root) {
  const batch = new Map(),
    v = new T.Vector3(),
    color = new T.Color();
  root.updateMatrixWorld(true);
  for (const group of root.children)
    group.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      const key = group.name || "Architecture";
      if (!batch.has(key)) batch.set(key, { positions: [], colors: [] });
      const { positions, colors } = batch.get(key);
      const g = mesh.geometry,
        m = mesh.material,
        p = g.attributes.position,
        c = g.attributes.color;
      assert(
        m.color && !m.map && !mesh.isInstancedMesh && !m.transparent,
        "Expected an opaque mesh with one flat color",
      );
      for (let j = 0; j < (g.index?.count ?? p.count); j++) {
        const i = g.index ? g.index.getX(j) : j;
        v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
        positions.push(v.x, v.y, v.z);
        color.copy(m.color);
        if (c && m.vertexColors)
          color.multiply(new T.Color().fromBufferAttribute(c, i));
        colors.push(color.r, color.g, color.b);
      }
    });
  const result = new T.Group(),
    material = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: 0.85,
    });
  let count = 0;
  for (const [key, { positions, colors }] of batch) {
    if (!positions.length) continue;
    const g = new T.BufferGeometry();
    assert(
      positions.length % 9 === 0 &&
        positions.every(Number.isFinite) &&
        colors.every(Number.isFinite),
    );
    g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
    g.computeVertexNormals();
    const obj = new T.Mesh(g, material);
    obj.name = key;
    result.add(obj);
    count += positions.length / 9;
  }
  assert(count > 0 && count < 150000);
  return { result, count };
}
const selected = process.argv[2],
  check = process.argv.includes("--check");
const list = selected
  ? [selected]
  : Object.keys(owners).filter(
      (k) =>
        existsSync("scripts/lots/" + k + ".mjs") &&
        existsSync("reviews/" + k + ".json"),
    );
for (const key of list) {
  const spec = owners[key];
  assert(spec, "Unknown APN");
  const mod = await import("./lots/" + key + ".mjs");
  const receipt = "reviews/" + key + ".json";
  if (!check) {
    const r = read(receipt);
    assert(
      r.apn === key &&
        r.researcher !== r.builder &&
        r.reviewer !== r.researcher &&
        r.approved,
      "Independent handoff missing",
    );
    for (const ext of ["md", "json"])
      assert.equal(
        hash(readFileSync("dossiers/" + key + "." + ext)),
        r.inputs[ext],
        "Dossier changed. Review again.",
      );
  }
  const site = read("dist/map.json").sites.find((s) => s.apn === key);
  const levels = [],
    out = "dist/lot/" + key;
  if (!check) mkdirSync(out, { recursive: true });
  for (const [lod, distance] of [0, 180, 500, 1400].entries()) {
    const { result, count } = pack(mod.build({ grade, lod }));
    const bytes = Buffer.from(
      await new GLTFExporter().parseAsync(result, { binary: true }),
    );
    const scene = (
      await new GLTFLoader().parseAsync(
        bytes.buffer.slice(
          bytes.byteOffset,
          bytes.byteOffset + bytes.byteLength,
        ),
        "",
      )
    ).scene;
    const box = new T.Box3().setFromObject(scene),
      c = box.getCenter(new T.Vector3());
    const dz = grade(c.x, -c.z);
    const [x, y] = site.xy;
    assert(
      Math.hypot(c.x - x, c.z + y) < 50 &&
        box.max.y - dz < 28 &&
        box.min.y - dz > -24 &&
        box.max.y - dz > 2,
      "Check local coordinate frame",
    );
    const sha = hash(bytes);
    const file = lod + "-" + sha.slice(0, 12) + ".glb";
    if (!check) publish(out + "/" + file, bytes);
    levels.push({ distance, count, file, sha256: sha, bytes: bytes.length });
    console.log(
      key,
      lod,
      count,
      bytes.length,
      box.min.toArray().map((x) => x.toFixed(1)),
      box.max.toArray().map((x) => x.toFixed(1)),
    );
  }
  assert(levels[3].count < levels[0].count);
  if (!check)
    publish(
      out + "/model.json",
      JSON.stringify({ apn: key, object: spec.object, levels }),
    );
}
