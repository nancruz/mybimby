import { describe, expect, it } from "vitest";
import { type CatalogBucket, type Env, handle, objectKeyForPath, sha256Hex } from "../src/handler.ts";

const TOKEN = "A".repeat(20) + "valid_token-0123456789";
const OTHER = "B".repeat(43);
const VERSION = "0123456789abcdef";

function memoryBucket(objects: Record<string, string>): CatalogBucket {
  const meta = (key: string) => ({ size: new TextEncoder().encode(objects[key]!).byteLength, httpEtag: `"etag-${key.length}"` });
  return {
    async get(key) {
      return key in objects ? { ...meta(key), body: objects[key]! } : null;
    },
    async head(key) {
      return key in objects ? meta(key) : null;
    },
  };
}

async function env(tokens: string[] = [TOKEN]): Promise<Env> {
  return {
    CATALOG: memoryBucket({
      "manifest.json": '{"m":1}',
      [`releases/${VERSION}/catalog.json`]: '{"c":1}',
      "secret.txt": "nope",
    }),
    TOKEN_SHA256_ALLOWLIST: (await Promise.all(tokens.map(sha256Hex))).join(","),
    ALLOWED_ORIGINS: "https://app.example, http://localhost:5173",
  };
}

const req = (path: string, init: RequestInit & { token?: string | null } = {}) => {
  const headers = new Headers(init.headers);
  const token = init.token === undefined ? TOKEN : init.token;
  if (token !== null) headers.set("Authorization", `Bearer ${token}`);
  return new Request(`https://api.example${path}`, { ...init, headers });
};

describe("authentication", () => {
  it("401 without Authorization and with malformed schemes", async () => {
    const e = await env();
    for (const h of [undefined, "Basic abc", "Bearer", "Bearer short", `Token ${TOKEN}`]) {
      const headers = h ? { Authorization: h } : undefined;
      const res = await handle(req("/manifest.json", { token: null, headers }), e);
      expect(res.status, String(h)).toBe(401);
      expect(res.headers.get("WWW-Authenticate")).toMatch(/Bearer/);
    }
  });

  it("403 for unknown or revoked tokens", async () => {
    expect((await handle(req("/manifest.json", { token: OTHER }), await env())).status).toBe(403);
    // Revocation = hash removed from the allowlist.
    expect((await handle(req("/manifest.json"), await env([OTHER]))).status).toBe(403);
    expect((await handle(req("/manifest.json"), await env([]))).status).toBe(403);
  });

  it("authenticates conditional requests too", async () => {
    const res = await handle(req("/manifest.json", { token: null, headers: { "If-None-Match": '"etag-13"' } }), await env());
    expect(res.status).toBe(401);
  });

  it("supports several device tokens", async () => {
    expect((await handle(req("/manifest.json", { token: OTHER }), await env([TOKEN, OTHER]))).status).toBe(200);
  });
});

describe("paths and methods", () => {
  it("serves the manifest and immutable releases with private no-store caching", async () => {
    const e = await env();
    const m = await handle(req("/manifest.json"), e);
    expect(m.status).toBe(200);
    expect(await m.text()).toBe('{"m":1}');
    expect(m.headers.get("Cache-Control")).toBe("private, no-store");
    expect(m.headers.get("Content-Type")).toMatch(/application\/json/);
    const c = await handle(req(`/releases/${VERSION}/catalog.json`), e);
    expect(c.status).toBe(200);
    expect(await c.text()).toBe('{"c":1}');
  });

  it("HEAD returns headers only", async () => {
    const res = await handle(req("/manifest.json", { method: "HEAD" }), await env());
    expect(res.status).toBe(200);
    expect(res.headers.get("Content-Length")).toBe("7");
    expect(await res.text()).toBe("");
  });

  it("returns 304 for matching ETag after authentication", async () => {
    const res = await handle(req("/manifest.json", { headers: { "If-None-Match": '"etag-13"' } }), await env());
    expect(res.status).toBe(304);
  });

  it.each([
    "/",
    "/secret.txt",
    "/releases/",
    `/releases/${VERSION}/`,
    "/releases/ABCDEF0123456789/catalog.json",
    `/releases/${VERSION}/../../secret.txt`,
    "/releases/0123/catalog.json",
    "/manifest.json/",
    "/MANIFEST.json",
  ])("404 for non-allowlisted path %s", async (path) => {
    const res = await handle(req(path), await env());
    expect(res.status).toBe(404);
  });

  it("404 for missing release object", async () => {
    expect((await handle(req("/releases/ffffffffffffffff/catalog.json"), await env())).status).toBe(404);
  });

  it.each(["POST", "PUT", "DELETE", "PATCH"])("405 for %s", async (method) => {
    const res = await handle(req("/manifest.json", { method, body: method === "DELETE" ? null : "x" }), await env());
    expect(res.status).toBe(405);
    expect(res.headers.get("Allow")).toBe("GET, HEAD");
  });

  it("maps only allowlisted paths to object keys", () => {
    expect(objectKeyForPath("/manifest.json")).toBe("manifest.json");
    expect(objectKeyForPath(`/releases/${VERSION}/catalog.json`)).toBe(`releases/${VERSION}/catalog.json`);
    expect(objectKeyForPath("/releases/x/catalog.json")).toBeNull();
  });
});

describe("CORS", () => {
  it("rejects disallowed origins without CORS headers", async () => {
    const res = await handle(req("/manifest.json", { headers: { Origin: "https://evil.example" } }), await env());
    expect(res.status).toBe(403);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("echoes only the exact allowed origin", async () => {
    const res = await handle(req("/manifest.json", { headers: { Origin: "https://app.example" } }), await env());
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://app.example");
    expect(res.headers.get("Vary")).toMatch(/Origin/);
    expect(res.headers.get("Access-Control-Allow-Credentials")).toBeNull();
  });

  it("answers preflight for GET with Authorization", async () => {
    const res = await handle(
      new Request("https://api.example/manifest.json", {
        method: "OPTIONS",
        headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" },
      }),
      await env(),
    );
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Headers")).toMatch(/Authorization/);
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET, HEAD");
  });

  it("refuses preflight for write methods", async () => {
    const res = await handle(
      new Request("https://api.example/manifest.json", {
        method: "OPTIONS",
        headers: { Origin: "http://localhost:5173", "Access-Control-Request-Method": "PUT" },
      }),
      await env(),
    );
    expect(res.status).toBe(405);
  });
});

describe("secret hygiene", () => {
  it("never echoes the token in responses", async () => {
    const e = await env();
    for (const r of [req("/manifest.json"), req("/nope"), req("/manifest.json", { token: OTHER })]) {
      const res = await handle(r, e);
      const all = (await res.text()) + JSON.stringify([...res.headers]);
      expect(all).not.toContain(TOKEN);
      expect(all).not.toContain(OTHER);
    }
  });
});
