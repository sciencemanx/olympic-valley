import { chromium } from "playwright";
import { writeFileSync, readFileSync, existsSync, mkdirSync } from "node:fs";
// Instrument a local copy of the viewer for a repeatable fixed-radius orbit.
// Optionally serve the baseline source tree over the same data and browser.
const name = process.argv[2] || "viewer",
  rows = [];
mkdirSync("work/bench", { recursive: true });
const b = await chromium.launch({
  channel: "chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader", "--enable-gpu"],
});
try {
  const p = await b.newPage({
    deviceScaleFactor: Number(process.env.DPR || 1),
    viewport: {
      width: Number(process.env.WIDTH || 1330),
      height: Number(process.env.HEIGHT || 836),
    },
    reducedMotion: "reduce",
  });
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.stack));
  p.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text().slice(-1000));
  });
  await p.route("http://127.0.0.1:8878/**", (r) => {
    const key = new URL(r.request().url()).pathname.slice(1) || "index.html";
    const file = (
      process.env.BASE_SRC ? [process.env.BASE_SRC + "/", "dist/"] : ["dist/"]
    )
      .map((dir) => dir + key)
      .find(existsSync);
    if (key === "app.js")
      return r.fulfill({
        contentType: "text/javascript",
        body:
          readFileSync(file, "utf8") +
          `
 window.testPath=async (count)=>{
   const gl=renderer.getContext(); const info=gl.getExtension('WEBGL_debug_renderer_info'); const gpu=info?gl.getParameter(info.UNMASKED_RENDERER_WEBGL):'unknown'
   const frameTime=[],draws=[],tris=[],points=[],roots={};
   let t=0;
   const orig=renderer.renderBufferDirect.bind(renderer)
   renderer.renderBufferDirect=(cam,s,g,m,o,group)=>{
     let obj=o;
     while(obj.parent&&obj.parent!==scene)obj=obj.parent
     const type=obj===models.trees?"forest":obj===models.buildings?"buildings":obj===plants?"plants":obj===roadMesh?"roads":obj===windingMesh?"winding":g.type==="PlaneGeometry"?"terrain":obj.name||"other";
     const cnt=(group?.count??Math.min(g.drawRange.count,g.index?.count??g.attributes.position.count))*(o.count??1);
     if(!o.isPoints)roots[type]=(roots[type]||0)+Math.round(cnt/3);
     return orig(cam,s,g,m,o,group)
   }
   await new Promise(resolve=>requestAnimationFrame(()=>{renderer.render(scene,camera);resolve()}))
   renderer.renderBufferDirect=orig;
   controls.removeEventListener("change",request);
   const angle=controls.getAzimuthalAngle(),tilt=controls.getPolarAngle(),r=distance()
   for (let i=-8;i<=count;i++) {
     const now=await new Promise(resolve=>requestAnimationFrame(resolve));
     if(i>0){
       frameTime.push(+((now-t).toFixed(2)));
       const stats=renderer.info.render; tris.push(stats.triangles);draws.push(stats.calls);points.push(stats.points);
     }
     t=now;
     camera.position.setFromSphericalCoords(r,tilt,angle+i*.008).add(controls.target);controls.update();frame(now)
   }
   controls.addEventListener("change",request);
   const percentile=(a,n)=>a.slice().sort((a,b)=>a-b)[Math.floor(n*(a.length-1))]
   return {gpu,buffer:[gl.drawingBufferWidth,gl.drawingBufferHeight],roots,ms50:percentile(frameTime,.5),ms95:percentile(frameTime,.95),tris:percentile(tris,.5),calls:percentile(draws,.5),points:percentile(points,.5),frameTime}
 }
 `,
      });
    if (process.env.BASE_SRC && file) return r.fulfill({ path: file });
    return r.continue();
  });
  await p.goto(
    "http://127.0.0.1:8878/?" +
      (process.env.CONDITIONS || "season=winter&snow=64") +
      "#painted",
  );
  await p.waitForSelector("body[data-ready=true]", { timeout: 90000 });
  for (const key of ["painted", "homes", "valley", "painted-front"]) {
    await p.evaluate((key) => (location.hash = key), key);
    await p.waitForTimeout(1800);
    const stats = await p.evaluate(
      (n) => window.testPath(n),
      Number(process.env.N || 60),
    );
    if (errors.length) throw Error(errors.join("\n"));
    rows.push({ key, ...stats });
    console.log(
      key,
      stats.gpu,
      stats.roots,
      stats.ms50,
      stats.ms95,
      stats.tris,
      stats.calls,
      stats.points,
    );
    writeFileSync(
      "work/bench/" + name + "-bench.json",
      JSON.stringify(rows, null, 2),
    );
  }
} finally {
  await b.close();
}
