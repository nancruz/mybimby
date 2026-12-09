import type { Recipe } from "../src/types.ts";

/** Typed fixture: compile-time check that the TS model can express a schema-valid recipe. */
export const typedRecipe: Recipe = {
  schemaVersion: 1,
  id: "typed-fixture",
  revision: 1,
  title: "Fixture tipada",
  locale: "pt-PT",
  category: "Testes",
  tags: ["teste"],
  compatibleModels: ["TM6"],
  servings: 2,
  prepTimeSeconds: 60,
  totalTimeSeconds: 120,
  source: { url: "https://example.com/typed", author: "Autor", title: "Título", retrievedAt: "2026-02-01" },
  ingredients: [
    { id: "leite", name: "leite", amount: { kind: "exact", value: 250, unit: "ml" } },
    { id: "acucar", name: "açúcar", amount: { kind: "range", min: 1, max: 2, unit: "colheres de sopa" }, note: "a gosto" },
  ],
  accessories: [],
  steps: [
    {
      id: "aquecer",
      kind: "machine",
      instruction: "Aquece 250 ml de leite 4 min/90 °C/vel 2.",
      ingredientUses: [{ ingredientId: "leite", amount: { kind: "exact", value: 250, unit: "ml" } }],
      accessories: [],
      warnings: [],
      operation: {
        mode: "standard",
        durationSeconds: 240,
        temperature: { kind: "celsius", value: 90 },
        speed: { kind: "numeric", value: 2 },
        reverse: false,
        sourceSettingText: "4 min/90 °C/vel 2",
      },
    },
    { id: "adocar", kind: "manual", instruction: "Adoça a gosto.", ingredientUses: [{ ingredientId: "acucar" }], accessories: [], warnings: [], operation: null },
  ],
};
