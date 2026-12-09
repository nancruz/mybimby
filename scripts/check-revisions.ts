/**
 * Compares recipes/ in the working tree with a git base ref (default origin/main):
 * changed content must increase `revision`; revisions never decrease.
 * Usage: node scripts/check-revisions.ts --base origin/main
 */
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { type Issue, type Recipe, canonicalJson, checkRevision } from "@mybimby/recipe-contract";
import { argValue } from "./lib/args.ts";
import { loadRecipes } from "./lib/catalog.ts";

const root = fileURLToPath(new URL("../", import.meta.url));
const base = argValue("base", "origin/main")!;

function git(args: string[]): string {
  return execFileSync("git", args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
}

let baseFiles: string[];
try {
  baseFiles = git(["ls-tree", "--name-only", `${base}:recipes`]).split("\n").filter((f) => f.endsWith(".json"));
} catch {
  console.log(`Base ref "${base}" has no recipes/ directory; nothing to compare.`);
  process.exit(0);
}

const baseRecipes = new Map<string, Recipe>();
for (const f of baseFiles) {
  try {
    const r = JSON.parse(git(["show", `${base}:recipes/${f}`])) as Recipe;
    baseRecipes.set(r.id, r);
  } catch {
    // Invalid recipes on the base are reported by validate; ignore here.
  }
}
const head = new Map<string, Recipe>();
for (const l of loadRecipes(`${root}recipes`)) if (l.recipe) head.set(l.recipe.id, l.recipe);

const issues: Issue[] = [];
for (const id of new Set([...baseRecipes.keys(), ...head.keys()])) {
  issues.push(...checkRevision(baseRecipes.get(id), head.get(id), canonicalJson));
}
for (const i of issues) console.log(`${i.level.toUpperCase()} ${i.path}: ${i.message}`);
const errors = issues.filter((i) => i.level === "error").length;
console.log(`Revision check against ${base}: ${errors} error(s), ${issues.length - errors} warning(s).`);
process.exit(errors ? 1 : 0);
