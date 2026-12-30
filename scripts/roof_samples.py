"""Accumulate 0.5 m last-return roof cells on sparse blocks across the full map."""

import json
from pathlib import Path

import laspy
import numpy as np
from geo import CACHE, RAW, B, L, R, T, Z, features, rings
from pyproj import Transformer

BLOCK = 128
STEP = 0.5


class Grid:
    def __init__(self):
        self.index = np.full(
            (1 + int((T - B) / STEP) // BLOCK, 1 + int((R - L) / STEP) // BLOCK),
            -1,
            dtype="i4",
        )
        for f in features("footprints"):
            x, y, a, b = rings(f).bounds
            r, c = self.cell(x - 2, b + 2)
            i, j = self.cell(a + 2, y - 2)
            self.index[
                max(0, r // BLOCK) : i // BLOCK + 1, max(0, c // BLOCK) : j // BLOCK + 1
            ] = 0
        count = np.count_nonzero(self.index == 0)
        self.index[self.index == 0] = np.arange(count)
        self.shape = (count, BLOCK, BLOCK)

    @staticmethod
    def cell(x, y):
        return np.floor((T - y) / STEP).astype(int), np.floor((x - L) / STEP).astype(
            int
        )

    def crop(self, p):
        x, y, a, b = p.bounds
        r, c = self.cell(x, b)
        i, j = self.cell(a, y)
        yy, xx = np.mgrid[r : i + 1, c : j + 1]
        block = self.index[yy // BLOCK, xx // BLOCK]
        assert np.all(block >= 0)
        grid = self.values[block, yy % BLOCK, xx % BLOCK]
        return L + (xx + 0.5) * STEP, T - (yy + 0.5) * STEP, grid

    def load(self):
        self.values = np.load(CACHE / "roof-samples.npy", mmap_mode="r")
        assert self.values.shape == self.shape
        return self


def prepare():
    grid = Grid()
    values = np.full(grid.shape, np.inf, dtype="f4")
    transform = Transformer.from_crs(3857, 26910, always_xy=True)
    counts = {}
    for name in ("lidar", "roof-nodes"):
        counts.update(json.loads(Path(f"surveys/{name}.json").read_text()))
    for i, (key, count) in enumerate(counts.items()):
        with laspy.open(RAW / (key + ".laz")) as stream:
            u, v, _ = stream.header.mins
            a, b, _ = stream.header.maxs
            left, bottom, right, top = transform.transform_bounds(u, v, a, b)
            if left > R or bottom > T or right < L or top < B:
                continue
            y, x = grid.cell(left, top)
            h, w = grid.cell(right, bottom)
            if np.all(
                grid.index[
                    max(y // BLOCK, 0) : h // BLOCK + 1,
                    max(x // BLOCK, 0) : w // BLOCK + 1,
                ]
                < 0
            ):
                continue
            d = stream.read()
        assert len(d) == count
        mask = (np.asarray(d.classification) == 1) & (
            np.asarray(d.return_number) == np.asarray(d.number_of_returns)
        )
        x, y = transform.transform(np.asarray(d.x)[mask], np.asarray(d.y)[mask])
        z = np.asarray(d.z)[mask] - Z
        r, c = grid.cell(x, y)
        keep = (r >= 0) & (r < (T - B) / STEP) & (c >= 0) & (c < (R - L) / STEP)
        r, c, z = r[keep], c[keep], z[keep]
        tile = grid.index[r // BLOCK, c // BLOCK]
        use = tile >= 0
        np.minimum.at(values, (tile[use], r[use] % BLOCK, c[use] % BLOCK), z[use])
        if i % 250 == 0:
            print("Read", i, len(counts), flush=True)
    np.save(CACHE / "roof-samples", values)
    print("Roof samples", np.isfinite(values).sum(), "grid", values.shape)


if __name__ == "__main__":
    prepare()
