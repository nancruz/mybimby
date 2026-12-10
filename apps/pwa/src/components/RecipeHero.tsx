/**
 * Decorative cover for a recipe. Schema v1 has no photos (and we never copy source photos), so the
 * cover is a gradient picked deterministically from the recipe id plus a symbol for the category.
 * Uses classes only: the CSP forbids inline style attributes.
 */
const CATEGORY_SYMBOL: [RegExp, string][] = [
  [/sopa|creme/i, "🥣"],
  [/p[aã]o|massa/i, "🥖"],
  [/sobremesa|doce|bolo/i, "🍰"],
  [/peixe|marisco/i, "🐟"],
  [/carne|frango/i, "🍗"],
  [/salada|legume|vegeta/i, "🥗"],
  [/bebida|batido/i, "🥤"],
];

export const HERO_VARIANTS = 6;

export function heroVariant(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % HERO_VARIANTS;
}

export function categorySymbol(category: string): string {
  return CATEGORY_SYMBOL.find(([re]) => re.test(category))?.[1] ?? "🍽️";
}

export function RecipeHero({ id, category, size = "lg" }: { id: string; category: string; size?: "lg" | "sm" }) {
  return (
    <div className={`hero hero-${size} hero-v${heroVariant(id)}`} aria-hidden="true">
      <span className="hero-symbol">{categorySymbol(category)}</span>
    </div>
  );
}
