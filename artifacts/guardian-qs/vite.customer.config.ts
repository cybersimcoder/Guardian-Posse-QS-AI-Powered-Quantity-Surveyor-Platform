import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Not selected by vite.config.ts or the active Vercel/unified build.
export default defineConfig({
  root: import.meta.dirname,
  base: "/",
  envDir: path.join(import.meta.dirname, "customer-release"),
  publicDir: false,
  plugins: [react()],
  resolve: { dedupe: ["react", "react-dom"] },
  build: {
    outDir: path.join(import.meta.dirname, "dist/customer-release/staging"),
    emptyOutDir: false,
    sourcemap: false,
    manifest: "build-manifest.json",
    rollupOptions: { input: path.join(import.meta.dirname, "customer-release/index.html") },
  },
});
