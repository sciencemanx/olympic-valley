# Building finishes and release checks

The earlier [exterior review](exteriors.md) covered geometry and alignment to source photographs. This pass checked how the generated surfaces survive export, load and shading. Finish choices remain illustrative.

## What changed

The original exporter put all surfaces in a layer into one matte material. A blue pane and its painted frame could differ only in color. The current exporter groups by layer **and** finish. Vertex colors preserve local tints while glTF metallic and roughness factors travel with the model. Window strips that imitated a reflection have been removed. The house retains its separate sash, railings and garage lights. The store retains frames, posters, transoms and door hardware.

| Surveyed exterior | Triangles at 0 / 180 / 500 / 1,400 m | Finishes at the same levels | Batches at the same levels |
| --- | --- | --- | --- |
| Painted Rock | 49,483 / 16,527 / 2,967 / 1,035 | 9 / 8 / 7 / 6 | 37 / 34 / 25 / 15 |
| 7-Eleven | 41,742 / 2,282 / 688 / 102 | 10 / 9 / 8 / 4 | 29 / 21 / 13 / 5 |

The counts above use the valley terrain. The standalone model preview approximates the grade and can generate a different number of small foundation or approach triangles. Its finish inspector isolates surfaces in the same material batches. The valley's estimated buildings use a separate wall shader with smoother window regions. These openings are inferred.

## What was checked

* The [material test](../scripts/tests/lotMaterials.mjs) checks distinct surfaces with the same tint, vertex color multiplication, merged draws, material factors and the source digest in each manifest. The publisher reloads each GLB before switching the manifest. The [snow checks](../scripts/tests/lotSnow.mjs) still find both roofs, the house deck, its handrail and the sheltered porch.
* In the summer [front](http://127.0.0.1:8878/#painted-front), [deck](http://127.0.0.1:8878/#painted-deck) and [shop](http://127.0.0.1:8878/#seven-front) views the initial reflection looked too uniform. Lowering the simulated horizon and reducing the diffuse tint made the reflected light visible in upper panes and kept the area below the store canopy dark.
* The [offline check](../scripts/tests/preview.mjs) opens the packaged HTML with Chrome offline. It selects both buildings and all four levels and checks the glass inspector. To repeat it after `npm ci`, run `npm run test:models` with Chrome installed. Images stay in `work/qa/`.

## Limits and next checks

The sky probe is a shared procedural approximation. It cannot reflect a particular nearby tree, the current snow depth or the actual view across the road. The windows have opaque backing. The viewer adds reflected light, while another glTF viewer supplies its own illumination. A change in the depth of a reveal or the position of a window needs a new evidence check.

For more lots, compare adjacent levels at identical camera poses and measure the largest frame times during a street traverse. The viewer currently retains visited detail levels. Before expanding to a neighborhood of authored models, prioritize visible lots and retire unused geometry, including the detached aprons and snow. Track per-roof point count, median and 95th percentile residuals. An exposed roof fit cannot establish an occluded wall.
