import type { RecipeImage } from "@mybimby/recipe-contract";
import { CATALOG_BASE } from "./sync.ts";

/** Photos are published next to the catalog; the hash in the query busts caches when a photo changes. */
export function imageUrl(image: RecipeImage, base = CATALOG_BASE): string {
  return `${base}/images/${encodeURIComponent(image.file)}?v=${image.sha256.slice(0, 12)}`;
}

const LICENSE_LABEL: Record<RecipeImage["credit"]["license"], string> = {
  own: "foto própria",
  "CC0-1.0": "CC0",
  "CC-BY-4.0": "CC BY 4.0",
  "CC-BY-SA-4.0": "CC BY-SA 4.0",
  Unsplash: "Licença Unsplash",
  Pexels: "Licença Pexels",
};

export function licenseLabel(image: RecipeImage): string {
  return LICENSE_LABEL[image.credit.license];
}
