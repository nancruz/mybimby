import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import {
  type Catalog,
  type CatalogManifest,
  type Issue,
  type Recipe,
  canonicalJson,
  validateCollection,
  validateRecipe,
} from "@mybimby/recipe-contract";
import { checkRecipeImage, unusedImages } from "./images.ts";

export interface LoadedRecipe {
  file: string;
  recipe?: Recipe;
  issues: Issue[];
}

/** Reads and validates every recipes/*.json file (schema, semantics, filename = id, cover photo). */
export function loadRecipes(dir: string, today?: Date): LoadedRecipe[] {
  const files = readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .sort();
  return files.map((name) => {
    const file = join(dir, name);
    let data: unknown;
    try {
      data = JSON.parse(readFileSync(file, "utf8"));
    } catch (e) {
      return { file, issues: [{ level: "error", path: "/", message: `Invalid JSON: ${(e as Error).message}` }] };
    }
    const result = validateRecipe(data, today);
    const issues = [...result.issues];
    if (result.recipe && result.recipe.id !== basename(name, ".json")) {
      issues.push({ level: "error", path: "id", message: `File name must be "${result.recipe.id}.json".` });
    }
    if (result.recipe) issues.push(...checkRecipeImage(result.recipe, join(dir, "images")));
    const ok = !issues.some((i) => i.level === "error");
    return ok ? { file, recipe: result.recipe, issues } : { file, issues };
  });
}

export interface ValidationReport {
  ok: boolean;
  loaded: LoadedRecipe[];
  collectionIssues: Issue[];
}

export function validateDirectory(dir: string, today?: Date): ValidationReport {
  const loaded = loadRecipes(dir, today);
  const recipes = loaded.flatMap((l) => (l.recipe ? [l.recipe] : []));
  const collectionIssues = [...validateCollection(recipes), ...unusedImages(join(dir, "images"), recipes)];
  const ok =
    loaded.every((l) => !l.issues.some((i) => i.level === "error")) &&
    !collectionIssues.some((i) => i.level === "error");
  return { ok, loaded, collectionIssues };
}

export function formatReport(report: ValidationReport, root: string): string {
  const lines: string[] = [];
  for (const l of report.loaded) {
    const rel = l.file.startsWith(root) ? l.file.slice(root.length).replace(/^\//, "") : l.file;
    const errs = l.issues.filter((i) => i.level === "error").length;
    lines.push(`${errs ? "FAIL" : "ok  "} ${rel}`);
    for (const i of l.issues) lines.push(`     ${i.level.toUpperCase()} ${i.path}: ${i.message}`);
  }
  for (const i of report.collectionIssues) lines.push(`${i.level.toUpperCase()} ${i.path}: ${i.message}`);
  const errorCount =
    report.loaded.reduce((n, l) => n + l.issues.filter((i) => i.level === "error").length, 0) +
    report.collectionIssues.filter((i) => i.level === "error").length;
  const warningCount =
    report.loaded.reduce((n, l) => n + l.issues.filter((i) => i.level === "warning").length, 0) +
    report.collectionIssues.filter((i) => i.level === "warning").length;
  lines.push(`${report.loaded.length} recipe file(s), ${errorCount} error(s), ${warningCount} warning(s).`);
  return lines.join("\n");
}

export interface BuiltCatalog {
  manifest: CatalogManifest;
  catalogJson: string;
  manifestJson: string;
}

export const sha256Hex = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

/** Deterministic: recipes sorted by id, canonical JSON, version = first 16 hex chars of SHA-256. */
export function buildCatalog(recipes: readonly Recipe[]): BuiltCatalog {
  const sorted = [...recipes].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const catalog: Catalog = { schemaVersion: 1, recipes: sorted };
  const catalogJson = canonicalJson(catalog);
  const catalogSha256 = sha256Hex(catalogJson);
  const catalogVersion = catalogSha256.slice(0, 16);
  const manifest: CatalogManifest = {
    schemaVersion: 1,
    catalogVersion,
    catalogUrl: `releases/${catalogVersion}/catalog.json`,
    catalogSha256,
    recipeCount: sorted.length,
  };
  return { manifest, catalogJson, manifestJson: `${JSON.stringify(manifest, null, 2)}\n` };
}
