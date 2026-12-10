# ADR 0006: Optional recipe cover photos

Status: accepted (2026-12-10, owner approval in the project thread).

## Context
The redesigned UI has a cover at the top of each recipe. Schema v1 had no image field, and recipe sources' photos may not be redistributed.

## Decision
- Add an optional `image` object to schema v1: `file`, `sha256`, `width`, `height`, `alt`, `credit {author, license, url}`. Optional fields keep every existing recipe valid, so `schemaVersion` stays 1.
- Licenses are an allowlist: `own`, `CC0-1.0`, `CC-BY-4.0`, `CC-BY-SA-4.0`, `Unsplash`, `Pexels`. Licenses that need attribution require `credit.url`. A credit URL on the recipe source's site is rejected.
- Photos are committed to `recipes/images/` already compressed. The validator (`scripts/lib/images.ts`) checks existence, size (≤ 200 KB), format, real dimensions and SHA-256 by reading JPEG/WebP headers, with no image library. Compression at build time was considered and rejected: it needs a native dependency (sharp) and makes builds slower and less deterministic.
- `sha256` lives in the recipe JSON, so a changed photo changes the recipe and the existing revision check applies. The app requests `catalog/images/<file>?v=<hash prefix>`, so caches never show a stale photo.
- The service worker does not precache photos; a CacheFirst runtime cache keeps them once seen. Without a photo, or if it fails to load, the app shows a generated gradient cover.

## Consequences
- Contributors must compress photos themselves (docs/photos.md gives a no-install option).
- Recipes opened only while offline before their photo was ever seen show the generated cover.
