import { defineConfig } from "@playwright/test";

/**
 * Browser smoke tests (pnpm test:e2e). They sign up throwaway users, so
 * they must never point at real data: E2E_MONGODB_URI is required and has
 * to be a local replica set (see e2e/README.md).
 */
const uri = process.env.E2E_MONGODB_URI ?? "";
if (!/^mongodb:\/\/(127\.0\.0\.1|localhost)(:\d+)?\//.test(uri)) {
  throw new Error(
    "Set E2E_MONGODB_URI to a LOCAL replica set, e.g. mongodb://127.0.0.1:27099/pocketbook_e2e?replicaSet=rs0. Refusing to run against anything else.",
  );
}
const PORT = Number(process.env.E2E_PORT ?? 3470);

export default defineConfig({
  testDir: "e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    // The installed Chrome: no browser download needed.
    channel: "chrome",
    headless: true,
    viewport: { width: 1280, height: 860 },
    trace: "retain-on-failure",
  },
  webServer: {
    command: `pnpm exec next dev -p ${PORT}`,
    url: `http://localhost:${PORT}/auth/login`,
    timeout: 180_000,
    reuseExistingServer: false,
    env: {
      MONGODB_URI: uri,
      AUTH_SECRET: process.env.E2E_AUTH_SECRET ?? "e2e-only-secret-not-for-production-use-0000",
      AUTH_TRUST_HOST: "true",
      AUTH_URL: `http://localhost:${PORT}`,
    },
  },
});
