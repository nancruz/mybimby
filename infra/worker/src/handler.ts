/**
 * Authenticated, read-only catalog API. Runtime-agnostic (Cloudflare Workers and Node 26),
 * so the same code runs in production and in the local mock server.
 */

export interface StoredObject {
  body: ReadableStream | Uint8Array<ArrayBuffer> | string | null;
  size: number;
  httpEtag: string;
}

/** Minimal subset of the R2Bucket binding used here. */
export interface CatalogBucket {
  get(key: string): Promise<StoredObject | null>;
  head(key: string): Promise<Omit<StoredObject, "body"> | null>;
}

export interface Env {
  CATALOG: CatalogBucket;
  /** Comma/whitespace separated SHA-256 hex digests of valid device tokens (secret). */
  TOKEN_SHA256_ALLOWLIST: string;
  /** Comma separated exact origins allowed for CORS. */
  ALLOWED_ORIGINS: string;
}

const MANIFEST_PATH = "/manifest.json";
const RELEASE_PATH = /^\/releases\/([0-9a-f]{16})\/catalog\.json$/;
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{32,128}$/;

export function objectKeyForPath(pathname: string): string | null {
  if (pathname === MANIFEST_PATH) return "manifest.json";
  const m = RELEASE_PATH.exec(pathname);
  return m ? `releases/${m[1]}/catalog.json` : null;
}

export async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function parseList(value: string | undefined): string[] {
  return (value ?? "")
    .split(/[\s,]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

type AuthResult = "ok" | "missing" | "invalid";

async function authenticate(request: Request, env: Env): Promise<AuthResult> {
  const header = request.headers.get("Authorization");
  if (!header) return "missing";
  const match = /^Bearer ([^\s]+)$/.exec(header);
  if (!match || !TOKEN_FORMAT.test(match[1]!)) return "missing";
  const hash = await sha256Hex(match[1]!);
  let found = false;
  for (const allowed of parseList(env.TOKEN_SHA256_ALLOWLIST)) {
    // Check every entry to keep timing independent of position.
    if (timingSafeEqualHex(hash, allowed.toLowerCase())) found = true;
  }
  return found ? "ok" : "invalid";
}

function baseHeaders(origin: string | null): Headers {
  const h = new Headers({
    "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "no-referrer",
    Vary: "Origin, Authorization",
  });
  if (origin) {
    h.set("Access-Control-Allow-Origin", origin);
    h.set("Access-Control-Expose-Headers", "ETag");
  }
  return h;
}

function jsonError(status: number, code: string, origin: string | null, extra?: Record<string, string>): Response {
  const headers = baseHeaders(origin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  for (const [k, v] of Object.entries(extra ?? {})) headers.set(k, v);
  return new Response(JSON.stringify({ error: code }), { status, headers });
}

export async function handle(request: Request, env: Env): Promise<Response> {
  const origin = request.headers.get("Origin");
  const allowedOrigins = parseList(env.ALLOWED_ORIGINS);
  if (origin !== null && !allowedOrigins.includes(origin)) {
    return jsonError(403, "origin_not_allowed", null);
  }
  const corsOrigin = origin;

  if (request.method === "OPTIONS") {
    const requested = request.headers.get("Access-Control-Request-Method");
    if (!corsOrigin || (requested !== "GET" && requested !== "HEAD")) {
      return jsonError(405, "method_not_allowed", corsOrigin, { Allow: "GET, HEAD" });
    }
    const headers = baseHeaders(corsOrigin);
    headers.set("Access-Control-Allow-Methods", "GET, HEAD");
    headers.set("Access-Control-Allow-Headers", "Authorization, If-None-Match");
    headers.set("Access-Control-Max-Age", "600");
    return new Response(null, { status: 204, headers });
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return jsonError(405, "method_not_allowed", corsOrigin, { Allow: "GET, HEAD" });
  }

  // Authenticate every request (including conditional ones) before looking at the path.
  const auth = await authenticate(request, env);
  if (auth === "missing") return jsonError(401, "unauthorized", corsOrigin, { "WWW-Authenticate": 'Bearer realm="mybimby"' });
  if (auth === "invalid") return jsonError(403, "forbidden", corsOrigin);

  const key = objectKeyForPath(new URL(request.url).pathname);
  if (!key) return jsonError(404, "not_found", corsOrigin);

  const meta = request.method === "HEAD" ? await env.CATALOG.head(key) : await env.CATALOG.get(key);
  if (!meta) return jsonError(404, "not_found", corsOrigin);

  const headers = baseHeaders(corsOrigin);
  headers.set("Content-Type", "application/json; charset=utf-8");
  headers.set("ETag", meta.httpEtag);

  const inm = request.headers.get("If-None-Match");
  if (inm && inm.split(",").map((s) => s.trim()).includes(meta.httpEtag)) {
    return new Response(null, { status: 304, headers });
  }
  if (request.method === "HEAD") {
    headers.set("Content-Length", String(meta.size));
    return new Response(null, { status: 200, headers });
  }
  const body = (meta as StoredObject).body;
  return new Response(body, { status: 200, headers });
}
