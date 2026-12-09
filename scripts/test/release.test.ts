import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildCatalog, validateDirectory } from "../lib/catalog.ts";
import { fsStore, publish, rollback } from "../lib/release.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const recipes = validateDirectory(join(root, "recipes")).loaded.map((l) => l.recipe!);
const tmp = () => mkdtempSync(join(tmpdir(), "mybimby-rel-"));

describe("publish", () => {
  it("uploads the immutable release first and the manifest last", () => {
    const store = fsStore(tmp());
    const built = buildCatalog(recipes);
    expect(publish(store, built).uploaded).toBe(true);
    expect(store.log).toEqual([built.manifest.catalogUrl, "manifest.json"]);
    expect(JSON.parse(store.get("manifest.json")!.toString())).toEqual(built.manifest);
  });

  it("is idempotent and never rewrites an existing release", () => {
    const store = fsStore(tmp());
    const built = buildCatalog(recipes);
    publish(store, built);
    expect(publish(store, built).uploaded).toBe(false);
    expect(store.log.filter((k) => k.startsWith("releases/"))).toHaveLength(1);
  });

  it("refuses to overwrite a release with different content", () => {
    const dir = tmp();
    const store = fsStore(dir);
    const built = buildCatalog(recipes);
    store.put(built.manifest.catalogUrl, "tampered");
    expect(() => publish(store, built)).toThrow(/immutable/);
    expect(store.get("manifest.json")).toBeNull();
  });
});

describe("rollback", () => {
  it("repoints the manifest to a previous verified release", () => {
    const store = fsStore(tmp());
    const v1 = buildCatalog(recipes);
    publish(store, v1);
    const changed = structuredClone(recipes);
    changed[0]!.revision += 1;
    const v2 = buildCatalog(changed);
    publish(store, v2);
    expect(JSON.parse(store.get("manifest.json")!.toString()).catalogVersion).toBe(v2.manifest.catalogVersion);
    const m = rollback(store, v1.manifest.catalogVersion);
    expect(m).toEqual(v1.manifest);
    expect(JSON.parse(store.get("manifest.json")!.toString())).toEqual(v1.manifest);
  });

  it("refuses missing or corrupted releases", () => {
    const dir = tmp();
    const store = fsStore(dir);
    expect(() => rollback(store, "ffffffffffffffff")).toThrow(/not found/);
    writeFileSync(join(dir, "x"), "");
    store.put("releases/aaaaaaaaaaaaaaaa/catalog.json", '{"recipes":[]}');
    expect(() => rollback(store, "aaaaaaaaaaaaaaaa")).toThrow(/does not match/);
    expect(() => rollback(store, "../../etc")).toThrow(/16 lowercase hex/);
  });
});
