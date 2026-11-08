import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

// PORT is only needed in dev/preview mode; vite build does not start a server.
const rawPort = process.env.PORT;
const port = rawPort ? Number(rawPort) : 5000;

if (rawPort && (Number.isNaN(port) || port <= 0)) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

// BASE_PATH is injected by Replit at runtime; fall back to the artifact's registered path.
const basePath = process.env.BASE_PATH ?? '/ai-governance-evidence/';

export default defineConfig({
  base: basePath,
  plugins: [
    {
      name: 'artifact-scoped-dev-banner',
      enforce: 'pre',
      configureServer(server) {
        server.middlewares.use((request, _response, next) => {
          const banner = '/@replit/vite-plugin-dev-banner/banner-script.js';
          if (request.url === `${basePath.replace(/\/$/, '')}${banner}`) request.url = banner;
          next();
        });
      },
      transformIndexHtml: {
        order: 'post',
        handler: html => html.replace(
          'src="/@replit/vite-plugin-dev-banner/banner-script.js"',
          `src="${basePath.replace(/\/$/, '')}/@replit/vite-plugin-dev-banner/banner-script.js"`,
        ),
      },
    },
    react(),
    tailwindcss(),
    runtimeErrorOverlay(),
    ...(process.env.NODE_ENV !== 'production' &&
    process.env.REPL_ID !== undefined
      ? [
          await import('@replit/vite-plugin-cartographer').then((m) =>
            m.cartographer({
              root: path.resolve(import.meta.dirname, '..'),
            }),
          ),
          await import('@replit/vite-plugin-dev-banner').then((m) =>
            m.devBanner(),
          ),
        ]
      : []),
  ],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
      '@assets': path.resolve(
        import.meta.dirname,
        '..',
        '..',
        'attached_assets',
      ),
    },
    dedupe: ['react', 'react-dom'],
  },
  root: path.resolve(import.meta.dirname),
  build: {
    outDir: path.resolve(import.meta.dirname, 'dist/public'),
    emptyOutDir: true,
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      // Replit path-based routing: /api-server/api/* → API server
      '/api-server/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api-server/, ''),
      },
      // Local / offline: direct /api/* → API server
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      },
    },
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
  },
});
