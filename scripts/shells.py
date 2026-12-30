"""Generate the context shells, keeping independent authored replacements addressable."""

import itertools
import json
from collections import Counter
from pathlib import Path

import numpy as np
from geo import OUT, E, L, N, T, bounds, features, grade, rings, write
from PIL import Image
from roof_fit import fit, pieces
from roof_samples import Grid

# Wall paint and lumber are illustrative. Roof tones use the median aerial
# sample from the interior, never a raster stamped across the triangles.
WALL_TONES = np.array(
    [
        [157, 119, 89],
        [130, 104, 84],
        [155, 141, 120],
        [160, 136, 108],
        [125, 112, 100],
        [180, 165, 137],
        [112, 96, 84],
        [130, 125, 110],
        [169, 131, 99],
        [180, 159, 133],
    ]
)
TRIS = [0, 1, 2, 0, 2, 3]


def tone(center, frame, ring, image):
    # Only a broad estimate of roof value. Clamp snow, shadows and vegetation.
    xy = (ring * 0.52) @ frame.T + center
    xs = np.clip(((xy[:, 0] - L) / 3).astype(int), 0, image.shape[1] - 1)
    ys = np.clip(((T - xy[:, 1]) / 3).astype(int), 0, image.shape[0] - 1)
    c = np.median(image[ys, xs], axis=0)
    value = np.clip(0.58 * c.mean() + 25, 63, 144)
    return np.clip(value + 0.66 * (c - c.mean()) + np.array([3, -1, -2]), 45, 160)


def color(rgb, count):
    linear = np.where(rgb <= 10.31, rgb / 3294.6, ((rgb / 255 + 0.055) / 1.055) ** 2.4)
    return np.tile(np.rint(linear * 255).astype("u1"), (count, 1))


def point_height(xy, planes):
    return np.min(xy @ planes[:, :2].T + planes[:, 2], axis=-1)


def segments(ring, planes):
    # Reuse the continuous plane envelope on the perimeter. Split at every
    # actual change of pitch, plus short sections for terrain-following bases.
    edges = []
    for a, b in zip(ring, np.roll(ring, -1, axis=0)):
        width = np.linalg.norm(b - a)
        if width < 0.001:
            continue
        marks = list(np.linspace(0.0, 1.0, int(np.ceil(width / 5)) + 1))
        for i, p in enumerate(planes):
            for q in planes[:i]:
                v = p - q
                denom = np.dot(v[:2], b - a)
                if abs(denom) < 1e-8:
                    continue
                t = -(np.dot(v[:2], a) + v[2]) / denom
                if (
                    0.00001 < t < 0.99999
                    and min(abs(t - k) * width for k in marks) > 0.001
                ):
                    marks.append(t)
        marks.sort()
        for u, v in itertools.pairwise(marks):
            edges.append(
                [*(a + (b - a) * u), *(a + (b - a) * v), width, width * u, width * v]
            )
    return np.asarray(edges)


def pack(report, center, frame, ring, planes, image):
    key = report["id"]
    seed = ((key * 48271) % 2147483647) / 2147483647
    top = pieces(ring, planes)
    roof_xy = top @ frame.T + center
    height = point_height(top, planes)
    roof = np.c_[roof_xy[:, 0] - E, height, N - roof_xy[:, 1]]
    sections = segments(ring, planes)
    ends = sections[:, :4].reshape(-1, 2)
    rim = point_height(ends, planes)
    edge_xy = ends @ frame.T + center
    above = grade(*edge_xy.T)
    # Hold the fascia just inside the outline and share its upper edge with
    # the roof. Stone bases extend below grade on the downhill side.
    eave = float(np.percentile(rim, 15))
    datum = min(float(np.median(above)), eave - 2.3)
    inset = 1 - min(0.035, 0.22 / max(1, np.max(abs(ring))))
    wall_xy = ends @ frame.T * inset + center
    bottom = np.minimum(above - 2.5, rim - 1.25)
    xx, zz = wall_xy[:, 0] - E, N - wall_xy[:, 1]
    top_xyz = np.c_[xx, rim - 0.17, zz]
    low_xyz = np.c_[xx, bottom, zz]

    def strip(high, low):
        return np.stack([high[::2], high[1::2], low[1::2], low[::2]], axis=1)[
            :, TRIS
        ].reshape(-1, high.shape[1])

    walls = strip(top_xyz, low_xyz)
    outer = np.c_[edge_xy[:, 0] - E, rim, N - edge_xy[:, 1]]
    lip = strip(outer, top_xyz)
    roof = np.vstack([roof, lip])
    u = sections[:, 5:7].reshape(-1)
    wall_uv = strip(np.c_[u, rim - 0.17 - datum], np.c_[u, bottom - datum])
    t_uv = np.vstack([top, strip(np.c_[u, rim], np.c_[u, rim - 0.17])])
    attr = np.c_[
        np.repeat(sections[:, 4], 2),
        np.full(len(ends), eave - datum),
        np.full(len(ends), seed),
        above - datum,
    ]
    wall_attr = strip(attr, attr)
    roof_tone = tone(center, frame, ring, image)
    roof_rgb = np.vstack(
        [color(roof_tone, len(top)), color(roof_tone * 0.64, len(lip))]
    )
    wall_rgb = color(WALL_TONES[int(seed * len(WALL_TONES))], len(walls))
    report.update(eave=round(eave, 2), peak=round(float(height.max()), 2))
    return {
        "tops": roof,
        "sides": walls,
        "top-uv": t_uv,
        "wall-uv": wall_uv,
        "facade": wall_attr,
        "roof-colors": roof_rgb,
        "wall-colors": wall_rgb,
    }


def publish(stats):
    grid = Grid().load()
    image = np.asarray(Image.open(OUT / "base.jpg"))
    reports = []
    polygons = []
    ranges = {}
    batches = {}
    excluded = []
    top_offset = wall_offset = 0
    for f in features("footprints"):
        shape = rings(f)
        polygons.append(shape)
        plan = shape.intersection(bounds)
        key = f["attributes"]["OBJECTID"]
        if plan.area < 0.5:
            excluded.append(key)
            continue
        report, *args = fit(grid, plan, key)
        batch = pack(report, *args, image)
        # Very small clips at a ridge endpoint can collapse on float32 pack.
        # Discard only those triangles, keeping every attribute in lockstep.
        for fields in (
            ("tops", "top-uv", "roof-colors"),
            ("sides", "wall-uv", "wall-colors", "facade"),
        ):
            a, b, c = (
                batch[fields[0]].astype("<f4").reshape(-1, 3, 3).transpose(1, 0, 2)
            )
            keep = np.linalg.norm(np.cross(b - a, c - a), axis=1) > 0
            if not keep.all():
                for field in fields:
                    batch[field] = batch[field][np.repeat(keep, 3)]
        report["xy"] = [round(plan.centroid.x - E, 2), round(plan.centroid.y - N, 2)]
        a, b = len(batch["tops"]), len(batch["sides"])
        ranges[key] = [[top_offset, a], [wall_offset, b]]
        top_offset += a
        wall_offset += b
        for name, arr in batch.items():
            batches.setdefault(name, []).append(arr)
        reports.append(report)
    methods = dict(sorted(Counter(a["method"] for a in reports).items()))
    extra = json.loads(Path("surveys/roof-nodes.json").read_text())
    stats.update(
        buildings=len(reports),
        footprints=len(polygons),
        methods=methods,
        roofNodes=len(extra),
        additionalReturns=sum(extra.values()),
        excluded=excluded,
        priority=[
            r for r in reports if r["id"] in [10116709, 16665434, 7051750, 12121465]
        ],
    )
    for name, data in batches.items():
        arr = np.concatenate(data).astype("u1" if "colors" in name else "<f4")
        assert np.isfinite(arr).all()
        if name in ("tops", "sides"):
            a, b, c = arr.reshape(-1, 3, 3).transpose(1, 0, 2)
            areas = np.linalg.norm(np.cross(b - a, c - a), axis=1)
            assert np.all(areas > 0), (name, int(np.sum(areas == 0)))
        arr.tofile(OUT / (name + ".bin"))
    write("ranges.json", ranges)
    write("buildings.json", reports)
    print(
        len(reports),
        "shells",
        methods,
        "triangles",
        (top_offset + wall_offset) // 3,
        flush=True,
    )
    return polygons
