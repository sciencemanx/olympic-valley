import * as T from "three";

// One bent ribbon, five fine blades. Upright normals stand in for the
// canopy that transmits light through the leaves. Root occlusion, varied
// tip brightness and two-sided lighting keep thin blades readable.
function tuft() {
  const position = [],
    color = [],
    normal = [];
  function vertex(angle, root, width, lean, h, light) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    position.push(
      c * (root + lean) - s * width,
      h,
      s * (root + lean) + c * width,
    );
    normal.push(0.28 * c, 0.96, 0.28 * s);
    color.push(light * 0.24, light * 0.35, light * 0.078);
  }
  for (let i = 0; i < 6; i++) {
    const a = 2.4 * i,
      root = 0.018 + 0.013 * i,
      height = 0.213 + 0.08 * Math.cos(3.7 * i);
    const anchor = (side) => vertex(a, root, 0.013 * side, 0, -0.019, 0.23);
    const tip = () =>
      vertex(
        a,
        root,
        0,
        0.057 + 0.02 * Math.sin(i),
        height,
        1.25 + 0.46 * Math.sin(i),
      );
    if (!i) {
      const bend = (side) =>
        vertex(a, root, 0.008 * side, 0.014, height * 0.67, 0.91);
      anchor(-1);
      anchor(1);
      bend(1);
      anchor(-1);
      bend(1);
      bend(-1);
      bend(-1);
      bend(1);
      tip();
    } else {
      anchor(-1);
      anchor(1);
      tip();
    }
  }
  const g = new T.BufferGeometry();
  for (const [name, values] of Object.entries({ position, color, normal }))
    g.setAttribute(name, new T.Float32BufferAttribute(values, 3));
  return g;
}

function bladeMaterial(weather) {
  const m = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  m.onBeforeCompile = (shader) => {
    shader.uniforms.season = weather;
    shader.vertexShader =
      `uniform vec4 season;
      attribute float reach;
    ` +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        `
      #include <begin_vertex>
      float distanceM=length(cameraPosition-instanceMatrix[3].xyz);
      // Stagger the fade across thousands of blades so there is no ring.
      float fade=1.-smoothstep(.63*reach,reach,distanceM);
      transformed.y*=fade*(1.-smoothstep(.015,.53,season.w));
      transformed.xz*=.3+.7*fade;
      vec3 dormant=vec3(.32,.214,.078)*(.23+vColor.g*2.2);
      vColor.rgb*=1.+season.x*vec3(-.14,.13,.07);
      vColor.rgb=mix(vColor.rgb,dormant,season.y*.75+season.z*.92);
    `,
      );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <normal_fragment_begin>",
      `
      #include <normal_fragment_begin>
      normal *= faceDirection;
    `,
    );
  };
  return m;
}

// A deliberately short sward only on the open strip of 155's modeled
// frontage. These are conservative clearance margins for the existing
// drive, stone walk and stoop, not survey observations of individual plants.
function lawn(x, n) {
  return (
    x > 1609.2 + Math.max(0, 1041 - n) * 0.28 &&
    x < 1635 &&
    n > 1034.15 &&
    n < 1046.4 &&
    Math.abs(x - 1616.3 - 0.72 * (n - 1032.64)) > 1.12 &&
    (n < 1044.4 || Math.abs(x - 1625.86) > 4)
  );
}

const width = 5,
  reach = 35,
  limit = 9100;
export function grass(world, weather, random, excluded) {
  const geo = tuft();
  const cutoff = new T.InstancedBufferAttribute(new Float32Array(limit), 1);
  geo.setAttribute("reach", cutoff);
  const mesh = new T.InstancedMesh(geo, bladeMaterial(weather), limit);
  mesh.name = "Grass blades";
  mesh.frustumCulled = false;
  mesh.receiveShadow = true;
  mesh.count = 0;
  mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
  const matrix = new T.Matrix4(),
    tint = new T.Color(),
    cell = new T.Sphere(new T.Vector3(), 8),
    tuftBounds = new T.Sphere(new T.Vector3(), 2.5);
  let cache = new Map(),
    last = "";
  function square(i, j, side, start, end) {
    const rand = random(
      Math.imul(i, 52319147) ^ Math.imul(j, 27156649) ^ Math.imul(1889, side),
    );
    const plants = [];
    for (let k = 0; k < side * side; k++) {
      const x = i * width + ((k % side) + rand()) * (width / side);
      const y = j * width + (Math.floor(k / side) + rand()) * (width / side);
      const cut = lawn(x, y);
      if (!cut && excluded(x, y)) continue;
      const h = world.habitat(x, y);
      if (
        h.paved > 0.18 ||
        h.water > 0.035 ||
        (!cut && (h.house > 0.68 || h.road > 0.63))
      )
        continue;
      const shade = Math.max(h.shade, h.forest * 0.77);
      const patch =
        0.5 +
        0.25 * Math.sin(1.37 * x + 0.58 * y) +
        0.25 * Math.sin(1.89 * y - 0.67 * x);
      if (
        !cut &&
        rand() >
          0.57 + 0.62 * patch + 0.23 * h.wet - 0.83 * shade - 0.94 * h.rock
      )
        continue;
      const brightness = (0.79 + 0.41 * rand()) * (1 - 0.42 * shade);
      const dry = 0.37 * (1 - h.wet) + 0.41 * patch - 0.31 * shade;
      const radius = 0.74 + 0.52 * rand(),
        a = 6.283 * rand();
      plants.push({
        x,
        y,
        z: world.grade(x, y),
        c: radius * Math.cos(a),
        s: radius * Math.sin(a),
        height:
          (0.57 + 0.82 * rand()) *
          (cut ? 0.24 + 0.22 * patch : 0.48 + 0.73 * patch + 0.21 * h.wet),
        r: brightness * (0.56 + 0.73 * dry),
        g: brightness * (0.8 + 0.15 * dry),
        b: brightness,
        reach: start + (end - start) * rand(),
      });
    }
    return plants;
  }
  // Three overlapping density bands. Only sample the densest grass beside
  // the camera, and scatter taller tufts much farther into the meadow.
  const bands = [
    [20, 8, 15],
    [11, 12, 23],
    [10, 19, reach],
  ];
  mesh.userData.update = (eye, view, key) => {
    mesh.visible =
      !!view &&
      weather.value.w < 0.53 &&
      eye.y - world.grade(eye.x, -eye.z) < reach + 4;
    if (!mesh.visible || key === last) return;
    last = key;
    const next = new Map(),
      visible = [];
    const i0 = Math.floor(eye.x / width),
      j0 = Math.floor(-eye.z / width);
    for (const [side, start, end] of bands) {
      const span = Math.ceil((end + 2) / width);
      for (let i = i0 - span; i <= i0 + span; i++)
        for (let j = j0 - span; j <= j0 + span; j++) {
          const x = (i + 0.5) * width,
            y = (j + 0.5) * width;
          if ((eye.x - x) ** 2 + (eye.z + y) ** 2 > (end + 6) ** 2) continue;
          const id = i + "/" + j + "/" + side;
          let records = cache.get(id);
          cell.center.set(x, world.grade(x, y), -y);
          if (view.intersectsSphere(cell)) {
            records ??= square(i, j, side, start, end);
            for (const plant of records) {
              const { x, y, z } = plant;
              const d = (eye.x - x) ** 2 + (eye.z + y) ** 2 + (eye.y - z) ** 2;
              if (d > (plant.reach + 1.5) ** 2) continue;
              tuftBounds.center.set(x, z, -y);
              if (view.intersectsSphere(tuftBounds)) {
                plant.d = d / (plant.reach * plant.reach);
                visible.push(plant);
              }
            }
          }
          if (records) next.set(id, records);
        }
    }
    cache = next;
    if (visible.length > limit) visible.sort((a, b) => a.d - b.d);
    mesh.count = Math.min(limit, visible.length);
    for (let k = 0; k < mesh.count; k++) {
      const p = visible[k];
      matrix.set(
        p.c,
        0,
        p.s,
        p.x,
        0,
        p.height,
        0,
        p.z,
        -p.s,
        0,
        p.c,
        -p.y,
        0,
        0,
        0,
        1,
      );
      mesh.setMatrixAt(k, matrix);
      mesh.setColorAt(k, tint.setRGB(p.r, p.g, p.b));
      cutoff.setX(k, p.reach);
    }
    uploadInstances(mesh);
  };
  return mesh;
}

// An empty pool will be refreshed before its next draw. For occupied
// batches upload only the active prefix, never the full allocation.
export function uploadInstances(mesh) {
  if (!mesh.count) return;
  for (const a of [
    mesh.geometry.attributes.reach,
    mesh.instanceMatrix,
    mesh.instanceColor,
  ]) {
    a.clearUpdateRanges();
    a.addUpdateRange(0, mesh.count * a.itemSize);
    a.needsUpdate = true;
  }
}
