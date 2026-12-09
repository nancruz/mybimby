# ADR 0004: Local-first PWA

Status: accepted (2026-12-09)

## Decision
- React + TypeScript + Vite, `vite-plugin-pwa` (Workbox `generateSW`) precaches only the app shell. The catalog is not cached by the service worker; it is stored explicitly in IndexedDB (Dexie).
- IndexedDB stores are separated: `settings` (pairing; dropped in schema v2, see ADR 0005), `catalogs` + `meta` (catalog versions and active pointer), `favorites`, `sessions` (cooking sessions with a pinned snapshot of the recipe revision).
- Sync is atomic: the new catalog is verified (SHA-256, schema, semantics) before a single Dexie transaction stores it and switches the active pointer. Failure leaves the previous library intact.
- Cooking sessions embed a copy of the recipe revision they started with, so catalog updates never change an active session.
- No router library: a small hash router keeps the app shell trivially cacheable on static hosting.
