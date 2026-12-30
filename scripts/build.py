"""Rebuild independent layers. Only published assets go under dist."""

import argparse
from pathlib import Path
from shutil import copyfile

import cloud
import estimates
import mapdata
import publish
import terrain
from geo import OUT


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
    for p in Path("src").iterdir():
        if p.is_file():
            copyfile(p, OUT / p.name)
    copyfile("dossiers/evidence.json", OUT / "evidence.json")


if __name__ == "__main__":
    tasks = {
        "terrain": terrain.publish,
        "map": mapdata.publish,
        "cloud": cloud.prepare,
        "estimates": estimates.publish,
        "sites": publish.all_sites,
        "ui": ui,
    }
    parser = argparse.ArgumentParser()
    parser.add_argument("--only", choices=tasks)
    only = parser.parse_args().only
    for name, fn in tasks.items():
        if only is None or name == only:
            fn()
