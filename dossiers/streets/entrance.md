# Olympic Valley Road at River Road · SR 89

Surveyed 30 December 2026. For independent review. [Machine-readable measurements and source links](entrance.json).

## Identity and observations

[Placer County road centerlines](https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/Roads/FeatureServer/0) place the common node of 1011558, 1009440 and 1012876 at (1823.90, 241.99). Coordinates are metres east, north and up from (740000, 4343000, 1800) in NAD83 UTM 10N and NAVD88.

The lead inspected [Google Street View from the highway](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=277&pitch=6&fov=90) in October 2022 imagery. Camera 39.204800, −120.199494, heading 277°, pitch 6°. Looking into the valley, the left tower carries blue sports pictograms in an open grid and wider lower sign panels. The right tower carries circular emblems. Both have five open rings at the top. Signal heads on curved arms, islands, painted arrows and transverse markings are visible.

The lead also inspected [Apple Maps Look Around](https://maps.apple.com/?ll=39.204807,-120.199444) at this junction. The northern frame shows four columns and seven populated rows above a low, stone-faced base. The south frame has four columns with open cells, several occupied rows and a broader sign beneath. Snow, cones and vehicles are transient. The Apple capture date is unknown.

## Measured candidates

| Side | Local center E, N | Terrain Z | High return Z | Relative height | Axis from east | Face from grid north |
|---|---|---:|---:|---:|---:|---:|
| North | 1797.53, 281.78 | 64.10 | 84.26 | 20.16 m | +29.82° | 150° |
| South | 1774.20, 207.05 | 64.76 | 84.95 | 20.19 m | −70.01° | 70° |

These narrow, upright clusters coincide with the two landscaped areas in the [August 2024 NAIP tile](../../surveys/tiles.json) ending in 55_nw_10_060_20240812. Their bearings from the Google camera in grid coordinates are approximately 331.5° at 46.3 m north and 233.2° at 56.8 m south. Separation is 78.3 m. Axes increase counterclockwise from east. Face directions are inferred from the road views. Use approximately 8–9 m overall width with four bays. Allow at least 1 m uncertainty in center and width, several degrees in axis and an unknown small crest offset for sparse returns on the rings. Exact footings, member thicknesses, panel designs and rear faces remain unmeasured.

Reject the earlier candidates (1801.7, 255.5) and (1799.4, 220.8). Their roughly 10 m high returns project over flared pavement rather than the landscaped bases. Their object types remain uncertain.

### Repeating the fit

Use [pinned 3DEP nodes](../../surveys/lidar.json) from the [USGS collection](https://usgs-lidar-public.s3.amazonaws.com/CA_SierraNevada_5_2022/ept.json). Transform the original XY from EPSG 3857 and clip to E 1762–1816, N 190–300. Use all returns. Resolve offsets along and left of each seed axis. Keep absolute along distance under 4.55 m, absolute left offset under 0.95 m and local Z between 78 and 86 m. Fit left offset as a linear function of along distance. Add the intercept along the left normal and rotate by the arctangent of the slope. Seeds were (1797.7, 281.5, +31°) and (1774, 207, −75°). The north and south fits used 150 and 314 returns. Peak Z is the maximum within each selection. Ground uses the 1 m DEM at the seed. Nearby class 2 medians are 64.08 and 64.66 m. This is an internal consistency check.

## Pavement study

The orthophoto suggests roughly 23–25 m of asphalt across the western approach around E 1760, from N 236 to N 260, before the turn flares. The two small island noses near (1816, 252) and (1810, 233) frame the central approach. A striped crossing traverses the south leg toward (1834, 230). These are approximate visual anchors with at least 2 m uncertainty. Verify edges and poles independently before placing traffic-control geometry. The paved spur to the store is a separate access farther north. Road connections imply no turn permissions.
