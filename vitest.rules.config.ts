import { defineConfig } from 'vitest/config';

// Security-rules tests. Run via `npm run test:rules`, which starts the emulators first.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    // Tests share one emulator namespace; run files one at a time.
    fileParallelism: false,
    testTimeout: 15_000,
    hookTimeout: 30_000,
  },
});
