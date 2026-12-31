// Run npm run package:models first. No GIS layers or HTTP server needed.
import { chromium } from "playwright";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { mkdirSync } from "node:fs";

const browser = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    offline: true,
    viewport: { width: 1320, height: 820 },
  });
  const issues = [];
  page.on("request", (r) => {
    if (/^https?:/.test(r.url())) issues.push(r.url().slice(0, 200));
  });
  page.on("pageerror", (e) => issues.push(e.message.slice(0, 300)));
  page.on("console", (msg) => {
    if (msg.type() === "error") issues.push(msg.text().slice(0, 300));
  });
  await page.goto(pathToFileURL("outputs/Olympic-Valley-Models.html").href);
  await page.waitForFunction(
    () =>
      document.getElementById("status").hidden ||
      document.getElementById("status").textContent.includes("Could not"),
  );
  assert.deepEqual(issues, []);
  mkdirSync("work/qa", { recursive: true });
  for (const key of ["painted", "seven"]) {
    await page.locator('[data-model="' + key + '"]').click();
    for (const level of [0, 1, 2, 3]) {
      const button = page.locator('[data-lod="' + level + '"]');
      await button.click();
      assert.equal(await button.getAttribute("aria-pressed"), "true");
      const stats = await page.locator("#stats").textContent();
      assert.match(stats, /triangles.*finishes/);
      console.log(key, level, stats);
      if (level === 0) {
        await page.screenshot({
          path: "work/qa/standalone-" + key + ".jpg",
          quality: 91,
        });
        await page.selectOption("#finish", "glass");
        assert.match(await page.textContent("#properties"), /Roughness 0.085/);
        await page.selectOption("#finish", "");
        await page.click('[data-view="rear"]');
        await page.click('[data-view="front"]');
      }
    }
    await page.locator('[data-lod="0"]').click();
  }
  assert.deepEqual(issues, []);
  console.log(
    "Both example buildings loaded offline with no network requests.",
  );
} finally {
  await browser.close();
}
