"""Offline visual snow experiment. Run from the project root after a local build.

The storm and all response parameters are illustrative. No viewer files change.
Use kg of water per horizontal square metre throughout (1 kg/m² = 1 mm SWE).
"""

import hashlib
import json
import struct
from pathlib import Path

import numpy as np

DIST = Path("dist")
OUTPUT = Path("work/snow-research")
STEP = 0.25
WEST, NORTH = 1598, 1068
DENSITY = 120  # kg/m³
STORM = 30  # mm SWE
EAST = WEST + (np.arange(256) + 0.5) * STEP
NORTHING = NORTH - (np.arange(256) + 0.5) * STEP
X, Y = np.meshgrid(EAST, NORTHING)


def terrain():
    """Interpolate the same two triangles per cell as Terrain.grade()."""
    n = json.loads((DIST / "terrain.json").read_text())["tiles"]["3-12"]
    tile = np.fromfile(DIST / "3-12.bin", "<u2").reshape(n + 1, n + 1) / 50 - 100
    col = (X - 1000) * n / 750
    row = (1750 - Y) * n / 750
    i, j = row.astype(int), col.astype(int)
    u, v = col - j, row - i
    a, b, c, d = tile[i, j], tile[i, j + 1], tile[i + 1, j], tile[i + 1, j + 1]
    return np.where(
        u + v < 1,
        (1 - u - v) * a + u * b + v * c,
        (u + v - 1) * d + (1 - v) * b + (1 - u) * c,
    )


def roof_faces():
    """Read only this project's baked, unindexed world-coordinate roof triangles."""
    directory = DIST / "lot/096-630-017-000"
    level = json.loads((directory / "model.json").read_text())["levels"][0]
    b = (directory / level["file"]).read_bytes()
    assert hashlib.sha256(b).hexdigest() == level["sha256"]
    size = struct.unpack_from("<I", b, 12)[0]
    gltf = json.loads(b[20 : 20 + size])
    (node,) = [n for n in gltf["nodes"] if n.get("name") == "Roof"]
    assert not node.keys() & {"matrix", "translation", "rotation", "scale"}
    (primitive,) = gltf["meshes"][node["mesh"]]["primitives"]
    assert primitive["mode"] == 4 and "indices" not in primitive
    acc = gltf["accessors"][primitive["attributes"]["POSITION"]]
    view = gltf["bufferViews"][acc["bufferView"]]
    assert (acc["componentType"], acc["type"], view["byteStride"]) == (5126, "VEC3", 12)
    start = size + 28 + view.get("byteOffset", 0) + acc.get("byteOffset", 0)
    vertices = np.frombuffer(b, "<f4", count=3 * acc["count"], offset=start)
    return vertices.astype(float).reshape(-1, 3, 3)[:, :, [0, 2, 1]] * [1, -1, 1]


def top_surface(ground):
    """Keep the highest hit along each vertical fall ray, independent of winding."""
    surface = ground.copy()
    for tri in roof_faces():
        a, b, c = tri
        u, v = b - a, c - a
        det = u[0] * v[1] - u[1] * v[0]
        if abs(det) < 1.0e-7:
            continue
        x0, y0, _ = tri.min(0)
        x1, y1, _ = tri.max(0)
        i, j = np.ix_((NORTHING >= y0) & (NORTHING <= y1), (EAST >= x0) & (EAST <= x1))
        x, y = X[i, j] - a[0], Y[i, j] - a[1]
        s, t = (x * v[1] - y * v[0]) / det, (y * u[0] - x * u[1]) / det
        depth = a[2] + s * u[2] + t * v[2]
        surface[i, j] = np.where(
            (s >= 0) & (t >= 0) & (s + t <= 1),
            np.maximum(depth, surface[i, j]),
            surface[i, j],
        )
    return surface


def canopy():
    """Smooth the generator's crown extents into a retention fraction."""
    interception = np.zeros_like(X)
    trees = np.fromfile(DIST / "trees.bin", "<f4").reshape(-1, 5)
    for x, _, z, _, r in trees:
        if not (WEST - r < x < WEST + 64 + r and NORTH - 64 - r < -z < NORTH + r):
            continue
        radial = np.maximum(0, 1 - ((X - x) ** 2 + (Y + z) ** 2) / r**2)
        np.maximum(interception, 0.35 * radial, out=interception)
    return interception


def relax(surface, snow, roof):
    """Simultaneous mass transfers. Clip perimeter flux, never wrap the tile."""
    threshold = STEP * np.tan(np.radians(np.where(roof, 28.0, 35.0)))
    for _ in range(48):
        level = surface + snow / DENSITY
        padded = np.pad(level, 1, mode="edge")
        neighbors = (
            padded[2:, 1:-1],
            padded[:-2, 1:-1],
            padded[1:-1, 2:],
            padded[1:-1, :-2],
        )
        flows = np.maximum(0.0, level - neighbors - threshold) * (0.16 * DENSITY)
        flows *= np.minimum(1.0, snow / np.maximum(flows.sum(0), 1.0e-12))
        south, north, east, west = flows
        snow = np.maximum(0.0, snow - flows.sum(0))
        snow[1:] += south[:-1]
        snow[:-1] += north[1:]
        snow[:, 1:] += east[:, :-1]
        snow[:, :-1] += west[:, 1:]
    return snow


def plow(snow):
    """Test the clear section between the court's two manual edge readings."""
    survey = json.loads(Path("dossiers/streets/winding.json").read_text())
    readings = [
        v
        for v in survey["estimates"]["pavedSections"]
        if v["street"] == "PAINTED ROCK CT"
    ]
    a, b = readings
    assert (a["left"], a["right"]) == (b["left"], b["right"])
    line = json.loads((DIST / "street/court.json").read_text())
    chain = np.linspace(0, line["length"], len(line["profile"]))
    p, q = [
        np.array(
            [np.interp(t, chain, axis) for axis in np.array(line["profile"]).T[:2]]
        )
        for t in (a["station"], b["station"])
    ]
    length = np.linalg.norm(q - p)
    ux, uy = (q - p) / length
    along = ux * (X - p[0]) + uy * (Y - p[1])
    across = uy * (X - p[0]) - ux * (Y - p[1])
    edge = np.maximum(a["left"] - across, across - a["right"])
    segment = (along >= 0) & (along < length)
    lane = segment & (edge <= 0)
    weights = segment * (edge > 0) * np.maximum(0, 1.0 - abs(edge - 0.8) / 0.8)
    swept = 0.92 * snow * lane
    banks = weights * (swept.sum() / weights.sum())
    return snow - swept, banks, lane


def main():
    ground = terrain()
    surface = top_surface(ground)
    roof = surface > ground
    retained = STORM * canopy()
    fresh = STORM - retained
    settled = relax(surface, fresh, roof)
    # Synthetic brief thaw. Approximate southern illumination in grid axes.
    dr, dc = np.gradient(surface, STEP)
    sun = np.maximum(0.0, 0.66 - 0.75 * dr) / np.sqrt(1 + dc**2 + dr**2)
    melt = np.minimum(settled, 0.65 + 3 * sun * (1 - retained / STORM))
    snow, banks, lane = plow(settled - melt)
    # Added compressed bank depth is independent of snow beneath the pile.
    depth = snow / DENSITY + banks / 300

    def kg(field):
        return float(field.sum() * STEP**2)

    error = kg(snow + banks + retained + melt) - STORM * surface.size * STEP**2
    assert abs(error) < 1.0e-6 and np.isfinite(depth).all() and depth.min() >= 0
    assert not (roof & (lane | (banks > 0))).any()
    assert 200 < roof.sum() * STEP**2 < 450 and 102 < lane.sum() * STEP**2 < 108
    assert kg(fresh[roof]) > kg(settled[roof]) > 0
    twice = relax(surface, settled, roof)
    assert abs(kg(twice) - kg(fresh)) < 1.0e-6
    assert abs(kg(banks) - kg((settled - melt)[lane]) * 0.92) < 1.0e-6
    peak = np.unravel_index(depth.argmax(), depth.shape)
    report = {
        "input_sha256": {
            str(f): hashlib.sha256(f.read_bytes()).hexdigest()
            for f in (
                DIST / "terrain.json",
                DIST / "3-12.bin",
                DIST / "trees.bin",
                DIST / "street/court.json",
                DIST / "lot/096-630-017-000/model.json",
                Path("dossiers/streets/winding.json"),
            )
        },
        "max_depth_m": float(depth.max()),
        "max_depth_EN": [float(X[peak]), float(Y[peak])],
        "roof_shed_net_kg_96_passes": kg(fresh[roof] - twice[roof]),
        "storm_kg": kg(fresh + retained),
        "airborne_loss_kg": 0.0,
        "crown_kg": kg(retained),
        "roof_m2": float(roof.sum() * STEP**2),
        "roof_shed_net_kg": kg(fresh[roof] - settled[roof]),
        "melt_kg": kg(melt),
        "bank_kg": kg(banks),
        "snow_excluding_banks_kg": kg(snow),
        "residual_kg": error,
        "mean_lane_depth_m": float(depth[lane].mean()),
        "max_added_bank_m": float(banks.max() / 300),
        "roof_depth_p10_p50_p90_m": np.percentile(depth[roof], [10, 50, 90]).tolist(),
    }
    OUTPUT.mkdir(parents=True, exist_ok=True)
    np.savez_compressed(
        OUTPUT / "patch.npz",
        east=EAST,
        north=NORTHING,
        surface=surface,
        ground=ground,
        fresh_m=fresh / DENSITY,
        settled_m=settled / DENSITY,
        final_m=depth,
        canopy_mm=retained,
        road=lane,
        bank_m=banks / 300,
    )
    output = json.dumps(report, indent=2)
    (OUTPUT / "budget.json").write_text(output + "\n")
    print(output)


if __name__ == "__main__":
    main()
