"""Regenerate just one survey. Never promote an estimate to a reviewed building."""

import json
import sys
from pathlib import Path

import numpy as np
import shapely as sh
from geo import OUT, E, N, features, grade, local, rings, write

owners = json.loads(Path("surveys/owners.json").read_text())


def sample(line):
    s = np.linspace(0, line.length, int(np.ceil(line.length / 2)) + 1)
    xy = np.array([p.coords[0] for p in sh.line_interpolate_point(line, s)])
    h = grade(*(xy + [E, N]).T)
    return {
        "length": round(line.length, 2),
        "profile": np.round(np.c_[xy, h], 2).tolist(),
    }


def publish(kind, key):
    spec = owners[kind][key]
    if kind == "lot":
        (lot,) = [
            rings(f) for f in features("parcels") if f["attributes"]["Apn"] == key
        ]
        (footprint,) = [
            rings(f)
            for f in features("footprints")
            if f["attributes"]["OBJECTID"] == spec["object"]
        ]
        assert (
            lot.covers(footprint.centroid)
            and lot.intersection(footprint).area >= 0.94 * footprint.area
        )
        optical = sh.LineString(spec["drive"])
        assert lot.covers(sh.Point(np.array(optical.coords[-1]) + [E, N]))
        model = OUT / kind / key / "model.json"
        if not model.exists():
            model.parent.mkdir(parents=True, exist_ok=True)
            write(f"lot/{key}/model.json", None)
        packet = dict(
            apn=key,
            object=spec["object"],
            outline=local(footprint.exterior.coords),
            basis=spec["basis"],
            **sample(optical),
        )
    else:
        paths = [
            f
            for f in features("roads")
            if f["attributes"]["FULLSTREET"] == spec["name"]
        ]
        route = sh.line_merge(
            sh.union_all(
                [sh.LineString(local(p)) for f in paths for p in f["geometry"]["paths"]]
            )
        )
        assert route.geom_type == "LineString"
        start = sh.Point(spec["start"])
        if start.distance(sh.Point(route.coords[-1])) < 1:
            route = sh.reverse(route)
        assert start.distance(sh.Point(route.coords[0])) < 1
        packet = dict(
            name=spec["name"],
            joins=[f["attributes"]["JOIN_ID"] for f in paths],
            **sample(route),
        )
    (OUT / kind).mkdir(exist_ok=True)
    write(f"{kind}/{key}.json", packet)
    print("Survey", kind, key, packet["length"], "m")


def all_sites():
    for kind, registry in owners.items():
        for key in registry:
            publish(kind, key)


if __name__ == "__main__":
    publish(*sys.argv[1:])
