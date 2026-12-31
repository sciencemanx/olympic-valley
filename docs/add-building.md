# Add or revise a building

A detailed model replaces one estimated building on one surveyed parcel. The estimated shell stays visible until the model loads. A street and a lot have separate publication commands so that changing one driveway does not require rebuilding the valley.

## Try an existing building

Follow the [full setup](../README.md#start-or-rebuild) once. From the project root, this checks the four levels of the house without replacing any files in `dist/`.

```sh
apn=096-630-017-000
node scripts/lots.mjs "$apn" --check
```

Read the [house dossier](../dossiers/096-630-017-000.md), [review](../reviews/096-630-017-000.json) and [generator](../scripts/lots/096-630-017-000.mjs) together. For a material or geometry correction within the reviewed scope, edit the generator and proceed to step 4. If evidence or scope changes, repeat research and review. For a preview with no terrain downloads, use [the two model examples](../README.md#try-the-buildings-first).

## 1. Verify the address and the right footprint

Start from the [priority queue](../surveys/queue.json). Assign a researcher, a separate builder and an independent reviewer. Use the [source register](sources.md) and record dates, links and unknowns as you work.

* Match the Placer parcel number (APN) to a county address point **inside** the parcel, the situs address, assessor map, road name and neighboring address order. Confirm the building against orthophotography and direct returns. A store address can fall in the parking lot.
* In the valley viewer, select the parcel, frame the candidate and compare relief with the aerial. Check the Microsoft footprint `OBJECTID` against `data/raw/footprints.json`, `dist/buildings.json` and `dist/ranges.json`. The chosen footprint's centroid must lie on the lot and at least 94% of its area must be inside. On a shared lot, resolve which building is shown in the imagery. Keep ambiguous matches out of the queue.
* Trace the drive in local east and north metres from its street join toward the private apron. Check the slope and the garage orientation. The road builder owns the public surface. Agree on the join before either side builds.
* Check actual road imagery in Google Street View and Apple Look Around where available. Record camera or panorama ID, date, location, direction and which façade is visible. Reject business panoramas and distant cameras with blocked sightlines. Look for matched MLS or listing exteriors, including marked aerials. Leave unseen windows, returns and materials uncertain.
* Check [Placer Building records](https://aca-prod.accela.com/PLACERCO/Cap/CapHome.aspx?module=Building&TabName=Building) by APN and street number. Compare addresses on shared parcels. Distinguish index date, issue date, completion and scope. The two example searches are in [permits.py](../scripts/permits.py). To extend the local comparison, add both queries there and run `uv run scripts/permits.py`. Inspect the diff under `work/` before updating the [redacted index](../surveys/permit-index.json). A changed index stops the script for review. A missing record proves little.

Keep raw captures and point clouds local. Commit observations and source links only. Exclude occupants, contacts, photo metadata, interiors and personal files.

## 2. Register the survey

Follow the existing house or [store](../dossiers/096-230-036-000.json) shape. Set `apn` in your shell to the new hyphenated county number. Preserve the six initial stops in order.

| File | Add |
| --- | --- |
| [surveys/queue.json](../surveys/queue.json) | Append a stop with a unique lowercase alphanumeric `id` starting with a letter, `title`, `type`, `state`, `apn`, uppercase county `address` without the locality, `summary` and `next`. The map builder verifies the exact street and locality and derives the address point. |
| [surveys/owners.json](../surveys/owners.json) | Under `lot`, key by APN. Set `site` to the stop ID, `object` to the numeric footprint ID, `drive` to a polyline of at least two local `[east, north]` pairs ending on the parcel and `basis` to the supporting evidence. This is a geometry registry. |
| [dossiers/evidence.json](../dossiers/evidence.json) | Add an entry keyed by stop ID. Use a `facts` array of strings, `sources` and optional `views` arrays of `[label, httpsURL]` pairs, and optional `sections` pairs of heading and text. Add a short `activity` item when the work is ready. |

[The frame](../surveys/frame.json) uses NAD83 / UTM zone 10N, EPSG 26910, and NAVD88 metres. Subtract `[740000, 4343000, 1800]` from survey east, north and up. Three.js uses `[east, up, -north]`. The point `[741620, 4344053.5, 1879.7]` becomes local `[1620, 1053.5, 79.7]` and Three.js `[1620, 79.7, -1053.5]`.

The optional queue field `aim` is a local east, north, up triple. By default the viewer aims 4 m above the grade at the midpoint of the approved outline's bounds. Optional `camera` is distance in metres, tilt and azimuth in degrees, defaulting to `[43, 20, 0]`. New lots get Oblique, Reverse and Roof views. Register evidence-based poses in `lotViews` in [app.js](../src/app.js) when available. These poses use a different order after the target, with distance, azimuth and then tilt. Keep the initial camera inside the 180 m close range. Adjust the view count check in [test.mjs](../scripts/test.mjs) if you add more than three poses.

```sh
npm run build -- --only map
npm run publish:survey -- lot "$apn"
```

Check `dist/lot/<APN>.json` and that the footprint is in the context ranges. The first survey creates a null model manifest until a builder publishes the replacement. The main test suite expects every queued detailed lot to be published.

If the lot lies in the settlement LiDAR crop, you can add a queue field like the house's `"scan": {"center":[1618,1053],"radius":65,"origin":[1600,1050]}`. Radius is half the width of a square in metres. Signed centimetre offsets must fit in 16 bits. Origin defaults to the center with local up zero, or supply a third coordinate to adjust the elevation offset. Omit the scan outside coverage. For a scan change rerun `map`, `cloud` and `estimates` in order with `npm run build -- --only STAGE`. Review the difference between `dist/estimates.json` and [measurements.json](../surveys/measurements.json) before updating the latter.

## 3. Hand off the evidence

The researcher commits `dossiers/<APN>.md` and its paired JSON. Separate direct observations from estimates and include measurement methods, conflicts, dates, gaps and sources. The viewer reads `observations`, `estimates`, optional `permitHistory`, `questions` or `gaps` and at least two source objects with `label` and an HTTPS `url`. See the [house JSON](../dossiers/096-630-017-000.json).

```sh
git log -1 --format=%H -- "dossiers/$apn.md" "dossiers/$apn.json"
shasum -a 256 "dossiers/$apn.md" "dossiers/$apn.json"
```

An independent reviewer verifies the target and the proposed scope against the imagery and surveys. Record their decision in `reviews/<APN>.json` using the [store review](../reviews/096-230-036-000.json) as a schema. Set `apn`, `researchCommit`, `date`, `stage`, three distinct role labels (`researcher`, `builder`, `reviewer`), `inputs.md`, `inputs.json` and a written `review`. Set `approved` to true only after that check. Changed dossier bytes require a fresh review.

## 4. Build and inspect

Create `scripts/lots/<APN>.mjs` using the [generator contract and window example](../scripts/lots/README.md). Fit the ridges and eaves first. Check wall offsets, steps, retaining edges, doors, trim, reveals, rails, siding, driveway and garage against the approved evidence. Mark inferred dimensions in comments. Each of four levels must fit the fine terrain. The bounding box center must be within 50 m of the address point. Relative to grade there, the highest point must be between 2 and 28 m and the lowest above −24 m. Investigate a failed fit before changing any bounds.

```sh
node scripts/lots.mjs "$apn" --check
npm run publish:lot -- "$apn"
npm run build -- --only ui
npm run build -- --only snow
node scripts/tests/lotMaterials.mjs
node scripts/tests/lotSnow.mjs
```

These publication commands write to local `dist/`. Each lot export checks the approval, builds and reloads four GLBs, checks their materials and bounds and replaces `dist/lot/<APN>/model.json` last. File hashes cover the generated bytes. A separate hash covers the generator, shared packing and materials code, package lock, ownership row and reviewed inputs. Register any new shared generator dependencies in [lot-source.mjs](../scripts/lot-source.mjs). Rebuild all lots with `npm run build -- --only lots` after changing shared code. Repeat the snow bake after changes to roofs, aprons or street geometry.

Start `npm run preview` if needed. Open `http://127.0.0.1:8878/#<id>`, then try `#<id>-oblique`, `#<id>-reverse` and `#<id>-roof` for the default views. Compare the outline, site trace, grade, point overlay where available and matched exterior photos. Check near and far silhouettes around 180, 500 and 1,400 m, glass at several angles, shadows, roof snow and plowed driveway edges. Add specific roof and clearance probes to [lotSnow.mjs](../scripts/tests/lotSnow.mjs) for important geometry. The standalone model viewer has its own explicit list of examples in [preview-files.mjs](../scripts/preview-files.mjs), [sites.js](../scripts/preview/sites.js) and [its controls](../scripts/preview/index.html).

## 5. Review and release

Have a second person or agent compare the actual viewer with the evidence. Record corrections and remaining estimates in a separate publication note under `reviews/`. Update status and activity and rebuild `map` and `ui` if those inputs changed. Run `npm test` in another shell with the full viewer running and Chrome installed. Check the saved images in `work/qa/`. The [existing review](../reviews/exteriors.md) shows what to cover.

Commit the source and survey changes in focused commits. For a release, build a second clean checkout at the same revision with the [full setup](../README.md#start-or-rebuild). You can reuse a verified raw cache. Run the following in the original checkout, replacing the comparison path.

```sh
.venv/bin/python scripts/verify.py --compare ../second-checkout/dist --live --record
git diff -- surveys/viewer-sha256.json
```

Review the changed files. The receipt skips superseded content-addressed GLBs, which may still be in use. Leave all generated data, caches, screenshots and models out of Git.

## Adjacent streets

A street uses its own key, county path and start point in [owners.json](../surveys/owners.json). Check the path direction and joins in [network.json](../surveys/network.json). Use `npm run publish:survey -- street winding` for the measured profile and `npm run publish:street -- winding` for the reviewed surface module. A new street module also needs a dossier pair in `dossiers/streets/`, a review, registration in [streets.py](../scripts/streets.py), wiring in the viewer and a matching snow receiver. Preserve the existing public and private join and avoid a second overlapping surface. Rebuild snow and inspect the transition at street height.
