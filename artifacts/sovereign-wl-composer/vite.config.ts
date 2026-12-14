import path from 'path';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vite';

import runtimeErrorOverlay from '@replit/vite-plugin-runtime-error-modal';

const rawPort = process.env.PORT;

if (!rawPort) {
  throw new Error(
    'PORT environment variable is required but was not provided.',
  );
}

const port = Number(rawPort);

if (Number.isNaN(port) || port <= 0) {
  throw new Error(`Invalid PORT value: "${rawPort}"`);
}

const basePath = process.env.BASE_PATH;
const pilot = process.env.GP_WL_PILOT_BUILD === '1';
const documents = process.env.GP_WL_DOCUMENTS_BUILD === '1';
const closedPilot = process.env.GP_WL_PILOT_CLOSED_BUILD === '1';
if (documents && (pilot || basePath !== '/')) throw new Error('Document release requires its own root-mounted build.');
if (closedPilot && !pilot) throw new Error('Closed build requires the dedicated pilot profile.');
if (pilot && basePath !== '/') throw new Error('The dedicated pilot requires a root-mounted host.');

if (!basePath) {
  throw new Error(
    'BASE_PATH environment variable is required but was not provided.',
  );
}

const hubApiPort = process.env.HUB_API_PORT ?? '8080';
if (!/^[0-9]+$/.test(hubApiPort) || Number(hubApiPort) < 1 || Number(hubApiPort) > 65535) {
  throw new Error('HUB_API_PORT must be a valid TCP port');
}
const hubApiTarget = `http://127.0.0.1:${hubApiPort}`;

export default defineConfig(async ({ command }) => ({
  base: basePath,
  publicDir: pilot || documents ? false : undefined,
  define: {
    // A hosted production proxy setting can be inherited by the workspace.
    // The API's proxy is production-only; dev must load Clerk directly.
    ...(command === 'serve' ? { 'import.meta.env.VITE_CLERK_PROXY_URL': JSON.stringify('') } : {}),
    ...(pilot || documents ? { 'import.meta.env.VITE_CLERK_PUBLISHABLE_KEY': JSON.stringify('') } : {}),
    'import.meta.env.VITE_GP_WL_PILOT_BUILD': JSON.stringify(pilot),
    'import.meta.env.VITE_GP_GUARDIAN_PORT': JSON.stringify(process.env.VITE_GP_GUARDIAN_PORT ?? '5173'),
    'import.meta.env.VITE_GP_GUARDIAN_BASE_PATH': JSON.stringify(process.env.VITE_GP_GUARDIAN_BASE_PATH ?? '/'),
    'import.meta.env.VITE_GP_LOCAL_OPERATOR_ACCESS': JSON.stringify(process.env.VITE_GP_LOCAL_OPERATOR_ACCESS ?? ''),
    'import.meta.env.VITE_GP_AUTH_MODE': JSON.stringify(process.env.VITE_GP_AUTH_MODE ?? 'auto'),
  },
  plugins: [
    ...(documents ? [{
      name: 'gp-white-label-documents-marker',
      generateBundle(this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): void }) {
        this.emitFile({ type: 'asset', fileName: 'white-label-documents.build', source: 'gp.white-label-documents.non-cui.v1\n' });
      },
    }] : []),
    ...(pilot ? [{
      name: 'gp-white-label-pilot-marker',
      generateBundle(this: { emitFile(file: { type: 'asset'; fileName: string; source: string }): void }) {
        this.emitFile({ type: 'asset', fileName: 'white-label-pilot.build', source: 'gp.white-label-pilot.staging.v1\n' });
      },
    }] : []),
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
    outDir: path.resolve(import.meta.dirname, documents ? 'dist/documents' : pilot ? 'dist/pilot' : 'dist/public'),
    emptyOutDir: true,
    rollupOptions: { input: {
      ...(!pilot && !documents ? { main: path.resolve(import.meta.dirname, 'index.html') } : {}),
      ...(!documents ? { workspace: path.resolve(import.meta.dirname, 'workspace.html') } : {}),
      ...(!pilot ? { documents: path.resolve(import.meta.dirname, 'documents.html') } : {}),
    } },
  },
  server: {
    port,
    strictPort: true,
    host: '0.0.0.0',
    allowedHosts: true,
    fs: {
      strict: true,
    },
  },
  preview: {
    port,
    host: '0.0.0.0',
    allowedHosts: true,
    proxy: {
      '/api': {
        target: hubApiTarget,
        changeOrigin: true,
      },
    },
  },
}));
