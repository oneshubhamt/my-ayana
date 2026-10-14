/** An explicit localhost mode for managed browsers that cannot navigate to file URLs. */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";

export async function serveApp(root) {
  const types = { ".html": "text/html", ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".woff2": "font/woff2" };
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url, "http://localhost").pathname);
      const file = path.resolve(root, `.${pathname === "/" ? "/index.html" : pathname}`);
      if (!file.startsWith(`${root}${path.sep}`) || pathname.split("/").some((part) => part.startsWith(".") && part !== ".build")) { response.writeHead(403).end(); return; }
      response.setHeader("content-type", types[path.extname(file)] ?? "application/octet-stream");
      response.setHeader("cache-control", "no-store");
      response.end(await readFile(file));
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen(0, "127.0.0.1", resolve); });
  server.unref();
  return `http://127.0.0.1:${server.address().port}/index.html`;
}
