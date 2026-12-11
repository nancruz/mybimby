# ADR 0007: Linked recipe photos

Status: accepted (2026-12-10, owner request in the project thread). Extends ADR 0006.

## Context
Recipes are imported from sites that show a photo of the dish. ADR 0006 only allowed photos stored in the repository, and storing a source's photo would be redistributing it. The owner asked to use the source photos by linking them instead.

## Decision
- `image` is now either the stored form from ADR 0006 or a linked form `{url, alt, width?, height?}` (JSON Schema `oneOf`; still schemaVersion 1, existing recipes unchanged).
- The recipe-editor workflow records the source's `og:image` (or main photo) URL as a linked image. Source photos are never downloaded or committed; the validator still rejects a stored photo credited to the source's site.
- The app loads linked photos lazily with `referrerpolicy="no-referrer"` and credits them to the source page. The CSP's `img-src` now includes `https:` (scripts, styles and `connect-src` stay same-origin only). A CacheFirst runtime cache (`linked-recipe-photos`, opaque responses, 150 entries, purge on quota errors) keeps them once seen.
- When a linked photo fails (removed, hotlink-blocked, offline and not cached) the generated cover is shown.

## Consequences
- Photos can disappear or change without a recipe change; the fallback keeps the UI intact.
- Opening a recipe makes the visitor's browser contact the photo's site (IP address and user agent, no referrer).
- Whether a site permits embedding is governed by its terms; a linked photo is removed if a source objects.
