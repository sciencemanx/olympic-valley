"""The shared local metric frame. Arrays run north to south."""

import json
from functools import lru_cache
from pathlib import Path

import numpy as np
import rasterio
import rasterio.merge
import shapely as sh
from scipy.ndimage import map_coordinates

RAW = Path("data/raw")
OUT = Path("dist")
CACHE = Path("data/derived")
CACHE.mkdir(parents=True, exist_ok=True)
OUT.mkdir(exist_ok=True)
FRAME = json.loads(Path("surveys/frame.json").read_text())
E, N, Z = FRAME["origin"]
L, B, R, T = FRAME["bounds"]
bounds = sh.box(L, B, R, T)


def features(name):
    return json.loads((RAW / (name + ".json")).read_text())["features"]


def rings(f):
    # ArcGIS outer rings run clockwise. XOR also handles multipart and island rings.
    rings = f["geometry"]["rings"]
    p = sh.Polygon(rings[0]).buffer(0)
    for r in rings[1:]:
        p = p.symmetric_difference(sh.Polygon(r).buffer(0))
    return p


def local(xy):
    return np.round(np.array(xy) - [E, N], 2).tolist()


def write(filename, obj):
    dst = OUT / filename
    tmp = dst.with_suffix(".new")
    tmp.write_text(json.dumps(obj, allow_nan=False, separators=(",", ":")))
    tmp.replace(dst)


@lru_cache
def ground():
    ds = [rasterio.open(p) for p in sorted(RAW.glob("USGS_1M*.tif"))]
    assert len(ds) == 2 and all(x.crs.to_epsg() == 26910 for x in ds)
    data, _ = rasterio.merge.merge(ds, bounds=(L, B, R, T), res=1)
    for x in ds:
        x.close()
    assert data.min() > 1700 and data.max() < 3000
    return data[0] - Z


def grade(x, y):
    x, y = np.broadcast_arrays(x, y)
    return map_coordinates(
        ground(),
        [(T - y - 0.5).ravel(), (x - L - 0.5).ravel()],
        order=1,
        mode="nearest",
    ).reshape(x.shape)
