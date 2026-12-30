"""Offline, illustrative multi-scale snow. Snow mass is kg/m² of water.
Each grid is an independent solve with an overlap for display, never summed.
"""

import gzip
import hashlib
import json
import subprocess

import numpy as np
from geo import CACHE, OUT, E, N, grade, write
from PIL import Image
from scipy import ndimage as nd

# origin at the northwest corner. Interior pixel centers offset half a cell.
GRIDS = [
    {"key": "frame", "x": -8000, "y": 4000, "w": 1750, "h": 1125, "step": 6},
    {"key": "east", "x": -500, "y": 1600, "w": 2000, "h": 1400, "step": 1.5},
    {"key": "court", "x": 1550, "y": 1110, "w": 1152, "h": 1152, "step": 0.125},
    {"key": "store", "x": 1750, "y": 462, "w": 1152, "h": 1152, "step": 0.125},
]
NAMES = ["fresh", "plowed", "drift", "thaw"]


def clamp(x):
    return np.clip(x, 0, 1)


def move(s, fraction, distance):
    # Eastward transport, with a closed boundary. Only exposed cells donate.
    share = s[:, :-distance] * fraction[:, :-distance]
    result = s.copy()
    result[:, :-distance] -= share
    result[:, distance:] += share
    return result


def deposit(s, mask, weights):
    # Spread the collected mass across the receiving strip. Cap peaks by
    # widening the landing area, never by dropping material from the ledger.
    if not mask.any():
        return s
    taken = s * mask
    out = s - taken
    if weights.sum() <= 0:
        return s
    return out + weights * np.float32(taken.sum(dtype="f8") / weights.sum(dtype="f8"))


def publish():
    subprocess.run(
        ["node", "scripts/snow_receivers.mjs", json.dumps(GRIDS)], check=True
    )
    peaks = np.fromfile(OUT / "trees.bin", "<f4").reshape(-1, 5)
    cover = np.array(Image.open(OUT / "cover.png"))
    paving = np.frombuffer(
        gzip.decompress((OUT / "paving.gz").read_bytes()), "u1"
    ).reshape(6750, 7600)
    records = []
    for grid in GRIDS:
        records.append(solve(cover, paving, peaks, **grid))
    write("snow.json", {"scenarios": NAMES, "grids": records, "unit": 0.01})


def solve(cover, paving, peaks, key, x, y, w, h, step):
    print("Baking snow", key, flush=True)
    high = step < 1
    rng = np.random.default_rng(20261230 + w + int(x))

    def blur(a, metres):
        return nd.gaussian_filter(np.asarray(a, dtype="f4"), max(0.45, metres / step))

    def noise(scale):
        size = (max(3, round(h * step / scale)), max(3, round(w * step / scale)))
        return nd.zoom(
            rng.standard_normal(size, dtype="f4"), (h / size[0], w / size[1]), order=1
        )

    col = x + (np.arange(w) + 0.5) * step
    row = y - (np.arange(h) + 0.5) * step
    base = grade(E + col[None, :], N + row[:, None])
    dz, dx = np.gradient(blur(base, max(1, step)), step)
    incline = np.hypot(dx, dz)
    lee = clamp(0.45 - dx * 0.95 + (blur(base, 5) - base) * 0.33)
    cover = cover[
        np.clip(((4000 - row[:, None]) / 3).astype(int), 0, 2249),
        np.clip(((col[None, :] + 8000) / 3).astype(int), 0, 3499),
    ]
    canopy = cover[:, :, 1].astype("f4") / 255
    water = blur(cover[:, :, 2] / 255.0, 1)
    mask = np.fromfile(CACHE / ("snow-" + key + ".mask"), "u1").reshape(h, w)
    roof = mask == 3
    road = (mask == 1) | (mask == 2)
    paved = (
        paving[
            np.clip((4000 - row[:, None]).astype(int), 0, 6749),
            np.clip((5000 + col[None, :]).astype(int), 0, 7599),
        ]
        > 188
    )
    paved[:, col < -5000] = False
    # Nearby inferred gray patches can be bare soil. Preserve authoritative
    # private edges instead of merging inferred paving into the two lots.
    if key == "court":
        paved[
            (row[:, None] > 1025)
            & (row[:, None] < 1070)
            & (col[None, :] > 1598)
            & (col[None, :] < 1638)
        ] = False
    if key == "store":
        paved[
            (row[:, None] > 395)
            & (row[:, None] < 416)
            & (col[None, :] > 1808)
            & (col[None, :] < 1837)
        ] = False
    # Aerial paving includes courtyards, gravel, shadows and isolated pixels.
    # Only connected, broad approach patches are candidates for light clearing.
    # Keep these separate from known strips so their inferred outlines stay soft.
    width = max(1.3, 0.66 * step)
    approach = blur(paved, width) > (0.46 if high else 0.55)
    components, _ = nd.label(approach)
    linked = np.unique(
        components[nd.binary_dilation(road, iterations=max(1, round(1.4 / step)))]
    )
    linked = linked[linked > 0]
    inferred = np.isin(components, linked) & (~roof)
    light_pass = blur(inferred, width * 0.68) * 0.82
    trunk = np.zeros_like(base)
    i = ((y + peaks[:, 2]) / step).astype(int)
    j = ((peaks[:, 0] - x) / step).astype(int)
    inside = (i >= 0) & (i < h) & (j >= 0) & (j < w)
    trunk[i[inside], j[inside]] = 1
    if high:
        near = nd.distance_transform_edt(trunk == 0).astype("f4") * step
        well = np.exp(-(near**2) / 1.48)
        canopy = clamp(blur(canopy, 1.2) + 0.32 * np.exp(-(near**2) / 6))
    else:
        well = blur(trunk, 1)
    rough = noise(max(0.65, step))
    ripple = noise(max(2.6, step * 2))
    wind = noise(max(8, step * 4))
    incoming = 100 * np.clip(
        1 + 0.0006 * (base - 90) + 0.07 * ripple + 0.085 * wind + 0.035 * rough,
        0.52,
        1.66,
    )
    bare = clamp((incline - 0.41) * 1.15)
    received = (
        incoming
        * (1 - 0.29 * canopy - 0.51 * well)
        * (1 - 0.86 * bare)
        * (1 - clamp(water * 1.35))
    )
    received = np.maximum(0, received)
    # Separate horizontal catchments. Reserve all intercepted water for
    # the roof pass and route a share onto a broad exterior eave band.
    cap = received * roof
    ground = received - cap
    retained = cap.sum(dtype="f8")
    if roof.any():
        outside = nd.distance_transform_edt(~roof).astype("f4") * step
        weight = blur(cap, 1.55) * np.exp(-(((outside - 0.98) / 0.86) ** 2)) * (~roof)
        shed = retained * 0.235
        if weight.sum() > 0:
            ground += weight * np.float32(shed / weight.sum(dtype="f8"))
            retained -= shed
    # A wind-loaded state transports mass into lee pockets. A second push
    # moves newly exposed snow a shorter distance. No periodic wrap.
    # Tree rows, roof edges and sheltered swales interrupt the fetch. A
    # partial, shorter second hop makes abrupt transitions less regular.
    obstacles = clamp(canopy + 0.7 * well + roof)
    shadow = np.zeros_like(ground)
    for delta, strength in ((1.5, 1.0), (3.5, 0.68), (6, 0.38)):
        d = max(1, round(delta / step))
        shadow[:, d:] = np.maximum(shadow[:, d:], obstacles[:, :-d] * strength)
    exposed = clamp(
        0.86 - lee * 0.57 - 0.26 * canopy - 0.53 * shadow + 0.235 * wind + 0.16 * ripple
    )
    drift = move(ground, exposed, max(1, round(4.8 / step)))
    drift = move(drift, clamp(exposed * 0.6), max(1, round(1.75 / step)))
    drift = deposit(drift, roof, blur(roof, 1.4) * (~roof))
    # Accumulate snow on the outboard edge of the sweep, with lower depth
    # across drive mouths. A closing radius eliminates subpixel cuts.
    clear = road & ~roof
    if high:
        clear = nd.binary_closing(clear, iterations=2, border_value=1) & (~roof)
    fraction = np.where(clear, 1.0, light_pass).astype("f4") * (~roof)
    clear |= inferred
    dist = nd.distance_transform_edt(~clear).astype("f4") * step
    edge = dist + 0.085 * rough + 0.11 * ripple
    # Plow collection is local. Transfer to the closest outside pixel, then
    # spread that pixel's budget over a rounded band instead of a spike.
    bank = np.zeros_like(base)
    # Bake endpoints. In the viewer a partial pass interpolates these
    # conserving solutions. New precipitation uses the fresh catchment.
    swept = ground * fraction
    if clear.any():
        iy, ix = nd.distance_transform_edt(
            clear | roof, return_distances=False, return_indices=True
        )
        np.add.at(bank, (iy.ravel(), ix.ravel()), swept.ravel())
        # Separate bank ridges may meet at bends. Secondary storage spreads
        # heavier deposits instead of making a column at that corner.
        weight = (
            clamp((edge + 0.08) / 0.72)
            * np.exp(-(((edge - max(0.95, step)) / max(1.08, step)) ** 2))
            * (~clear)
            * (~roof)
        )
        bank = blur(bank, 1.6) * weight
        if bank.sum() > 0:
            bank *= np.float32(swept.sum(dtype="f8") / bank.sum(dtype="f8"))
        else:
            bank = swept.copy()
        # Keep broad lots and road junctions inside the storage depth of
        # the field. Redistribute into adjacent free storage before writing
        # any quantized values. No snow is lost to the byte range limit.
        capacity = np.maximum(0.0, (2.48 - (ground - swept) / 157) * 318)
        available = (~clear) & (~roof) & (water < 0.25)
        for width in (2.0, 4.0, 8.0, 16.0, None):
            excess = np.maximum(bank - capacity, 0)
            mass = excess.sum(dtype="f8")
            if mass < 0.01:
                break
            bank -= excess
            room = (capacity - bank) * available
            receive = room if width is None else room * blur(excess, max(step, width))
            assert receive.sum() > 0
            bank += receive * np.float32(mass / receive.sum(dtype="f8"))
    remaining = ground - swept
    sun = clamp(
        0.62 - 0.89 * dz - 0.30 * canopy - 0.19 * lee + 0.08 * wind + 0.06 * ripple
    )
    melted = np.minimum(remaining, 29 + 91 * sun)
    bank_melt = np.minimum(bank, 17 + 34 * sun)
    pack = remaining / 157 + bank / 318
    thaw = (remaining - melted) / 240 + (bank - bank_melt) / 378

    # Mass in each state is tested before geometric settling, edge rounding
    # and centimetre quantization. Water and intercepted snow stay outside.
    def kg(v):
        return float(v.sum(dtype="f8") * step**2)

    balance = [
        kg(s) + retained * step**2 - kg(received)
        for s in (
            ground,
            remaining + bank,
            drift,
            remaining - melted + bank - bank_melt + melted + bank_melt,
        )
    ]
    assert max(map(abs, balance)) < kg(received) * 2e-6
    states = [ground / 122, pack, drift / 148, thaw]
    result = []
    for a in states:
        b = blur(a, 0.238 if a is pack or a is thaw else 0.16) if high else a
        if not high and a is pack:
            # Smooth exposed drive edges without filling in the entire lane.
            b = np.where(road, b, blur(b, step * 0.53))
        assert np.isfinite(b).all() and b.min() > -0.001
        assert b.max() < 2.545, (key, b.max())
        result.append(np.rint(b * 100).astype("u1"))
    vals = np.stack(result, axis=-1)
    blob = gzip.compress(vals.tobytes(), compresslevel=3, mtime=0)
    (OUT / ("snow-" + key + ".gz")).write_bytes(blob)
    report = {
        "receivedKg": round(kg(received), 2),
        "roofReserveKg": round(retained * step**2, 2),
        "plowedKg": round(kg(swept), 2),
        "meltKg": round(kg(melted + bank_melt), 2),
        "residualKg": [round(d, 5) for d in balance],
        "maxCm": vals.max(axis=(0, 1)).tolist(),
        "meanCm": np.round(vals.mean(axis=(0, 1)), 2).tolist(),
    }
    print(key, report, flush=True)
    return {
        "key": key,
        "x": x,
        "y": y,
        "w": w,
        "h": h,
        "step": step,
        "sha256": hashlib.sha256(blob).hexdigest(),
        "budget": report,
    }


if __name__ == "__main__":
    publish()
