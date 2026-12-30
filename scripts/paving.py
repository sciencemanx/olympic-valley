"""Classify likely hard surfaces from native four-band photography and canopy returns."""

import gzip

import numpy as np
import rasterio.features
import shapely as sh
from cloud import H, W, X, Y
from geo import CACHE, OUT, RAW, E, N, features, grade, rings
from rasterio.merge import merge
from scipy import ndimage as ndi

# North-up one metre output covering all mapped neighborhoods. A single
# compressed red channel avoids a 200 MB RGBA texture on the GPU.
LEFT, TOP, WIDTH, HEIGHT = E - 5000, N + 4000, 7600, 6750


def classify(data):
    # Classify before downsampling. Bright concrete and cool shadows can
    # both belong to the same driveway. Reject NIR-bright grass and red soil.
    r, g, b, n = data.astype("f4")
    neutral = (
        (n < 1.09 * g)
        & (n < 1.085 * r)
        & (b > 0.865 * g)
        & (b > 0.86 * r)
        & (n > 0.55 * g)
    )
    shade = (
        (g > 34)
        & (g < 100)
        & (b > 0.91 * g)
        & (r > 0.75 * g)
        & (n < 1.24 * r)
        & (n > 0.64 * g)
    )
    return ((neutral & (g > 46)) | shade) & (r < 242) & (g > 0)


def publish():
    footprints = [rings(f) for f in features("footprints")]
    roads = [
        sh.LineString(path).buffer(4)
        for f in features("roads")
        for path in f["geometry"]["paths"]
    ]
    tree = sh.STRtree(footprints + roads)
    drives = [
        rings(f)
        for f in features("parcels")
        if f["attributes"]["Apn"] == "096-630-017-000"
    ]
    assert len(drives) == 1
    lot = drives[0].buffer(0.35)
    sources = [rasterio.open(p) for p in sorted(RAW.glob("m_*.tif"))]
    lower = (
        np.load(CACHE / "lower.npy", mmap_mode="r")
        .reshape(H // 2, 2, W // 2, 2)
        .min((1, 3))
    )
    out = np.zeros((HEIGHT, WIDTH), dtype="u1")
    for i in range(0, HEIGHT, 750):
        for j in range(0, WIDTH, 750):
            # Project pixel centers to native 60 cm NAIP on an aligned tile
            # with a 45 m halo for street connectivity at the output seams.
            left, top = LEFT + j - 45, TOP - i + 45
            box = sh.box(left, top - 840, left + 840, top)
            ids = tree.query(box)
            if not len(ids):
                continue
            items = tree.geometries.take(ids)
            a, tf = merge(sources, bounds=box.bounds, res=0.6, nodata=0)

            def mask(shapes, shape=a.shape[1:], transform=tf):
                return rasterio.features.rasterize(
                    shapes, out_shape=shape, transform=transform
                ).astype(bool)

            walls = mask(items[ids < len(footprints)])
            near = mask(items[ids >= len(footprints)])
            if not near.any() and not walls.any():
                continue
            potential = classify(a) & ~walls
            # Reject elevated last returns in the high-density crop.
            x = left + 0.3 + 0.6 * np.arange(a.shape[2])
            y = top - 0.3 - 0.6 * np.arange(a.shape[1])
            c = np.flatnonzero((x >= X) & (x < X + W / 2))
            r = np.flatnonzero((y <= Y) & (y > Y - H / 2))
            if len(c) and len(r):
                h = lower[(Y - y[r, None]).astype(int), (x[c] - X).astype(int)]
                ground = grade(x[c][None, :], y[r, None])
                potential[np.ix_(r, c)] &= ~np.isfinite(h) | (h - ground < 1.25)
            kernel = ndi.generate_binary_structure(2, 1)
            open_ground = ndi.binary_closing(potential, kernel, iterations=2) & ~walls
            clean = ndi.binary_opening(open_ground, kernel, iterations=2)
            labels, count = ndi.label(clean, structure=np.ones((3, 3)))
            sizes = np.bincount(labels.ravel(), minlength=count + 1) * 0.36
            contacts = np.bincount(labels[near], minlength=count + 1)
            edges = ndi.binary_dilation(walls, iterations=9)
            aprons = np.bincount(labels[edges], minlength=count + 1)
            # Keep plausible aprons cut off by foliage for rendering only.
            # The highest values encode continuous support to a road buffer.
            keep = (sizes > 14) & ((contacts > 4) | (aprons > 7))
            strength = np.where(keep, np.where(contacts > 4, 1.0, 0.63), 0.0).astype(
                "f4"
            )
            strength[0] = 0
            area = strength[labels]
            if box.intersects(lot):
                area[mask([lot])] = 0
            # Subpixel edge filtering, then only one lookup per metre.
            a1 = ndi.gaussian_filter(area, 0.83)
            q = (np.arange(750) + 45.5) / 0.6 - 0.5
            tile = ndi.map_coordinates(
                a1, np.broadcast_arrays(q[:, None], q[None, :]), order=1
            )
            out[i : i + 750, j : j + 750] = np.rint(
                255 * tile[: HEIGHT - i, : WIDTH - j]
            ).astype("u1")
    for ds in sources:
        ds.close()
    (OUT / "paving.gz").write_bytes(
        gzip.compress(out.tobytes(), compresslevel=5, mtime=0)
    )
    print("Estimated hard surface m²", int((out > 110).sum()), flush=True)


if __name__ == "__main__":
    publish()
