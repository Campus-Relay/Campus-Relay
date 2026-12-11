import { defineConfig, devices } from "@playwright/test";

const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://localhost:3000";
const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE;

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 45000,
  use: { baseURL, ...devices["Desktop Chrome"], launchOptions: { executablePath } },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command: "npm run dev -- --hostname localhost",
    url: baseURL,
    reuseExistingServer: true,
    timeout: 120000,
  },
});
