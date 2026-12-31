import * as T from "three";

let sky;
// A single linear-light environment for all reflective finishes. The renderer
// filters the panorama once for different roughnesses. The horizon is synthetic
// and distant, so the same lighting works on a standalone lot and in the valley.
function alpineSky() {
  const w = 512,
    h = 256,
    pixels = new Uint8Array(w * h * 4);
  const base = new T.Color(),
    zenith = new T.Color(0.21, 0.44, 0.76),
    haze = new T.Color(0.93, 0.97, 1);
  const mix = (a, b, u) => a + (b - a) * u;
  for (let i = 0; i < w; i++) {
    const a = 2 * Math.PI * ((i + 0.5) / w - 0.5);
    // A lowered horizon suggests the slope below the elevated panes.
    const ridge =
      -0.18 +
      0.085 * Math.sin(a * 3) +
      0.042 * Math.cos(a * 7) +
      0.029 * Math.cos(a * 17) +
      0.009 * Math.sin(a * 53);
    // Uneven conifer screen in front of a blue-grey ridgeline.
    const trees =
      -0.261 +
      0.072 * Math.sin(7 * a - 1) +
      0.048 * Math.sin(13 * a) +
      0.193 * (1 - Math.abs(Math.sin(a * 24 + 0.46 * Math.sin(a * 18)))) +
      0.027 * Math.sin(123 * a);
    for (let j = 0; j < h; j++) {
      const y = Math.sin(Math.PI * ((j + 0.5) / h - 0.5));
      if (y > ridge) {
        base.copy(haze).lerp(zenith, Math.sqrt(Math.max(0, y)));
      } else base.setRGB(0.133, 0.211, 0.285);
      if (y < trees) base.setRGB(0.027, 0.061, 0.055);
      if (y < -0.34 + 0.03 * Math.cos(5 * a)) {
        const t =
          T.MathUtils.clamp((-y - 0.31) * 6, 0, 1) *
          (0.72 +
            0.16 * Math.sin(16 * a + 34 * y) +
            0.12 * Math.sin(63 * a - 12 * y));
        base.setRGB(mix(0.03, 0.21, t), mix(0.06, 0.19, t), mix(0.06, 0.16, t));
      }
      const p = (i + w * j) * 4;
      pixels[p] = base.r * 255;
      pixels[p + 1] = base.g * 255;
      pixels[p + 2] = base.b * 255;
      pixels[p + 3] = 255;
    }
  }
  const texture = new T.DataTexture(pixels, w, h);
  texture.mapping = T.EquirectangularReflectionMapping;
  texture.colorSpace = T.LinearSRGBColorSpace;
  texture.magFilter = texture.minFilter = T.LinearFilter;
  texture.wrapS = T.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

export function applyExteriorLight(material) {
  const intensity = { glass: 3.7, metal: 1.1, paintedMetal: 0.35 }[
    material.name
  ];
  if (intensity && !material.envMap) {
    if (material.name === "glass") material.color.multiplyScalar(0.23);
    material.envMap = sky ??= alpineSky();
    material.envMapIntensity = intensity;
  }
  return material;
}
