import { lotSnow } from "./lotSnow.js";
import { shelter } from "./shelter.js";
import { Group } from "three";
import { finishMaterial } from "./weather.js";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { json } from "./world.js";

// Keep each estimate visible until its local replacement is decoded.
export async function lots(sites, models, camera, terrain, request) {
  const root = models.buildings;
  const aprons = new Group();
  models.driveways = aprons;
  terrain.scene.add(aprons);
  const drives = new WeakMap();
  const ranges = await json("ranges.json");
  const entries = [];
  const loader = new GLTFLoader();
  for (const s of sites.filter((s) => s.apn)) {
    const dir = "lot/" + s.apn + "/";
    const manifest = await json(dir + "model.json");
    if (!manifest) continue;
    if (manifest.apn !== s.apn || !ranges[manifest.object])
      throw Error("Model does not match the lot survey");
    const [x, y] = s.aim || s.center;
    entries.push({
      s,
      dir,
      manifest,
      x,
      y,
      z: terrain.grade(x, y) + 4,
      loaded: new Map(),
    });
  }
  // The shared mesh has nonindexed contiguous triangle runs per candidate.
  models.authored = new Set(entries.map((e) => e.manifest.object));
  models.ranges = ranges;
  const base = [models.tops, models.sides];
  function mask() {
    base.forEach((obj, index) => {
      const g = obj.geometry;
      if (!Array.isArray(obj.material)) obj.material = [obj.material];
      g.clearGroups();
      let start = 0;
      const cuts = entries
        .filter((e) => e.current)
        .map((e) => ranges[e.manifest.object][index])
        .sort((a, b) => a[0] - b[0]);
      for (const [a, n] of cuts) {
        if (a > start) g.addGroup(start, a - start, 0);
        start = a + n;
      }
      if (start < g.attributes.position.count)
        g.addGroup(start, g.attributes.position.count - start, 0);
    });
  }
  function display(e, obj, lod) {
    if (e.current === obj) return;
    if (e.current) {
      e.current.visible = false;
      if (drives.has(e.current)) drives.get(e.current).visible = false;
    }
    if (drives.has(obj)) drives.get(obj).visible = true;
    const first = !e.current;
    e.current = obj;
    obj.visible = true;
    if (first) mask();
    document.body.dataset[e.s.id] = String(lod);
  }
  const mantles = new WeakMap();
  function update(amount, storm) {
    for (const e of entries) {
      const p = camera.position,
        d = Math.hypot(p.x - e.x, p.y - e.z, p.z + e.y);
      const lod = e.manifest.levels.findLastIndex((l) => d >= l.distance);
      const l = e.manifest.levels[lod];
      if (e.loaded.has(lod)) {
        const obj = e.loaded.get(lod);
        display(e, obj, lod);
        if (lod < 3) {
          if (amount > 0.001 && !mantles.has(obj)) {
            const snow = lotSnow(obj, lod);
            mantles.set(obj, snow);
            obj.add(snow);
          }
          mantles.get(obj)?.userData.update?.(amount, storm);
        }
      } else if (!e.pending && e.failedLod !== lod) {
        e.pending = true;
        loader
          .loadAsync(e.dir + l.file)
          .then(({ scene }) => {
            scene.visible = false;
            const shade = lod < 2 ? shelter(scene) : null;
            scene.traverse((o) => {
              if (o.isMesh) {
                const layer = o.userData.lotLayer || o.name;
                const kind = /roof/i.test(layer)
                  ? "roof"
                  : layer === "Forecourt"
                    ? "forecourt"
                    : /driveway/i.test(layer)
                      ? "apron"
                      : "lot";
                o.material = finishMaterial(
                  o.material.clone(),
                  kind === "roof" && lod < 3 ? "covered" : kind,
                  shade,
                );
                o.castShadow = true;
                o.receiveShadow = true;
              }
            });
            const drive = scene.getObjectByName("Driveway");
            if (drive) {
              drives.set(scene, drive);
              drive.visible = false;
              aprons.add(drive);
            }
            root.add(scene);
            e.loaded.set(lod, scene);
            e.pending = false;
            e.failures = 0;
            e.failedLod = null;
            request();
          })
          .catch((err) => {
            // Keep the estimate or last good mesh. Limit retries for a missing file.
            e.failures = (e.failures || 0) + 1;
            if (e.failures <= 2) {
              setTimeout(() => {
                e.pending = false;
                request();
              }, 500 * e.failures);
              return;
            }
            e.pending = false;
            e.failedLod = lod;
            console.error(err);
            document.querySelector("#loading").hidden = false;
            document.querySelector("#loading").textContent =
              "Lot unavailable · " + e.s.title;
          });
      }
    }
  }
  return update;
}
