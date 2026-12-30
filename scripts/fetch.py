"""Restore pinned public rasters, point clouds and Placer GIS layers."""

import hashlib
import json
import sys
import threading
import time
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import requests
from ept import URL

clients = threading.local()


def client():
    if not hasattr(clients, "http"):
        clients.http = requests.Session()
    return clients.http


raw = Path("data/raw")
raw.mkdir(exist_ok=True, parents=True)
tiles = json.loads(Path("surveys/tiles.json").read_text())
base = "https://services6.arcgis.com/PArfeTGcwA9RGNzN/ArcGIS/rest/services/"
layers = {
    "footprints": ("MSBFP2", 0, "OBJECTID"),
    "roads": (
        "Roads",
        0,
        "OBJECTID,JOIN_ID,FULLSTREET,ROAD_CLASS,ONEWAY,DIVIDED,ALIAS_1",
    ),
    "maintenance": (
        "CountyMaintainedRoads_260921",
        29,
        "OBJECTID_1,road_name,fullstreet,type,lanes,join_id",
    ),
    "water": ("Streams", 0, "OBJECTID,HYDRO_TYPE,PER_INT,NAME,SOURCE,USGS_QUAD_DATE"),
    "parcels": (
        "Public_Parcels",
        0,
        "OBJECTID,Apn,SitusAddressFull,Community,GisAcres,ParcelLevel,BookPageUrl",
    ),
    "address": ("AddressPoints_LIS", 0, "OBJECTID,APN,FULLSTREET,CITYNAME"),
}


def download(name):
    target = raw / name
    if target.exists():
        return
    tmp = target.with_suffix(".part")
    for attempt in range(4):
        try:
            if not name.endswith(".laz"):
                print("Retrieving", name, flush=True)
            if name in tiles:
                u = tiles[name]
                if "blob.core.windows.net" in u:
                    u += (
                        "?"
                        + requests.get(
                            "https://planetarycomputer.microsoft.com/api/sas/v1/token/naip",
                            timeout=30,
                        ).json()["token"]
                    )
                with client().get(u, stream=True, timeout=90) as r, tmp.open("wb") as f:
                    if r.status_code != 200:
                        raise ValueError((name, r.status_code))
                    for chunk in r.iter_content(1024**2):
                        f.write(chunk)
                    assert f.tell() == int(r.headers.get("Content-Length", f.tell()))
            else:
                service, idx, fields = layers[name.split(".")[0]]
                u = f"{base}{service}/FeatureServer/{idx}/query"
                if service == "MSBFP2":
                    u = "https://services.arcgis.com/P3ePLMYs2RVChkJx/arcgis/rest/services/MSBFP2/FeatureServer/0/query"
                params = {
                    "f": "json",
                    "geometry": "732000,4340250,742500,4347000",
                    "geometryType": "esriGeometryEnvelope",
                    "inSR": 26910,
                    "outSR": 26910,
                    "geometryPrecision": 3,
                    "outFields": fields,
                    "orderByFields": fields.split(",")[0],
                    "resultRecordCount": 1500,
                }
                data = []
                while True:
                    r = requests.get(
                        u, params={**params, "resultOffset": len(data)}, timeout=60
                    ).json()
                    if "error" in r:
                        raise ValueError(r["error"])
                    data.extend(r["features"])
                    if not r.get("exceededTransferLimit"):
                        break
                    assert r["features"]
                assert (
                    len(data)
                    == len({a["attributes"][fields.split(",")[0]] for a in data})
                    > 0
                )
                tmp.write_text(
                    json.dumps(
                        {"service": u, "query": params, "features": data},
                        sort_keys=True,
                        separators=(",", ":"),
                    )
                )
            tmp.replace(target)
            if not name.endswith(".laz"):
                print("Received", name, target.stat().st_size, flush=True)
            return
        except Exception as e:
            print(name, type(e).__name__, flush=True)
            if attempt == 3:
                raise
            time.sleep(2**attempt)


def checksum(path):
    with path.open("rb") as f:
        return hashlib.file_digest(f, "sha256").hexdigest()


if __name__ == "__main__":
    files = [k + ".json" for k in layers] + list(tiles)
    with ThreadPoolExecutor(3) as pool:
        list(pool.map(download, files))
    nodes = json.loads(Path("surveys/lidar.json").read_text())
    nodes.update(json.loads(Path("surveys/roof-nodes.json").read_text()))
    nodes.update(json.loads(Path("surveys/canopy-nodes.json").read_text()))
    clouds = {k + ".laz": URL + "ept-data/" + k + ".laz" for k in nodes}
    tiles.update(clouds)
    with ThreadPoolExecutor(6) as pool:
        for i, _ in enumerate(pool.map(download, clouds)):
            if i % 100 == 0:
                print("LiDAR", i, "/", len(nodes), flush=True)
    files.extend(clouds)
    hashes = {k: checksum(raw / k) for k in sorted(files)}
    path = Path("surveys/sha256.json")
    if "--record" in sys.argv:
        path.write_text(json.dumps(hashes, indent=2) + "\n")
    else:
        expected = json.loads(path.read_text())
        changes = [
            k for k in set(expected) | set(hashes) if expected.get(k) != hashes.get(k)
        ]
        if changes:
            raise SystemExit(
                f"Sources changed, review before refreshing receipts: {changes}"
            )
    print("Verified", len(files), "inputs")
