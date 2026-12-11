/**
 * Builds the deterministic catalog:
 *   <out>/releases/<catalogVersion>/catalog.json  (immutable)
 *   <out>/images/<file>                             (cover photos used by the recipes)
 *   <out>/manifest.json                             (pointer, written last)
 * Fails on any validation error.
 */
import { copyFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { argValue } from "./lib/args.ts";
import { localImages } from "./lib/images.ts";
import { buildCatalog, formatReport, validateDirectory } from "./lib/catalog.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = argValue("dir", join(root, "recipes"))!;
const out = argValue("out", join(root, "dist/catalog"))!;

const report = validateDirectory(dir);
if (!report.ok) {
  console.error(formatReport(report, root));
  console.error("Catalog build aborted: validation failed.");
  process.exit(1);
}
const recipes = report.loaded.flatMap((l) => (l.recipe ? [l.recipe] : []));
const built = buildCatalog(recipes);
const releaseDir = join(out, "releases", built.manifest.catalogVersion);
mkdirSync(releaseDir, { recursive: true });
writeFileSync(join(releaseDir, "catalog.json"), built.catalogJson);
for (const img of localImages(recipes)) {
  mkdirSync(join(out, "images"), { recursive: true });
  copyFileSync(join(dir, "images", img.file), join(out, "images", img.file));
}
writeFileSync(join(out, "manifest.json"), built.manifestJson);
console.log(JSON.stringify(built.manifest));
