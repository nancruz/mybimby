/**
 * Repoints manifest.json to a previously published release after verifying its hash.
 *   node scripts/rollback-catalog.ts --target r2:<bucket> --version <16-hex>
 */
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { argValue } from "./lib/args.ts";
import { fsStore, r2Store, rollback } from "./lib/release.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const target = argValue("target");
const version = argValue("version");
if (!target || !/^(fs|r2):.+/.test(target) || !version) {
  console.error("Usage: --target fs:<dir>|r2:<bucket> --version <catalogVersion>");
  process.exit(2);
}
const store = target.startsWith("fs:") ? fsStore(target.slice(3)) : r2Store(target.slice(3), join(root, "infra/worker"));
const manifest = rollback(store, version);
console.log(`manifest.json now points to ${manifest.catalogVersion} (${manifest.recipeCount} recipes).`);
