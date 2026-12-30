# Winding Creek Road and connected streets

Surveyed December 30, 2026. Awaiting independent review. The [station ledger](winding.json) carries all 19 neighborhood segments, including their measured endpoints, joins, maintenance matches and evidence. The [county road lines](https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/Roads/FeatureServer/0) establish geometry. They do not authorize travel.

## Walk from Olympic Valley Road

Station increases from the junction along the original projected centerline, in horizontal metres. Coordinates use local east and north. Add 1,800 m to local up in JSON to obtain NAVD88 elevations below. Rounding road vertices to centimetres for the viewer shifts the total length from 1,162.19 to 1,162.20 m.

| Station | East | North | Elevation | Outgoing JOIN_ID | Interface |
|---:|---:|---:|---:|---:|---|
| 0.00 | 821.15 | 470.48 | 1882.62 | 1005214 | Olympic Valley Road |
| 452.29 | 1233.63 | 561.55 | 1879.19 | 1005197 | Tiger Tail Road branches north |
| 521.97 | 1302.85 | 568.53 | 1876.89 | 1005196 | Trails End branches south |
| 688.85 | 1434.62 | 661.95 | 1871.55 | 1007216 | Segment boundary with no named branch |
| 970.75 | 1567.32 | 900.01 | 1872.37 | 1005823 | Shoshone Way west and Shoshone Court east |
| 1102.07 | 1601.06 | 1024.40 | 1878.31 | 1005310 | Painted Rock Court east |
| 1162.19 | 1560.69 | 1041.25 | 1884.80 | — | Mapped end past the northwest turn |

All four June 2025 Google Street View cameras were visually checked by the lead in Maps. The positions below project the cameras onto the road. Camera displacement from that alignment reaches 3.9 m. Keep feature positions provisional.

- [Mouth · 3.73 m, 15°](https://www.google.com/maps/@?api=1&map_action=pano&pano=PRRq8RXqKOUvmUzufVD9Dw&heading=15&pitch=3&fov=90). Green street blades, an outbound STOP stencil and line, and an inward-facing 25 sign. Boulders and mature trees flank the asphalt. Keep the stop treatment at the junction.
- [Lower street · 203.38 m, 88°](https://www.google.com/maps/@?api=1&map_action=pano&pano=zAYyNY1Na-W4B8GjFKgO6w&heading=88&pitch=0&fov=85). Unstriped, cracked asphalt, flush drive aprons, trees and overhead services. No raised curb visible here.
- [Bend · 581.49 m, 49°](https://www.google.com/maps/@?api=1&map_action=pano&pano=6uLSkonKNTBvMnl6cLheWA&heading=49&pitch=0&fov=72). Unstriped pavement with narrow uphill edge, stone landscaping and woodland.
- [Signed approach · 673.85 m, 27°](https://www.google.com/maps/@?api=1&map_action=pano&pano=EohLEWhbIbgg1k8OxyXuKA&heading=27&pitch=1&fov=63). Pavement passes either side of stone-like center uprights. Signs on the right identify Painted Rock Estates and the Aspens, private property and a 15 mph maximum. The view shows no closed barrier. Verify the gate position and operating state separately.

[County maintenance](https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/CountyMaintainedRoads_260921/FeatureServer/29) lists the first two segments as surfaced with two lanes. This match ends about 152 m before the signed approach camera. The [county report and exhibits](https://www.placer.ca.gov/DocumentCenter/View/29542/21a-PDF) describe gated access dating to 1999, the proposed replacement and retained access interests. [Resolution 2013-211](https://www.placer.ca.gov/DocumentCenter/View/29798/02a-PDF#page=5) covers part of Winding Creek. Keep the maintenance change, legal limits, camera and physical entrance distinct.

## Connections and terrain

Follow Tiger Tail 75.78 m to Forest Glen, then around the upper loop to Victor Drive. Forest Glen also meets Victor. Victor Place branches from Victor Drive between those two intersections. Victor Drive continues south to Olympic Valley Road. Trails End terminates separately. Beyond the shared Shoshone junction, keep Painted Rock Court distinct from the last 60.13 m of Winding Creek. Creeks End Court reaches Olympic Valley Road independently.

Painted Rock Court falls about 3.77 m over 90.44 m toward the eastern turnaround. Its first 6 m reach (1607.04, 1024.02), close to the projected center of the apron for [lot 17](https://placerasrstorage.blob.core.usgovcloudapi.net/asr/ASR/Maps/096/096-63.pdf). Preserve the north-side driveway interface and flared pavement. No panorama was returned at the junction, mid-court, 155 frontage, Shoshone junction or the intervening upper bend. Apple Look Around for 155 placed its camera on River Road. Neither observation identifies an upper road sign or house finish.

[USGS ground samples and source receipts](../../docs/sources.md) place the low area near station 823 at 1,869 m. A 20 m chord near the upper terminus rises about 14% on the bare-earth centerline. Verify the actual pavement where it diverges before grading the bend. The nearest [historical stream trace](https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/Streams/FeatureServer/0) is 52.18 m from this alignment. The Washeshu crossing near the mouth is on Olympic Valley Road. Drainage and culverts here remain unresolved.

## Pavement estimates and handoff

Inspect the [August 2024 NAIP tile](../../surveys/tiles.json) ending in `55_nw_10_060_20240812.tif`. On clear stretches, compare each side of a normal to the chord from station −2 m to +2 m. Check RGB and band four across 3 m along the road. The eight manual readings in JSON use half-metre rounding from 60 cm imagery. Allow at least 1 m uncertainty at either edge. Offsets increase toward the right in the direction of the walk.

| Stretch | Sample stations | Approximate surfaced width |
|---|---|---|
| Lower road | 232, 385, 480 | 6.5–7.5 m |
| Upper road | 1005, 1083, 1133 | 7 m |
| Painted Rock Court | 39, 54 | 7 m, edges at −2.5 and +4.5 m |

The varying offsets matter. Tie to visible pavement and both sides of each drive. Avoid extruding these widths across signed islands, flares, turnarounds or tree shadows. Keep the lane-count attribute separate from paint. Review side streets individually before assigning widths. The street owns the intervening pavement, the junction owns flares, controls and supports, and the lot owns the private drive at the shared edge. Verify both sign faces, grade, drainage, lids and any humps before publication.
