import * as T from "three";

// Illustrative intercepted snow. The two resolutions share the same whorls,
// deposit ranking and melt order. Unit XZ spans a crown
// radius, unit Y a full tree height. No per-tree CPU rebuilds during a thaw.
function deposits(branches, variant, mid) {
  let seed = 15473 + 647 * variant;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const selected = [];
  for (const b of branches) {
    if (b.length < 0.128) continue;
    // Favour exposed, longer sprays without stripping the upper crown.
    const rank = random() + 0.33 * b.length + 0.56 * b.snow;
    const exposure = 0.73 + 0.3 * b.snow + 0.09 * random();
    const onset = Math.max(
      0.018,
      0.05 + 0.27 * random() + 0.36 * (0.6 - b.snow),
    );
    const depth = 0.024 + 0.015 * random() + 0.006 * (b.snow - 0.52);
    const reach = 0.86 + 0.145 * random();
    const neck = 0.035 + 0.14 * random();
    const spread = 0.21 + 0.14 * random();
    selected.push({ b, rank, exposure, onset, neck, reach, depth, spread });
  }
  const chosen = selected
    .sort((a, b) => b.rank - a.rank)
    .slice(0, 40)
    .sort((x, y) => y.b.length - x.b.length);
  const pillows = [];
  for (const [index, item] of chosen.entries()) {
    const { neck, reach, depth, spread } = item;
    const hand = random() < 0.5 ? -1 : 1;
    const cut = 0.435 + 0.153 * random();
    const split = index < 16 && index % 2 === 1;
    function lobe(start, end, count, width, rise, bias) {
      // Wide shoulders, offset lobes and alternating edge notches. Leave
      // narrow exposed channels between some heavier drifts.
      const rows = [];
      const dent = Math.floor(random() * (count - 1));
      for (let j = 0; j < count; j++) {
        const t = mid
          ? j === 0
            ? 0.183
            : 0.817
          : (j + 0.5 + 0.27 * (random() - 0.5)) / count;
        const u = start + (end - start) * t;
        const profile = Math.sin(t * Math.PI);
        const lip = (sign) => {
          const hollow = !mid && j === dent + (sign === hand ? 0 : 1);
          return {
            width:
              width *
              (0.55 + 0.48 * profile) *
              (1 + sign * bias) *
              (0.88 + 0.26 * random()) *
              (hollow ? 0.52 + 0.24 * random() : 1),
            roll: (0.12 + 0.43 * random()) * (j === count - 1 ? 1.28 : 1),
            rake: ((end - start) * (0.41 * random() - 0.21)) / count,
          };
        };
        rows.push({
          u,
          rise: rise * (0.47 + 0.53 * profile) * (0.76 + 0.48 * random()),
          left: lip(-1),
          right: lip(1),
        });
      }
      pillows.push({ ...item, neck: start, reach: end, rows, depth: rise });
    }
    if (mid) {
      lobe(neck, reach, 2, spread, depth, 0.12 * hand);
    } else if (split) {
      lobe(neck, cut - 0.018, 2, spread * 0.85, depth * 0.78, 0.26 * hand);
      lobe(cut + 0.023, reach, 3, spread * 0.64, depth * 0.93, -0.25 * hand);
    } else {
      lobe(
        neck,
        reach,
        index < 16 ? 6 : 3,
        spread,
        depth,
        hand * (0.06 + 0.22 * random()),
      );
    }
  }
  return pillows;
}

export function snowPillows(branches, variant, level = 0) {
  const positions = [],
    colors = [],
    anchors = [],
    index = [];
  const mid = level === 1;
  const sides = 6;
  const items = deposits(branches, variant, mid);
  for (const { b, exposure, onset, neck, reach, depth, rows } of items) {
    const { a, y, tip, length, skirt } = b;
    const c = Math.cos(a),
      s = Math.sin(a);
    const ridge = (u) => y + (tip - y) * u;
    // At the midpoint the printed twig and near spine meet. On the
    // folded mid-distance spray that same UV lies on its lower diagonal
    // between the two wing corners at 0.84 and 0.78 of the skirt.
    const fold = mid ? 0.81 * skirt : 0;
    const center = mid ? 0.5 : (neck + reach) * 0.5;
    const anchor = [
      length * center * c,
      ridge(center) - length * fold,
      length * center * s,
    ];
    function vertex(u, v, h, light) {
      positions.push(
        length * (c * u - s * v),
        ridge(u) + h * length,
        length * (s * u + c * v),
      );
      anchors.push(...anchor, onset);
      const value = exposure * light;
      // Skylight under the rim. Keep the top nearly neutral in sunshine.
      colors.push(0.864 * value, 0.814 * value + 0.072, 0.769 * value + 0.183);
    }
    const root = positions.length / 3;
    vertex(neck, 0, -0.08 * depth - fold * 0.4, 0.58);
    for (const { u, rise, left, right } of rows) {
      function wing(sign, lip, outer) {
        const v = sign * lip.width * (outer ? 1 : 0.72);
        // Each near fan consists of two triangles. Interpolate their
        // different root and tip drops across the diagonal.
        const across = Math.abs(v) / 0.58;
        const fall = skirt * (0.58 * across + 0.1 * Math.max(0, across - u));
        const h = outer ? -fall - depth * lip.roll : 0.76 * rise - 0.27 * fall;
        vertex(
          u + lip.rake * (outer ? 1 : 0.55),
          v,
          h - fold * (outer ? 0.38 : 0.31),
          outer ? (mid ? 0.53 : 0.36) : 0.87,
        );
      }
      vertex(u, 0, rise - fold * 0.32, 1.028);
      wing(1, right, false);
      wing(1, right, true);
      // The underside always brackets the pivot with the top, including
      // when the two remaining sections straddle the folded spray.
      vertex(u, 0, -fold - 0.55 * depth, 0.235);
      wing(-1, left, true);
      wing(-1, left, false);
    }
    const end = positions.length / 3;
    vertex(reach, 0, -0.24 * depth - fold * 0.41, 0.54);
    for (let i = 0; i < sides; i++) {
      const next = (i + 1) % sides;
      index.push(root, root + 1 + next, root + 1 + i);
      for (let row = root + 1; row < end - sides; row += sides) {
        const a = row + i,
          b = row + next;
        index.push(a, b, a + sides, a + sides, b, b + sides);
      }
      index.push(end - sides + i, end - sides + next, end);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  g.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  g.setAttribute("drift", new T.Float32BufferAttribute(anchors, 4));
  g.setIndex(index);
  // Area-weighted normals wrap from the crest around the curled lip.
  // Three applies the inverse transpose of the nonuniform instance scale.
  g.computeVertexNormals();
  return g;
}

// A single Loop step for the closest tier only. Each lobe is a closed,
// indexed shell. Reuse the edge point for its two faces, never welding
// touching drifts: different twigs must retain their own thaw pivots.
export function smoothPillows(g) {
  const { position, color, drift } = g.attributes;
  const n = position.count,
    tri = g.index.array;
  const neighbors = Array.from({ length: n }, () => []);
  const edges = new Map();
  const faces = [];
  function split(a, b, other) {
    const key = Math.min(a, b) * n + Math.max(a, b);
    const edge = edges.get(key);
    if (edge) {
      edge.d = other;
      return edge.i;
    }
    neighbors[a].push(b);
    neighbors[b].push(a);
    const i = n + edges.size;
    edges.set(key, { a, b, c: other, i });
    return i;
  }
  for (let j = 0; j < tri.length; j += 3) {
    const a = tri[j],
      b = tri[j + 1],
      c = tri[j + 2];
    const u = split(a, b, c),
      v = split(b, c, a),
      w = split(c, a, b);
    faces.push(a, u, w, u, b, v, w, v, c, u, v, w);
  }
  const size = n + edges.size,
    out = new T.BufferGeometry();
  const anchors = new T.BufferAttribute(new Float32Array(size * 4), 4);
  anchors.array.set(drift.array);
  for (const { a, i } of edges.values()) anchors.copyAt(i, drift, a);
  out.setAttribute("drift", anchors);
  for (const attr of [position, color]) {
    const data = new Float32Array(size * 3);
    const src = attr.array;
    for (let i = 0; i < n; i++) {
      const ring = neighbors[i],
        k = ring.length;
      const beta = (5 / 8 - (3 / 8 + Math.cos((2 * Math.PI) / k) / 4) ** 2) / k;
      for (let j = 0; j < 3; j++) {
        let sum = 0;
        for (const v of ring) sum += src[3 * v + j];
        data[3 * i + j] = (1 - k * beta) * src[3 * i + j] + beta * sum;
      }
    }
    for (const { a, b, c, d, i } of edges.values()) {
      for (let j = 0; j < 3; j++)
        data[3 * i + j] =
          (3 * (src[3 * a + j] + src[3 * b + j]) +
            src[3 * c + j] +
            src[3 * d + j]) /
          8;
    }
    out.setAttribute(
      attr === position ? "position" : "color",
      new T.BufferAttribute(data, 3),
    );
  }
  out.setIndex(faces);
  out.computeVertexNormals();
  return out;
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

export function snowMaterial(climate) {
  const field = powderField();
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.forestWeather = climate;
    shader.uniforms.boughPowder = { value: field };
    shader.fragmentShader =
      `
      varying vec4 boughPoint;
      uniform sampler2D boughPowder;
    ` +
      shader.fragmentShader.replace(
        "#include <normal_fragment_begin>",
        `
        #include <normal_fragment_begin>
        // Orthogonal projections keep powder soft on vertical lips.
        vec3 w = inverseTransformDirection(normal, viewMatrix);
        w *= w;
        w *= w;
        w *= boughPoint.w / dot(w,vec3(1.));
        vec3 px = (texture2D(boughPowder,boughPoint.yz).rgb-.5)*w.x;
        vec3 py = (texture2D(boughPowder,boughPoint.xz).rgb-.5)*w.y;
        vec3 pz = (texture2D(boughPowder,boughPoint.xy).rgb-.5)*w.z;
        vec3 bump = vec3(py.r+pz.r,px.r+pz.g,px.g+py.g);
        normal = normalize(normal + .44*(mat3(viewMatrix)*bump));
        diffuseColor.rgb *= 1. + .32*(px.b+py.b+pz.b);
      `,
      );
    shader.vertexShader =
      `
      uniform vec4 forestWeather;
      attribute vec4 drift;
      varying vec4 boughPoint;
    ` +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `
      vec3 base=instanceMatrix[3].xyz;
      float height=instanceMatrix[1].y;
      float seed=fract(dot(base.xz,vec2(.1737,.2689)));
      float amount=forestWeather.w;
      float pack=amount+.105*smoothstep(100.,560.,base.y)+.17*(seed-.5);
      float pile=smoothstep(drift.w-.03,drift.w+.53,pack)*smoothstep(.01,.21,amount);
      float d=distance(cameraPosition,base+vec3(0.,height*.55,0.));
      float close=1.-.16*smoothstep(43.,65.,d);
      vec3 rootPosition=(instanceMatrix*vec4(position,1.)).xyz;
      boughPoint=vec4(rootPosition*.79,1.-smoothstep(25.,47.,d));
      float size=close*(1.-smoothstep(88.,115.,d))*sqrt(pile);
      // Each closed section shrinks around its own point on a twig,
      // preserving contact at every intermediate snow setting.
      vec3 transformed=drift.xyz+(position-drift.xyz)*size;
    `,
        )
        .replace(
          "#include <project_vertex>",
          `
      #include <project_vertex>
      float reach=length(instanceMatrix[0].xyz);
      if(distance(cameraPosition.xz,base.xz)<reach*1.15+.55 &&
         cameraPosition.y<base.y+height+.45)gl_Position=vec4(2.,2.,2.,1.);
    `,
        );
  };
  return m;
}
