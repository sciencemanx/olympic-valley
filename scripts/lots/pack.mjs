import * as T from "three";
import { lotMaterial, finishes } from "./materials.mjs";

// Same transform, color and batching contract for the preview and GLB exporter.
// A layer remains a group so snow, plowing and visibility survive batching.
export function pack(root) {
  const batch = new Map(),
    materials = new Map();
  const v = new T.Vector3(),
    color = new T.Color(),
    tint = new T.Color();
  root.updateMatrixWorld(true);
  let count = 0;
  for (const group of root.children)
    group.traverseVisible((mesh) => {
      if (!mesh.isMesh) return;
      const key = group.name || "Architecture";
      const g = mesh.geometry,
        m = mesh.material,
        p = g.attributes.position,
        c = g.attributes.color;
      if (
        !m.color ||
        mesh.isInstancedMesh ||
        mesh.isSkinnedMesh ||
        m.transparent ||
        m.opacity !== 1 ||
        Object.keys(m).some((k) => m[k]?.isTexture)
      ) {
        throw Error(
          key + " requires regular opaque meshes with one untextured finish",
        );
      }
      const kind = m.name || "matte";
      if (
        !Object.hasOwn(finishes, kind) ||
        (m.name && Object.entries(finishes[kind]).some(([k, f]) => m[k] !== f))
      )
        throw Error("Use lotMaterial for finish " + kind);
      if (!batch.has(key)) batch.set(key, new Map());
      const layer = batch.get(key);
      if (!layer.has(kind)) layer.set(kind, { positions: [], colors: [] });
      const { positions, colors } = layer.get(kind);
      const n = g.index?.count ?? p.count;
      if (n % 3) throw Error("Expected triangles in " + key);
      for (let j = 0; j < n; j++) {
        const i = g.index ? g.index.getX(j) : j;
        v.fromBufferAttribute(p, i).applyMatrix4(mesh.matrixWorld);
        positions.push(v.x, v.y, v.z);
        color.copy(m.color);
        if (c && m.vertexColors) color.multiply(tint.fromBufferAttribute(c, i));
        colors.push(color.r, color.g, color.b);
      }
      count += n / 3;
    });
  if (!count || count >= 150000)
    throw Error("Invalid lot triangle count " + count);
  const result = new T.Group();
  for (const [key, parts] of batch) {
    const layer = new T.Group();
    layer.name = key;
    // Preserve the surveyed horizontal rotation after flattening the geometry.
    if (/roof/i.test(key)) layer.userData.eaveAngle = root.rotation.y;
    for (const [kind, { positions, colors }] of parts) {
      if (!positions.length) continue;
      if (!positions.every(Number.isFinite) || !colors.every(Number.isFinite))
        throw Error("Non-finite data in " + key);
      const g = new T.BufferGeometry();
      g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
      g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
      g.computeVertexNormals();
      if (!materials.has(kind)) {
        const mat = lotMaterial(kind);
        mat.vertexColors = true;
        materials.set(kind, mat);
      }
      const obj = new T.Mesh(g, materials.get(kind));
      obj.name = key + "_" + kind;
      obj.userData.lotLayer = key;
      layer.add(obj);
    }
    if (layer.children.length) result.add(layer);
  }
  return { result, count, materials: [...materials.keys()].sort() };
}
