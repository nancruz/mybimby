# ADR 0005: Public catalog bundled with the app on GitHub Pages

Status: accepted (2026-12-09). Supersedes ADR 0003.

## Context
The owner decided recipes do not need to be private. The R2 + Worker + device-token design (ADR 0003) needed a Cloudflare account with a payment method, secrets, token provisioning and pairing on each device, for no remaining benefit.

## Decision
- The PWA build (`apps/pwa/build/catalog-plugin.ts`) validates `recipes/` with the same code as CI (`scripts/lib/catalog.ts`) and emits `catalog/manifest.json` and `catalog/releases/<version>/catalog.json` into `apps/pwa/dist`. An invalid recipe fails the build.
- The whole app is a static site on free GitHub Pages, deployed by `.github/workflows/pages.yml` on every push to `main` after `npm run check`. Vite `base: "./"` with hash routing, so the same build works under `/<repo>/` or a custom domain.
- The app keeps the existing atomic sync (manifest → hash-verified release → IndexedDB transaction), now same-origin and without credentials. It syncs on start-up, on return to the foreground and on demand. The service worker precaches the app shell only, so catalog updates do not wait for a service-worker update; code updates use the existing "Atualizar app" prompt plus hourly/foreground update checks.
- Dexie schema v2 drops the `settings` table, deleting any stored token from older installs.
- `noindex` via `<meta name="robots">` and `robots.txt`.

## Consequences
- Anyone with the URL can read the recipes. Only content that may be redistributed is published (see AGENTS.md).
- GitHub Pages on a private repository needs a paid plan. Free options: make `nancruz/mybimby` public, or publish the built site to a separate public repository. The owner chooses; agents never change visibility.
- No custom HTTP headers on GitHub Pages: CSP is delivered by meta tag (no `frame-ancestors`).
- Size: recipes are text (~3–4 KB each, ~1 KB gzipped), so hundreds of recipes stay well under 1 MB. Per-recipe deltas (T20) only if that changes.
