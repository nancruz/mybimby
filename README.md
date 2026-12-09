# MyBimby

Private, offline-first guided cooking for a household Thermomix TM6, without Cookidoo, voice or runtime AI. The machine is always set manually by the cook.

- `SPEC.md`: product and technical specification (source of truth).
- `TASKS.md`: backlog with status and evidence.
- `AGENTS.md`: conventions, commands, architecture boundaries and the recipe-editor workflow.

## Quick start (local, no cloud account needed)

Requires Node 26 (see `.nvmrc`).

```sh
npm ci
npm run check        # lint, typecheck, unit tests, recipe validation, catalog build, production build
npm run dev          # builds the catalog, starts the mock catalog API on :8787 and the PWA on :5173
```

Open http://localhost:5173, go to **Definições**, keep the API URL `http://localhost:8787`, paste the development token `dev-token-change-me-0123456789abcdef` and press **Emparelhar e sincronizar**.

See `docs/setup.md` for deployment, token provisioning, backup and rollback.
