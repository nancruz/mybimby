import { execFileSync } from "node:child_process";
import { existsSync, rmSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { E2E_CATALOG_DIR } from "../playwright.config.ts";

const root = fileURLToPath(new URL("../../../", import.meta.url));

export default function globalSetup() {
  if (!existsSync(fileURLToPath(new URL("../dist/index.html", import.meta.url)))) {
    throw new Error("Run `npm run build -w apps/pwa` before the E2E tests.");
  }
  rmSync(E2E_CATALOG_DIR, { recursive: true, force: true });
  execFileSync(process.execPath, [`${root}scripts/build-catalog.ts`, "--out", E2E_CATALOG_DIR], { stdio: "inherit" });
}
