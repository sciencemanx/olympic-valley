"""Rasterize the public point packets once. Keep direct returns for the site inspector."""

import json
from pathlib import Path

import laspy
import numpy as np
from geo import CACHE, OUT, RAW, E, N, Z, grade
from pyproj import Transformer

# Half-metre cells in the settlement crop. Unclassified is not a building label.
X, Y = 738000, 4344200
H, W = 5000, 8000


def prepare():
    nodes = json.loads(Path("surveys/lidar.json").read_text())
    transformer = Transformer.from_crs(3857, 26910, always_xy=True)
    upper = np.zeros((H, W), dtype="f4")
    lower = np.full((H, W), np.inf, dtype="f4")
    parts = {"painted": [], "seven": []}
    check = []
    count = 0
    for i, (key, number) in enumerate(nodes.items()):
        las = laspy.read(RAW / (key + ".laz"))
        assert number == len(las)
        x, y = transformer.transform(np.asarray(las.x), np.asarray(las.y))
        z = np.asarray(las.z) - Z
        cls = np.asarray(las.classification)
        col = np.floor((x - X) * 2).astype(int)
        row = np.floor((Y - y) * 2).astype(int)
        inside = (col >= 0) & (col < W) & (row >= 0) & (row < H) & (z > 0) & (z < 550)
        count += int(inside.sum())
        sample = inside & (cls == 2)
        if sample.any():
            xx, yy, zz = [v[sample][::91] for v in (x, y, z)]
            check.extend(zz - grade(xx, yy))
        inside &= (cls == 1) | (cls == 2)
        np.maximum.at(upper, (row[inside], col[inside]), z[inside])
        last = inside & (
            np.asarray(las.return_number) == np.asarray(las.number_of_returns)
        )
        np.minimum.at(lower, (row[last], col[last]), z[last])
        for site, cx, cy, r in [
            ("painted", 741618, 4344053, 65),
            ("seven", 741810, 4343384, 90),
        ]:
            take = inside & (abs(x - cx) < r) & (abs(y - cy) < r)
            if take.any():
                xx, yy, zz = [v[take] for v in (x, y, z)]
                dz = zz - grade(xx, yy)
                datum = np.stack([xx - E, yy - N, zz, dz], axis=1)
                parts[site].append(datum[(dz >= -0.5) & (dz <= 65)])
        if i % 200 == 0:
            print("Reduced", i, "of", len(nodes), flush=True)
    stats = {
        "nodes": len(nodes),
        "returns": sum(nodes.values()),
        "cropped": count,
        "groundSamples": len(check),
        "groundMedian": round(float(np.median(check)), 3),
        "groundAbs95": round(float(np.percentile(np.abs(check), 95)), 3),
    }
    for key, packets in parts.items():
        pts = np.concatenate(packets)
        stats[key] = len(pts)
        # fixed spatial origins, cm shorts, 4th channel is height above the DEM
        origin = np.array(
            [
                1600 if key == "painted" else 1800,
                1050 if key == "painted" else 380,
                0,
                0,
            ]
        )
        q = np.rint((pts - origin) * 100)
        assert np.abs(q).max() < 32767
        q.astype("<i2").tofile(OUT / (key + ".bin"))
    np.save(CACHE / "upper", upper)
    np.save(CACHE / "lower", lower)
    print(stats)
    (CACHE / "stats.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    prepare()
