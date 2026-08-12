import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const rawPort = process.env.PORT;
const port = rawPort && !Number.isNaN(Number(rawPort)) && Number(rawPort) > 0
  ? Number(rawPort)
  : 5173;

const basePath = process.env.BASE_PATH ?? "/";

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss({ optimize: false }),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== "production" &&
    process.env.REPL_ID !== undefined
      ? [
          await import("@replit/vite-plugin-cartographer").then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, ".."),
            }),
          ),
          await import("@replit/vite-plugin-dev-banner").then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    // Importer-aware alias: kojie-tools page components re-exported via
    // @workspace/kojie-tools/pages contain bare `@/...` imports that must
    // resolve to kojie-tools/src, not guardian-qs/src. We inspect the
    // importer path and route accordingly. All other `@/...` imports
    // (i.e. originating in guardian-qs source) resolve as before.
    alias: [
      {
        find: /^@\/(.*)$/,
        replacement: "$1",
        customResolver(source, importer) {
          const target = importer && importer.includes(`${path.sep}artifacts${path.sep}kojie-tools${path.sep}`)
            ? path.resolve(import.meta.dirname, "..", "kojie-tools", "src", source)
            : path.resolve(import.meta.dirname, "src", source);
          return this.resolve(target, importer, { skipSelf: true }).then(
            (resolved) => resolved || { id: target },
          );
        },
      },
      {
        find: "@assets",
        replacement: path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
      },
    ],
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Pragma": "no-cache",
    },
    proxy: {
      // Replit path-based routing: /guardian-qs/* → /api-server/api/*
      "/api-server/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-server/, ""),
      },
      // Local / offline install: BASE_PATH not set so getApiBase() returns ""
      // and all API calls land at /api/*. Proxy them directly to the API server.
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
      deny: ["**/.*"],
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    // Same proxy rules as server so `vite preview` (used by start.sh) can
    // reach the API server running on port 8080.
    proxy: {
      "/api-server/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-server/, ""),
      },
      "/api": {
        target: "http://localhost:8080",
        changeOrigin: true,
      },
    },
  },
});
