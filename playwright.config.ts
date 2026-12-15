import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: "list",
  use: {
    baseURL: "http://localhost:3100",
    trace: "retain-on-failure",
    launchOptions: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH
      ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH }
      : {},
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      command: "node e2e/mock-backend.mjs",
      url: "http://127.0.0.1:3101/ready",
      reuseExistingServer: false,
    },
    {
      command: "npm run dev -- --port 3100",
      url: "http://localhost:3100/admin/login",
      reuseExistingServer: false,
      env: {
        NODE_ENV: "development",
        GOODHANDS_E2E: "1",
        GOODHANDS_API_BASE_URL: "http://127.0.0.1:3101",
        GOODHANDS_ADMIN_ORIGIN: "http://localhost:3100",
        NEXT_TELEMETRY_DISABLED: "1",
      },
    },
  ],
});
