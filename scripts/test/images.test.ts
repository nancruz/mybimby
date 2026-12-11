// @vitest-environment node
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import type { LocalImage, Recipe } from "@mybimby/recipe-contract";
import { validateDirectory } from "../lib/catalog.ts";
import { MAX_IMAGE_BYTES, checkRecipeImage, readImageInfo } from "../lib/images.ts";

const root = fileURLToPath(new URL("../../", import.meta.url));
const fixtures = join(root, "scripts/test/fixtures/images");
const read = (f: string) => readFileSync(join(fixtures, f));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");

/** A copy of the soup recipe with a photo in a temp recipes/ directory. */
function setup(photo = "lossy.webp", name = "creme-de-cenoura-exemplo.webp") {
  const dir = mkdtempSync(join(tmpdir(), "mybimby-img-"));
  mkdirSync(join(dir, "images"));
  copyFileSync(join(fixtures, photo), join(dir, "images", name));
  const recipe = JSON.parse(readFileSync(join(root, "recipes/creme-de-cenoura-exemplo.json"), "utf8")) as Recipe;
  const info = readImageInfo(read(photo))!;
  const image: LocalImage = {
    file: name,
    sha256: sha(read(photo)),
    width: info.width,
    height: info.height,
    alt: "Taça de creme de cenoura",
    credit: { author: "Nuno", license: "own", url: null },
  };
  recipe.image = image;
  const save = () => writeFileSync(join(dir, `${recipe.id}.json`), JSON.stringify(recipe));
  save();
  return { dir, recipe: recipe as Recipe & { image: LocalImage }, save };
}

describe("image headers", () => {
  it("reads JPEG and all WebP variants", () => {
    expect(readImageInfo(read("photo.jpg"))).toEqual({ format: "jpg", width: 800, height: 500 });
    expect(readImageInfo(read("lossy.webp"))).toEqual({ format: "webp", width: 640, height: 400 });
    expect(readImageInfo(read("lossless.webp"))).toEqual({ format: "webp", width: 400, height: 320 });
    expect(readImageInfo(read("extended.webp"))).toEqual({ format: "webp", width: 480, height: 300 });
    expect(readImageInfo(Buffer.from("<svg></svg>"))).toBeNull();
  });
});

describe("recipe photos", () => {
  it("accepts a valid photo and publishes it with the catalog", () => {
    const { dir } = setup();
    const report = validateDirectory(dir);
    expect(report.loaded[0]!.issues.filter((i) => i.level === "error")).toEqual([]);
    expect(report.ok).toBe(true);
    const out = mkdtempSync(join(tmpdir(), "mybimby-out-"));
    execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--dir", dir, "--out", out]);
    expect(existsSync(join(out, "images/creme-de-cenoura-exemplo.webp"))).toBe(true);
  });

  it("rejects a missing file, wrong hash, wrong size and mismatched format", () => {
    const { dir, recipe } = setup();
    const imagesDir = join(dir, "images");
    const paths = (r: Recipe) => checkRecipeImage(r, imagesDir).map((i) => `${i.path}: ${i.message}`);

    expect(paths({ ...recipe, image: { ...recipe.image!, file: "creme-de-cenoura-exemplo-2.webp" } })[0]).toMatch(/does not exist/);
    expect(paths({ ...recipe, image: { ...recipe.image!, sha256: "0".repeat(64) } })[0]).toMatch(/^image\.sha256: .*Expected "[0-9a-f]{64}"/);
    expect(paths({ ...recipe, image: { ...recipe.image!, width: 1000 } })[0]).toMatch(/Declared 1000x400 but the photo is 640x400/);

    copyFileSync(join(fixtures, "photo.jpg"), join(imagesDir, "creme-de-cenoura-exemplo.webp"));
    const jpgAsWebp = { ...recipe, image: { ...recipe.image!, sha256: sha(read("photo.jpg")), width: 800, height: 500 } };
    expect(paths(jpgAsWebp)).toEqual(["image.file: File content is JPG but the name says otherwise."]);
  });

  it("rejects photos over the size limit", () => {
    const { dir, recipe } = setup();
    const big = Buffer.concat([read("lossy.webp"), Buffer.alloc(MAX_IMAGE_BYTES)]);
    writeFileSync(join(dir, "images", recipe.image!.file), big);
    const issues = checkRecipeImage({ ...recipe, image: { ...recipe.image!, sha256: sha(big) } }, join(dir, "images"));
    expect(issues.map((i) => i.message).join()).toMatch(/limit is 200 KB/);
  });

  it("does not look for linked photos on disk or publish them", () => {
    const { dir, recipe, save } = setup();
    (recipe as Recipe).image = { url: "https://example.org/sopa.jpg", alt: "Sopa" };
    save();
    const report = validateDirectory(dir);
    expect(report.ok).toBe(true);
    // The stored file is now unused.
    expect(report.collectionIssues.map((i) => i.path)).toEqual(["images/creme-de-cenoura-exemplo.webp"]);
    const out = mkdtempSync(join(tmpdir(), "mybimby-out-"));
    execFileSync(process.execPath, [join(root, "scripts/build-catalog.ts"), "--dir", dir, "--out", out]);
    expect(existsSync(join(out, "images"))).toBe(false);
  });

  it("warns about photos no recipe uses", () => {
    const { dir } = setup();
    copyFileSync(join(fixtures, "photo.jpg"), join(dir, "images", "sobra.jpg"));
    const report = validateDirectory(dir);
    expect(report.ok).toBe(true);
    expect(report.collectionIssues).toContainEqual({ level: "warning", path: "images/sobra.jpg", message: "Not used by any recipe." });
  });
});
