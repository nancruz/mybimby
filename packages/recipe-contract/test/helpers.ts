import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import type { Recipe } from "../src/types.ts";

export const repoRoot = fileURLToPath(new URL("../../../", import.meta.url));

export function loadJson(path: string): unknown {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function exampleRecipes(): Recipe[] {
  const dir = `${repoRoot}recipes/`;
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => loadJson(dir + f) as Recipe);
}

export const edgeCases = (): Recipe =>
  loadJson(fileURLToPath(new URL("../fixtures/valid/edge-cases.json", import.meta.url))) as Recipe;

export const clone = <T>(v: T): T => structuredClone(v);
