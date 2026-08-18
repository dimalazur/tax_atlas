import { defineConfig, devices } from "@playwright/test";

/**
 * The third seam: the product as a user meets it. Next, the local Convex
 * backend, and the seeded ruleset, with nothing mocked — the engine and
 * freshness seams are already covered, so what is left to prove here is the
 * wiring between them and the page.
 *
 * The suite only reads. It moves form state and the URL; nothing here writes to
 * the database, and nothing here deploys — the Convex backend is a prerequisite
 * rather than a `webServer` entry, so running the tests can never push code to
 * whatever `CONVEX_DEPLOYMENT` happens to name. `e2e/global-setup.ts` checks it
 * is up and seeded, and says how to fix it when it isn't.
 */
export default defineConfig({
  testDir: "./e2e",
  // Vitest claims `*.test.*` and `*.spec.*` by default. This suffix keeps the
  // two runners off each other's files without adding a vitest config to
  // referee them — which would change how the other test files run.
  testMatch: "**/*.e2e.ts",
  globalSetup: "./e2e/global-setup.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 2 : 0,
  reporter: process.env.CI ? "github" : "list",
  // generous, because a cold `next dev` compiles each route on its first hit and
  // the workers arrive together
  timeout: 60_000,
  use: {
    baseURL: "http://localhost:3000",
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: {
    command: "npm run dev",
    url: "http://localhost:3000",
    reuseExistingServer: !process.env.CI,
    timeout: 180_000,
  },
});
