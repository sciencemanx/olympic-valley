# Winter, ground cover and the SR 89 signals

30 December 2026 · Local publication review

## Visual checks

* At [155 Painted Rock](http://127.0.0.1:8878/?season=winter&snow=64&residual=16#painted), a partial pass leaves blue-grey packed snow between the driveway banks. The first bake cut rectangular holes in unconfirmed driveways elsewhere. Reducing the inferred pass and requiring broad connections to roads removed the pronounced stair shapes in the Winding Creek check. The independent reviewer checked the store apron, court, neighborhood and reaccumulation. The first pass faded the driveway tracks before the road. The later traffic pass connects the drive to both lanes. The bank still approximates the private walk edge. A roof seam can appear under thin deposits in a thaw.
* The [snow controls](../docs/winter.md) share the original precipitation field between the lane and the surrounding snow. Four grids rebuilt with identical compressed fields and metadata. The numerical check includes both sides of the driveway at N 1041 and a point in Painted Rock Court. The 3D surfaces approximate accumulation. The scene does not reconstruct a particular real storm.
* The detailed roof models carry their own snow caps. Context caps skip both authored footprints, cover 1,142 candidates and taper between 300 and 450 m. Bough deposits transition to frost shading. The field has staggered bands of blade density and woody sprays. The independent review flagged the field transition in the first pass. It was softened, though distant grass still loses volume. Some crowns simplify noticeably against the skyline. The [scans](../surveys/materials.json) are representative materials.
* At [SR 89](http://127.0.0.1:8878/#entrance-signals), the lead checked three October 2022 Google road bearings and raw LiDAR independently of the [survey](../dossiers/streets/signals.md). See the [approval](signals.json). The signal builder checked all 15 head centers and bearings. The lead inspected the four isolated assemblies, then their appearance with terrain, roads, vegetation and towers. A separate visual reviewer confirmed the southwest green blade, red left and green through pairs, southeast sign and northwest four-section head. The south stop bar and approach stripes were trimmed at the crossing. The short post shown across the southwest island is approximate. The two obscured secondary indications are unlit. This is a fixed display with no timing or turn permissions attached.
* Two east-side lamps near E 1839.5, N 252.5 and E 1838.5, N 235.5 were previously classified as tree peaks. The close scan now filters by position and relative height. Another candidate under the north approach at E 1825, N 277 corresponds to eight high returns within a 3 m radius from local Z 75.18 to 75.39. Its compact level shape and position over asphalt support excluding it from the coarse canopy, though the exact object is uncertain. The published survey contains 214,296 tree candidates. Five more fall inside traced junction pavement beyond county centerline buffers. The viewer skips those five trunks. It retains 214,291 points for forest rendering. The original LiDAR packets remain unchanged.

## Restored entrance and tire tracks

The [torch dossier](../dossiers/streets/torch.md) and [approval](torch.json) cover the shift from the older north arrangement to the restored one. The [Torch view](http://127.0.0.1:8878/#entrance-torch) shows a 2.13 m wide dish, tapered support legs, cross braces and the commemorative base. **North** shows the seven filled rows, lowest open bay and rings. The emblem artwork and dimensions are approximate. The old southern study remains. The effect models daylight flames in a small volume with moving turbulence. It does not imply a particular fuel or operating schedule. Compare the [unlit version](http://127.0.0.1:8878/?flame=0#entrance-torch).

I checked the two separate overview and close cameras in the published build. The second reviewer checked placement, readable base, hardware and lit and unlit states. I moved the close camera around the tripod to expose the year. In live Chrome two captures of the bowl 610 ms apart differed with motion enabled. They were identical with the flame off and identical with reduced motion enabled. Nearby visible fire requests updates. Other views keep the existing demand-driven rendering.

At the court I compared the same view with four traffic levels, new snow before and after traffic, shallow unplowed snow and deeper fall. Review caught simultaneous gaps in both wheels, terrain showing through light deposits, a narrow terminal shoulder and an exit into the wrong Olympic Valley lane. Changes separated wheel fades, lifted the thin snow surface, shortened the terminal offset and rejoined the correct lane. Short interruptions in light tracks remain intentional. I checked a turn into the shop parking row and confirmed the [inferred driveway counts](../docs/winter.md) on the live data. The tracks describe plausible movements only.

## Matched orbit measurements

[Recorded intervals and counts](../surveys/winter-orbits.json) come from headless Chrome on Apple M5 Metal. Each scripted orbit uses a 1728 × 1000 CSS viewport, winter at 64%, a fixed radius and tilt, and 90 measured animation intervals after warm-up. The table gives median and 95th percentile in milliseconds, then median submitted triangles in the camera pass. One interval at the 60 Hz limit is about 16.7 ms.

| Camera | Previous default | Previous at new resolution | Published | Triangles, earlier → published |
|---|---:|---:|---:|---:|
| Court | 16.7 / 33.4 | 16.7 / 33.4 | 16.7 / 33.3 | 3,051,079 → 1,225,967 |
| Winding Creek homes | 16.7 / 16.7 | 16.7 / 16.8 | 16.7 / 16.7 | 3,207,671 → 1,172,360 |
| Valley | 16.7 / 50.0 | 16.7 / 50.0 | 16.7 / 16.7 | 4,385,777 → 823,136 |
| 155 front | 33.3 / 50.0 | 16.7 / 16.8 | 16.7 / 16.8 | 2,969,280 → 1,199,981 |

The earlier default drew 3024 × 1750 pixels. The published and matched runs drew 2494 × 1443 pixels. The renderer limits supersampling to about 3.6 million pixels with a minimum of one physical pixel per CSS pixel. The front view benefited substantially from the resolution cap alone. The valley retained its improvement at matched resolution. The court still dropped frames. Median draw calls fell from 230 to 92 on the court, but rose from 184 to 281 over the valley due to terrain sectors. The comparison includes any concurrent machine load. One short run per configuration cannot predict continuous driving, first load, another browser or GPU memory.

The older source used the same underlying terrain, with three additional candidate tree peaks in the original default run. The matched baseline used the revised candidate survey. The camera pass excludes auxiliary shadow draws. All three measurements count frame intervals rather than GPU-only time. Geometry now uses shared vertex attributes with separate, seam-preserving sector indices. Nearby tree batches update after roughly four metres of eye motion. Fixed directional shadows refresh on caster, footprint and weather changes. Close road and lot detail is retained.

To repeat with the loopback viewer running, use the following commands from the repository root.

```sh
mkdir -p work/baseline
git archive a6ac37d src | tar -x -C work/baseline
DPR=2 WIDTH=1728 HEIGHT=1000 N=90 BASE_SRC=work/baseline/src node scripts/benchmark.mjs baseline
DPR=1.44337567 WIDTH=1728 HEIGHT=1000 N=90 BASE_SRC=work/baseline/src node scripts/benchmark.mjs matched
DPR=2 WIDTH=1728 HEIGHT=1000 N=90 node scripts/benchmark.mjs current
```

### After traffic and torch integration

The repeat at `b5b372d` used the same Chrome probe, winter scene, 2494 × 1443 buffer and 90 samples per camera. Regular traffic was active where the camera was close enough. Court, homes and 155 front each measured 16.7 ms median and 16.7 ms p95. Valley measured 16.7 ms median and 16.8 ms p95. Treat differences within a frame with caution, especially the court result given the earlier 33.3 ms tail. These short warmed orbits exclude first-time path generation, the separate flame close-up and sustained travel through the valley. They do not establish a locked frame rate.

## Release

The integrated `npm test` suite covers foliage, understory, terrain seams, storm states and budgets, both detailed roofs, neighborhood roofs, signal geometry and approval hashes, six stops, four levels at both addresses, profiles, mobile layout and shareable links. At revision 747a27c, the staged rebuild and loopback responses matched all 130 files then published. See the [subsequent canopy and orbit review](forest.md) and [current release receipt](../surveys/viewer-sha256.json).
