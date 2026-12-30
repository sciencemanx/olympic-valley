"""Verify published files on disk or through the local preview."""

import argparse
import hashlib
import json
from pathlib import Path
from urllib.request import urlopen

parser = argparse.ArgumentParser()
parser.add_argument("--live", action="store_true")
parser.add_argument("--root", default="dist", type=Path)
args = parser.parse_args()
receipt = json.loads(Path("surveys/viewer-sha256.json").read_text())
for key, digest in receipt.items():
    if args.live:
        with urlopen("http://127.0.0.1:8878/" + key, timeout=10) as response:
            data = response.read()
    else:
        data = (args.root / key).read_bytes()
    if hashlib.sha256(data).hexdigest() != digest:
        raise SystemExit("Changed file " + key)
print(
    "Verified",
    len(receipt),
    "published hashes over" if args.live else "files in",
    "loopback HTTP" if args.live else args.root,
)
