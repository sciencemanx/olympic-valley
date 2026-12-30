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

function shape(family, variant, lod) {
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
    [8, 5, 3, 3][lod],
    0,
  );

  if (leafy) {
    // Real bare stems and forking limbs stay in the winter draw range.
    const buds = [];
    const n = [9, 7, 4, 2][lod];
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
    if (lod === 3) pod([0, 0.66, 0], 1.08, 0.34, 5);
    else if (lod === 2) {
      for (const [p, r, h] of buds) pod(p, r * 1.24, h * 1.27, 3);
      pod([0, 0.78, 0], 0.77, 0.22, 4);
    } else {
      for (const [p, r, h] of buds) pod(p, r, h, lod === 0 ? 5 : 4);
      pod([0, 0.797, 0], 0.64, 0.203, 6);
    }
  } else {
    const { tiers, whorl, sag, skirt, rise, radius } = family;
    if (lod < 3) {
      // Staggered whorls share a leader. Paired wings arch down on either
      // side of a branch spine, leaving lower boughs shaded under upper ones.
      const levels = [tiers, Math.ceil(tiers * 0.69), Math.ceil(tiers * 0.45)][
        lod
      ];
      for (let i = 0; i < levels; i++) {
        const t = i / (levels - 1);
        const h = foot + t * (0.987 - foot);
        const count = [whorl, 3, 2][lod];
        const angle = 2.39996 * i + rand() * 1.3;
        for (let j = 0; j < count; j++) {
          const a = angle + (turn * j) / count + 0.33 * rand(),
            b = a + Math.PI / 2;
          const y = h + (0.5 - rand()) * 0.081 * (1 - t);
          const length = radius(t) * (0.61 + 0.63 * rand());
          const tip = Math.min(
            1,
            y + length * (rise * t - sag + 0.038 * rand()),
          );
          const root = [0, y, 0],
            end = v(a, length, tip);
          const dim = 0.84 + 0.48 * t + 0.19 * rand();
          const tile = (j + i + variant) % 4;
          const snow = 0.35 + 0.22 * t + 0.32 * rand();
          if (lod === 2) {
            // A tilted spray around the same whorl axis. Two triangles keep
            // branch tips visible in the middle distance, even in profile.
            const p = [
              add(root, v(b, length * 0.55, length * 0.038)),
              add(end, v(b, length * 0.55, length * 0.038)),
              add(end, v(b, -length * 0.6, -length * 0.119)),
              add(root, v(b, -length * 0.6, -length * 0.119)),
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
                dim * [0.72, 1.24, 1.17, 0.73][k],
                v(a, 1, 6),
                k < 2 ? snow : 0.17,
              );
            continue;
          }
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
    }
    // Each family retains its crown envelope at district scale.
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
    // Overlapping, offset skirts break up the outer profile. Keep the
    // narrow internal masses on the two higher-detail branch tiers.
    if (lod < 2) {
      for (let i = 0; i < 4; i++) {
        const tip = i === 3 ? 1 : foot + (1 - foot) * (i * 0.25 + 0.41);
        crown(i * 0.25, tip, lod === 0 ? 0.21 : 0.39, 4, i * 0.41);
      }
    } else {
      const tiers = lod === 2 ? 4 : 5;
      for (let i = 0; i < tiers; i++) {
        const t = i / tiers;
        const tip =
          i === tiers - 1 ? 1 : foot + (1 - foot) * (t + 1.82 / tiers);
        crown(t, tip, lod === 2 ? 0.54 : 1.02, lod === 2 ? 4 : 3, 0.38 * i);
      }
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
      float powder=localPack*.61+exposure+.115*focus;
      frost=vec2(smoothstep(.76,1.20,powder)*smoothstep(.0,.22,amount)*smoothstep(0.,.39,exposure),focus);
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
      diffuseColor.rgb=mix(diffuseColor.rgb,ice,frost.x);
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
  // Trim the geometry itself so that the leafless trees also cast bare shadows.
  for (const geo of deciduous)
    geo.setDrawRange(
      0,
      season === "winter" ? geo.userData.bareCount : Infinity,
    );
}

export function forest(peaks, habitat) {
  const group = new T.Group();
  const variants = new Map();
  const deciduous = [];
  for (const [i, family] of Object.values(families).entries()) {
    const shapes = Array.from({ length: 3 }, (_, v) =>
      [0, 1, 2, 3].map((level) => shape(family, v + i * 3, level)),
    );
    variants.set(family, shapes);
    if (family === families.hardwood) deciduous.push(...shapes.flat());
  }
  const climate = { value: new T.Vector4(0, 0, 0, 0) };
  group.userData = { climate, deciduous };
  const leafy = material(climate, sprays()),
    solid = material(climate, null);
  const cells = new Map();
  for (let j = 0; j < peaks.length; j += 5) {
    const x = peaks[j],
      y = peaks[j + 1],
      z = peaks[j + 2],
      height = peaks[j + 3];
    // Seed by local half-metre coordinates, independent of input order.
    const seed =
      (Math.imul(x * 2, 73856093) ^ Math.imul(z * 2, 19349663)) & 0x7fffffff;
    const rand = sequence(seed || 1);
    const family = species(x, z, y, height, rand, habitat?.(x, -z));
    const cx = Math.floor(x / 192),
      cz = Math.floor(z / 192);
    const id = family.label + "/" + cx + "/" + cz;
    if (!cells.has(id)) {
      const index = Math.abs(29 * cx + 37 * cz) % 3;
      cells.set(id, { family, lod: variants.get(family)[index], ids: [] });
    }
    cells.get(id).ids.push([j, seed || 1]);
  }
  const a = new T.Object3D(),
    c = new T.Color();
  for (const { family, lod, ids } of cells.values()) {
    const tree = new T.InstancedMesh(lod[0], leafy, ids.length);
    tree.name = family.label;
    ids.forEach(([j, seed], i) => {
      const rand = sequence(seed);
      rand();
      rand();
      const r = peaks[j + 4] * family.width * (0.87 + 0.32 * rand());
      a.position.fromArray(peaks, j);
      a.rotation.y = turn * rand();
      a.scale.set(r, peaks[j + 3], r * (0.83 + 0.31 * rand()));
      a.updateMatrix();
      tree.setMatrixAt(i, a.matrix);
      const broad = family === families.hardwood;
      tree.setColorAt(
        i,
        c.setHSL(
          family.hue + 0.055 * (rand() - 0.5),
          (broad ? 0.3 : 0.148) + 0.126 * rand(),
          (broad ? 0.333 : 0.249) + 0.106 * rand(),
          T.SRGBColorSpace,
        ),
      );
    });
    tree.computeBoundingBox();
    tree.boundingSphere = tree.boundingBox.getBoundingSphere(new T.Sphere());
    tree.userData = { lod, leafy, solid };
    group.add(tree);
  }
  const far = distant(peaks, climate, group.children);
  group.userData.far = far;
  group.add(far);
  return group;
}

const detailDistances = [120, 395, 820];
export function updateForest(trees, target, r, eye) {
  const far = trees.userData.far;
  const flags = far.geometry.attributes.activeCrown;
  let changed = false;
  for (const tree of trees.children) {
    if (tree === far) continue;
    const d = tree.boundingBox.distanceToPoint(target);
    const visible = tree.boundingBox.distanceToPoint(eye ?? target) < 1100;
    if (visible !== tree.visible) {
      const start = tree.userData.offset;
      flags.array.fill(visible ? 0 : 1, start, start + tree.count);
      changed = true;
      tree.visible = visible;
    }
    if (!visible) continue;
    // The distance to the eye keeps nearby trees detailed when orbiting
    // above a distant point. Hysteresis prevents repeated swaps at a boundary.
    const distance = eye
      ? tree.boundingBox.distanceToPoint(eye)
      : Math.max(d, r * 0.83);
    const limits = detailDistances;
    const last = tree.userData.level;
    let level = 0;
    while (level < 3 && distance > limits[level] * (last === level ? 1.06 : 1))
      level++;
    tree.userData.level = level;
    const { lod, leafy, solid } = tree.userData;
    tree.geometry = lod[level];
    tree.material = level === 3 ? solid : leafy;
    tree.castShadow = tree.receiveShadow = r < 190 && d < 65;
  }
  if (changed) flags.needsUpdate = true;
}

// Beyond the branch meshes, one screen-aligned crown per measured peak.
// The active flag follows the same cell as the detailed mesh so the two
// representations can never double up, even on an oblique flight.
function distant(peaks, climate, cells) {
  const count = peaks.length / 5;
  const geo = new T.BufferGeometry();
  const locations = new Float32Array(count * 3),
    size = new Float32Array(count * 2);
  const tint = new Float32Array(count * 3);
  const flags = new T.BufferAttribute(new Uint8Array(count), 1);
  let offset = 0;
  const m = new T.Matrix4();
  for (const tree of cells) {
    tree.userData.offset = offset;
    for (let i = 0; i < tree.count; i++, offset++) {
      tree.getMatrixAt(i, m);
      const e = m.elements;
      locations.set([e[12], e[13] + e[5] * 0.55, e[14]], offset * 3);
      size.set([e[5], Math.hypot(e[0], e[2])], offset * 2);
      tint.set(tree.instanceColor.array.subarray(3 * i, 3 * i + 3), offset * 3);
    }
  }
  geo.setAttribute("position", new T.BufferAttribute(locations, 3));
  geo.setAttribute("dimension", new T.BufferAttribute(size, 2));
  geo.setAttribute("color", new T.BufferAttribute(tint, 3));
  geo.setAttribute("activeCrown", flags);
  const pointScale = { value: 1 };
  const mtl = new T.ShaderMaterial({
    uniforms: { forestWeather: climate, pointScale },
    vertexColors: true,
    vertexShader: `
    uniform float pointScale;
    uniform vec4 forestWeather;
    attribute vec2 dimension;
    attribute float activeCrown;
    varying vec3 shade;
    varying vec2 profile;
    void main(){
      vec4 q=modelViewMatrix*vec4(position,1.);
      gl_Position=projectionMatrix*q;
      if(activeCrown<.5||q.z>=0.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=1.;return;}
      float pitch=abs(viewMatrix[1].z);
      float span=max(2.*dimension.y,dimension.x*sqrt(max(0.,1.-pitch*pitch))*.83);
      gl_PointSize=max(1.,span*pointScale/-q.z);
      profile=vec2(min(.5,dimension.y/span*1.23),pitch);
      float fog=1.-exp(-.000000003844*q.z*q.z);
      vec3 foliage=mix(color*1.24,vec3(.42,.52,.61),forestWeather.w*.75);
      shade=mix(foliage,vec3(.66,.73,.80),fog);
    }`,
    fragmentShader: `
    varying vec3 shade;
    varying vec2 profile;
    void main(){
      float y=gl_PointCoord.y,x=abs(gl_PointCoord.x-.5);
      float width=mix(.09+.94*pow(y,.72),sqrt(max(0.,1.-pow(abs(y*2.-1.),2.))),profile.y);
      if(x>width*profile.x)discard;
      gl_FragColor=vec4(shade*(1.20-.57*y+.14*gl_PointCoord.x),1.);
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
