/**
 * Local mock of the private catalog API. Runs the real Worker handler against a directory
 * produced by `npm run build:catalog`. Development only: the token is NOT a secret.
 *
 * Env: MOCK_PORT (8787), MOCK_CATALOG_DIR (dist/catalog), MOCK_TOKEN (dev-token-change-me…),
 *      MOCK_ALLOWED_ORIGINS (http://localhost:5173,http://localhost:4173)
 */
import { createServer } from "node:http";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { handle, sha256Hex } from "@mybimby/worker/handler";
import { fsBucket } from "./lib/fs-bucket.ts";

export const DEV_TOKEN = "dev-token-change-me-0123456789abcdef";

const root = fileURLToPath(new URL("../", import.meta.url));
const port = Number(process.env.MOCK_PORT ?? 8787);
const dir = process.env.MOCK_CATALOG_DIR ?? join(root, "dist/catalog");
const tokens = (process.env.MOCK_TOKEN ?? DEV_TOKEN).split(",");
const origins = process.env.MOCK_ALLOWED_ORIGINS ?? "http://localhost:5173,http://localhost:4173";

const env = {
  CATALOG: fsBucket(dir),
  TOKEN_SHA256_ALLOWLIST: (await Promise.all(tokens.map(sha256Hex))).join(","),
  ALLOWED_ORIGINS: origins,
};

const server = createServer(async (req, res) => {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) if (typeof v === "string") headers.set(k, v);
  const request = new Request(`http://localhost:${port}${req.url ?? "/"}`, { method: req.method, headers });
  const response = await handle(request, env);
  res.writeHead(response.status, Object.fromEntries(response.headers));
  res.end(Buffer.from(await response.arrayBuffer()));
  // Log method, path and status only: never headers (they carry the token).
  console.log(`${req.method} ${req.url} -> ${response.status}`);
});

server.listen(port, () => {
  console.log(`Mock catalog API on http://localhost:${port} serving ${dir}`);
  console.log(`Allowed origins: ${origins}`);
});
