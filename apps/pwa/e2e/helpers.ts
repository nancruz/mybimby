import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Page, expect } from "@playwright/test";
import { E2E_CATALOG_DIR } from "../playwright.config.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

/** Number of recipes in the repository, so the tests keep passing as recipes are added. */
export const RECIPE_COUNT = readdirSync(join(root, "recipes")).filter((f) => f.endsWith(".json")).length;

/** Library counter text, e.g. "3 de 3 receitas". */
export const shownOf = (shown = RECIPE_COUNT) => `${shown} de ${RECIPE_COUNT} receitas`;

/** First visit: the app downloads the catalog published with the site by itself. */
export async function openAndSync(page: Page) {
  await page.goto("#/");
  await expect(page.getByText(shownOf())).toBeVisible();
}

/** Simulates a new deploy of the site with a modified recipe. */
export function publishModifiedCatalog(mutate: (recipe: Record<string, any>) => void, id = "creme-de-cenoura-exemplo") {
  const dir = mkdtempSync(join(tmpdir(), "mybimby-e2e-recipes-"));
  cpSync(join(root, "recipes"), dir, { recursive: true });
  const file = join(dir, `${id}.json`);
  const recipe = JSON.parse(readFileSync(file, "utf8"));
  mutate(recipe);
  writeFileSync(file, JSON.stringify(recipe));
  execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--dir", dir, "--out", E2E_CATALOG_DIR]);
}

/** Puts back the catalog built from the repository recipes (what `vite build` emitted). */
export function restoreCatalog() {
  execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--out", E2E_CATALOG_DIR]);
}
