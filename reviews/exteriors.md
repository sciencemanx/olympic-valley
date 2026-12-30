# Exterior publication review · 30 December 2026

The research snapshots remain unchanged. Each project has separate research and construction assignments recorded in its approval file. The lead published both lots and the two towers. An independent reviewer checked reference alignment and visual defects. See the [earlier publication](publication.md) for the original research commits, parcel checks and initial review.

## 155 Painted Rock Court

[Exterior camera fits](painted-photo.md) · [Listing gallery](https://www.trulia.com/home/155-painted-rock-ct-olympic-valley-ca-96146-17704154) · [Front](http://127.0.0.1:8878/#painted-front) · [Deck](http://127.0.0.1:8878/#painted-deck)

The lead inspected both exterior listing views and compared the paired renders. Street cameras did not establish a view of this house. The independent reviewer could access the annotated listing landmarks but could not reopen the original listing images. The initial review compared the four principal roof peaks within about 15 pixels of the fitted front view, the porch foot points within about six pixels, and the three rear peaks within about eight pixels on 1,024 × 683 frames. Some of the same points constrain the cameras. These are image alignment checks, with no independent ground control.

The driveway was short on the north side and disappeared on the distant model. The new surface reaches both garage thresholds in all four levels and follows the Roads control. The turn in the covered stair, west balcony, paired openings, porch supports, chimney, downhill bay, glazing and deck were rebuilt. The independent reviewer found a south rake protruding through the west gable. The intersection now follows the slope to within a 4 cm lap. A second check at the garage and southwest cameras shows the protrusion gone. The deck preset was also moved clear of a nearby estimated tree.

The north deck return differs by about 36 horizontal pixels at one fitted landmark. Its exact offset, lower stone edge, hidden walls, trims, stair count, finish colors and current condition remain estimates. See commits `0a22103`, `feda77b` and `e5f4306`.

## 7-Eleven at 3041 River Road

[Photograph alignment and sources](store-photo.md) · [Storefront](http://127.0.0.1:8878/#seven-front)

The builder and reviewer compared the oblique and frontal photos with the model. The revised fascia sign center lands within approximately three pixels in the oblique comparison. The east glazing, door pair, address, shingle courses, canopy, raised walk, marked stall, ice chest and wood bins are revised. The public photos disagree on kiosk position. The model uses a compromise. Roof wear, glazing reflections and stock are simplified. The detached highway sign and unseen rear openings remain unresolved. The adjacent structures on the parcel have separate identities. See `b9a6b98`.

## Olympic Valley Road entrance

[Dated comparison](entrance-photo.md) · [Junction](http://127.0.0.1:8878/#entrance)

The curved frames have four bays across and eight vertically. The builder rechecked both bearings in the October 2022 Google panorama. The reviewer compared the model to the recorded observations and found the expected five rings, 20 north plaques and 12 south pictograms. An undated Apple view suggests a different north configuration. This release follows the dated view. Emblems, screens, masonry, flagpoles, cauldron details and unseen sides remain illustrative. Traffic signals and current lane permissions remain open. See `30f8865`.

## Release checks

The two detailed generators produced 51,187 / 16,527 / 2,967 / 1,035 triangles for 155 and 42,726 / 2,282 / 688 / 102 for the shop, in order from near to far. The coarse shop level preserves the mass. The 1,142 other context buildings use procedural rules with 1,043 estimated entries and 277 suggested garages. The rules can still mistake rock, parking areas or shadows for driveways. The 214,299 crown candidates include coarse ridge estimates. Trees may occlude roads, driveways or walls.

Chrome checks covered the six places, both lot manifests and eight levels, parcel selection, profiles, point overlays, building and road layers, seasons, winter cover, exterior deep links and mobile layout. The lead inspected the actual close and context renders, the garage and deck, the driveway with buildings disabled, both towers and mobile views. A temporary shader compilation failure left a shadow without a visible house. The varying declaration was corrected. The tests now fail on console errors at every capture. The final run reported no WebGL errors or unexpected external requests. All 3,772 source digests passed. The independent staged and live trees matched on 110 files. All [release hashes](../surveys/viewer-sha256.json) were checked over local HTTP.
