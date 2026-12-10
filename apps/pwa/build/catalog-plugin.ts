/**
 * Bundles the recipe catalog into the app build. Every deploy of the site therefore carries the
 * exact catalog built from recipes/ at that commit:
 *   catalog/manifest.json                          (small pointer, fetched with no-store on each sync)
 *   catalog/releases/<catalogVersion>/catalog.json (content-addressed, safe to cache forever)
 *   catalog/images/<file>                          (cover photos; the app adds ?v=<sha256> to the URL)
 * The build fails if any recipe is invalid. In dev the catalog is rebuilt on every request.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { Plugin } from "vite";
import { localImages } from "../../../scripts/lib/images.ts";
import { type BuiltCatalog, buildCatalog, formatReport, validateDirectory } from "../../../scripts/lib/catalog.ts";

export function buildCatalogFrom(recipesDir: string, root: string): BuiltCatalog & { images: string[] } {
  const report = validateDirectory(recipesDir);
  if (!report.ok) throw new Error(`Recipe validation failed:\n${formatReport(report, root)}`);
  const recipes = report.loaded.flatMap((l) => (l.recipe ? [l.recipe] : []));
  return { ...buildCatalog(recipes), images: localImages(recipes).map((i) => i.file) };
}

export function catalogPlugin(repoRoot: string, recipesDir = join(repoRoot, "recipes")): Plugin {
  let built: ReturnType<typeof buildCatalogFrom> | null = null;
  return {
    name: "mybimby-catalog",
    buildStart() {
      built = buildCatalogFrom(recipesDir, repoRoot);
      this.addWatchFile(recipesDir);
    },
    generateBundle() {
      if (!built) return;
      this.emitFile({ type: "asset", fileName: "catalog/manifest.json", source: built.manifestJson });
      this.emitFile({ type: "asset", fileName: `catalog/${built.manifest.catalogUrl}`, source: built.catalogJson });
      for (const file of built.images) {
        this.emitFile({ type: "asset", fileName: `catalog/images/${file}`, source: readFileSync(join(recipesDir, "images", file)) });
      }
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0] ?? "";
        const img = /\/catalog\/images\/([a-z0-9-]+\.(webp|jpg))$/.exec(path);
        if (img) {
          try {
            const body = readFileSync(join(recipesDir, "images", img[1]!));
            res.setHeader("Content-Type", img[2] === "jpg" ? "image/jpeg" : "image/webp");
            res.end(body);
          } catch {
            res.statusCode = 404;
            res.end();
          }
          return;
        }
        const m = /\/catalog\/(manifest\.json|releases\/[0-9a-f]{16}\/catalog\.json)$/.exec(path);
        if (!m) return next();
        try {
          const current = buildCatalogFrom(recipesDir, repoRoot);
          const body = m[1] === "manifest.json" ? current.manifestJson : m[1] === current.manifest.catalogUrl ? current.catalogJson : null;
          res.statusCode = body === null ? 404 : 200;
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          res.setHeader("Cache-Control", "no-store");
          res.end(body ?? "{}");
        } catch (e) {
          res.statusCode = 500;
          res.end((e as Error).message);
        }
      });
    },
  };
}
