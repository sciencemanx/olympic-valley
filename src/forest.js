import * as T from "three";

// Crown, bark and branching are illustrative. Each instance retains its
// surveyed position and height on the rendered terrain. Unit tree coordinates run from ground to leader.
const turn = 2 * Math.PI;
function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}

// Four procedural arrangements of short shoots along a central branch.
// Shared by both near and middle-distance geometry.
function sprays() {
  const canvas = document.createElement("canvas");
  canvas.width = 1024;
  canvas.height = 576;
  const g = canvas.getContext("2d");
  const rand = sequence(357);
  g.lineCap = "round";
  function twig(x, y, dx, dy, width, brightness) {
    const tone = Math.floor(Math.min(255, brightness));
    g.strokeStyle = "rgb(" + tone + "," + tone + "," + tone + ")";
    g.lineWidth = width;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + dx, y + dy);
    g.stroke();
  }
  for (let i = 0; i < 4; i++) {
    const left = 256 * i;
    g.save();
    g.beginPath();
    g.rect(left + 3, 3, 250, 250);
    g.clip();
    twig(left + 3, 128, 245, 0, 4, 133);
    for (let j = 0; j < 42; j++) {
      const u = (j + 0.45) / 42;
      const x = left + 3 + 230 * u;
      const side = j % 2 === 0 ? -1 : 1;
      const w =
        side *
        (0.31 + 0.69 * rand()) *
        (0.56 + 0.44 * Math.sin(Math.PI * u)) *
        98 *
        (1 - 0.78 * u);
      const h = (21 + 51 * rand()) * (1 - 0.81 * u);
      const tone = 140 + 49 * u + rand() * 34;
      twig(x, 128, h, w, 3.5, tone);
      for (let k = 0; k < 22; k++) {
        const f = k / 23;
        const reach = (0.54 + 0.46 * rand()) * (1 - 0.45 * f);
        const vx = reach * (h * 0.41 + (k % 2 ? 1 : -1) * w * 0.32);
        const vy = reach * (w * 0.4 - (k % 2 ? 1 : -1) * h * 0.32);
        twig(
          x + f * h,
          128 + f * w,
          vx,
          vy,
          1.65 + 1.85 * rand(),
          tone + 30 * f + 24 * rand(),
        );
      }
    }
    twig(left + 221, 128, 27, 0, 6, 234);
    g.restore();
  }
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

// These are visual growth profiles, not a claim of species-level LiDAR labels.
// Crown lengths and branch geometry are fractions of tree height or radius.
const families = {
  fir: {
    label: "White fir",
    bark: 0x6e5d4c,
    width: 1.29,
    stem: 0.079,
    foot: 0.2,
    tiers: 17,
    whorl: 5,
    sag: 0.075,
    skirt: 0.132,
    rise: 0.102,
    hue: 0.325,
    radius: (t) => 0.055 + 0.93 * (1 - t) ** 0.93,
  },
  lodge: {
    label: "Lodgepole pine",
    bark: 0x604832,
    width: 0.92,
    stem: 0.068,
    foot: 0.38,
    tiers: 14,
    whorl: 4,
    sag: 0.029,
    skirt: 0.092,
    rise: 0.076,
    hue: 0.277,
    radius: (t) =>
      0.05 + 0.86 * (1 - t) ** 0.61 * (0.83 + 0.34 * Math.sin(t * Math.PI)),
  },
  ponderosa: {
    label: "Ponderosa pine",
    bark: 0x855235,
    width: 1.53,
    stem: 0.079,
    foot: 0.46,
    tiers: 11,
    whorl: 5,
    sag: 0.019,
    skirt: 0.115,
    rise: 0.052,
    hue: 0.247,
    radius: (t) =>
      0.073 + (1 - t) ** 0.44 * (0.63 + 0.47 * Math.sin(t * Math.PI)),
  },
  cedar: {
    label: "Incense cedar",
    bark: 0x6f4631,
    width: 1.055,
    stem: 0.091,
    foot: 0.14,
    tiers: 16,
    whorl: 5,
    sag: 0.116,
    skirt: 0.158,
    rise: 0.143,
    hue: 0.273,
    radius: (t) =>
      0.045 + 0.9 * (1 - t) ** 0.77 * (0.84 + 0.34 * Math.sin(t * Math.PI)),
  },
  hardwood: {
    label: "Deciduous grove",
    bark: 0xa5997e,
    width: 1.44,
    stem: 0.051,
    foot: 0.31,
    hue: 0.213,
  },
};

function species(x, z, base, height, rand, context) {
  // Seed loose groves in low terrain and favor lodgepole near the meadow.
  // Shorter broadleaf stands occur in pockets along the valley floor.
  const cool =
    Math.sin(0.021 * x + 0.014 * z) + Math.sin(0.039 * z - 0.006 * x);
  const moisture = context?.wet ?? 0;
  const shade = context?.shade ?? 0;
  const wet = (base < 115 || moisture > 0.29) && height < 23;
  const grove =
    0.5 +
    0.25 * (Math.sin(0.065 * x - 0.017 * z) + Math.sin(0.061 * z + 0.012 * x));
  if (wet && rand() < 0.038 + 0.48 * grove ** 3 + 0.29 * moisture)
    return families.hardwood;
  const meadow = x < 950 && z > -390 && z < 300 && base < 96;
  const draw = rand();
  if (draw < (meadow ? 0.49 : 0.205) - cool * 0.043 + 0.1 * moisture)
    return families.lodge;
  if (draw < (meadow ? 0.65 : 0.44) - cool * 0.091 - 0.055 * shade)
    return families.ponderosa;
  if (draw > 0.865 && height < 36) return families.cedar;
  return families.fir;
}

// Thin blankets settle along a branch ridge. Wider pillows have a second
// lobe over an adjoining spray. Their hollows expose the lower needles.
function snowPillows(branches, variant) {
  const rand = sequence(879 + variant * 477);
  const positions = [],
    anchors = [],
    normals = [],
    colors = [],
    index = [];
  for (const { a, y, tip, length, snow, skirt } of branches) {
    if (length < 0.211 || rand() > 0.234 + snow * 0.65) continue;
    const c = Math.cos(a),
      s = Math.sin(a);
    const start = 0.295 + 0.33 * rand(),
      side = (rand() - 0.5) * 0.11;
    const n = length > 0.45 && rand() < 0.39 ? 2 : 1;
    for (let lobe = 0; lobe < n; lobe++) {
      const u = lobe ? start + 0.23 : start;
      const offset = lobe ? side + (rand() < 0.5 ? -1 : 1) * 0.156 : side;
      const run = lobe ? 0.115 + 0.078 * rand() : 0.193 + 0.099 * rand();
      const span = lobe ? 0.081 + 0.051 * rand() : 0.135 + 0.083 * rand();
      const depth =
        Math.min(0.014, (0.018 + 0.007 * rand()) * length) * (lobe ? 0.83 : 1);
      const onset =
        0.15 + rand() * 0.33 - 0.28 * (snow - 0.52) + (lobe ? 0.033 : 0);
      // Map longitudinal and lateral distances to the same ridge and
      // sloping needle fans used in shape(). The center never floats.
      function point(u, v, h) {
        return [
          length * (c * u - s * v),
          y +
            (tip - y) * u -
            (length * skirt * (0.68 - 0.1 * u) * Math.abs(v)) / 0.58 +
            h,
          length * (s * u + c * v),
        ];
      }
      const base = point(u, offset, 0);
      const first = positions.length / 3;
      function vertex(p, dx, dz, up, tone) {
        positions.push(...p);
        anchors.push(...base, onset);
        normals.push(c * dx - s * dz, up, s * dx + c * dz);
        colors.push(0.82 * tone, 0.89 * tone, 0.965 * tone);
      }
      vertex(point(u, offset, depth), 0, 0, 7, 1);
      vertex(point(u, offset, -depth * 0.29), 0, 0, -6, 0.3);
      // Stagger two rings to round off the outline and lower the outside
      // lip over the needles. The central crest sits over the branch spine.
      const phase = rand() * 0.62;
      for (let j = 0; j < 6; j++) {
        const p = phase + (j * turn) / 6;
        const x = Math.cos(p),
          z = Math.sin(p),
          wobble = 0.82 + 0.33 * rand();
        const upper = point(
          u + run * x * 0.71,
          offset + span * z * 0.61,
          depth * (0.82 + 0.1 * rand()),
        );
        upper[1] = upper[1] * 0.6 + (base[1] + depth) * 0.4;
        vertex(upper, x * 0.53, z * 0.75, 6, 0.97 + 0.035 * rand());
        const px = Math.cos(p + 0.49),
          pz = Math.sin(p + 0.49);
        const edge = point(
          u + run * px * wobble,
          offset + span * pz * wobble,
          depth * 0.12,
        );
        vertex(edge, px * 0.85, pz, -0.5, 0.49 + 0.13 * rand());
        const next = first + 2 + 2 * ((j + 1) % 6),
          current = first + 2 + 2 * j;
        index.push(
          first,
          next,
          current,
          first + 1,
          current + 1,
          next + 1,
          current,
          next,
          current + 1,
          current + 1,
          next,
          next + 1,
        );
      }
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute("normal", new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(colors, 3));
  geo.setAttribute("drift", new T.Float32BufferAttribute(anchors, 4));
  geo.setIndex(index);
  return geo;
}

function snowMaterial(climate) {
  const m = new T.MeshLambertMaterial({ vertexColors: true });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.forestWeather = climate;
    shader.vertexShader =
      `
      uniform vec4 forestWeather;
      attribute vec4 drift;
    ` +
      shader.vertexShader
        .replace(
          "#include <begin_vertex>",
          `
      vec3 base=instanceMatrix[3].xyz;
      float height=instanceMatrix[1].y;
      float seed=fract(dot(base.xz,vec2(.1737,.2689)));
      float pack=forestWeather.w+.15*smoothstep(100.,560.,base.y)+.19*(seed-.5);
      float pile=smoothstep(drift.w-.13,drift.w+.52,pack)*smoothstep(.01,.24,forestWeather.w);
      float d=distance(cameraPosition,base+vec3(0.,height*.55,0.));
      float fade=1.-smoothstep(29.,43.,d);
      vec3 transformed=drift.xyz+(position-drift.xyz)*fade*sqrt(pile);
    `,
        )
        .replace(
          "#include <project_vertex>",
          `
      #include <project_vertex>
      float reach=length(instanceMatrix[0].xyz);
      if(distance(cameraPosition.xz,base.xz)<reach*1.15+.55 && cameraPosition.y<base.y+height+.45) gl_Position=vec4(2.,2.,2.,1.);
    `,
        );
  };
  return m;
}

function shape(family, variant, lod) {
  const deposits = [];
  const rand = sequence(10987 + variant * 671);
  const xyz = [],
    rgb = [],
    uv = [],
    normals = [],
    parts = [];
  const v = (angle, r, y) => [Math.cos(angle) * r, y, Math.sin(angle) * r];
  const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
  const white = [0.5, 0.9375];
  const atlas = (u, h, i) => [(u + i) / 4, h * (256 / 576)];
  const bark = new T.Color(family.bark);
  const leafy = family === families.hardwood;
  const foot = family.foot + (rand() - 0.5) * 0.078;
  let bareCount = null;

  // Surface type and needle exposure drive the foliage and snow shader.
  function point(p, texture, b, normal, exposure, wood = false) {
    xyz.push(...p);
    uv.push(...texture);
    if (wood) rgb.push(b * bark.r, b * bark.g, b * bark.b);
    else rgb.push(b, b, b);
    normals.push(...normal);
    parts.push(wood ? 0 : leafy ? 2 : 1, exposure);
  }
  function limb(p, q, r1, r2, sides, sky) {
    for (let j = 0; j < sides; j++) {
      const a = (j * turn) / sides,
        b = ((j + 1) * turn) / sides;
      const shade = 0.76 + 0.14 * Math.sin(a * 3 + 0.5);
      const corners = [
        [add(p, v(a, r1, 0)), a, shade],
        [add(q, v(a, r2, 0)), a, 0.84],
        [add(q, v(b, r2, 0)), b, 0.91],
        [add(p, v(b, r1, 0)), b, shade + 0.13],
      ];
      for (const k of [0, 1, 2, 0, 2, 3]) {
        const [pos, angle, l] = corners[k];
        point(pos, white, l, v(angle, 1, 1), sky, true);
      }
    }
  }
  const root = [0, -0.055, 0];
  limb(
    root,
    [0, leafy ? 1 : 0.955, 0],
    family.stem,
    leafy ? 0.006 : 0.016,
    [8, 4][lod],
    0,
  );

  if (leafy) {
    // Real bare stems and forking limbs stay in the winter draw range.
    const buds = [];
    const n = [9, 5][lod];
    for (let j = 0; j < n; j++) {
      const t = j / n,
        a = 2.39996 * j + rand() * 0.45;
      const h = foot + t * (0.77 - foot);
      const spread = (0.69 + 0.17 * rand()) * (1 - 0.56 * t);
      const joint = v(a, spread * 0.54, h + 0.112);
      const end = v(a + 0.13, spread, h + 0.19 + 0.023 * rand());
      const start = [0, h, 0];
      if (lod === 0) {
        limb(start, joint, 0.028, 0.018, 4, 0.08);
        limb(joint, end, 0.018, 0.006, 3, 0.09);
        for (const sign of [-1, 1]) {
          const fork = add(
            joint,
            v(a + sign * 1.02, 0.43 * (1 - 0.35 * t), 0.11 + 0.035 * rand()),
          );
          limb(joint, fork, 0.017, 0.006, 3, 0.13);
          buds.push([fork, 0.34 + 0.12 * rand(), 0.093 + 0.033 * rand()]);
        }
      } else limb(start, end, 0.029, 0.009, 3, 0.09);
      buds.push([end, 0.46 + 0.13 * rand(), 0.137 + 0.025 * rand()]);
    }
    bareCount = xyz.length / 3;
    // Crown pods are faceted upper and lower fans with a band of rounder
    // shoulders. Each is anchored at a terminal bud and clipped to the tip.
    function pod(center, radius, height, sides) {
      const angle = rand() * turn;
      const tile = Math.floor(rand() * 4);
      center = [
        center[0],
        Math.min(
          center[1],
          1 - height - (center[0] === 0 ? 0 : 0.071 * rand()),
        ),
        center[2],
      ];
      function vertex(k, ring) {
        const a = angle + (turn * k) / sides;
        const y = [-1, -0.31, 0.4, 1][ring];
        const r =
          [0, 0.95, 0.84, 0][ring] *
          (0.92 + 0.18 * Math.sin((k % sides) * 5.6 + angle));
        const p = add(center, v(a, r * radius, y * height));
        p[1] = Math.min(1, p[1]);
        const leafUV = [
          (k / sides + tile) / 4,
          (256 + (1 - y) * 124 + 4) / 576,
        ];
        point(
          p,
          leafUV,
          [0.57, 0.8, 1.08, 1.19][ring],
          v(a, r, y * 5 + 3),
          [0.025, 0.12, 0.53, 0.78][ring],
        );
      }
      for (let j = 0; j < sides; j++) {
        const k = j + 1;
        vertex(j, 0);
        vertex(j, 1);
        vertex(k, 1);
        vertex(j, 1);
        vertex(j, 2);
        vertex(k, 2);
        vertex(k, 2);
        vertex(k, 1);
        vertex(j, 1);
        vertex(k, 2);
        vertex(j, 2);
        vertex(j, 3);
      }
    }
    for (const [p, r, h] of buds)
      pod(p, lod === 0 ? r : r * 1.14, h, lod === 0 ? 5 : 3);
    pod([0, 0.797, 0], 0.64, 0.203, 6);
  } else {
    const { tiers, whorl, sag, skirt, rise, radius } = family;
    // Staggered whorls share a leader. Paired wings arch down on either
    // side of a branch spine, leaving lower boughs shaded under upper ones.
    const levels = tiers;
    for (let i = 0; i < levels; i++) {
      const t = i / (levels - 1);
      const h = foot + t * (0.987 - foot);
      const count = whorl;
      const angle = 2.39996 * i + rand() * 1.3;
      for (let j = 0; j < count; j++) {
        const a = angle + (turn * j) / count + 0.33 * rand(),
          b = a + Math.PI / 2;
        const y = h + (0.5 - rand()) * 0.081 * (1 - t);
        const length = radius(t) * (0.61 + 0.63 * rand());
        const tip = Math.min(1, y + length * (rise * t - sag + 0.038 * rand()));
        const root = [0, y, 0],
          end = v(a, length, tip);
        const dim = 0.84 + 0.48 * t + 0.19 * rand();
        const tile = (j + i + variant) % 4;
        const snow = 0.35 + 0.22 * t + 0.32 * rand();
        if (lod === 1) {
          // The same spine and printed spray as the near tier. A diagonal
          // through its ridge folds a single sheet into a sloping branch.
          const p = [
            add(root, v(b, length * 0.54, -length * skirt * 0.84)),
            add(end, v(b, length * 0.5, length * 0.016)),
            add(end, v(b, -length * 0.54, -length * skirt * 0.78)),
            add(root, v(b, -length * 0.57, length * 0.016)),
          ];
          const tex = [
            atlas(0, 0.01, tile),
            atlas(1, 0.01, tile),
            atlas(1, 0.99, tile),
            atlas(0, 0.99, tile),
          ];
          for (const k of [0, 1, 2, 0, 2, 3])
            point(
              p[k],
              tex[k],
              dim * [0.55, 1.21, 1.16, 0.73][k],
              v(a, 1, k === 0 || k === 2 ? 4 : 7),
              snow * [0.1, 1, 0.38, 0.69][k],
            );
          continue;
        }
        deposits.push({ a, y, tip, length, snow, skirt });
        for (const sign of [-1, 1]) {
          const wing = (p, drop) =>
            add(p, v(b, sign * length * 0.58, -length * drop));
          const shade = v(a + sign * 0.52, 1, 4.6),
            up = v(a, 1, 8);
          const edge = sign === 1 ? 0.993 : 0.007;
          const points = [
            root,
            end,
            wing(end, skirt * 0.58),
            wing(root, skirt * 0.68),
          ];
          const tex = [
            atlas(0, 0.5, tile),
            atlas(1, 0.5, tile),
            atlas(1, edge, tile),
            atlas(0, edge, tile),
          ];
          const e = [snow * 0.53, snow, snow * 0.43, snow * 0.08];
          const sh = [dim * 0.63, dim * 1.31, dim * 1.22, dim * 0.88];
          for (const k of [0, 1, 2, 0, 2, 3])
            point(points[k], tex[k], sh[k], k < 2 ? up : shade, e[k]);
        }
      }
    }
    // An inner skirt under the main branches shades the heart of the crown.
    function crown(t, tip, width, count, phase) {
      const branches = Array.from({ length: count }, (_, i) =>
        v(
          ((i + phase) * turn) / count,
          width * radius(t) * (0.91 + 0.22 * rand()),
          foot + t * (1 - foot) + 0.039 * rand(),
        ),
      );
      for (let i = 0; i < count; i++) {
        for (const k of [(i + 1) % count, i]) {
          point(
            branches[k],
            white,
            0.61 + 0.29 * t,
            v(((k + phase) * turn) / count, 1, 3),
            0.035 + 0.13 * t,
          );
        }
        point(
          [0, tip, 0],
          white,
          1.16,
          v(((i + phase) * turn) / count, 1, 9),
          0.42,
        );
      }
    }
    for (let i = 0; i < 4; i++) {
      const tip = i === 3 ? 1 : foot + (1 - foot) * (i * 0.25 + 0.41);
      crown(i * 0.25, tip, 0.21, 4, i * 0.41);
    }
  }
  const geo = new T.BufferGeometry();
  for (const [key, data, d] of [
    ["position", xyz, 3],
    ["color", rgb, 3],
    ["normal", normals, 3],
    ["uv", uv, 2],
    ["treePart", parts, 2],
  ])
    geo.setAttribute(key, new T.Float32BufferAttribute(data, d));
  geo.userData.bareCount = bareCount;
  if (deposits.length) geo.userData.pillows = snowPillows(deposits, variant);
  geo.computeBoundingSphere();
  return geo;
}

function material(climate, texture) {
  const m = new T.MeshLambertMaterial({
    map: texture,
    alphaTest: texture ? 0.355 : 0,
    vertexColors: true,
    side: T.DoubleSide,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.forestWeather = climate;
    shader.vertexShader =
      `uniform vec4 forestWeather;
      attribute vec2 treePart;
      varying vec2 frost;
    ` +
      shader.vertexShader
        .replace(
          "#include <project_vertex>",
          `
        #include <project_vertex>
        // Clear the near plane if the eye physically enters this crown.
        float reach=length(instanceMatrix[0].xyz);
        if(distance(cameraPosition.xz,base.xz)<reach*1.15+.55 && cameraPosition.y<base.y+instanceMatrix[1].y+.45) gl_Position=vec4(2.,2.,2.,1.);
      `,
        )
        .replace(
          "#include <color_vertex>",
          `
      #include <color_vertex>
      float spring=forestWeather.x, autumn=forestWeather.y, winter=forestWeather.z;
      float amount=forestWeather.w;
      vec3 base=instanceMatrix[3].xyz;
      float seed=fract(dot(base.xz, vec2(.1737,.2689)));
      float exposure=treePart.y;
      float focus=clamp(position.y+.12*seed,0.,1.);
      // Trunks and exposed branches keep their own bark colors year round.
      if(treePart.x < .5){
        vColor.rgb=color.rgb;
      } else if(treePart.x > 1.5) {
        vec3 tint=mix(vec3(.156,.31,.052),vec3(.296,.418,.089),seed);
        vColor.rgb=mix(vColor.rgb,tint*color.rgb,spring);
        vec3 russet=mix(vec3(.578,.119,.015),vec3(.872,.529,.033),smoothstep(.03,.97,seed));
        vColor.rgb=mix(vColor.rgb,russet*color.rgb,autumn);
      } else {
        vColor.rgb*=vec3(1.)+spring*vec3(.13,.24,.06)+autumn*vec3(.17,-.03,-.14)+winter*vec3(-.04,-.085,.028);
      }
      float localPack = amount + smoothstep(100.,560.,base.y)*.15 + .19*(seed-.5);
      float dCrown=distance(cameraPosition,base+vec3(0.,instanceMatrix[1].y*.55,0.));
      float relief=1.-smoothstep(29.,43.,dCrown);
      float powder=localPack*.61+exposure+.115*focus-.033*relief;
      frost=vec2(smoothstep(.73,1.12,powder)*smoothstep(.0,.22,amount)*smoothstep(0.,.39,exposure),focus);
    `,
        );
    shader.fragmentShader =
      "varying vec2 frost;\n" +
      shader.fragmentShader
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nnormal *= faceDirection;",
        )
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      vec3 ice=mix(vec3(.38,.48,.58),vec3(.82,.88,.931),frost.y);
      // Break frost at gaps in the sprays instead of whitening the full sheet.
      float cover=frost.x;
      if(cover>0. && vMapUv.y<.45) {
        vec2 u=vec2(fract(vMapUv.x*4.),vMapUv.y*2.25-.5);
        float p=(u.y+.044*sin(vMapUv.x*58.))*4.6;
        float seam=sin(vMapUv.x*80.-u.y*12.)*.145;
        float roll=1.-smoothstep(.55,.865,abs(p)+seam);
        float lobe=1.-smoothstep(.64,.93,abs(u.x-.59)*2.+seam);
        cover=smoothstep(.19,.92,frost.x+(.49*roll*lobe-.092)*smoothstep(.0,.29,frost.x));
      }
      diffuseColor.rgb=mix(diffuseColor.rgb,ice,cover);
    `,
        );
  };
  return m;
}

export function forestClimate(root, season, snow) {
  const { climate, deciduous } = root.userData;
  climate.value.set(
    Number(season === "spring"),
    Number(season === "autumn"),
    Number(season === "winter"),
    T.MathUtils.clamp(snow, 0, 1),
  );
  for (const batch of root.userData.batches)
    if (batch.caps)
      batch.caps.visible = climate.value.w > 0.01 && batch.caps.count > 0;
  // Trim the geometry itself so that the leafless trees also cast bare shadows.
  for (const geo of deciduous)
    geo.setDrawRange(
      0,
      season === "winter" ? geo.userData.bareCount : Infinity,
    );
}

// The same eye position selects a disjoint near mesh and distant point set.
// Bin by 48 m tile once, then touch only the tiles inside the mesh radius.
// A few metres of eye travel between refreshes amortizes streaming costs.
const tileSize = 48,
  meshRange = 163;
function tileId(x, z) {
  return x * 4096 + z;
}

export function forest(peaks, habitat) {
  const group = new T.Group();
  const climate = { value: new T.Vector4() };
  const leafy = material(climate, sprays());
  const snow = snowMaterial(climate);
  const batches = [],
    deciduous = [];
  const types = Object.values(families);
  const choices = types.map((family, index) => {
    function make(level, variant) {
      const geometry = shape(family, 3 * index + variant, level);
      if (family === families.hardwood) deciduous.push(geometry);
      const batch = { geometry, level, name: family.label, ids: [], close: [] };
      batches.push(batch);
      return batch;
    }
    return [
      make(0, 0),
      make(0, 1),
      make(0, 2),
      make(1, 0),
      make(1, 1),
      make(1, 2),
    ];
  });
  const n = peaks.length / 5;
  const centers = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const sizes = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const colors = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const turns = new Float32Array(n * 2);
  const cells = new Map();
  const c = new T.Color();
  for (let i = 0; i < n; i++) {
    const j = i * 5,
      x = peaks[j],
      y = peaks[j + 1],
      z = peaks[j + 2],
      height = peaks[j + 3];
    const seed =
      (Math.imul(x * 2, 73856093) ^ Math.imul(z * 2, 19349663)) & 0x7fffffff;
    const rand = sequence(seed || 1);
    const family = species(
      x,
      z,
      y,
      height,
      sequence(seed || 1),
      habitat?.(x, -z),
    );
    rand();
    rand();
    const radius = peaks[j + 4] * family.width * (0.87 + 0.32 * rand());
    turns[2 * i] = turn * rand();
    turns[2 * i + 1] = radius * (0.83 + 0.31 * rand());
    const broad = family === families.hardwood;
    c.setHSL(
      family.hue + 0.055 * (rand() - 0.5),
      (broad ? 0.3 : 0.148) + 0.126 * rand(),
      (broad ? 0.333 : 0.249) + 0.106 * rand(),
      T.SRGBColorSpace,
    );
    centers.setXYZ(i, x, y + height * 0.55, z);
    sizes.setXYZ(i, height, radius, types.indexOf(family));
    colors.setXYZ(i, c.r, c.g, c.b);
    const k = tileId(Math.floor(x / tileSize), Math.floor(z / tileSize));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  const anchor = new T.Vector3(0, -10000, 0);
  const far = distant(centers, sizes, colors, climate, anchor);
  group.userData = {
    climate,
    snow,
    deciduous,
    far,
    batches,
    anchor,
    cells,
    centers,
    sizes,
    peaks,
    turns,
    choices,
    leafy,
    colors,
  };
  group.add(far);
  return group;
}

function upload(group, batch) {
  const { turns, peaks, sizes, colors, leafy } = group.userData;
  const count = batch.close.length + batch.ids.length;
  let tree = batch.mesh;
  if (!count) {
    if (tree) tree.visible = false;
    return;
  }
  if (!tree || count > tree.instanceMatrix.count) {
    if (tree) {
      group.remove(tree);
      batch.caps?.dispose();
      tree.dispose();
    }
    const capacity = Math.max(16, T.MathUtils.ceilPowerOfTwo(count));
    tree = new T.InstancedMesh(batch.geometry, leafy, capacity);
    tree.name = batch.name;
    tree.userData.level = batch.level;
    tree.instanceMatrix.setUsage(T.DynamicDrawUsage);
    tree.instanceColor = new T.InstancedBufferAttribute(
      new Float32Array(3 * capacity),
      3,
    ).setUsage(T.DynamicDrawUsage);
    // All batches are limited to the neighbourhood of the eye. Their
    // changing contents don't need a new bounding volume every refresh.
    tree.frustumCulled = false;
    if (batch.geometry.userData.pillows) {
      // The closest trees occupy a contiguous prefix of the same transforms.
      // Their attached caps ride on that buffer and cost no matrix uploads.
      const caps = new T.InstancedMesh(
        batch.geometry.userData.pillows,
        group.userData.snow,
        0,
      );
      caps.name = "Bough snow";
      caps.frustumCulled = false;
      caps.instanceMatrix = tree.instanceMatrix;
      caps.receiveShadow = true;
      batch.caps = caps;
      tree.add(caps);
    }
    group.add(tree);
    batch.mesh = tree;
  }
  if (batch.caps) {
    batch.caps.count = batch.close.length;
    batch.caps.visible =
      batch.close.length > 0 && group.userData.climate.value.w > 0.01;
  }
  tree.count = count;
  tree.visible = true;
  const matrix = new T.Matrix4();
  for (let j = 0; j < count; j++) {
    const i =
      j < batch.close.length
        ? batch.close[j]
        : batch.ids[j - batch.close.length];
    const r = sizes.getY(i),
      width = turns[i * 2 + 1],
      angle = turns[i * 2];
    const c = Math.cos(angle),
      s = Math.sin(angle);
    matrix.set(
      r * c,
      0,
      width * s,
      peaks[5 * i],
      0,
      peaks[5 * i + 3],
      0,
      peaks[5 * i + 1],
      -r * s,
      0,
      width * c,
      peaks[5 * i + 2],
      0,
      0,
      0,
      1,
    );
    tree.setMatrixAt(j, matrix);
    tree.instanceColor.copyAt(j, colors, i);
  }
  tree.instanceMatrix.needsUpdate = true;
  tree.instanceColor.needsUpdate = true;
}

export function updateForest(trees, target, r, eye) {
  const state = trees.userData;
  const { anchor, cells, centers, sizes, choices, batches } = state;
  const view = eye ?? new T.Vector3(target.x, target.y + r * 0.83, target.z);
  const refresh = anchor.distanceToSquared(view) > 16;
  if (refresh) {
    anchor.copy(view);
    for (const b of batches) b.ids.length = b.close.length = 0;
    const minX = Math.floor((view.x - meshRange) / tileSize),
      maxX = Math.floor((view.x + meshRange) / tileSize);
    const minZ = Math.floor((view.z - meshRange) / tileSize),
      maxZ = Math.floor((view.z + meshRange) / tileSize);
    for (let x = minX; x <= maxX; x++)
      for (let z = minZ; z <= maxZ; z++) {
        const cell = cells.get(tileId(x, z));
        if (!cell) continue;
        for (const i of cell) {
          const east = centers.getX(i),
            south = centers.getZ(i);
          const d2 =
            (east - view.x) ** 2 +
            (centers.getY(i) - view.y) ** 2 +
            (south - view.z) ** 2;
          if (d2 >= meshRange ** 2) continue;
          const h = sizes.getX(i);
          const variant =
            Math.abs(
              29 * Math.floor(east / 192) + 37 * Math.floor(south / 192),
            ) % 3;
          const detail = d2 < (53 + 0.86 * h) ** 2 ? variant : 3 + variant;
          const batch = choices[sizes.getZ(i)][detail];
          // Extra four metres cover the maximum travel before the next refresh.
          (d2 < 47 ** 2 ? batch.close : batch.ids).push(i);
        }
      }
    for (const batch of batches) upload(trees, batch);
  }
  const shadows = r >= 190 ? 0 : r > 48 ? 2 : 1;
  if (!refresh && state.shadows === shadows) return;
  state.shadows = shadows;
  for (const { mesh, level } of batches)
    if (mesh?.visible) {
      mesh.castShadow = level < shadows;
      mesh.receiveShadow = shadows > 0;
    }
}

// Draw the growth profile in a small atlas once. Red stores relative canopy
// light, green stores retained snow, blue separates bark from vegetation.
function silhouettes() {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 256;
  const g = canvas.getContext("2d");
  const rand = sequence(79579);
  g.lineCap = "round";
  for (const [i, family] of Object.values(families).entries()) {
    g.save();
    g.translate(128 * i + 64, 0);
    function stroke(x, y, a, b, r, color) {
      g.lineWidth = r;
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(a, b);
      g.stroke();
    }
    stroke(0, 251, 0, 31, 5, "rgb(104,0,255)");
    if (family === families.hardwood) {
      for (let j = 0; j < 26; j++) {
        const y = 31 + 128 * rand(),
          x = (rand() - 0.5) * (47 + 0.36 * y);
        stroke(0, 190, x, y, 2, "rgb(119,30,255)");
        for (let q = 0; q < 12; q++) {
          const a = rand() * turn,
            l = 16 * rand();
          stroke(
            x + l * Math.cos(a),
            y + l * Math.sin(a),
            x,
            y,
            7 + rand() * 12,
            "rgb(" + (110 + rand() * 120) + ",115,0)",
          );
        }
      }
    } else {
      const { radius, tiers, foot, sag, rise, skirt, whorl } = family;
      for (let tier = 0; tier < tiers; tier++) {
        const t = tier / (tiers - 1);
        const phase = rand() * turn;
        for (let branch = 0; branch < whorl; branch++) {
          const a = phase + (branch * turn) / whorl + rand() * 0.4;
          const length = radius(t) * (29 + 28 * rand());
          const start =
            241 * (1 - foot) * (1 - t) + 6 + 20 * (0.5 - rand()) * (1 - t);
          const tip =
            start +
            length *
              (4.7 * (sag - t * rise) - 0.15 * rand() + 0.18 * Math.sin(a));
          const exposure = 0.22 + rand() * 0.45 + 0.25 * t;
          const brightness = 0.57 + 0.3 * t + 0.18 * rand();
          const dx = Math.cos(a) * length;
          for (let j = 0; j < 21; j++) {
            const u = (j + 0.3) / 21;
            const x = dx * u,
              y = start * (1 - u) + tip * u;
            const w =
              (0.18 + 0.33 * rand()) *
              length *
              (1 - 0.63 * u) *
              (j % 2 ? 1 : -1);
            const sideX = x + length * 0.15 * Math.cos(a) - Math.sin(a) * w;
            const sideY = y + skirt * Math.abs(w) * (2 + rand() * 3);
            const lum = brightness * (76 + 66 * u);
            stroke(
              x,
              y,
              sideX,
              sideY,
              Math.max(1.5, 4 - 2 * u),
              "rgb(" + lum + ",12,0)",
            );
            if (rand() < 0.72)
              stroke(
                x,
                y,
                sideX * 0.68 + x * 0.32,
                sideY * 0.54 + y * 0.46,
                2.8,
                "rgb(" + lum * 1.42 + "," + 250 * exposure + ",0)",
              );
          }
          stroke(
            0,
            start,
            dx,
            tip,
            1.45,
            "rgb(" + 168 * brightness + "," + 255 * exposure + ",0)",
          );
        }
      }
    }
    g.restore();
  }
  const texture = new T.CanvasTexture(canvas);
  texture.flipY = false;
  return texture;
}

// Far peaks stay in one static point buffer. Cull near trunks in the vertex
// shader without uploading per-tree flags as the camera moves.
function distant(centers, sizes, colors, climate, anchor) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", centers);
  geo.setAttribute("dimension", sizes);
  geo.setAttribute("color", colors);
  const pointScale = { value: 1 };
  const mtl = new T.ShaderMaterial({
    uniforms: {
      forestWeather: climate,
      pointScale,
      eye: { value: anchor },
      crowns: { value: silhouettes() },
    },
    vertexColors: true,
    vertexShader: `
    uniform float pointScale;
    uniform vec3 eye;
    uniform vec4 forestWeather;
    attribute vec3 dimension;
    varying vec4 shade;
    varying vec3 profile;
    void main(){
      vec4 q=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*q;
      vec3 delta=position-eye;
      if(dot(delta,delta)<${meshRange * meshRange}.||q.z>=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      float pitch=abs(viewMatrix[1].z);
      float span=max(2.*dimension.y,dimension.x*sqrt(max(0.,1.-pitch*pitch))*.90);
      gl_PointSize=max(1.,span*pointScale/-q.z);
      profile=vec3(min(.5,dimension.y/span*1.04),pitch,dimension.z);
      float fog=1.-exp(-.000000003844*q.z*q.z);
      vec3 foliage=color*vec3(.96,.94,1.);
      if(dimension.z>3.5){
        foliage=mix(foliage*.62,vec3(.48,.25,.041),forestWeather.y);
      }
      shade=vec4(foliage,fog);
    }`,
    fragmentShader: `
    uniform vec4 forestWeather;
    uniform sampler2D crowns;
    varying vec4 shade;
    varying vec3 profile;
    void main(){
      float y=gl_PointCoord.y;
      float x=(gl_PointCoord.x-.5)/profile.x;
      if(abs(x)>1.)discard;
      vec4 sampleTree=texture2D(crowns,vec2((.5*x+.5+profile.z)*.2,y));
      float overhead=smoothstep(.65,.99,profile.y);
      float disk=1.-smoothstep(.76,1.03,length(vec2(x,2.*y-1.)));
      if(mix(sampleTree.a,disk,overhead)<.28)discard;
      vec3 foliage = shade.rgb*mix(sampleTree.r*1.98,1.16,overhead);
      float retention=mix(sampleTree.g,.49,overhead);
      if(profile.z>3.5 && forestWeather.z>.5 && abs(x)>.19)discard;
      vec3 needles=mix(foliage,vec3(.12,.079,.045),sampleTree.b);
      float frost=smoothstep(.415,1.0,retention+.57*forestWeather.w)*smoothstep(0.,.32,forestWeather.w);
      vec3 snow=mix(vec3(.23,.31,.4),vec3(.66,.74,.80),retention);
      vec3 tone=mix(needles,snow,frost)*(.73+.46*(1.-y));
      gl_FragColor=vec4(mix(tone,vec3(.66,.73,.80),shade.w),1.);
      #include <colorspace_fragment>
    }`,
  });
  const mesh = new T.Points(geo, mtl);
  const screen = new T.Vector2();
  mesh.onBeforeRender = (renderer, scene, camera) => {
    pointScale.value =
      renderer.getDrawingBufferSize(screen).y *
      0.5 *
      camera.projectionMatrix.elements[5];
  };
  mesh.name = "Distant forest";
  mesh.frustumCulled = false;
  return mesh;
}
