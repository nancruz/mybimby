/**
 * Allowlisted units (original source units, pt-PT). Do not convert between units.
 * Extending this list is an application change: it needs a reviewed PR, not a recipe PR.
 */
export const ALLOWED_UNITS: readonly string[] = [
  "g",
  "kg",
  "ml",
  "cl",
  "dl",
  "l",
  "colher de sopa",
  "colheres de sopa",
  "colher de chá",
  "colheres de chá",
  "colher de café",
  "colheres de café",
  "chávena",
  "chávenas",
  "copo",
  "copos",
  "pitada",
  "pitadas",
  "unidade",
  "unidades",
  "dente",
  "dentes",
  "folha",
  "folhas",
  "raminho",
  "raminhos",
  "lata",
  "latas",
  "embalagem",
  "embalagens",
  "fatia",
  "fatias",
  "saqueta",
  "saquetas",
  "cm",
];

export function isAllowedUnit(unit: string): boolean {
  return ALLOWED_UNITS.includes(unit);
}
