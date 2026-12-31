// Local model demonstrator. No project root, GIS files or static directory.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

const files = new Map([
  ["/", "preview/index.html"],
  ["/style.css", "preview/style.css"],
  ["/viewer.js", "preview/viewer.js"],
  ["/sites.js", "preview/sites.js"],
  ["/painted.mjs", "lots/096-630-017-000.mjs"],
  ["/seven.mjs", "lots/096-230-036-000.mjs"],
  ["/materials.mjs", "lots/materials.mjs"],
  ["/pack.mjs", "lots/pack.mjs"],
  ["/exteriorLight.js", "../src/exteriorLight.js"],
  [
    "/OrbitControls.js",
    "../node_modules/three/examples/jsm/controls/OrbitControls.js",
  ],
  ["/three.module.js", "../node_modules/three/build/three.module.js"],
  ["/three.core.js", "../node_modules/three/build/three.core.js"],
]);
const types = {
  html: "text/html",
  css: "text/css",
  js: "text/javascript",
  mjs: "text/javascript",
};
const host = "127.0.0.1",
  port = 8879;
const server = createServer(async (request, response) => {
  const fail = (status) => response.writeHead(status).end();
  if (![`${host}:${port}`, `localhost:${port}`].includes(request.headers.host))
    return fail(403);
  if (!["GET", "HEAD"].includes(request.method)) return fail(405);
  const file = files.get(request.url.split("?", 1)[0]);
  if (!file) return fail(404);
  try {
    const data = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, {
      "Content-Type": types[file.split(".").pop()] + "; charset=utf-8",
      "Cache-Control": "no-cache",
      "X-Content-Type-Options": "nosniff",
      "Cross-Origin-Resource-Policy": "same-origin",
      "X-Frame-Options": "DENY",
    });
    response.end(request.method === "HEAD" ? undefined : data);
  } catch {
    fail(404);
  }
});
server.listen(port, host, () => {
  console.log(`Olympic Valley models at http://${host}:${port}/`);
});
