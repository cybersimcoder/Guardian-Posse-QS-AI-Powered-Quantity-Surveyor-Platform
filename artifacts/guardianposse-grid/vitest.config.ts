import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

export default defineConfig({
  plugins: [react()],
  resolve: {
    dedupe: ["react", "react-dom"],
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
    // Cap concurrency so the runner never exhausts OS thread limits under load.
    // 307 test files × default 1:1 worker mapping → SIGABRT on resource-limited
    // containers. 4 workers cover all 8 cores with headroom for the dev server.
    pool: "threads",
    poolOptions: {
      threads: {
        maxThreads: 4,
        minThreads: 1,
        singleThread: false,
      },
    },
    testTimeout: 30_000,   // generous for slow mounts (HumanoidRobot, EmergencyRecovery)
    hookTimeout: 15_000,
  },
});
