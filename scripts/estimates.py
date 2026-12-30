"""Fitted context buildings and estimated canopy peaks."""

import json
from pathlib import Path

import canopy
import numpy as np
import rasterio.features
import shapely as sh
import shells
from cloud import H, W, X, Y
from geo import CACHE, OUT, E, N, features, grade, write
from rasterio.transform import from_origin
from scipy import ndimage as ndi


def publish():
    upper = np.load(CACHE / "upper.npy", mmap_mode="r")
    stats = json.loads((CACHE / "stats.json").read_text())
    polygons = shells.publish(stats)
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
    # Two bright lamp returns were previously rendered as trees in the
    # eastern approach. Require both a horizontal and a height match.
    signals = json.loads(Path("dossiers/streets/signals.json").read_text())
    for mast in signals["geometryEstimates"]["masts"]:
        e, north, z = mast["lamp"]
        keep &= ~(
            (np.hypot(x - E - e, y - N - north) < 0.95)
            & (np.abs(heights - (z - mast["base"][2])) < 0.8)
        )
    x, y, heights, widths = x[keep], y[keep], heights[keep], widths[keep]
    trees = np.c_[x - E, grade(x, y) - 0.6, N - y, heights, widths]
    trees = canopy.extend(trees, polygons, stats)
    trees.astype("<f4").tofile(OUT / "trees.bin")
    stats["peaks"] = len(trees)
    write("estimates.json", stats)
    print("Canopy peaks", len(trees))


if __name__ == "__main__":
    publish()
