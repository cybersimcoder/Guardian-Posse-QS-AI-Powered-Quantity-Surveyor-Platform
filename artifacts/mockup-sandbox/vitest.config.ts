import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

/** Local-only prototype interactions; never boots the application or its API. */
export default defineConfig({
  root: import.meta.dirname,
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
  },
});
