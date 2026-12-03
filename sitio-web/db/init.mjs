// Abre la base local (SQLite de Node, sin dependencias nativas), aplica las migraciones pendientes y
// carga la semilla de las 64 referencias si la tabla está vacía. Lo usan el servidor y
// `npm run db:init` / `npm run db:reset`.
import { DatabaseSync } from 'node:sqlite';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

const ROOT = resolve(process.env.TNC_ROOT || process.cwd());

export function databasePath() {
  return resolve(ROOT, process.env.DATABASE_PATH || 'data/tnc.sqlite');
}

export function readSeed() {
  return JSON.parse(readFileSync(join(ROOT, 'db/seed-products.json'), 'utf8'));
}

/** Inserta o actualiza las 64 referencias de la semilla (no toca las que vengan de Odoo). */
export function seedProducts(db) {
  const now = new Date().toISOString();
  const up = db.prepare(`INSERT INTO products (sku, category, price_cents, active, odoo_id, data, source, sort_index, updated_at)
    VALUES (?, ?, ?, 1, ?, ?, 'seed', ?, ?)
    ON CONFLICT(sku) DO UPDATE SET category=excluded.category, price_cents=excluded.price_cents, odoo_id=excluded.odoo_id,
      data=excluded.data, sort_index=excluded.sort_index, updated_at=excluded.updated_at WHERE products.source='seed'`);
  const seed = readSeed();
  db.exec('BEGIN');
  try {
    seed.forEach((p, i) => up.run(p.sku, p.category, p.priceCents, p.odooId ?? null, JSON.stringify(p), i, now));
    db.exec('COMMIT');
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
  return seed.length;
}

export function migrate(db) {
  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (version TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const done = new Set(db.prepare('SELECT version FROM schema_migrations').all().map((r) => r.version));
  const dir = join(ROOT, 'db/migrations');
  const files = readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
  const applied = [];
  for (const f of files) {
    if (done.has(f)) continue;
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(join(dir, f), 'utf8'));
      db.prepare('INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)').run(f, new Date().toISOString());
      db.exec('COMMIT');
      applied.push(f);
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return applied;
}

export function openDatabase({ reset = false } = {}) {
  const file = databasePath();
  if (reset) for (const ext of ['', '-wal', '-shm']) rmSync(file + ext, { force: true });
  if (!existsSync(dirname(file))) mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const applied = migrate(db);
  const count = db.prepare('SELECT COUNT(*) AS n FROM products').get().n;
  const seeded = count === 0 ? seedProducts(db) : 0;
  return { db, file, applied, seeded };
}
