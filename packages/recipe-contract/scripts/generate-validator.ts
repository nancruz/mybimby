/**
 * Compiles the JSON Schema into a standalone ESM validator so runtime code (the PWA)
 * never needs eval/new Function and can run under a strict CSP.
 * Usage: node scripts/generate-validator.ts [--check]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { generateValidatorSource } from "./generator.ts";

const schemaPath = fileURLToPath(new URL("../schema/recipe.v1.schema.json", import.meta.url));
const outPath = fileURLToPath(new URL("../src/generated/validate-recipe.js", import.meta.url));

const source = generateValidatorSource(JSON.parse(readFileSync(schemaPath, "utf8")));

if (process.argv.includes("--check")) {
  const current = readFileSync(outPath, "utf8");
  if (current !== source) {
    console.error("src/generated/validate-recipe.js is stale. Run: npm run generate -w packages/recipe-contract");
    process.exit(1);
  }
  console.log("Generated validator is up to date.");
} else {
  writeFileSync(outPath, source);
  console.log(`Wrote ${outPath}`);
}
