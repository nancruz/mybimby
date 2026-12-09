# Test evidence

Run on 2026-12-09 in the build container (Linux, Node 26.15.0, npm 11.21.3). Re-run with the commands below; CI results on the PRs are authoritative.

| Command | Result |
|---|---|
| `npm ci` (clean, no node_modules) | OK, 0 install-script prompts (esbuild/workerd approved in `allowScripts`) |
| `npm run lint` | 0 problems |
| `npm run typecheck` | OK (contract, worker, pwa incl. e2e, scripts) |
| `npm test` | 14 files, 156 tests passed |
| `npm run validate` | 2 recipe files, 0 errors, 0 warnings |
| `npm run build:catalog` (twice) | identical manifest, catalogVersion `2440b74e47a8a588` |
| `npm run build` | Worker `wrangler deploy --dry-run` OK; PWA build OK, 17 precache entries, CSP meta present, no `eval`/`new Function` in bundle |
| `npm run e2e -- --project=chromium-mobile` with `PW_CHROMIUM_PATH` (Chrome for Testing 158) | 10/10 passed; 30/30 with `--repeat-each=3` |
| `npm run e2e -- --project=webkit-mobile` | not run locally (Playwright CDN blocked in the container). GitHub Actions run 48321428363 on PR #3: 20/20 passed (Chromium + WebKit) |
| `npm run dev` smoke | PWA 200 on :5173; mock API 401 without token, 200 with dev token |

Unit test breakdown: contract schema 30, semantic 32; scripts catalog 9, mock server 3, release 5; worker 27; PWA backup 9, format 4, search 3, sessions 4, sync 16, timer 4, wake lock 4, app/component 6.

Not verified: any real Cloudflare deployment, any real iPhone behaviour (see TASKS.md physical checklist).
