import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    include: ['tests/unit/**/*.test.ts'],
    environment: 'node',
    // Cada archivo usa su propia base temporal (tests/unit/setup.ts).
    setupFiles: ['tests/unit/setup.ts'],
    pool: 'forks',
  },
});
