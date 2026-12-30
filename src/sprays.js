import * as T from "three";

const turn = 2 * Math.PI;
function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// A shoot is rooted on its parent's curve. Generate the inner, shaded
// needles first, then the new growth around each terminal bud.
function conifer(g, rand) {
  const tones = Array.from(
    { length: 256 },
    (_, i) => "rgb(" + i + "," + i + "," + i + ")",
  );
  function blade(x, y, a, length, width, bend, value) {
    const c = Math.cos(a),
      s = Math.sin(a);
    const dx = length * c,
      dy = length * s,
      h = width * 0.5;
    g.fillStyle = tones[Math.min(255, Math.floor(value))];
    g.beginPath();
    g.moveTo(x - h * s, y + h * c);
    g.quadraticCurveTo(
      x + 0.5 * dx - (bend + h) * s,
      y + 0.5 * dy + (bend + h) * c,
      x + dx,
      y + dy,
    );
    g.quadraticCurveTo(
      x + 0.5 * dx - (bend - h) * s,
      y + 0.5 * dy + (bend - h) * c,
      x + h * s,
      y - h * c,
    );
    g.fill();
  }
  function shoot(x, y, a, length, light, scale) {
    const dx = length * Math.cos(a),
      dy = length * Math.sin(a);
    blade(x, y, a, length, 1.42, 0.1, 0.65 * light);
    const n = Math.ceil(length * 1.53);
    for (let i = 0; i < n; i++) {
      const u = 0.06 + (0.91 * (i + rand())) / n;
      const sign = i % 2 ? 1 : -1;
      const angle = a + sign * (0.26 + 0.96 * rand()) * (1 - 0.45 * u);
      blade(
        x + dx * u,
        y + dy * u,
        angle,
        scale * (4 + 6 * rand()) * (1 - 0.23 * u),
        0.56 + 0.64 * rand(),
        sign * (rand() - 0.32) * 1.6,
        light * (0.51 + 0.31 * u + 0.49 * rand()),
      );
    }
    // Shorter gaps between needles around a bud create a brighter tuft.
    for (let j = 0; j < 12; j++) {
      const u = 0.84 + 0.16 * rand();
      blade(
        x + dx * u,
        y + dy * u,
        a + 1.39 * (rand() - 0.5),
        scale * (5 + 6 * rand()),
        0.62 + 0.54 * rand(),
        rand() - 0.5,
        light * (0.86 + 0.44 * rand()),
      );
    }
  }
  blade(3, 128, 0, 240, 3.6, 0, 92);
  const density = 0.91 + 0.25 * rand();
  const scale = 0.82 + 0.42 * rand();
  for (const side of [-1, 1]) {
    const n = Math.round((9 + rand() * 3) * density);
    for (let i = 0; i < n; i++) {
      const u = (i + 0.41 + 0.66 * (rand() - 0.5)) / n;
      const x = 7 + 210 * u;
      const dx = Math.min(203 - x * 0.84, (31 + 47 * rand()) * (1 - 0.48 * u));
      const dy =
        side *
        (0.54 + 0.48 * rand()) *
        (0.81 + 0.19 * Math.sin(Math.PI * u)) *
        (91 - 69 * u);
      const length = Math.hypot(dx, dy);
      const angle = Math.atan2(dy, dx);
      const curve = side * (0.05 + 0.34 * rand());
      const tone = 119 + rand() * 57 + u * 32;
      const branches = Math.round(length * (0.134 + 0.05 * rand()));
      // The lateral tapers and turns toward the leader. Place the next
      // generation on the same quadratic that defines the stem.
      blade(x, 128, angle, length, 2.13, length * curve * 0.5, tone * 0.53);
      for (let j = 0; j < branches; j++) {
        const t = 0.075 + (0.84 * (j + rand())) / branches;
        const f = t * (1 - t) * curve;
        const sx = x + t * dx - dy * f,
          sy = 128 + t * dy + dx * f;
        const tangent = angle + Math.atan((1 - 2 * t) * curve);
        const divergence =
          (j % 2 ? -1 : 1) * (0.42 + 0.69 * rand()) * (1 - 0.32 * t);
        const reach =
          (0.46 + 0.6 * rand()) * (0.38 * length + 4) * (1 - 0.47 * t);
        shoot(
          sx,
          sy,
          tangent + divergence,
          reach,
          tone * (0.71 + 0.28 * t + 0.25 * rand()),
          scale,
        );
      }
      shoot(
        x + 0.85 * dx - 0.1275 * curve * dy,
        128 + 0.85 * dy + 0.1275 * curve * dx,
        angle - curve * 0.77,
        length * 0.15 + 4,
        tone * 1.1,
        scale,
      );
    }
  }
  // Separated tufts along the ridge fill the whorl without sealing it.
  for (let i = 0; i < 25; i++) {
    const u = (i + rand()) / 25;
    shoot(
      23 + 204 * u,
      128,
      (i % 2 ? 1 : -1) * (0.31 + rand() * 0.6),
      (10 + 20 * rand()) * (1 - 0.42 * u),
      126 + 36 * rand() + u * 46,
      scale,
    );
  }
  shoot(213, 128, 0, 24, 195, scale);
}

// Keep all UV rectangles fixed, using two texels per atlas unit so the
// outermost needle points survive minification without a hard outline.
export function sprays() {
  const canvas = document.createElement("canvas");
  canvas.width = 2048;
  canvas.height = 1152;
  const g = canvas.getContext("2d");
  g.scale(2, 2);
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(256 * i, 0);
    g.beginPath();
    g.rect(3, 3, 250, 250);
    g.clip();
    conifer(g, sequence(357 + 1127 * i));
    g.restore();
  }
  // Original broadleaf stream after the former 4 × 34 conifer shoots.
  const rand = sequence(2141473470);
  // Loose clusters of small leaves soften the edges of the broadleaf pods.
  for (let i = 0; i < 4; i++) {
    g.save();
    g.translate(256 * i, 256);
    g.beginPath();
    g.rect(0, 0, 256, 256);
    g.clip();
    // Leave sky visible through the outer leaves. Concentrate growth at
    // individual buds so that a whole crown cannot read as a solid pod.
    for (let j = 0; j < 693; j++) {
      const x = 256 * rand(),
        y = 12 + 232 * rand();
      const radius = (3.3 + rand() * 7.2) * (0.34 + 0.72 * Math.sin(y / 82));
      const gray = 143 + Math.floor(112 * rand());
      g.fillStyle = "rgb(" + gray + "," + gray + "," + gray + ")";
      g.beginPath();
      g.ellipse(x, y, radius, radius * 0.73, turn * rand(), 0, turn);
      g.fill();
    }
    g.restore();
  }
  // White swatch for the solid stem and distant crown.
  g.fillStyle = "white";
  g.fillRect(494, 526, 36, 36);
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  texture.anisotropy = 4;
  return texture;
}
