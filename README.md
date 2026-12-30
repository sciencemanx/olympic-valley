# Olympic Valley · Placer County, California

[Open the local viewer](http://127.0.0.1:8878/) with the preview server running. Start with [Homes along Winding Creek](http://127.0.0.1:8878/#homes). Select a parcel for the largest candidate footprint and choose **Frame building**. The **Court** view shows the first authored house. **Landscape** is the default. Switch to **Aerial** for dated source photography or **Relief** for contours. Each of the six stops has an **Evidence** panel. **Survey log** records the milestones of this build.

| Key | Place | Current coverage | Next check |
| --- | --- | --- | --- |
| 1 | [Winding Creek](http://127.0.0.1:8878/#winding) | 1.162 km profile, estimated asphalt edges, Painted Rock Court, two observed approaches and the connected road survey | Resolve branch widths, drainage, signs, road and driveway transitions |
| 2 | [155 Painted Rock Ct](http://127.0.0.1:8878/#painted) | Lot 17, APN 096-630-017-000. Four exterior levels, garage drive, porch, deck, stair, private walk | Locate the downhill stone edge, concealed walls and current finishes |
| 3 | [7-Eleven](http://127.0.0.1:8878/#seven) | Store 23009 at 3041 River Road. Four exterior levels on the northern building of APN 096-230-036-000 | Locate the freestanding sign, complete the shared apron and confirm which building received work |
| 4 | [SR 89 entrance](http://127.0.0.1:8878/#entrance) | Two measured tower frames, 78.3 m apart. Emblems and masonry are illustrative | Survey island outlines, signals and turn lanes |
| 5 | [Olympic Valley Road](http://127.0.0.1:8878/#olympic) | 14 centerline segments from SR 89 to Shirley Canyon Road, 3.774 km ground profile | Build the junctions and bridge decks, proceeding west |
| 6 | [Valley](http://127.0.0.1:8878/#valley) | 70.875 km² of terrain and imagery including parts of adjacent drainages | Extend the point survey, fill missing roofs and update the channel traces |

Drag to orbit, right-drag or Shift-drag to pan, scroll to zoom and use WASD to move. The crosshair restores a stop. Choose **2D** for plan and **Relief** for contours. Select parcels near ground level. Parcel lines hide automatically in close oblique views and can be switched on. At either lot, compare **View LiDAR** and **Site trace** to the exterior. The orange trace is the source footprint candidate. A direct return may be a tree, structure, wire or ground. The profile sliders follow bare earth and can dip below bridge decks.

## Start or rebuild

The original machine has the local data and build. For an existing build, run just `npm run preview` if the server is stopped. For a fresh checkout use uv, Python 3.12 and Node with npm. This build used Node 26 and installed Chrome.

```sh
uv venv --python 3.12
uv pip sync requirements.txt
npm ci
npm run fetch
npm run build
npm run preview
```

The server binds only to 127.0.0.1 on 8878 and serves only `dist/`. The renderer uses local assets. Source links open external sites on request. In a second shell run `npm test` to exercise the live viewer in headless Chrome. Checks include terrain seams, parcel and road joins, research hashes, GLB integrity and all four detail levels per lot, evidence panels, alternate views, point overlays, profiles, parcel picking and mobile layout. Screenshots go to `work/qa/`.

Fetch validates 2,565 local inputs against [SHA-256 receipts](surveys/sha256.json), restoring missing files over the network. Raw files take about 3.2 GB and the derived arrays about 368 MB. Pinned services can change or retire data. Review the [source register](docs/sources.md) before refreshing any receipt. To check the separate public permit snapshot run `uv run scripts/permits.py`. It compares public searches by APN and address to [the saved index](surveys/permit-index.json) and writes the comparison under `work/`. The building index can have gaps and legacy dates.

### Partial builds

```sh
npm run build -- --only ui
npm run publish:survey -- street winding
npm run publish:survey -- street court
npm run publish:survey -- lot 096-630-017-000
npm run publish:street -- winding
npm run publish:street -- entrance
node scripts/lots.mjs 096-630-017-000 --check
npm run publish:lot -- 096-630-017-000
npm run publish:lot -- 096-230-036-000
```

Build stages are `terrain`, `map`, `cloud`, `samples`, `estimates`, `cover`, `paving`, `sites`, `ui` and `lots`, in that order. Update the map stage for changed queue data and UI for changed survey text. The street commands replace one reviewed module at a time. Winding includes the court. The survey commands replace only a selected profile or lot packet. Each lot publisher validates the review, builds four GLBs, loads them back, checks their bounds and replaces its manifest last. Refresh the browser after publication.

## Geometry and evidence

[Frame](surveys/frame.json) uses NAD83 / UTM 10N, EPSG 26910, with origin E 740000, N 4343000, NAVD88 1800 m. Subtract the origin and store east, north and up. The renderer uses east, up and negative north. Grid north is the map reference. Terrain begins at 12.5 m spacing, then 24 higher resolution patches load with 1.25–6.25 m spacing and matched perimeter samples.

[Measurements](surveys/measurements.json) cover 69,256,527 returns in the original survey packets plus 53,949,662 in the additional roof packets. The viewer loads 1,144 context buildings, replacing two with the detailed lots as they decode. Of the 1,144 initial shapes, 835 have level or pitched roof fits, 283 use the median height and 26 use an assumed height. Windows, materials and trim are inferred. There are 36,332 candidate canopy peaks in the settlement crop. The 2,891 distinct parcel identifiers and 168 road paths include adjacent land. The high ridges have no individual tree survey. Missing source footprints remain gaps. Aerial photography dates to August 2024. Vegetation, surface colors, vehicles and shadows can reflect different dates. Boundary, gate and road depictions are unsuitable for surveying, determining public access or navigation.

[Field notes](dossiers/survey.md) link to the [house](dossiers/096-630-017-000.md), [store](dossiers/096-230-036-000.md), [Winding Creek](dossiers/streets/winding.md) and [entrance](dossiers/streets/entrance.md) dossiers. These are immutable research snapshots for this release. Pending language describes the handoff at the time. Current decisions live in [reviews](reviews/), [priority queue](surveys/queue.json) and [survey log](dossiers/evidence.json). See [AGENTS.md](AGENTS.md) and [lot generator contract](scripts/lots/README.md) for follow-up work.

## Release checks

Run `.venv/bin/python scripts/test_roofs.py` to check five synthetic roof cases. See the [landscape and roof review](reviews/landscape.md) and [first publication](reviews/publication.md) for the visual checks, corrections and limits. Run `.venv/bin/python scripts/verify.py` for the saved release hashes or add `--live` to check all 104 published files through the preview server. Output hashes describe this release on the recorded machine. Changes in platform, libraries, inputs or authored work may change them.
