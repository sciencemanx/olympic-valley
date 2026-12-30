"""Select additional 3DEP packets where a mapped building needs survey coverage."""

import json
from pathlib import Path

import requests
import shapely as sh
from ept import URL
from geo import bounds, features, rings
from pyproj import Transformer
from requests.adapters import HTTPAdapter


def select(depth=11):
    old = json.loads(Path("surveys/lidar.json").read_text())
    session = requests.Session()
    session.mount("https://", HTTPAdapter(max_retries=4))

    def get(path):
        r = session.get(URL + path, timeout=35)
        r.raise_for_status()
        return r.json()

    crs = Transformer.from_crs(26910, 3857, always_xy=True)
    outlines = [rings(f).intersection(bounds) for f in features("footprints")]
    clips = sh.STRtree(
        [
            sh.box(*crs.transform_bounds(*p.buffer(1).bounds))
            for p in outlines
            if p.area > 0
        ]
    )
    x, y, z, X, _, _ = get("ept.json")["bounds"]

    def walk(root):
        for key, count in sorted(get(f"ept-hierarchy/{root}.json").items()):
            d, i, j, k = map(int, key.split("-"))
            w = (X - x) / 2**d
            if d > depth or z + k * w > 2850 or z + (k + 1) * w < 1780:
                continue
            box = sh.box(x + i * w, y + j * w, x + (i + 1) * w, y + (j + 1) * w)
            if len(clips.query(box)) == 0:
                continue
            if count == -1:
                yield from walk(key)
            elif key not in old:
                yield key, count

    return dict(walk("0-0-0-0"))


if __name__ == "__main__":
    extra = select()
    print(len(extra), sum(extra.values()))
    Path("surveys/roof-nodes.json").write_text(json.dumps(extra, indent=2) + "\n")
