import { defineConfig } from "vitest/config";

/**
 * Vitest config for api-server pure-function unit tests.
 *
 * Scope: NO DB, NO HTTP, NO Drizzle. These tests exercise pure helpers
 * extracted from the route layer (e.g. lib/derivePhase.ts). Integration
 * tests against the running server live elsewhere.
 */
export default defineConfig({
  test: {
    environment: "node",
    globals: false,
    include: ["src/**/*.test.ts"],
    restoreMocks: true,
    clearMocks: true,
  },
});
