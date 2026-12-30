import * as T from "three";
export const json = (url) =>
  fetch(url).then((r) => {
    if (!r.ok) throw Error(url);
    return r.json();
  });
const binary = (url, Type = Float32Array) =>
  fetch(url + ".bin")
    .then((r) => {
      if (!r.ok) throw Error(url);
      return r.arrayBuffer();
    })
    .then((b) => new Type(b));
const textures = new T.TextureLoader();
async function aerial(name) {
  const tex = await textures.loadAsync(name + ".jpg");
  tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}
function terrainMaterial(image) {
  const m = new T.MeshLambertMaterial({ map: image });
  m.onBeforeCompile = (shader) => {
    m.userData.uniform = shader.uniforms.relief = {
      value: m.userData.relief || 0,
    };
    shader.vertexShader =
      "varying float heightM;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\nheightM=position.y;",
      );
    shader.fragmentShader =
      "varying float heightM;uniform float relief;\n" +
      shader.fragmentShader.replace(
        "#include <map_fragment>",
        `#include <map_fragment>
  if(relief>0.5){
   float level=heightM/20.;
   float line=1.-smoothstep(0.,max(0.0005,1.25*fwidth(level)),abs(fract(level+.5)-.5));
   vec3 base=mix(vec3(.20,.35,.27),vec3(.63,.62,.46),smoothstep(32.,510.,heightM));
   diffuseColor.rgb=mix(base,vec3(.84,.85,.78),smoothstep(430.,900.,heightM))*(1.-.29*line);
  }else{diffuseColor.rgb=pow(diffuseColor.rgb,vec3(.92)) * vec3(.90,1.,.98);}`,
      );
  };
  return m;
}
export class Terrain {
  constructor(scene, request) {
    this.scene = scene;
    this.request = request;
    this.tiles = {};
    this.relief = false;
  }
  async load() {
    const [manifest, base, image] = await Promise.all([
      json("terrain.json"),
      binary("base", Uint16Array),
      aerial("base"),
    ]);
    const { frame, cols, rows, n } = manifest;
    this.manifest = manifest;
    this.left = frame.bounds[0] - frame.origin[0];
    this.top = frame.bounds[3] - frame.origin[1];
    this.size = frame.tile;
    this.baseMat = terrainMaterial(image);
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < cols; i++) {
        const k = j + "-" + i,
          t = (this.tiles[k] = {
            i,
            j,
            k,
            left: this.left + i * this.size,
            top: this.top - j * this.size,
          });
        const h = new Uint16Array((n + 1) ** 2);
        for (let row = 0; row <= n; row++) {
          const a = (j * n + row) * (n * cols + 1) + i * n;
          h.set(base.subarray(a, a + n + 1), row * (n + 1));
        }
        this.make(t, n, h, this.baseMat, true);
      }
  }
  make(tile, n, h, mat, base) {
    const geo = new T.PlaneGeometry(this.size, this.size, n, n);
    const pos = geo.attributes.position,
      uv = geo.attributes.uv;
    for (let j = 0; j <= n; j++)
      for (let i = 0; i <= n; i++) {
        const k = j * (n + 1) + i;
        pos.setXYZ(
          k,
          tile.left + (i * this.size) / n,
          h[k] / 50 - 100,
          -tile.top + (j * this.size) / n,
        );
        if (base)
          uv.setXY(
            k,
            (tile.i + i / n) / this.manifest.cols,
            1 - (tile.j + j / n) / this.manifest.rows,
          );
      }
    geo.computeVertexNormals();
    if (tile.mesh) {
      this.scene.remove(tile.mesh);
      tile.mesh.geometry.dispose();
    }
    const mesh = new T.Mesh(geo, mat);
    mesh.receiveShadow = true;
    Object.assign(tile, { mesh, h, n });
    this.scene.add(mesh);
  }
  setMode(on) {
    this.relief = on;
    for (const { mesh } of Object.values(this.tiles)) {
      const d = mesh.material.userData;
      d.relief = +on;
      if (d.uniform) d.uniform.value = +on;
    }
  }
  async refine(target) {
    const jobs = Object.keys(this.manifest.tiles);
    const score = (k) => {
      const t = this.tiles[k];
      return Math.hypot(t.left + 375 - target.x, t.top - 375 + target.z);
    };
    const work = async () => {
      while (jobs.length) {
        jobs.sort((a, b) => score(a) - score(b));
        const k = jobs.shift(),
          t = this.tiles[k];
        const [h, tex] = await Promise.all([binary(k, Uint16Array), aerial(k)]);
        const m = terrainMaterial(tex);
        m.userData.relief = +this.relief;
        this.make(t, this.manifest.tiles[k], h, m, false);
        this.request();
        await new Promise(requestAnimationFrame);
      }
    };
    await Promise.all([work(), work(), work()]);
  }
  grade(x, y) {
    const u = (x - this.left) / this.size,
      v = (this.top - y) / this.size;
    const i = Math.max(0, Math.min(this.manifest.cols - 1, Math.floor(u))),
      j = Math.max(0, Math.min(this.manifest.rows - 1, Math.floor(v)));
    const { n, h } = this.tiles[j + "-" + i];
    const a = Math.min(n - 0.00001, Math.max(0, (u - i) * n)),
      b = Math.min(n - 0.00001, Math.max(0, (v - j) * n));
    const col = Math.floor(a),
      row = Math.floor(b),
      r = row * (n + 1) + col,
      f = a - col,
      g = b - row;
    const q =
      f + g < 1
        ? h[r] * (1 - f - g) + f * h[r + 1] + g * h[r + n + 1]
        : h[r + n + 2] * (f + g - 1) +
          h[r + n + 1] * (1 - f) +
          h[r + 1] * (1 - g);
    return q / 50 - 100;
  }
}
function mesh(vertices, color) {
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.BufferAttribute(vertices, 3));
  geo.computeVertexNormals();
  return new T.Mesh(
    geo,
    new T.MeshLambertMaterial({ color, side: T.DoubleSide }),
  );
}
export async function estimates(scene) {
  const [roofs, walls, peaks] = await Promise.all(
    ["tops", "sides", "trees"].map((k) => binary(k)),
  );
  const buildings = new T.Group();
  const tops = mesh(roofs, 0xffffff),
    sides = mesh(walls, 0xc6bca8);
  const colors = await binary("roof-colors", Uint8Array);
  tops.geometry.setAttribute(
    "color",
    new T.Uint8BufferAttribute(colors, 3, true),
  );
  tops.material.vertexColors = true;
  buildings.add(tops, sides);
  const trees = new T.Group();
  let seed = 192;
  function rng() {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  }
  const m = new T.Matrix4(),
    c = new T.Color(),
    a = new T.Object3D();
  // Stagger branch layers around a tapered stem. Vertices remain in unit crown coordinates.
  function conifer(tiers, spokes) {
    const xyz = [],
      rgb = [];
    function tri(a, b, d, color) {
      xyz.push(...a, ...b, ...d);
      for (let j = 0; j < 3; j++) rgb.push(...color);
    }
    for (let i = 0; i < 6; i++) {
      const base = (n) => [
        0.075 * Math.cos((n * Math.PI) / 3),
        -0.095,
        0.075 * Math.sin((n * Math.PI) / 3),
      ];
      tri(base(i), [0, 0.96, 0], base(i + 1), [0.95, 0.59, 0.35]);
    }
    for (let j = 0; j < tiers; j++) {
      const u = j / tiers,
        top = [0, Math.min(1, 0.4 + 0.76 * u), 0];
      const ring = [];
      for (let k = 0; k < spokes; k++) {
        const angle = (2 * Math.PI * k) / spokes + j * 2.4;
        const radius =
          (1 - u * 0.81) * (0.88 + rng() * 0.24) * (k % 2 ? 0.64 : 1);
        const y = 0.16 + u * 0.76 + (rng() - 0.5) * 0.058 + (k % 2 ? 0.058 : 0);
        ring.push([Math.cos(angle) * radius, y, Math.sin(angle) * radius]);
      }
      for (let k = 0; k < spokes; k++) {
        const l = 0.6 + rng() * 0.45 + u * 0.25;
        tri(ring[k], top, ring[(k + 1) % spokes], [l, l, l]);
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
    geometry.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    geometry.computeVertexNormals();
    return geometry;
  }
  const canopy = conifer(5, 12),
    detail = conifer(10, 26);
  const mat = new T.MeshLambertMaterial({
    side: T.DoubleSide,
    vertexColors: true,
  });
  const cells = new Map();
  for (let j = 0; j < peaks.length; j += 5) {
    const k = Math.floor(peaks[j] / 250) + "/" + Math.floor(peaks[j + 2] / 250);
    if (!cells.has(k)) cells.set(k, []);
    cells.get(k).push(j);
  }
  for (const ids of cells.values()) {
    const tree = new T.InstancedMesh(canopy, mat, ids.length);
    ids.forEach((j, i) => {
      a.position.fromArray(peaks, j);
      a.rotation.y = rng() * 6.28;
      a.scale.set(peaks[j + 4], peaks[j + 3], peaks[j + 4]);
      a.updateMatrix();
      tree.setMatrixAt(i, m.copy(a.matrix));
      tree.setColorAt(
        i,
        c.setHSL(
          0.23 + 0.115 * rng(),
          0.135 + 0.15 * rng(),
          0.22 + 0.13 * rng(),
          T.SRGBColorSpace,
        ),
      );
    });
    tree.computeBoundingSphere();
    tree.userData = { detail, canopy };
    trees.add(tree);
  }
  scene.add(buildings, trees);
  return { buildings, trees };
}
export async function scan(key) {
  const data = await binary(key, Int16Array);
  const arr = new Float32Array((data.length / 4) * 3),
    colors = new Float32Array(arr.length);
  const site = key === "painted",
    c = new T.Color();
  for (let i = 0, j = 0; i < data.length; i += 4, j += 3) {
    arr[j] = (site ? 1600 : 1800) + data[i] * 0.01;
    arr[j + 1] = data[i + 2] * 0.01;
    arr[j + 2] = -(site ? 1050 : 380) - data[i + 1] * 0.01;
    const h = data[i + 3] * 0.01;
    c.setHSL(
      0.54 - Math.min(1, h / 12) * 0.49,
      0.74,
      h < 0.4 ? 0.43 : 0.63,
      T.SRGBColorSpace,
    ).toArray(colors, j);
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(arr, 3));
  g.setAttribute("color", new T.BufferAttribute(colors, 3));
  return new T.Points(
    g,
    new T.PointsMaterial({
      vertexColors: true,
      size: 2.2,
      sizeAttenuation: false,
    }),
  );
}
