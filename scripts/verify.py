"""Check the viewer on disk, over loopback, or against a second local build."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen


def scan(root):
    """Hash active files. Old content-addressed levels may still be in use."""
    assets = {}
    for path in sorted(root.rglob("*")):
        if not path.is_file():
            continue
        if path.suffix == ".glb":
            model = json.loads((path.parent / "model.json").read_text())
            if not model or path.name not in {v["file"] for v in model["levels"]}:
                continue
        assets[path.relative_to(root).as_posix()] = hashlib.sha256(
            path.read_bytes()
        ).hexdigest()
    return assets


def compare(left, right):
    changes = sorted(
        k for k in left.keys() | right.keys() if left.get(k) != right.get(k)
    )
    if changes:
        raise SystemExit("Different or missing files\n" + "\n".join(changes))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--live", action="store_true")
    parser.add_argument("--root", default=Path("dist"), type=Path)
    parser.add_argument("--compare", type=Path, metavar="OTHER_DIST")
    parser.add_argument("--record", action="store_true")
    args = parser.parse_args()
    path = Path("surveys/viewer-sha256.json")
    current = scan(args.root)
    if args.compare:
        if args.root.resolve() == args.compare.resolve():
            parser.error("Choose a second build directory")
        compare(current, scan(args.compare))
        print("Both builds match across", len(current), "files")
    if args.record:
        if not args.compare:
            parser.error("--record requires --compare OTHER_DIST")
        if not {"index.html", "map.json", "terrain.json", "app.js"} <= current.keys():
            parser.error("Missing viewer files")
        # Guard against two identically incomplete builds. Existing non-model
        # assets must remain unless their removal was reviewed separately.
        missing = [
            k
            for k in json.loads(path.read_text())
            if k not in current and not k.endswith(".glb")
        ]
        if missing:
            parser.error("Review removed assets first: " + ", ".join(missing))
        for site in json.loads((args.root / "map.json").read_text())["sites"]:
            if "apn" not in site:
                continue
            parent = "lot/" + site["apn"] + "/"
            model = json.loads((args.root / parent / "model.json").read_text())
            if not model or len(model["levels"]) != 4:
                parser.error("Incomplete lot " + site["apn"])
            for level in model["levels"]:
                if current.get(parent + level["file"]) != level["sha256"]:
                    parser.error("Invalid lot file " + level["file"])
        receipt = current
    else:
        receipt = json.loads(path.read_text())
        compare(current, receipt)
    if args.live:
        for key, digest in receipt.items():
            with urlopen("http://127.0.0.1:8878/" + key, timeout=10) as response:
                if hashlib.sha256(response.read()).hexdigest() != digest:
                    raise SystemExit("Changed live file " + key)
    if args.record:
        tmp = path.with_suffix(".new")
        tmp.write_text(json.dumps(receipt, indent=2) + "\n")
        tmp.replace(path)
        print("Recorded", path)
    print(
        "Verified",
        len(receipt),
        "files in",
        args.root,
        "and over loopback HTTP" if args.live else "",
    )


if __name__ == "__main__":
    main()
