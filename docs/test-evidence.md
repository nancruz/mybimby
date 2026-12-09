# Test evidence

Run on 2026-12-09 in the build container (Linux, Node 26.15.0) on branch `claude/project-thread-375jul` (public catalog on GitHub Pages, T21). Re-run with the commands below; CI results on the PR are authoritative.

| Command | Result |
|---|---|
| `npm ci` | OK; `workerd` no longer installed (Worker removed) |
| `npm run lint` | 0 problems |
| `npm run typecheck` | OK (contract, pwa incl. e2e and build plugin, scripts) |
| `npm test` | 13 files, 121 tests passed |
| `npm run validate` | 2 recipe files, 0 errors, 0 warnings |
| `npm run build:catalog` | catalogVersion `2440b74e47a8a588` (unchanged, deterministic) |
| `npm run build` | PWA build OK; `dist/catalog/manifest.json` + `dist/catalog/releases/2440b74e47a8a588/catalog.json` (7 KB, 1.7 KB gzip) emitted; 17 precache entries (no catalog JSON); CSP `connect-src 'self'`; robots meta + `robots.txt`; relative asset paths |
| `cd apps/pwa && PW_CHROMIUM_PATH=… npx playwright test --project=chromium-mobile --repeat-each=2` | 20/20 passed, site served under `/mybimby/` like GitHub Pages |
| `npm run e2e -- --project=webkit-mobile` | not run locally (Playwright CDN blocked in the container); runs in CI |
| `npm run dev` smoke | PWA 200 on :5173; `/catalog/manifest.json` served from `recipes/` |

Not verified: the GitHub Pages deployment itself (needs Pages enabled by the owner), any real iPhone behaviour (see TASKS.md physical checklist).
