/** TypeScript model of schema/recipe.v1.schema.json. Keep in sync (tests enforce it via fixtures). */

export const SCHEMA_VERSION = 1 as const;

export type MachineModel = "TM5" | "TM6" | "TM7";

export type Amount =
  | { kind: "exact"; value: number; unit: string }
  | { kind: "range"; min: number; max: number; unit: string }
  | { kind: "text"; text: string };

export interface Ingredient {
  id: string;
  name: string;
  amount: Amount;
  note?: string;
}

export interface IngredientUse {
  ingredientId: string;
  amount?: Amount;
}

export type Temperature =
  | { kind: "none" }
  | { kind: "celsius"; value: number }
  | { kind: "varoma" };

export type Speed =
  | { kind: "none" }
  | { kind: "numeric"; value: number }
  | { kind: "spoon" }
  | { kind: "progressive"; from: number; to: number };

export type OperationMode = "standard" | "knead" | "turbo" | "other";

export interface MachineOperation {
  mode: OperationMode;
  /** Seconds. For turbo: duration of each pulse. null = not specified by source. */
  durationSeconds: number | null;
  /** Number of pulses (turbo) or repetitions stated by the source. */
  repetitions?: number;
  temperature: Temperature;
  speed: Speed;
  reverse: boolean;
  /** The machine setting exactly as written in the source, e.g. "5 min/120 °C/vel 1". */
  sourceSettingText: string;
  modeLabel?: string;
}

export type StepKind = "manual" | "machine" | "wait";

export interface Step {
  id: string;
  kind: StepKind;
  instruction: string;
  ingredientUses: IngredientUse[];
  accessories: string[];
  warnings: string[];
  /** Only for wait steps. */
  durationSeconds?: number;
  operation: MachineOperation | null;
}

export interface RecipeSource {
  url: string;
  author: string | null;
  title: string | null;
  /** ISO date YYYY-MM-DD */
  retrievedAt: string;
}

export type ImageLicense = "own" | "CC0-1.0" | "CC-BY-4.0" | "CC-BY-SA-4.0" | "Unsplash" | "Pexels";

/**
 * Cover photo stored in the repository. Only the owner's own photos or openly licensed ones; never
 * copied from the recipe source. The file is recipes/images/<file>; sha256 pins its content (a new
 * photo changes the recipe JSON, so the revision check applies).
 */
export interface LocalImage {
  file: string;
  sha256: string;
  width: number;
  height: number;
  alt: string;
  credit: { author: string; license: ImageLicense; url: string | null };
}

/**
 * Cover photo linked from its original address (usually the recipe source's photo). Not stored or
 * copied; the app loads it from there and falls back to a generated cover if it is unavailable.
 */
export interface LinkedImage {
  url: string;
  alt: string;
  width?: number;
  height?: number;
}

export type RecipeImage = LocalImage | LinkedImage;

export const isLinkedImage = (img: RecipeImage): img is LinkedImage => "url" in img;

export interface Recipe {
  schemaVersion: typeof SCHEMA_VERSION;
  id: string;
  revision: number;
  title: string;
  locale: "pt-PT";
  category: string;
  tags: string[];
  compatibleModels: MachineModel[];
  servings: number | null;
  prepTimeSeconds: number | null;
  totalTimeSeconds: number | null;
  source: RecipeSource;
  /** Optional for legacy recipes; adapted recipes require an explicit testing status. */
  origin?: "original" | "equivalent" | "adapted";
  tested?: boolean;
  image?: RecipeImage;
  ingredients: Ingredient[];
  accessories: string[];
  steps: Step[];
}

/** Distribution format, see SPEC.md section 5. */
export interface CatalogManifest {
  schemaVersion: typeof SCHEMA_VERSION;
  catalogVersion: string;
  catalogUrl: string;
  catalogSha256: string;
  recipeCount: number;
}

export interface Catalog {
  schemaVersion: typeof SCHEMA_VERSION;
  recipes: Recipe[];
}
