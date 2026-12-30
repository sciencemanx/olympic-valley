"""Extend the settlement peaks with a uniform 2 m CHM across the map."""

import json
from pathlib import Path

import laspy
import numpy as np
import rasterio.features
import shapely as sh
from geo import CACHE, RAW, B, E, L, N, R, T, Z, features, grade
from pyproj import Transformer
from rasterio.transform import from_origin
from scipy import ndimage as ndi


def sample():
    other = json.loads(Path("surveys/canopy-nodes.json").read_text())
    keys = {**other}
    for name in ("lidar", "roof-nodes"):
        for key, n in json.loads(Path(f"surveys/{name}.json").read_text()).items():
            if int(key.split("-")[0]) <= 9:
                assert key not in keys
                keys[key] = n
    surface = np.zeros(((T - B) // 2, (R - L) // 2), dtype="f4")
    coverage = np.zeros(((T - B) // 25, (R - L) // 25), dtype="u4")
    transformer = Transformer.from_crs(3857, 26910, always_xy=True)
    for i, (key, count) in enumerate(keys.items()):
        if not i % 200:
            print("Canopy packets", i, len(keys), flush=True)
        pts = laspy.read(RAW / (key + ".laz"))
        assert len(pts) == count
        x, y = transformer.transform(np.asarray(pts.x), np.asarray(pts.y))
        x, y = x - L, T - y
        inside = (x >= 0) & (y >= 0) & (x < R - L) & (y < T - B)
        np.add.at(
            coverage, ((y[inside] / 25).astype(int), (x[inside] / 25).astype(int)), 1
        )
        valid = inside & np.isin(np.asarray(pts.classification), [1, 3, 4, 5])
        i, j = (y[valid] / 2).astype(int), (x[valid] / 2).astype(int)
        np.maximum.at(surface, (i, j), np.asarray(pts.z)[valid] - Z)
    np.savez(CACHE / "frame-chm.npz", surface=surface, coverage=coverage)


def extend(trees, polygons, stats):
    with np.load(CACHE / "frame-chm.npz") as data:
        upper = data["surface"]
        coverage = data["coverage"]
    tf = from_origin(L, T, 2, 2)
    blocked = rasterio.features.rasterize(
        [p.buffer(2.7) for p in polygons]
        + [
            sh.LineString(path).buffer(5.3)
            for f in features("roads")
            for path in f["geometry"]["paths"]
        ],
        out_shape=upper.shape,
        transform=tf,
    )
    # Keep original surveyed returns. Prevent the same crown being
    # represented twice at the transition between surveys.
    occupied = np.zeros_like(blocked)
    occupied[
        ((T - N + trees[:, 2]) / 2).astype(int), ((trees[:, 0] + E - L) / 2).astype(int)
    ] = 1
    avoid = ndi.maximum_filter(occupied, 7) > 0
    m, n = upper.shape
    for j in range(0, m, 100):
        upper[j : j + 100] -= grade(
            L + 1 + np.arange(n)[None, :] * 2,
            T - 1 - np.arange(j, min(j + 100, m))[:, None] * 2,
        )
    upper[(upper < 3) | (upper > 54) | (blocked > 0)] = 0
    support = ndi.uniform_filter((upper > 3).astype("f4"), 3)
    smoothed = ndi.gaussian_filter(upper, 0.83)
    i, j = np.where(
        (smoothed == ndi.maximum_filter(smoothed, 5))
        & (support > 0.26)
        & (smoothed > 4)
        & (upper > 5)
        & ~avoid
    )
    x, y = L + 1 + j * 2, T - 1 - i * 2
    heights = upper[i, j]
    # Keep tower axes free of duplicate vegetation at the junction.
    for tower in json.loads(Path("dossiers/streets/entrance.json").read_text())[
        "estimates"
    ]["towers"]:
        e, north = tower["center"]
        keep = (x - E - e) ** 2 + (y - N - north) ** 2 > 6**2
        x, y, heights = x[keep], y[keep], heights[keep]
    # One coarse cell over the north approach falls inside the flared
    # asphalt. Eight high returns occupy only 0.21 m vertically (Z 75.18
    # to 75.39), consistent with a light fixture. See reviews/winter.md.
    keep = ~(
        (np.hypot(x - E - 1824.12, y - N - 276.13) < 1.45)
        & (np.abs(heights - 11.5) < 0.6)
    )
    x, y, heights = x[keep], y[keep], heights[keep]
    new = np.c_[
        x - E,
        grade(x, y) - 0.6,
        N - y,
        heights,
        np.clip(0.85 + heights * 0.095, 1.5, 4.4),
    ]
    other = json.loads(Path("surveys/canopy-nodes.json").read_text())
    stats.update(
        innerPeaks=len(trees),
        outerPeaks=len(new),
        canopyNodes=len(other),
        canopyReturns=sum(other.values()),
        surveyCells=int(coverage.size),
        surveyedCells=int(np.count_nonzero(coverage)),
    )
    print(
        "Canopy extent",
        stats["surveyedCells"],
        "of",
        coverage.size,
        "25 m cells;",
        len(new),
        "additional peaks",
        flush=True,
    )
    return np.concatenate([trees, new])


if __name__ == "__main__":
    sample()
