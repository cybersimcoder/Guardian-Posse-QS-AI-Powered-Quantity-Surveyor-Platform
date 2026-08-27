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
    // Completion validation runs several independent suites concurrently.
    // Worker forks can be killed under that aggregate load and surface only as
    // ERR_IPC_CHANNEL_CLOSED before a single assertion runs. Threads retain
    // Vitest's per-file isolation while avoiding the extra forked runtimes.
    pool: "threads",
    restoreMocks: true,
    clearMocks: true,
    // The offline-verifier page smoke tests boot a full jsdom page, dispatch a
    // FileReader event, and poll (waitFor) until the inline SHA-256 completes
    // and the page renders a verdict. Under heavy CI load that can take well
    // over the 5 s vitest default, so the test was killed before waitFor ever
    // had a chance to time out on its own. 30 s matches the waitFor ceiling
    // (20 s) with headroom for the boot + hashing phase.
    testTimeout: 30000,
  },
});
