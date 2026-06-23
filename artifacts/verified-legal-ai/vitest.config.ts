import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "path";

// Frontend unit/component tests for the verified-legal-ai artifact. jsdom +
// @testing-library so the React pages can be rendered and asserted on, with the
// same "@" alias the app uses so test imports resolve identically to runtime.
export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
    },
  },
  test: {
    environment: "jsdom",
    globals: false,
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    setupFiles: ["./src/test/setup.ts"],
    restoreMocks: true,
    clearMocks: true,
  },
});
