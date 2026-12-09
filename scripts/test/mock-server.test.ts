import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const root = fileURLToPath(new URL("../../", import.meta.url));
const port = 18000 + Math.floor(Math.random() * 1000);
const base = `http://localhost:${port}`;
const token = "integration-token-0123456789abcdefghij";
let server: ChildProcess;

beforeAll(async () => {
  const out = mkdtempSync(join(tmpdir(), "mybimby-mock-"));
  expect(spawnSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--out", out]).status).toBe(0);
  server = spawn(process.execPath, [join(root, "scripts/mock-server.ts")], {
    env: { ...process.env, MOCK_PORT: String(port), MOCK_CATALOG_DIR: out, MOCK_TOKEN: token, MOCK_ALLOWED_ORIGINS: "http://localhost:4173" },
    stdio: ["ignore", "pipe", "pipe"],
  });
  await new Promise<void>((resolve, reject) => {
    server.stdout!.on("data", (d: Buffer) => d.toString().includes("Mock catalog API") && resolve());
    server.on("exit", (code) => reject(new Error(`mock exited ${code}`)));
  });
});

afterAll(() => {
  server?.kill();
});

describe("mock server (real Worker handler over HTTP)", () => {
  it("serves an authenticated manifest whose catalog hash verifies", async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const m = await fetch(`${base}/manifest.json`, { headers: auth });
    expect(m.status).toBe(200);
    const manifest = (await m.json()) as { catalogUrl: string; catalogSha256: string };
    const c = await fetch(`${base}/${manifest.catalogUrl}`, { headers: auth });
    const text = await c.text();
    expect(createHash("sha256").update(text).digest("hex")).toBe(manifest.catalogSha256);
  });

  it("rejects missing tokens, wrong origins and traversal", async () => {
    expect((await fetch(`${base}/manifest.json`)).status).toBe(401);
    const evil = await fetch(`${base}/manifest.json`, { headers: { Authorization: `Bearer ${token}`, Origin: "https://evil.example" } });
    expect(evil.status).toBe(403);
    const trav = await fetch(`${base}/releases/..%2F..%2Fpackage.json`, { headers: { Authorization: `Bearer ${token}` } });
    expect(trav.status).toBe(404);
  });

  it("does not log tokens", async () => {
    let logs = "";
    server.stdout!.on("data", (d: Buffer) => (logs += d.toString()));
    await fetch(`${base}/manifest.json`, { headers: { Authorization: `Bearer ${token}` } });
    await new Promise((r) => setTimeout(r, 100));
    expect(logs).toMatch(/GET \/manifest.json -> 200/);
    expect(logs).not.toContain(token);
  });
});
