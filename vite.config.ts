/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  build: {
    rollupOptions: {
      output: {
        // The Firebase SDK in a chunk of its own, loaded only by the live-table routes.
        manualChunks(id: string) {
          if (/node_modules\/(firebase|@firebase)\//.test(id)) return 'firebase';
          return undefined;
        },
      },
    },
  },
  preview: {
    port: 4173,
    strictPort: true,
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./vitest.setup.ts'],
    css: { modules: { classNameStrategy: 'non-scoped' } },
    coverage: {
      provider: 'v8',
      include: ['src/engine/**/*.ts'],
      exclude: ['src/engine/**/*.test.ts', 'src/engine/testUtils.ts', 'src/engine/index.ts'],
      thresholds: { lines: 95 },
    },
  },
});
