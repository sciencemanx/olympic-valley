import * as T from "three";
import { planFronts } from "./frontage.js";

const cube = new T.BoxGeometry();
const palette = [0x513729, 0x4b4137, 0x584030, 0x55453c, 0x43372e];
const paint = [0x85462e, 0x38544e, 0x944f31, 0x533734, 0x9b632f];
const glass = 0x425967,
  metal = 0x312d2c,
  stone = 0x968575;
const material = new T.MeshLambertMaterial();

// Batch one building per draw, using the same cube across visible buildings.
// Local axes are along the wall, up and out from the wall respectively.
function detailing(plan, tier) {
  const parts = [];
  const put = (w, u, y, out, l, h, d, color, skew = 0) => {
    if (Math.min(l, h, d) <= 0) return;
    const { ux, uz, x, z } = w;
    const m = new T.Matrix4().set(
      ux * l,
      0,
      -uz * d,
      x + u * ux - out * uz,
      0,
      h,
      skew * d,
      y,
      uz * l,
      0,
      ux * d,
      z + u * uz + out * ux,
      0,
      0,
      0,
      1,
    );
    parts.push([m, color]);
  };
  const variant =
    Math.floor(plan.runs[0].seed * palette.length) % palette.length;
  const trim = palette[variant];
  for (const {
    w,
    u,
    width,
    base,
    height: h,
    garage,
    headroom,
    rampEnd,
  } of plan.openings) {
    const box = (v, y, z, l, t, d, color, k) =>
      put(w, u + v, base + y, z, l, t, d, color, k);
    const face = garage
      ? [0x78553d, 0x765439, 0x554236, 0x835737, 0x685547][variant]
      : paint[variant];
    box(0, h / 2, 0.042, width, h, 0.104, face);
    for (const side of [-1, 1])
      box(side * (width / 2 + 0.075), h / 2, 0.085, 0.15, h + 0.08, 0.19, trim);
    box(0, h + 0.083, 0.111, width + 0.41, 0.166, 0.24, trim);
    if (tier === 2) continue;
    if (garage) {
      // Segmented lifting doors with raised panels and a high row of lights.
      const count = width > 4 ? 8 : 4,
        span = (width - 0.14) / count;
      for (let j = 0; j < count; j++) {
        const v = (j + 0.5 - count / 2) * span;
        box(v, h - 0.356, 0.105, span - 0.077, 0.322, 0.04, metal);
        box(v, h - 0.356, 0.127, span - 0.142, 0.256, 0.024, glass);
        if (tier === 0)
          for (let k = 0; k < 3; k++)
            box(
              v,
              ((k + 0.5) * (h - 0.64)) / 3,
              0.107,
              span - 0.068,
              (h - 0.64) / 3 - 0.076,
              0.038,
              face,
            );
      }
      for (let k = 1; k <= 3; k++)
        box(0, (k * (h - 0.64)) / 3, 0.103, width, 0.03, 0.022, trim);
      box(0, 0.027, 0.103, width, 0.055, 0.04, metal);
      // A short concrete threshold overlaps the classified drive, stopping
      // well inside the sampled corridor. Do not create a road connection.
      const drop = Math.min(0.01, rampEnd - 0.02);
      box(
        0,
        drop * 0.5 - 0.37,
        1.12,
        width + 0.31,
        0.74,
        2.26,
        0x817d76,
        drop / 2.26,
      );
    } else {
      box(0, -0.31, 0.58, 1.88, 0.62, 1.19, stone);
      box(0, -0.014, 0.58, 1.92, 0.095, 1.22, 0xbaa992);
      box(0, -0.49, 1.36, 1.8, 0.64, 0.4, stone);
      box(0, 1.518, 0.102, 0.855, 0.828, 0.045, trim);
      box(0, 1.518, 0.128, 0.755, 0.73, 0.019, glass);
      box(0, 1.518, 0.144, 0.045, 0.75, 0.035, trim);
      box(0, 1.53, 0.148, 0.78, 0.042, 0.035, trim);
      box(0, 0.54, 0.102, 0.84, 0.78, 0.046, face);
      box(0.437, 0.968, 0.167, 0.047, 0.284, 0.089, 0xd5ab65);
      if (headroom > 2.86) {
        box(0, 2.492, 0.56, 1.95, 0.13, 1.27, trim, -0.25);
        box(0, 2.581, 0.575, 2.04, 0.065, 1.32, metal, -0.25);
        for (const side of [-1, 1])
          box(side * 0.749, 2.14, 0.36, 0.122, 0.133, 0.682, trim, 0.72);
      }
    }
  }
  if (tier === 0)
    for (const w of plan.runs) {
      const { width, seed, columns, span, datum, height, level } = w;
      if (width < 0.39) continue;
      // Wrap both sides of each corner with timber boards.
      for (const u of [0.063, width - 0.063]) {
        const lo = datum + level(u, true) - 0.24,
          hi = Math.min(level(u - 0.061), level(u + 0.061)) - 0.015;
        put(w, u, (lo + hi) / 2, 0.029, 0.141, hi - lo, 0.081, trim);
      }
      if (span <= 1.65) continue;
      const rows = Math.max(1, Math.floor(height / 3.05 + 0.5));
      const pitch = T.MathUtils.clamp(height / rows, 2.28, 3.8);
      for (let col = 0; col < columns; col++) {
        const u = (col + 0.5) * span;
        const s =
          (Math.min(col, columns - col - 1) * 0.3818359375 + seed * 3.125) % 1;
        const r = Math.min(
          1.22,
          0.337 * span,
          s >= 0.56 ? 1.055 : 0.555 + 0.324 * s,
        );
        const halfH = (0.21 + 0.033 * seed) * pitch;
        const high = Math.max(
          level(u - r - 0.12, true),
          level(u + r + 0.12, true),
        );
        for (let row = 0; row < rows; row++) {
          const y = (row + 0.548) * pitch,
            sill = y - halfH;
          if (
            sill <= high + 0.35 ||
            y + halfH >= height - 0.2 ||
            y + halfH + datum + 0.14 >
              Math.min(level(u - r - 0.1), level(u + r + 0.1))
          )
            continue;
          if (
            plan.openings.some(
              (o) =>
                o.w === w &&
                Math.abs(u - o.u) < r + o.width * 0.5 + 0.25 &&
                sill + datum < o.base + o.height + 0.3,
            )
          )
            continue;
          for (const side of [-1, 1])
            put(
              w,
              u + side * (r + 0.048),
              y + datum,
              0.043,
              0.101,
              halfH * 2 + 0.115,
              0.106,
              trim,
            );
          put(
            w,
            u,
            y + halfH + datum + 0.064,
            0.061,
            2 * r + 0.286,
            0.133,
            0.14,
            trim,
          );
          put(
            w,
            u,
            sill + datum - 0.069,
            0.096,
            2 * r + 0.32,
            0.116,
            0.204,
            0x937353,
          );
        }
      }
    }
  if (!parts.length) return null;
  const batch = new T.InstancedMesh(cube, material, parts.length),
    c = new T.Color();
  batch.name = "Exterior " + plan.report.id;
  parts.forEach(([m, color], i) => {
    batch.setMatrixAt(i, m);
    batch.setColorAt(i, c.setHex(color));
  });
  batch.castShadow = batch.receiveShadow = tier === 0;
  return batch;
}

export function joinery(models, roads, world) {
  const plans = planFronts(models, roads, world);
  for (const plan of plans) {
    const [x, y] = plan.report.xy;
    plan.center = new T.Vector3(x, plan.report.eave, -y);
    plan.radius = 0.67 * Math.sqrt(plan.report.area);
  }
  const group = new T.Group();
  models.buildings.add(group);
  return (eye) => {
    if (!models.buildings.visible) return;
    for (const p of plans) {
      const d = eye.distanceTo(p.center) - p.radius;
      const tier =
        d < (p.tier === 0 ? 126 : 116) ? 0 : d < 235 ? 1 : d < 410 ? 2 : 3;
      if (p.tier === tier) continue;
      p.tier = tier;
      if (p.mesh) {
        group.remove(p.mesh);
        p.mesh.dispose();
        p.mesh = null;
      }
      if (tier < 3) {
        p.mesh = detailing(p, tier);
        if (p.mesh) group.add(p.mesh);
      }
    }
  };
}
