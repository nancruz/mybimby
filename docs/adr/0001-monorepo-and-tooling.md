# ADR 0001: Monorepo, npm workspaces and Node LTS

Status: accepted (2026-12-09)

## Context
SPEC.md asks for one private monorepo with independently deployable app and recipe pipeline, npm workspaces, a pinned lockfile and the current supported Node LTS.

## Decision
- npm workspaces: `packages/recipe-contract`, `apps/pwa`. Root `scripts/` hold repository tooling (validation, catalog build). (`infra/worker` was removed by ADR 0005.)
- Node 26 (active LTS "Lithium" on 2026-12-09, verified against nodejs.org/dist/index.json). `.nvmrc` and `engines` pin the major.
- TypeScript is executed directly by Node's built-in type stripping for scripts (no build step, no `tsx`). Source uses only erasable syntax (`erasableSyntaxOnly`) and explicit `.ts` import extensions so the same files work in Node, Vite, Vitest and Wrangler (esbuild).
- TypeScript 6.0 (not 7.x) because `typescript-eslint` does not yet support 7.x.
- Vitest projects for every module from the root, ESLint flat config at the root.

## Consequences
- `recipe-contract` is consumed as source (`exports` points to `.ts`). It has no build output.
- Contributors need Node 26; older Node versions cannot run the `.ts` scripts.
