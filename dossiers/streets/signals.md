# Traffic signals at SR 89 and Olympic Valley Road

Surveyed 30 December 2026. [Signal measurements](signals.json) supplement the [entrance survey](entrance.md). The [county road joins](https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/Roads/FeatureServer/0) meet at E 1823.90, N 241.99. The east side has a paved access opposite the valley exit. Its public route status is unresolved. Keep it separate from the store access farther north.

## Road views

Google Street View camera GXQuevR5uzW6FZijzliD_Q at 39.204800, −120.199494, October 2022, is in the roadway. Its “2995 River Rd” label locates imagery only. Both Olympic monuments and the channelizing islands match the [lead’s Apple Look Around check](https://maps.apple.com/?ll=39.204807,-120.199444), whose capture date and panorama ID are unknown.

- [East, 91°](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=91&pitch=10&fov=90) shows three overhead heads on the NE mast facing northbound traffic. Two through greens sit inside a red left arrow at the tip. A white U-turn symbol plate sits beside the arrow. The SE mast reaches north over the apron with one red overhead head and a double left-arrow plate marked NO U TURN. The striped highway crossing ends beside this pole.
- [Southwest, 226°](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=226&pitch=15&fov=90) shows the SW island mast. Its outer head is a red left arrow, the inner head a green circle. Its pole repeats this pair below the green Olympic Valley Road right-arrow blade. The NE pole has the opposite blade. A separate short pedestrian post stands across the island cut-through.
- [Northwest, 337°](https://www.google.com/maps/@?api=1&map_action=pano&pano=GXQuevR5uzW6FZijzliD_Q&heading=337&pitch=15&fov=90) shows one four-section overhead head facing the east access, a low red left arrow facing the highway approach, a second angled head and a pedestrian prohibition sign. The northern emblem tower is behind the mast.

Each grey shaft carries two low vehicle heads, a rising curved signal arm and a separate higher, shorter lamp arm. Vehicle heads have dark hoods and yellow-edged black backplates. The seven overhead and eight low vehicle heads are a visual inventory. This single capture gives no timing or turn permissions.

## Placement estimates

[Local frame](../../surveys/frame.json) in metres east and north. Face directions point toward approaching traffic, clockwise from grid north. Runs are horizontal distances from the shaft to estimated head centres along the arm.

| Support | Shaft E, N | Arm end E, N | Face | Head runs |
|---|---|---|---|---|
| NE | 1844.15, 251.25 | 1829.4, 254.5 | 197° | 7.9, 11.8, 14.9 |
| SW | 1811.95, 231.65 | 1820.85, 229.1 | 17° | 3.7, 9.0 |
| SE | 1837.7, 231.85 | 1839.15, 239.0 | 276° | 7.0 |
| NW | 1818.05, 251.35 | 1816.85, 245.45 | 96° | 5.6 |

Recheck using [pinned USGS nodes](../../surveys/lidar.json) from [3DEP](https://usgs-lidar-public.s3.amazonaws.com/CA_SierraNevada_5_2022/ept.json). Transform XY from EPSG 3857 to 26910 and subtract the origin. Clip E 1780–1855 and N 210–270. The original crop ending at E 1840 misses the NE shaft. Follow all returns within 0.95 m laterally of each shaft-to-tip line. The lower arms rise from about 5.3 m to 7.1–7.4 m above ground, visible around local Z 69.5–72.4. The lamp arms reach Z 75, about 10.6 m above grade. Use median ground-class Z within 3 m. The [12 August 2024 orthophoto](https://naipeuwest.blob.core.windows.net/naip/v002/ca/2024/ca_060cm_2024/39120/m_3912055_nw_10_060_20240812.tif) confirms the island and crossing layout at coarser resolution.

Allow about 0.6 m in shaft position, 0.8 m along arms and 0.5 m vertically. These are reconstruction tolerances. Exact footings, low head angles, unlit indications and pedestrian equipment remain uncertain. The SE angled low head’s direction is provisional.
