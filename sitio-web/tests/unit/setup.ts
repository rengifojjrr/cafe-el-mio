// Base SQLite temporal por archivo de prueba, entorno local (pago de prueba y bandeja local).
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const dir = mkdtempSync(join(tmpdir(), 'tnc-test-'));
process.env.DATABASE_PATH = join(dir, 'test.sqlite');
process.env.LOCAL_INBOX_DIR = join(dir, 'inbox');
process.env.PAYMENT_PROVIDER ??= 'sandbox';
process.env.MAIL_TRANSPORT ??= 'local-inbox';
process.env.TNC_ROOT = process.cwd();
