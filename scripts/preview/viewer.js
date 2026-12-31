import * as T from "three";
import { OrbitControls } from "/OrbitControls.js";
import { pack } from "/pack.mjs";
import { applyExteriorLight } from "/exteriorLight.js";
import { finishes } from "/materials.mjs";
import { sites, ground } from "/sites.js";

const $ = (s) => document.querySelector(s);
const canvas = $("canvas"),
  selector = $("#finish");
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(28, 1, 0.12, 360);
const renderer = new T.WebGLRenderer({ canvas, alpha: true, antialias: true });
renderer.clippingPlanes = [new T.Plane(new T.Vector3(0, 1, 0), 0)];
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = T.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;
const sun = new T.DirectionalLight(0xffefd9, 2.38);
sun.target.position.y = 4;
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, {
  left: -32,
  right: 32,
  top: 32,
  bottom: -32,
  near: 2,
  far: 118,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.023;
sun.shadow.bias = -0.00006;
sun.shadow.radius = 2;
sun.shadow.intensity = 0.78;
scene.add(sun.target, sun, new T.HemisphereLight(0xe6f2ff, 0xdac8b2, 1.55));
const controls = new OrbitControls(camera, canvas);
controls.maxPolarAngle = 1.505;
controls.minDistance = 1.5;
controls.maxDistance = 220;
controls.rotateSpeed = 0.78;
controls.zoomToCursor = true;
controls.listenToKeyEvents(canvas);
const clay = new T.MeshStandardMaterial({
  color: 0xe0e3dd,
  roughness: 1,
  side: T.DoubleSide,
});
const uri = new URL(location.href);
let key = uri.searchParams.get("model") === "seven" ? "seven" : "painted";
let lod = Number(uri.searchParams.get("lod"));
if (![0, 1, 2, 3].includes(lod)) lod = 0;
let model, terrain, preset;
const vec = T.Vector3;
const { degToRad: rad } = T.MathUtils;

// Redraw on interaction. The shadow map only changes with the model or sun.
let scheduled = false;
function draw() {
  if (scheduled) return;
  scheduled = true;
  requestAnimationFrame(() => {
    scheduled = false;
    renderer.render(scene, camera);
    const angle = controls.getAzimuthalAngle();
    $("#compass").style.transform = "rotate(" + angle + "rad)";
    $("#compass text").setAttribute(
      "transform",
      "rotate(" + T.MathUtils.radToDeg(-angle) + " 0 -23)",
    );
  });
}
function light() {
  const angle = Number($("#sun").value);
  $("#degrees").value = angle + "°";
  sun.position.set(45 * Math.sin(rad(angle)), 54, -45 * Math.cos(rad(angle)));
  renderer.shadowMap.needsUpdate = true;
  draw();
}
function pressed(attr, value) {
  for (const b of document.querySelectorAll("[data-" + attr + "]"))
    b.setAttribute("aria-pressed", b.dataset[attr] === String(value));
}
function view(name) {
  const site = sites[key],
    entire = name === "fit" || name === "above";
  const [a, e] =
    name === "above"
      ? [0, 89.99]
      : name === "fit"
        ? [site.front[0], 30]
        : site[name];
  const [x0, x1, y0, y1] = site.extent;
  const target = entire
    ? new vec((x0 + x1) / 2, 4, -(y0 + y1) / 2)
    : new vec(...site.focus);
  const dir = new vec().setFromSphericalCoords(1, rad(90 - e), rad(a));
  const right = new vec().crossVectors(camera.up, dir).normalize();
  const up = new vec().crossVectors(dir, right);
  // Fit the building independently of the apron. Fit site includes the
  // entire grade block, so the user can also see both ends of the drive.
  let distance = 0;
  const tan = Math.tan(rad(camera.fov / 2)),
    q = new vec();
  function include(point) {
    q.copy(point).sub(target);
    distance = Math.max(
      distance,
      q.dot(dir) +
        Math.max(
          Math.abs(q.dot(right)) / (camera.aspect * 0.86),
          Math.abs(q.dot(up)) / 0.77,
        ) /
          tan,
    );
  }
  if (entire)
    for (const x of [x0, x1])
      for (const y of [y0, y1])
        for (const h of [0, 6]) include(new vec(x, h, -y));
  const point = new vec();
  const approach = key === "seven" ? "Forecourt" : "Driveway";
  for (const layer of model.children) {
    if (!entire && layer.name === approach) continue;
    for (const mesh of layer.children) {
      const p = mesh.geometry.attributes.position;
      for (let i = 0; i < p.count; i++) {
        point.fromBufferAttribute(p, i).add(model.position);
        if (point.y >= 0) include(point);
      }
    }
  }
  controls.target.copy(target);
  camera.position.copy(target).addScaledVector(dir, distance);
  controls.update();
  preset = name;
  pressed("view", name);
  draw();
}
function resize() {
  const w = canvas.clientWidth,
    h = canvas.clientHeight;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (preset) view(preset);
  draw();
}
function label(kind) {
  return (
    kind[0].toUpperCase() +
    kind.slice(1).replace(/[A-Z]/g, (c) => " " + c.toLowerCase())
  );
}
function inspect(kind) {
  selector.value = kind;
  model.traverse((o) => {
    if (!o.isMesh) return;
    const m = o.userData.original;
    o.material = !kind || m.name === kind ? m : clay;
  });
  const f = finishes[kind];
  $("#properties").textContent = f
    ? "Roughness " + f.roughness + " · Metalness " + f.metalness
    : "Select a finish or click a surface to inspect its material.";
  draw();
}
function discard(obj) {
  if (!obj) return;
  scene.remove(obj);
  const materials = new Set();
  obj.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.dispose();
    materials.add(o.userData.original || o.material);
  });
  materials.forEach((m) => {
    m.map?.dispose();
    m.dispose();
  });
}
function load(changeSite) {
  const site = sites[key];
  const { result, count, materials } = pack(
    site.mod.build({ grade: site.grade, lod }),
  );
  result.traverse((o) => {
    if (!o.isMesh) return;
    applyExteriorLight(o.material);
    o.userData.original = o.material;
    o.castShadow = o.receiveShadow = true;
  });
  const [e, n, h] = site.origin;
  result.position.set(-e, -h, n);
  discard(model);
  model = result;
  scene.add(model);
  if (changeSite) {
    discard(terrain);
    terrain = ground(site);
    scene.add(terrain);
    view("front");
  }
  const selected = selector.value;
  selector.replaceChildren(
    new Option("All finishes", ""),
    ...materials.map((m) => new Option(label(m), m)),
  );
  inspect(!changeSite && materials.includes(selected) ? selected : "");
  $("#address").textContent = site.address;
  $("#apn").textContent = "APN " + site.apn;
  $("#detail").textContent = ["Full", "Reduced", "Basic", "Massing"][lod];
  $("#stats").textContent =
    count.toLocaleString("en-US") +
    " triangles · " +
    materials.length +
    " finishes";
  pressed("model", key);
  pressed("lod", lod);
  uri.searchParams.set("model", key);
  uri.searchParams.set("lod", lod);
  if (uri.protocol !== "file:") history.replaceState(null, "", uri);
  renderer.shadowMap.needsUpdate = true;
  $("#status").hidden = true;
  draw();
}

for (const b of document.querySelectorAll("[data-model]"))
  b.onclick = () => {
    if (key === b.dataset.model) return;
    key = b.dataset.model;
    load(true);
  };
for (const b of document.querySelectorAll("[data-lod]"))
  b.onclick = () => {
    if (lod === Number(b.dataset.lod)) return;
    lod = Number(b.dataset.lod);
    load(false);
  };
for (const b of document.querySelectorAll("[data-view]"))
  b.onclick = () => view(b.dataset.view);
$("#fit").onclick = () => view("fit");
$("#sun").oninput = light;
selector.onchange = () => inspect(selector.value);
controls.addEventListener("change", () => {
  if (preset) {
    preset = null;
    pressed("view", null);
  }
  draw();
});
for (const [id, factor] of [
  ["#closer", 0.75],
  ["#farther", 1 / 0.75],
])
  $(id).onclick = () => {
    camera.position.lerp(controls.target, 1 - factor);
    controls.update();
  };

const ray = new T.Raycaster();
let start;
canvas.addEventListener("pointerdown", (e) => {
  start = e.button === 0 && e.isPrimary ? [e.clientX, e.clientY] : null;
});
canvas.addEventListener("pointerup", (e) => {
  if (!start || Math.hypot(start[0] - e.clientX, start[1] - e.clientY) > 4)
    return;
  start = null;
  const r = canvas.getBoundingClientRect();
  ray.setFromCamera(
    {
      x: (2 * (e.clientX - r.left)) / r.width - 1,
      y: 1 - (2 * (e.clientY - r.top)) / r.height,
    },
    camera,
  );
  const hit = ray.intersectObjects([model, terrain])[0];
  const kind = hit?.object.userData.original?.name;
  inspect(kind && selector.value !== kind ? kind : "");
});
resize();
light();
load(true);
new ResizeObserver(resize).observe(canvas);
