# MyBimby — Product & technical specification
Version 1.1 (2026-12-09: public catalog on GitHub Pages) | Target: personal/family use, Portugal | TM6

## 1. Problem and outcome
Replace the convenience of Cookidoo guided cooking, not the TM6 firmware. A user sends a recipe URL to an external AI agent; the agent prepares a structured recipe for review and publication. A locally installed web app downloads the recipe library published with it and guides cooking offline. No Cookidoo account, runtime AI, voice commands, speech synthesis or direct machine integration. The user manually sets the TM6 controls.

## 2. Scope and decisions
- One GitHub monorepo `mybimby`, with app and recipe pipeline deployed together. Do not reuse the earlier prototype unless explicitly requested. No existing repository should be overwritten.
- PWA (React, TypeScript, Vite), mobile-first, pt-PT, IndexedDB via Dexie, service worker (e.g. Workbox), Screen Wake Lock API with feature detection. Installed web app, not native iOS binary; HTTPS required outside localhost.
- Git is the canonical recipe store. The owner decided (2026-12-09) that recipes may be public: the catalog is built into the app at build time and the whole app is served as a static site from free GitHub Pages. No server, credentials or device pairing. No relational database or cross-device sync of personal state. The site is not meant for search engines (robots `noindex`). A device needs Internet for first install and to receive updates, then cooks offline.
- External editorial agent (ChatGPT Project or coding agent with browsing and GitHub access). No model API key or AI inference in the app. Agent uses repo schema and instructions; humans approve via PR. Do not assume any particular agent can access websites or create PRs; verify capabilities and provide manual fallbacks.
- Intended low-cost household usage; verify current hosting limits and billing requirements before provisioning. No paid resource creation without approval.

## 3. User journeys and functional requirements
| ID | Requirement / acceptance |
|---|---|
| FR01 | Agent receives URL, retrieves accessible source, records attribution and transforms into JSON. If blocked, seek permitted equivalent sources first. With owner approval, independently authored adaptations may be proposed; never bypass paywalls or represent proposed settings as original. |
| FR02 | Agent creates branch and draft PR, showing source, changes, uncertainties and validation results or explicit pending CI status. Local validation is optional when unavailable; GitHub Actions must pass before owner review and merge. No direct main writes or auto-merge. Unresolved material ambiguity blocks publication. |
| FR03 | CI validates all recipes and schema, verifies semantic constraints, builds deterministic catalog; publish only reviewed main commits with passing checks. |
| FR04 | First run downloads the catalog published with the app automatically. No registration, account or pairing UI. Show connection errors clearly. |
| FR05 | Library supports search (title/tags/ingredients, accent-insensitive), category filter, local favorites and recipe details including source link, servings, time, ingredients and accessories. |
| FR06 | Ingredient checklist and start cooking; display one actionable step, prominent quantities, instructions, and machine settings; previous/next controls at least 48 CSS px; no automatic advance. |
| FR07 | Persist recipe ID, pinned recipe revision, step ID, checklist and session status after each change; reload or app restart resumes exactly where left off. Finish/restart requires deliberate action; updates must not change an active session. |
| FR08 | Request screen wake lock while actively cooking and visible; reacquire on visibilitychange when appropriate, release on exit; display status and fallback instructions if unsupported/denied. Never claim guaranteed wake lock in background. |
| FR09 | Optional per-step timer, start/pause/reset, deadline-based rather than tick-count; expiry visual + best-effort sound when foreground. Do not promise locked-screen alarms. Timer is a convenience, not TM6 control. |
| FR10 | Offline app shell and last complete catalog; interrupted sync preserves previous library. Show last successful sync, manual refresh, and useful first-run offline error. |
| FR11 | Local favorites/history/checklists remain separate from catalog revisions; export/import local state as JSON, validate imports, never silently overwrite existing data. |
| FR12 | Accessibility: large text, high contrast, keyboard/focus support, accessible labels, landscape/mobile layouts, no reliance on color alone. |

## 4. Contract (JSON Schema draft 2020-12)
Agent must implement strict schema and typed TS model, examples and fixtures before UI. Use additionalProperties:false for closed objects; version explicitly. IDs stable and unique; `revision` increases on changes. No unsafe HTML; strings rendered as text. Suggested fields:
- Recipe: schemaVersion (1), id (slug), revision (positive int), title, locale (pt-PT), category, tags[], compatibleModels (includes TM6 only if supported), servings (positive number or null), prepTimeSeconds and totalTimeSeconds (nonnegative int or null), source {url, author nullable, title nullable, retrievedAt ISO date}, ingredients[], accessories[], steps[]. Optional image: either stored {file, sha256, width, height, alt, credit {author, license, url}} for the owner's own or openly licensed photos, or linked {url, alt, width?, height?} for the source's photo, loaded from its original https address (see docs/photos.md).
- Ingredient: id, name, amount {kind: exact|range|text, value/unit or min/max/unit or text}, optional note. Preserve original units, do not infer gram conversions; support fractions, ranges, to taste. 
- Optional provenance: `origin` is `original`, `equivalent` or `adapted`; `tested` is a boolean recording actual owner culinary testing, not CI. Adaptations require explicit `tested`. Missing provenance means unspecified legacy status. Show adaptation and testing status on detail and cooking screens. Deploy the updated app before publishing recipes using new fields; older strict validators may reject the new catalog and retain the prior one.
- Step: id, kind manual|machine|wait, instruction (complete self-contained text including quantities where explicit), ingredientUses[] {ingredientId, amount optional}, accessories[], warnings[], operation nullable. Manual/wait steps have no machine operation; wait may have optional durationSeconds. Split multi-operation steps without changing source order; preserve context and safety guidance.
- Machine operation: mode standard|knead|turbo|other; durationSeconds nullable; temperature discriminated union none|celsius(value)|varoma; speed discriminated union none|numeric(value)|spoon|progressive(from,to); reverse boolean; sourceSettingText; modeLabel only if necessary. Special modes must be verified for TM6; unsupported/ambiguous modes block publication rather than guessing. Do not conflate unset temperature with zero or Varoma with a fixed Celsius value.
- Semantic checks: unique IDs, resolvable ingredient references, consistent amount kinds and ranges, positive durations when supplied, valid units/URLs, valid model/operation combinations based on verified TM6 official instructions, duplicate source URL detection and revision monotonicity. Schema validity is NOT cooking safety validation. Preserve lid, measuring cup, basket and hot-liquid instructions. Never infer safety-related settings. Do not automatically rescale quantities in MVP.

Illustrative partial operation (not a complete recipe):
```json
{"id":"s2","kind":"machine","instruction":"Adiciona 20 g de azeite e programa conforme indicado.","ingredientUses":[{"ingredientId":"azeite","amount":{"kind":"exact","value":20,"unit":"g"}}],"accessories":[],"warnings":[],"operation":{"mode":"standard","durationSeconds":300,"temperature":{"kind":"celsius","value":120},"speed":{"kind":"numeric","value":1},"reverse":false,"sourceSettingText":"5 min/120 °C/vel 1"}}
```

## 5. Architecture and interfaces
```
URL -> external agent -> recipe JSON -> PR -> CI + human review -> main
  -> GitHub Actions: checks + app build with bundled catalog -> GitHub Pages
  -> installed PWA -> IndexedDB -> guided cooking (offline)
```
Proposed tree:
```
mybimby/
  apps/pwa/                 # client, SW, UI, local persistence
  packages/recipe-contract/ # schema, TS types, validation, fixtures
  recipes/                  # one JSON per recipe, stable ID
  scripts/                  # validate/build/catalog checks
  docs/                     # ADRs, setup, agent workflow, test evidence
  .github/workflows/        # PR checks and GitHub Pages deploy
  AGENTS.md
  README.md
  SPEC.md
  TASKS.md
```
Use npm workspaces, pinned dependency lockfile, supported Node LTS verified at setup. No secrets in repo, client bundle, logs or catalog.

### Distribution
- The app build (`apps/pwa/build/catalog-plugin.ts`) validates `recipes/` and emits, next to the app:
  - `catalog/manifest.json`: schemaVersion, catalogVersion (content hash), catalogUrl (relative immutable path), catalogSha256, recipeCount.
  - `catalog/releases/{version}/catalog.json`: full recipe collection. The build fails on any invalid recipe.
- The app fetches the manifest same-origin with `no-store` on start-up, when it returns to the foreground and on manual refresh; it downloads the release only when the version changed, verifies SHA-256, schema and count, then switches the active version in IndexedDB in one transaction. Any failure keeps the previous library. Do not compare content hashes as ordered numbers.
- The service worker precaches the app shell only; the catalog lives in IndexedDB, so new recipes arrive on the next open even before the new app version is activated. App code updates show an "Atualizar app" banner (the app never reloads itself mid-recipe) and are checked on open, on return to the foreground and hourly.
- Deploy: `.github/workflows/pages.yml` runs `npm run check` and publishes `apps/pwa/dist` to GitHub Pages on every push to `main` (i.e. after a reviewed PR is merged). Rollback = revert the commit on `main` (the revert redeploys).
- Privacy: recipes are public to anyone with the URL. `<meta name="robots" content="noindex">` plus `robots.txt` discourage indexing (a project site's `robots.txt` is not at the domain root, so the meta tag is the effective control). Personal state (favorites, history, sessions) never leaves the device.
- Security: strict CSP (`connect-src 'self'`, no third-party scripts), recipe text rendered as text only. GitHub Pages cannot set custom headers, so anti-framing relies on the absence of anything worth clickjacking.
- Photos (optional `image`, owner decision 2026-12-10): own or openly licensed only, committed to `recipes/images/` already compressed (JPEG/WebP, max 1200 px, max 200 KB, enforced by the validator together with the SHA-256 and real dimensions), published to `catalog/images/`, lazy-loaded (`loading="lazy"`), not precached; cached by the service worker once seen. Linked photos (owner decision 2026-12-10, ADR 0007) are loaded from their original site with no referrer, cached once seen, and never copied; the CSP allows `img-src https:`. Without a photo, or when one fails to load, the app shows a generated cover.
- CI: least privilege; no secrets needed; no untrusted pull_request_target execution; protect main when plan permits. If unavailable, document manual approval rule.

## 6. Quality and release
Unit tests for schema, business validation, deterministic build, sync and timer logic; integration tests for the catalog build plugin and catalog failures; Playwright mobile Chromium and WebKit for library, navigation, reload, offline, update during session and error states. Real iPhone Safari/installed PWA acceptance required for wake lock, persistence, offline and timer; simulator is not a substitute. Include a small original or licensed complete recipe for UI testing plus malformed fixtures; no copyrighted photos or unauthorized recipe redistribution. Review any culinary sample before actual use. Preserve source attribution. Because the catalog is public, only publish content you may redistribute: link the source and write instructions in your own words rather than copying third-party text verbatim. 

MVP release gate: all automated checks green, reviewed example catalog, successful sync from the deployed site, offline completion and resume demonstrated, security tests pass; real-device checks explicitly reported (pending if not performed). Document limitations, setup, backup, deploy and rollback.

## 7. Out of scope
Voice, TTS, runtime AI, scraping service, TM6 firmware/jailbreak/control, user account system, synced personal state, nutrition, shopping lists, weekly planning, automatic scaling, public recipe marketplace, native apps and paid hosting by default.
