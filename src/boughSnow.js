import * as T from "three";

// One catchment per bough. Keep its footprint, intercepted load and melt
// order fixed as the renderer samples it more or less densely. Width and
// thickness vary along the hanging lateral shoots, independent on each side.
export function boughDeposits(branches, variant, level = 0) {
  const fine = level < 0,
    coarse = level > 0;
  const positions = [],
    colors = [],
    drift = [],
    shoot = [],
    indices = [];
  let seed = 15473 + 647 * variant;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const tau = Math.PI * 2;
  for (const {
    a,
    y,
    tip,
    length,
    snow,
    skirt,
    tile,
    width: span = 1,
    x,
    z,
    primary,
  } of branches) {
    const twig = x !== undefined && !primary;
    if (length < 0.09) continue;
    const catchment = random() * 0.48 + snow * 0.66 + length * 0.16;
    if (catchment < 0.475) continue;
    const start = (twig ? 0.015 : 0.065) + random() * (twig ? 0.15 : 0.34),
      end = 0.857 + 0.14 * random();
    const onset =
      0.066 +
      random() * 0.43 -
      0.38 * (catchment - 0.66) +
      (twig ? -0.04 : 0.025);
    const depth =
      (twig ? 2.15 : 1.03) *
      (0.0066 + 0.0064 * random()) *
      (0.69 + 0.47 * catchment);
    const width = (0.29 + 0.149 * random()) * (0.8 + 0.23 * catchment);
    const left = random() * tau,
      right = random() * tau,
      drain = random() * tau;
    const c = Math.cos(a),
      s = Math.sin(a);
    const light = 0.69 + 0.24 * y + 0.12 * random();
    const ridge = (u) => y + (tip - y) * u;
    const xyz = (u, v, h) => [
      (x ?? 0) + length * (c * u - s * v * span),
      ridge(u) + h * length,
      (z ?? 0) + length * (s * u + c * v * span),
    ];
    // A moving pivot on the twig lets snow recede to a narrow stripe
    // along its spine as the intercepted load decreases.
    function vertex(u, v, h, tone) {
      u = Math.min(0.995, u);
      const pivot = 0.64 + (u - 0.64) * 0.67;
      shoot.push(tile + u, v, tile + pivot, length);
      positions.push(...xyz(u, v, h));
      drift.push(...xyz(pivot, 0, 0), onset);
      const value = tone * light * (0.76 + 0.24 * u);
      colors.push(0.815 * value, 0.821 * value + 0.05, 0.807 * value + 0.137);
    }
    const root = positions.length / 3;
    const sides = twig ? (fine ? 10 : 6) : fine ? 14 : coarse ? 6 : 8;
    const count = twig
      ? fine
        ? 6
        : 3
      : fine
        ? Math.ceil(7 + length * 9)
        : coarse
          ? 3
          : Math.ceil(3 + length * 3);
    vertex(start, 0, -depth * 0.2, 0.54);
    for (let n = 0; n < count; n++) {
      const t = (n + 0.55) / (count + 0.1),
        u = start + t * (end - start);
      const taper = Math.sin(Math.PI * t) ** 0.42;
      const gather = Math.sin(drain + tau * t * 2.55);
      const swell = 0.92 + 0.23 * gather + 0.13 * Math.cos(31 * t + left);
      for (let i = 0; i < sides; i++) {
        const angle = (tau * i) / sides;
        const signed = Math.sin(angle),
          top = Math.cos(angle),
          flank = Math.abs(signed);
        const phase = signed > 0 ? right : left;
        const finger = 0.5 + 0.5 * Math.cos(t * 22 + phase);
        const dent = 0.5 + 0.5 * Math.sin(t * 47 + phase * 3);
        const extent =
          width *
          taper *
          (1.19 - 0.51 * t) *
          (0.78 + 0.255 * finger + 0.12 * dent);
        const roll = signed * extent;
        const ripple =
          (0.54 * Math.sin(t * 23 + signed * 6 + phase) +
            0.46 * Math.sin(t * 48 + signed * 8 + drain)) *
          flank;
        const lift = depth * taper * (swell + 0.26 * ripple);
        // Round over the snow line and curl down at the unsupported ends.
        // The underlying needles descend with the actual folded branch.
        const fall =
          skirt *
          (Math.abs(roll) + 0.1 * Math.max(0, Math.abs(roll) / 0.58 - u));
        const h =
          top > 0
            ? lift * (0.23 + 0.96 * top) -
              fall * (0.99 - 0.12 * top) -
              flank ** 4 * depth * (0.16 + 0.42 * finger)
            : -lift * (0.18 - 0.19 * top) - fall - flank ** 4 * depth * 0.32;
        const rake = flank ** 2 * extent * (0.126 + 0.13 * finger);
        vertex(
          u + rake,
          roll,
          h,
          0.42 +
            0.56 * Math.max(0, top) ** 0.47 +
            0.07 * gather +
            0.035 * ripple +
            0.125 * t,
        );
      }
    }
    const last = positions.length / 3;
    vertex(end, 0, -depth * 0.28, 0.66);
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      indices.push(root, root + 1 + next, root + 1 + i);
      for (let row = root + 1; row < last - sides; row += sides) {
        const j = row + i,
          k = row + next;
        indices.push(j, k, j + sides, j + sides, k, k + sides);
      }
      indices.push(last - sides + i, last - sides + next, last);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("shoot", new T.Float32BufferAttribute(shoot, 4));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("drift", new T.Float32BufferAttribute(drift, 4));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}

// One shared, periodic snow surface. Store its two slopes and tone in a
// small texture with mip levels. No per-fragment noise or screen-space grain.
function powderField() {
  const n = 64,
    data = new Uint8Array(n * n * 4),
    values = new Float32Array(n * n);
  const idx = (x, y) => ((x + n) % n) + n * ((y + n) % n);
  let seed = 7859;
  for (const step of [16, 8, 4, 2]) {
    const field = Float32Array.from(
      values,
      () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5,
    );
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const a = x - (x % step),
          b = y - (y % step);
        const u = T.MathUtils.smoothstep(x - a, 0, step),
          v = T.MathUtils.smoothstep(y - b, 0, step);
        const row = (j) =>
          field[idx(a, j)] * (1 - u) + field[idx(a + step, j)] * u;
        values[idx(x, y)] +=
          (0.18 + 0.021 * step) * (row(b) * (1 - v) + row(b + step) * v);
      }
  }
  const channel = (x) => Math.max(0, Math.min(255, 128 + 255 * x));
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * idx(x, y);
      data[i] = channel((values[idx(x - 1, y)] - values[idx(x + 1, y)]) * 1.3);
      data[i + 1] = channel(
        (values[idx(x, y - 1)] - values[idx(x, y + 1)]) * 1.3,
      );
      data[i + 2] = channel(values[idx(x, y)]);
      data[i + 3] = 255;
    }
  const tex = new T.DataTexture(data, n, n);
  tex.wrapS = tex.wrapT = T.RepeatWrapping;
  tex.magFilter = T.LinearFilter;
  tex.minFilter = T.LinearMipmapLinearFilter;
  tex.generateMipmaps = true;
  tex.needsUpdate = true;
  return tex;
}

export function snowMaterial(climate, needles) {
  const field = powderField();
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.forestWeather = climate;
    shader.uniforms.needleBed = { value: needles };
    shader.uniforms.boughPowder = { value: field };
    shader.fragmentShader =
      `
      varying vec4 boughPoint;
      varying vec4 sprig;
      uniform sampler2D needleBed;
      uniform sampler2D boughPowder;
    ` +
      shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        `
        #include <normal_fragment_begin>
        // Gaps between individual needles bridge first, then small gaps
        // between sprays. Do not deposit on empty parts of the branch.
        float cover=sprig.z;
        float bed=textureLod(needleBed,sprig.xy,3.1+1.35*cover).a;
        float dust=textureLod(needleBed,sprig.xy,1.4+1.7*smoothstep(14.,52.,sprig.w)).a;
        float support=mix(dust,bed,.52+.27*cover);
        // The sheltered underside shows through to the needles. A narrowing
        // lip retains a trace of frost at the tips of the heaviest loads.
        float crown=smoothstep(-.65,.12,inverseTransformDirection(normal,viewMatrix).y);
        float threshold=mix(.48,.215,cover)+.22*(1.-crown);
        // Recover surface relief on the scale of sprays from the slope of
        // filtered needle density in the tangent plane of this fragment.
        vec3 dp=-vViewPosition;
        vec3 dx=dFdx(dp),dy=dFdy(dp);
        vec3 vy=cross(dy,normal),vx=cross(normal,dx);
        float det=dot(dx,vy);
        vec3 slope=(vy*dFdx(bed)+vx*dFdy(bed))*sign(det)/max(1.e-7,abs(det));
        slope *= boughPoint.w*.32*inversesqrt(10.+dot(slope,slope));
        float fringe=smoothstep(threshold,.89,support);
        // Orthogonal projections keep powder soft on vertical lips.
        vec3 w = inverseTransformDirection(normal, viewMatrix);
        w *= w;
        w *= w;
        w *= boughPoint.w / dot(w,vec3(1.));
        vec3 px = (texture2D(boughPowder,boughPoint.yz).rgb-.5)*w.x;
        vec3 py = (texture2D(boughPowder,boughPoint.xz).rgb-.5)*w.y;
        vec3 pz = (texture2D(boughPowder,boughPoint.xy).rgb-.5)*w.z;
        vec3 bump = vec3(py.r+pz.r,px.r+pz.g,px.g+py.g);
        if(support<threshold || cover<.001)discard;
        normal = normalize(normal - slope + .44*(mat3(viewMatrix)*bump));
        diffuseColor.rgb *= mix(vec3(.50,.56,.65),vec3(1.),fringe)*(.52+.48*crown);
        diffuseColor.rgb *= 1. + .20*(px.b+py.b+pz.b);
        // Soft cool skylight reaches around the edge of a translucent lip.
        float rim=pow(1.-abs(dot(normalize(vViewPosition),normal)),3.);
        totalEmissiveRadiance+=vec3(.043,.053,.067)*(.41+rim);
      `,
      );
    shader.vertexShader =
      `
      uniform vec4 forestWeather;
      attribute vec4 drift;
      attribute vec4 shoot;
      varying vec4 boughPoint;
      varying vec4 sprig;
      uniform sampler2D needleBed;
    ` +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `
      vec3 base=instanceMatrix[3].xyz;
      float height=instanceMatrix[1].y;
      float reach=length(instanceMatrix[0].xyz);
      float seed=fract(dot(base.xz,vec2(.1737,.2689)));
      float amount=forestWeather.w;
      float pack=amount+.105*smoothstep(100.,560.,base.y)+.29*(seed-.5);
      float pile=smoothstep(drift.w-.03,drift.w+.398,pack)*smoothstep(.01,.21,amount);
      float d=distance(cameraPosition,base+vec3(0.,height*.55,0.));
      float close=1.-.16*smoothstep(43.,65.,d);
      vec3 rootPosition=(instanceMatrix*vec4(position,1.)).xyz;
      boughPoint=vec4(rootPosition*.79,1.-smoothstep(25.,47.,d));
      float size=close*(1.-smoothstep(88.,115.,d))*sqrt(pile);
      // Each closed section shrinks around its own point on a twig,
      // preserving contact at every intermediate snow setting.
      vec3 transformed=drift.xyz+(position-drift.xyz)*size;
      // Exactly the UVs on the two wings of the underlying shoot, even
      // while melting. Dense tufts hold more snow than open twig tips.
      vec2 spray=vec2(.25*mix(shoot.z,shoot.x,size),(.5+.85*shoot.y*size)*.44444444);
      sprig=vec4(spray,pile,d);
      if(d<65.){
        float supported=textureLod(needleBed,spray,4.45).a;
        transformed.y+=.008*size*(supported-.55)*boughPoint.w*min(1.,shoot.w*reach/3.);
      }
    `,
        )
        .replace(
          "#include <project_vertex>",
          `
      #include <project_vertex>

      if(distance(cameraPosition.xz,base.xz)<reach*1.15+.55 &&
         cameraPosition.y<base.y+height+.45)gl_Position=vec4(2.,2.,2.,1.);
    `,
        );
  };
  return m;
}
