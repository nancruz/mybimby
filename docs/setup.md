# Setup, deployment and operations

The app (with all recipes) is a static site on free GitHub Pages, deployed by `.github/workflows/pages.yml`. There is no server, no secrets and no device pairing. Recipes are public to anyone with the URL; the site asks search engines not to index it.

## 1. Local development

```sh
nvm use            # Node 26
npm ci
npm run check      # lint, typecheck, unit tests, recipe validation, catalog build, production build
npm run dev        # PWA on http://localhost:5173; /catalog/* is rebuilt from recipes/ on each request
npm run preview    # serve the production build from apps/pwa/dist on http://localhost:4173
```

E2E (production build served under `/mybimby/`, like GitHub Pages):

```sh
npx playwright install --with-deps chromium webkit
npm run build -w apps/pwa
npm run e2e
# Without Playwright's browser download, point to a local Chromium:
(cd apps/pwa && PW_CHROMIUM_PATH=/path/to/chrome npx playwright test --project=chromium-mobile)
```

## 2. GitHub Pages (owner, once)

GitHub Pages is free for **public** repositories. On a private repository it needs a paid plan (Pro/Team). Pick one:

- **A. Make `nancruz/mybimby` public** (simplest). Settings → General → Danger Zone → Change visibility. Everything in the repo becomes readable: code, recipes, history. The repo contains no secrets.
- **B. Keep this repo private** and publish the built site to a separate public repository. Needs a deploy key or fine-grained token as a secret and a different deploy step; ask for it if you choose this.

Then, for option A:

1. Settings → Pages → *Build and deployment* → Source: **GitHub Actions**.
2. Actions → *Deploy to GitHub Pages* → *Run workflow* (or merge any PR into `main`).
3. The site is at `https://nancruz.github.io/mybimby/` (the URL is also shown on the workflow run).
4. Recommended: branch protection on `main` (require PR, required check `check`, no force pushes). Free on public repos.

Optional custom domain: Settings → Pages → Custom domain. The build uses relative paths, so nothing else changes.

## 3. Publishing recipes

1. A recipe PR is opened (see `AGENTS.md`). CI validates it.
2. The owner reviews and merges it. Nothing is published before the merge.
3. `pages.yml` runs `npm run check`, builds the app with the new catalog and deploys it. An invalid recipe fails the build and the old site stays live.
4. Devices get the new recipes the next time the app is opened or brought back to the foreground (or with **Atualizar receitas**). If the app code changed too, an **Atualizar app** banner appears; the app never reloads itself mid-recipe.

Active cooking sessions keep their pinned copy of the recipe.

## 4. Rollback

Revert the merge commit on `main` (GitHub's *Revert* button on the PR, then merge the revert PR). The revert redeploys the previous catalog and app. Devices switch on their next sync; active sessions are unaffected. A previous deployment can also be re-run from the Actions tab (*Re-run all jobs* on an older successful run).

## 5. Backup

- Recipes: the Git repository is the canonical store; clone it.
- Personal state per device: **Definições → Exportar dados pessoais** (favorites, history, sessions). Import merges and never overwrites.

## 6. Installing on iPhone

Open the site URL in Safari → Share → *Adicionar ao ecrã principal*. Open it from the home screen; the recipes download by themselves. See the physical acceptance checklist in `TASKS.md`.

## 7. Photos (future)

Schema v1 has no images. When photos are added: only rights-cleared images, committed next to the recipe, resized and compressed at build time (WebP, max ~1200 px, ~150 KB), referenced by relative path, shown with `loading="lazy"` and not precached by the service worker.

## Known limitations

- Recipes are public. `noindex` (meta tag and `robots.txt`) discourages search engines but does not hide the site. A project site's `robots.txt` is not at the domain root, so the meta tag is what crawlers actually honour.
- GitHub Pages cannot send custom HTTP headers; the CSP is a meta tag (no `frame-ancestors`).
- Wake lock depends on the browser. Safari has the Screen Wake Lock API since 16.4, but behaviour in installed home-screen apps has differed between iOS versions, so it must be verified on the real device. The app shows its status and a manual fallback.
- The timer cannot ring with the screen locked or the app in background.
- iOS may evict web app data after long inactivity; `navigator.storage.persist()` is requested but not guaranteed. The library is downloaded again on the next open.
