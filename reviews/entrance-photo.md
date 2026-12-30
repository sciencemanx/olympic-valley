# Entrance tower comparison · 30 December 2026

This is a builder's second look at [the reviewed entrance survey](../dossiers/streets/entrance.md). The [approval](entrance.json) stays tied to research commit `786e80a`. The original survey files are unchanged. This comparison documents the chosen historic appearance and measurements that informed [the tower generator](../src/entrance.js). It does not certify present conditions or substitute for independent visual review.

## Dated street evidence

I opened the approved Google Street View camera in the browser. At both headings Maps identified 2995 River Rd, 39.204800, −120.199494, panorama `GXQuevR5uzW6FZijzliD_Q`, October 2022. That is the camera location. It does not assign an address to either monument. Pitch was +9° and field of view 38° for the two comparisons.

- [North, heading 333°](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=333&pitch=9&fov=38). Four bays across. Counted down from the top, rows 1, 2, 4, 5 and 6 have a mixture of disks, shields and rectangular plaques on diagonal corner ties. Row 3 is open. A pale, see-through screen spanning roughly two row heights has a smaller ring motif. A shallow bowl on a dark tripod stands in front. The [undated Apple comparison](https://maps.apple.com/?ll=39.204807,-120.199444) in the dossier reports seven populated rows. This build follows the dated October arrangement. The discrepancy remains unresolved.
- [South, heading 233°](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=233&pitch=9&fov=38). The blue panels occupy rows 1, 2 and 4. Visible subjects include skiing, a tram, dining, a snowflake, a bed, a bag, walking figures, a golf swing, a bicycle and a swimmer. Rows 3 and 5 are open. The next bay carries warm orange lettering and pale outlines on a dark panel reading “PALISADES TAHOE”. The lower framing remains visible through a second pale screen.
- Both crests extend beyond their frames. They have five thin rings above two outer posts, without the previous central upright. Both lower bands read “INTERNATIONAL MOUNTAIN RESORT”. The north view resolves two levels of rounded fieldstone, a planted ledge and side poles. The southern view leaves more of the masonry in shadow.

## Geometric check

I re-clipped the [USGS cloud](https://usgs-lidar-public.s3.amazonaws.com/CA_SierraNevada_5_2022/ept.json) from [the local node list](../surveys/lidar.json). I retained the approved centers, axes and crest elevations. In the tower frame, X increases rightward when facing the decorated side, D increases toward the roadway and H is height above the survey ground. The local rightward axis in plan is +29.82° north and +109.99° south, measured counterclockwise from east. The south value reverses the survey axis to expose the front.

Clip each cloud to |X| under 3.3 m, |D| under 1 m and 6.81 < H < 16.5 m. Exclude class 18. Fit D = a + bX² with soft L1 residuals and a scale of 0.08 m. For the inner strip use |X| below 0.7 m and for the edge strips use |X| between 2.7 and 3.3 m. The signed depths support a curved face.

| Fit or check | North | South |
| --- | ---: | ---: |
| Fitted a in metres | −0.689 | −0.612 |
| Fitted b in inverse metres | 0.0870 | 0.0864 |
| Median center depth in metres | −0.81 | −0.59 |
| Median edge depth in metres | +0.01 | +0.16 |
| Approximate upper frame H in metres | 16.24 | 16.06 |
| Adopted spacing between rails in metres | 1.825 | 1.84 |
| Verified crest Z in the world frame | 84.26 | 84.95 |

The generator uses a four-segment approximation to the fitted curve. The upright spacing gives a 6.52 m chord. The crest spans about 8.72 m, consistent with the original overall width estimate. The repeated horizontal returns near 16.2, 14.4, 12.6, 10.7, 8.9, 7.1 and 5.1 m above the north ground constrain the bay pitch. Returns near D = 3.3 m and H = 3.5 m in front of its center agree with the bowl. The stepped front rim fades into ground returns near D = 5.5 to 6 m.

## Checks and remaining estimates

An isolated WebGL render used the reconstructed highway camera XY (1819.64, 241.08) with estimated local camera Z 66.7 m. I checked coverage, translucency, crest supports, sightlines and lettering on both sides of the junction. This caught and corrected a depth error on circular plaques. A separate geometry check against the published terrain tiles confirmed finite transforms and vertices, unchanged crest heights and bearings, outward sign normals and the five column depths on each tower. The lead handles the integrated viewer check.

Member sections, precise radii, screen material, panel colors and artwork, fine print, planter profile, pole placement, supports and concealed backs remain estimates. Small heraldic and pictogram details are simplified. The pole silhouettes omit flags. No flame, traffic controls, moving features or newly inferred regulatory signs were added.
