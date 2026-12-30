import { barkGLSL, barkMap } from "./bark.js";
import { sprays } from "./sprays.js";
import { distantForest } from "./distantForest.js";
import { snowMaterial, boughDeposits } from "./boughSnow.js";
import * as T from "three";

// Crown, bark and branching are illustrative. Each instance retains its
// surveyed position and height on the rendered terrain. Unit tree coordinates run from ground to leader.
const turn = 2 * Math.PI;
function sequence(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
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
  const deposits = [],
    twigs = [];
  const rand = sequence(10987 + variant * 671);
  const lateral = sequence(2077 + variant * 67);
  const habit = sequence(3771 + variant * 17);
  const fringe = sequence(9776 + variant * 163);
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
    parts.push(wood ? (leafy ? -1 : 0) : leafy ? 2 : 1, exposure);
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
  limb(root, [0, leafy ? 1 : 0.992, 0], family.stem, 0.006, [8, 5, 3][lod], 0);

  if (leafy) {
    // Real bare stems and forking limbs stay in the winter draw range.
    const buds = [];
    const n = [9, 7, 7][lod];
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
      } else if (lod === 1) limb(start, end, 0.029, 0.009, 3, 0.09);
      else {
        // Tapered fork ribbons show a real winter branch network in plan.
        for (const sign of [-1, 1]) {
          const joint = add(start, v(a + sign * 0.9, 0.055, 0.048));
          const fork = add(end, v(a - sign * 1.57, 0.19, 0.016));
          for (const p of [start, joint, sign < 0 ? end : fork])
            point(p, white, 0.91, v(a + sign, 1, 2), 0, true);
        }
      }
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
    if (lod === 2) {
      buds.push([[0, 0.805, 0], 0.67, 0.195]);
      for (const [p, r, h] of buds) {
        const a = rand() * turn;
        const tile = Math.floor(rand() * 4);
        for (let i = 0; i < 4; i++) {
          for (const j of [i, i + 1, 4]) {
            const k = a + (j * turn) / 4,
              top = j === 4;
            const q = add(p, v(k, top ? 0 : r * 1.34, top ? h : -h * 0.88));
            q[1] = Math.min(q[1], 1);
            point(
              q,
              [
                (tile + 0.5 + (top ? 0 : 0.49 * Math.cos(k))) / 4,
                (382 + (top ? 0 : 121 * Math.sin(k))) / 576,
              ],
              top ? 1.18 : 0.79,
              v(k, 1, top ? 7 : 2),
              top ? 0.7 : 0.07,
            );
          }
        }
      }
    } else {
      for (const [p, r, h] of buds)
        pod(p, lod === 0 ? r : r * 1.14, h, lod === 0 ? 5 : 3);
      pod([0, 0.797, 0], 0.64, 0.203, 6);
    }
  } else {
    const { tiers, whorl, sag, skirt, rise, radius } = family;
    const pine = family === families.ponderosa || family === families.lodge;
    // Staggered whorls share a leader. Paired wings arch down on either
    // side of a branch spine, leaving lower boughs shaded under upper ones.
    function fans({ a, skirt, tile, width, length, snow }, root, end, dim) {
      const b = a + Math.PI / 2;
      for (const sign of [-1, 1]) {
        const wing = (p, drop) =>
          add(p, v(b, sign * width * length * 0.58, -length * drop));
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
        const length = radius(t) * (0.61 + 0.63 * rand()) * (1 + 0.46 * t ** 6);
        const tip = Math.min(1, y + length * (rise * t - sag + 0.038 * rand()));
        const root = [0, y, 0],
          end = v(a, length, tip);
        const dim = 0.84 + 0.48 * t + 0.19 * rand();
        const tile = (j + i + variant) % 4;
        const snow = 0.35 + 0.22 * t + 0.32 * rand();

        if (lod === 2) {
          // A sparse spiral of wider boughs keeps its volume under a
          // camera tilt. Keep the same seed and spine as the full whorl.
          if ((j + whorl * i + variant + 2 * i) % 5 > 1) continue;
          const breadth = 1.41;
          // The same spine and printed spray as the near tier. A diagonal
          // through its ridge folds a single sheet into a sloping branch.
          const p = [
            add(root, v(b, breadth * length * 0.54, -length * skirt * 0.84)),
            add(end, v(b, breadth * length * 0.5, length * 0.016)),
            add(end, v(b, -breadth * length * 0.54, -length * skirt * 0.78)),
            add(root, v(b, -breadth * length * 0.57, length * 0.016)),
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
        // Older pine limbs carry needles in separate terminal tufts.
        // Leave the darker, woody stem exposed toward the trunk.
        const gap =
          (pine ? 0.21 + 0.38 * habit() : 0.015 + 0.16 * habit()) *
          (1 - 0.8 * t);
        const start = v(a, length * gap, y + (tip - y) * gap);
        const branch = {
          a,
          y: start[1],
          x: start[0],
          z: start[2],
          primary: true,
          tip,
          length: length * (1 - gap),
          snow,
          skirt: skirt * (lod === 0 ? 0.68 : 1),
          tile,
          width: lod === 0 ? (pine ? 0.79 : 0.57) : 1.12,
        };
        if (length > 0.13) {
          const neck = v(
            a,
            length * 0.44,
            y + (tip - y) * 0.44 - length * 0.009,
          );
          const thickness = 0.005 + 0.011 * length;
          limb(root, neck, thickness, thickness * 0.7, 3, 0.05);
          limb(
            neck,
            v(a, length * 0.89, y + (tip - y) * 0.89),
            thickness * 0.7,
            0.002,
            3,
            0.05,
          );
        }
        deposits.push(branch);
        fans(branch, start, end, dim);
        if (lod === 0 && length > 0.105)
          for (let k = 0; k < 8; k++) {
            // A smaller spray has its own folded surface, inclination and
            // shelter. Keep these out of the primary bough random stream.
            const side = k % 2 ? 1 : -1;
            const u =
              gap + (1 - gap) * (0.21 * (k >> 1) + 0.05 + lateral() * 0.16);
            const start = v(a, length * u, y + (tip - y) * u);
            const direction = a + side * (0.52 + lateral() * 0.84 - 0.32 * u);
            const reach =
              length * (0.29 + 0.252 * lateral()) * (1.28 - 0.72 * u);
            const tipY = Math.min(
              1,
              start[1] - reach * skirt * (-0.15 + 1.37 * lateral()),
            );
            const end = add(start, v(direction, reach, tipY - start[1]));
            const twig = {
              a: direction,
              y: start[1],
              x: start[0],
              z: start[2],
              tip: tipY,
              length: reach,
              tile: (tile + k + 1) % 4,
              width: 1.05,
              snow: snow * (0.64 + 0.5 * lateral()),
              skirt: skirt * (0.81 + 0.51 * lateral()),
            };
            twigs.push(twig);
            fans(twig, start, end, dim * (0.72 + 0.36 * u));
            // Backlit against the sky, dangling needles are visible below
            // the ledge of snow. Give each tuft a different downward sweep.
            if (reach > 0.128) {
              const q = direction + (fringe() - 0.5) * 0.7;
              const tail = reach * (0.55 + 0.28 * fringe());
              const heel = add(
                start,
                v(direction, reach * 0.41, (tipY - start[1]) * 0.41),
              );
              const to = add(
                heel,
                v(q, tail, -tail * (0.105 + 0.16 * fringe())),
              );
              const cross = q + Math.PI * 0.5;
              const tuftTile = (k + variant) % 4;
              for (const h of [0, 1, 2, 0, 2, 3]) {
                const outer = h === 1 || h === 2;
                const side = h < 2 ? -1 : 1;
                point(
                  add(
                    outer ? to : heel,
                    v(cross, side * tail * 0.54, side * 0.047 * tail),
                  ),
                  atlas(+outer, 0.5 + side * 0.49, tuftTile),
                  dim * (outer ? 1.21 : 0.61),
                  v(q, 1, 3.8),
                  0.04,
                );
              }
            }
          }
      }
    }
    // Keep the leader visible between whorls. Opaque cones in this gap
    // left a green column when looking directly into the loaded crown.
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
  if (deposits.length) {
    deposits.push(...twigs);
    geo.userData.deposits = boughDeposits(deposits, variant, lod);
    geo.userData.branches = deposits;
    geo.userData.variant = variant;
  }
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
  const grain = barkMap();
  m.onBeforeCompile = (shader) => {
    shader.uniforms.barkMap = { value: grain };
    shader.uniforms.forestWeather = climate;
    shader.vertexShader =
      `uniform vec4 forestWeather;
      attribute vec2 treePart;
      varying vec4 frost, localWood;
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
      localWood=vec4(position*vec3(length(instanceMatrix[0].xyz),instanceMatrix[1].y,length(instanceMatrix[2].xyz)),seed-treePart.x);
      float focus=clamp(position.y+.12*seed,0.,1.);
      // Trunks and exposed branches keep their own bark colors year round.
      if(treePart.x < .5){
        vColor.rgb=color.rgb*(treePart.x<-.5?vec3(.83):vec3(.57,.66,.74));
      } else if(treePart.x > 1.5) {
        vec3 tint=mix(vec3(.156,.31,.052),vec3(.296,.418,.089),seed);
        vColor.rgb=mix(vColor.rgb,tint*color.rgb,spring);
        vec3 russet=mix(vec3(.578,.119,.015),vec3(.872,.529,.033),smoothstep(.03,.97,seed));
        vColor.rgb=mix(vColor.rgb,russet*color.rgb,autumn);
      } else {
        vColor.rgb*=vec3(1.)+spring*vec3(.13,.24,.06)+autumn*vec3(.17,-.03,-.14)+winter*vec3(-.21,-.24,-.13);
      }
      float localPack = amount + smoothstep(100.,560.,base.y)*.15 + .19*(seed-.5);
      float dCrown=distance(cameraPosition,base+vec3(0.,instanceMatrix[1].y*.55,0.));
      float bed=smoothstep(.02,.22,amount);
      float shelter=smoothstep(.08,.45,exposure);
      float powder=localPack*.75+exposure+.14*focus;
      frost=vec4(smoothstep(.61,1.13,powder)*shelter*bed,focus,
                 dCrown,bed*clamp(localPack,0.,1.));
    `,
        );
    shader.fragmentShader =
      barkGLSL +
      "varying vec4 frost, localWood;\n" +
      shader.fragmentShader
        .replace(
          "#include <normal_fragment_begin>",
          "#include <normal_fragment_begin>\nnormal *= faceDirection;",
        )
        .replace(
          "#include <color_fragment>",
          `
      #include <color_fragment>
      if(localWood.w>=0. && frost.z<90.){
        diffuseColor.rgb=barkColor(diffuseColor.rgb,localWood.xyz,fract(localWood.w),frost.z,step(1.,localWood.w));
      }
      // A little scattered rime between the solid laps. As their relief
      // tapers away, retain bright, rolled bands along the same branch axes.
      if(frost.x>.001 && vMapUv.y<.45) {
        vec2 u=vec2(fract(vMapUv.x*4.),vMapUv.y*2.25-.5);
        float seam=sin(vMapUv.x*89.-u.y*12.)*.11;
        float lateral=abs(u.y+.033*sin(vMapUv.x*53.));
        float crossSection=lateral*4.25+seam;
        float tip=abs(u.x-.54)*2.;
        float ridge=1.-smoothstep(.23,.91,crossSection+.42*tip*tip);
        float fill=smoothstep(.08,.62,frost.x+(.37*ridge-.115)*frost.w);
        float tips=smoothstep(.48,.83,sampledDiffuseColor.r+.23*seam+frost.x*.31);
        float loading=mix((.015+.14*tips)*frost.w,.94,smoothstep(64.,115.,frost.z));
        float highlight=smoothstep(.2,.95,ridge+.27*frost.y);
        vec3 ice=mix(vec3(.235,.306,.375),vec3(.76,.836,.91),highlight);
        float weight=loading*fill*(.60+.4*ridge);
        diffuseColor.rgb=mix(diffuseColor.rgb,ice,weight);
      }
    `,
        );
  };
  return m;
}

// Share the branch buffers between the two nearest tiers. Allocate
// the rounded mesh once, only for variants actually seen in the snow.
function showCaps(batch, amount) {
  const caps = batch.caps;
  if (!caps) return;
  caps.visible = amount > 0.01 && caps.count > 0;
  if (caps.visible && batch.rounded) {
    batch.soft ??= boughDeposits(
      batch.geometry.userData.branches,
      batch.geometry.userData.variant,
      -1,
    );
    caps.geometry = batch.soft;
  }
}

export function forestClimate(root, season, snow) {
  const { climate, deciduous } = root.userData;
  climate.value.set(
    Number(season === "spring"),
    Number(season === "autumn"),
    Number(season === "winter"),
    T.MathUtils.clamp(snow, 0, 1),
  );
  for (const batch of root.userData.batches) showCaps(batch, climate.value.w);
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
const range = { min: 292, max: 515, base: 218, factor: 8 };
const tileSize = 48,
  meshRange = range.max;
// Stagger transitions by height. Taller crowns stay dimensional longer.
export const crownRange = (h) =>
  Math.min(meshRange, Math.max(range.min, range.base + range.factor * h));
function tileId(x, z) {
  return x * 4096 + z;
}

export function forest(peaks, habitat) {
  const group = new T.Group();
  const climate = { value: new T.Vector4() };
  const leafy = material(climate, sprays());
  const snow = snowMaterial(climate, leafy.map);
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
    const levels = [0, 1, 2].map((level) =>
      [0, 1, 2].map((v) => make(level, v)),
    );
    if (family !== families.hardwood)
      levels.push(
        levels[0].map((near) => {
          const rounded = { ...near, rounded: true, ids: [], close: [] };
          batches.push(rounded);
          return rounded;
        }),
      );
    return levels;
  });
  const n = peaks.length / 5;
  const centers = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const sizes = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const colors = new T.BufferAttribute(new Float32Array(n * 3), 3);
  const turns = new Float32Array(n * 2);
  const variants = new Uint8Array(n);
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
    variants[i] = Math.floor(rand() * 3);
    centers.setXYZ(i, x, y + height * 0.55, z);
    sizes.setXYZ(i, height, radius, types.indexOf(family));
    colors.setXYZ(i, c.r, c.g, c.b);
    const k = tileId(Math.floor(x / tileSize), Math.floor(z / tileSize));
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(i);
  }
  const anchor = new T.Vector3(0, -10000, 0);
  const far = distantForest(
    centers,
    sizes,
    colors,
    climate,
    anchor,
    types,
    range,
  );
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
    variants,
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
    if (batch.caps) {
      batch.caps.visible = false;
      batch.caps.count = 0;
    }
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
    if (batch.geometry.userData.deposits) {
      // The closest trees occupy a contiguous prefix of the same transforms.
      // Their attached caps ride on that buffer and cost no matrix uploads.
      const caps = new T.InstancedMesh(
        batch.geometry.userData.deposits,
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
    showCaps(batch, group.userData.climate.value.w);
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

export function updateForest(trees, target, r, eye, camera) {
  const state = trees.userData;
  const { anchor, cells, centers, sizes, choices, batches } = state;
  const view = eye ?? new T.Vector3(target.x, target.y + r * 0.83, target.z);
  // Keep potential shadow casters around the camera, but upload snow
  // only for the visible sector. Pad by the motion allowed between updates.
  const shadows = r >= 190 ? 0 : r > 48 ? 2 : 1;
  const turned =
    camera &&
    (!state.facing ||
      state.facing.angleTo(camera.quaternion) > 0.062 ||
      state.shadows !== shadows ||
      state.aspect !== camera.aspect ||
      state.offset !== camera.projectionMatrix.elements[8]);
  const refresh =
    anchor.distanceToSquared(view) > 16 ||
    turned ||
    !!camera !== !!state.facing;
  if (refresh) {
    anchor.copy(view);
    let frustum, bound;
    if (camera) {
      state.facing = camera.quaternion.clone();
      state.aspect = camera.aspect;
      state.offset = camera.projectionMatrix.elements[8];
      const projection = camera.projectionMatrix.clone();
      for (const i of [0, 5, 8, 9]) projection.elements[i] *= 0.81;
      frustum = new T.Frustum().setFromProjectionMatrix(
        projection.multiply(camera.matrixWorldInverse),
      );
      bound = new T.Sphere();
    } else state.facing = null;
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
          if (d2 >= crownRange(h) ** 2) continue;
          const variants = choices[sizes.getZ(i)];
          const level =
            d2 < 38 ** 2 && variants[3]
              ? 3
              : d2 < (53 + 0.86 * h) ** 2
                ? 0
                : d2 < (126 + 1.56 * h) ** 2
                  ? 1
                  : 2;
          const batch = variants[level][state.variants[i]];
          // Extra four metres cover the maximum travel before the next refresh.
          let nearby = d2 < 119 ** 2;
          // Do not submit whole offscreen crowns if they cannot cast
          // into the current shadow map. The far pass uses the same eye.
          const casts = batch.level < shadows;
          if (frustum && (nearby || !casts)) {
            bound.center.set(east, centers.getY(i), south);
            bound.radius =
              Math.sqrt((h * 0.61) ** 2 + (2.15 * sizes.getY(i)) ** 2) + 4.5;
            if (!frustum.intersectsSphere(bound)) {
              if (!casts) continue;
              nearby = false;
            }
          }
          (nearby ? batch.close : batch.ids).push(i);
        }
      }
    for (const batch of batches) upload(trees, batch);
  }
  if (!refresh && state.shadows === shadows) return;
  state.shadows = shadows;
  for (const { mesh, level } of batches)
    if (mesh?.visible) {
      mesh.castShadow = level < shadows;
      mesh.receiveShadow = shadows > 0;
    }
}
