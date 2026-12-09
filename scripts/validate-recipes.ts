/** Validates all recipes: JSON Schema, semantic rules, filename = id, duplicate ids/source URLs. */
import { fileURLToPath } from "node:url";
import { argValue } from "./lib/args.ts";
import { formatReport, validateDirectory } from "./lib/catalog.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const dir = argValue("dir", `${root}recipes`)!;
const report = validateDirectory(dir);
console.log(formatReport(report, root));
process.exit(report.ok ? 0 : 1);
