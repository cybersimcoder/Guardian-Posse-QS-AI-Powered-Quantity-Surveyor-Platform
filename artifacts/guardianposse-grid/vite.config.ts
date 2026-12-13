import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    "PORT environment variable is required but was not provided.",
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;

if (!basePath) {
  throw new Error(
    "BASE_PATH environment variable is required but was not provided.",
  );
}

const hubApiPort = process.env.HUB_API_PORT ?? "8080";
if (!/^\d{1,5}$/.test(hubApiPort) || Number(hubApiPort) < 1 || Number(hubApiPort) > 65535) {
  throw new Error("HUB_API_PORT must be a valid TCP port");
}
const hubApiTarget = `http://127.0.0.1:${hubApiPort}`;

export default defineConfig({
  base: basePath,
  plugins: [
    react(),
    tailwindcss(),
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
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@assets": path.resolve(import.meta.dirname, "..", "..", "attached_assets"),
    },
    dedupe: ["react", "react-dom"],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
    // Limit Rollup's native (Rust) thread pool — prevents "failed to spawn
    // thread: EAGAIN" SIGABRT when multiple Vite instances run simultaneously.
    rollupOptions: {
      maxParallelFileOps: 3,
    },
  },
  server: {
    port,
    strictPort: true,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      "/api-server/api": {
        target: hubApiTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-server/, ""),
      },
      "/api": {
        target: hubApiTarget,
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    proxy: {
      "/api-server/api": {
        target: hubApiTarget,
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api-server/, ""),
      },
      "/api": {
        target: hubApiTarget,
        changeOrigin: true,
      },
    },
  },
});
