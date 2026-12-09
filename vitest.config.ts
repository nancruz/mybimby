import { existsSync } from "node:fs";
import { defineConfig } from "vitest/config";

const projects = [
  { name: "contract", root: "packages/recipe-contract", include: ["test/**/*.test.ts"], environment: "node" },
  { name: "scripts", root: "scripts", include: ["test/**/*.test.ts"], environment: "node" },
  { name: "worker", root: "infra/worker", include: ["test/**/*.test.ts"], environment: "node" },
  {
    name: "pwa",
    root: "apps/pwa",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    environment: "jsdom",
    setupFiles: ["./src/test/setup.ts"],
  },
];

export default defineConfig({
  test: {
    // Only modules that exist in this checkout (keeps stacked milestone branches green).
    projects: projects.filter((p) => existsSync(p.root)).map((test) => ({ test })),
  },
});
