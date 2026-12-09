import type { Recipe } from "@mybimby/recipe-contract";

/** Lowercase, accent-insensitive normalisation for pt-PT search. */
export function normalize(text: string): string {
  return text
    .toLocaleLowerCase("pt-PT")
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .trim();
}

export function searchableText(r: Recipe): string {
  return normalize([r.title, r.category, ...r.tags, ...r.ingredients.map((i) => i.name)].join(" "));
}

export interface LibraryFilter {
  query: string;
  category: string | null;
  favoritesOnly: boolean;
}

export function filterRecipes(recipes: readonly Recipe[], f: LibraryFilter, favorites: ReadonlySet<string>): Recipe[] {
  const terms = normalize(f.query).split(/\s+/).filter(Boolean);
  return recipes
    .filter((r) => (f.category ? r.category === f.category : true))
    .filter((r) => (f.favoritesOnly ? favorites.has(r.id) : true))
    .filter((r) => {
      if (terms.length === 0) return true;
      const text = searchableText(r);
      return terms.every((t) => text.includes(t));
    })
    .sort((a, b) => a.title.localeCompare(b.title, "pt-PT"));
}

export function categories(recipes: readonly Recipe[]): string[] {
  return [...new Set(recipes.map((r) => r.category))].sort((a, b) => a.localeCompare(b, "pt-PT"));
}
