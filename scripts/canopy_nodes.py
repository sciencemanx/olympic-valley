"""Disjoint additional Entwine keys for a continuous background canopy survey."""

import json
from pathlib import Path

import requests
import shapely as sh
from ept import URL
from geo import bounds
from pyproj import Transformer
from requests.adapters import HTTPAdapter


def select(depth=9):
    old = set()
    for name in ("lidar", "roof-nodes"):
        old.update(json.loads(Path(f"surveys/{name}.json").read_text()))
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=4))

    def get(path):
        r = session.get(URL + path, timeout=35)
        r.raise_for_status()
        return r.json()

    crs = Transformer.from_crs(26910, 3857, always_xy=True)
    clip = sh.transform(bounds.segmentize(100), crs.transform, interleaved=False)
    x, y, z, X, _, _ = get("ept.json")["bounds"]

    def walk(root):
        for key, count in sorted(get(f"ept-hierarchy/{root}.json").items()):
            d, i, j, k = map(int, key.split("-"))
            w = (X - x) / 2**d
            if d > depth or z + k * w > 2890 or z + (k + 1) * w < 1780:
                continue
            cell = sh.box(x + i * w, y + j * w, x + (i + 1) * w, y + (j + 1) * w)
            if not clip.intersects(cell):
                continue
            if count == -1:
                yield from walk(key)
            elif key not in old:
                yield key, count

    return dict(walk("0-0-0-0"))


if __name__ == "__main__":
    nodes = select()
    print(len(nodes), sum(nodes.values()))
    Path("surveys/canopy-nodes.json").write_text(json.dumps(nodes, indent=2) + "\n")
