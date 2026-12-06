import path from 'path';
import { defineConfig } from 'vitest/config';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(import.meta.dirname, 'src'),
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    include: ['src/**/*.drift.test.ts', 'src/**/*.smoke.test.ts', 'src/**/*.smoke.test.tsx', 'src/**/*.test.tsx', 'src/lib/__tests__/evidenceWordDoc.test.ts'],
  },
});
