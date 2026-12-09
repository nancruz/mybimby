import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the production build, served under /mybimby/ like a GitHub Pages project site.
 * PW_CHROMIUM_PATH lets environments without Playwright's browser download use a local Chromium.
 */
const chromiumPath = process.env.PW_CHROMIUM_PATH;
export const E2E_BASE_PATH = "/mybimby/";
/** The catalog published with the build; tests overwrite it to simulate a new deploy. */
export const E2E_CATALOG_DIR = new URL("./dist/catalog", import.meta.url).pathname;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: `http://localhost:4173${E2E_BASE_PATH}`,
    trace: "retain-on-failure",
    serviceWorkers: "allow",
  },
  projects: [
    {
      name: "chromium-mobile",
      use: { ...devices["Pixel 7"], launchOptions: chromiumPath ? { executablePath: chromiumPath } : {} },
    },
    { name: "webkit-mobile", use: { ...devices["iPhone 15"] } },
  ],
  webServer: [
    {
      command: "node e2e/static-server.ts",
      port: 4173,
      reuseExistingServer: false,
      env: { PORT: "4173", BASE_PATH: E2E_BASE_PATH },
    },
  ],
});
