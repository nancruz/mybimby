import { describe, expect, it } from "vitest";
import { categories, filterRecipes, normalize } from "./search.ts";
import { bread, soup } from "../test/fixtures.ts";

const all = [soup(), bread()];
const none = new Set<string>();

describe("library search", () => {
  it("is accent and case insensitive", () => {
    expect(normalize("Pão ÁGUA çé")).toBe("pao agua ce");
    expect(filterRecipes(all, { query: "PAO", category: null, favoritesOnly: false }, none).map((r) => r.id)).toEqual(["pao-simples-exemplo"]);
  });

  it("searches title, tags and ingredients with all terms", () => {
    const ids = (q: string) => filterRecipes(all, { query: q, category: null, favoritesOnly: false }, none).map((r) => r.id);
    expect(ids("cenoura")).toEqual(["creme-de-cenoura-exemplo"]);
    expect(ids("vegetariano")).toEqual(["creme-de-cenoura-exemplo"]);
    expect(ids("azeite")).toHaveLength(2);
    expect(ids("azeite farinha")).toEqual(["pao-simples-exemplo"]);
    expect(ids("inexistente")).toEqual([]);
  });

  it("filters by category and favorites", () => {
    expect(filterRecipes(all, { query: "", category: "Sopas", favoritesOnly: false }, none)).toHaveLength(1);
    expect(filterRecipes(all, { query: "", category: null, favoritesOnly: true }, new Set(["pao-simples-exemplo"]))[0]!.id).toBe("pao-simples-exemplo");
    expect(categories(all)).toEqual(["Pão e massas", "Sopas"]);
  });
});
