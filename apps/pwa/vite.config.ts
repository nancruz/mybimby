import { defineConfig, loadEnv, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

/** Strict CSP for production builds. connect-src only allows this origin and the catalog API origin. */
function csp(apiBase: string): Plugin {
  const apiOrigin = new URL(apiBase).origin;
  const policy = [
    "default-src 'self'",
    "script-src 'self'",
    "style-src 'self'",
    "img-src 'self' data:",
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin}`,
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

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");
  const apiBase = env.VITE_DEFAULT_API_BASE || process.env.VITE_DEFAULT_API_BASE || "http://localhost:8787";
  return {
    define: { __DEFAULT_API_BASE__: JSON.stringify(apiBase) },
    build: { sourcemap: false, target: "es2022" },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    plugins: [
      react(),
      csp(apiBase),
      VitePWA({
        registerType: "prompt",
        injectRegister: false,
        includeAssets: ["favicon.png", "apple-touch-icon.png"],
        manifest: {
          name: "MyBimby",
          short_name: "MyBimby",
          description: "Receitas privadas e cozinha guiada offline.",
          lang: "pt-PT",
          start_url: "./",
          scope: "./",
          display: "standalone",
          orientation: "any",
          background_color: "#fffdf5",
          theme_color: "#14532d",
          icons: [
            { src: "pwa-192.png", sizes: "192x192", type: "image/png" },
            { src: "pwa-512.png", sizes: "512x512", type: "image/png" },
            { src: "pwa-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
          ],
        },
        workbox: {
          // App shell only. The private catalog is never cached by the service worker.
          globPatterns: ["**/*.{js,css,html,png,webmanifest}"],
          navigateFallback: "index.html",
          runtimeCaching: [],
          cleanupOutdatedCaches: true,
        },
      }),
    ],
  };
});
