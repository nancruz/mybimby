import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { type Page, expect } from "@playwright/test";
import { E2E_CATALOG_DIR, E2E_TOKEN } from "../playwright.config.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

export async function pair(page: Page, token = E2E_TOKEN, store = true) {
  await page.goto("/#/definicoes");
  await page.getByLabel("Código de acesso deste dispositivo").fill(token);
  if (store) await page.getByLabel(/Guardar o código neste dispositivo/).check();
  await page.getByRole("button", { name: "Emparelhar e sincronizar" }).click();
}

export async function pairAndSync(page: Page) {
  await pair(page);
  await expect(page.getByText(/Biblioteca atualizada \(2 receitas\)/)).toBeVisible();
}

/** Publishes a modified catalog into the directory served by the mock API (simulates a release). */
export function publishModifiedCatalog(mutate: (recipe: Record<string, any>) => void, id = "creme-de-cenoura-exemplo") {
  const dir = mkdtempSync(join(tmpdir(), "mybimby-e2e-recipes-"));
  cpSync(join(root, "recipes"), dir, { recursive: true });
  const file = join(dir, `${id}.json`);
  const recipe = JSON.parse(readFileSync(file, "utf8"));
  mutate(recipe);
  writeFileSync(file, JSON.stringify(recipe));
  execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--dir", dir, "--out", E2E_CATALOG_DIR]);
}

export function restoreCatalog() {
  execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--out", E2E_CATALOG_DIR]);
}
