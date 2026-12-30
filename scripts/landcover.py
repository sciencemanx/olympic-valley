"""One north-up 3 m context texture, shared across all terrain tile edges."""

import gzip
import json

import numpy as np
import rasterio.features
import shapely as sh
from geo import OUT, RAW, B, E, L, N, R, T, features, grade, rings
from PIL import Image
from rasterio.enums import Resampling
from rasterio.merge import merge
from scipy import ndimage as ndi


def moisture(bands):
    # NAIP green / NIR contrast. Reject isolated pixels, bright roofs and
    # vegetation. Estimated open water is separate from the county tracings.
    _r, g, b, n = bands.astype("f4")
    contrast = (g - n) / (g + n + 1)
    possible = (contrast > 0.105) & (n < 91) & (g < 157) & (b > g * 0.69)
    seeds = possible & (contrast > 0.18)
    label, count = ndi.label(possible, structure=np.ones((3, 3)))
    keep = np.bincount(label[seeds], minlength=count + 1) >= 10
    wet = ndi.binary_closing(keep[label], iterations=1)
    return ndi.gaussian_filter(wet.astype("f4"), 0.52)


def habitat(water, built, tf):
    """Approximate mountain site conditions at 3 m, in the cover grid."""

    def footprint(polygons):
        return (
            rasterio.features.rasterize(polygons, out_shape=water.shape, transform=tf)
            > 0
        )

    def influence(mask, metres):
        distance = ndi.distance_transform_edt(~mask).astype("f4")
        return np.exp((-3 / metres) * distance)

    roads = footprint(
        [
            sh.LineString(path).buffer(4)
            for f in features("roads")
            for path in f["geometry"]["paths"]
        ]
    )
    mapping = json.loads((OUT / "map.json").read_text())
    channels = footprint(
        [
            sh.LineString(np.array(w["xy"]) + [E, N]).buffer(
                4 if w["name"] == "Washeshu Creek" else 8
            )
            for w in mapping["water"]
        ]
    )
    # Height relative to surrounding land differentiates hollows from
    # shoulders. The historic channel traces only influence nearby vegetation.
    y, x = water.shape
    height = grade(
        L + 1.5 + np.arange(x)[None, :] * 3, T - 1.5 - np.arange(y)[:, None] * 3
    )
    slope = np.hypot(*np.gradient(height, 3))
    relief = height - ndi.gaussian_filter(height, 5)
    hollow = np.clip(-relief * 0.45, 0, 1) * np.clip(1.0 - slope * 2, 0, 1)
    wet = np.clip(
        influence(channels | (water > 0.5), 27) * np.clip(1.3 - slope * 2.0, 0.25, 1)
        + 0.58 * hollow,
        0,
        1,
    )
    rock = np.clip((slope - 0.27) * 1.7 + 0.24 * np.maximum(relief, 0), 0, 1)
    data = np.stack([influence(roads, 5), influence(built > 0, 5), wet, rock], axis=-1)
    (OUT / "habitat.gz").write_bytes(
        gzip.compress(
            np.rint(data * 255).astype("u1").tobytes(), compresslevel=5, mtime=0
        )
    )


def publish():
    ds = [rasterio.open(p) for p in sorted(RAW.glob("m_*.tif"))]
    bands, tf = merge(
        ds, bounds=(L, B, R, T), res=3, nodata=0, resampling=Resampling.bilinear
    )
    for d in ds:
        d.close()
    water = moisture(bands)
    nrows, ncols = water.shape
    # Medium range occlusion around the measured peaks and roof outlines.
    peaks = np.fromfile(OUT / "trees.bin", dtype="<f4").reshape(-1, 5)
    i = ((T - N + peaks[:, 2]) / 3).astype(int)
    j = ((peaks[:, 0] + E - L) / 3).astype(int)
    tree = np.zeros_like(water)
    np.add.at(tree, (i, j), np.clip(peaks[:, 4] / 2.4, 0.24, 1.6))
    cover = np.clip(ndi.gaussian_filter(tree, 4.4) * 10, 0, 1)
    contact = np.clip(ndi.gaussian_filter(tree, 0.78) * 3.8, 0, 1)
    keys = json.loads((OUT / "ranges.json").read_text())
    polygons = [
        rings(f)
        for f in features("footprints")
        if str(f["attributes"]["OBJECTID"]) in keys
    ]
    built = rasterio.features.rasterize(
        polygons, out_shape=water.shape, transform=tf, dtype="float32"
    )
    occlusion = np.maximum(contact, ndi.gaussian_filter(built, 1.05))
    water *= 1 - built
    habitat(water, built, tf)
    data = np.stack([occlusion, cover, water], axis=2)
    assert (ncols, nrows) == (3500, 2250) and np.isfinite(data).all()
    Image.fromarray(np.rint(data * 255).astype("uint8")).save(OUT / "cover.png")
    print("Canopy and footprint contact mask", len(peaks), len(polygons))
