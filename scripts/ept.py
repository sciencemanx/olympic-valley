"""Select 3DEP Entwine nodes across the settlement, denser around Winding Creek."""

import json

import requests
from pyproj import Transformer
from requests.adapters import HTTPAdapter
from shapely import box

URL = "https://usgs-lidar-public.s3.amazonaws.com/CA_SierraNevada_5_2022/"
# min east, min north, max east, max north, deepest level
areas = [
    (738050, 4341750, 740170, 4343350, 10),
    (739500, 4342700, 740800, 4343880, 10),
    (740640, 4343120, 741980, 4344190, 12),
]


def select():
    s = requests.Session()
    s.mount("https://", HTTPAdapter(max_retries=4))

    def get(path):
        r = s.get(URL + path, timeout=30)
        r.raise_for_status()
        return r.json()

    crs = Transformer.from_crs(26910, 3857, always_xy=True)
    clips = [(box(*crs.transform_bounds(*xy)), depth) for *xy, depth in areas]
    assert all(r.area < 8e6 for r, _ in clips)
    x, y, z, X, _Y, _Z = get("ept.json")["bounds"]

    def walk(root):
        for key, count in sorted(get(f"ept-hierarchy/{root}.json").items()):
            d, i, j, k = map(int, key.split("-"))
            w = (X - x) / 2**d
            if z + k * w > 2300 or z + (k + 1) * w < 1780:
                continue
            rect = box(x + i * w, y + j * w, x + (i + 1) * w, y + (j + 1) * w)
            if not any(
                d <= level and region.intersects(rect) for region, level in clips
            ):
                continue
            if count == -1:
                yield from walk(key)
            else:
                yield key, count

    return dict(walk("0-0-0-0"))


if __name__ == "__main__":
    from pathlib import Path

    keys = select()
    print(len(keys), sum(keys.values()))
    Path("surveys/lidar.json").write_text(json.dumps(keys, indent=2) + "\n")
