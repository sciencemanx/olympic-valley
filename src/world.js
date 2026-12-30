import { facadeMaterials } from "./facades.js";
import { forest } from "./forest.js";
import { terrainMaterial } from "./ground.js";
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
export class Terrain {
  constructor(scene, request) {
    this.scene = scene;
    this.request = request;
    this.tiles = {};
    this.mode = 2;
  }
  async load() {
    const [manifest, base, image, cover, paving] = await Promise.all([
      json("terrain.json"),
      binary("base", Uint16Array),
      aerial("base"),
      textures.loadAsync("cover.png"),
      textures.loadAsync("paving.png"),
    ]);
    const { frame, cols, rows, n } = manifest;
    this.manifest = manifest;
    this.left = frame.bounds[0] - frame.origin[0];
    this.top = frame.bounds[3] - frame.origin[1];
    this.size = frame.tile;
    this.cover = cover;
    this.paving = paving;
    this.baseMat = terrainMaterial(image, cover, image, paving);
    this.baseMat.userData.relief = this.mode;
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
  setMode(mode) {
    this.mode = mode;
    for (const { mesh } of Object.values(this.tiles)) {
      const d = mesh.material.userData;
      d.relief = mode;
      if (d.uniform) d.uniform.value = mode;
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
        const m = terrainMaterial(
          tex,
          this.cover,
          this.baseMat.map,
          this.paving,
        );
        m.userData.relief = this.mode;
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
function shell(positions, uv, colors, material, facade) {
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.BufferAttribute(positions, 3));
  g.setAttribute("uv", new T.BufferAttribute(uv, 2));
  g.setAttribute("color", new T.Uint8BufferAttribute(colors, 3, true));
  if (facade) g.setAttribute("facade", new T.BufferAttribute(facade, 4));
  g.computeVertexNormals();
  const obj = new T.Mesh(g, material);
  obj.castShadow = obj.receiveShadow = true;
  return obj;
}

export async function estimates(scene) {
  const [
    roofs,
    walls,
    peaks,
    topUV,
    sideUV,
    topTone,
    wallTone,
    facade,
    reports,
  ] = await Promise.all([
    binary("tops"),
    binary("sides"),
    binary("trees"),
    binary("top-uv"),
    binary("wall-uv"),
    binary("roof-colors", Uint8Array),
    binary("wall-colors", Uint8Array),
    binary("facade"),
    json("buildings.json"),
  ]);
  const { roof, wall } = facadeMaterials();
  const buildings = new T.Group();
  const tops = shell(roofs, topUV, topTone, roof);
  const sides = shell(walls, sideUV, wallTone, wall, facade);
  buildings.add(tops, sides);
  const trees = forest(peaks);
  scene.add(buildings, trees);
  return { buildings, trees, reports, peaks };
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
