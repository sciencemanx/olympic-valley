"""Robust simple roof families over a measured outline, all distances in metres."""

import numpy as np
import shapely as sh
from geo import grade


def axes(plan):
    corners = np.asarray(plan.minimum_rotated_rectangle.exterior.coords[:4])
    direction = np.diff(corners, axis=0)
    x = direction[np.argmin(np.linalg.norm(direction, axis=1))]
    x = x / np.linalg.norm(x)
    return corners.mean(0), np.array([[x[0], -x[1]], [x[1], x[0]]])


def fit(samples, plan, key):
    center, frame = axes(plan)
    ring = (np.array(plan.exterior.coords[:-1]) - center) @ frame
    half = np.max(abs(ring), axis=0)
    x, y, raster = samples.crop(plan)
    inner = sh.contains_xy(plan.buffer(-0.28), x, y)
    i = inner & np.isfinite(raster)
    xyz = np.stack([x[i], y[i]], axis=1)
    h = raster[i]
    dh = h - grade(*xyz.T)
    use = (dh > 2.0) & (dh < 38)
    u = (xyz[use] - center) @ frame
    z = h[use].astype(float)
    n = len(z)
    coverage = n / max(1, int(inner.sum()))
    ground = grade(*np.array(plan.exterior.coords[:-1]).T)
    ground_mid = float(np.median(ground))
    report = {
        "id": int(key),
        "area": round(plan.area, 2),
        "support": n,
        "coverage": round(coverage, 3),
        "p10_p50_p90_m": np.round(np.percentile(dh[use], [10, 50, 90]), 2).tolist()
        if n
        else [],
    }
    # Point scarcity is recorded separately. Never use a treetop as a ridge.
    if n < 10 or coverage < 0.065:
        report["method"] = "outline"
        level = ground_mid + (3.4 if plan.area < 85 else 5.6)
        return report, center, frame, ring, np.array([[0.0, 0.0, level]])
    base = float(np.median(z))
    trimmed = np.abs(z - base) < (4.8 if plan.area < 500 else 7.8)
    u, z = u[trimmed], z[trimmed]
    if len(z) < 10 or base - ground_mid > 29 or base - ground_mid < 1.8:
        report["method"] = "outline"
        return report, center, frame, ring, np.array([[0.0, 0.0, ground_mid + 5.6]])
    # Score on all retained samples using a capped absolute penalty. A ridge
    # must improve on a level prism and show independently supported slopes.
    errs = np.abs(z - base)
    best = float(np.mean(np.minimum(errs, 1.8)))
    kind = "level" if np.median(errs) < 0.26 else "median"
    planes = np.array([[0.0, 0.0, base]])
    rot = False
    if best > 0.16 and len(z) >= 30 and coverage > 0.14:
        # Fit both directions simultaneously. Include a few off-centre
        # ridge positions and a shorter hip as well as the full gable.
        params = []
        targets = []
        for turn in (False, True):
            a, b = half[::-1] if turn else half
            v, w = u[:, ::-1].T if turn else u.T
            for offset in (-0.32, -0.16, 0.0, 0.16, 0.32):
                params.append((turn, "gable", offset * a, None))
                targets.append(abs(v - offset * a))
            for k in (1.0, 0.66):
                if b < a * k:
                    continue
                cut = b - a * k
                params.append((turn, "hip", 0.0, cut))
                targets.append(np.maximum(abs(v), abs(w) - cut))
            for sign in [-1.0, 1.0]:
                targets.append(v * sign)
                params.append((turn, "shed", sign, None))
        d = np.array(targets)
        weight = np.ones_like(d)
        for _ in range(4):
            total = weight.sum(1)
            mx = (weight * d).sum(1) / total
            my = (weight * z).sum(1) / total
            dd = d - mx[:, None]
            slope = -(weight * dd * (z - my[:, None])).sum(1) / np.maximum(
                0.001, (weight * dd * dd).sum(1)
            )
            ridge = my + slope * mx
            err = abs(ridge[:, None] - slope[:, None] * d - z)
            weight = 1 / (1 + (err / 0.52) ** 2)
        score = np.minimum(err, 1.8).mean(1)
        for k in score.argsort():
            turn, model, offset, cut = params[k]
            pitch, peak = slope[k], ridge[k]
            penalty = 0.055 if model == "hip" else 0.035 if model == "gable" else 0.075
            if score[k] + penalty >= best or not 0.115 < pitch < 1.33:
                continue
            v, w = u[:, ::-1].T if turn else u.T
            match = err[k] < 0.63
            if match.mean() < 0.48 or np.median(err[k]) > 0.61:
                continue
            if model != "shed":
                face = (
                    np.ones_like(v, dtype=bool)
                    if cut is None
                    else abs(v) >= abs(w) - cut
                )
                # Both slopes need eave and upslope samples with positive rise.
                supported = True
                for side in (-1, 1):
                    t = (v - offset) * side
                    selected = (t > 0) & match & face
                    if (
                        selected.sum() < max(7, len(v) * 0.095)
                        or np.ptp(t[selected]) * pitch < 0.55
                    ):
                        supported = False
                        break
                    q = t[selected]
                    observed = z[selected]
                    if np.mean(
                        (q - q.mean()) * (observed - observed.mean())
                    ) > -0.055 * np.var(q):
                        supported = False
                        break
                if not supported:
                    continue
            if model == "hip" and ((~face) & match).sum() < max(8, len(v) * 0.05):
                continue
            if model == "shed":
                facets = [[-pitch * offset, 0.0, peak]]
            else:
                facets = [
                    [pitch, 0.0, peak - pitch * offset],
                    [-pitch, 0.0, peak + pitch * offset],
                ]
                if cut is not None:
                    facets.extend(
                        [
                            [0.0, pitch, peak + pitch * cut],
                            [0.0, -pitch, peak + pitch * cut],
                        ]
                    )
            candidate = np.array(facets)
            boundary = ring[:, ::-1] if turn else ring
            edges = np.min(boundary @ candidate[:, :2].T + candidate[:, 2], axis=1)
            if edges.min() < ground_mid + 1.55 or peak - ground_mid > 32:
                continue
            kind, planes, rot, best, errs = (
                model,
                candidate,
                turn,
                score[k] + penalty,
                err[k],
            )
    report.update(
        method=kind,
        medianError=round(float(np.median(errs)), 3),
        inliers=int((errs < 0.63).sum()),
        samples=len(errs),
    )
    if rot:
        frame, ring = frame[:, ::-1], ring[:, ::-1]
    return report, center, frame, ring, planes


def pieces(ring, planes):
    # Intersect the footprint with the region where each plane is lowest.
    # Every top vertex and gable edge uses exactly the same height function.
    outline = sh.Polygon(ring)
    radius = np.linalg.norm(np.ptp(ring, axis=0)) * 3 + 1
    area = 0
    parts = []
    for i, p in enumerate(planes):
        poly = outline
        for j, q in enumerate(planes):
            if i == j:
                continue
            v = p - q
            norm = np.linalg.norm(v[:2])
            unit = v[:2] / norm
            offset = -v[2] / norm
            if offset > radius:
                continue
            side = radius * np.array([-unit[1], unit[0]])
            a, b = unit * offset + side, unit * offset - side
            poly = poly.intersection(
                sh.Polygon([a, b, b - unit * 2 * radius, a - unit * 2 * radius])
            )
        for geom in sh.get_parts(poly):
            if geom.area < 1e-7:
                continue
            for triangle in sh.get_parts(sh.constrained_delaunay_triangles(geom)):
                if triangle.area > 1e-7:
                    area += triangle.area
                    parts.append(np.array(triangle.exterior.coords[:3]))
    assert abs(area - outline.area) < max(1e-4, outline.area * 1e-5), (
        area,
        outline.area,
    )
    return np.concatenate(parts)
