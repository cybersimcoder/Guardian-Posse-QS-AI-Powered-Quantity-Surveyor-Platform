import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Frontend unit/component tests for the verified-legal-ai artifact. jsdom +
// @testing-library so the React pages can be rendered and asserted on, with the
// same "@" alias the app uses so test imports resolve identically to runtime.
export default defineConfig({
  plugins: [react()],
  // The signed verifier-key drift test imports the committed public key from
  // public/ via `?raw`, and cross-imports the server signer from the sibling
  // api-server package. Vite's dev-server fs guard would otherwise deny both
  // (publicDir imports + files outside this project root); relax it under test
  // only. The production build embeds the `?raw` key the same way.
  server: {
    fs: {
      strict: false,
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    // This suite is small but its Clerk/React/jsdom module graphs are heavy.
    // Run files serially so concurrent validation jobs cannot starve FileReader
    // and dynamic-import assertions into timing out.
    fileParallelism: false,
    maxWorkers: 1,
    minWorkers: 1,
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
    clearMocks: true,
    // Page smoke tests import heavy Clerk + React chains in jsdom — under CI
    // load this can exceed the 5 s default before the module even resolves.
    // 30 s gives enough headroom without masking real hangs.
    testTimeout: 30000,
  },
});
