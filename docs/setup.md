# Setup, deployment and operations

Nothing in this document has been executed against a real Cloudflare account yet. No URL is live. Follow these steps as the owner; agents must not create billable resources.

## 1. Local development (no cloud)

```sh
nvm use            # Node 26
npm ci
npm run check      # lint, typecheck, unit tests, recipe validation, catalog build, production build
npm run dev        # mock API http://localhost:8787 + PWA http://localhost:5173
```

Pair in **Definições** with API `http://localhost:8787` and token `dev-token-change-me-0123456789abcdef` (development only).

E2E (production build + mock API):

```sh
npx playwright install --with-deps chromium webkit
npm run build -w apps/pwa
npm run e2e
# Without Playwright's browser download, point to a local Chromium:
PW_CHROMIUM_PATH=/path/to/chrome npm run e2e -- --project=chromium-mobile
```

## 2. Cloudflare resources (owner, once)

Check current Cloudflare pricing and limits first: R2, Workers and Pages have free tiers, but R2 requires a payment method on the account. Confirm before creating anything.

1. Create an R2 bucket `mybimby-catalog`. Keep **public access disabled** (no r2.dev URL, no custom domain on the bucket).
2. In `infra/worker/wrangler.toml` set `ALLOWED_ORIGINS` to the exact PWA origin (e.g. `https://mybimby.pages.dev` or your custom domain).
3. Create a Cloudflare Pages project `mybimby` (direct upload). The repo ships `apps/pwa/public/_headers` with anti-framing and other headers.
4. Create an API token with only: *Workers Scripts: Edit*, *Workers R2 Storage: Edit* (bucket-scoped if available), *Cloudflare Pages: Edit*. No other scopes.
5. Optional: add a Cloudflare rate-limiting rule for the Worker route (e.g. 60 requests/minute per IP).

## 3. GitHub configuration (owner)

- Branch protection on `main`: require PR, at least 1 approval, required checks `check` and `e2e`, no force pushes. If your plan does not support protection on private repos, the rule is manual: never push to `main`, always merge reviewed PRs with green checks.
- Environment `production` (Settings → Environments), with required reviewer = you, deployment branch `main` only. Secrets in this environment only (never repository-wide, never available to PRs):
  - `CLOUDFLARE_API_TOKEN`
  - `CLOUDFLARE_ACCOUNT_ID`
- Repository variables:
  - `MYBIMBY_DEPLOY=true` (enables the release job)
  - `CATALOG_API_BASE=https://mybimby-catalog.<subdomain>.workers.dev` (baked into the PWA CSP `connect-src`)
  - optional `R2_BUCKET`, `PAGES_PROJECT`

## 4. Device tokens

Provision (one token per device, revocable):

```sh
node scripts/new-device-token.ts "iphone-nuno"
```

- Give the printed token to the device (type or paste it in **Definições**). Do not store it anywhere else.
- Add the printed SHA-256 to the Worker secret. The secret is a comma-separated list of hashes:

```sh
cd infra/worker
npx wrangler secret put TOKEN_SHA256_ALLOWLIST   # paste: hash1,hash2,...
```

Keep a private note mapping labels to hashes (hashes are not secrets, but the mapping is needed to revoke).

- **Revoke**: put the secret again without that hash. The device can no longer sync; recipes already downloaded stay on it until **Apagar biblioteca deste dispositivo** is used on the device.
- **Rotate**: provision a new token, add its hash, update the device, then remove the old hash.

## 5. Release

Automatic after a reviewed PR is merged to `main` (when `MYBIMBY_DEPLOY=true` and the environment is approved):

1. `npm run check` on the merge commit.
2. `node scripts/publish-catalog.ts --target r2:<bucket>`: uploads `releases/<version>/catalog.json` (immutable, refuses to overwrite different content), reads it back and verifies SHA-256, then writes `manifest.json` last.
3. `wrangler deploy` for the Worker, `wrangler pages deploy` for the PWA.

Dry run without credentials: `node scripts/publish-catalog.ts --target r2:mybimby-catalog --dry-run` or a full local publish with `--target fs:/tmp/release`.

## 6. Rollback

Releases are kept, so rollback only repoints the manifest:

```sh
node scripts/rollback-catalog.ts --target r2:mybimby-catalog --version <previous catalogVersion>
```

Previous versions are listed in the release job logs (`Published catalog <version>`) and in the bucket under `releases/`. Devices pick it up on their next sync. Active cooking sessions are unaffected (they keep their pinned copy). Worker rollback: `npx wrangler rollback` in `infra/worker`; Pages rollback from the Pages dashboard.

## 7. Backup

- Recipes: the Git repository is the canonical store; clone it.
- Personal state per device: **Definições → Exportar dados pessoais** (favorites, history, sessions; never the token). Import merges and never overwrites.

## 8. Installing on iPhone

Open the PWA HTTPS URL in Safari → Share → *Adicionar ao ecrã principal*. Open it from the home screen, pair in **Definições**. See the physical acceptance checklist in `TASKS.md`.

## Known limitations

- Wake lock depends on the browser. Safari has the Screen Wake Lock API since 16.4, but behaviour in installed home-screen apps has differed between iOS versions, so it must be verified on the real device. The app shows its status and a manual fallback.
- The timer cannot ring with the screen locked or the app in background.
- Browser storage is not a secure enclave; a stored token can be read by anyone with access to the unlocked device.
- iOS may evict web app data after long inactivity; `navigator.storage.persist()` is requested but not guaranteed.
- Changing the API origin requires rebuilding the PWA (CSP `connect-src`).
