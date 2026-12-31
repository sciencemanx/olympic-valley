// Project the actual indexed road surfaces and authored lots. Keep raised
// walkways in the clearance plan. Reuse the same inputs as the live viewer.
import { readFileSync, writeFileSync } from "node:fs";
import { streets } from "../src/streets.js";
import { winding } from "../src/winding.js";
const read = (k) => JSON.parse(readFileSync("dist/" + k + ".json", "utf8"));
const { roads, sites } = read("map");
const terrain = { grade: () => 0 };
const spine = winding(
  terrain,
  { winding: read("street/winding"), court: read("street/court") },
  roads,
);
const other = streets(
  terrain,
  roads.filter(
    (r) => !["WINDING CREEK RD", "PAINTED ROCK CT"].includes(r.name),
  ),
);
const sources = [];
for (const mesh of [other, ...spine.children.slice(0, 2)]) {
  const g = mesh.geometry;
  sources.push([g.attributes.position.array, g.index.array, 1]);
}
function glb(dir) {
  const model = read("lot/" + dir + "/model");
  if (!model) return;
  const b = readFileSync("dist/lot/" + dir + "/" + model.levels[0].file);
  const n = b.readUInt32LE(12),
    g = JSON.parse(b.subarray(20, 20 + n));
  for (const node of g.nodes) {
    if (node.mesh === undefined) continue;
    const prim = g.meshes[node.mesh].primitives[0];
    const a = g.accessors[prim.attributes.POSITION],
      v = g.bufferViews[a.bufferView];
    if (
      prim.indices !== undefined ||
      v.byteStride !== 12 ||
      a.type !== "VEC3" ||
      node.matrix
    )
      throw Error("Unexpected lot format");
    const xyz = new Float32Array(
      b.buffer,
      b.byteOffset + 28 + n + (v.byteOffset || 0) + (a.byteOffset || 0),
      a.count * 3,
    );
    const layer = node.extras?.lotLayer ?? node.name;
    const kind = /roof/i.test(layer)
      ? 3
      : layer === "Driveway" || layer === "Forecourt"
        ? 2
        : 0;
    if (kind) sources.push([xyz, null, kind]);
  }
}
for (const site of sites) if (site.apn) glb(site.apn);
for (const { key, x, y, w, h, step } of JSON.parse(process.argv[2])) {
  const out = new Uint8Array(w * h);
  for (const [xyz, index, kind] of sources) {
    const k = (i) => (index ? 3 * index[i] : 3 * i);
    for (let i = 0; i < (index?.length ?? xyz.length / 3); i += 3) {
      const a = k(i),
        b = k(i + 1),
        c = k(i + 2);
      const u = (xyz[a] - x) / step - 0.5,
        v = (xyz[a + 2] + y) / step - 0.5;
      const ax = (xyz[b] - xyz[a]) / step,
        ay = (xyz[b + 2] - xyz[a + 2]) / step;
      const bx = (xyz[c] - xyz[a]) / step,
        by = (xyz[c + 2] - xyz[a + 2]) / step;
      const det = ax * by - ay * bx;
      if (Math.abs(det) < 0.000001) continue;
      const l = Math.max(0, Math.ceil(u + Math.min(0, ax, bx))),
        r = Math.min(w - 1, u + Math.max(0, ax, bx));
      const t = Math.max(0, Math.ceil(v + Math.min(0, ay, by))),
        bt = Math.min(h - 1, v + Math.max(0, ay, by));
      for (let j = t; j <= bt; j++)
        for (let m = l; m <= r; m++) {
          const s = ((m - u) * by - (j - v) * bx) / det,
            q = ((j - v) * ax - (m - u) * ay) / det;
          if (s >= -1e-6 && q >= -1e-6 && s + q <= 1.000001)
            out[j * w + m] = kind;
        }
    }
  }
  writeFileSync("data/derived/snow-" + key + ".mask", out);
}
