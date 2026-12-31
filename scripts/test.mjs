import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { readFileSync, statSync, mkdirSync } from "node:fs";
import { build as store } from "./lots/096-230-036-000.mjs";
import { chromium } from "playwright";
for (const check of [
  "forest",
  "boughSnow",
  "understory",
  "terrain",
  "snow",
  "lotMaterials",
  "lotSnow",
  "shellSnow",
  "signals",
  "torch",
  "drivewayPaths",
  "traffic",
])
  await import("./tests/" + check + ".mjs");
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const bytes = (file) => statSync("dist/" + file + ".bin").size;
const map = read("dist/map.json"),
  est = read("dist/estimates.json"),
  terrain = read("dist/terrain.json");
const queue = read("surveys/queue.json"),
  ids = map.sites.map((s) => s.id),
  original = ["winding", "painted", "seven", "entrance", "olympic", "valley"],
  originalLots = new Set(["painted", "seven"]);
assert.deepEqual(ids, queue.map((s) => s.id));
assert.equal(new Set(ids).size, ids.length);
assert.deepEqual(ids.filter((id) => original.includes(id)), original);
for (const id of originalLots) assert(map.sites.find((s) => s.id === id)?.scan);
assert.deepEqual(est, read("surveys/measurements.json"));
assert.deepEqual(read("dist/network.json"), read("surveys/network.json"));
assert.equal(bytes("trees"), est.peaks * 20);
assert.equal(est.innerPeaks + est.outerPeaks, est.peaks);
assert.equal(est.surveyedCells, est.surveyCells);
assert.equal(est.surveyCells * 25 * 25, 70875000);
for (const [name, size] of [
  ["habitat", 3500 * 2250 * 4],
  ["paving", 7600 * 6750],
])
  assert.equal(gunzipSync(readFileSync("dist/" + name + ".gz")).length, size);
assert.equal(bytes("tops"), bytes("roof-colors") * 4);
assert.equal(bytes("sides"), bytes("wall-colors") * 4);
assert.equal(bytes("sides") * 4, bytes("facade") * 3);
assert.equal(bytes("sides") * 2, bytes("wall-uv") * 3);
assert.equal(bytes("tops") * 2, bytes("top-uv") * 3);
const reports = read("dist/buildings.json"),
  ranges = read("dist/ranges.json");
assert.equal(reports.length, est.buildings);
assert.equal(est.footprints, est.buildings + est.excluded.length);
assert.equal(Object.keys(ranges).length, reports.length);
const totals = [0, 0],
  methods = {};
for (const b of reports) {
  assert(b.eave <= b.peak && b.coverage >= 0 && b.coverage <= 1);
  if (["hip", "gable", "shed"].includes(b.method)) {
    assert(b.inliers >= 0.48 * b.samples && b.medianError <= 0.61);
  }
  methods[b.method] = (methods[b.method] || 0) + 1;
  ranges[b.id].forEach(([start, count], i) => {
    assert.equal(start, totals[i]);
    assert(count > 0 && count % 3 === 0);
    totals[i] += count;
  });
}
assert.deepEqual(methods, est.methods);
assert.deepEqual(
  totals.map((n) => n * 12),
  [bytes("tops"), bytes("sides")],
);
console.log("Checked all context models", methods);
assert.equal(
  map.parcelCount,
  new Set(read("dist/parcels.json").map((p) => p.id)).size,
);
const sha = (path) =>
  createHash("sha256").update(readFileSync(path)).digest("hex");
const evidence = read("dist/evidence.json");
for (const s of map.sites.filter(
  (s) => s.apn || ["winding", "entrance"].includes(s.id),
)) {
  const key = s.apn || s.id,
    r = read("reviews/" + key + ".json");
  assert.equal(r.approved, true);
  assert.equal(new Set([r.researcher, r.reviewer, r.builder]).size, 3);
  const base = "dossiers/" + (s.apn || "streets/" + s.id);
  for (const ext of ["md", "json"])
    assert.equal(sha(base + "." + ext), r.inputs[ext]);
  assert.deepEqual(evidence[s.id].dossier, read(base + ".json"));
}
const owners = read("surveys/owners.json").lot;
const authored = new Set();
for (const s of map.sites.filter((s) => s.apn)) {
  const lot = read("dist/lot/" + s.apn + ".json");
  assert.equal(lot.apn, s.apn);
  assert.equal(owners[s.apn].site, s.id);
  assert.equal(owners[s.apn].object, lot.object);
  assert(!authored.has(lot.object), "Duplicate footprint " + lot.object);
  authored.add(lot.object);
  // Every detailed lot replaces its own existing roof and wall ranges.
  // The release's priority sample is a subset of the full survey.
  assert(ranges[lot.object] && reports.some((r) => r.id === lot.object));
  if (originalLots.has(s.id))
    assert(est.priority.some((r) => r.id === lot.object));
  const dir = "dist/lot/" + s.apn + "/",
    model = read(dir + "model.json");
  assert(model, "Unpublished lot " + s.apn);
  assert.equal(model.apn, s.apn);
  assert.equal(model.object, lot.object);
  assert.deepEqual(
    model.levels.map((l) => l.distance),
    [0, 180, 500, 1400],
  );
  for (const l of model.levels) {
    assert.equal(sha(dir + l.file), l.sha256);
    assert.equal(statSync(dir + l.file).size, l.bytes);
  }
  assert.deepEqual(s.scan, queue.find((q) => q.id === s.id).scan);
  if (s.scan) {
    assert(est[s.id] > 0);
    assert.equal(bytes(s.id), est[s.id] * 8);
  }
}
// Two independently transformed panels use the same red face material.
// A merge keyed only on material loses the diagonal on the highway sign.
for (const lod of [0, 1, 2]) {
  const model = store({ grade: () => 62, lod });
  for (const name of ["Fascia sign", "Highway sign"]) {
    const panel = model.getObjectByName(name);
    const slash = panel.children.filter(
      (o) => o.material.color.getHex() === 0xcd1434,
    );
    assert.equal(slash.length, 1);
    assert.equal(slash[0].geometry.attributes.position.count, 9);
  }
}
const n = terrain.n,
  base = values("base");
// Read through byteOffset in case the file library pools a buffer.
function values(key) {
  const data = readFileSync("dist/" + key + ".bin");
  return new Uint16Array(data.buffer, data.byteOffset, data.byteLength / 2);
}
for (const [key, m] of Object.entries(terrain.tiles)) {
  const [row, col] = key.split("-").map(Number),
    tile = values(key);
  assert.equal(tile.length, (m + 1) ** 2);
  for (let j = 0; j <= n; j++)
    for (const [x, y] of [
      [j, 0],
      [j, n],
      [0, j],
      [n, j],
    ]) {
      const a = base[(row * n + y) * (terrain.cols * n + 1) + col * n + x];
      const b = tile[((y * m) / n) * (m + 1) + (x * m) / n];
      assert.equal(a, b, "height seam " + key);
    }
}
console.log("Verified terrain seams, network, site packets and scan counts.");
const errors = [],
  url = "http://127.0.0.1:8878/";
const browser = await chromium.launch({
  channel: process.env.CHROME_CHANNEL || "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1440, height: 920 },
    reducedMotion: "reduce",
  });
  p.on("pageerror", (e) => errors.push(String(e)));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  p.on("response", (r) => {
    if (r.status() >= 400) errors.push(r.url());
  });
  p.on("request", (r) => {
    if (!r.url().startsWith(url) && !r.url().startsWith("data:"))
      errors.push("unexpected request " + r.url());
  });
  const go = async (id) => {
    await p.goto("about:blank");
    await p.goto(url + "#" + id);
    await p.waitForSelector('body[data-ready="true"]', { timeout: 75000 });
  };
  const click = async (q) => p.locator(q).click({ timeout: 14000 });
  const settle = async () =>
    p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(() => done())),
        ),
    );
  mkdirSync("work/qa", { recursive: true });
  const capture = async (id) => {
    await settle();
    assert.equal(errors.length, 0, errors.slice(-1)[0]);
    await p.screenshot({ path: "work/qa/" + id + ".jpg", quality: 91 });
  };
  const waitLod = async (id, lod) =>
    p.waitForFunction(
      ([id, lod]) => document.body.dataset[id] === String(lod),
      [id, lod],
      { timeout: 12000 },
    );
  await go("winding");
  console.log(
    "Time from navigation in ms",
    await p.evaluate(() =>
      performance
        .getEntriesByType("mark")
        .map((m) => [m.name, Math.round(m.startTime)]),
    ),
  );
  for (const s of map.sites) {
    await click("nav button[data-place=" + s.id + "]");
    assert.equal(await p.locator("#inspector h3").textContent(), s.title);
    assert(p.url().endsWith("#" + s.id));
    if (s.apn) await waitLod(s.id, 0);
    await capture(s.id);
    await click('#inspector button:has-text("Evidence")');
    assert((await p.locator("dialog").innerText()).includes("Open work"));
    if (evidence[s.id].dossier) {
      await click("dialog details summary");
      assert(
        (await p.locator("dialog details").innerText()).includes(
          "Observed evidence",
        ),
      );
      assert((await p.locator("dialog details a").count()) >= 2);
    }
    await click("#close");
    if (evidence[s.id].dossier) {
      const views = await p.locator("#inspector .viewpoints button").all();
      assert.equal(
        views.length,
        s.id === "entrance"
          ? 8
          : s.id === "painted"
            ? 5
            : s.id === "winding"
              ? 4
              : 3,
      );
      for (const v of views) {
        await v.click();
        const label = await v.innerText();
        if (
          s.id === "entrance" &&
          ["Torch", "Signals", "Southbound", "Island", "Exit"].includes(label)
        ) {
          const key =
            label === "Island"
              ? "west"
              : label === "Exit"
                ? "east"
                : label.toLowerCase();
          assert.equal(new URL(p.url()).hash, "#entrance-" + key);
        }
        if (s.apn)
          assert.equal(
            new URL(p.url()).hash,
            "#" + s.id + "-" + label.toLowerCase(),
          );
        await capture(s.id + "-" + label);
        if (s.id === "entrance" && label === "Torch") {
          assert.equal(
            await p.locator("#flame").getAttribute("aria-pressed"),
            "true",
          );
          await click("#flame");
          assert.equal(new URL(p.url()).searchParams.get("flame"), "0");
          await capture("entrance-unlit");
          assert.notEqual(
            sha("work/qa/entrance-unlit.jpg"),
            sha("work/qa/entrance-Torch.jpg"),
          );
          await click("#flame");
          assert(!new URL(p.url()).searchParams.has("flame"));
        }
      }
      await click("#home");
      await settle();
    }
    if (s.apn) {
      // Keep the original orbits and choose distances inside each LOD
      // band for other lots, whose home cameras may be closer or farther.
      const steps = originalLots.has(s.id)
        ? [3, 5, 7]
        : [300, 800, 2100].map((distance) =>
            Math.round(Math.log(distance / (s.camera?.[0] ?? 43)) / Math.log(1.7)),
          );
      let zoom = 0;
      for (const [index, target] of steps.entries()) {
        const level = index + 1;
        for (; zoom < target; zoom++) {
          await click("#minus");
          await settle();
        }
        await waitLod(s.id, level);
        await capture(s.id + "-lod" + level);
      }
      await click("#home");
      await waitLod(s.id, 0);
    }
    console.log("Verified " + s.id);
    if (s.apn) {
      assert((await p.locator("#inspector").innerText()).includes(s.apn));
      await click('#inspector button:has-text("Site trace")');
      await capture(s.id + "-trace");
      await click('#inspector button:has-text("Hide trace")');
      const lidar = '#inspector button:has-text("View LiDAR")';
      if (s.scan) {
        const loaded = p.waitForResponse(url + s.id + ".bin");
        await click(lidar);
        await loaded;
        await p.waitForFunction(() => document.body.dataset.scan === "ready");
        await capture(s.id + "-cloud");
        await click('#inspector button:has-text("Exit LiDAR")');
      } else assert.equal(await p.locator(lidar).count(), 0);
    }
    if (["winding", "painted", "olympic"].includes(s.id)) {
      const slider = p.locator("#inspector input[type=range]");
      await slider.focus();
      await slider.press("End");
      await settle();
      assert(
        (await p.locator(".profile output").innerText()).includes("elev."),
      );
      await capture(s.id + "-end");
    }
  }
  assert.equal(
    await p.locator("#landscape").getAttribute("aria-pressed"),
    "true",
  );
  await click("#relief");
  await click("[data-layer=water]");
  await capture("relief");
  await click("#photo");
  await capture("aerial");
  assert.equal(await p.locator("#photo").getAttribute("aria-pressed"), "true");
  await click("#landscape");
  assert.equal(
    await p.locator("#landscape").getAttribute("aria-pressed"),
    "true",
  );
  await click("#feed");
  await click("#close");
  await click("#flat");
  await settle();
  assert.equal(await p.locator("#flat").textContent(), "3D");
  for (const name of ["trees", "buildings", "roads", "parcels"]) {
    const b = p.locator("[data-layer=" + name + "]");
    await b.click();
    await settle();
    assert.equal(await b.getAttribute("aria-pressed"), "false");
    await b.click();
  }
  await go("homes");
  assert(p.url().endsWith("#homes"));
  await capture("homes");
  await p.mouse.click(815, 390);
  await settle();
  assert((await p.locator("#inspector").innerText()).includes("illustrative"));
  await click('#inspector button:has-text("Frame building")');
  await capture("frame-building");
  await go("frontage");
  const counts = await p.evaluate(() => [
    +document.body.dataset.entries,
    +document.body.dataset.garages,
  ]);
  assert(counts[0] > 900 && counts[1] > 100 && counts[1] < counts[0]);
  assert(
    (await p.locator("#inspector").innerText()).includes("likely driveway"),
  );
  console.log("Estimated entry and garage counts", counts);
  await capture("frontage");
  await click("#weather");
  await click("[data-season=winter]");
  assert.equal(await p.locator("#snow").inputValue(), "85");
  await p.locator("#snow").press("End");
  assert(new URL(p.url()).searchParams.get("snow") === "100");
  await click("#weather");
  await p.waitForSelector("body[data-snow=ready]");
  await capture("winter");
  await click("#weather");
  for (const key of ["shed", "light", "heavy", "auto"]) {
    const selector = "[data-canopy=" + key + "]";
    await click(selector);
    assert.equal(
      await p.locator(selector).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(new URL(p.url()).searchParams.get("canopy") ?? "auto", key);
    assert.equal(await p.locator("#snow").inputValue(), "100");
  }
  for (const key of ["fresh", "drift", "thaw", "plowed"]) {
    const selector = "[data-storm=" + key + "]";
    await click(selector);
    assert.equal(
      await p.locator(selector).getAttribute("aria-pressed"),
      "true",
    );
    assert.equal(new URL(p.url()).searchParams.get("storm") ?? "plowed", key);
    assert.equal(await p.locator("#pass").isVisible(), key === "plowed");
  }
  for (const [key, limit] of [
    ["residual", 60],
    ["refill", 40],
  ]) {
    await p.locator("#" + key).press("End");
    assert.equal(new URL(p.url()).searchParams.get(key), String(limit));
  }
  for (const key of ["light", "busy", "none", "regular"]) {
    await click("[data-traffic=" + key + "]");
    assert.equal(
      new URL(p.url()).searchParams.get("traffic") ?? "regular",
      key,
    );
    assert.equal(await p.locator("#trackAge").isVisible(), key !== "none");
  }
  for (const key of ["recent", "earlier", "during"]) {
    await click("[data-timing=" + key + "]");
    assert.equal(new URL(p.url()).searchParams.get("timing") ?? "during", key);
  }
  await p.locator("#snow").press("Home");
  assert(!(await p.locator("#tracks").isVisible()));
  assert(!(await p.locator("#canopy").isVisible()));
  assert(!(await p.locator("#pass").isVisible()));
  assert(!new URL(p.url()).searchParams.has("refill"));
  await click("[data-season=summer]");
  await click("#weather");
  assert(!new URL(p.url()).searchParams.has("season"));
  await go("painted-front");
  await waitLod("painted", 0);
  assert.equal(new URL(p.url()).hash, "#painted-front");
  await click("[data-layer=buildings]");
  await capture("painted-drive");
  await click("[data-layer=buildings]");
  await click("#home");
  await settle();
  await waitLod("painted", 0);
  await click("#flat");
  await settle();
  await p.mouse.move(853, 459);
  await p.locator("#tip").waitFor({ state: "visible", timeout: 4000 });
  assert((await p.locator("#tip").innerText()).includes("155 Painted Rock"));
  await p.mouse.click(853, 459);
  await settle();
  assert.equal(
    await p.locator("#inspector h3").textContent(),
    "155 Painted Rock Ct",
  );
  await click("#home");
  await settle();
  await p.mouse.move(815, 580);
  await p.mouse.down();
  await p.mouse.move(910, 612, { steps: 4 });
  await p.mouse.up();
  await settle();
  assert.notEqual(
    await p.locator("#north").getAttribute("style"),
    "transform: rotate(0rad);",
  );
  await p.setViewportSize({ width: 390, height: 844 });
  await go("winding");
  await capture("mobile");
  await click("#collapse");
  await click("nav [data-place=painted]");
  await waitLod("painted", 0);
  await capture("mobile-house");
  await click("#collapse");
  await capture("mobile-panel");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  await click("nav [data-place=entrance]");
  await capture("mobile-entrance");
  await click("#collapse");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    `Verified ${map.sites.length} stops, evidence, ${map.sites.filter((s) => s.scan).length} scans, three profiles, toggles, picking, orbit, deep links and mobile layout.`,
  );
} finally {
  await browser.close();
}
