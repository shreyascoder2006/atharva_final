import { defineConfig } from 'vitest/config';
import { fileURLToPath, URL } from 'node:url';

export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts', 'server/**/*.test.ts', 'bot/**/*.test.ts'],
    // The sea-lane checks and the bot's PDF renders are CPU-heavy; run side by side they can pass 5 s on a laptop.
    testTimeout: 30_000,
  },
});
