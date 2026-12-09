# ADR 0002: Recipe contract (JSON Schema 2020-12 + semantic validator)

Status: accepted (2026-12-09)

## Decision
- `packages/recipe-contract/schema/recipe.v1.schema.json` is the canonical structural contract (`schemaVersion: 1`). Closed objects use `additionalProperties: false`.
- TypeScript types in `src/types.ts` are hand-written and kept aligned by tests that validate typed fixtures against the schema.
- The schema is compiled at development time into a standalone validator (`src/generated/validate-recipe.js`, Ajv standalone). The PWA therefore never needs `eval`/`new Function`, which keeps a strict Content Security Policy possible. A test fails if the generated file is stale.
- Semantic rules (references, units, TM6 operation constraints, duplicates, revisions) live in `src/semantic.ts`. Errors block publication; warnings are reported in PRs for human review.
- Schema validity is not cooking-safety validation. Humans review every recipe PR.

## TM6 operation rules
See `docs/tm6-rules.md` for the rule table and its references, including which rules still need verification against the official Vorwerk manual.
