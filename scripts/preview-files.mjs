// Explicit allowlist shared by the local server and standalone file.
export const files = new Map([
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
