import { describe, expect, it } from "vitest";
import { checkRevision, normalizeSourceUrl, validateCollection, validateRecipeSemantics } from "../src/semantic.ts";
import { validateRecipe, validateCatalog, isCatalogManifest } from "../src/validate.ts";
import { canonicalJson } from "../src/canonical.ts";
import type { LocalImage, Recipe } from "../src/types.ts";
import { typedRecipe } from "../fixtures/typed.ts";
import { clone, edgeCases, exampleRecipes } from "./helpers.ts";

const today = new Date("2026-12-09T12:00:00Z");
const errors = (r: Recipe) => validateRecipeSemantics(r, today).filter((i) => i.level === "error");
const warnings = (r: Recipe) => validateRecipeSemantics(r, today).filter((i) => i.level === "warning");

describe("semantic validator", () => {
  it("example recipes have no errors", () => {
    // Real clock: recipes in recipes/ carry real retrieval dates, which a fixed date would call "future".
    const now = new Date();
    for (const r of exampleRecipes()) {
      expect(validateRecipeSemantics(r, now).filter((i) => i.level === "error"), r.id).toEqual([]);
    }
  });

  it("edge cases are valid but produce review warnings", () => {
    const r = edgeCases();
    expect(errors(r)).toEqual([]);
    const paths = warnings(r).map((w) => w.path);
    expect(paths).toContain("steps[0].operation"); // turbo review reminder
    expect(paths).toContain("steps[2].operation.durationSeconds"); // no duration
  });

  const mutations: [string, (r: Recipe) => void, string][] = [
    ["duplicate ingredient id", (r) => r.ingredients.push(clone(r.ingredients[0]!)), "ingredients[2].id"],
    ["duplicate step id", (r) => r.steps.push(clone(r.steps[1]!)), "steps[2].id"],
    ["unresolvable ingredient reference", (r) => (r.steps[0]!.ingredientUses[0]!.ingredientId = "nada"), "steps[0].ingredientUses[0].ingredientId"],
    ["unit not in allowlist", (r) => (r.ingredients[0]!.amount = { kind: "exact", value: 1, unit: "cup" }), "ingredients[0].amount.unit"],
    ["inverted range", (r) => (r.ingredients[1]!.amount = { kind: "range", min: 3, max: 2, unit: "g" }), "ingredients[1].amount"],
    ["unit conversion in use", (r) => (r.steps[0]!.ingredientUses[0]!.amount = { kind: "exact", value: 0.25, unit: "l" }), "steps[0].ingredientUses[0].amount.unit"],
    ["invalid date", (r) => (r.source.retrievedAt = "2026-02-30"), "source.retrievedAt"],
    ["future date", (r) => (r.source.retrievedAt = "2027-06-01"), "source.retrievedAt"],
    ["bad url", (r) => (r.source.url = "https://"), "source.url"],
    ["temperature above TM6 manual range", (r) => (r.steps[0]!.operation!.temperature = { kind: "celsius", value: 160 }), "steps[0].operation.temperature"],
    ["temperature below range", (r) => (r.steps[0]!.operation!.temperature = { kind: "celsius", value: 20 }), "steps[0].operation.temperature"],
    ["speed above 10", (r) => (r.steps[0]!.operation!.speed = { kind: "numeric", value: 11 }), "steps[0].operation.speed"],
    ["speed off grid", (r) => (r.steps[0]!.operation!.speed = { kind: "numeric", value: 2.3 }), "steps[0].operation.speed"],
    ["progressive decreasing", (r) => (r.steps[0]!.operation!.speed = { kind: "progressive", from: 8, to: 4 }), "steps[0].operation.speed"],
    ["standard without speed", (r) => (r.steps[0]!.operation!.speed = { kind: "none" }), "steps[0].operation.speed"],
    ["mode other blocks publication", (r) => Object.assign(r.steps[0]!.operation!, { mode: "other", modeLabel: "Sous-vide" }), "steps[0].operation.mode"],
    ["knead with temperature", (r) => Object.assign(r.steps[0]!.operation!, { mode: "knead", speed: { kind: "none" } }), "steps[0].operation.temperature"],
    ["turbo with heating", (r) => Object.assign(r.steps[0]!.operation!, { mode: "turbo", speed: { kind: "none" }, durationSeconds: 1 }), "steps[0].operation.temperature"],
    ["turbo with invalid pulse", (r) => Object.assign(r.steps[0]!.operation!, { mode: "turbo", speed: { kind: "none" }, temperature: { kind: "none" }, durationSeconds: 5 }), "steps[0].operation.durationSeconds"],
    ["turbo without duration", (r) => Object.assign(r.steps[0]!.operation!, { mode: "turbo", speed: { kind: "none" }, temperature: { kind: "none" }, durationSeconds: null }), "steps[0].operation.durationSeconds"],
  ];

  it.each(mutations)("rejects: %s", (_name, mutate, path) => {
    const r = clone(typedRecipe);
    mutate(r);
    expect(errors(r).map((i) => i.path)).toContain(path);
    expect(validateRecipe(r, today).ok).toBe(false);
  });

  it("warns on high speed while heating and on very long durations", () => {
    const r = clone(typedRecipe);
    Object.assign(r.steps[0]!.operation!, { speed: { kind: "numeric", value: 8 }, durationSeconds: 6000 });
    const paths = warnings(r).map((w) => w.path);
    expect(paths).toContain("steps[0].operation.speed");
    expect(paths).toContain("steps[0].operation.durationSeconds");
    expect(errors(r)).toEqual([]);
  });

  it("does not apply TM6 rules when TM6 is not claimed, but warns", () => {
    const r = clone(typedRecipe);
    r.compatibleModels = ["TM5"];
    r.steps[0]!.operation!.temperature = { kind: "celsius", value: 160 };
    expect(errors(r)).toEqual([]);
    expect(warnings(r).map((w) => w.path)).toContain("compatibleModels");
  });
});

describe("collection checks", () => {
  it("detects duplicate ids and normalised duplicate source URLs", () => {
    const a = clone(typedRecipe);
    const b = clone(typedRecipe);
    b.id = "other";
    b.source.url = "https://WWW.example.com/typed/?utm_source=x#top";
    const c = clone(typedRecipe);
    c.source.url = "https://example.com/unique";
    const issues = validateCollection([a, b, c]);
    expect(issues.map((i) => i.message).join("\n")).toMatch(/Duplicate source URL/);
    expect(issues.map((i) => i.message).join("\n")).toMatch(/used 2 times/);
  });

  it("normalises URLs", () => {
    expect(normalizeSourceUrl("http://www.Example.com/a/?utm_medium=y&q=1#x")).toBe("https://example.com/a/?q=1");
  });
});

describe("revision monotonicity", () => {
  const head = clone(typedRecipe);
  it("accepts new recipes at revision 1 and unchanged recipes", () => {
    expect(checkRevision(undefined, head, canonicalJson)).toEqual([]);
    expect(checkRevision(head, clone(head), canonicalJson)).toEqual([]);
  });
  it("rejects content change without revision bump", () => {
    const changed = clone(head);
    changed.title = "Novo título";
    expect(checkRevision(head, changed, canonicalJson)[0]?.level).toBe("error");
    changed.revision = 2;
    expect(checkRevision(head, changed, canonicalJson)).toEqual([]);
  });
  it("rejects revision decrease", () => {
    const base = clone(head);
    base.revision = 4;
    expect(checkRevision(base, head, canonicalJson)[0]?.message).toMatch(/decreased/);
  });
});

describe("catalog and manifest validation", () => {
  it("validates catalog documents", () => {
    expect(validateCatalog({ schemaVersion: 1, recipes: exampleRecipes() }).ok).toBe(true);
    expect(validateCatalog({ schemaVersion: 2, recipes: [] }).ok).toBe(false);
    expect(validateCatalog({ schemaVersion: 1, recipes: [{ id: "x" }] }).ok).toBe(false);
    const r = clone(typedRecipe);
    expect(validateCatalog({ schemaVersion: 1, recipes: [r, clone(r)] }).ok).toBe(false);
  });
  it("checks manifest shape", () => {
    const v = "0123456789abcdef";
    const ok = { schemaVersion: 1, catalogVersion: v, catalogUrl: `releases/${v}/catalog.json`, catalogSha256: "a".repeat(64), recipeCount: 2 };
    expect(isCatalogManifest(ok)).toBe(true);
    expect(isCatalogManifest({ ...ok, catalogUrl: "https://evil.example/c.json" })).toBe(false);
    expect(isCatalogManifest({ ...ok, catalogSha256: "xyz" })).toBe(false);
  });
});

describe("canonical JSON", () => {
  it("sorts keys recursively and is stable", () => {
    expect(canonicalJson({ b: 1, a: { d: [2, 1], c: null } })).toBe('{"a":{"c":null,"d":[2,1]},"b":1}');
  });
});

describe("recipe photo rules", () => {
  const withImage = (credit: Partial<LocalImage["credit"]> = {}, file?: string): Recipe & { image: LocalImage } => {
    const r = clone(exampleRecipes().find((x) => x.id === "creme-de-cenoura-exemplo")!);
    r.image = {
      file: file ?? `${r.id}.webp`,
      sha256: "a".repeat(64),
      width: 1200,
      height: 800,
      alt: "Taça de sopa",
      credit: { author: "Nuno", license: "own", url: null, ...credit },
    };
    return r as Recipe & { image: LocalImage };
  };
  const errorPaths = (r: Recipe) => errors(r).map((i) => i.path);

  it("accepts the owner's own photo and openly licensed photos with a link", () => {
    expect(errors(withImage())).toEqual([]);
    expect(errors(withImage({ license: "CC-BY-4.0", author: "Ana", url: "https://commons.wikimedia.org/wiki/File:Soup.jpg" }))).toEqual([]);
    expect(errors(withImage({}, "creme-de-cenoura-exemplo-2.jpg"))).toEqual([]);
  });

  it("requires a file name based on the recipe id", () => {
    expect(errorPaths(withImage({}, "outra-sopa.webp"))).toEqual(["image.file"]);
  });

  it("requires an attribution link for licenses that need one", () => {
    expect(errorPaths(withImage({ license: "Unsplash", author: "Ana" }))).toEqual(["image.credit.url"]);
  });

  it("rejects stored copies of the recipe source's photo", () => {
    const r = withImage({ license: "CC-BY-4.0", author: "Ana" });
    r.image.credit.url = new URL("/foto.jpg", r.source.url).href;
    expect(errors(r).map((i) => i.message).join()).toMatch(/link it instead/);
  });

  it("accepts a photo linked from the recipe source", () => {
    const r = clone(exampleRecipes().find((x) => x.id === "creme-de-cenoura-exemplo")!);
    r.image = { url: new URL("/fotos/sopa.jpg", r.source.url).href, alt: "Taça de sopa" };
    expect(validateRecipe(r, today).issues).toEqual([]);
  });

  it("warns about portrait or very wide covers", () => {
    const r = withImage();
    r.image!.width = 600;
    r.image!.height = 900;
    expect(warnings(r).map((w) => w.path)).toContain("image");
  });
});
