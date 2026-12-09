/**
 * Bundles the recipe catalog into the app build. Every deploy of the site therefore carries the
 * exact catalog built from recipes/ at that commit:
 *   catalog/manifest.json                          (small pointer, fetched with no-store on each sync)
 *   catalog/releases/<catalogVersion>/catalog.json (content-addressed, safe to cache forever)
 * The build fails if any recipe is invalid. In dev the catalog is rebuilt on every request.
 */
import { join } from "node:path";
import type { Plugin } from "vite";
import { type BuiltCatalog, buildCatalog, formatReport, validateDirectory } from "../../../scripts/lib/catalog.ts";

export function buildCatalogFrom(recipesDir: string, root: string): BuiltCatalog {
  const report = validateDirectory(recipesDir);
  if (!report.ok) throw new Error(`Recipe validation failed:\n${formatReport(report, root)}`);
  return buildCatalog(report.loaded.flatMap((l) => (l.recipe ? [l.recipe] : [])));
}

export function catalogPlugin(repoRoot: string, recipesDir = join(repoRoot, "recipes")): Plugin {
  let built: BuiltCatalog | null = null;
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
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = (req.url ?? "").split("?")[0] ?? "";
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
