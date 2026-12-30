"""Rebuild independent layers. Only published assets go under dist."""

import argparse
import json
import subprocess
from pathlib import Path
from shutil import copyfile

import canopy
import cloud
import estimates
import landcover
import mapdata
import materials
import snow
import paving
import publish
import roof_samples
import terrain
from geo import OUT, write
from streets import STREETS, publish_street


def ui():
    v = OUT / "vendor"
    v.mkdir(exist_ok=True)
    src = Path("node_modules/three")
    for p in [
        "build/three.module.js",
        "build/three.core.js",
        "examples/jsm/controls/OrbitControls.js",
        "LICENSE",
    ]:
        copyfile(src / p, v / Path(p).name)
    for name in [
        "loaders/GLTFLoader.js",
        "utils/BufferGeometryUtils.js",
        "utils/SkeletonUtils.js",
    ]:
        dst = v / name
        dst.parent.mkdir(exist_ok=True)
        copyfile(src / "examples/jsm" / name, dst)
    for p in Path("src").iterdir():
        if p.suffix == ".js" and p.stem in STREETS:
            publish_street(p.stem)
        elif p.is_file():
            copyfile(p, OUT / p.name)
    evidence = json.loads(Path("dossiers/evidence.json").read_text())
    for site in json.loads(Path("surveys/queue.json").read_text()):
        key = site["id"]
        file = Path("dossiers") / (site.get("apn", "streets/" + key) + ".json")
        if file.exists():
            evidence[key]["dossier"] = json.loads(file.read_text())
    write("evidence.json", evidence)


if __name__ == "__main__":
    tasks = {
        "terrain": terrain.publish,
        "map": mapdata.publish,
        "cloud": cloud.prepare,
        "canopy": canopy.sample,
        "samples": roof_samples.prepare,
        "estimates": estimates.publish,
        "cover": landcover.publish,
        "paving": paving.publish,
        "materials": materials.publish,
        "sites": publish.all_sites,
        "ui": ui,
        "lots": lambda: subprocess.run(["node", "scripts/lots.mjs"], check=True),
        "snow": snow.publish,
    }
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=tasks)
    only = parser.parse_args().only
    for name, fn in tasks.items():
        if only is None or name == only:
            fn()
