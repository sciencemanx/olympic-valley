"""Publish a reviewed street module without touching any other generated file."""

import argparse
import hashlib
import json
import subprocess
from pathlib import Path

STREETS = ("winding", "entrance", "signals", "torch")


def publish_street(key):
    if key not in STREETS:
        raise ValueError("No street builder registered for " + key)
    review = json.loads(Path(f"reviews/{key}.json").read_text())
    team = {review[role] for role in ("researcher", "builder", "reviewer")}
    if review["id"] != key or not review["approved"] or len(team) != 3:
        raise ValueError("Independent street review required")
    for ext in ("json", "md"):
        data = Path(f"dossiers/streets/{key}.{ext}").read_bytes()
        if hashlib.sha256(data).hexdigest() != review["inputs"][ext]:
            raise ValueError(f"Recheck the amended {key} dossier before publication")
    source = Path(f"src/{key}.js")
    subprocess.run(["node", "--check", str(source)], check=True)
    dest = Path("dist") / source.name
    dest.parent.mkdir(exist_ok=True)
    tmp = dest.with_suffix(".js.new")
    tmp.write_bytes(source.read_bytes())
    tmp.replace(dest)
    print("Published", dest)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("street", choices=STREETS)
    publish_street(parser.parse_args().street)
