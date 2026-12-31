"""Publish the county base survey separately from authored streets and lots."""

import json
import math
import re
from collections import defaultdict
from pathlib import Path

import shapely as sh
from geo import Z, bounds, features, grade, local, rings, write
from pyproj import Transformer


def queue():
    """IDs also name survey packets, viewer state, URL prefixes and scan files."""
    sites = json.loads(Path("surveys/queue.json").read_text())
    ids = set()
    apns = set()
    reserved = {
        "homes", "frontage", "court", "scan", "ready", "snow", "entries", "garages",
    }
    for s in sites:
        key = s["id"]
        if not re.fullmatch("[a-z][a-z0-9]*", key) or key in ids or key in reserved:
            raise ValueError(f"Invalid, reserved or duplicate stop ID: {key}")
        ids.add(key)
        for name in ("aim", "camera"):
            if name in s and (len(s[name]) != 3 or not all(map(math.isfinite, s[name]))):
                raise ValueError(f"Invalid {name} for {key}")
        if "apn" in s:
            if s["apn"] in apns:
                raise ValueError(f"Duplicate detailed parcel: {s['apn']}")
            apns.add(s["apn"])
        if "scan" in s:
            # Prevent a scan from replacing a terrain/context buffer or statistic.
            if "apn" not in s or key in {
                "base", "tops", "sides", "facade", "trees", "peaks", "nodes", "returns",
                "cropped", "buildings", "footprints", "excluded", "methods", "priority",
            }:
                raise ValueError(f"Invalid scan ID: {key}")
            scan = s["scan"]
            center = scan["center"]
            origin = scan.get("origin", center)
            if not (
                len(center) == 2
                and len(origin) in (2, 3)
                and scan["radius"] > 0
                and all(math.isfinite(v) for v in [*center, *origin, scan["radius"]])
            ):
                raise ValueError(f"Invalid scan window for {key}")
    return sites


def publish():
    sites = queue()
    known = {s["apn"]: s for s in sites if "apn" in s}
    parcels = []
    for f in features("parcels"):
        a = f["attributes"]
        poly = rings(f).intersection(bounds)
        if poly.area < 0.1:
            continue
        apn = a["Apn"]
        if apn in known:
            s = known[apn]
            assert a["SitusAddressFull"] == s["address"] + " OLYMPIC VALLEY CA 96146"
            (point,) = [
                p
                for p in features("address")
                if p["attributes"]["FULLSTREET"] == s["address"]
                and p["attributes"]["CITYNAME"] == "OLYMPIC VALLEY"
            ]
            assert point["attributes"]["APN"] == apn
            xy = [point["geometry"][k] for k in ("x", "y")]
            assert poly.contains(sh.Point(xy))
            s.update(
                focus=xy,
                map=a["BookPageUrl"],
                area=round(poly.area),
                center=list(poly.centroid.coords[0]),
            )
        label = (
            (a.get("SitusAddressFull") or "")
            .split(" OLYMPIC VALLEY")[0]
            .split(" ALPINE MEADOWS")[0]
        )
        for p in sh.get_parts(poly.simplify(0.12)):
            if p.geom_type != "Polygon" or p.area < 0.1:
                continue
            parcels.append(
                {
                    "id": apn,
                    "name": label.title(),
                    "area": round(p.area),
                    "rings": [local(r.coords) for r in [p.exterior, *p.interiors]],
                }
            )
    write("parcels.json", sorted(parcels, key=lambda p: p["area"]))
    maintained = {f["attributes"]["join_id"] for f in features("maintenance")}
    roads = []
    water = []
    lines = defaultdict(list)
    for f in features("roads"):
        a = f["attributes"]
        name = a["FULLSTREET"]
        rid = a["JOIN_ID"]
        for path in f["geometry"]["paths"]:
            for line in sh.get_parts(sh.LineString(path).intersection(bounds)):
                if line.length < 0.1:
                    continue
                lines[name].append(line)
                roads.append(
                    {
                        "id": rid,
                        "name": name,
                        "county": rid in maintained,
                        "xy": local(line.coords),
                    }
                )
    for f in features("water"):
        a = f["attributes"]
        if a["NAME"] not in ("Truckee River", "Squaw Creek"):
            continue
        name = "Washeshu Creek" if a["NAME"] == "Squaw Creek" else a["NAME"]
        for path in f["geometry"]["paths"]:
            for line in sh.get_parts(sh.LineString(path).intersection(bounds)):
                if line.length > 0:
                    water.append({"name": name, "xy": local(line.coords)})
    merged = {n: sh.line_merge(sh.union_all(p)) for n, p in lines.items()}
    main = "OLYMPIC VALLEY RD"
    wind = "WINDING CREEK RD"
    entrance = next(s for s in sites if s["id"] == "entrance")
    assert sh.Point(entrance["focus"]).equals(
        merged[main].intersection(merged["RIVER RD"])
    )
    assert len(lines[main]) == 14 and abs(merged[main].length - 3773.93) < 0.1
    assert len(lines[wind]) == 6 and abs(merged[wind].length - 1162.19) < 0.1
    network = {wind}
    while True:
        geom = sh.union_all([merged[n] for n in network if n != main])
        added = {n for n, r in merged.items() if r.intersects(geom)} - network
        if not added:
            break
        network.update(added)
    assert network == {
        wind,
        main,
        "TIGER TAIL RD",
        "SHOSHONE CT",
        "PAINTED ROCK CT",
        "TRAILS END",
        "VICTOR DR",
        "SHOSHONE WAY",
        "FOREST GLEN RD",
        "VICTOR PL",
    }
    summary = []
    for n in sorted(network):
        line = merged[n]
        summary.append(
            {
                "name": n,
                "length_m": round(line.length, 2),
                "direct": n != wind and merged[wind].intersects(line),
                "joins": [r["id"] for r in roads if r["name"] == n],
                "maintenanceMatches": [
                    r["id"] for r in roads if r["name"] == n and r["county"]
                ],
            }
        )
        print(n, summary[-1]["maintenanceMatches"])
    write("network.json", summary)
    labels = []
    for n, g in merged.items():
        if g.length > 35:
            labels.append(
                {
                    "name": n,
                    "xy": local(g.interpolate(0.5, normalized=True).coords)[0],
                    "length": round(g.length),
                }
            )
    transform = Transformer.from_crs(26910, 4326, always_xy=True)
    for s in sites:
        x, y = s.pop("focus")
        s.update(
            xy=local([x, y]),
            elevation=round(float(grade(x, y)) + Z, 1),
            lnglat=[round(d, 6) for d in transform.transform(x, y)],
        )
        if "center" in s:
            s["center"] = local(s["center"])
    write(
        "map.json",
        {
            "sites": sites,
            "roads": roads,
            "water": water,
            "labels": labels,
            "parcelCount": len({p["id"] for p in parcels}),
            "network": sorted(network),
        },
    )
    print(len(parcels), "parts", len(roads), "roads")


if __name__ == "__main__":
    publish()
