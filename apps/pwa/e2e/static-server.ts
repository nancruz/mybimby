/**
 * Serves apps/pwa/dist under a sub-path, the way GitHub Pages serves a project site
 * (https://<user>.github.io/<repo>/). Test-only; files are read on every request so tests can
 * publish a new catalog into dist/catalog while the server runs.
 */
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const dist = fileURLToPath(new URL("../dist/", import.meta.url));
const port = Number(process.env.PORT ?? 4173);
const prefix = process.env.BASE_PATH ?? "/mybimby/";
const types: Record<string, string> = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".webmanifest": "application/manifest+json",
  ".png": "image/png",
  ".txt": "text/plain; charset=utf-8",
};

createServer(async (req, res) => {
  const path = decodeURIComponent((req.url ?? "/").split("?")[0]!);
  if (!path.startsWith(prefix)) {
    res.writeHead(404).end("not found");
    return;
  }
  const rel = normalize(path.slice(prefix.length) || "index.html");
  if (rel.startsWith("..")) {
    res.writeHead(400).end();
    return;
  }
  try {
    const body = await readFile(join(dist, rel.endsWith("/") ? `${rel}index.html` : rel));
    res.writeHead(200, { "Content-Type": types[extname(rel)] ?? "application/octet-stream", "Cache-Control": "max-age=600" });
    res.end(body);
  } catch {
    res.writeHead(404).end("not found");
  }
}).listen(port, () => console.log(`Serving dist at http://localhost:${port}${prefix}`));
