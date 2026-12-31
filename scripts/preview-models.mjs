// Local model demonstrator. No project root, GIS files or static directory.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";

import { files } from "./preview-files.mjs";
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
