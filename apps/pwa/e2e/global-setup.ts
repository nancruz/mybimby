import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { restoreCatalog } from "./helpers.ts";

export default function globalSetup() {
  if (!existsSync(fileURLToPath(new URL("../dist/catalog/manifest.json", import.meta.url)))) {
    throw new Error("Run `npm run build -w apps/pwa` before the E2E tests.");
  }
  restoreCatalog();
}
