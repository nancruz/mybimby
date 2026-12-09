# MyBimby

Offline-first guided cooking for a household Thermomix TM6, without Cookidoo, voice or runtime AI. The machine is always set manually by the cook. Recipes live in `recipes/`, are reviewed through pull requests, and are published with the app on GitHub Pages.

- `SPEC.md`: product and technical specification (source of truth).
- `TASKS.md`: backlog with status and evidence.
- `AGENTS.md`: conventions, commands, architecture boundaries and the recipe-editor workflow.

## Quick start (local)

Requires Node 26 (see `.nvmrc`).

```sh
npm ci
npm run check        # lint, typecheck, unit tests, recipe validation, catalog build, production build
npm run dev          # PWA on http://localhost:5173, catalog served live from recipes/
```

The app downloads the recipes by itself on first open; there is nothing to configure.

See `docs/setup.md` for GitHub Pages deployment, updates, rollback and backup.
