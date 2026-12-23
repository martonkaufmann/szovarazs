import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// Prefer the already validated Chromium cached on this Bazzite machine.
const cachedChrome = "/var/home/user/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: "http://localhost:4173",
    viewport: { width: 1280, height: 720 },
    deviceScaleFactor: 1,
    screenshot: "only-on-failure",
    launchOptions: existsSync(cachedChrome) ? { executablePath: cachedChrome } : {},
  },
  webServer: {
    command: "npm run preview",
    url: "http://localhost:4173",
    reuseExistingServer: true,
    timeout: 30_000,
  },
});
