# Lot generators

After the lead reviews a dossier, the assigned builder writes a single module named after the Placer APN, e.g. `scripts/lots/096-630-017-000.mjs`.

```js
import * as T from 'three';
export function build({ grade, lod }) {
  const lot = new T.Group();
  // Build named top-level T.Group layers including Frontage.
  // Place vertices in Three world coordinates (east, up, -north).
  // grade(east, north) returns local up in metres, matching the fine terrain mesh.
  return lot;
}
```

Use opaque flat-color MeshStandardMaterial or MeshBasicMaterial, no textures or shader effects. Use regular Mesh objects with one material per mesh. The exporter bakes transforms and merges by layer into double-sided, vertex-colored triangle buffers. Keep names meaningful. Model trim, projections, roof edges, cladding, openings, stairs, foundation, private drives and frontage according to the evidence. Handle grade change along each side. Exclude public pavement and neighboring structures. Document inferred dimensions and unresolved elements in comments.

Build four deterministic levels. Level 0 is closest, target under 65k triangles. At level 1 drop fine detail, level 2 retain major openings and projections, level 3 keep silhouette, roofs and wall masses. Distances are 0, 180, 500 and 1,400 metres. Run `node scripts/lots.mjs APN --check` for validation. The lead handles publication and visual verification. Keep authored layers and measurements in Git, GLBs and captures local.
