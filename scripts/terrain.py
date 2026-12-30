import numpy as np
import rasterio
import rasterio.merge
from geo import FRAME, OUT, RAW, B, L, R, T, Z, grade, ground, write
from PIL import Image
from rasterio.enums import Resampling


def imagery(ds, box, pixels, file):
    a, _ = rasterio.merge.merge(
        ds,
        bounds=box,
        res=(box[2] - box[0]) / pixels,
        indexes=[1, 2, 3],
        resampling=Resampling.bilinear,
        nodata=0,
    )
    assert a.shape[2] == pixels and np.mean(a.max(axis=0) == 0) < 0.001
    Image.fromarray(a.transpose(1, 2, 0)).save(OUT / file, quality=92, subsampling=0)


def field(left, top, width, height, nx, ny):
    x = np.linspace(left, left + width, nx + 1)
    y = np.linspace(top, top - height, ny + 1)
    return grade(x[None, :], y[:, None])


def pack(h, file):
    assert h.min() > -100 and h.max() < 1210
    np.rint((h + 100) * 50).astype("<u2").tofile(OUT / file)


def publish():
    # Every detail tile shares the exact linearly interpolated 12.5 m perimeter.
    # Two nodes at each boundary stay bit-identical across asynchronous swaps.
    ds = [rasterio.open(p) for p in sorted(RAW.glob("m_*.tif"))]
    assert len(ds) == 4 and all(d.crs.to_epsg() == 26910 for d in ds)
    size = FRAME["tile"]
    n = 60
    cols = (R - L) // size
    rows = (T - B) // size
    coarse = field(L, T, R - L, T - B, cols * n, rows * n)
    pack(coarse, "base.bin")
    imagery(ds, (L, B, R, T), 3500, "base.jpg")
    tiles = {}
    for row in range(3, 7):
        for col in range(8, 14):
            x = L + col * size
            y = T - row * size
            m = 120
            if row <= 5 and col >= 11:
                m = 300
            if col == 12 and row in (3, 4):
                m = 600
            high = field(x, y, size, size, m, m)
            low = coarse[row * n : row * n + n + 1, col * n : col * n + n + 1]
            for a, b in [(high, low), (high.T, low.T)]:
                for side in [0, -1]:
                    a[side] = np.interp(
                        np.linspace(0, n, m + 1),
                        np.arange(n + 1),
                        np.rint((b[side] + 100) * 50) / 50 - 100,
                    )
            key = f"{row}-{col}"
            pack(high, key + ".bin")
            imagery(
                ds, (x, y - size, x + size, y), 1250 if m >= 300 else 800, key + ".jpg"
            )
            tiles[key] = m
    for d in ds:
        d.close()
    write(
        "terrain.json",
        {
            "frame": FRAME,
            "cols": cols,
            "rows": rows,
            "n": n,
            "tiles": tiles,
            "range": [
                float(np.round(v + Z, 1)) for v in [ground().min(), ground().max()]
            ],
        },
    )
    print("Built terrain", len(tiles), "detail patches", flush=True)


if __name__ == "__main__":
    publish()
