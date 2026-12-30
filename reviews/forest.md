# Snow in the canopy

30 December 2026 · Painted Rock Court and Winding Creek

[Across a branch](http://127.0.0.1:8878/?season=winter&snow=64&residual=47&refill=3&traffic=busy&timing=recent#painted-trees) · [Looking up](http://127.0.0.1:8878/?season=winter&snow=64&residual=47&refill=3&traffic=busy&timing=recent#painted-upward) · [Overhead](http://127.0.0.1:8878/?season=winter&snow=64&residual=47&refill=3&traffic=busy&timing=recent#painted-canopy)

## Reference observations

Four private photographs supplied for this review informed the visual targets. The first shows a Painted Rock street sign, high cut banks and nearby trees with mostly exposed needles. The second shows deep snow on a smooth surface with much less on surrounding branches. The third shows dark gaps between white patches on particular groups of shoots, and different amounts on neighboring trees. The upward view in the fourth shows dark interiors, irregular rims of snow and needles hanging below them. Much of the distant hillside remains dark even with snow visible on the trees.

The model uses these observations for variation in retention, dark lower foliage and tuft shape. The photos establish no measured depths, capture sequence, tree identities, parcel boundaries or new building dimensions. No personal imagery, identifying details, file paths or camera metadata are included in the project.

## Changes and checks

* [Tree geometry](../src/forest.js) keeps the survey peak, crown radius estimate and spatial seed. Three growth variations per family share their primary branch layout across the two detailed levels. Up close, a conifer limb can have eight smaller shoots with different angles, droop and shelter. Pine limbs expose longer woody sections. There is an additional dark fringe below the snow. [Needle sprays](../src/sprays.js) and [bark](../src/bark.js) are generated locally.
* [Branch snow](../src/boughSnow.js) uses the same texture coordinates and opacity map as the underlying folded shoots. Filtering at several scales models how small gaps bridge under heavier cover. The surface tapers, gains local relief at dense growth and shrinks back onto the stem. A fine tier runs inside about 38 m. Geometric depth fades at 88–115 m. Texture coverage takes over as the geometry recedes. Foliage casts the crown shadow. Individual snow overhangs do not cast separate shadows.
* Previously the crowns switched at 163 m and the overhead shader drew round disks. The middle tier now retains a spiral of branches. The last mesh distance is 218 m plus eight times the tree height, limited to 292–515 m. The [distant pass](../src/distantForest.js) blends between eight projected profiles per family, including a separate winter set for bare hardwood. The projected axis uses the direction to each tree. A nearly vertical view looks down into an irregular crown.
* A second reviewer checked staged close, driveway, overhead, bend and wide frames. The reviewer found a difference in brightness and density across the distant transition and repeated holes in wide fans. Follow-up work separated the smaller shoots and adjusted the snow fraction, bark and distant crown colors. The lead inspected close, under-branch and overhead views, the season panel and mobile layout. Thin surfaces can still be visible at grazing angles. Distant silhouettes repeat and can change density at a tier boundary. The photos informed the look, while species, precise branching, lighting, retention and weather are illustrative.
* The moving gray band was reproducible with only the snow surface and terrain visible. The old renderer fed declining geometric height to the surface color. It now uses unfaded deposition for the color and blends into the terrain independently of relief. A 20 × 20 pixel meadow sample at local east 160, north 50 measured 222 → 176 → 224 in the original plowed orbit and 222 at all 11 new positions between 116 and 260 m. The other checks measured 182 for thin cover, 222–223 for drift and 175–180 for thaw. These values are rounded display luminance on a 0–255 scale.

## Matched orbit checks

Local Chrome on Apple M5 via ANGLE Metal. Each row uses 90 animation frame intervals after warm-up at 2176 × 1360, with a 60° heading change and elevation moving from 11° to 89°. Both builds use the same terrain, surveyed trees, storm and traffic settings. The [record](../surveys/forest-orbits.json) includes every interval, camera parameters, renderer counts and a separate pass with all surrounding crowns submitted.

| Radius | Previous p95 | Current p95 | Previous triangles | Updated before culling | Updated after culling |
| --- | ---: | ---: | ---: | ---: | ---: |
| 55 m | 16.7 ms | 16.7 ms | 1,170,064 | 2,635,862 | 2,509,974 |
| 130 m | 16.8 ms | 16.7 ms | 1,241,684 | 1,764,184 | 1,622,280 |
| 229 m | 16.7 ms | 16.7 ms | 986,078 | 1,116,964 | 1,023,832 |
| 370 m | 16.7 ms | 16.7 ms | 726,414 | 789,112 | 773,562 |

All four updated medians were 16.7 ms. The longest updated interval was 16.8 ms. The triangle counts are medians from the main camera pass. The closest pass submits roughly twice the previous geometry. The larger needle atlas with mip levels adds approximately 9 MiB and the bark tile adds about 0.67 MiB. The timing reflects display pacing and includes browser scheduling. It cannot measure spare GPU capacity, startup time or performance on another device.

Offscreen culling retains potential shadow casters. At the three nearer cameras the before and after culling JPEG captures were identical. At 370 m, 212 of 2,959,360 decoded pixels differed, three by more than 10 channel levels. The change was too small to identify by eye. The placement test independently checks that every visible crown and every active shadow caster survives the filter.

## Reproduce

Start the viewer on port 8878, then run the following from this repository. The comparison harness reads a pinned source tree from the ignored work directory. The survey and public viewer files stay in place.

```sh
mkdir -p work/tree-review/baseline
git archive 747a27c src | tar -x -C work/tree-review/baseline
BASE_SRC=work/tree-review/baseline/src node scripts/forestReview.mjs before
node scripts/forestReview.mjs published
BASE_SRC=work/tree-review/baseline/src DPR=1.7 N=90 node scripts/forestReview.mjs before-perf drive slope side bend
DPR=1.7 N=90 node scripts/forestReview.mjs final-perf drive slope side bend
node scripts/tests/snow.mjs --visual
npm test
```

The optional CONDITIONS environment variable accepts the viewer query without the question mark. Use source revision e59dad2 to repeat the intermediate performance run. The full test includes the branch geometry and UV checks, snow modes, viewer deep links, all six stops, both lots, profiles, scans, parcel selection and a mobile layout.
