/**
 * Publishes the catalog built from recipes/ to a release store.
 *   node scripts/publish-catalog.ts --target fs:<dir>            local/dry-run target
 *   node scripts/publish-catalog.ts --target r2:<bucket>         Cloudflare R2 (CI on main only)
 *   node scripts/publish-catalog.ts --target r2:<bucket> --dry-run   print plan, upload nothing
 */
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import { argValue } from "./lib/args.ts";
import { buildCatalog, formatReport, validateDirectory } from "./lib/catalog.ts";
import { fsStore, publish, r2Store } from "./lib/release.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = argValue("target");
if (!target || !/^(fs|r2):.+/.test(target)) {
  console.error("Usage: --target fs:<dir> | r2:<bucket> [--dry-run]");
  process.exit(2);
}
const report = validateDirectory(join(root, "recipes"));
if (!report.ok) {
  console.error(formatReport(report, root));
  process.exit(1);
}
const built = buildCatalog(report.loaded.flatMap((l) => (l.recipe ? [l.recipe] : [])));
const [kind, location] = [target.slice(0, 2), target.slice(3)];

if (process.argv.includes("--dry-run")) {
  console.log(`DRY RUN to ${target}:`);
  console.log(`  1. put ${built.manifest.catalogUrl} (immutable, skipped if identical)`);
  console.log(`  2. read back and verify sha256 ${built.manifest.catalogSha256}`);
  console.log("  3. put manifest.json:");
  console.log(built.manifestJson);
  process.exit(0);
}

const store = kind === "fs" ? fsStore(location) : r2Store(location, join(root, "infra/worker"));
const { uploaded } = publish(store, built);
console.log(`Published catalog ${built.manifest.catalogVersion} (${built.manifest.recipeCount} recipes, release ${uploaded ? "uploaded" : "already present"}).`);
