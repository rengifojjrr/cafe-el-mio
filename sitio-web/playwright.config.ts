import { defineConfig, devices } from '@playwright/test';

// E2E contra un build de producción local (scripts/e2e-server.mjs): sin credenciales externas, pago de
// prueba y bandeja local. `npm run test:e2e` (E2E_SKIP_BUILD=1 para reutilizar el último build).
export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  expect: { timeout: 10_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: 'http://localhost:3300', trace: 'off', screenshot: 'only-on-failure' },
  webServer: {
    command: 'node scripts/e2e-server.mjs',
    url: 'http://localhost:3300/api/health',
    timeout: 600_000,
    reuseExistingServer: !process.env.CI,
    stdout: 'ignore',
    stderr: 'pipe',
  },
  projects: [
    { name: 'escritorio', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    { name: 'movil', use: { ...devices['Pixel 7'], viewport: { width: 390, height: 844 } } },
  ],
});
