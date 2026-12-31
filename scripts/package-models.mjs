// Make an offline copy from exactly the same allowlist as preview:models.
// Everything is source code. No GIS inputs, captures or generated GLBs.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { files } from "./preview-files.mjs";

const read = (name) => readFile(new URL(name, import.meta.url), "utf8");
const moduleKey = (path) =>
  path === "/three.module.js" ? "three" : "model" + path;
const imports = {};
for (const [path, file] of files) {
  if (!path.endsWith(".js") && !path.endsWith(".mjs")) continue;
  // A module in a data URL cannot resolve relative paths. Give its static
  // dependencies stable names in the same import map, including Three's core.
  const source = (await read(file)).replace(
    /(\bfrom\s*["'])\.?\/(\w[\w.-]*\.m?js)(["'])/g,
    (_, prefix, name, suffix) => {
      const target = "/" + name;
      if (!files.has(target))
        throw Error("Missing preview dependency " + target);
      return prefix + moduleKey(target) + suffix;
    },
  );
  imports[moduleKey(path)] =
    "data:text/javascript;base64," + Buffer.from(source).toString("base64");
}
const license = await read("../node_modules/three/LICENSE");
const css = await read(files.get("/style.css"));
const html = (await read(files.get("/")))
  .replace(
    '<link rel="stylesheet" href="/style.css" />',
    () => "<style>" + css + "</style>",
  )
  .replace(
    /<script type="importmap">[\s\S]*?<\/script>/,
    () =>
      '<script type="importmap">' + JSON.stringify({ imports }) + "</script>",
  )
  .replace('import("/viewer.js")', 'import("model/viewer.js")')
  .replace(" and the local server", "")
  .replace("</head>", () => "<" + "!--\n" + license + "-->\n</head>");
if (
  !html.includes('import("model/viewer.js")') ||
  !html.includes(imports.three)
)
  throw Error("Unexpected preview entry point");
await mkdir("outputs", { recursive: true });
const out = "outputs/Olympic-Valley-Models.html";
await writeFile(out, html);
console.log(out, Buffer.byteLength(html), "bytes");
