import * as T from "three";

// One periodic tile for the grove. R is the relief of conifer bark, G its
// weathering, B the thinner deciduous skin and A a broad coordinate warp.
// All are linear data, including the fourth channel.
export function barkMap() {
  const w = 256,
    h = 512;
  let seed = 89051;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const noise = () => random() * 2 - 1;
  const field = (cols, rows) => {
    const grid = Float32Array.from({ length: cols * rows }, noise);
    const values = new Float32Array(w * h);
    const curve = (t) => t * t * (3 - 2 * t);
    for (let y = 0; y < h; y++) {
      const gy = (rows * y) / h,
        b = Math.floor(gy),
        v = curve(gy - b);
      const r = b * cols,
        s = ((b + 1) % rows) * cols;
      for (let x = 0; x < w; x++) {
        const gx = (cols * x) / w,
          a = Math.floor(gx),
          u = curve(gx - a),
          c = (a + 1) % cols;
        values[y * w + x] =
          (1 - v) * ((1 - u) * grid[r + a] + u * grid[r + c]) +
          v * ((1 - u) * grid[s + a] + u * grid[s + c]);
      }
    }
    return values;
  };
  const warp = field(6, 7),
    stain = field(9, 6),
    rough = field(20, 22),
    chip = field(49, 83);
  const fiber = field(121, 41),
    pores = field(21, 144);
  const cols = 15,
    rows = 8;
  const centers = Array.from({ length: cols * rows }, () => ({
    x: 0.5 + 0.38 * noise(),
    y: 0.5 + 0.47 * noise(),
    tone: noise(),
    cut: random(),
  }));
  const data = new Uint8ClampedArray(w * h * 4);
  const fade = (a, b, x) => T.MathUtils.smoothstep(x, a, b);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const u =
        (cols * x) / w +
        0.41 * warp[i] +
        0.19 * rough[i] +
        0.066 * chip[i] +
        0.035 * fiber[i];
      const v =
        (rows * y) / h + 0.23 * stain[i] + 0.096 * rough[i] + 0.051 * chip[i];
      const a = Math.floor(u),
        b = Math.floor(v);
      // Elongated, staggered plates. The nearest two centres determine
      // the seam. Interrupt crosswise seams more often than vertical ones.
      let first = Infinity,
        next = Infinity,
        plate,
        other,
        dx,
        dy,
        ox;
      for (let r = b - 1; r <= b + 1; r++)
        for (let c = a - 1; c <= a + 1; c++) {
          const p = centers[((r + rows) % rows) * cols + ((c + cols) % cols)];
          const sx = u - c - p.x,
            sy = v - r - p.y,
            d = sx * sx + sy * sy;
          if (d < first) {
            next = first;
            other = plate;
            ox = dx;
            first = d;
            plate = p;
            dx = sx;
            dy = sy;
          } else if (d < next) {
            next = d;
            other = p;
            ox = sx;
          }
        }
      const gap = next - first;
      const lengthwise = Math.min(1, Math.abs(dx - ox));
      const exposure =
        0.36 * (plate.cut + other.cut) + 0.64 * lengthwise + 0.19 * rough[i];
      const strength = 0.12 + 0.88 * fade(0.32, 0.98, exposure);
      const fissure = strength * (1 - fade(0.024, 0.18 + 0.045 * chip[i], gap));
      const lip =
        strength *
        fade(0.04, 0.19, gap) *
        (1 - fade(0.17, 0.37, gap)) *
        (0.77 + 0.63 * dy - 0.43 * dx);
      const grain = 0.115 * fiber[i] + 0.075 * chip[i] + 0.034 * noise();
      const patina =
        0.51 + 0.23 * stain[i] + 0.13 * rough[i] + 0.14 * plate.tone;
      const bark =
        0.56 +
        0.113 * plate.tone +
        0.069 * rough[i] +
        grain -
        0.51 * fissure +
        0.18 * lip;
      // Short horizontal lenticels and patches of rough lower bark on
      // the lighter deciduous trunks. Avoid continuous bands.
      const mark = fade(0.48, 0.86, pores[i] + 0.12 * chip[i]);
      const silver =
        0.59 +
        0.073 * stain[i] +
        0.055 * rough[i] +
        grain * 0.49 -
        0.435 * mark -
        0.28 * fissure * fade(0.13, 0.62, warp[i]);
      data[4 * i] = 255 * bark;
      data[4 * i + 1] = 255 * patina;
      data[4 * i + 2] = 255 * silver;
      data[4 * i + 3] = 255 * (0.5 + 0.5 * warp[i]);
    }
  }
  const map = new T.DataTexture(new Uint8Array(data.buffer), w, h);
  map.wrapS = map.wrapT = T.RepeatWrapping;
  map.magFilter = T.LinearFilter;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 2;
  map.needsUpdate = true;
  return map;
}

export const barkGLSL = `
uniform sampler2D barkMap;
vec3 barkColor(vec3 base, vec3 local, float seed, float distanceToEye, float hardwood) {
  // Differentiate the angular coordinate analytically. A wrap at atan's
  // cut must not force a strip of the blurriest mip down the trunk.
  float turns=0.159154943;
  vec2 radial=local.xz+vec2(1.e-6,0.);
  vec2 tangent=turns*vec2(-radial.y,radial.x)/max(dot(radial,radial),1.e-6);
  float scale=mix(.30,.46,seed);
  vec2 uv=vec2(turns*atan(radial.y,radial.x)+seed,local.y*scale+seed*7.91);
  vec3 dx=dFdx(local),dy=dFdy(local);
  vec2 du=vec2(dot(tangent,dx.xz),dx.y*scale);
  vec2 dv=vec2(dot(tangent,dy.xz),dy.y*scale);
  // Different vertical periods and a slow drift interrupt repeats.
  vec2 freq=vec2(2.,2.31);
  vec4 grain=textureGrad(barkMap,uv*freq+seed*3.72,du*freq,dv*freq);
  vec2 shift=vec2(.019,.042-.031*hardwood)*(grain.a-.5);
  vec3 skin=textureGrad(barkMap,uv+shift,du,dv).rgb;
  float age=clamp(.23+.51*skin.g+.23*seed+.10*grain.g,0.,1.);
  float gray=dot(base,vec3(.25,.65,.10));
  vec3 pine=mix(base*vec3(1.08,.98,.85),vec3(gray)*vec3(.97,.97,1.02),age*.87);
  float cut=mix(1.54,1.85,seed);
  pine*=clamp(1.0+cut*(skin.r-.54)+.72*(grain.r-.54)+.35*(skin.g-.5),.21,1.68);
  vec3 silver=mix(base,vec3(gray)*vec3(1.,1.02,1.025),.66);
  silver*=clamp(1.08+1.54*(skin.b-.57)+.4*(grain.b-.57),.25,1.54);
  float foot=.79+.21*smoothstep(-.12,.98,local.y+.31*(skin.g-.5));
  vec3 bark=mix(pine,silver,hardwood)*foot;
  return mix(bark,base,smoothstep(46.,89.,distanceToEye));
}
`;
