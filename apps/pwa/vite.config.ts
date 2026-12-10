import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";
import { catalogPlugin } from "./build/catalog-plugin.ts";

const repoRoot = fileURLToPath(new URL("../../", import.meta.url));

/** Strict CSP for production builds. The catalog is same-origin, so connect-src is 'self' only. */
function csp(): Plugin {
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    // https: for recipe photos linked from their original sites (sent without a referrer).
    "img-src 'self' data: https:",
    "font-src 'self'",
    "connect-src 'self'",
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
  return {
    name: "mybimby-csp",
    apply: "build",
    transformIndexHtml(html) {
      return html.replace("<!--CSP-->", `<meta http-equiv="Content-Security-Policy" content="${policy}" />`);
    },
  };
}

export default defineConfig(() => {
  return {
    // Relative base: works at https://<user>.github.io/<repo>/ and at a custom domain root alike
    // (routing is hash based, so every page is index.html).
    base: "./",
    build: { sourcemap: false, target: "es2022" },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    plugins: [
      react(),
      csp(),
      catalogPlugin(repoRoot),
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        includeAssets: ["favicon.png", "apple-touch-icon.png"],
        manifest: {
          name: "MyBimby",
          short_name: "MyBimby",
          description: "Receitas e cozinha guiada offline.",
          lang: "pt-PT",
          start_url: "./",
          scope: "./",
          display: "standalone",
          orientation: "any",
          background_color: "#0e0f0e",
          theme_color: "#0e0f0e",
          icons: [
            { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // App shell only. The catalog (catalog/*.json) is fetched by the app on each start and stored
          // in IndexedDB, so a new deploy's recipes arrive without waiting for a service-worker update.
          globPatterns: ["**/*.{js,css,html,png,webmanifest}"],
          navigateFallback: "index.html",
          // Recipe photos are loaded lazily and kept for offline use once seen. URLs carry the photo's
          // hash, so a changed photo is a new cache entry and old ones age out.
          runtimeCaching: [
            {
              urlPattern: ({ url }) => url.pathname.includes("/catalog/images/"),
              handler: "CacheFirst",
              options: {
                cacheName: "recipe-photos",
                expiration: { maxEntries: 300, maxAgeSeconds: 60 * 60 * 24 * 365 },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              // Linked photos from other sites: opaque responses, kept once seen for offline use.
              urlPattern: ({ request, sameOrigin }) => !sameOrigin && request.destination === "image",
              handler: "CacheFirst",
              options: {
                cacheName: "linked-recipe-photos",
                expiration: { maxEntries: 150, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [0, 200] },
              },
            },
          ],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
  };
});
