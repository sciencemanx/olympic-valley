import assert from "node:assert/strict";
import { readFileSync, statSync, mkdirSync } from "node:fs";
import { chromium } from "playwright";
const read = (f) => JSON.parse(readFileSync(f, "utf8"));
const bytes = (file) => statSync("dist/" + file + ".bin").size;
const map = read("dist/map.json"),
  est = read("dist/estimates.json"),
  terrain = read("dist/terrain.json");
assert.deepEqual(
  map.sites.map((s) => s.id),
  ["winding", "painted", "seven", "entrance", "olympic", "valley"],
);
assert.deepEqual(est, read("surveys/measurements.json"));
assert.deepEqual(read("dist/network.json"), read("surveys/network.json"));
assert.equal(bytes("trees"), est.peaks * 20);
assert.equal(bytes("tops"), bytes("roof-colors") * 4);
assert.equal(
  map.parcelCount,
  new Set(read("dist/parcels.json").map((p) => p.id)).size,
);
for (const s of map.sites.filter((s) => s.apn)) {
  const lot = read("dist/lot/" + s.apn + ".json");
  assert.equal(lot.apn, s.apn);
  assert(est.priority.some((r) => r.id === lot.object));
  assert.equal(bytes(s.id), est[s.id] * 8);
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
    await p.waitForSelector('body[data-ready="true"]');
  };
  const click = async (q) => p.locator(q).click({ timeout: 4000 });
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
    await p.screenshot({ path: "work/qa/" + id + ".jpg", quality: 91 });
  };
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
    await capture(s.id);
    await click('#inspector button:has-text("Evidence")');
    assert((await p.locator("dialog").innerText()).includes("Open work"));
    await click("#close");
    if (s.apn) {
      assert((await p.locator("#inspector").innerText()).includes(s.apn));
      await click('#inspector button:has-text("Site trace")');
      await capture(s.id + "-trace");
      await click('#inspector button:has-text("Hide trace")');
      const loaded = p.waitForResponse(url + s.id + ".bin");
      await click('#inspector button:has-text("View LiDAR")');
      await loaded;
      await p.waitForFunction(() => document.body.dataset.scan === "ready");
      await capture(s.id + "-cloud");
      await click('#inspector button:has-text("Exit LiDAR")');
    }
    if (["winding", "painted", "olympic"].includes(s.id)) {
      const slider = p.locator("input[type=range]");
      await slider.focus();
      await slider.press("End");
      await settle();
      assert((await p.locator("output").innerText()).includes("elev."));
      await capture(s.id + "-end");
    }
  }
  await click("#relief");
  await click("[data-layer=water]");
  await capture("relief");
  await click("#photo");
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
  await go("painted");
  await p.mouse.move(853, 459);
  await p.locator("#tip").waitFor({ state: "visible", timeout: 4000 });
  assert((await p.locator("#tip").innerText()).includes("155 Painted Rock"));
  await p.mouse.click(853, 459);
  await settle();
  assert.equal(
    await p.locator("#inspector h3").textContent(),
    "155 Painted Rock Ct",
  );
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
  await capture("mobile-house");
  await click("#collapse");
  await capture("mobile-panel");
  assert.equal(
    await p.evaluate(() => document.documentElement.scrollWidth),
    390,
  );
  assert.deepEqual(errors, []);
  console.log(
    "Verified six stops, evidence, two scans, three profiles, toggles, picking, orbit, deep links and mobile layout.",
  );
} finally {
  await browser.close();
}
