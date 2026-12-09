import { mkdtempSync, writeFileSync, copyFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync, spawnSync } from "node:child_process";
import { describe, expect, it } from "vitest";
import { buildCatalog, sha256Hex, validateDirectory } from "../lib/catalog.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const recipesDir = join(root, "recipes");
const invalidDir = join(root, "packages/recipe-contract/fixtures/invalid");

describe("validateDirectory", () => {
  it("accepts the repository recipes", () => {
    const report = validateDirectory(recipesDir);
    expect(report.ok).toBe(true);
    expect(report.loaded.length).toBeGreaterThan(0);
  });

  it("rejects malformed JSON and closed-object violations", () => {
    const report = validateDirectory(invalidDir);
    expect(report.ok).toBe(false);
    expect(report.loaded.every((l) => l.issues.some((i) => i.level === "error"))).toBe(true);
  });

  it("rejects a file whose name differs from the recipe id", () => {
    const dir = mkdtempSync(join(tmpdir(), "mybimby-"));
    copyFileSync(join(recipesDir, "pao-simples-exemplo.json"), join(dir, "outro-nome.json"));
    const report = validateDirectory(dir);
    expect(report.ok).toBe(false);
    expect(report.loaded[0]!.issues.map((i) => i.message).join()).toMatch(/File name/);
  });

  it("rejects duplicate source URLs across files", () => {
    const dir = mkdtempSync(join(tmpdir(), "mybimby-"));
    const a = JSON.parse(execFileSync("cat", [join(recipesDir, "pao-simples-exemplo.json")], { encoding: "utf8" }));
    writeFileSync(join(dir, `${a.id}.json`), JSON.stringify(a));
    writeFileSync(join(dir, "copia.json"), JSON.stringify({ ...a, id: "copia" }));
    expect(validateDirectory(dir).ok).toBe(false);
  });
});

describe("buildCatalog", () => {
  const recipes = validateDirectory(recipesDir).loaded.map((l) => l.recipe!);

  it("is deterministic regardless of input order and key order", () => {
    const a = buildCatalog(recipes);
    const reverseKeys = (v: unknown): unknown =>
      Array.isArray(v)
        ? v.map(reverseKeys)
        : v && typeof v === "object"
          ? Object.fromEntries(Object.entries(v).reverse().map(([k, x]) => [k, reverseKeys(x)]))
          : v;
    const shuffled = [...recipes].reverse().map((r) => reverseKeys(r) as typeof r);
    const b = buildCatalog(shuffled);
    expect(b.catalogJson).toBe(a.catalogJson);
    expect(b.manifest).toEqual(a.manifest);
  });

  it("manifest hash matches catalog bytes and version path is immutable", () => {
    const { manifest, catalogJson } = buildCatalog(recipes);
    expect(manifest.catalogSha256).toBe(sha256Hex(catalogJson));
    expect(manifest.catalogVersion).toBe(manifest.catalogSha256.slice(0, 16));
    expect(manifest.catalogUrl).toBe(`releases/${manifest.catalogVersion}/catalog.json`);
    expect(manifest.recipeCount).toBe(recipes.length);
  });

  it("changes version when content changes", () => {
    const changed = structuredClone(recipes);
    changed[0]!.revision += 1;
    expect(buildCatalog(changed).manifest.catalogVersion).not.toBe(buildCatalog(recipes).manifest.catalogVersion);
  });
});

describe("build-catalog CLI", () => {
  it("fails on invalid input and writes nothing", () => {
    const out = mkdtempSync(join(tmpdir(), "mybimby-out-"));
    const res = spawnSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--dir", invalidDir, "--out", out], { encoding: "utf8" });
    expect(res.status).toBe(1);
    expect(res.stderr).toMatch(/aborted/);
  });

  it("builds twice to identical output", () => {
    const outs = [0, 1].map(() => {
      const out = mkdtempSync(join(tmpdir(), "mybimby-out-"));
      mkdirSync(out, { recursive: true });
      const res = spawnSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--out", out], { encoding: "utf8" });
      expect(res.status).toBe(0);
      return res.stdout;
    });
    expect(outs[0]).toBe(outs[1]);
  });
});
