"""Infer broad hard surfaces near mapped streets from the four-band orthophoto."""

import numpy as np
import rasterio.features
import shapely as sh
from cloud import H, W, X, Y
from geo import CACHE, OUT, RAW, features, grade, rings
from PIL import Image
from rasterio.enums import Resampling
from rasterio.merge import merge
from scipy import ndimage as ndi


def publish():
    # Work on the same settlement crop as the surface model. Only classified
    # ground color transitions are exported. No routing is inferred here.
    h, w = H // 2, W // 2
    with rasterio.open(next(RAW.glob("m_*55_nw_*.tif"))) as src:
        data, tf = merge(
            [src],
            bounds=(X, Y - h, X + w, Y),
            res=1,
            nodata=0,
            resampling=Resampling.bilinear,
        )
    r, g, b, n = data.astype("f4")
    potential = (
        (n < 1.07 * g)
        & (n < 1.08 * r)
        & (b > 0.86 * g)
        & (b > 0.82 * r)
        & (g > 58)
        & (r < 219)
        & (n > 0.52 * g)
    )
    # Below-canopy and roof pixels are unreliable. Reject elevated last
    # returns, footprints and water, and trim specular or noisy fragments.
    lower = np.load(CACHE / "lower.npy", mmap_mode="r").reshape(h, 2, w, 2).min((1, 3))
    for i in range(0, h, 100):
        ground = grade(
            X + 0.5 + np.arange(w)[None, :], Y - 0.5 - np.arange(i, i + 100)[:, None]
        )
        a = lower[i : i + 100]
        potential[i : i + 100] &= (~np.isfinite(a)) | (a - ground < 1.05)
    roads = [
        sh.LineString(path).buffer(4.0)
        for f in features("roads")
        for path in f["geometry"]["paths"]
    ]
    near = rasterio.features.rasterize(roads, out_shape=(h, w), transform=tf).astype(
        bool
    )
    buildings = rasterio.features.rasterize(
        [rings(f) for f in features("footprints")], out_shape=(h, w), transform=tf
    ).astype(bool)
    surface = ndi.binary_closing(potential & ~buildings, iterations=2)
    surface = ndi.binary_opening(surface)
    labels, count = ndi.label(surface)
    connected = np.bincount(labels[near], minlength=count + 1) > 0
    sizes = np.bincount(labels.ravel(), minlength=count + 1)
    keep = (connected & (sizes > 18)) | (sizes > 280)
    keep[0] = False
    areas = keep[labels] & ~buildings
    # The reviewed house mesh already owns its complete private drive and
    # front walk. Keep the coarse hard-surface class out of this parcel.
    (lot,) = [
        rings(f)
        for f in features("parcels")
        if f["attributes"]["Apn"] == "096-630-017-000"
    ]
    areas[
        rasterio.features.rasterize(
            [lot.buffer(4.5)], out_shape=(h, w), transform=tf
        ).astype(bool)
    ] = False
    # Smooth the transition to verge and forest floor. Suppress isolated
    # patches at the crop perimeter.
    field = ndi.gaussian_filter(areas.astype("f4"), 0.88)
    for a in (field, field.T):
        a[:12] *= np.linspace(0, 1, 12)[:, None]
        a[-12:] *= np.linspace(1, 0, 12)[:, None]
    Image.fromarray(np.rint(field * 255).astype("uint8")).save(OUT / "paving.png")
    print("Estimated hard surface cells", areas.sum(), flush=True)


if __name__ == "__main__":
    publish()
