/**
 * Recipe cover photos stored in recipes/images/<file> (linked photos are not checked here). Checks that each referenced photo exists, is small
 * enough for phones, matches its declared format, size and SHA-256. No image libraries: only the
 * JPEG and WebP headers are read.
 */
import { createHash } from "node:crypto";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { type Issue, type LocalImage, type Recipe, isLinkedImage } from "@mybimby/recipe-contract";

/** Larger photos must be compressed first (see docs/photos.md). */
export const MAX_IMAGE_BYTES = 200 * 1024;

export interface ImageInfo {
  format: "jpg" | "webp";
  width: number;
  height: number;
}

function jpegInfo(b: Buffer): ImageInfo | null {
  if (b.length < 4 || b[0] !== 0xff || b[1] !== 0xd8) return null;
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1]!;
    if (marker === 0xff) {
      i++;
      continue;
    }
    const len = b.readUInt16BE(i + 2);
    // SOF0-SOF15 except DHT (C4), JPG (C8) and DAC (CC) carry the frame size.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { format: "jpg", height: b.readUInt16BE(i + 5), width: b.readUInt16BE(i + 7) };
    }
    i += 2 + len;
  }
  return null;
}

function webpInfo(b: Buffer): ImageInfo | null {
  if (b.length < 30 || b.toString("ascii", 0, 4) !== "RIFF" || b.toString("ascii", 8, 12) !== "WEBP") return null;
  const chunk = b.toString("ascii", 12, 16);
  if (chunk === "VP8 ") return { format: "webp", width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
  if (chunk === "VP8L") {
    const bits = b.readUInt32LE(21);
    return { format: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X") return { format: "webp", width: b.readUIntLE(24, 3) + 1, height: b.readUIntLE(27, 3) + 1 };
  return null;
}

export function readImageInfo(b: Buffer): ImageInfo | null {
  return jpegInfo(b) ?? webpInfo(b);
}

export function checkRecipeImage(recipe: Recipe, imagesDir: string): Issue[] {
  const img = recipe.image;
  if (!img || isLinkedImage(img)) return [];
  const issues: Issue[] = [];
  const err = (path: string, message: string) => issues.push({ level: "error", path, message });
  const file = join(imagesDir, img.file);
  if (!existsSync(file)) {
    err("image.file", `recipes/images/${img.file} does not exist.`);
    return issues;
  }
  const bytes = readFileSync(file);
  if (bytes.length > MAX_IMAGE_BYTES) {
    err("image.file", `Photo is ${Math.round(bytes.length / 1024)} KB; the limit is ${MAX_IMAGE_BYTES / 1024} KB. Compress it (see docs/photos.md).`);
  }
  const sha = createHash("sha256").update(bytes).digest("hex");
  if (sha !== img.sha256) err("image.sha256", `Does not match the file. Expected "${sha}".`);
  const info = readImageInfo(bytes);
  if (!info) {
    err("image.file", "Not a readable JPEG or WebP file.");
  } else {
    if (!img.file.endsWith(`.${info.format}`)) err("image.file", `File content is ${info.format.toUpperCase()} but the name says otherwise.`);
    if (info.width !== img.width || info.height !== img.height) {
      err("image", `Declared ${img.width}x${img.height} but the photo is ${info.width}x${info.height}.`);
    }
  }
  return issues;
}

/** Photos in recipes/images/ that no recipe uses (they would not be published). */
export function unusedImages(imagesDir: string, recipes: readonly Recipe[]): Issue[] {
  if (!existsSync(imagesDir)) return [];
  const used = new Set(localImages(recipes).map((i) => i.file));
  return readdirSync(imagesDir)
    .filter((f) => !f.startsWith(".") && !used.has(f))
    .map((f) => ({ level: "warning" as const, path: `images/${f}`, message: "Not used by any recipe." }));
}

/** Photos stored in recipes/images/ (linked photos are not part of the build). */
export function localImages(recipes: readonly Recipe[]): LocalImage[] {
  return recipes.flatMap((r) => (r.image && !isLinkedImage(r.image) ? [r.image] : []));
}
