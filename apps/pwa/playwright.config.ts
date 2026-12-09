import { defineConfig, devices } from "@playwright/test";

/**
 * E2E against the production build (vite preview) and the local mock catalog API.
 * PW_CHROMIUM_PATH lets environments without Playwright's browser download use a local Chromium.
 */
const chromiumPath = process.env.PW_CHROMIUM_PATH;
export const E2E_TOKEN = "e2e-device-token-0123456789abcdefghijkl";
export const E2E_CATALOG_DIR = new URL("./e2e/.tmp/catalog", import.meta.url).pathname;

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: "./e2e/global-setup.ts",
  use: {
    baseURL: "http://localhost:4173",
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
      command: "node ../../scripts/mock-server.ts",
      port: 8787,
      reuseExistingServer: false,
      env: {
        MOCK_PORT: "8787",
        MOCK_CATALOG_DIR: E2E_CATALOG_DIR,
        MOCK_TOKEN: E2E_TOKEN,
        MOCK_ALLOWED_ORIGINS: "http://localhost:4173",
      },
    },
    {
      command: "npx vite preview --port 4173 --strictPort",
      port: 4173,
      reuseExistingServer: false,
    },
  ],
});
