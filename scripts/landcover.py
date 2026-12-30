"""One north-up 3 m context texture, shared across all terrain tile edges."""

import json

import numpy as np
import rasterio.features
from geo import OUT, RAW, B, E, L, N, R, T, features, rings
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
    data = np.stack([occlusion, cover, water], axis=2)
    assert (ncols, nrows) == (3500, 2250) and np.isfinite(data).all()
    Image.fromarray(np.rint(data * 255).astype("uint8")).save(OUT / "cover.png")
    print("Canopy and footprint contact mask", len(peaks), len(polygons))
