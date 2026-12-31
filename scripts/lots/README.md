# Exterior generator contract

Each reviewed parcel has one ES module named for its Placer APN. Follow the [building guide](../../docs/add-building.md) to register it. The [house](096-630-017-000.mjs) uses a rotated local frame. The [store](096-230-036-000.mjs) uses absolute local coordinates. Both export a synchronous, deterministic `build({ grade, lod })` function that returns a Three.js group.

## Coordinates and parts

All lengths are metres. `grade(east, north)` gives bare earth in local up. Three.js positions are `(east, up, -north)`. Set the root Y rotation in radians if the building axes differ from the map. The exporter records that rotation for snow sampling. Use a seeded sequence for variation. Preserve foundations against the slope and leave a small depth offset between touching trim and walls.

Here is one window detail in a wall facing south. The caller supplies its surveyed centre in the project frame and passes the returned group to `lot.add()`. The dimensions illustrate the API. Measure the actual opening from evidence.

```js
import * as T from "three";
import { lotMaterial } from "./materials.mjs";

function southWindow(east, north, up, lod) {
  const frame = new T.Group();
  frame.name = "Joinery";
  frame.position.set(east, up, -north);
  function part(kind, tint, x, y, z, w, h, depth) {
    const mesh = new T.Mesh(
      new T.BoxGeometry(w, h, depth),
      lotMaterial(kind, tint),
    );
    mesh.position.set(x, y, z);
    frame.add(mesh);
  }
  part("glass", 0x486471, 0, 0, 0.015, 1.14, 1.34, 0.018);
  if (lod < 2) {
    for (const side of [-1, 1]) {
      part("paintedWood", 0x302826, side * 0.6, 0, 0.04, 0.06, 1.46, 0.08);
      part("paintedWood", 0x302826, 0, side * 0.7, 0.04, 1.14, 0.06, 0.08);
    }
  }
  if (!lod) part("paintedMetal", 0x494849, 0, -0.75, 0.07, 1.34, 0.04, 0.16);
  return frame;
}
```

Use regular triangle meshes with one opaque material each. [pack.mjs](pack.mjs) bakes transforms, multiplies the linear vertex color by the material tint, computes face normals and groups triangles by top-level layer and finish. It keeps the layer on each mesh in `extras.lotLayer`. Reuse geometry and cache common materials in large generators. Instancing, transparency, textures and custom surface shaders are outside this export format.

## PBR finishes

Select the material by function, even if two parts have the same color. [materials.mjs](materials.mjs) sets standard glTF metallic and roughness factors. The base color is stored in `COLOR_0`. Enable vertex colors when importing the GLB elsewhere.

| Finish | Roughness | Metallic | Typical use |
| --- | ---: | ---: | --- |
| `glass` | 0.085 | 0 | Recessed window panes, transoms, garage lights |
| `wood` | 0.76 | 0 | Cedar siding and decking |
| `paintedWood` | 0.48 | 0 | Sash and casing |
| `roof` | 0.81 | 0 | Roof planes and shingles |
| `metal` | 0.29 | 0.95 | Exposed metal pulls, cable |
| `paintedMetal` | 0.36 | 0.03 | Flashing, downpipes, railings |
| `stone` | 0.88 | 0 | Stonework and steps |
| `concrete` | 0.91 | 0 | Curbs and slabs |
| `asphalt` | 0.96 | 0 | Private drives |
| `paint` | 0.52 | 0 | Signs and markings |
| `matte` | 0.85 | 0 | Matte details and fallback for unnamed materials |

The values are estimates. Model each pane once with an opaque backing. The [viewer](../../src/exteriorLight.js) adds a common procedural sky for reflections, with no interiors, local scene captures or transmitted light. External viewers supply their own lighting. Keep reflected shapes out of the mesh.

## Layers and detail levels

* Use a top-level name containing `roof` for snow-bearing roofs. `Decks` and `Shopfront` also receive surface snow on exposed upper areas. Check the height filters in [lotSnow.js](../../src/lotSnow.js) for unusual forms.
* Use `Driveway` for a private paved approach that follows the roads toggle. The store's `Forecourt` gets the existing apron treatment. `Frontage` holds other private work such as the house plinth. Public travel lanes belong to street builders. Check the store-specific transition in [weather.js](../../src/weather.js) before using a forecourt elsewhere.
* LOD 0 starts at 0 m and includes recesses, trim, eaves, rails, door pulls and steps. Aim below 65,000 triangles. Drop small parts at 180 m, retain key openings and projections at 500 m and keep the silhouette and major masses at 1,400 m. The exporter checks each level has 1–149,999 triangles and the last has fewer than the first.
* Test on the real slope with `node scripts/lots.mjs 096-630-017-000 --check`, substituting your APN. Use `npm run preview:models` for a fast inspection of the included examples on approximate ground.
