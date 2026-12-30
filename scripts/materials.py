"""Pack reproducible CC0 ground detail for the local terrain shader."""

import json
from hashlib import sha256
from pathlib import Path

import numpy as np
import requests
from geo import OUT, RAW
from PIL import Image
from scipy.ndimage import gaussian_filter


def source(record):
    url = record["url"]
    file = RAW / "materials" / url.rsplit("/", 1)[-1]
    if file.exists():
        data = file.read_bytes()
    else:
        response = requests.get(
            url, headers={"User-Agent": "OlympicValleyLocalRenderer/1.0"}, timeout=60
        )
        response.raise_for_status()
        data = response.content
    if len(data) != record["bytes"] or sha256(data).hexdigest() != record["sha256"]:
        raise ValueError(f"Ground texture changed. Review {url}")
    if not file.exists():
        file.parent.mkdir(exist_ok=True, parents=True)
        file.write_bytes(data)
    return Image.open(file).convert("RGB")


def publish():
    sources = json.loads(Path("surveys/materials.json").read_text())["sources"]
    for name, record in sources.items():
        # One fetch per material in the shader. R and B encode the OpenGL
        # tangent normal components. G encodes relative albedo, conserving
        # both fine grain and the local habitat's seasonal color variations.
        size = 768 if name in ("stone", "upland") else 640
        albedo, normal = [
            np.asarray(
                source(record["files"][channel]).resize(
                    (size, size), Image.Resampling.LANCZOS
                ),
                dtype="f4",
            )
            for channel in ("Diffuse", "nor_gl")
        ]
        lum = albedo @ np.array([0.26, 0.64, 0.10], dtype="f4")
        # Remove conspicuous large features that give the repeat away.
        residual = lum - gaussian_filter(lum, size / 27, mode="wrap")
        local = (residual + 0.18 * (lum - lum.mean())) / max(residual.std(), 1.0)
        packed = np.stack(
            [normal[:, :, 0], 127.5 + local * 34, normal[:, :, 1]], axis=2
        )
        img = Image.fromarray(np.rint(np.clip(packed, 0, 255)).astype("u1"))
        img.save(OUT / (name + ".jpg"), quality=90, subsampling=0)
        print("Verified and packed", name, size, "px", flush=True)


if __name__ == "__main__":
    publish()
