# MyBimby — Product & technical specification
Version 1.0 (proposed) | Target: personal/family use, Portugal | TM6

## 1. Problem and outcome
Replace the convenience of Cookidoo guided cooking, not the TM6 firmware. A user sends a recipe URL to an external AI agent; the agent prepares a structured recipe for review and publication. A locally installed web app synchronizes the central recipe library and guides cooking offline. No Cookidoo account, runtime AI, voice commands, speech synthesis or direct machine integration. The user manually sets the TM6 controls.

## 2. Scope and decisions
- One private GitHub monorepo `mybimby` initially, with independently deployable app and recipe pipeline. Do not reuse the earlier prototype unless explicitly requested. No existing repository should be overwritten.
- PWA (React, TypeScript, Vite), mobile-first, pt-PT, IndexedDB via Dexie, service worker (e.g. Workbox), Screen Wake Lock API with feature detection. Installed web app, not native iOS binary; HTTPS required outside localhost.
- Git is the canonical recipe store. Cloudflare private R2 bucket + Worker for read-only catalog distribution; static PWA hosted on Cloudflare Pages or equivalent. No relational database or cross-device sync of personal state. The app shell may be public; recipe content is private. A device needs Internet for first install, pairing and sync, then cooks offline.
- External editorial agent (ChatGPT Project or coding agent with browsing and GitHub access). No model API key or AI inference in the app. Agent uses repo schema and instructions; humans approve via PR. Do not assume any particular agent can access websites or create PRs; verify capabilities and provide manual fallbacks.
- Intended low-cost household usage; verify current hosting limits and billing requirements before provisioning. No paid resource creation without approval.

## 3. User journeys and functional requirements
| ID | Requirement / acceptance |
|---|---|
| FR01 | Agent receives URL, retrieves accessible source, records attribution and transforms into JSON. If blocked, ask for permitted source text; never bypass paywalls or invent missing information. |
| FR02 | Agent creates branch and PR, showing source, changes, uncertainties and validation results. No direct main writes or auto-merge. Unresolved material ambiguity blocks publication. |
| FR03 | CI validates all recipes and schema, verifies semantic constraints, builds deterministic catalog; publish only reviewed main commits with passing checks. |
| FR04 | First-run settings accept a device-specific revocable read credential and sync. No registration or account UI required. Show connection errors without exposing secrets. |
| FR05 | Library supports search (title/tags/ingredients, accent-insensitive), category filter, local favorites and recipe details including source link, servings, time, ingredients and accessories. |
| FR06 | Ingredient checklist and start cooking; display one actionable step, prominent quantities, instructions, and machine settings; previous/next controls at least 48 CSS px; no automatic advance. |
| FR07 | Persist recipe ID, pinned recipe revision, step ID, checklist and session status after each change; reload or app restart resumes exactly where left off. Finish/restart requires deliberate action; updates must not change an active session. |
| FR08 | Request screen wake lock while actively cooking and visible; reacquire on visibilitychange when appropriate, release on exit; display status and fallback instructions if unsupported/denied. Never claim guaranteed wake lock in background. |
| FR09 | Optional per-step timer, start/pause/reset, deadline-based rather than tick-count; expiry visual + best-effort sound when foreground. Do not promise locked-screen alarms. Timer is a convenience, not TM6 control. |
| FR10 | Offline app shell and last complete catalog; interrupted sync preserves previous library. Show last successful sync, manual refresh, and useful first-run offline error. |
| FR11 | Local favorites/history/checklists remain separate from catalog revisions; export/import local state as JSON (exclude credentials), validate imports, never silently overwrite existing data. |
| FR12 | Accessibility: large text, high contrast, keyboard/focus support, accessible labels, landscape/mobile layouts, no reliance on color alone. |

## 4. Contract (JSON Schema draft 2020-12)
Agent must implement strict schema and typed TS model, examples and fixtures before UI. Use additionalProperties:false for closed objects; version explicitly. IDs stable and unique; `revision` increases on changes. No unsafe HTML; strings rendered as text. Suggested fields:
- Recipe: schemaVersion (1), id (slug), revision (positive int), title, locale (pt-PT), category, tags[], compatibleModels (includes TM6 only if supported), servings (positive number or null), prepTimeSeconds and totalTimeSeconds (nonnegative int or null), source {url, author nullable, title nullable, retrievedAt ISO date}, ingredients[], accessories[], steps[]. Optional image only when rights established; never hotlink by default.
- Ingredient: id, name, amount {kind: exact|range|text, value/unit or min/max/unit or text}, optional note. Preserve original units, do not infer gram conversions; support fractions, ranges, to taste. 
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
  -> deterministic release builder -> private R2 -> read-only Worker
  -> installed PWA -> IndexedDB -> guided cooking (offline)
```
Proposed tree:
```
mybimby/
  apps/pwa/                 # client, SW, UI, local persistence
  packages/recipe-contract/ # schema, TS types, validation, fixtures
  recipes/                  # one JSON per recipe, stable ID
  scripts/                  # validate/build/publish/catalog checks
  infra/worker/             # authenticated read-only API, tests
  docs/                     # ADRs, setup, agent workflow, test evidence
  .github/workflows/        # PR checks and main release
  AGENTS.md
  README.md
  SPEC.md
  TASKS.md
```
Use npm workspaces, pinned dependency lockfile, supported Node LTS verified at setup. No secrets in repo, client bundle, logs or catalog.

### Distribution
- `GET /manifest.json`: schemaVersion, catalogVersion (commit SHA or content hash), catalogUrl (relative immutable path), catalogSha256, recipeCount.
- `GET /releases/{version}/catalog.json`: full recipe collection for household-scale MVP; validate and verify SHA-256 before transactionally switching active version. Versioned per-recipe files/deltas later if needed. Manifest is published last, after all immutable objects are verified. Retain previous releases for rollback; rollback repoints manifest to previous valid version. Do not compare content hashes as ordered numbers.
- Worker serves only allowlisted GET/HEAD paths; authenticate every request including conditional requests, use `Authorization: Bearer ...`, return 401/403 appropriately. No bucket public access, directory listing or write endpoints. Restrict CORS to app origin; TLS, rate limits as appropriate, no credential logging. Authenticated responses must not enter shared/public caches; service worker caches app shell only, private catalog stored explicitly in IndexedDB.
- Per-device random high-entropy token, read-only, revocable server-side (store hashes in secret configuration or other protected store). Manual provisioning via documented admin workflow; no GitHub PAT on device. Credential may persist locally for convenience (explicit consent; browser storage is not a secure enclave and XSS/device access may expose it). CSP, no third-party runtime scripts, clear token on unpair. Revocation blocks future sync but cannot erase already downloaded offline copies. Provide local delete-library action.
- CI: least privilege; no deploy secrets on PRs; no untrusted pull_request_target execution; protect main when plan permits. If unavailable, document manual approval rule. Cloud deployment uses scoped CI credentials. Setup can be tested with local mock server; do not claim real deployment without credentials/evidence.

## 6. Quality and release
Unit tests for schema, business validation, deterministic build, sync and timer logic; integration tests for Worker auth/CORS/path restrictions and catalog failures; Playwright mobile Chromium and WebKit for library, navigation, reload, offline, update during session and error states. Real iPhone Safari/installed PWA acceptance required for wake lock, persistence, offline and timer; simulator is not a substitute. Include a small original or licensed complete recipe for UI testing plus malformed fixtures; no copyrighted photos or unauthorized recipe redistribution. Review any culinary sample before actual use. Preserve source attribution and use only content permitted for private storage. 

MVP release gate: all automated checks green, reviewed example catalog, successful private sync test, offline completion and resume demonstrated, security tests pass; real-device checks explicitly reported (pending if not performed). No public recipe catalog. Document limitations, setup, backup, token rotation, deploy and rollback.

## 7. Out of scope
Voice, TTS, runtime AI, scraping service, TM6 firmware/jailbreak/control, user account system, synced personal state, nutrition, shopping lists, weekly planning, automatic scaling, public recipe marketplace, native apps and paid hosting by default.
