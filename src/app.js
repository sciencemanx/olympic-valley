import { roadTraffic } from "./traffic.js";
import { signals } from "./signals.js";
import { shellSnow } from "./shellSnow.js";
import { terrainLod } from "./terrainLod.js";
import { snowSurface } from "./snow.js";
import { joinery } from "./joinery.js";
import { understory } from "./understory.js";
import { framing } from "./framing.js";
import { updateForest } from "./forest.js";
import { entrance } from "./entrance.js";
import { winding } from "./winding.js";
import { lots } from "./lots.js";
import { streets } from "./streets.js";
import * as T from "three";
import { OrbitControls } from "three/addons/OrbitControls.js";
import { Terrain, estimates, scan, json } from "./world.js";
import {
  climate,
  weatherControls,
  loading,
  syncWeather,
  finishMaterial,
} from "./weather.js";
const $ = (s) => document.querySelector(s),
  $$ = (s) => [...document.querySelectorAll(s)];
const canvas = $("#map"),
  context = $("#overlay").getContext("2d"),
  V = T.Vector3;
const scene = new T.Scene(),
  camera = new T.PerspectiveCamera(47, 1, 0.5, 24000);
const renderer = new T.WebGLRenderer({ canvas, antialias: true, alpha: true });
renderer.setClearColor(0xffffff, 0);
const sun = new T.DirectionalLight(0xffefd9, 2.38);
const sunshine = new T.Vector3(-0.52, 0.93, 0.61)
  .normalize()
  .multiplyScalar(105);
sun.position.copy(sunshine);
scene.add(sun.target);
renderer.shadowMap.enabled = true;
renderer.shadowMap.autoUpdate = false;
let shadowState = "";
const lastTrees = new T.Vector3();
renderer.shadowMap.type = T.PCFShadowMap;
sun.shadow.mapSize.set(1536, 1536);
Object.assign(sun.shadow.camera, {
  left: -46,
  right: 46,
  bottom: -46,
  top: 46,
  near: 5,
  far: 200,
});
sun.shadow.camera.updateProjectionMatrix();
sun.shadow.normalBias = 0.038;
sun.shadow.bias = -0.00007;
sun.shadow.radius = 2;
sun.shadow.intensity = 0.72;
let forcedParcels = false,
  aimHeight = 2;
const viewScale = () =>
  w < 700
    ? Math.max(
        1,
        Math.min(2.45, ((active.id === "entrance" ? 1.03 : 0.94) * h) / w),
      )
    : Math.min(1.45, Math.max(1, (1.22 * h) / (w - 330)));
const inspectView = (r) =>
  (location.hash === "#painted-canopy" && !pointMode && !route && r < 310) ||
  (r < (active?.id === "entrance" ? 300 : 200) &&
    !pointMode &&
    !route &&
    (controls.getPolarAngle() > 0.58 ||
      (location.hash === "#painted-tracks" &&
        controls.getPolarAngle() > 0.12)));
const parcelsOn = (r) => state.parcels && (!inspectView(r) || forcedParcels);
scene.add(sun, new T.HemisphereLight(0xe6f2ff, 0xdac8b2, 1.55));
scene.fog = new T.FogExp2(0xd4e4ef, 0.000062);
const controls = new OrbitControls(camera, canvas);
controls.minDistance = 12;
controls.maxDistance = 13500;
controls.maxPolarAngle = 1.43;
controls.screenSpacePanning = false;
controls.rotateSpeed = 0.65;
controls.zoomSpeed = 1.22;
const state = {
  roads: true,
  water: false,
  parcels: true,
  trees: true,
  buildings: true,
};
let w,
  h,
  dpr,
  offset,
  active,
  selection,
  parcelData = [],
  models,
  ready = false,
  queued = false,
  flight,
  updateLots,
  updateShellSnow,
  updateTerrain,
  updateSnow,
  updateTraffic,
  updateTorch,
  snowLoading,
  updateTrim,
  plants,
  windingMesh,
  pointMode = false,
  pointObject,
  panels,
  stats;
const world = new Terrain(scene, request),
  v = new V(),
  ray = new T.Raycaster(),
  pointer = new T.Vector2();
const rad = Math.PI / 180,
  roads = [],
  pins = [],
  roadNames = [],
  sitesById = new Map(),
  lotIds = [],
  surveys = {},
  held = new Set();
let data,
  station = null,
  route = false,
  roadMesh;
function request() {
  if (!ready || queued) return;
  queued = true;
  requestAnimationFrame(frame);
}
// Keep the scene demand-driven. Only the visible, nearby display
// requests additional frames. Static and reduced-motion views rest.
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let lit = new URLSearchParams(location.search).get("flame") !== "0",
  flameTimer;
const flameAnchor = new V(1798.71, 68.36, -278.5),
  screenPoint = new V();
function animateTorch(t) {
  clearTimeout(flameTimer);
  if (!updateTorch) return;
  const d = camera.position.distanceTo(flameAnchor);
  const p = screenPoint.copy(flameAnchor).project(camera);
  const visible =
    lit &&
    state.roads &&
    !pointMode &&
    world.mode === 2 &&
    d < 325 &&
    Math.abs(p.x) < 1.12 &&
    Math.abs(p.y) < 1.12 &&
    Math.abs(p.z) < 1;
  updateTorch(motion.matches ? 2.4 : t * 0.001, visible);
  if (
    visible &&
    !motion.matches &&
    !document.hidden &&
    d < 185 &&
    !flight &&
    !held.size
  ) {
    flameTimer = setTimeout(request, d < 65 ? 34 : 90);
  }
}
document.addEventListener("visibilitychange", request);
motion.addEventListener("change", request);
function resize() {
  w = innerWidth;
  h = innerHeight;
  // Preserve desktop detail and avoid drawing a 5K back buffer on large
  // Retina displays. Vector labels and the UI stay at their own resolution.
  dpr = Math.min(
    1.75,
    devicePixelRatio,
    Math.max(1, Math.sqrt(3600000 / (w * h))),
  );
  renderer.setPixelRatio(dpr);
  renderer.setSize(w, h, false);
  $("#overlay").width = w * dpr;
  $("#overlay").height = h * dpr;
  context.setTransform(dpr, 0, 0, dpr, 0, 0);
  offset = w > 700 ? 130 : 0;
  camera.aspect = w / h;
  camera.setViewOffset(w, h, -offset, 0, w, h);
  camera.updateProjectionMatrix();
  request();
}
const distance = () => camera.position.distanceTo(controls.target);
function pose(end, r, theta, phi, snap = false) {
  const from = controls.target.clone(),
    s = new T.Spherical().setFromVector3(camera.position.clone().sub(from));
  const diff = Math.atan2(Math.sin(theta - s.theta), Math.cos(theta - s.theta));
  flight = {
    start: performance.now(),
    from,
    end,
    s,
    r,
    theta: s.theta + diff,
    phi,
    ms:
      snap || matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 670,
  };
  request();
}
function move(t) {
  const f = flight;
  const k = f.ms ? Math.min(1, Math.max(0, (t - f.start) / f.ms)) : 1;
  const u = k * k * (3 - 2 * k),
    mix = (a, b) => a + (b - a) * u;
  controls.target.lerpVectors(f.from, f.end, u);
  camera.position
    .setFromSphericalCoords(
      mix(f.s.radius, f.r),
      mix(f.s.phi, f.phi),
      mix(f.s.theta, f.theta),
    )
    .add(controls.target);
  if (k === 1) flight = null;
  controls.update();
}
function face(
  az = controls.getAzimuthalAngle(),
  phi = controls.getPolarAngle(),
  r = distance(),
) {
  pose(controls.target.clone(), Math.max(12, Math.min(13500, r)), az, phi);
}
function toggleScan(on) {
  pointMode = on;
  document.body.dataset.scan = on ? "loading" : "off";
  if (pointObject) pointObject.visible = false;
  if (!on) return;
  const key = active.id;
  scan(active)
    .then((obj) => {
      if (!pointMode || active.id !== key) {
        obj.geometry.dispose();
        obj.material.dispose();
        return;
      }
      if (pointObject) {
        scene.remove(pointObject);
        pointObject.geometry.dispose();
        pointObject.material.dispose();
      }
      pointObject = obj;
      document.body.dataset.scan = "ready";
      scene.add(obj);
      request();
    })
    .catch(fail);
}
function detail() {
  const box = $("#inspector"),
    a = active;
  box.replaceChildren();
  function add(tag, text, cls = "") {
    const el = document.createElement(tag);
    el.className = cls;
    el.textContent = text;
    box.append(el);
    return el;
  }
  if (selection && selection.id !== a.apn) {
    add("div", "County parcel", "meta");
    add("h3", selection.name || "Unaddressed parcel");
    add(
      "div",
      selection.id + " · " + selection.area.toLocaleString() + " m²",
      "apn",
    );
    add("p", "Approximate GIS boundary. Overlapping records may share a site.");
    const estimates =
      models?.reports.filter(({ xy: [x, y] }) => belongs(selection, x, y)) ||
      [];
    if (estimates.length) {
      const r = estimates.reduce((best, cur) =>
        cur.area > best.area ? cur : best,
      );
      const methods = {
        gable: "Gable roof",
        hip: "Hip roof",
        level: "Level roof",
        shed: "Single pitch",
        median: "Level mass from median height",
        outline: "Footprint only",
      };
      add(
        "div",
        estimates.length === 1
          ? "Building estimate"
          : "Largest of " + estimates.length + " estimates",
        "meta",
      );
      add(
        "p",
        methods[r.method] + " · " + Math.round(r.area) + " m² footprint",
      );
      add(
        "p",
        r.method === "outline"
          ? "Sparse or conflicting returns. Height is illustrative."
          : r.support.toLocaleString() +
              " occupied half-metre cells · " +
              Math.round(r.coverage * 100) +
              "% interior coverage. Median vertical difference " +
              r.medianError.toFixed(2) +
              " m.",
      );
      add(
        "p",
        (r.openings?.some((o) => o.garage)
          ? "Garage aligned to likely driveway. "
          : "") +
          "Doors, windows and finishes are illustrative. Association uses the footprint center.",
      );
      if (r.openings?.length)
        add("button", "Frontage", "link").onclick = () => viewFront(r);
      add("button", "Frame building", "link").onclick = () => {
        const [x, y] = r.xy;
        const shot = framing(r, models, roads, world, viewScale());
        aimHeight = shot.height;
        pose(
          new V(x, world.grade(x, y) + aimHeight, -y),
          shot.distance,
          shot.angle,
          shot.phi,
        );
      };
    }
    add("button", "Clear selection", "link").onclick = () => {
      selection = null;
      detail();
      request();
    };
    return;
  }
  add(
    "div",
    a.state + "  /  " + Math.round(a.elevation).toLocaleString() + " m",
    "meta",
  );
  add("h3", a.title);
  if (a.apn) add("div", "APN " + a.apn, "apn");
  add(
    "p",
    pointMode
      ? stats[a.id].toLocaleString() +
          " LiDAR returns colored by height above ground. Building and tree estimates are hidden."
      : a.summary,
  );
  const row = add("div", "", "actions");
  function action(label, fn, cls = "") {
    const b = document.createElement("button");
    b.className = cls;
    b.textContent = label;
    b.onclick = fn;
    row.append(b);
    return b;
  }
  if (a.scan && stats[a.id] > 0)
    action(
      pointMode ? "Exit LiDAR" : "View LiDAR",
      () => {
        toggleScan(!pointMode);
        detail();
        request();
      },
      pointMode ? "on" : "",
    );
  if (a.apn)
    action(
      route ? "Hide trace" : "Site trace",
      () => {
        route = !route;
        if (route) {
          const [x, y] = a.aim || a.xy;
          pose(
            new V(x, world.grade(x, y), -y),
            a.id === "painted" ? 92 : 150,
            0,
            0.001,
          );
        } else {
          const [e, n, z] = a.aim;
          pose(
            new V(e, z, -n),
            a.camera[0],
            a.camera[2] * rad,
            (90 - a.camera[1]) * rad,
          );
        }
        detail();
        request();
      },
      route ? "on" : "",
    );
  if (a.id === "entrance") {
    const button = action(
      "Flame",
      () => {
        lit = !lit;
        const url = new URL(location.href);
        if (lit) url.searchParams.delete("flame");
        else url.searchParams.set("flame", "0");
        history.replaceState(null, "", url);
        button.setAttribute("aria-pressed", lit);
        button.classList.toggle("on", lit);
        request();
      },
      lit ? "on" : "",
    );
    button.id = "flame";
    button.title = "Simulated flame on the north torch";
    button.setAttribute("aria-pressed", lit);
  }
  action("Evidence ↗", () => dialog("evidence"));
  if (a.apn && route) add("p", surveys[a.id].basis);
  const views = panels[a.id].views;
  if (views?.length) {
    const line = add("div", "", "references");
    for (const [title, url] of views) {
      const link = document.createElement("a");
      link.href = url;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = title + " ↗";
      line.append(link);
    }
  }
  if (a.id === "entrance") {
    const bar = add("div", "", "viewpoints");
    for (const [label, aim, dist, angle, tilt] of [
      ["Junction", a.aim, a.camera[0], a.camera[2], a.camera[1]],
      ["North", [1797.53, 281.78, 74.1], 38, 30, 10],
      ["South", [1774.2, 207.05, 74.76], 38, 110, 10],
      ["Torch"],
    ]) {
      const b = document.createElement("button");
      b.textContent = label;
      b.onclick = () => {
        if (label === "Torch") {
          history.replaceState(null, "", "#entrance-torch");
          controls.maxPolarAngle = 1.76;
          return exteriorView("entrance-torch");
        }
        history.replaceState(null, "", "#entrance");
        controls.maxPolarAngle = 1.43;
        const [e, n, z] = aim;
        aimHeight = z - world.grade(e, n);
        pose(
          new V(e, z, -n),
          dist * viewScale(),
          angle * rad,
          (90 - tilt) * rad,
        );
      };
      bar.append(b);
    }
    const faces = add("div", "", "viewpoints");
    for (const [id, title] of [
      ["signals", "Signals"],
      ["southbound", "Southbound"],
      ["west", "Island"],
      ["east", "Exit"],
    ]) {
      const button = document.createElement("button");
      button.textContent = title;
      button.onclick = () => choose("entrance-" + id);
      faces.append(button);
    }
  }
  if (a.apn && !route && !pointMode) {
    const bar = add("div", "", "viewpoints");
    for (const label of a.viewLabels) {
      const button = document.createElement("button");
      button.textContent = label;
      button.onclick = () => {
        const key = a.id + "-" + label.toLowerCase();
        history.replaceState(null, "", "#" + key);
        exteriorView(key);
      };
      bar.append(button);
    }
  }
  if (["winding", "olympic", "painted"].includes(a.id)) {
    const record = surveys[a.id === "painted" ? "court" : a.id],
      profile = record.profile;
    const heights = profile.map((p) => p[2]),
      low = Math.min(...heights),
      high = Math.max(...heights);
    const left =
        a.id === "winding"
          ? "Olympic Valley Rd"
          : a.id === "painted"
            ? "Winding Creek"
            : "SR 89",
      right =
        a.id === "winding"
          ? "Upper bend"
          : a.id === "painted"
            ? "Court end"
            : "Shirley Canyon";
    const wrap = add("div", "", "profile");
    const chart = profile
      .map((p, i) =>
        [
          (i * 240) / (profile.length - 1),
          30 - ((p[2] - low) * 25) / (high - low),
        ].join(","),
      )
      .join(" ");
    wrap.innerHTML =
      '<div class="row"><h2>Ground profile</h2><output>' +
      record.length.toLocaleString() +
      ' m</output></div><svg viewBox="0 0 240 34" preserveAspectRatio="none"><polygon points="0,34 ' +
      chart +
      ' 240,34" fill="#cbded0"/><polyline points="' +
      chart +
      '" fill="none" stroke="#487663" stroke-width="1.4"/></svg><input aria-label="Follow road" type="range" value="0" min="0" max="' +
      (profile.length - 1) +
      '"><div class="row"><span>' +
      left +
      "</span><span>" +
      right +
      "</span></div>";
    const input = wrap.querySelector("input");
    function follow() {
      const i = +input.value;
      station = profile[i];
      const [x, y, z] = station;
      const r = a.id === "painted" ? 78 : 305;
      wrap.querySelector("output").textContent =
        Math.round((i * record.length) / (profile.length - 1)) +
        " m · " +
        Math.round(z + 1800).toLocaleString() +
        " m elev.";
      pose(new V(x, z, -y), r, 0, 0.67, true);
    }
    input.oninput = follow;
    input.onpointerdown = follow;
    if (a.id === "winding") {
      const row = add("div", "", "viewpoints");
      for (const [label, metres, heading] of [
        ["Mouth", 4, 15],
        ["Estates", 674, 27],
        ["Homes", 880, 22],
        ["Court", 1102, 69],
      ]) {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = () => {
          input.value = Math.round(
            (metres / record.length) * (profile.length - 1),
          );
          follow();
          const [e, n] = station;
          const bearing = heading * rad;
          const x = e + Math.sin(bearing) * 12,
            y = n + Math.cos(bearing) * 12;
          station = null;
          history.replaceState(
            null,
            "",
            label === "Homes" ? "#homes" : "#winding",
          );
          if (label === "Homes") {
            homesView(false);
          } else if (label === "Court") {
            pose(new V(1616, 79, -1033), 48, -47 * rad, 58 * rad);
          } else
            pose(new V(x, world.grade(x, y) + 1, -y), 30, -bearing, rad * 73);
        };
        row.append(b);
      }
    }
  }
}
function viewFront(r, snap = false) {
  const o = r.openings[0];
  const same = r.openings.filter((q) => q.w === o.w);
  const u = same.reduce((sum, q) => sum + q.u, 0) / same.length;
  const [x, y] = o.w.point(u, 0);
  const h = Math.min(5, Math.max(2.55, (r.peak - o.base) * 0.42));
  const az = Math.atan2(-o.w.uz, o.w.ux);
  let best = Infinity,
    angle = az,
    dist = 21;
  const trunks = [];
  const peaks = models.peaks;
  for (let i = 0; state.trees && i < peaks.length; i += 5) {
    const a = peaks[i] - x,
      b = peaks[i + 2] + y;
    if (a * a + b * b < 2600)
      trunks.push([a, b, peaks[i + 1] + peaks[i + 3] - o.base, peaks[i + 4]]);
  }
  for (const delta of [-22, 22, -12, 12, 0, -34, 34]) {
    const t = az + delta * rad;
    for (const d of [21, 24, 18, 27]) {
      let score =
        Math.abs(Math.abs(delta) - 22) * 0.025 + Math.abs(d - 21) * 0.09;
      for (const [a, b, high, radius] of trunks) {
        const s = a * Math.sin(t) + b * Math.cos(t);
        if (s <= 0 || s > d + radius || high < h + s * 0.2 - 1) continue;
        const v = Math.abs(a * Math.cos(t) - b * Math.sin(t));
        score +=
          Math.max(0, radius + 5.5 * (1 - s / d) - v) * Math.min(s * 0.4, 2);
      }
      if (score < best) {
        best = score;
        angle = t;
        dist = d;
      }
    }
  }
  aimHeight = o.base + h - world.grade(x, y);
  pose(new V(x, o.base + h, -y), dist * viewScale(), angle, 78 * rad, snap);
}
function homesView(snap) {
  pose(new V(1500, 71, -820), 139, -22 * rad, 55 * rad, snap);
}
// Targets in local east, north, up. Fit daylight presets to the exterior
// photo bearings, with enough space in the frame to include both corners.
const exteriorViews = {
  "entrance-torch": [1798.92, 278.7, 68.12, 13.8, 59, 8],
  // Faces of the four signal masts, separate from the tower presets.
  "entrance-signals": [1836.3, 253.2, 70.2, 25, -17, -5.2],
  "entrance-east": [1837.7, 236.8, 69.8, 20, -96, -5],
  "entrance-southbound": [1816.9, 230.8, 70.4, 23, 160, -6],
  "entrance-west": [1816.7, 250.1, 69.75, 17, 21, -6.2],
  "painted-upward": [1590.5, 1023.5, 93.13, 14, 57, -25],
  "painted-canopy": [1598, 1034, 87, 229, -30, 89],
};
const lotViews = {
  painted: {
    Front: [1620.2, 1054.3, 79.6, 26, -45.7, 8.2],
    Deck: [1621.6, 1052.45, 78.65, 27.8, 133, 8.2],
    Roof: [1620, 1053.5, 79.7, 51, 0, 73],
    Tracks: [1604, 1033, 77, 55, -30, 60],
    Trees: [1590.5, 1023.5, 93.13, 17, 57, 12],
  },
  seven: {
    Front: [1821.3, 404.7, 64.19, 18.5, -26, 8.2],
    Highway: [1821, 407, 65.1, 43, 73, 19],
    Roof: [1821, 407, 65.1, 51, 0, 73],
  },
};
function prepareLot(site) {
  lotIds.push(site.id);
  // The address may be in a parking lot. Frame the approved footprint
  // without implying which side is the entrance or faces a public road.
  if (!site.aim) {
    const bounds = range({ xy: surveys[site.id].outline });
    const x = (bounds.x1 + bounds.x2) / 2,
      y = (bounds.y1 + bounds.y2) / 2;
    site.aim = [x, y, world.grade(x, y) + 4];
  }
  site.camera ??= [43, 20, 0];
  const [distance, , angle] = site.camera;
  const views = Object.hasOwn(lotViews, site.id)
    ? lotViews[site.id]
    : {
        Oblique: [...site.aim, distance, angle + 45, 28],
        Reverse: [...site.aim, distance, angle + 180, 20],
        Roof: [...site.aim, Math.max(51, distance), 0, 73],
      };
  site.viewLabels = Object.keys(views);
  for (const [label, shot] of Object.entries(views))
    exteriorViews[site.id + "-" + label.toLowerCase()] = shot;
}
function exteriorView(id, snap = false) {
  const [e, n, z, dist, angle, tilt] = exteriorViews[id];
  if (id.startsWith("painted-"))
    controls.maxPolarAngle = [
      "painted-trees",
      "painted-upward",
      "painted-canopy",
    ].includes(id)
      ? 2.39
      : 1.43;
  aimHeight = z - world.grade(e, n);
  // On a narrow screen the camera backs up beyond the nearby fir.
  // Look farther east to keep the opening between the trunks.
  const heading = id === "painted-deck" && viewScale() > 1.1 ? 105 : angle;
  pose(
    new V(e, z, -n),
    dist * viewScale(),
    heading * rad,
    (90 - tilt) * rad,
    snap,
  );
}
function choose(id, snap = false) {
  const shot = Object.hasOwn(exteriorViews, id) ? id : null;
  if (shot) id = shot.split("-")[0];
  controls.maxPolarAngle = shot?.startsWith("entrance-") ? 1.76 : 1.43;
  const front = id === "frontage";
  const homes = id === "homes" || front;
  const a = sitesById.get(id) || sitesById.get("winding");
  station = null;
  route = false;
  $("#tip").hidden = true;
  active = a;
  forcedParcels = false;
  aimHeight = a.id === "entrance" ? 8 : 2;
  selection = parcelData.find((p) => p.id === a.apn);
  toggleScan(false);
  const [x, y, up] = a.aim || a.xy;
  const [r, tilt, angle] = a.camera;
  const center = new V(x, up ?? world.grade(x, y), -y);
  pose(
    center,
    Math.min(13450, r * viewScale()),
    angle * rad,
    (90 - tilt) * rad,
    snap,
  );
  for (const el of $$("nav button,.pin"))
    el.classList.toggle("active", el.dataset.place === a.id);
  history.replaceState(
    null,
    "",
    front ? "#frontage" : homes ? "#homes" : "#" + (shot || a.id),
  );
  if (w <= 700) collapse(true);
  $("aside").scrollTop = 0;
  detail();
  if (shot) exteriorView(shot, snap);
  if (homes) {
    const input = $("#inspector input");
    input.value = Math.round(
      (880 / surveys.winding.length) * (surveys.winding.profile.length - 1),
    );
    input.oninput();
    station = null;
    homesView(snap);
    if (front && models?.authored) {
      const report = models.reports.find((r) => r.id === 9588309);
      if (report?.openings?.length) {
        selection = parcelData.find((p) => belongs(p, ...report.xy));
        detail();
        viewFront(report, snap);
      }
    }
  }
  request();
}
function collapse(hide) {
  $("#places").hidden = hide;
  $("#collapse").textContent = hide ? "+" : "−";
  request();
}
function dialog(which) {
  const box = $("dialog section");
  box.replaceChildren();
  function add(tag, text) {
    const el = document.createElement(tag);
    el.textContent = text;
    box.append(el);
    return el;
  }
  function link(title, url) {
    const a = add("a", title + " ↗");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    box.append(document.createElement("br"));
  }
  function dossier(item) {
    const d = item.dossier;
    if (!d) return;
    const part = document.createElement("details");
    const label = document.createElement("summary");
    label.textContent = "Full survey and source register";
    part.append(label);
    for (const [heading, records] of [
      ["Observed evidence", d.observations],
      [
        "Measurements and estimates",
        Array.isArray(d.estimates)
          ? d.estimates
          : [d.estimates?.method].filter(Boolean),
      ],
      ["Permit history", d.permitHistory],
      ["Unresolved", d.questions || d.gaps],
    ]) {
      if (!Array.isArray(records) || !records.length) continue;
      const title = document.createElement("h3");
      title.textContent = heading;
      part.append(title);
      for (const r of records) {
        const value = typeof r === "string" ? r : r.text || r.value;
        if (value) {
          const para = document.createElement("p");
          para.textContent = value;
          part.append(para);
        }
      }
    }
    for (const r of d.sources || []) {
      if (!r.url?.startsWith("https:")) continue;
      const l = document.createElement("a");
      l.href = r.url;
      l.textContent = (r.label || r.title || r.id || "Source") + " ↗";
      l.target = "_blank";
      l.rel = "noopener noreferrer";
      part.append(l, document.createElement("br"));
    }
    box.append(part);
  }
  $("#modalTitle").textContent =
    which === "log"
      ? "Survey log"
      : which === "help"
        ? "Explore the terrain"
        : "Evidence · " + active.title;
  if (which === "log") {
    for (const item of panels.activity) {
      add("h3", item.title);
      add("p", item.text);
    }
    add(
      "p",
      data.parcelCount.toLocaleString() +
        " distinct parcel identifiers in the window. Counts include neighboring areas.",
    );
  } else if (which === "help") {
    add("h3", "Moving around");
    add(
      "p",
      `Drag to orbit. Shift-drag or right-drag to pan. Scroll or pinch to zoom. Use W A S D to move and 1–${Math.min(9, data.sites.length)} to visit places. Choose a lot for its county record. Escape clears the selection.`,
    );
    add("h3", "Survey layers");
    add(
      "p",
      "Landscape shows estimated materials on the measured terrain. Aerial shows the 2024 photography. Relief adds 20 m contours. Road widths and hard surfaces are estimates. Gray patches do not establish access. The camera uses grid north. Heights are NAVD88 metres. Road and water lines are map overlays. Parcel edges appear at neighborhood scale.",
    );
    add(
      "p",
      "Drag the profile slider to follow the road at ground elevation. A site trace shows the candidate roof edge and approximate driveway axis.",
    );
    add(
      "p",
      "Address stops show the surveyed lots. Other buildings use fitted roof planes or simpler massing. Doors, windows, trim and finishes are illustrative. A garage requires nearby pavement extending toward the wall. Select a parcel to see the evidence for its largest footprint. Where available, choose View LiDAR for direct returns. The upper neighborhood has documented gated access.",
    );
  } else {
    const item = panels[active.id];
    add("h3", active.type);
    add("p", active.summary);
    add(
      "div",
      active.lnglat[1].toFixed(6) +
        "° N · " +
        (-active.lnglat[0]).toFixed(6) +
        "° W",
    );
    if (active.apn) {
      add(
        "p",
        "APN " + active.apn + " · " + active.area.toLocaleString() + " m²",
      );
      link("Assessor map", active.map);
    }
    for (const text of item.facts) add("p", text);
    for (const [title, body] of item.sections || []) {
      add("h3", title);
      add("p", body);
    }
    add("h3", "Open work");
    add("p", active.next);
    for (const [title, url] of item.sources) link(title, url);
    dossier(item);
  }
  add("h3", "Sources and limits");
  add(
    "p",
    "USGS 3DEP · USDA NAIP, August 2024 · Placer County GIS · Microsoft US Building Footprints. Approximate context only. Access and lane permissions are not encoded.",
  );
  for (const [title, url] of panels.shared) link(title, url);
  $("dialog").showModal();
}
function prepareUI() {
  data.sites.forEach((a, i) => {
    const b = document.createElement("button");
    b.innerHTML =
      "<span>" +
      String(i + 1).padStart(2, "0") +
      "</span>" +
      a.title +
      '<i class="' +
      (panels[a.id].views?.length ? "verified" : "") +
      '"></i>';
    b.dataset.place = a.id;
    b.onclick = () => choose(a.id);
    $("nav").append(b);
    if (a.apn || a.id === "entrance") {
      const el = document.createElement("button");
      el.className = "pin";
      el.textContent = a.title;
      el.dataset.place = a.id;
      el.onclick = () => choose(a.id);
      $("#pins").append(el);
      pins.push({ a, el });
    }
  });
  $("#collapse").onclick = () => collapse(!$("#places").hidden);
  $("#close").onclick = () => $("dialog").close();
  $("#feed").onclick = () => dialog("log");
  $("#help").onclick = () => dialog("help");
  $("#north").onclick = () => face(0);
  $("#home").onclick = () => choose(active.id);
  $("#flat").onclick = () =>
    face(0, controls.getPolarAngle() < 0.05 ? 0.89 : 0.001);
  $("#plus").onclick = () => face(undefined, undefined, distance() * 0.57);
  $("#minus").onclick = () => face(undefined, undefined, distance() * 1.7);
  for (const b of $$("[data-layer]"))
    b.onclick = () => {
      const k = b.dataset.layer;
      if (k === "parcels" && inspectView(distance())) {
        forcedParcels = !parcelsOn(distance());
        state.parcels = forcedParcels;
      } else if (pointMode && ["trees", "buildings"].includes(k)) {
        toggleScan(false);
        state[k] = true;
        detail();
      } else state[k] = !state[k];
      request();
    };
  for (const [mode, id] of ["photo", "relief", "landscape"].entries())
    $("#" + id).onclick = () => {
      world.setMode(mode);
      syncWeather(world, models);
      for (const b of $$(".modes button")) {
        b.classList.toggle("on", b.id === id);
        b.setAttribute("aria-pressed", b.id === id);
      }
      request();
    };
  addEventListener("resize", resize);
  addEventListener("hashchange", () => choose(location.hash.slice(1)));
  controls.addEventListener("start", () => {
    flight = null;
    station = null;
    $("#tip").hidden = true;
  });
  controls.addEventListener("change", request);
  addEventListener("keydown", (e) => {
    if ($("dialog").open) return;
    if (e.key === "Escape") {
      route = false;
      station = null;
      selection = null;
      toggleScan(false);
      detail();
      request();
    }
    if (/^[1-9]$/.test(e.key) && data.sites[+e.key - 1])
      choose(data.sites[+e.key - 1].id);
    if (
      !e.metaKey &&
      !e.ctrlKey &&
      ["w", "a", "s", "d"].includes(e.key.toLowerCase())
    ) {
      flight = null;
      held.add(e.key.toLowerCase());
      request();
    }
  });
  addEventListener("keyup", (e) => held.delete(e.key.toLowerCase()));
  addEventListener("blur", () => held.clear());
  let down = null;
  canvas.addEventListener("pointerdown", (e) => {
    down = [e.clientX, e.clientY];
    $("#tip").hidden = true;
  });
  canvas.addEventListener("pointerup", (e) => {
    if (
      e.button === 0 &&
      down &&
      Math.hypot(e.clientX - down[0], e.clientY - down[1]) < 4
    ) {
      const p = pick(e);
      if (p) {
        route = false;
        station = null;
        const site = data.sites.find((a) => a.apn === p.id);
        if (site) choose(site.id);
        else {
          selection = p;
          toggleScan(false);
          detail();
          collapse(false);
        }
      } else {
        selection = null;
        detail();
      }
      request();
    }
    down = null;
  });
  canvas.addEventListener("pointerleave", () => ($("#tip").hidden = true));
  canvas.addEventListener("pointermove", (e) => {
    const tip = $("#tip");
    tip.hidden = true;
    if (e.buttons || distance() > 1800 || !state.parcels || flight) return;
    const p = pick(e);
    if (p) {
      tip.textContent = p.name || p.id;
      tip.style.left = Math.max(6, Math.min(w - 260, e.clientX + 14)) + "px";
      tip.style.top = Math.min(h - 60, e.clientY + 14) + "px";
      tip.hidden = false;
    }
  });
}
function inside(r, x, y) {
  let hit = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [a, b] = r[i],
      [c, d] = r[j];
    if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) hit = !hit;
  }
  return hit;
}
function belongs(p, x, y) {
  return (
    x >= p.x1 &&
    x <= p.x2 &&
    y >= p.y1 &&
    y <= p.y2 &&
    inside(p.rings[0], x, y) &&
    !p.rings.slice(1).some((r) => inside(r, x, y))
  );
}
function pick(e) {
  if (!ready || !state.parcels || distance() > 1800) return;
  pointer.set((e.clientX / w) * 2 - 1, 1 - (e.clientY / h) * 2);
  ray.setFromCamera(pointer, camera);
  const { origin: o, direction: d } = ray.ray;
  if (d.y >= 0) return;
  let t = 0;
  for (let i = 0; i < 60; i++) {
    const x = o.x + t * d.x,
      y = -o.z - t * d.z,
      dz = o.y + t * d.y - world.grade(x, y);
    if (Math.abs(dz) < 0.05) return parcelData.find((p) => belongs(p, x, y));
    t += dz / Math.max(0.5, -d.y);
  }
}
function project(x, y, dz = 0.3) {
  v.set(x, world.grade(x, y) + dz, -y).project(camera);
  if (v.z > 1 || v.z < -1) return false;
  v.x = ((v.x + 1) * w) / 2;
  v.y = ((1 - v.y) * h) / 2;
  return true;
}
function line(path) {
  let start = true;
  for (const p of path) {
    if (!project(p[0], p[1])) {
      start = true;
      continue;
    }
    if (start) context.moveTo(v.x, v.y);
    else context.lineTo(v.x, v.y);
    start = false;
  }
}
function stroke(color, width) {
  context.strokeStyle = color;
  context.lineWidth = width;
  context.stroke();
}
function intersects(p, x, y, d) {
  return p.x2 >= x - d && p.x1 <= x + d && p.y2 >= y - d && p.y1 <= y + d;
}
function drawOverlay(r) {
  const ctx = context,
    x = controls.target.x,
    y = -controls.target.z;
  ctx.clearRect(0, 0, w, h);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  if (parcelsOn(r) && r < 1800) {
    ctx.beginPath();
    for (const p of parcelData)
      if (intersects(p, x, y, 1.25 * r)) p.rings.forEach(line);
    stroke("rgba(255,249,211," + Math.min(0.44, (1800 - r) / 2400) + ")", 0.85);
  }
  if (selection && parcelsOn(r)) {
    ctx.beginPath();
    selection.rings.forEach(line);
    ctx.fillStyle = "#ffbf532e";
    if (r > 148 || route) ctx.fill("evenodd");
    stroke("#fff2b3", 2.2);
  }
  if (state.water) {
    ctx.beginPath();
    data.water.forEach((p) => line(p.xy));
    stroke("#6bdcffc9", 2.5);
  }
  if (inspectView(r)) {
    for (const { el } of pins) el.hidden = true;
    return;
  }
  if (state.roads) {
    for (let level = 0; level < 3; level++) {
      ctx.beginPath();
      for (const p of roads)
        if (
          p.level === level &&
          intersects(p, x, y, 2 * r) &&
          (r > 230 ||
            route ||
            !["WINDING CREEK RD", "PAINTED ROCK CT"].includes(p.name))
        )
          line(p.xy);
      const weight = [1.35, 2.3, 3.5][level] * Math.min(1, 3500 / r + 0.23);
      stroke("#28271e59", weight + 1.5);
      stroke(["#fff7dfb0", "#ffda92e0", "#ffac48"][level], weight);
    }
  }
  if (route && active.apn) {
    const s = surveys[active.id];
    ctx.beginPath();
    line(s.outline);
    stroke("#4a291bd1", 4);
    stroke("#ffcf84", 2);
    ctx.beginPath();
    line(s.profile);
    ctx.setLineDash([6, 5]);
    stroke("#223532", 4.3);
    stroke("#abffed", 2.3);
    ctx.setLineDash([]);
  }
  if (station && project(station[0], station[1])) {
    ctx.beginPath();
    ctx.arc(v.x, v.y, 6, 0, Math.PI * 2);
    ctx.fillStyle = "#df6c31";
    ctx.fill();
    stroke("#fff", 2.5);
  }
  const occupied = [];
  function place(px, py, width, height) {
    const x = px - width / 2,
      y = py - height / 2;
    if (
      x < 3 ||
      x + width > w - 4 ||
      y < 4 ||
      y + height > h - 43 ||
      occupied.some(
        (b) => x < b[2] && x + width > b[0] && y < b[3] && y + height > b[1],
      )
    )
      return false;
    occupied.push([x - 3, y - 3, x + width + 3, y + height + 3]);
    return true;
  }
  const a = $("aside").getBoundingClientRect();
  occupied.push(
    [0, 0, a.right + 3, a.bottom + 4],
    [w - 79, 0, w, 360],
    [w / 2 - 275, h - 94, w / 2 + 275, h],
  );
  for (const { a, el } of [...pins].sort(
    (p, q) => Number(q.a === active) - Number(p.a === active),
  )) {
    const [east, north] = a.xy;
    el.hidden =
      (a === active && (route || (a.apn && r < 148))) ||
      r > 5600 ||
      !project(east, north, 1) ||
      !place(v.x, v.y - 37, a.title.length * 7 + 23, 54);
    if (!el.hidden) {
      el.style.left = v.x + "px";
      el.style.top = v.y - 20 + "px";
    }
  }
  if (!state.roads || r < 100) return;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  for (const l of roadNames) {
    if (
      (r > 2200 && !l.major) ||
      (r > 5100 && !l.main) ||
      (!l.major && l.length < r * 0.12) ||
      !project(...l.xy)
    )
      continue;
    const font = l.main ? 13 : l.major ? 12 : 11;
    ctx.font = "600 " + font + "px -apple-system, sans-serif";
    const dy = v.y - 11;
    if (!place(v.x, dy, ctx.measureText(l.text).width + 10, font + 6)) continue;
    ctx.lineWidth = 3.3;
    ctx.strokeStyle = "#152723d9";
    ctx.strokeText(l.text, v.x, dy);
    ctx.fillStyle = l.main ? "#ffdfa2" : "#fffef2";
    ctx.fillText(l.text, v.x, dy);
  }
}
function range(p) {
  const path = p.rings?.[0] || p.xy;
  const x = path.map((v) => v[0]),
    y = path.map((v) => v[1]);
  Object.assign(p, {
    x1: Math.min(...x),
    x2: Math.max(...x),
    y1: Math.min(...y),
    y2: Math.max(...y),
  });
  return p;
}
let last = 0;
function frame(t) {
  queued = false;
  if (flight) move(t);
  const az = controls.getAzimuthalAngle(),
    r = distance();
  scene.fog.density =
    0.000038 + 0.000165 * (1 - T.MathUtils.smoothstep(r, 180, 2300));
  if (held.size) {
    const dx = held.has("d") - held.has("a"),
      dy = held.has("s") - held.has("w");
    const shift = new V(dx, 0, dy)
      .applyAxisAngle(new V(0, 1, 0), az)
      .multiplyScalar(Math.min(42, t - last) * r * 0.00056);
    camera.position.add(shift);
    controls.target.add(shift);
  }
  last = t;
  if (!flight) {
    const p = controls.target,
      old = p.clone();
    p.x = T.MathUtils.clamp(p.x, -7950, 2450);
    p.z = T.MathUtils.clamp(p.z, -3950, 2700);
    p.y = world.grade(p.x, -p.z) + (r < 300 ? aimHeight : 0);
    camera.position.add(p.clone().sub(old));
    camera.position.y = Math.max(
      camera.position.y,
      world.grade(camera.position.x, -camera.position.z) + 4,
    );
    controls.update();
  }
  camera.near = Math.max(0.36, r * 0.003);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
  if (models) {
    models.buildings.visible = state.buildings && !pointMode;
    if (models.driveways)
      models.driveways.visible = state.roads && !pointMode && world.mode !== 0;
    models.trees.visible = state.trees && !pointMode;
    if (models.trees.visible)
      updateForest(models.trees, controls.target, r, camera.position, camera);
  }
  if (windingMesh) windingMesh.visible = state.roads;
  if (roadMesh) roadMesh.visible = state.roads && world.mode !== 0;
  updateTerrain?.(camera.position);
  const { total, left, after } = loading();
  const amount = world.mode === 2 && !pointMode ? total : 0;
  if (updateTerrain && amount > 0 && !snowLoading) ensureSnow();
  updateLots?.(amount, climate.storm);
  updateShellSnow?.(amount, climate.storm, camera.position);
  updateSnow?.(
    camera.position,
    controls.target,
    amount ? climate.snow : 0,
    climate.storm,
    left,
    after,
  );
  const tracksOn =
    amount > 0 &&
    state.roads &&
    !!updateTrim &&
    !!updateSnow &&
    climate.traffic !== "none" &&
    r < 255;
  if (tracksOn && !updateTraffic)
    updateTraffic = roadTraffic(renderer, roads, surveys, models, world);
  updateTraffic?.(camera.position, controls.target, climate, tracksOn);
  updateTrim?.(camera.position);
  if (plants) {
    plants.visible = models.trees.visible && world.mode === 2 && r < 440;
    if (plants.visible)
      plants.userData.update(camera.position, climate.season, amount, camera);
  }
  sun.castShadow = r < 190 && !pointMode;
  if (sun.castShadow) {
    // The light is fixed while orbiting. Reuse the same projected map
    // until its casters, receiver area or footprint actually change.
    const extent = Math.max(46, 6 * Math.ceil((r * 0.86) / 6));
    const anchor = models?.trees.userData.anchor;
    const next = [
      extent,
      state.buildings,
      state.roads,
      state.trees,
      climate.season,
      amount,
      climate.storm,
      left,
      after,
      ...lotIds.map((id) => document.body.dataset[id]),
      models?.trees.userData.shadows,
      !!updateTrim,
    ].join("/");
    if (
      next !== shadowState ||
      sun.target.position.distanceToSquared(controls.target) > 9 ||
      (state.trees && anchor && !lastTrees.equals(anchor))
    ) {
      shadowState = next;
      if (anchor) lastTrees.copy(anchor);
      renderer.shadowMap.needsUpdate = true;
      if (sun.shadow.camera.right !== extent) {
        Object.assign(sun.shadow.camera, {
          left: -extent,
          right: extent,
          bottom: -extent,
          top: extent,
          near: 0.1,
          far: extent * 4 + 120,
        });
        sun.shadow.camera.updateProjectionMatrix();
      }
      sun.position
        .copy(controls.target)
        .addScaledVector(sunshine, Math.max(1, extent / 56));
      sun.target.position.copy(controls.target);
    }
  } else shadowState = "";
  animateTorch(t);
  renderer.render(scene, camera);
  drawOverlay(r);
  $("#north").style.transform = "rotate(" + az + "rad)";
  $("#flat").textContent = controls.getPolarAngle() < 0.05 ? "3D" : "2D";
  const unit = (2 * r * Math.tan((camera.fov * rad) / 2)) / h;
  const size =
    [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000, 2000, 5000]
      .filter((n) => n / unit < 113)
      .at(-1) || 1;
  $("#scale").textContent = size >= 1000 ? size / 1000 + " km" : size + " m";
  $("#scale").style.width = size / unit + "px";
  $("#elevation").textContent =
    Math.round(
      world.grade(controls.target.x, -controls.target.z) + 1800,
    ).toLocaleString() + " m elevation";
  for (const b of $$("[data-layer]")) {
    const k = b.dataset.layer,
      on =
        (k === "parcels" ? parcelsOn(r) : state[k]) &&
        !(pointMode && ["trees", "buildings"].includes(k));
    b.classList.toggle("on", on);
    b.setAttribute("aria-pressed", on);
  }
  if (flight || held.size) request();
}
function fail(e) {
  console.error(e);
  $("#loading").hidden = false;
  $("#loading").textContent = "Unable to load map data. Check the local build.";
}
function ensureSnow() {
  snowLoading = snowSurface(world)
    .then((update) => {
      updateSnow = update;
      document.body.dataset.snow = "ready";
      request();
    })
    .catch(fail);
}
async function boot() {
  resize();
  [data, panels, stats] = await Promise.all([
    json("map.json"),
    json("evidence.json"),
    json("estimates.json"),
    world.load(),
  ]);
  await Promise.all(
    data.sites.map(async (s) => {
      if (s.apn) surveys[s.id] = await json("lot/" + s.apn + ".json");
      else if (["winding", "olympic"].includes(s.id))
        surveys[s.id] = await json("street/" + s.id + ".json");
    }),
  );
  surveys.court = await json("street/court.json");
  for (const s of data.sites) {
    sitesById.set(s.id, s);
    if (s.apn) prepareLot(s);
  }
  for (const p of data.roads) {
    p.level = [
      "WINDING CREEK RD",
      "PAINTED ROCK CT",
      "OLYMPIC VALLEY RD",
    ].includes(p.name)
      ? 2
      : data.network.includes(p.name) || p.name === "RIVER RD"
        ? 1
        : 0;
    roads.push(range(p));
  }
  for (const l of data.labels) {
    l.main = [
      "WINDING CREEK RD",
      "PAINTED ROCK CT",
      "OLYMPIC VALLEY RD",
      "RIVER RD",
    ].includes(l.name);
    l.major = l.main || data.network.includes(l.name);
    l.text = l.name.toLowerCase().replace(/\b\w/g, (s) => s.toUpperCase());
    roadNames.push(l);
  }
  roadNames.sort(
    (a, b) => b.main - a.main || b.major - a.major || b.length - a.length,
  );
  camera.position.set(0, 1100, 450);
  controls.update();
  prepareUI();
  weatherControls(() => {
    if (world.mode !== 2) $("#landscape").click();
    syncWeather(world, models);
    request();
  });
  syncWeather(world, models);
  ready = true;
  choose(location.hash.slice(1), true);
  $("#loading").hidden = true;
  await new Promise(requestAnimationFrame);
  performance.mark("terrain");
  const refined = world.refine(controls.target);
  await Promise.all([
    refined,
    estimates(scene, world, refined).then((m) => {
      models = m;
      syncWeather(world, models);
      request();
    }),
    json("parcels.json").then((p) => {
      parcelData = p.map(range);
      selection = parcelData.find((p) => p.id === active.apn);
      request();
    }),
  ]);
  updateTerrain = terrainLod(world);
  if (climate.snow > 0) ensureSnow();
  updateLots = await lots(data.sites, models, camera, world, request);
  updateShellSnow = shellSnow(models);
  updateTrim = joinery(models, roads, world);
  const openings = models.reports.flatMap((r) => r.openings ?? []);
  document.body.dataset.entries = String(
    openings.filter((o) => !o.garage).length,
  );
  document.body.dataset.garages = String(
    openings.filter((o) => o.garage).length,
  );
  plants = understory(world, models, roads, data.water);
  scene.add(plants);
  roadMesh = streets(
    world,
    roads.filter(
      (r) => r.name !== "WINDING CREEK RD" && r.name !== "PAINTED ROCK CT",
    ),
  );
  windingMesh = winding(world, surveys, roads);
  for (const mesh of [
    roadMesh,
    ...windingMesh.children.filter((o) => o.isMesh),
  ])
    finishMaterial(mesh.material, "road");
  syncWeather(world, models);
  const towers = entrance(world);
  updateTorch = towers.userData.flame;
  windingMesh.add(towers, signals(world));
  windingMesh.traverse((o) => {
    if (o.isMesh) o.receiveShadow = true;
  });
  scene.add(windingMesh);
  scene.add(roadMesh);
  request();
  await new Promise(requestAnimationFrame);
  if (location.hash === "#frontage") choose("frontage", true);
  if (climate.snow > 0) await snowLoading;
  performance.mark("survey");
  document.body.dataset.ready = "true";
}
boot().catch(fail);
