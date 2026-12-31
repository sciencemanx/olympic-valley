"""Rasterize the public point packets once. Keep direct returns for the site inspector."""

import json
from pathlib import Path

import laspy
import numpy as np
from geo import CACHE, OUT, RAW, E, N, Z, grade
from mapdata import queue
from pyproj import Transformer

# Half-metre cells in the settlement crop. Unclassified is not a building label.
X, Y = 738000, 4344200
H, W = 5000, 8000


def prepare():
    nodes = json.loads(Path("surveys/lidar.json").read_text())
    transformer = Transformer.from_crs(3857, 26910, always_xy=True)
    upper = np.zeros((H, W), dtype="f4")
    lower = np.full((H, W), np.inf, dtype="f4")
    scans = {s["id"]: s["scan"] for s in queue() if "scan" in s}
    parts = {key: [] for key in scans}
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
        for site, scan in scans.items():
            east, north = scan["center"]
            r = scan["radius"]
            take = inside & (abs(x - (E + east)) < r) & (abs(y - (N + north)) < r)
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
        if not any(len(p) for p in packets):
            raise ValueError(f"No settlement LiDAR returns in scan window for {key}")
        pts = np.concatenate(packets)
        stats[key] = len(pts)
        # Signed centimetres from a local origin. The optional third component
        # handles higher elevations. The fourth channel is height above the DEM.
        scan = scans[key]
        offset = scan.get("origin", scan["center"])
        origin = np.zeros(4)
        origin[: len(offset)] = offset
        q = np.rint((pts - origin) * 100)
        if np.abs(q).max() >= 32767:
            raise ValueError(
                f"Adjust scan origin or radius for {key} to fit signed centimetres"
            )
        q.astype("<i2").tofile(OUT / (key + ".bin"))
    np.save(CACHE / "upper", upper)
    np.save(CACHE / "lower", lower)
    print(stats)
    (CACHE / "stats.json").write_text(json.dumps(stats, indent=2) + "\n")


if __name__ == "__main__":
    prepare()
