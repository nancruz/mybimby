import { describe, expect, it } from "vitest";
import { HERO_VARIANTS, categorySymbol, heroVariant } from "./RecipeHero.tsx";

describe("recipe hero", () => {
  it("picks a stable variant from the recipe id", () => {
    expect(heroVariant("creme-de-cenoura-exemplo")).toBe(heroVariant("creme-de-cenoura-exemplo"));
    for (const id of ["a", "pao-simples-exemplo", "x".repeat(200)]) {
      const v = heroVariant(id);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(HERO_VARIANTS);
    }
  });

  it("maps categories to a symbol with a neutral fallback", () => {
    expect(categorySymbol("Sopas")).toBe("🥣");
    expect(categorySymbol("Pão e massas")).toBe("🥖");
    expect(categorySymbol("Algo novo")).toBe("🍽️");
  });
});
