import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve, sep } from "node:path";
import { type CatalogManifest, isCatalogManifest } from "@mybimby/recipe-contract";
import { type BuiltCatalog, sha256Hex } from "./catalog.ts";

/** Object store used for releases (R2 via wrangler in CI, filesystem for local/dry runs and tests). */
export interface ReleaseStore {
  get(key: string): Buffer | null;
  put(key: string, data: string): void;
}

export function fsStore(rootDir: string): ReleaseStore & { log: string[] } {
  const root = resolve(rootDir);
  const log: string[] = [];
  const full = (key: string) => {
    const p = resolve(join(root, key));
    if (!p.startsWith(root + sep)) throw new Error(`Invalid key ${key}`);
    return p;
  };
  return {
    log,
    get(key) {
      try {
        return readFileSync(full(key));
      } catch {
        return null;
      }
    },
    put(key, data) {
      mkdirSync(dirname(full(key)), { recursive: true });
      writeFileSync(full(key), data);
      log.push(key);
    },
  };
}

/** R2 through the Wrangler CLI (requires CLOUDFLARE_API_TOKEN / CLOUDFLARE_ACCOUNT_ID in the environment). */
export function r2Store(bucket: string, workerDir: string): ReleaseStore {
  const run = (args: string[]) =>
    execFileSync("npx", ["wrangler", "r2", "object", ...args, "--remote"], { cwd: workerDir, stdio: ["ignore", "pipe", "pipe"] });
  return {
    get(key) {
      const dir = mkdtempSync(join(tmpdir(), "mybimby-r2-"));
      const file = join(dir, "object");
      try {
        run(["get", `${bucket}/${key}`, "--file", file]);
        return readFileSync(file);
      } catch {
        return null;
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    put(key, data) {
      const dir = mkdtempSync(join(tmpdir(), "mybimby-r2-"));
      const file = join(dir, "object");
      try {
        writeFileSync(file, data);
        run(["put", `${bucket}/${key}`, "--file", file, "--content-type", "application/json", "--cache-control", "private, no-store"]);
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
  };
}

function verifyRelease(store: ReleaseStore, manifest: CatalogManifest): void {
  const stored = store.get(manifest.catalogUrl);
  if (!stored) throw new Error(`Release object ${manifest.catalogUrl} is missing after upload.`);
  const hash = sha256Hex(stored.toString("utf8"));
  if (hash !== manifest.catalogSha256) throw new Error(`Release ${manifest.catalogUrl} hash mismatch (${hash}).`);
}

/** Uploads the immutable release, verifies it, then publishes the manifest last. */
export function publish(store: ReleaseStore, built: BuiltCatalog): { uploaded: boolean } {
  const { manifest } = built;
  const existing = store.get(manifest.catalogUrl);
  let uploaded = false;
  if (existing) {
    if (sha256Hex(existing.toString("utf8")) !== manifest.catalogSha256) {
      throw new Error(`Refusing to overwrite immutable ${manifest.catalogUrl} with different content.`);
    }
  } else {
    store.put(manifest.catalogUrl, built.catalogJson);
    uploaded = true;
  }
  verifyRelease(store, manifest);
  store.put("manifest.json", built.manifestJson);
  return { uploaded };
}

/** Repoints manifest.json to an existing, verified release. */
export function rollback(store: ReleaseStore, version: string): CatalogManifest {
  if (!/^[0-9a-f]{16}$/.test(version)) throw new Error("Version must be 16 lowercase hex characters.");
  const key = `releases/${version}/catalog.json`;
  const data = store.get(key);
  if (!data) throw new Error(`Release ${key} not found.`);
  const text = data.toString("utf8");
  const catalogSha256 = sha256Hex(text);
  if (!catalogSha256.startsWith(version)) throw new Error(`Release ${key} content does not match its version.`);
  const recipeCount = (JSON.parse(text) as { recipes: unknown[] }).recipes.length;
  const manifest: CatalogManifest = { schemaVersion: 1, catalogVersion: version, catalogUrl: key, catalogSha256, recipeCount };
  if (!isCatalogManifest(manifest)) throw new Error("Computed manifest is invalid.");
  store.put("manifest.json", `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}
