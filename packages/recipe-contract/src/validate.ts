import { validate as schemaValidate } from "./generated/validate-recipe.js";
import type { Catalog, CatalogManifest, Recipe } from "./types.ts";
import { type Issue, validateCollection, validateRecipeSemantics } from "./semantic.ts";

export interface RecipeValidationResult {
  ok: boolean;
  recipe?: Recipe;
  issues: Issue[];
}

/** Structural (JSON Schema) validation only. */
export function schemaIssues(data: unknown): Issue[] {
  if (schemaValidate(data)) return [];
  return (schemaValidate.errors ?? []).map((e) => ({
    level: "error" as const,
    path: e.instancePath || "/",
    message: `${e.keyword}: ${e.message ?? "invalid"}${Object.keys(e.params).length ? ` ${JSON.stringify(e.params)}` : ""}`,
  }));
}

/** Schema + semantic validation. ok=false if any error-level issue exists. */
export function validateRecipe(data: unknown, today?: Date): RecipeValidationResult {
  const structural = schemaIssues(data);
  if (structural.length > 0) return { ok: false, issues: structural };
  const recipe = data as Recipe;
  const issues = validateRecipeSemantics(recipe, today);
  return { ok: !issues.some((i) => i.level === "error"), recipe, issues };
}

/** Validates a full catalog document (used by the PWA before switching versions). */
export function validateCatalog(data: unknown): { ok: boolean; catalog?: Catalog; issues: Issue[] } {
  if (typeof data !== "object" || data === null || (data as Catalog).schemaVersion !== 1 || !Array.isArray((data as Catalog).recipes)) {
    return { ok: false, issues: [{ level: "error", path: "/", message: "Not a schemaVersion 1 catalog." }] };
  }
  const issues: Issue[] = [];
  for (const [i, r] of (data as Catalog).recipes.entries()) {
    const res = validateRecipe(r);
    for (const issue of res.issues) if (issue.level === "error") issues.push({ ...issue, path: `recipes[${i}]${issue.path}` });
  }
  if (issues.length === 0) issues.push(...validateCollection((data as Catalog).recipes).filter((i) => i.level === "error"));
  return issues.length ? { ok: false, issues } : { ok: true, catalog: data as Catalog, issues };
}

const SHA256_HEX = /^[0-9a-f]{64}$/;
const VERSION = /^[0-9a-f]{16}$/;

export function isCatalogManifest(data: unknown): data is CatalogManifest {
  if (typeof data !== "object" || data === null) return false;
  const m = data as Record<string, unknown>;
  return (
    m.schemaVersion === 1 &&
    typeof m.catalogVersion === "string" && VERSION.test(m.catalogVersion) &&
    m.catalogUrl === `releases/${m.catalogVersion}/catalog.json` &&
    typeof m.catalogSha256 === "string" && SHA256_HEX.test(m.catalogSha256) &&
    typeof m.recipeCount === "number" && Number.isInteger(m.recipeCount) && m.recipeCount >= 0
  );
}
