"""Viewer context only. Estimate continuous upper surfaces and canopy peaks, not finished lots."""

import json
from pathlib import Path

import numpy as np
import rasterio.features
import shapely as sh
from cloud import H, W, X, Y
from geo import CACHE, OUT, RAW, E, N, features, grade, rings, write
from rasterio.transform import from_origin
from scipy import ndimage as ndi
from scipy.spatial import Delaunay


def mass(p, lower, key):
    a, b, c, d = p.bounds
    if a < X + 2 or d > Y - 2 or c > X + W / 2 - 2 or b < Y - H / 2 + 2 or p.area < 20:
        return
    # Limit support to this candidate outline. Eroding at the eaves rejects ground returns.
    ix, iy = int((a - X) * 2) - 2, int((Y - d) * 2) - 2
    raster = lower[iy : int((Y - b) * 2) + 2, ix : int((c - X) * 2) + 2]
    yy, xx = np.indices(raster.shape)
    xx = X + (xx + ix + 0.5) * 0.5
    yy = Y - (yy + iy + 0.5) * 0.5
    mask = sh.contains_xy(p.buffer(-0.25), xx, yy)
    dh = raster - grade(xx, yy)
    good = mask & (dh > 2.15) & (dh < 32)
    if good.sum() < 0.18 * mask.sum() or good.sum() < 30:
        return
    med = np.median(raster[good])
    # Reject isolated treetops. Suppress roof noise and fill missing samples locally.
    good &= abs(raster - med) < (6 if p.area < 750 else 10)
    if good.sum() < 0.17 * mask.sum():
        return
    idx = ndi.distance_transform_edt(~good, return_distances=False, return_indices=True)
    filled = raster[tuple(idx)]
    smooth = ndi.gaussian_filter(ndi.median_filter(filled, size=3), 1.35)
    if np.percentile(abs(smooth[good] - raster[good]), 65) > 1.35:
        return
    # Tighten spacing on the surveyed house and store parcel.
    resolution = (
        0.58
        if key in [10116709, 16665434, 7051750, 12121465]
        else max(1.5, np.sqrt(p.area / 650))
    )
    border = np.array(p.exterior.segmentize(resolution).coords)[:-1]
    x, y = np.mgrid[
        a + resolution / 2 : c : resolution, b + resolution / 2 : d : resolution
    ]
    interior = np.c_[x.ravel(), y.ravel()]
    interior = interior[sh.contains_xy(p.buffer(-resolution * 0.32), *interior.T)]
    pts = np.vstack((border, interior))
    h = ndi.map_coordinates(
        smooth,
        [(Y - pts[:, 1]) * 2 - iy - 0.5, (pts[:, 0] - X) * 2 - ix - 0.5],
        order=1,
        mode="nearest",
    )
    tri = Delaunay(pts).simplices
    centers = pts[tri].mean(axis=1)
    tri = tri[sh.contains_xy(p, *centers.T)]
    if not len(tri):
        return
    info = {
        "id": key,
        "area": round(p.area, 1),
        "coverage": round(float(good.sum() / mask.sum()), 3),
        "support": int(good.sum()),
        "p10_p50_p90_m": [
            round(float(v), 2) for v in np.percentile(dh[good], [10, 50, 90])
        ],
    }
    roof = np.c_[pts[:, 0] - E, h, N - pts[:, 1]]
    bottom = roof[: len(border)].copy()
    bottom[:, 1] = grade(*border.T) - 2.5
    upper = roof[: len(border)]
    walls = np.stack(
        (
            upper,
            bottom,
            np.roll(bottom, -1, axis=0),
            upper,
            np.roll(bottom, -1, axis=0),
            np.roll(upper, -1, axis=0),
        ),
        axis=1,
    ).reshape(-1, 3)
    return info, roof[tri].reshape(-1, 3), walls


def publish():
    lower = np.load(CACHE / "lower.npy", mmap_mode="r")
    upper = np.load(CACHE / "upper.npy", mmap_mode="r")
    stats = json.loads((CACHE / "stats.json").read_text())
    meshes = []
    polygons = []
    for f in features("footprints"):
        for p in sh.get_parts(rings(f)):
            if p.geom_type != "Polygon":
                continue
            polygons.append(p)
            result = mass(p, lower, f["attributes"]["OBJECTID"])
            if result:
                meshes.append(result)
    info, roofs, walls = zip(*meshes)
    assert any(r["id"] == 10116709 for r in info)
    # Retain draw ranges for fallback meshes. A lot GLB replaces only its own footprint.
    ranges = {}
    roof_offset = wall_offset = 0
    for report, top, side in meshes:
        ranges[report["id"]] = [[roof_offset, len(top)], [wall_offset, len(side)]]
        roof_offset += len(top)
        wall_offset += len(side)
    write("ranges.json", ranges)
    for name, group in [("tops", roofs), ("sides", walls)]:
        np.concatenate(group).astype("<f4").tofile(OUT / (name + ".bin"))
    # Project the orthophoto onto estimate roof vertices. Blend toward the
    # interior median to soften tree shadows and one-pixel overhang errors.
    with rasterio.open(next(RAW.glob("m_*55_nw_*.tif"))) as src:
        crop = rasterio.windows.Window(1300, 6950, 7100, 4550)
        image = src.read([1, 2, 3], window=crop).transpose(1, 2, 0)
        transform = src.window_transform(crop)
    colors = []
    for group in roofs:
        col, row = (~transform) * (group[:, 0] + E, N - group[:, 2])
        c = image[row.astype(int), col.astype(int)].astype(float) / 255
        c = c * 0.7 + np.median(c, axis=0) * 0.3
        colors.append(np.clip(c**2.2 * 255, 7, 244))
    np.concatenate(colors).astype("uint8").tofile(OUT / "roof-colors.bin")
    stats.update(
        buildings=len(info),
        footprints=len(polygons),
        priority=[
            r for r in info if r["id"] in [10116709, 16665434, 7051750, 12121465]
        ],
    )
    print(stats, flush=True)
    # One-metre canopy height model. Sample local peaks, exclude roofs and roads.
    m, n = H // 2, W // 2
    exclusions = [p.buffer(1.3) for p in polygons]
    exclusions.extend(
        sh.LineString(xy).buffer(4)
        for f in features("roads")
        for xy in f["geometry"]["paths"]
    )
    blocked = rasterio.features.rasterize(
        exclusions, out_shape=(m, n), transform=from_origin(X, Y, 1, 1)
    )
    height = upper.reshape(m, 2, n, 2).max(axis=(1, 3))
    for j in range(0, m, 100):
        height[j : j + 100] -= grade(
            X + np.arange(n)[None, :] + 0.5, Y - np.arange(j, j + 100)[:, None] - 0.5
        )
    height[(height < 3) | (height > 56) | (blocked > 0)] = 0
    peaks = ndi.gaussian_filter(height, 1.05)
    i, j = np.where(
        (peaks == ndi.maximum_filter(peaks, 7)) & (peaks > 4.8) & (height > 5)
    )
    x, y = j + X + 0.5, Y - i - 0.5
    heights = height[i, j]
    widths = np.clip(0.85 + heights * 0.095, 1.5, 4.4)
    # The south frame creates a canopy peak. Reject only returns on a narrow
    # surveyed tower axis at a compatible height. Keep the raw cloud intact.
    survey = json.loads(Path("dossiers/streets/entrance.json").read_text())
    keep = np.ones(len(x), dtype=bool)
    for tower in survey["estimates"]["towers"]:
        e, n0 = tower["center"]
        angle = np.radians(tower["axisCCWFromEast"])
        c, s = np.cos(angle), np.sin(angle)
        dx, dy = x - E - e, y - N - n0
        keep &= ~(
            (np.abs(c * dx + s * dy) < 5.5)
            & (np.abs(-s * dx + c * dy) < 1.25)
            & (np.abs(heights - tower["height"]) < 1.5)
        )
    x, y, heights, widths = x[keep], y[keep], heights[keep], widths[keep]
    trees = np.c_[x - E, grade(x, y) - 0.6, N - y, heights, widths]
    trees.astype("<f4").tofile(OUT / "trees.bin")
    stats["peaks"] = len(trees)
    write("estimates.json", stats)
    print("Canopy peaks", len(trees))


if __name__ == "__main__":
    publish()
