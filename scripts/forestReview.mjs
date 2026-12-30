import { chromium } from "playwright";
import { mkdirSync, readFileSync, existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
// Take the same cameras through the local world with a pinned source or a
// working copy. The data, public viewer and user's open tab stay untouched.
const root = "work/tree-review/" + (process.argv[2] || "candidate"),
  src = process.env.BASE_SRC || "dist";
mkdirSync(root, { recursive: true });
const base = "http://127.0.0.1:8878/";
const b = await chromium.launch({
  channel: "chrome",
  args: ["--enable-unsafe-swiftshader", "--enable-gpu"],
});
try {
  const p = await b.newPage({
    viewport: { width: 1280, height: 800 },
    deviceScaleFactor: +(process.env.DPR || 1),
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.stack));
  p.on("console", (m) => {
    if (m.type() === "error") {
      errors.push(m.text());
      console.log(m.text().slice(-1800));
    }
  });
  await p.route(base + "**", (route) => {
    const key =
        new URL(route.request().url()).pathname.slice(1) || "index.html",
      file = src + "/" + key;
    if (key === "app.js")
      return route.fulfill({
        contentType: "text/javascript",
        body:
          readFileSync(file, "utf8") +
          `
     window.showForest=(spec)=>{
       const [x,n,up,r,az,tilt]=spec;
       camera.clearViewOffset();offset=0;controls.maxPolarAngle=2.48;
       aimHeight=up;
       pose(new V(x,world.grade(x,n)+up,-n),r,az*rad,(90-tilt)*rad,true);
     };
     window.sweepForest=async(spec,count)=>{
       const [x,n,up,r,az]=spec;
       const frames=[],primitives=[];
       controls.removeEventListener("change",request);
       let t=0;
       for(let i=-10;i<=count;i++){
         const now=await new Promise(resolve=>requestAnimationFrame(resolve));
         if(i>0){frames.push(+((now-t).toFixed(2)));const {triangles,points,calls}=renderer.info.render;primitives.push({triangles,points,calls})}
         const a=Math.max(0,i)/count;
         camera.position.setFromSphericalCoords(r,(79-78*a)*rad,(az+60*a)*rad).add(controls.target);controls.update();frame(now);t=now;
       }
       controls.addEventListener("change",request);
       const q=(arr,v)=>[...arr].sort((a,b)=>a-b)[Math.floor(v*(arr.length-1))];
       const gl=renderer.getContext(),debug=gl.getExtension("WEBGL_debug_renderer_info");
       return {gpu:debug?gl.getParameter(debug.UNMASKED_RENDERER_WEBGL):"unknown",buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],ms50:q(frames,.5),ms95:q(frames,.95),ms99:q(frames,.99),...Object.fromEntries(["triangles","points","calls"].map(k=>[k,q(primitives.map(g=>g[k]),.5)])),frames}
     }
   `,
      });
    if (existsSync(file)) return route.fulfill({ path: file });
    return route.continue();
  });
  const params =
    process.env.CONDITIONS ||
    "season=winter&snow=64&residual=47&refill=3&traffic=busy&timing=recent";
  await p.goto(base + "?" + params + "#painted-tracks");
  await p.waitForSelector("body[data-ready=true]", { timeout: 90000 });
  await p.addStyleTag({
    content:
      "body > :not(main),main > :not(#map) {visibility:hidden!important}",
  });
  const shots = {
    upward: [1590.5, 1023.5, 15, 14, 57, -25],
    branches: [1591, 1023, 18, 19, 144, -36],
    close: [1590.5, 1023.5, 15, 17, 57, 12],
    drive: [1604, 1033, 0, 55, -30, 60],
    approach: [1603, 1050, 11, 74, -28, 15],
    slope: [1568, 1043, 10, 130, 12, 34],
    side: [1598, 1034, 10, 229, -30, 11],
    oblique: [1598, 1034, 10, 229, -30, 49],
    top: [1598, 1034, 10, 229, -30, 89],
    bend: [1330, 800, 10, 370, -55, 68],
    wide: [1598, 1034, 2, 540, -30, 85],
    ridge: [920, 970, 0, 1070, 9, 35],
  };
  const results = {};
  for (const name of process.argv.length > 3
    ? process.argv.slice(3)
    : Object.keys(shots)) {
    const spec = shots[name];
    assert(spec);
    await p.evaluate((s) => window.showForest(s), spec);
    await p.waitForTimeout(720);
    await p.evaluate(
      () =>
        new Promise((done) =>
          requestAnimationFrame(() => requestAnimationFrame(done)),
        ),
    );
    assert.equal(errors.length, 0, errors.join("\n").slice(-2400));
    await p.screenshot({ path: root + "/" + name + ".jpg", quality: 94 });
    console.log(name);
    if (+process.env.N > 0) {
      const stats = await p.evaluate(
        ([s, n]) => window.sweepForest(s, n),
        [spec, +process.env.N],
      );
      results[name] = { spec, ...stats };
      console.log(
        stats.ms50,
        stats.ms95,
        stats.ms99,
        stats.triangles,
        stats.calls,
      );
      writeFileSync(
        root + "/tilt.json",
        JSON.stringify(results, null, 2) + "\n",
      );
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await b.close();
}
