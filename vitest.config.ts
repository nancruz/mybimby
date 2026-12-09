import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

import { fileURLToPath } from "node:url";

const projects = [
  { name: "contract", root: "packages/recipe-contract", include: ["test/**/*.test.ts"], environment: "node" },
  { name: "scripts", root: "scripts", include: ["test/**/*.test.ts"], environment: "node" },
  {
    name: "pwa",
    root: "apps/pwa",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx", "build/**/*.test.ts"],
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
    alias: { "virtual:pwa-register": fileURLToPath(new URL("apps/pwa/src/test/pwa-register-stub.ts", import.meta.url)) },
  },
];

export default defineConfig({
  test: {
    // Only modules that exist in this checkout (keeps stacked milestone branches green).
    projects: projects.filter((p) => existsSync(p.root)).map(({ alias, ...test }) => ({ test, resolve: alias ? { alias } : undefined })),
  },
});
