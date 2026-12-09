// @vitest-environment node
import { copyFileSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildCatalogFrom, catalogPlugin } from "./catalog-plugin.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));
const recipes = join(root, "recipes");

describe("catalog plugin", () => {
  it("builds the catalog from recipes/ deterministically", () => {
    const a = buildCatalogFrom(recipes, root);
    const b = buildCatalogFrom(recipes, root);
    expect(a.manifest.recipeCount).toBeGreaterThan(0);
    expect(a.manifestJson).toBe(b.manifestJson);
    expect(a.manifest.catalogUrl).toBe(`releases/${a.manifest.catalogVersion}/catalog.json`);
  });

  it("fails the build when a recipe is invalid", () => {
    const dir = mkdtempSync(join(tmpdir(), "mybimby-bad-"));
    copyFileSync(join(root, "packages/recipe-contract/fixtures/invalid/not-json.json"), join(dir, "not-json.json"));
    expect(() => buildCatalogFrom(dir, root)).toThrow(/Recipe validation failed/);
  });

  it("emits manifest and release into catalog/ of the bundle", () => {
    const plugin = catalogPlugin(root);
    const emitted: { fileName: string; source: string }[] = [];
    const ctx = { addWatchFile: () => {}, emitFile: (f: { fileName: string; source: string }) => emitted.push(f) };
    (plugin.buildStart as (this: unknown) => void).call(ctx);
    (plugin.generateBundle as (this: unknown) => void).call(ctx);
    const manifest = JSON.parse(emitted.find((f) => f.fileName === "catalog/manifest.json")!.source);
    const release = emitted.find((f) => f.fileName === `catalog/${manifest.catalogUrl}`)!;
    expect(JSON.parse(release.source).recipes).toHaveLength(manifest.recipeCount);
  });
});
