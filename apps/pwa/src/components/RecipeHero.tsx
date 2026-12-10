import { useState } from "react";
import type { RecipeImage } from "@mybimby/recipe-contract";
import { imageUrl } from "../lib/images.ts";

/**
 * Recipe cover. Shows the recipe's photo when it has one (stored or linked, lazy loaded); otherwise,
 * or if the photo cannot load (offline before it was seen, or the linked site removed it), a gradient picked deterministically from
 * the recipe id plus a symbol for the category. Classes only: the CSP forbids inline style attributes.
 */
const CATEGORY_SYMBOL: [RegExp, string][] = [
  [/sopa|creme/i, "🥣"],
  [/p[aã]o|massa/i, "🥖"],
  [/sobremesa|doce|bolo/i, "🍰"],
  [/peixe|marisco/i, "🐟"],
  [/carne|frango/i, "🍗"],
  [/salada|legume|vegeta/i, "🥗"],
  [/bebida|batido/i, "🥤"],
];

export const HERO_VARIANTS = 6;

export function heroVariant(id: string): number {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % HERO_VARIANTS;
}

export function categorySymbol(category: string): string {
  return CATEGORY_SYMBOL.find(([re]) => re.test(category))?.[1] ?? "🍽️";
}

interface Props {
  id: string;
  category: string;
  image?: RecipeImage | undefined;
  size?: "lg" | "sm";
}

export function RecipeHero({ id, category, image, size = "lg" }: Props) {
  const [failed, setFailed] = useState(false);
  const photo = image && !failed;
  return (
    <div className={`hero hero-${size} hero-v${heroVariant(id)}${photo ? " hero-photo" : ""}`} aria-hidden={photo && size === "lg" ? undefined : true}>
      {photo ? (
        <img
          className="hero-img"
          src={imageUrl(image)}
          // Thumbnails sit next to the title, so they are decorative.
          alt={size === "lg" ? image.alt : ""}
          width={image.width}
          height={image.height}
          loading="lazy"
          decoding="async"
          // Linked photos come from other sites: send no referrer.
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <span className="hero-symbol">{categorySymbol(category)}</span>
      )}
    </div>
  );
}
