# Olympic Valley · Placer County, California

Explore the valley from the SR 89 junction to Winding Creek and Painted Rock Court. The full world uses real elevation, LiDAR, public parcel and road data, and a local Three.js viewer. The two detailed exteriors are built from reviewed surveys. Other buildings are estimates.

[Add a building](docs/add-building.md) · [PBR materials and generator example](scripts/lots/README.md) · [Survey sources](docs/sources.md) · [Full valley setup](#start-or-rebuild)

## Try the buildings first

With Git, Node.js 20 or newer and npm installed, run these commands in a terminal. This preview needs no geographic downloads or Python setup.

```sh
git clone https://github.com/sciencemanx/olympic-valley.git
cd olympic-valley
npm ci
npm run preview:models
```

Open the [model viewer](http://127.0.0.1:8879/). Choose Painted Rock or [7-Eleven](http://127.0.0.1:8879/?model=seven), drag to orbit and click a surface to inspect its finish. Compare the same view at four detail levels or move the sun. The standalone viewer uses simplified ground. The full valley includes the surrounding streets, terrain, trees and weather.

**Share a single file.** After `npm ci`, run `npm run package:models`. Send just `outputs/Olympic-Valley-Models.html`. Open it in a current desktop browser with WebGL 2 enabled. It includes both interactive exteriors and needs no network or local server. Rebuild it after editing a model.

Both viewers run on your own computer. The repository contains source, surveys, build recipes and checksums. Raw imagery, point clouds, generated models and local captures stay out of Git.

## Explore the full valley

[Open the local viewer](http://127.0.0.1:8878/) with the preview server running. Start with the [front of 155](http://127.0.0.1:8878/#painted-front), the [downhill deck](http://127.0.0.1:8878/#painted-deck), the [storefront](http://127.0.0.1:8878/#seven-front) or [homes along Winding Creek](http://127.0.0.1:8878/#homes). Select a parcel for the largest candidate footprint and choose **Frame building**. Where supported, [Frontage](http://127.0.0.1:8878/#frontage) faces the illustrated entrance and garage. The **Court** view shows the first authored house. **Landscape** is the default. Try the [north torch](http://127.0.0.1:8878/#entrance-torch), [tire tracks at 155](http://127.0.0.1:8878/?season=winter&snow=64&residual=16&refill=3&traffic=busy&timing=recent#painted-tracks), [SR 89 signals](http://127.0.0.1:8878/#entrance-signals) or [12 cm after plowing](http://127.0.0.1:8878/?season=winter&snow=64&residual=16&refill=12#painted). At 155 choose **Trees** to orbit through the [snowy canopy](http://127.0.0.1:8878/?season=winter&snow=64#painted-trees) and try **Snow on branches** in the weather panel. The [winter guide](docs/winter.md) explains the four baked states and the independent controls for the old storm, residue, new snow, traffic and the last tire marks. Under Valley entrance, **Torch** frames the commemorative display and **Flame** switches it off or on. The lit effect is illustrative. Switch to **Aerial** for dated source photography or **Relief** for contours. Each of the six stops has an **Evidence** panel. **Survey log** records the milestones of this build.

| Key | Place | Current coverage | Next check |
| --- | --- | --- | --- |
| 1 | [Winding Creek](http://127.0.0.1:8878/#winding) | 1.162 km profile, estimated asphalt edges, Painted Rock Court, two observed approaches and the connected road survey | Resolve branch widths, drainage, signs, road and driveway transitions |
| 2 | [155 Painted Rock Ct](http://127.0.0.1:8878/#painted) | Lot 17, APN 096-630-017-000. Four exterior levels, garage drive, porch, deck, stair, private walk | Locate the downhill stone edge, concealed walls and current finishes |
| 3 | [7-Eleven](http://127.0.0.1:8878/#seven) | Store 23009 at 3041 River Road. Four exterior levels on the northern building of APN 096-230-036-000 | Locate the freestanding sign, complete the shared apron and confirm which building received work |
| 4 | [SR 89 entrance](http://127.0.0.1:8878/#entrance) | Two tower frames 78.3 m apart, the restored north display and torch, four signal masts and 15 heads. The indications are fixed | Check island outlines, secondary head angles and turn lanes |
| 5 | [Olympic Valley Road](http://127.0.0.1:8878/#olympic) | 14 centerline segments from SR 89 to Shirley Canyon Road, 3.774 km ground profile | Build the junctions and bridge decks, proceeding west |
| 6 | [Valley](http://127.0.0.1:8878/#valley) | 70.875 km² of terrain and imagery including parts of adjacent drainages | Check the ridge canopy, fill missing roofs and update the channel traces |

Drag to orbit, right-drag or Shift-drag to pan, scroll to zoom and use WASD to move. The crosshair restores a stop. Choose **2D** for plan and **Relief** for contours. Select parcels near ground level. Parcel lines hide automatically in close oblique views and can be switched on. At either lot, compare **View LiDAR** and **Site trace** to the exterior. The orange trace is the source footprint candidate. A direct return may be a tree, structure, wire or ground. The profile sliders follow bare earth and can dip below bridge decks.

## Start or rebuild

Run from the cloned repository in a POSIX shell with uv, Python 3.12 and Node.js with npm. The scripts use `.venv/bin/python`. This build used macOS, Node 26 and Chrome. Allow several GB of free space. The first fetch and the first ground material build require internet access. For an existing build, run just `npm run preview` if the server is stopped.

```sh
uv venv --python 3.12
uv pip sync requirements.txt
npm ci
npm run fetch
npm run build
npm run preview
```

The server binds only to 127.0.0.1 on 8878 and serves only `dist/`. The renderer uses local assets. Source links open external sites on request. In a second shell run `npm test` to exercise the live viewer in headless Chrome. Checks include terrain seams, parcel and road joins, research hashes, GLB integrity and all four detail levels per lot, evidence panels, alternate views, point overlays, profiles, parcel picking and mobile layout. Screenshots go to `work/qa/`.

Fetch validates 3,772 local inputs against [SHA-256 receipts](surveys/sha256.json), restoring missing files over the network. Raw files take about 3.7 GB and the derived arrays about 443 MB. Pinned services can change or retire data. Review the [source register](docs/sources.md) before refreshing any receipt. To check the separate public permit snapshot run `uv run scripts/permits.py`. It compares public searches by APN and address to [the saved index](surveys/permit-index.json) and writes the comparison under `work/`. The building index can have gaps and legacy dates.

### Partial builds

```sh
npm run build -- --only ui
npm run publish:survey -- street winding
npm run publish:survey -- street court
npm run publish:survey -- lot 096-630-017-000
npm run publish:street -- winding
npm run publish:street -- entrance
npm run publish:street -- signals
npm run build -- --only materials
npm run build -- --only snow
node scripts/lots.mjs 096-630-017-000 --check
npm run publish:lot -- 096-630-017-000
npm run publish:lot -- 096-230-036-000
```

Build stages are `terrain`, `map`, `cloud`, `canopy`, `samples`, `estimates`, `cover`, `paving`, `materials`, `sites`, `ui`, `lots` and `snow`, in that order. Update the map stage for changed queue data and UI for changed survey text. The street commands replace one reviewed module at a time. Winding includes the court. The survey commands replace only a selected profile or lot packet. Each lot publisher validates the review, builds four GLBs, loads them back, checks their bounds and replaces its manifest last. The materials stage downloads and verifies eight [texture inputs](surveys/materials.json) on first use. Repeat the snow stage after changes to street surfaces, driveways, roofs, terrain or planting masks. Refresh the browser after publication.

## Geometry and evidence

[Frame](surveys/frame.json) uses NAD83 / UTM 10N, EPSG 26910, with origin E 740000, N 4343000, NAVD88 1800 m. Subtract the origin and store east, north and up. The renderer uses east, up and negative north. Grid north is the map reference. Terrain begins at 12.5 m spacing, then 24 higher resolution patches load with 1.25–6.25 m spacing and matched perimeter samples.

[Measurements](surveys/measurements.json) cover 69,256,527 returns in the original survey packets plus 53,949,662 in the additional roof packets and 58,112,908 in the canopy extension. The viewer loads 1,144 context buildings, replacing two with the detailed lots as they decode. Of the 1,144 initial shapes, 835 have level or pitched roof fits, 283 use the median height and 26 use an assumed height. The surrounding buildings have 1,043 estimated entry doors and 277 garage suggestions. The latter require a likely road-connected paved approach. These locations, windows, materials and trim are inferred. A 2 m canopy model adds 177,966 candidates to 36,330 settlement peaks. The viewer omits five more trunks inside traced junction pavement. All 113,400 survey cells of 25 m contain returns. The 2,891 distinct parcel identifiers and 168 road paths include adjacent land. Species assignment, canopy form and understory are illustrative. Missing source footprints remain gaps. Aerial photography dates to August 2024. Vegetation, surface colors, vehicles and shadows can reflect different dates. Boundary, gate and road depictions are unsuitable for surveying, determining public access or navigation.

[Field notes](dossiers/survey.md) link to the [house](dossiers/096-630-017-000.md), [store](dossiers/096-230-036-000.md), [Winding Creek](dossiers/streets/winding.md) and [entrance](dossiers/streets/entrance.md) dossiers. These are immutable research snapshots for this release. Pending language describes the handoff at the time. Current decisions live in [reviews](reviews/), [priority queue](surveys/queue.json) and [survey log](dossiers/evidence.json). See [AGENTS.md](AGENTS.md) and [lot generator contract](scripts/lots/README.md) for follow-up work.

## Release checks

Run `.venv/bin/python scripts/test_roofs.py` to check five synthetic roof cases. Run `node scripts/tests/understory.mjs` for the placement regression. See the [PBR and offline model checks](reviews/materials.md), [canopy and orbit review](reviews/forest.md), [winter, signal and performance review](reviews/winter.md), [exterior checks](reviews/exteriors.md), [landscape and roof review](reviews/landscape.md) and [first publication](reviews/publication.md) for the visual checks, corrections and limits. Run `.venv/bin/python scripts/verify.py` for the saved release hashes or add `--live` to check all recorded files through the preview server. Output hashes describe this release on the recorded machine. Changes in platform, libraries, inputs or authored work may change them.
