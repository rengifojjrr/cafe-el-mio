// Servidor de las pruebas E2E: build de producción propio (.next-e2e), base y bandeja limpias, pago de
// prueba y rutas de desarrollo habilitadas a propósito. Lo arranca playwright.config.ts.
import { spawnSync, spawn } from 'node:child_process';
import { rmSync } from 'node:fs';

const env = {
  ...process.env,
  NODE_ENV: 'production',
  NEXT_DIST_DIR: '.next-e2e',
  DATABASE_PATH: 'data/e2e.sqlite',
  LOCAL_INBOX_DIR: 'data/e2e-inbox',
  PAYMENT_PROVIDER: 'sandbox',
  ALLOW_SANDBOX_PAYMENTS: 'true',
  SANDBOX_WEBHOOK_SECRET: 'e2e-solo-pruebas',
  MAIL_TRANSPORT: 'local-inbox',
  ORDER_LINK_SECRET: 'e2e-solo-pruebas',
  ENABLE_DEV_ROUTES: '1',
  SITE_URL: 'http://localhost:3300',
};
for (const f of ['data/e2e.sqlite', 'data/e2e.sqlite-wal', 'data/e2e.sqlite-shm']) rmSync(f, { force: true });
rmSync('data/e2e-inbox', { recursive: true, force: true });
if (!process.env.E2E_SKIP_BUILD) {
  const b = spawnSync('npx', ['next', 'build'], { stdio: 'inherit', env });
  if (b.status !== 0) process.exit(b.status ?? 1);
}
spawnSync('node', ['--no-warnings', 'scripts/db-init.mjs'], { stdio: 'inherit', env });
const s = spawn('npx', ['next', 'start', '-p', '3300'], { stdio: 'inherit', env });
process.on('SIGTERM', () => s.kill('SIGTERM'));
process.on('SIGINT', () => s.kill('SIGINT'));
s.on('exit', (c) => process.exit(c ?? 0));
