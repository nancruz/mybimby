import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { schemaIssues, validateRecipe } from "../src/validate.ts";
import { generateValidatorSource } from "../scripts/generator.ts";
import { typedRecipe } from "../fixtures/typed.ts";
import { clone, edgeCases, exampleRecipes } from "./helpers.ts";

const schemaPath = fileURLToPath(new URL("../schema/recipe.v1.schema.json", import.meta.url));
const generatedPath = fileURLToPath(new URL("../src/generated/validate-recipe.js", import.meta.url));

const photo = () => ({
  file: "x.webp",
  sha256: "a".repeat(64),
  width: 1200,
  height: 800,
  alt: "Foto",
  credit: { author: "Nuno", license: "own", url: null },
});

describe("JSON schema", () => {
  it("generated standalone validator is up to date", () => {
    const expected = generateValidatorSource(JSON.parse(readFileSync(schemaPath, "utf8")));
    expect(readFileSync(generatedPath, "utf8")).toBe(expected);
  });

  it("generated validator does not use eval or new Function (CSP)", () => {
    const code = readFileSync(generatedPath, "utf8");
    expect(code).not.toMatch(/new Function|\beval\(|require\(/);
  });

  it("accepts an optional cover photo", () => {
    const r = base();
    r.image = photo();
    expect(schemaIssues(r)).toEqual([]);
    r.image = { url: "https://example.org/fotos/sopa.jpg?w=1200", alt: "Foto", width: 1200, height: 800 };
    expect(schemaIssues(r)).toEqual([]);
  });

  it("accepts the example recipes, edge cases and typed fixture", () => {
    for (const r of [...exampleRecipes(), edgeCases(), typedRecipe]) {
      expect(schemaIssues(r), r.id).toEqual([]);
    }
  });

  const base = () => clone(typedRecipe) as unknown as Record<string, any>;
  it("accepts adapted provenance with explicit testing status", () => {
    const r = base();
    r.origin = "adapted";
    r.tested = false;
    expect(schemaIssues(r)).toEqual([]);
    r.tested = true;
    expect(schemaIssues(r)).toEqual([]);
  });

  const cases: [string, (r: Record<string, any>) => void][] = [
    ["adapted without testing status", (r) => { r.origin = "adapted"; delete r.tested; }],
    ["invalid origin", (r) => (r.origin = "unknown")],
    ["invalid testing status", (r) => (r.tested = "yes")],
    ["extra top-level property (closed object)", (r) => (r.html = "<b>x</b>")],
    ["wrong schemaVersion", (r) => (r.schemaVersion = 2)],
    ["non-slug id", (r) => (r.id = "Bad Id")],
    ["revision 0", (r) => (r.revision = 0)],
    ["wrong locale", (r) => (r.locale = "pt-BR")],
    ["unknown model", (r) => (r.compatibleModels = ["TM31"])],
    ["negative servings", (r) => (r.servings = -1)],
    ["fractional prep seconds", (r) => (r.prepTimeSeconds = 1.5)],
    ["missing source", (r) => delete r.source],
    ["missing source.retrievedAt", (r) => delete r.source.retrievedAt],
    ["image with unsupported format", (r) => (r.image = { ...photo(), file: "x.png" })],
    ["image with path in file name", (r) => (r.image = { ...photo(), file: "../x.webp" })],
    ["image with unknown license", (r) => (r.image = { ...photo(), credit: { author: "A", license: "all-rights-reserved", url: null } })],
    ["image wider than 1200 px", (r) => (r.image = { ...photo(), width: 1600 })],
    ["image without alt text", (r) => (r.image = { ...photo(), alt: " " })],
    ["image with http credit url", (r) => (r.image = { ...photo(), credit: { author: "A", license: "CC0-1.0", url: "http://x.org" } })],
    ["image with extra field", (r) => (r.image = { ...photo(), html: "<b>" })],
    ["linked image over http", (r) => (r.image = { url: "http://example.org/a.jpg", alt: "Foto" })],
    ["linked image without alt", (r) => (r.image = { url: "https://example.org/a.jpg" })],
    ["linked image with javascript url", (r) => (r.image = { url: "javascript:alert(1)", alt: "Foto" })],
    ["image with both url and file", (r) => (r.image = { ...photo(), url: "https://example.org/a.jpg" })],
    ["non-http source url", (r) => (r.source.url = "ftp://x")],
    ["no ingredients", (r) => (r.ingredients = [])],
    ["exact amount without unit", (r) => delete r.ingredients[0].amount.unit],
    ["amount kind mixed fields", (r) => (r.ingredients[0].amount = { kind: "exact", min: 1, max: 2, unit: "g" })],
    ["zero amount", (r) => (r.ingredients[0].amount.value = 0)],
    ["blank instruction", (r) => (r.steps[0].instruction = "   ")],
    ["manual step with operation", (r) => (r.steps[1].operation = clone(r.steps[0].operation))],
    ["machine step without operation", (r) => (r.steps[0].operation = null)],
    ["wait duration on manual step", (r) => (r.steps[1].durationSeconds = 60)],
    ["temperature zero instead of none", (r) => (r.steps[0].operation.temperature = { kind: "celsius" })],
    ["varoma with value", (r) => (r.steps[0].operation.temperature = { kind: "varoma", value: 120 })],
    ["unknown speed kind", (r) => (r.steps[0].operation.speed = { kind: "fast" })],
    ["progressive missing to", (r) => (r.steps[0].operation.speed = { kind: "progressive", from: 1 })],
    ["unknown mode", (r) => (r.steps[0].operation.mode = "sousvide")],
    ["missing sourceSettingText", (r) => delete r.steps[0].operation.sourceSettingText],
    ["reverse not boolean", (r) => (r.steps[0].operation.reverse = "yes")],
    ["image field not in v1", (r) => (r.image = "https://example.com/x.jpg")],
  ];
  it.each(cases)("rejects: %s", (_name, mutate) => {
    const r = base();
    mutate(r);
    expect(validateRecipe(r).ok).toBe(false);
  });
});
