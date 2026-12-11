import { defineConfig, devices } from "@playwright/test";

// Optional test account (E2E_EMAIL, E2E_PASSWORD) lives in .env.local, never in git.
try {
  process.loadEnvFile(".env.local");
} catch {
  // No local env file: tests inside the space are skipped.
}

const PORT = Number(process.env.PLAYWRIGHT_PORT ?? 3100);
export const AUTH_STATE = "playwright/.auth/member.json";

export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  use: {
    baseURL: `http://localhost:${PORT}`,
    trace: "on-first-retry",
  },
  projects: [
    // Signs in once and saves the session for the other projects.
    { name: "setup", testMatch: /auth\.setup\.ts/ },
    {
      name: "desktop",
      use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 }, storageState: AUTH_STATE },
      dependencies: ["setup"],
    },
    { name: "mobile", use: { ...devices["Pixel 7"], storageState: AUTH_STATE }, dependencies: ["setup"] },
  ],
  webServer: {
    command: `npm run dev -- --port ${PORT}`,
    url: `http://localhost:${PORT}/en/sign-in`,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
