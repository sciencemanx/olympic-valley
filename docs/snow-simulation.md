# Baking fallen snow in Olympic Valley

Initial research and offline experiment · 30 December 2026

The [released snow controls and offline bake](winter.md) supersede the following prototype plan. This page preserves the small test case and its limitations.

**Recommendation.** Keep the live season and snow controls for previews. Bake the geometry of snowbanks, bare patches, buried steps, loaded trees and roof piles offline at a few named moments during a storm. The viewer can then interpolate between compatible states without simulating weather every frame. Start on the court at 155 Painted Rock before committing to valley-wide detail.

## What we tried

Run `.venv/bin/python scripts/experiments/snow_probe.py` after the local build. The [experiment](../scripts/experiments/snow_probe.py) writes `work/snow-research/patch.npz` and `budget.json` with input checksums. The browser build is untouched.

* **Existing geometry.** The patch spans east 1598–1662 and north 1004–1068 in the [project frame](../surveys/frame.json). It samples the same triangles as the renderer on the USGS-derived 1.25 m tile 3-12 and projects the highest hit from the reviewed [155 exterior](../dossiers/096-630-017-000.md) roof layer at level 0. Its modeled horizontal roof area is 298.8 m². Crown centers come from the LiDAR peak layer. Crown spread is estimated. Only the roof, ground and canopy are represented. The [court readings](../dossiers/streets/winding.json) give approximately 7 m of pavement between stations 39 and 54, with at least a metre of edge uncertainty.
* **Test assumptions.** On a 256 × 256 grid, deposit 30 mm of snow water equivalent (SWE) at 120 kg/m³, or 25 cm fresh snow. Hold up to 35% at crown centers. Move snow downslope over 48 simultaneous four-neighbor passes with illustrative 28° roof and 35° terrain thresholds. Melt a small amount according to a synthetic southern sun. On a 15 m chord through the court, transfer 92% of the remaining lane mass to two 1.6 m wide shoulder strips at 300 kg/m³. These are visual parameters. No snow observations, weather feed or plowing records drive this example.

| Result on the initial build at `3349a0b` | Simulated quantity |
| --- | ---: |
| Water mass delivered to 4,096 m² | 122,880 kg |
| Held on crowns | 644 kg |
| Net transfer from roof to ground during redistribution | 1,585 kg |
| Meltwater removed | 10,234 kg |
| Transferred from road into compacted banks | 2,637 kg |
| Snow left on terrain and roof, excluding the transferred bank mass | 109,364 kg |
| Mean remaining road depth / maximum depth added to shoulder | 1.8 cm / 36.6 cm |

The budget closes within 0.000001 kg using unrounded weights. Roof transfer is internal to that budget. The run including a sensitivity check took 0.97 seconds with about 67 MiB peak resident memory on this machine. This is a single small-patch timing. A 25 cm simulation grid does not add detail to the terrain measurements.

**Failure worth keeping as a test.** At E 1628.125, N 1058.875, the test sent snow into a corner between two eaves. With no deck receiver and no spread during free fall, the pile reached 2.05 m. Doubling the passes changed net roof transfer from 1.59 to 2.22 tonnes. Mass balance alone cannot validate the shape. Use explicit lower receivers and a landing footprint, then compare timestep and resolution sensitivity before showing these depths in the viewer. The probe also omits neighboring buildings, wind, refreezing, longwave exchange, tree unloading and flow through the patch boundary. Its results have no forecasting, engineering, road safety or avalanche application.

## Rerun on the refitted building

After the `e5f4306` roof correction and the canopy extension, the [same experiment](../scripts/experiments/snow_probe.py) covers 293.25 m² of roof. The storm again supplies 122,880 kg, of which the canopy holds 680 kg. About 1,579 kg transfers from roof to ground over 48 passes, rising to 2,188 kg over 96. After thaw and clearing, 109,327 kg remains on terrain and roof, 2,637 kg in banks and 10,236 kg in meltwater. The [unrounded budget](../surveys/snow-probe.json) closes. The peak moved to E 1628.625, N 1050.375 and reaches 1.73 m, still an implausibly concentrated pile. The experiment reads just the main Roof batch and omits the separate chimney cap, decks and other lower receivers.

## Proposed production bake

### 1. Establish geometry once

Keep east, north and up in metres. Convert renderer coordinates back to east, negative Z and Y. Sample the [bare-earth DEM](sources.md) and rasterize the actual street strips, aprons, bridges, named lot layers and fitted roof facets into a **stack of receivers** per column. Use roof triangles with the footprint IDs in `ranges.json`. Exclude their fallback shells wherever authored GLBs replace them. Give each receiver a stable ID, height, normal, material, sky visibility and map of adjacent receiving surfaces. Treat canopies as porous interceptors. Treat walls, eaves and parapets as barriers. A porch, deck or lower roof can catch falling snow beneath another roof. A driveway does not get a second snowfall over an identical patch of terrain.

Use the same world coordinates and stable IDs across all four lot detail levels. Bake the most accurate geometry once, then project depths onto lower detail meshes within the same receiver. If a roof changes, invalidate its local tile and downstream catch area. [Fearing’s fallen-snow work](https://www.cs.ubc.ca/labs/imager/th/2000/Fearing2000/) motivates separating initial placement from surface stability and handling snow falling between surfaces.

### 2. Balance the water first

Track SWE as kg/m² of **horizontal** area on every receiver, and track bulk density separately. Vertical depth in metres equals SWE divided by density. Projected area prevents a steep roof from creating extra mass. Transfer kilograms across unequal cell sizes. Record the mass before and after every pass, including canopy storage, evaporation, sublimation, melt, haul-off and boundary flux.

* **Storm and forest.** Begin with synthetic wind, temperature and precipitation histories. In a historical mode, [Palisades Tahoe SNOTEL 784](https://wcc.sc.egov.usda.gov/nwcc/site?sitenum=784&state=CA) reports SWE and depth at 8,010 ft, about 565 m above the 155 apron. Use it as an upper-elevation check. A separate lower station and wind field are needed before fitting a valley storm. Follow [SnowModel](https://journals.ametsoc.org/doi/abs/10.1175/JHM548.1) in separating weather, energy, snowpack and transport. Load each crown by projected area, leaf state and capacity, pass through the excess, then unload it below as temperature or wind rises. Apply solar shade independently. [Sierra Nevada lidar observations](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2020WR027522) show why dense stands can receive less snow even when shaded.
* **Fields and slopes.** Compute upwind horizons, fetch over open meadow, canopy drag, wind shelter behind walls, terrain curvature, solar exposure and sky view. Move available loose snow between cells along the wind, depositing more where transport capacity falls. Use seeded variations only for small surface texture. Route downhill excess using the current snow surface, slope and roughness, with diagonal neighbors and an explicit flux limit. [SnowSlide](https://agupubs.onlinelibrary.wiley.com/doi/10.1029/2010GL043086) gives a useful grid-scale precedent for gravity redistribution. Keep open water separate and avoid inferring river ice from adjacent snow.
* **Roofs and ledges.** Transport across adjoining facets, block walls and parapets, and route over an eave onto the next hit by a downward, wind-offset trajectory. Spread the transferred mass over a landing area related to drop height. Keep ridge lines, valleys and warm roof patches distinct. Unknown heat leakage, roof material or snow guards require alternate scenarios. Never let a smoothed normal bridge the gap between a roof and its yard.
* **Roads.** Model tire compaction as increased density at constant mass. Run the plow separately on explicitly chosen lanes. Transfer snow laterally toward shoulders, reduce discharge at driveway openings, propagate surplus to the next section or record haul-off. [Placer County describes driveway berms and snow gates](https://www.placer.ca.gov/1686/Snow-Berms). The [local road survey](../dossiers/streets/winding.md) has maintenance matches only on the first two Winding Creek segments. Neither those matches nor paving classification establishes plowing on Painted Rock Court or on private approaches.
* **Thaw.** Integrate shortwave sun and terrain shadows, air temperature, longwave radiation and wind over time. Change albedo with age and track liquid water, drainage and refreeze. Track settlement separately from melt. Save fresh, wind-redistributed, plowed and thawed states for review. Preserve a bypass for summer. Keep the aerial and LiDAR inspection layers independent.

### 3. Stream only visible detail

| Proposed payload per state | Decoded size before mipmaps |
| --- | ---: |
| 3 m valley field at 3,500 × 2,250, four bytes per sample | 30.0 MiB |
| 128 m tile at 0.25 m spacing, four bytes per sample per receiver | 1 MiB |
| Nine near tiles, two receiver layers and two time states | 36 MiB total |

Use two bytes of millimetre depth and one byte each for fractional cover and compaction or wetness. Decode packed depth **before** filtering, or put depth in a separate filterable half-float channel. Build coarser levels from covered area and water mass. Two resident valley states plus those near layers take about 96 MiB before mipmaps, about 128 MiB with full mip chains, excluding staging arrays, geometry, gutters and existing scene buffers. Prefer one valley state on constrained devices. Stream near tiles by camera distance and dispose of stale textures. Exchange halo flux each simulation step so plumes, berms and melt do not stop at tile edges.

Raise an independent snow mesh along world up at close range. Include thickness at exposed eaves and rounded banks beyond lane edges. Use coverage, depth-derived normals and wetness for more distant shading, preserving major silhouettes. Store crown load by stable tree seed and share it across branch detail levels. Keep area and load stable when the camera moves. Time interpolation should stop at a discrete plow event unless the plow path is explicitly animated.

### 4. Acceptance checks

1. Verify zero snowfall, uniform flat-ground deposition, no mass gain under a roof, conservation across tile boundaries, a mirrored wind reversal and no negative depth.
2. Re-run the downhill deck corner at 155 with separate roof, deck and ground receivers. Compare 0.25 m and 0.125 m runs and double the substeps over the same simulated duration. Check bank location and volume as well as peak depth.
3. At the road mouth, court section, Truckee River, open meadow and opposite mountain aspects, review identical camera poses before and after plowing and thaw. Verify all lot and tree distance transitions. Compare with dated, matched winter imagery if it becomes available.
4. Store scenario parameters, source hashes, solver revision, per-step water budgets, peak memory and camera captures with each local bake. Retain the fast shader until these checks pass.
