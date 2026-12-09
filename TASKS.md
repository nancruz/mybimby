# MyBimby — implementation backlog
Each task: small coherent commit/PR, tests, documentation as applicable, acceptance evidence. P0 = MVP; P1 = post-MVP. Execute in order unless dependencies allow parallel work. Mark status only when evidence exists.

| ID | Priority | Task | Depends on | Acceptance |
|---|---|---|---|---|
| T01 | P0 | Bootstrap private GitHub repo `mybimby` | — | Verify authenticated owner; check name collision; create private repo if authorized; otherwise report blocker and create local scaffold. Never overwrite existing work. |
| T02 | P0 | Monorepo, tooling, README, ADRs, AGENTS.md | T01 | npm workspaces, lockfile, lint/typecheck/test commands, .gitignore, .env.example without secrets; one-command local setup. |
| T03 | P0 | Define versioned JSON Schema and TS types | T02 | All contract fields and edge cases in SPEC; types aligned; original sample and valid/invalid fixtures. |
| T04 | P0 | Semantic validator | T03 | Reject bad references, duplicate IDs/source URLs, invalid settings/amounts, missing provenance, unsupported/ambiguous operations; unit tests; official TM6 references documented. |
| T05 | P0 | Agent editorial workflow | T03,T04 | AGENTS.md and reusable prompt; URL to JSON/PR process, attribution, blockers, no guessing; local/manual fallback; tests with permitted sources or original fixtures. |
| T06 | P0 | Deterministic catalog and manifest builder | T04 | Stable output and hashes; immutable version path; reproducible build; failure on invalid input; revision checks against base. |
| T07 | P0 | CI checks on PR | T02–T06 | Clean install, lint, types, unit tests, validation, build; least permissions; no deployment secrets in PR jobs. |
| T08 | P0 | Private distribution Worker + R2 config | T06 | GET/HEAD allowlist, private bucket, token auth, CORS, no shared caching; local tests for unauthorized, revoked, invalid paths and cross-origin requests. |
| T09 | P0 | Release workflow | T07,T08 | Main-only deploy after checks; uploads immutable assets then manifest; rollback script/runbook; dry run or local verification without credentials. |
| T10 | P0 | PWA shell and installability | T02 | Responsive pt-PT routes, icons, web manifest, service worker, offline shell; production build passes. |
| T11 | P0 | IndexedDB and migrations | T03,T10 | Catalog, personal state and pinned sessions separate; transactions; tests for migration and storage failures. |
| T12 | P0 | Pairing and atomic catalog sync | T08,T11 | Token handling, hash/schema checks, no destructive sync, offline fallback and last sync timestamp; mock API for local dev. |
| T13 | P0 | Library and recipe details | T11,T12 | Search, filters, favorites, ingredients and accessories, source links; accessible mobile layout. |
| T14 | P0 | Guided cooking and resume | T11,T13 | One step, parameters, checklist, navigation, pinned revision, finish/restart, reload recovery. |
| T15 | P0 | Wake lock and timer | T14 | Capability status, reacquire/release, deadline-based timer, best-effort alert; no auto-advance; tests. |
| T16 | P0 | Backup and privacy controls | T11,T12 | Export/import personal state without credentials, unpair, clear library, explicit confirmation for destructive actions. |
| T17 | P0 | End-to-end and security checks | T09,T12–T16 | Playwright Chromium/WebKit, offline/reload/update scenarios, auth and token leakage checks; CI runs tests. |
| T18 | P0 | Real device UAT and deployment handoff | T17 | Document install, setup, publishing, rollback and revocation; run available tests, list unverified physical device checks; no claim of production deployment without proof. |
| T19 | P1 | Validate five diverse real recipes | T05,T18 | Permitted source material, manual review, special modes, partial ingredient quantities; no unauthorized publication. |
| T20 | P1 | Performance and incremental sync | T18 | Add per-recipe delta only if full catalog size warrants it; maintain atomicity. |

## Status (updated 2026-12-09, Node 26.15.0, local container)

Status values: **done** = implemented with the evidence listed; **partial** = implemented but some acceptance item is unverified; **pending** = not started or needs the owner. PR links: M1 #1, M2 #2, M3/M4 #3 (stacked, unmerged).

| ID | Status | Evidence / remaining |
|---|---|---|
| T01 | done | `nancruz/mybimby` already existed (private, empty, created by owner). Bootstrapped `main` with one commit; no existing work overwritten. |
| T02 | done | npm workspaces, `package-lock.json`, `npm run lint/typecheck/test`, `.gitignore`, `.env.example`, `npm run setup`, ADRs 0001–0004, `AGENTS.md`. `npm ci` clean install OK. |
| T03 | done | `packages/recipe-contract`: schema v1, types, generated CSP-safe validator, original sample recipes, valid/invalid fixtures; 30 schema tests. |
| T04 | partial | Semantic validator + 32 tests (incl. collection, revision, catalog/manifest checks). TM6 limits documented in `docs/tm6-rules.md`; several marked **verify** because the official Vorwerk PDF was unreachable from the build environment. |
| T05 | partial | `AGENTS.md` workflow + reusable prompt + manual fallback. Not exercised end to end with a real permitted source (that is T19 / the separate agent). |
| T06 | done | `scripts/build-catalog.ts`, `check-revisions.ts`; determinism, immutability, failure on invalid input tested (scripts tests). Same version `2440b74e47a8a588` on repeated builds. |
| T07 | partial | `.github/workflows/ci.yml` (`contents: read`, no secrets, `pull_request`). First run on PR #1 failed (vitest project roots), fixed. `check` green on PRs #1, #2, #3; `e2e` green on #3 (run 48321428363). Branch protection not configured (owner setting). |
| T08 | done (local) | Worker handler: GET/HEAD allowlist, bearer token hashes, 401/403, CORS allowlist, `private, no-store`, 304 after auth; 27 tests + HTTP integration tests via mock. `wrangler deploy --dry-run` builds. Not deployed: no credentials. |
| T09 | partial | `release.yml` (main only, `production` environment, disabled until `MYBIMBY_DEPLOY=true`), publish/rollback scripts tested against a filesystem store, dry-run mode. Never run against R2. |
| T10 | done | Vite + React PWA, pt-PT, manifest, icons, Workbox app-shell precache, strict CSP; `npm run build` OK. Installability on iPhone unverified. |
| T11 | partial | Dexie v1 with separate stores, transactional sync and sessions; storage-failure test. No schema migration exists yet, so no migration test beyond the versioning convention. |
| T12 | done | Pairing (consent to store token, in-memory otherwise), manifest/hash/schema/count checks, atomic switch, offline fallback, last sync, mock API; 16 sync tests + E2E. |
| T13 | done | Search (accent-insensitive), category, favorites, details with source/attribution; unit + component + E2E tests. |
| T14 | done | Checklist, one step, machine settings, ≥48 px nav, pinned revision, finish/restart with confirmation, reload resume; tests + E2E. |
| T15 | partial | Wake lock controller (feature detection, reacquire, release) and deadline timer with best-effort beep; unit tests + E2E. Real device behaviour unverified. |
| T16 | done | Export/import without credentials (validated, no overwrite), unpair, clear library, two-step confirmation; tests + E2E. |
| T17 | done (automated) | 10 Playwright scenarios: locally 10/10 Chromium (30/30 with `--repeat-each=3`); GitHub Actions run 48321428363: 20/20 passed on Chromium (Pixel 7) and WebKit (iPhone 15 profile), no retries. Simulated WebKit is not a real iPhone (see T18). |
| T18 | partial | `docs/setup.md` (install, Cloudflare, secrets, tokens, release, rollback, backup). No production deployment. Physical iPhone checklist below: **all unverified**. |
| T19 | pending | P1. |
| T20 | pending | P1. |

Known: `npm audit` reports 4 moderate advisories in build-time dependencies of `vite-plugin-pwa` (glob/minimatch via workbox-build); not shipped to the client. Fix requires a breaking downgrade; revisit when upstream updates.

## Suggested milestones
- M1 (T01–T07): recipe editorial pipeline works locally and CI validates PRs.
- M2 (T08–T09): private catalog distribution implemented and testable; production setup conditional on credentials.
- M3 (T10–T16): functional local-first PWA against mock or real catalog.
- M4 (T17–T18): tested MVP and operational handoff.

## Physical iPhone acceptance checklist
- Install from HTTPS via Safari; relaunch standalone.
- Pair, sync a catalog, open recipe, check ingredients, navigate steps.
- Leave screen visible for longer than normal auto-lock; verify wake lock status and behavior after background/foreground.
- Start/pause/resume timer and check visual and foreground sound alerts; do not assume background reliability.
- Enable airplane mode; relaunch and complete recipe; force close/reopen mid-session.
- Publish changed recipe and sync during session; current revision remains pinned.
- Revoke token; confirm online sync denied and cached content remains until locally cleared.
