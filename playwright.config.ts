import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// SZ_CHROME overrides Chrome; otherwise prefer the validated Chromium cached on
// this machine, falling back to Playwright's own installed Chromium (CI/other PCs).
const chromePath = process.env.SZ_CHROME ?? "/var/home/user/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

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
    launchOptions: existsSync(chromePath) ? { executablePath: chromePath } : {},
  },
  webServer: {
    command: "npm run preview",
    url: "http://localhost:4173",
    // Always serve the freshly built dist/ — never test against a stale manual preview.
    reuseExistingServer: false,
    timeout: 30_000,
  },
});
