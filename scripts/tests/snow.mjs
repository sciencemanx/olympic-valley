import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { createHash } from "node:crypto";
import { Vector4 } from "three";
import { rings, snowWeights } from "../../src/snow.js";
import { loading } from "../../src/weather.js";
const info = JSON.parse(readFileSync("dist/snow.json"));
assert.deepEqual(info.scenarios, ["fresh", "plowed", "drift", "thaw"]);
assert.deepEqual(
  info.grids.map((g) => g.key),
  ["frame", "east", "court", "store"],
);
let court;
for (const grid of info.grids) {
  const blob = readFileSync("dist/snow-" + grid.key + ".gz");
  assert.equal(createHash("sha256").update(blob).digest("hex"), grid.sha256);
  const data = gunzipSync(blob);
  assert.equal(data.length, grid.w * grid.h * 4);
  assert(!data.includes(255));
  const { budget } = grid;
  assert(
    budget.residualKg.every((r) => Math.abs(r) / budget.receivedKg < 2e-6),
  );
  assert(budget.plowedKg > 0 && budget.meltKg > 0);
  if (grid.key === "court")
    court = (e, n) => {
      const i =
        (Math.floor((grid.y - n) / grid.step) * grid.w +
          Math.floor((e - grid.x) / grid.step)) *
        4;
      return new Vector4().fromArray(data, i).multiplyScalar(1 / 255);
    };
}
const depth = (point, residual = 0, refill = 0) => {
  const { left, after } = loading({
    storm: "plowed",
    snow: 0.64,
    residual,
    refill,
  });
  return point.dot(
    snowWeights(new Vector4(), info, "plowed", 0.64, left, after),
  );
};
for (const lane of [court(1607, 1041), court(1607, 1031)]) {
  assert(depth(lane) < 0.015);
  assert(depth(lane, 20) > 0.035);
  assert(depth(lane, 20, 12) > depth(lane, 20) + 0.045);
  for (const bank of [court(1603, 1041), court(1610, 1041)]) {
    assert(depth(bank) > 0.55);
    assert(depth(bank) > depth(bank, 20));
    assert(depth(bank, 20, 12) > depth(bank, 20));
    assert(depth(bank, 20, 12) > depth(lane, 20, 12) + 0.33);
  }
}
assert.equal(
  loading({ storm: "thaw", snow: 0.6, residual: 30, refill: 40 }).total,
  0.6,
);
assert.equal(
  loading({ storm: "plowed", snow: 0, residual: 30, refill: 40 }).total,
  0,
);
// Weld projected edges across adjacent clipmap levels, independent of index offsets.
const g = rings(),
  pos = g.attributes.position,
  index = g.index.array;
const edges = new Set();
const id = (i) => (pos.getX(i) * 8 + 2304) * 5000 + pos.getZ(i) * 8 + 2304;
let area = 0;
for (let k = 0; k < index.length; k += 3) {
  const [a, b, c] = index.subarray(k, k + 3);
  const dx = (i) => pos.getX(i) - pos.getX(a),
    dz = (i) => pos.getZ(i) - pos.getZ(a);
  const twiceArea = dz(b) * dx(c) - dx(b) * dz(c);
  assert(twiceArea > 0);
  area += twiceArea / 2;
  for (const [j, l] of [
    [a, b],
    [b, c],
    [c, a],
  ]) {
    const f = id(j) * 25e6 + id(l),
      r = id(l) * 25e6 + id(j);
    if (!edges.delete(r)) {
      assert(!edges.has(f));
      edges.add(f);
    }
  }
}
assert.equal(area, 576 ** 2);
assert.equal(edges.size, 144 * 4);
console.log(
  "Verified four depth fields, snow budgets, post-pass accumulation, bank profiles and ring seams.",
);

// Optional GPU regression against the local viewer. Keep a fixed patch of
// open meadow centered while the snow mesh flattens into the terrain.
// Synthetic geometry and road, crown and building shadows are excluded.
if (process.argv.includes("--visual")) {
  const { chromium } = await import("playwright");
  const browser = await chromium.launch({
    channel: "chrome",
    args: ["--enable-unsafe-swiftshader"],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 480, height: 320 },
      reducedMotion: "reduce",
    });
    const base = "http://127.0.0.1:8878/";
    const errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    page.on("console", (e) => {
      if (e.type() === "error") errors.push(e.text());
    });
    for (const name of ["ground.js", "snow.js", "terrainLod.js"]) {
      await page.route(base + name, (r) => r.fulfill({ path: "src/" + name }));
    }
    await page.route(base + "app.js", (r) =>
      r.fulfill({
        contentType: "text/javascript",
        body:
          readFileSync("dist/app.js", "utf8") +
          `
        window.snowSweep=(storm,snow)=>{
          climate.storm=storm;climate.snow=snow;
          syncWeather(world,models);
          for(const child of scene.children){
            child.visible=child.isLight||child.name==="Terrain"||child.name==="Settled snow";
          }
          sun.castShadow=false;
          camera.clearViewOffset();
          const at=new V(160,world.grade(160,50),-50);
          const {left,after}=loading();
          const gl=renderer.getContext();
          const box=20, rgba=new Uint8Array(box*box*4);
          return [116,152,175,190,200,205,210,215,220,235,260].map(distance=>{
            camera.position.setFromSphericalCoords(distance,.21,.04*distance).add(at);
            camera.lookAt(at);
            camera.updateMatrixWorld();
            updateTerrain(camera.position);
            updateSnow(camera.position,at,climate.snow,climate.storm,left,after);
            renderer.render(scene,camera);
            gl.readPixels((gl.drawingBufferWidth-box)/2,(gl.drawingBufferHeight-box)/2,
              box,box,gl.RGBA,gl.UNSIGNED_BYTE,rgba);
            let luma=0;
            for(let i=0;i<rgba.length;i+=4)
              luma+=.2126*rgba[i]+.7152*rgba[i+1]+.0722*rgba[i+2];
            return Math.round(luma/(box*box));
          });
        };
      `,
      }),
    );
    await page.goto(
      base +
        "?season=winter&snow=64&residual=47&refill=3&traffic=busy&timing=recent#painted-tracks",
    );
    await page.waitForSelector("body[data-ready=true][data-snow=ready]", {
      timeout: 90000,
    });
    const profiles = await page.evaluate(() => ({
      plowed: window.snowSweep("plowed", 0.64),
      thin: window.snowSweep("fresh", 0.08),
      drift: window.snowSweep("drift", 0.68),
      thaw: window.snowSweep("thaw", 0.64),
    }));
    assert.deepEqual(errors, []);
    console.log("Meadow luma from 116 to 260 m", profiles);
    for (const [caseName, samples] of Object.entries(profiles)) {
      assert(
        Math.min(...samples) > 140 &&
          Math.max(...samples) - Math.min(...samples) < 10,
        "Moving snow band in " +
          caseName +
          " at 116–260 m: " +
          samples.join(", "),
      );
    }
    assert(
      profiles.plowed[0] - profiles.thin[0] > 20,
      "Thin ice should still be darker than deep powder",
    );
  } finally {
    await browser.close();
  }
}
