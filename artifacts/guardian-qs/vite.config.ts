import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import path from "path";
import runtimeErrorOverlay from "@replit/vite-plugin-runtime-error-modal";
import { acceptanceCsp, frontendAcceptanceEnabled, frontendAcceptancePlugin } from "./src/lib/frontendAcceptance";

const frontendAcceptance = frontendAcceptanceEnabled(process.env);

const rawPort = process.env.PORT;
const port = rawPort && !Number.isNaN(Number(rawPort)) && Number(rawPort) > 0
  ? Number(rawPort)
  : 5173;

const basePath = process.env.BASE_PATH ?? "/";
// Vite's own PORT is the Guardian QS listener, not the local Hub API listener.
const hubApiPort = process.env.HUB_API_PORT ?? "8080";
if (!/^\d{1,5}$/.test(hubApiPort) || Number(hubApiPort) < 1 || Number(hubApiPort) > 65535) {
  throw new Error("HUB_API_PORT must be a valid TCP port");
}
const hubApiTarget = `http://127.0.0.1:${hubApiPort}`;

const BROWN_FEDERAL_DOCUMENT_ROUTES = [
  "/brown-federal-demo",
  "/brown-federal-workspace",
] as const;

function routeBrownFederalDocument(url: string | undefined): string | undefined {
  if (!url) return url;
  const pathname = url.split("?")[0];
  const route = BROWN_FEDERAL_DOCUMENT_ROUTES.find(candidate => pathname === candidate);
  return route ? url.replace(route, `${route}/`) : url;
}

const brownFederalDocumentPlugin: Plugin = {
  name: "brown-federal-document",
  configureServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = routeBrownFederalDocument(req.url);
      next();
    });
  },
  configurePreviewServer(server) {
    server.middlewares.use((req, _res, next) => {
      req.url = routeBrownFederalDocument(req.url);
      next();
    });
  },
};

export default defineConfig({
  base: basePath,
  define: {
    "import.meta.env.VITE_GP_FRONTEND_ACCEPTANCE": JSON.stringify(frontendAcceptance ? "1" : "0"),
  },
  plugins: [
    ...(frontendAcceptance ? [frontendAcceptancePlugin()] : []),
    react(),
    tailwindcss({ optimize: false }),
    runtimeErrorOverlay(),
    brownFederalDocumentPlugin,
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
    rollupOptions: {
      input: {
        main: path.resolve(import.meta.dirname, "index.html"),
        brownFederalDemo: path.resolve(import.meta.dirname, "brown-federal-demo", "index.html"),
        brownFederalWorkspace: path.resolve(import.meta.dirname, "brown-federal-workspace", "index.html"),
      },
    },
  },
  server: {
    port,
    host: "0.0.0.0",
    allowedHosts: true,
    headers: {
      "Cache-Control": "no-store, no-cache, must-revalidate",
      "Pragma": "no-cache",
      ...(frontendAcceptance ? { "Content-Security-Policy": acceptanceCsp } : {}),
    },
    proxy: {
      // Replit path-based routing: /guardian-qs/* → /api-server/api/*
      "/api-server/api": {
        target: hubApiTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-server/, ""),
      },
      // Local / offline install: BASE_PATH not set so getApiBase() returns ""
      // and all API calls land at /api/*. Proxy them directly to the API server.
      "/api": {
        target: hubApiTarget,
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
    // Same proxy rules as server so `vite preview` uses the Hub API port,
    // independently of the Guardian QS web listener.
    proxy: {
      "/api-server/api": {
        target: hubApiTarget,
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-server/, ""),
      },
      "/api": {
        target: hubApiTarget,
        changeOrigin: true,
      },
    },
  },
});
