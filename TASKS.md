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
