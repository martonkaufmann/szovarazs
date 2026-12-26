import { defineConfig } from "@playwright/test";
import { existsSync } from "node:fs";

// SZ_CHROME overrides Chrome; otherwise prefer the validated Chromium cached on
// this machine, falling back to Playwright's own installed Chromium (CI/other PCs).
const chromePath = process.env.SZ_CHROME ?? "/var/home/user/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: process.env.GITHUB_ACTIONS ? 120_000 : 90_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  retries: process.env.GITHUB_ACTIONS ? 1 : 0,
  reporter: [["list"]],
  use: {
    // Use full Chromium (new headless mode) rather than chrome-headless-shell,
    // which diverges on display-mode/fullscreen behaviour.
    channel: "chromium",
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
